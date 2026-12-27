/**
 * Serverless Function (Vercel) — Escaneo de Tickets con IA (Gemini)
 * -----------------------------------------------------------------
 * POST /api/escanear-ticket
 * Body JSON:
 *   - imageBase64: string JPEG en base64 (sin prefijo data:image/...)
 *   - insumos: Array<{ id: string, nombre: string, unidad: string }>
 */

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const ALLOWED_CATEGORIES = ['Verdura', 'Gas', 'Aceite', 'Hielo', 'Desechables', 'Otro'];
const MAX_BASE64_LENGTH = 6_000_000; // ~4.5 MB de imagen JPEG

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

function sanitizeInsumos(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const list = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || '').trim().slice(0, 80);
    const nombre = String(item.nombre || '').trim().slice(0, 100);
    const unidad = String(item.unidad || 'pza').trim().slice(0, 20);
    if (!id || !nombre || seen.has(id)) continue;
    seen.add(id);
    list.push({ id, nombre, unidad });
    if (list.length >= 200) break;
  }
  return list;
}

function buildPrompt(insumos) {
  const catalogoTexto = insumos.length
    ? insumos.map(i => `- id: "${i.id}" | nombre: "${i.nombre}" | unidad: "${i.unidad}"`).join('\n')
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
    '2. "monto": precio total pagado por esa línea en pesos mexicanos (número positivo; si la línea tiene cantidad × precio unitario, usa el importe total de la línea).',
    '3. "es_insumo": true SOLO si el artículo corresponde claramente a uno de los insumos del catálogo anterior; false si es un gasto general (verduras, aceite, gas, hielo, desechables no listados, limpieza o compras personales).',
    '4. "insumo_id": si "es_insumo" es true, devuelve EXACTAMENTE el "id" del catálogo que mejor coincida. Si "es_insumo" es false, devuelve null.',
    '5. "cantidad_stock": si "es_insumo" es true, devuelve la cantidad numérica total convertida a la UNIDAD exacta de ese insumo:',
    '   - Si el insumo está en "g" y el ticket dice kg (ej. 2 kg o 0.500 kg), multiplica por 1000 (ej. 2000 o 500).',
    '   - Si el insumo está en "ml" y el ticket dice L o lt (ej. 1.5 L), multiplica por 1000 (ej. 1500).',
    '   - Si el insumo está en "pza", devuelve el total de piezas (ej. 2 paquetes de 8 piezas = 16; si no se distingue cuántas piezas trae el paquete, usa la cantidad de unidades compradas).',
    '   - Si "es_insumo" es false, devuelve 0.',
    '6. "categoria_gasto": sugiere la categoría más adecuada entre: "Verdura", "Gas", "Aceite", "Hielo", "Desechables", "Otro".',
    '   - Tomate, cebolla, lechuga, chile, jalapeño, cilantro, limón, aguacate, papa fresca -> "Verdura".',
    '   - Gas LP -> "Gas". Aceite para freír/cocina -> "Aceite". Hielo -> "Hielo".',
    '   - Servilletas, aluminio, guantes, vasos, charolas o bolsas que no estén en el catálogo -> "Desechables".',
    '   - Cualquier otro artículo -> "Otro".',
    '',
    'Devuelve EXCLUSIVAMENTE un objeto JSON válido con las llaves: "tienda" (string o null), "total_ticket" (number) e "items" (array).'
  ].join('\n');
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function normalizeGeminiPayload(parsed, insumos) {
  const insumoIds = new Set(insumos.map(i => i.id));
  const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];

  const items = rawItems
    .filter(item => item && typeof item === 'object')
    .map(item => {
      const descripcion_ticket = String(item.descripcion_ticket || '').trim().slice(0, 140) || 'Artículo sin descripción';
      const monto = Math.max(0, round2(item.monto));
      const matchedId = typeof item.insumo_id === 'string' && insumoIds.has(item.insumo_id)
        ? item.insumo_id
        : null;
      const es_insumo = Boolean(item.es_insumo && matchedId);
      const cantidadRaw = Number(item.cantidad_stock);
      const cantidad_stock = es_insumo
        ? Math.max(0, round2(Number.isFinite(cantidadRaw) && cantidadRaw > 0 ? cantidadRaw : 1))
        : 0;
      const categoria_gasto = ALLOWED_CATEGORIES.includes(item.categoria_gasto)
        ? item.categoria_gasto
        : 'Otro';

      return {
        descripcion_ticket,
        monto,
        es_insumo,
        insumo_id: es_insumo ? matchedId : null,
        cantidad_stock,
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
    .filter(p => typeof p?.text === 'string')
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
      temperature: 0.1,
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
