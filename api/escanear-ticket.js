/**
 * Serverless Function (Vercel) — Escaneo de Tickets con IA (Gemini)
 * -----------------------------------------------------------------
 * POST /api/escanear-ticket
 * Body JSON:
 *   - imageBase64: string JPEG en base64 (sin prefijo data:image/...)
 *   - insumos: Array<{ id: string, nombre: string, unidad: string }>
 */

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const ALLOWED_CATEGORIES = ['Verdura', 'Gas', 'Aceite', 'Hielo', 'Desechables', 'Otro'];
const ALLOWED_TICKET_UNITS = ['kg', 'g', 'L', 'ml', 'pza', 'paq', 'otro'];
const MAX_BASE64_LENGTH = 6_000_000; // ~4.5 MB de imagen JPEG

const STOPWORDS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'para', 'en', 'a', 'con']);
const CANONICAL_IDS = new Set([
  'carne-res', 'salchicha-hotdog', 'boneless', 'tocino',
  'pan-hamburguesa', 'pan-hotdog', 'papas-francesa', 'dedos-queso', 'aros-cebolla', 'pina',
  'queso-amarillo', 'queso-asadero', 'salsa-bbq', 'salsa-buffalo', 'aderezo-ranch',
  'salsa-mango-habanero', 'salsa-parmesano', 'tajin',
  'caja-hamburguesa', 'charola-hotdog', 'caja-boneless', 'vaso-salsa', 'bolsas'
]);

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.end(JSON.stringify(payload));
}

function parseRequestBody(req) {
  if (!req.body) return null;
  if (typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return null;
    }
  }
  return null;
}

function sanitizeBase64(raw) {
  if (typeof raw !== 'string') return '';
  const stripped = raw.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').replace(/\s+/g, '');
  if (!stripped || stripped.length > MAX_BASE64_LENGTH) return '';
  if (!/^[A-Za-z0-9+/=]+$/.test(stripped)) return '';
  return stripped;
}

function normalizeNameKey(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w && !STOPWORDS.has(w))
    .map(w => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w))
    .join(' ');
}

function sanitizeInsumos(raw) {
  if (!Array.isArray(raw)) return [];
  const byId = new Map();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || '').trim().slice(0, 80);
    const nombre = String(item.nombre || '').trim().slice(0, 100);
    const unidad = String(item.unidad || 'pza').trim().slice(0, 20);
    if (!id || !nombre || byId.has(id)) continue;
    byId.set(id, { id, nombre, unidad });
    if (byId.size >= 200) break;
  }

  // Evitar enviar insumos duplicados con nombres equivalentes (ej. "Pan Hamburguesa" vs "Pan de hamburguesa")
  // prefiriendo el ID canónico para que Gemini no reparta líneas del mismo producto en 2 IDs.
  const byNameKey = new Map();
  for (const ins of byId.values()) {
    const key = normalizeNameKey(ins.nombre) || ins.id;
    const prev = byNameKey.get(key);
    if (!prev) {
      byNameKey.set(key, ins);
    } else if (CANONICAL_IDS.has(ins.id) && !CANONICAL_IDS.has(prev.id)) {
      byNameKey.set(key, ins);
    }
  }
  return [...byNameKey.values()];
}

function buildPrompt(insumos) {
  const catalogoTexto = insumos.length
    ? insumos.map(i => `- id: "${i.id}" | nombre: "${i.nombre}" | unidad_inventario: "${i.unidad}"`).join('\n')
    : '(Sin insumos registrados; marca todos los artículos con es_insumo: false e insumo_id: null)';

  return [
    'Eres un asistente contable experto en leer tickets de compra en México para un negocio de hamburguesas, hot dogs y boneless ("El Flaco Tux").',
    'Analiza la imagen del ticket de compra y extrae únicamente los artículos o productos comprados (ignora líneas de subtotal, IVA, total, cambio, efectivo entregado, tarjeta, ahorro o descuentos globales).',
    '',
    'CATÁLOGO DE INSUMOS DEL INVENTARIO ACTUAL:',
    catalogoTexto,
    '',
    'REGLAS ESTRICTAS PARA CADA ARTÍCULO EN "items":',
    '1. "descripcion_ticket": texto legible del artículo tal como aparece en el ticket.',
    '2. "monto": precio total pagado por esa línea en pesos mexicanos (número positivo; si hay cantidad × precio unitario, usa el importe total de la línea).',
    '3. "cantidad_ticket" y "unidad_ticket": extrae la cantidad y la unidad EXACTA tal como aparecen en el ticket:',
    '   - Si el ticket muestra peso en kilos (ej. "1.430 KG", "0.940 KG", "1.050 KG"), usa cantidad_ticket=1.43 / 0.94 / 1.05 y unidad_ticket="kg".',
    '   - Si el ticket muestra gramos (ej. "500 G", "785 GR"), usa unidad_ticket="g".',
    '   - Si muestra litros o mililitros, usa "L" o "ml".',
    '   - Si son paquetes/bolsas/cajas de un producto empacado (ej. "2 PAN HAMB BIMBO", "2 PAQ SALCHICHA"), usa unidad_ticket="paq" y cantidad_ticket=2.',
    '   - Si son piezas individuales sueltas, usa unidad_ticket="pza".',
    '4. "es_insumo": true SOLO si el artículo corresponde claramente a uno de los insumos del catálogo anterior; false si es un gasto general (verduras frescas que no estén en el catálogo, aceite, gas, hielo, desechables no listados, limpieza o compras personales).',
    '5. "insumo_id": si "es_insumo" es true, devuelve EXACTAMENTE el "id" del catálogo que mejor coincida. Si "es_insumo" es false, devuelve null.',
    '6. "cantidad_stock": cantidad numérica convertida a la "unidad_inventario" EXACTA de ese insumo:',
    '   - Si unidad_inventario es "g": convierte kg → g multiplicando por 1000 (ej. 1.43 kg → 1430, 0.940 kg → 940, 2 kg → 2000).',
    '   - Si unidad_inventario es "ml": convierte L → ml multiplicando por 1000 (ej. 1.5 L → 1500).',
    '   - Si unidad_inventario es "pza":',
    '     * DEBE ser un número ENTERO de piezas reales.',
    '     * Si el ticket indica piezas por paquete (ej. "2 PAQ PAN 8 PZ" o "16 PZ"), multiplica y devuelve el total de piezas (ej. 16).',
    '     * Si el ticket muestra paquetes (ej. "2 PAN HAMBURGUESA" a ~$60-$70 c/u) pero NO indica cuántas piezas trae el paquete, pon unidad_ticket="paq", requiere_revision=true y explica en nota_revision que se confirme el total de piezas por paquete.',
    '     * PROHIBIDO devolver kilos decimales (como 1.43 o 1.05) ni gramos (como 940 o 785) como si fueran "pza". Si el ticket viene por peso (kg o g) y el insumo del catálogo está en "pza", marca requiere_revision=true y explica en nota_revision el peso exacto del ticket (ej. "En ticket viene por peso: 1.05 kg, pero el insumo está en pza").',
    '   - Si "es_insumo" es false, devuelve 0.',
    '7. "requiere_revision" y "nota_revision": marca requiere_revision=true si hay desajuste entre unidad del ticket (kg/g) y unidad del inventario (pza), o si hay ambigüedad entre paquetes y piezas. Si todo es claro, requiere_revision=false y nota_revision=null.',
    '8. "categoria_gasto": sugiere entre "Verdura", "Gas", "Aceite", "Hielo", "Desechables", "Otro":',
    '   - Tomate, jitomate, cebolla, lechuga, chile, jalapeño, cilantro, limón, aguacate, papa fresca -> "Verdura".',
    '   - Gas LP -> "Gas". Aceite para freír/cocina -> "Aceite". Hielo -> "Hielo".',
    '   - Servilletas, aluminio, guantes, vasos, charolas o bolsas no listadas -> "Desechables".',
    '   - Cualquier otro artículo -> "Otro".',
    '',
    'Devuelve EXCLUSIVAMENTE un objeto JSON válido con las llaves: "tienda" (string o null), "total_ticket" (number) e "items" (array).'
  ].join('\n');
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function normalizeGeminiPayload(parsed, insumos) {
  const insumoById = new Map(insumos.map(i => [i.id, i]));
  const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];

  const items = rawItems
    .filter(item => item && typeof item === 'object')
    .map(item => {
      const descripcion_ticket = String(item.descripcion_ticket || '').trim().slice(0, 140) || 'Artículo sin descripción';
      const monto = Math.max(0, round2(item.monto));
      const matchedIns = typeof item.insumo_id === 'string' ? insumoById.get(item.insumo_id) : null;
      const es_insumo = Boolean(item.es_insumo && matchedIns);

      const unidad_ticket = ALLOWED_TICKET_UNITS.includes(item.unidad_ticket)
        ? item.unidad_ticket
        : 'otro';
      const cantTicketRaw = Number(item.cantidad_ticket);
      const cantidad_ticket = Number.isFinite(cantTicketRaw) && cantTicketRaw > 0
        ? round2(cantTicketRaw)
        : 0;

      let cantidad_stock = 0;
      let requiere_revision = Boolean(item.requiere_revision);
      let nota_revision = typeof item.nota_revision === 'string' ? item.nota_revision.trim().slice(0, 180) : '';

      if (es_insumo) {
        const rawStock = Number(item.cantidad_stock);
        cantidad_stock = Number.isFinite(rawStock) && rawStock > 0 ? round2(rawStock) : (cantidad_ticket || 1);

        // Guardrail 1: si el insumo es en gramos y el ticket venía en kg, asegurar conversión ×1000
        if (matchedIns.unidad === 'g' && unidad_ticket === 'kg' && cantidad_ticket > 0) {
          const expectedGrams = Math.round(cantidad_ticket * 1000);
          if (Math.abs(cantidad_stock - cantidad_ticket) < 0.05 && expectedGrams >= 50) {
            cantidad_stock = expectedGrams;
          }
        }

        // Guardrail 2: si el insumo es en ml y el ticket venía en L, asegurar conversión ×1000
        if (matchedIns.unidad === 'ml' && unidad_ticket === 'L' && cantidad_ticket > 0) {
          const expectedMl = Math.round(cantidad_ticket * 1000);
          if (Math.abs(cantidad_stock - cantidad_ticket) < 0.05 && expectedMl >= 50) {
            cantidad_stock = expectedMl;
          }
        }

        // Guardrail 3: insumo en piezas (pza) nunca debe guardar pesos (kg/g) ni decimales sin revisión
        if (matchedIns.unidad === 'pza') {
          if (unidad_ticket === 'kg' || unidad_ticket === 'g') {
            requiere_revision = true;
            const pesoTxt = cantidad_ticket > 0 ? `${cantidad_ticket} ${unidad_ticket}` : unidad_ticket;
            if (!nota_revision) {
              nota_revision = `El ticket viene por peso (${pesoTxt}), pero "${matchedIns.nombre}" está en pza. Conviértelo a gramos (g) o captura piezas enteras.`;
            }
          } else if (!Number.isInteger(cantidad_stock)) {
            requiere_revision = true;
            if (!nota_revision) {
              nota_revision = `Cantidad decimal (${cantidad_stock}) en insumo por piezas (pza). Verifica si debe ir en gramos (g) o en piezas enteras.`;
            }
          } else if (unidad_ticket === 'paq' && cantidad_ticket > 0 && cantidad_stock === cantidad_ticket) {
            requiere_revision = true;
            if (!nota_revision) {
              nota_revision = `El ticket indica ${cantidad_ticket} paquete(s). Confirma el total de piezas (pza).`;
            }
          } else if (cantidad_stock >= 250 && monto > 0 && monto < 150) {
            // Heurística de seguridad: ej. 785 "pza" de tomate por $25 claramente son gramos, no piezas
            requiere_revision = true;
            if (!nota_revision) {
              nota_revision = `${cantidad_stock} pza parece estar en gramos (g) por el monto (${monto}). Revisa la unidad antes de guardar.`;
            }
          }
        }
      }

      const categoria_gasto = ALLOWED_CATEGORIES.includes(item.categoria_gasto)
        ? item.categoria_gasto
        : 'Otro';

      return {
        descripcion_ticket,
        monto,
        es_insumo,
        insumo_id: es_insumo ? matchedIns.id : null,
        cantidad_stock,
        cantidad_ticket,
        unidad_ticket,
        requiere_revision: es_insumo ? requiere_revision : false,
        nota_revision: es_insumo && requiere_revision ? nota_revision : '',
        categoria_gasto
      };
    });

  const sumItems = round2(items.reduce((acc, it) => acc + it.monto, 0));
  const totalRaw = Number(parsed?.total_ticket);
  const total_ticket = Number.isFinite(totalRaw) && totalRaw > 0 ? round2(totalRaw) : sumItems;
  const tienda = typeof parsed?.tienda === 'string' ? parsed.tienda.trim().slice(0, 80) : '';

  return { tienda, total_ticket, items };
}

function extractResponseText(geminiData) {
  const parts = geminiData?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter(p => typeof p?.text === 'string' && !p.thought)
    .map(p => p.text)
    .join('\n')
    .trim();
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Método no permitido. Usa POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return sendJson(res, 500, { error: 'GEMINI_API_KEY no está configurada en Vercel.' });
  }

  const body = parseRequestBody(req);
  if (!body) {
    return sendJson(res, 400, { error: 'Cuerpo JSON inválido.' });
  }

  const imageBase64 = sanitizeBase64(body.imageBase64);
  if (!imageBase64) {
    return sendJson(res, 400, { error: 'Imagen inválida o demasiado grande.' });
  }

  const insumos = sanitizeInsumos(body.insumos);
  const prompt = buildPrompt(insumos);

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;

  const requestPayload = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: imageBase64
            }
          }
        ]
      }
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          tienda: { type: 'STRING', nullable: true },
          total_ticket: { type: 'NUMBER' },
          items: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                descripcion_ticket: { type: 'STRING' },
                monto: { type: 'NUMBER' },
                es_insumo: { type: 'BOOLEAN' },
                insumo_id: { type: 'STRING', nullable: true },
                cantidad_stock: { type: 'NUMBER' },
                cantidad_ticket: { type: 'NUMBER' },
                unidad_ticket: {
                  type: 'STRING',
                  enum: ALLOWED_TICKET_UNITS
                },
                requiere_revision: { type: 'BOOLEAN' },
                nota_revision: { type: 'STRING', nullable: true },
                categoria_gasto: {
                  type: 'STRING',
                  enum: ALLOWED_CATEGORIES
                }
              },
              required: [
                'descripcion_ticket',
                'monto',
                'es_insumo',
                'insumo_id',
                'cantidad_stock',
                'cantidad_ticket',
                'unidad_ticket',
                'requiere_revision',
                'nota_revision',
                'categoria_gasto'
              ]
            }
          }
        },
        required: ['tienda', 'total_ticket', 'items']
      }
    }
  };

  try {
    const geminiRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(requestPayload)
    });

    const geminiJson = await geminiRes.json().catch(() => null);

    if (!geminiRes.ok) {
      const apiMsg = geminiJson?.error?.message || `Error HTTP ${geminiRes.status} de Gemini`;
      console.error('[escanear-ticket] Error Gemini:', geminiRes.status, apiMsg);
      return sendJson(res, 502, { error: 'No se pudo procesar el ticket con Gemini.', detail: apiMsg });
    }

    const rawText = extractResponseText(geminiJson);
    if (!rawText) {
      return sendJson(res, 502, { error: 'Gemini no devolvió contenido legible para este ticket.' });
    }

    const cleanedText = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed;
    try {
      parsed = JSON.parse(cleanedText);
    } catch (parseErr) {
      console.error('[escanear-ticket] JSON inválido de Gemini:', rawText.slice(0, 300), parseErr);
      return sendJson(res, 502, { error: 'La respuesta de IA no tuvo formato JSON válido.' });
    }

    const result = normalizeGeminiPayload(parsed, insumos);
    return sendJson(res, 200, result);
  } catch (err) {
    console.error('[escanear-ticket] Error inesperado:', err);
    return sendJson(res, 500, { error: 'Error interno al analizar el ticket.' });
  }
};
