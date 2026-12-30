/**
 * CONTROLADOR PRINCIPAL DEL MÓDULO OPERATIVO — EL FLACO TUX
 * ---------------------------------------------------------
 * 4 pestañas mobile-first: Vender (POS), Gastos, Inventario y Corte del Día.
 */

import {
  INITIAL_INSUMOS,
  INSUMO_CATEGORIES,
  POS_CATEGORIES,
  BONELESS_FLAVORS,
  EXTRA_CARNE_PRICE,
  EXTRA_CARNE_INSUMO_ID,
  DEFAULT_SALARY_AMOUNT,
  QUICK_EXPENSES,
  INITIAL_CATALOG,
  INITIAL_RECETAS
} from './control-data.js';

import {
  ingresar,
  salir,
  verificarStaff,
  suscribirProductos,
  suscribirInsumos,
  suscribirRecetas,
  suscribirVentas,
  suscribirMovimientos,
  cargarInventarioInicial,
  precargarMenuYRecetas,
  registrarVenta,
  anularVenta,
  registrarMovimiento,
  registrarCompraInsumo,
  registrarTicketBatch,
  anularMovimiento,
  guardarInsumo,
  guardarReceta,
  fusionarInsumos,
  eliminarInsumo
} from './control-db.js';

const $ = id => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
const SALARY_STORAGE_KEY = 'tux_salary_amount_v1';

const ICONS = {
  pos: 'M4 6h16v12H4z M4 10h16 M8 14h2 M14 14h2',
  wallet: 'M3 7h18v12H3z M16 12h5 M3 7l3-3h12l3 3',
  box: 'M12 3l9 4.5v9L12 21l-9-4.5v-9z M12 12l9-4.5 M12 12v9 M12 12L3 7.5',
  chart: 'M4 19h16 M7 16v-5 M12 16V8 M17 16v-8',
  store: 'M3 9l2-5h14l2 5 M4 9v11h16V9 M9 20v-6h6v6',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9',
  search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  x: 'M6 6l12 12M18 6 6 18'
};

function svgIcon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', ICONS[name] || '');
  svg.appendChild(p);
  return svg;
}

function el(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className') node.className = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k === 'text') node.textContent = String(v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'checked' || k === 'disabled' || k === 'required' || k === 'hidden' || k === 'selected') node[k] = Boolean(v);
      else if (k === 'value') node.value = String(v);
      else node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    node.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

document.querySelectorAll('[data-icon]').forEach(n => {
  n.replaceChildren(svgIcon(n.dataset.icon));
});

const money = n => '$' + Number((Number(n) || 0).toFixed(2)).toLocaleString('es-MX', {
  minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2,
  maximumFractionDigits: 2
});

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || ('insumo-' + Date.now());
}

function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getPeriodRange(period) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (period === 'ayer') {
    start.setDate(start.getDate() - 1);
    end.setDate(end.getDate() - 1);
  } else if (period === 'semana') {
    start.setDate(start.getDate() - 6);
  }
  return { start, end };
}

function formatTime(ts) {
  const d = ts?.toDate ? ts.toDate() : (ts instanceof Date ? ts : new Date());
  return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
}

function formatShortDate(ts) {
  const d = ts?.toDate ? ts.toDate() : (ts instanceof Date ? ts : new Date());
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }) + ' ' + formatTime(d);
}

// =========================================================================
// ESTADO GLOBAL DE LA APP
// =========================================================================
const state = {
  user: null,
  activeTab: 'vender',
  posCategory: 'burgers',
  posQuery: '',
  invSubTab: 'stock',
  invFilter: 'all', // 'all' | 'red' | 'amber' | 'ok'
  cortePeriod: 'hoy',
  salaryAmount: Number(localStorage.getItem(SALARY_STORAGE_KEY)) || DEFAULT_SALARY_AMOUNT,
  salaryPayMethod: 'Efectivo',
  compraPayMethod: 'Efectivo',
  checkoutPayMethod: 'Efectivo',
  checkoutOrigin: 'Local',
  productos: [],
  insumos: [],
  recetas: new Map(),
  ventasHoy: [],
  ventasPeriodo: [],
  movsPeriodo: [],
  movsHoy: [],
  cart: [] // { key, productoId, nombre, categoria, precioBase, extraCarnes, sabores, cantidad }
};

let unsubs = [];
let unsubPeriod = [];
let toastTimer = null;

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

function openModal(title, nodes) {
  $('modal-title').textContent = title;
  const body = $('modal-body');
  body.replaceChildren(...(Array.isArray(nodes) ? nodes : [nodes]).filter(Boolean));
  const dlg = $('modal');
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}

function closeModal() {
  const dlg = $('modal');
  if (dlg.open) dlg.close();
}

$('modal-close').addEventListener('click', closeModal);
$('modal').addEventListener('click', e => {
  if (e.target !== $('modal')) return;
  const r = e.target.getBoundingClientRect();
  if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) {
    closeModal();
  }
});

// =========================================================================
// HELPERS DE RECETAS Y SEMÁFORO DE INVENTARIO
// =========================================================================
function getInsumoMap() {
  return new Map(state.insumos.map(i => [i.id, i]));
}

function getStockStatus(ins) {
  const actual = Number(ins.stock_actual) || 0;
  const min = Number(ins.stock_minimo) || 0;
  if (actual <= 0 || actual < min) return 'red';
  if (actual <= Math.ceil(min * 1.3)) return 'amber';
  return 'ok';
}

function getRecetaForProduct(productoId) {
  if (state.recetas.has(productoId)) return state.recetas.get(productoId);
  return INITIAL_RECETAS[productoId] || [];
}

function getBaseCarnes(productoId) {
  const rec = getRecetaForProduct(productoId);
  const carneEntry = rec.find(r => r.insumoId === EXTRA_CARNE_INSUMO_ID);
  if (carneEntry) return Number(carneEntry.cantidad) || 1;
  const tpl = INITIAL_CATALOG.find(p => p.id === productoId);
  return tpl?.baseCarnes || 1;
}

function getDisplayCatalog() {
  if (state.productos.length > 0) {
    return state.productos
      .map(p => ({
        id: p.id,
        nombre: p.nombre,
        categoria: p.categoria || 'sides',
        precio: Math.round(Number(p.precioCentavos || 0)) / 100,
        agotado: Boolean(p.agotado)
      }))
      .sort((a, b) => a.precio - b.precio);
  }
  // Fallback inmediato antes de precargar en Firestore
  return INITIAL_CATALOG.map(p => ({
    id: p.id,
    nombre: p.nombre,
    categoria: p.categoria,
    precio: p.precioCentavos / 100,
    agotado: false
  }));
}

// =========================================================================
// 1. PESTAÑA VENDER (POS)
// =========================================================================
function renderPos() {
  const catalog = getDisplayCatalog();
  const hasMissingSeed =
    state.insumos.length < INITIAL_INSUMOS.length ||
    INITIAL_CATALOG.some(p => !state.productos.some(x => x.id === p.id)) ||
    Object.keys(INITIAL_RECETAS).some(id => !state.recetas.has(id));

  $('pos-seed-banner').hidden = !hasMissingSeed;

  const hasCombos = catalog.some(p => p.categoria === 'combos');
  const visibleCats = POS_CATEGORIES.filter(c => c.id !== 'combos' || hasCombos);
  if (!visibleCats.some(c => c.id === state.posCategory)) {
    state.posCategory = visibleCats[0].id;
  }

  const CAT_ICONS = { burgers: '🍔', boneless: '🍗', hotdogs: '🌭', sides: '🍟', combos: '🔥' };
  $('pos-cats').replaceChildren(
    ...visibleCats.map(cat => {
      const catCount = catalog.filter(p => p.categoria === cat.id).length;
      return el('button', {
        type: 'button',
        role: 'tab',
        className: 'cat-pill' + (state.posCategory === cat.id && !state.posQuery ? ' active' : ''),
        'aria-selected': state.posCategory === cat.id ? 'true' : 'false',
        onClick: () => {
          state.posCategory = cat.id;
          state.posQuery = '';
          const searchEl = $('pos-search');
          if (searchEl) searchEl.value = '';
          renderPos();
        }
      }, `${CAT_ICONS[cat.id] || ''} ${cat.label}`.trim(), el('span', { className: 'cat-pill-count', text: catCount }));
    })
  );

  const q = state.posQuery.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const items = q
    ? catalog.filter(p => p.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q))
    : catalog.filter(p => p.categoria === state.posCategory);

  if (!items.length) {
    $('pos-grid').replaceChildren(
      el('p', { className: 'muted', text: q ? 'Sin coincidencias para esa búsqueda.' : 'No hay productos en esta categoría.' })
    );
  } else {
    $('pos-grid').replaceChildren(
      ...items.map(prod => {
        const catLabel = (POS_CATEGORIES.find(c => c.id === prod.categoria)?.label || '').toUpperCase();
        const matchingCart = state.cart.filter(c => c.productoId === prod.id);
        const qtyInCart = matchingCart.reduce((acc, c) => acc + c.cantidad, 0);

        let footerNode;
        if (qtyInCart > 0 && prod.categoria !== 'boneless') {
          const baseItem = matchingCart.find(c => c.extraCarnes === 0) || matchingCart[0];
          footerNode = el('div', { className: 'tile-stepper' },
            el('button', {
              type: 'button',
              className: 'tile-step-btn minus',
              'aria-label': 'Quitar uno',
              text: '−',
              onClick: () => {
                baseItem.cantidad--;
                if (baseItem.cantidad <= 0) {
                  const idx = state.cart.indexOf(baseItem);
                  if (idx >= 0) state.cart.splice(idx, 1);
                }
                renderPos();
              }
            }),
            el('span', { className: 'tile-step-qty', text: `${qtyInCart} en orden` }),
            el('button', {
              type: 'button',
              className: 'tile-step-btn',
              'aria-label': 'Agregar uno',
              text: '+',
              onClick: () => {
                baseItem.cantidad++;
                renderPos();
              }
            })
          );
        } else if (prod.categoria === 'burgers') {
          footerNode = el('div', { className: 'pos-tile-actions' },
            el('button', {
              type: 'button',
              className: 'tile-mini-btn primary',
              text: '+ Agregar',
              onClick: () => handleTileTap(prod)
            }),
            el('button', {
              type: 'button',
              className: 'tile-mini-btn',
              text: '+Carne',
              onClick: () => {
                addToCart(prod, { extraCarnes: 1, sabores: [] });
                toast(`+1 ${prod.nombre} (+1 carne)`);
              }
            })
          );
        } else {
          footerNode = el('div', { className: 'pos-tile-actions' },
            el('button', {
              type: 'button',
              className: 'tile-mini-btn primary',
              text: prod.categoria === 'boneless' ? 'Elegir sabores' : '+ Agregar',
              onClick: () => handleTileTap(prod)
            })
          );
        }

        return el('div', {
          className: 'pos-tile' + (qtyInCart > 0 ? ' in-cart' : ''),
          dataset: { cat: prod.categoria }
        },
          el('button', {
            type: 'button',
            className: 'pos-tile-main',
            onClick: () => handleTileTap(prod)
          },
            el('span', { className: 'pos-tile-top' },
              el('span', { className: 'pos-tile-cat', text: catLabel }),
              qtyInCart > 0 ? el('span', { className: 'pos-tile-badge', text: `×${qtyInCart}` }) : null
            ),
            el('span', { className: 'pos-tile-name', text: prod.nombre }),
            el('span', { className: 'pos-tile-price', text: money(prod.precio) })
          ),
          footerNode
        );
      })
    );
  }

  renderCartBar();
}

function handleTileTap(prod) {
  if (prod.categoria === 'boneless') {
    openBonelessPicker(prod);
    return;
  }
  addToCart(prod, { extraCarnes: 0, sabores: [] });
  toast(`+1 ${prod.nombre}`);
}

function openBonelessPicker(prod) {
  const chosen = new Set();
  const statusEl = el('p', { className: 'muted', text: 'Elige hasta 2 sabores (opcional)' });

  const chips = BONELESS_FLAVORS.map(flavor => {
    const btn = el('button', {
      type: 'button',
      className: 'choice-chip',
      text: flavor,
      onClick: () => {
        if (chosen.has(flavor)) {
          chosen.delete(flavor);
          btn.classList.remove('active');
        } else {
          if (chosen.size >= 2) {
            toast('Máximo 2 sabores por orden');
            return;
          }
          chosen.add(flavor);
          btn.classList.add('active');
        }
        statusEl.textContent = chosen.size
          ? `Seleccionados (${chosen.size}/2): ${[...chosen].join(' + ')}`
          : 'Elige hasta 2 sabores (opcional)';
      }
    });
    return btn;
  });

  openModal(prod.nombre, [
    statusEl,
    el('div', { className: 'choice-grid' }, chips),
    el('button', {
      type: 'button',
      className: 'btn btn-lime btn-lg full',
      text: `Agregar · ${money(prod.precio)}`,
      onClick: () => {
        const sabores = [...chosen];
        addToCart(prod, { extraCarnes: 0, sabores });
        closeModal();
        toast(`+1 ${prod.nombre}${sabores.length ? ' (' + sabores.join('/') + ')' : ''}`);
      }
    })
  ]);
}

function makeCartKey(prodId, extraCarnes, sabores) {
  return `${prodId}|e:${extraCarnes}|s:${[...sabores].sort().join(',')}`;
}

function addToCart(prod, { extraCarnes = 0, sabores = [] }) {
  const key = makeCartKey(prod.id, extraCarnes, sabores);
  const existing = state.cart.find(c => c.key === key);
  if (existing) {
    existing.cantidad++;
  } else {
    state.cart.push({
      key,
      productoId: prod.id,
      nombre: prod.nombre,
      categoria: prod.categoria,
      precioBase: prod.precio,
      extraCarnes,
      sabores,
      cantidad: 1
    });
  }
  renderPos();
}

function getCartUnitPrice(item) {
  return item.precioBase + (item.extraCarnes * EXTRA_CARNE_PRICE);
}

function getCartTotal() {
  return state.cart.reduce((sum, item) => sum + getCartUnitPrice(item) * item.cantidad, 0);
}

function renderCartBar() {
  const totalCount = state.cart.reduce((sum, i) => sum + i.cantidad, 0);
  const bar = $('pos-cart-bar');
  if (totalCount === 0 || state.activeTab !== 'vender') {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  $('cart-count').textContent = String(totalCount);
  $('cart-total').textContent = money(getCartTotal());
  const preview = $('cart-preview');
  if (preview) {
    preview.textContent = state.cart.map(i => `${i.cantidad}× ${i.nombre}`).join(', ');
  }
}

function buildToggle(options, current, onChange) {
  return el('div', { className: 'pay-toggle' },
    options.map(opt =>
      el('button', {
        type: 'button',
        className: 'seg-btn' + (current === opt ? ' active' : ''),
        text: opt,
        onClick: () => onChange(opt)
      })
    )
  );
}

function openCartModal() {
  if (!state.cart.length) return;

  const listNodes = state.cart.map((item, idx) => {
    const unit = getCartUnitPrice(item);
    const subParts = [];
    if (item.sabores.length) subParts.push(`Sabores: ${item.sabores.join(' + ')}`);
    if (item.extraCarnes > 0) subParts.push(`+${item.extraCarnes} carne extra (+${money(item.extraCarnes * EXTRA_CARNE_PRICE)})`);
    subParts.push(`${money(unit)} c/u`);

    let burgerQuick = null;
    if (item.categoria === 'burgers') {
      const base = getBaseCarnes(item.productoId);
      const toTriple = Math.max(1, 3 - base);
      burgerQuick = el('div', { className: 'choice-grid' },
        el('button', {
          type: 'button',
          className: 'btn btn-soft btn-sm',
          text: item.extraCarnes === 0 ? '+1 Carne ($35)' : `Carne extra (${item.extraCarnes}) +1`,
          onClick: () => {
            item.extraCarnes = Math.min(4, item.extraCarnes + 1);
            item.key = makeCartKey(item.productoId, item.extraCarnes, item.sabores);
            renderCartBar();
            openCartModal();
          }
        }),
        item.extraCarnes !== toTriple
          ? el('button', {
              type: 'button',
              className: 'btn btn-soft btn-sm',
              text: `Hacer Triple (+${money(toTriple * EXTRA_CARNE_PRICE)})`,
              onClick: () => {
                item.extraCarnes = toTriple;
                item.key = makeCartKey(item.productoId, item.extraCarnes, item.sabores);
                renderCartBar();
                openCartModal();
              }
            })
          : el('button', {
              type: 'button',
              className: 'btn btn-soft btn-sm',
              text: 'Quitar extra',
              onClick: () => {
                item.extraCarnes = 0;
                item.key = makeCartKey(item.productoId, item.extraCarnes, item.sabores);
                renderCartBar();
                openCartModal();
              }
            })
      );
    }

    return el('div', { className: 'stack' },
      el('div', { className: 'cart-item' },
        el('div', { className: 'cart-item-info' },
          el('span', { className: 'cart-item-title', text: item.nombre }),
          el('span', { className: 'cart-item-sub', text: subParts.join(' · ') })
        ),
        el('div', { className: 'qty-box' },
          el('button', {
            type: 'button',
            className: 'qty-btn',
            'aria-label': 'Restar',
            text: '−',
            onClick: () => {
              item.cantidad--;
              if (item.cantidad <= 0) state.cart.splice(idx, 1);
              renderPos();
              if (state.cart.length) openCartModal();
              else closeModal();
            }
          }),
          el('span', { className: 'qty-num', text: item.cantidad }),
          el('button', {
            type: 'button',
            className: 'qty-btn',
            'aria-label': 'Sumar',
            text: '+',
            onClick: () => {
              item.cantidad++;
              renderPos();
              openCartModal();
            }
          })
        )
      ),
      burgerQuick
    );
  });

  const confirmBtn = el('button', {
    type: 'button',
    className: 'btn btn-lime btn-lg full',
    text: `Confirmar venta · ${money(getCartTotal())}`,
    onClick: () => handleConfirmSale(confirmBtn)
  });

  openModal('Confirmar venta', [
    el('div', { className: 'stack' }, listNodes),
    el('div', { className: 'stack' },
      el('span', { className: 'kicker', text: 'MÉTODO DE PAGO' }),
      buildToggle(['Efectivo', 'Transferencia'], state.checkoutPayMethod, val => {
        state.checkoutPayMethod = val;
        openCartModal();
      })
    ),
    el('div', { className: 'stack' },
      el('span', { className: 'kicker', text: 'ORIGEN DEL PEDIDO' }),
      buildToggle(['Local', 'WhatsApp'], state.checkoutOrigin, val => {
        state.checkoutOrigin = val;
        openCartModal();
      })
    ),
    confirmBtn,
    el('button', {
      type: 'button',
      className: 'btn btn-danger full',
      text: 'Vaciar carrito',
      onClick: () => {
        state.cart = [];
        closeModal();
        renderPos();
      }
    })
  ]);
}

async function handleConfirmSale(btn) {
  if (!state.cart.length) return;
  btn.disabled = true;
  btn.textContent = 'Registrando venta…';

  try {
    const descuentosMap = {};
    const items = state.cart.map(item => {
      const receta = getRecetaForProduct(item.productoId);
      for (const ing of receta) {
        descuentosMap[ing.insumoId] = (descuentosMap[ing.insumoId] || 0) + (Number(ing.cantidad) * item.cantidad);
      }
      if (item.extraCarnes > 0) {
        descuentosMap[EXTRA_CARNE_INSUMO_ID] = (descuentosMap[EXTRA_CARNE_INSUMO_ID] || 0) + (item.extraCarnes * item.cantidad);
      }
      const unit = getCartUnitPrice(item);
      return {
        productoId: item.productoId,
        nombre: item.nombre,
        cantidad: item.cantidad,
        precio_unitario: unit,
        subtotal: unit * item.cantidad,
        extra_carnes: item.extraCarnes,
        sabores: item.sabores
      };
    });

    const total = getCartTotal();
    await registrarVenta({
      items,
      total,
      metodoPago: state.checkoutPayMethod,
      origen: state.checkoutOrigin,
      descuentosMap
    });

    state.cart = [];
    closeModal();
    renderPos();
    toast(`Venta registrada (${money(total)}) · Inventario actualizado`);
  } catch (err) {
    console.error('[POS] Error al confirmar venta:', err);
    toast('Error al registrar la venta. Revisa tu conexión.');
    btn.disabled = false;
    btn.textContent = `Confirmar venta · ${money(getCartTotal())}`;
  }
}

$('btn-open-cart').addEventListener('click', openCartModal);
$('pos-search')?.addEventListener('input', e => {
  state.posQuery = e.target.value || '';
  renderPos();
});
$('top-sales-pill')?.addEventListener('click', () => switchTab('corte'));

$('btn-seed-all').addEventListener('click', async () => {
  const btn = $('btn-seed-all');
  btn.disabled = true;
  btn.textContent = 'Precargando…';
  try {
    const res = await precargarMenuYRecetas();
    toast(`Listo: +${res.insumosAltas} insumos, +${res.productosAltas} productos, +${res.recetasAltas} recetas`);
  } catch (err) {
    console.error('[Seed] Error:', err);
    toast('No se pudo precargar. Revisa permisos de Firestore.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Precargar ahora';
  }
});

// =========================================================================
// 2. PESTAÑA GASTOS Y SALARIOS
// =========================================================================
function renderGastos() {
  // Estado del salario de hoy
  const hoyKey = todayKey();
  const salarioHoy = state.movsHoy.find(m => m.tipo === 'salario' && (m.fecha_clave === hoyKey || !m.fecha_clave));
  const salaryCard = document.querySelector('.salary-hero');
  const salaryChip = $('salary-chip');
  const salaryBig = $('salary-big-amount');
  const btnPay = $('btn-pay-salary');

  if (salaryBig) salaryBig.textContent = money(salarioHoy ? salarioHoy.monto : state.salaryAmount);

  if (salarioHoy) {
    salaryCard?.classList.add('paid');
    if (salaryChip) {
      salaryChip.textContent = 'Pagado hoy ✓';
      salaryChip.className = 'status-chip paid';
    }
    $('salary-status').textContent = `Pagado hoy vía ${salarioHoy.metodo_pago}`;
    btnPay.disabled = true;
    btnPay.textContent = `Turno de hoy pagado (${money(salarioHoy.monto)}) ✓`;
  } else {
    salaryCard?.classList.remove('paid');
    if (salaryChip) {
      salaryChip.textContent = 'Pendiente hoy';
      salaryChip.className = 'status-chip pending';
    }
    $('salary-status').textContent = '1 empleado · Pago diario';
    btnPay.disabled = false;
    btnPay.textContent = `Pagar turno empleado (${money(state.salaryAmount)})`;
  }

  // Botones rápidos de gastos frecuentes
  const EXP_ICONS = { verdura: '🥬', gas: '🔥', aceite: '🛢️', hielo: '🧊', desechables: '📦' };
  $('quick-expenses').replaceChildren(
    ...QUICK_EXPENSES.map(exp =>
      el('button', {
        type: 'button',
        className: 'quick-btn' + (exp.featured ? ' featured' : ''),
        dataset: { exp: exp.id },
        onClick: () => openQuickExpenseModal(exp.label)
      },
        el('span', { text: `${EXP_ICONS[exp.id] || ''} ${exp.label}${exp.featured ? ' (Principal)' : ''}`.trim() }),
        exp.featured ? el('span', { className: 'quick-btn-hint', text: '+ Monto →' }) : null
      )
    )
  );

  // Select de compra de insumos
  const select = $('compra-insumo');
  const prevVal = select.value;
  const sortedInsumos = [...state.insumos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  select.replaceChildren(
    ...(sortedInsumos.length
      ? sortedInsumos.map(ins =>
          el('option', {
            value: ins.id,
            text: `${ins.nombre} (${ins.stock_actual} ${ins.unidad})`
          })
        )
      : [el('option', { value: '', text: 'Primero carga el inventario' })])
  );
  if (prevVal && sortedInsumos.some(i => i.id === prevVal)) {
    select.value = prevVal;
  }
  updateCompraUnitLabel();
}

function updateCompraUnitLabel() {
  const ins = getInsumoMap().get($('compra-insumo').value);
  $('compra-cant-label').textContent = ins ? `Cantidad (${ins.unidad})` : 'Cantidad';
  const prevBox = $('compra-preview');
  const qty = Number($('compra-cantidad').value);
  if (prevBox) {
    if (ins && qty > 0) {
      const nuevo = Number((Number(ins.stock_actual) + qty).toFixed(2));
      prevBox.textContent = `Stock de ${ins.nombre}: ${ins.stock_actual} → ${nuevo} ${ins.unidad}`;
      prevBox.hidden = false;
    } else {
      prevBox.hidden = true;
    }
  }
}

$('compra-insumo').addEventListener('change', updateCompraUnitLabel);
$('compra-cantidad').addEventListener('input', updateCompraUnitLabel);

$('salary-pay-toggle').addEventListener('click', e => {
  const btn = e.target.closest('button[data-pay]');
  if (!btn) return;
  state.salaryPayMethod = btn.dataset.pay;
  [...$('salary-pay-toggle').children].forEach(b => b.classList.toggle('active', b === btn));
});

$('compra-pay-toggle').addEventListener('click', e => {
  const btn = e.target.closest('button[data-pay]');
  if (!btn) return;
  state.compraPayMethod = btn.dataset.pay;
  [...$('compra-pay-toggle').children].forEach(b => b.classList.toggle('active', b === btn));
});

$('btn-edit-salary').addEventListener('click', () => {
  const input = el('input', {
    type: 'number',
    min: '1',
    step: 'any',
    inputmode: 'decimal',
    value: String(state.salaryAmount)
  });
  openModal('Monto del turno', [
    el('label', { className: 'field' },
      el('span', { text: 'Pago diario por empleado ($ MXN)' }),
      input
    ),
    el('button', {
      type: 'button',
      className: 'btn btn-lime btn-lg full',
      text: 'Guardar monto',
      onClick: () => {
        const val = Number(input.value);
        if (!val || val <= 0) return toast('Ingresa un monto válido');
        state.salaryAmount = val;
        try { localStorage.setItem(SALARY_STORAGE_KEY, String(val)); } catch {}
        closeModal();
        renderGastos();
        toast(`Turno configurado en ${money(val)}`);
      }
    })
  ]);
  input.focus();
});

$('btn-pay-salary').addEventListener('click', async () => {
  const btn = $('btn-pay-salary');
  btn.disabled = true;
  btn.textContent = 'Registrando pago…';
  try {
    await registrarMovimiento({
      tipo: 'salario',
      categoria: 'Salario',
      descripcion: 'Pago turno empleado',
      monto: state.salaryAmount,
      metodoPago: state.salaryPayMethod,
      fechaClave: todayKey()
    });
    toast(`Salario pagado (${money(state.salaryAmount)})`);
  } catch (err) {
    console.error('[Salario] Error:', err);
    toast('No se pudo registrar el salario.');
    renderGastos();
  }
});

function openQuickExpenseModal(categoria) {
  let metodo = 'Efectivo';
  const montoInput = el('input', {
    type: 'number',
    min: '1',
    step: 'any',
    inputmode: 'decimal',
    placeholder: 'Ej. 150',
    required: true
  });
  const notaInput = el('input', {
    type: 'text',
    maxlength: '80',
    placeholder: 'Nota breve (opcional)'
  });

  const payWrap = el('div', { className: 'pay-toggle' });
  const renderPayToggle = () => {
    payWrap.replaceChildren(
      ...['Efectivo', 'Transferencia'].map(m =>
        el('button', {
          type: 'button',
          className: 'seg-btn' + (metodo === m ? ' active' : ''),
          text: m,
          onClick: () => {
            metodo = m;
            renderPayToggle();
          }
        })
      )
    );
  };
  renderPayToggle();

  const submitBtn = el('button', {
    type: 'submit',
    className: 'btn btn-lime btn-lg full',
    text: `Registrar gasto · ${categoria}`
  });

  const form = el('form', {
    className: 'stack',
    onSubmit: async e => {
      e.preventDefault();
      const monto = Number(montoInput.value);
      if (!monto || monto <= 0) return toast('Ingresa un monto válido');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Guardando…';
      try {
        const nota = notaInput.value.trim();
        await registrarMovimiento({
          tipo: 'gasto',
          categoria,
          descripcion: nota ? `${categoria}: ${nota}` : categoria,
          monto,
          metodoPago: metodo
        });
        closeModal();
        toast(`Gasto registrado: ${categoria} (${money(monto)})`);
      } catch (err) {
        console.error('[Gasto] Error:', err);
        toast('Error al registrar el gasto.');
        submitBtn.disabled = false;
        submitBtn.textContent = `Registrar gasto · ${categoria}`;
      }
    }
  },
    el('label', { className: 'field' }, el('span', { text: 'Monto ($ MXN)' }), montoInput),
    payWrap,
    el('label', { className: 'field' }, el('span', { text: 'Nota (opcional)' }), notaInput),
    submitBtn
  );

  openModal(`Gasto: ${categoria}`, form);
  montoInput.focus();
}

$('form-compra').addEventListener('submit', async e => {
  e.preventDefault();
  const insumoId = $('compra-insumo').value;
  const cantidad = Number($('compra-cantidad').value);
  const monto = Number($('compra-monto').value);
  const ins = getInsumoMap().get(insumoId);

  if (!ins) return toast('Selecciona un insumo válido.');
  if (!cantidad || cantidad <= 0) return toast('Ingresa una cantidad mayor a 0.');
  if (!monto || monto <= 0) return toast('Ingresa el costo de la compra.');

  const btn = $('btn-submit-compra');
  btn.disabled = true;
  btn.textContent = 'Guardando compra…';
  try {
    await registrarCompraInsumo({
      insumoId: ins.id,
      insumoNombre: ins.nombre,
      unidad: ins.unidad,
      cantidad,
      monto,
      metodoPago: state.compraPayMethod
    });
    $('compra-cantidad').value = '';
    $('compra-monto').value = '';
    toast(`+${cantidad} ${ins.unidad} de ${ins.nombre} · Gasto ${money(monto)}`);
  } catch (err) {
    console.error('[Compra] Error:', err);
    toast('No se pudo registrar la compra.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sumar stock y registrar gasto';
  }
});

// =========================================================================
// 2B. ESCANEO DE TICKETS CON IA (COMPRESIÓN + CONFIRMACIÓN BATCH)
// =========================================================================
const TICKET_EXPENSE_CATEGORIES = ['Verdura', 'Gas', 'Aceite', 'Hielo', 'Desechables', 'Otro'];
const CANONICAL_INSUMO_IDS = new Set(INITIAL_INSUMOS.map(i => i.id));
const WEIGHT_KEYWORDS = [
  'cebolla', 'tomate', 'jitomate', 'lechuga', 'chile', 'jalapeno', 'cilantro',
  'limon', 'aguacate', 'papa', 'papas', 'queso asadero', 'queso fundir',
  'carne molida', 'molida', 'harina', 'azucar', 'sal', 'tajin'
];

function isSlicedByStripInsumo(ins) {
  if (!ins) return false;
  if (ins.id === 'tocino') return true;
  const norm = normalizeExactInsumoName(ins.nombre);
  return norm.includes('tocino');
}
const LIQUID_KEYWORDS = [
  'salsa', 'aceite', 'aderezo', 'ranch', 'bbq', 'buffalo', 'catsup',
  'mostaza', 'mayonesa', 'leche', 'crema', 'agua', 'refresco'
];

function normalizeExactInsumoName(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function suggestUnitForName(nombre) {
  const norm = String(nombre || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!norm.trim()) return 'pza';
  if (LIQUID_KEYWORDS.some(k => norm.includes(k))) return 'ml';
  if (WEIGHT_KEYWORDS.some(k => norm.includes(k))) return 'g';
  return 'pza';
}

function isLikelyWeightInsumo(ins) {
  if (!ins || ins.unidad !== 'pza') return false;
  const stock = Number(ins.stock_actual) || 0;
  if (stock > 0 && !Number.isInteger(stock)) return true;
  const norm = String(ins.nombre || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  // Excluir insumos intencionalmente contados por pieza (ej. tocino solo si tiene decimal)
  const produceWords = ['cebolla', 'tomate', 'jitomate', 'lechuga', 'chile', 'jalapeno', 'cilantro', 'limon', 'aguacate', 'papa'];
  return produceWords.some(k => norm.includes(k));
}

function findDuplicateInsumoGroups(insumos) {
  const groups = new Map();
  for (const ins of insumos) {
    const key = normalizeExactInsumoName(ins.nombre);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(ins);
  }
  const result = [];
  for (const [key, list] of groups.entries()) {
    if (list.length < 2) continue;
    list.sort((a, b) => {
      const aCanon = CANONICAL_INSUMO_IDS.has(a.id) ? 0 : 1;
      const bCanon = CANONICAL_INSUMO_IDS.has(b.id) ? 0 : 1;
      if (aCanon !== bCanon) return aCanon - bCanon;
      return (Number(b.stock_actual) || 0) - (Number(a.stock_actual) || 0);
    });
    result.push({ key, items: list });
  }
  return result;
}

async function compressImageToBase64(file, maxWidth = 1200, quality = 0.75) {
  let source = null;
  let objectUrl = null;
  let srcW = 0;
  let srcH = 0;

  try {
    if (typeof createImageBitmap === 'function') {
      source = await createImageBitmap(file);
      srcW = source.width;
      srcH = source.height;
    } else {
      objectUrl = URL.createObjectURL(file);
      source = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
        img.src = objectUrl;
      });
      srcW = source.naturalWidth || source.width;
      srcH = source.naturalHeight || source.height;
    }

    if (!srcW || !srcH) {
      throw new Error('La imagen no tiene dimensiones válidas.');
    }

    const scale = srcW > maxWidth ? (maxWidth / srcW) : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('El navegador no soporta canvas para comprimir la foto.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(source, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    if (!base64) throw new Error('No se pudo codificar la foto del ticket.');
    return base64;
  } finally {
    if (source && typeof source.close === 'function') {
      try { source.close(); } catch {}
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function setTicketScanLoading(isLoading, message = 'Leyendo ticket…') {
  const btn = $('btn-scan-ticket');
  const statusBox = $('ticket-scan-status');
  const statusText = $('ticket-scan-status-text');
  if (btn) {
    btn.disabled = isLoading;
    btn.textContent = isLoading ? 'Leyendo ticket…' : '📷 Escanear Ticket';
  }
  if (statusText) statusText.textContent = message;
  if (statusBox) statusBox.hidden = !isLoading;
}

function openTicketConfirmModal(ticketData) {
  const insumoMap = getInsumoMap();
  const sortedInsumos = [...state.insumos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  let tienda = String(ticketData?.tienda || '').trim();
  const totalDetectado = Number(ticketData?.total_ticket) || 0;
  let metodoPago = 'Efectivo';

  const rawItems = Array.isArray(ticketData?.items) ? ticketData.items : [];
  const rows = rawItems.map(it => {
    const validInsumo = Boolean(it.es_insumo && it.insumo_id && insumoMap.has(it.insumo_id));
    const cat = TICKET_EXPENSE_CATEGORIES.includes(it.categoria_gasto) ? it.categoria_gasto : 'Otro';
    return {
      checked: true,
      descripcion: String(it.descripcion_ticket || '').trim(),
      esInsumo: validInsumo,
      insumoId: validInsumo ? it.insumo_id : '',
      categoriaGasto: cat,
      cantidad: validInsumo ? (Number(it.cantidad_stock) || 1) : 0,
      cantidadTicket: Number(it.cantidad_ticket) || 0,
      unidadTicket: String(it.unidad_ticket || ''),
      requiereRevision: Boolean(it.requiere_revision),
      notaRevision: String(it.nota_revision || '').trim(),
      cambiarUnidadA: null,
      monto: Number(it.monto) || 0
    };
  });

  if (rows.length === 0) {
    rows.push({
      checked: true,
      descripcion: '',
      esInsumo: false,
      insumoId: '',
      categoriaGasto: 'Otro',
      cantidad: 0,
      cantidadTicket: 0,
      unidadTicket: '',
      requiereRevision: false,
      notaRevision: '',
      cambiarUnidadA: null,
      monto: totalDetectado || 0
    });
  }

  const tiendaInput = el('input', {
    type: 'text',
    maxlength: '80',
    placeholder: 'Tienda / proveedor (opcional)',
    value: tienda,
    onInput: () => { tienda = tiendaInput.value; }
  });

  const listWrap = el('div', { className: 'ticket-items-list' });
  const totalLabelEl = el('span', { text: 'Total marcado' });
  const totalValueEl = el('strong', { text: '$0' });
  const payWrap = el('div', { className: 'pay-toggle' });
  const confirmBtn = el('button', {
    type: 'button',
    className: 'btn btn-lime btn-lg full',
    text: 'Confirmar y Guardar Todo'
  });

  function updateSummary() {
    const selected = rows.filter(r => r.checked);
    const sum = selected.reduce((acc, r) => acc + (Number(r.monto) || 0), 0);
    const insCount = selected.filter(r => r.esInsumo && r.insumoId).length;
    totalLabelEl.textContent = `${selected.length} ${selected.length === 1 ? 'ítem' : 'ítems'} marcados` +
      (insCount > 0 ? ` · ${insCount} al stock` : '');
    totalValueEl.textContent = money(sum);
    confirmBtn.disabled = selected.length === 0;
  }

  function renderPayToggle() {
    payWrap.replaceChildren(
      ...['Efectivo', 'Transferencia'].map(m =>
        el('button', {
          type: 'button',
          className: 'seg-btn' + (metodoPago === m ? ' active' : ''),
          text: m,
          onClick: () => {
            metodoPago = m;
            renderPayToggle();
          }
        })
      )
    );
  }

  function buildDestSelect(row, onDestChange) {
    const currentVal = (row.esInsumo && row.insumoId)
      ? `ins:${row.insumoId}`
      : `cat:${row.categoriaGasto || 'Otro'}`;

    const optInsumos = el('optgroup', { label: 'Sumar a Inventario (Insumo)' },
      sortedInsumos.map(ins =>
        el('option', {
          value: `ins:${ins.id}`,
          text: `${ins.nombre} (${ins.unidad})`,
          selected: currentVal === `ins:${ins.id}`
        })
      )
    );

    const optGastos = el('optgroup', { label: 'Gasto General' },
      TICKET_EXPENSE_CATEGORIES.map(cat =>
        el('option', {
          value: `cat:${cat}`,
          text: `Gasto: ${cat}`,
          selected: currentVal === `cat:${cat}`
        })
      )
    );

    const sel = el('select', {
      'aria-label': 'Destino del artículo',
      onChange: () => {
        const val = sel.value;
        row.cambiarUnidadA = null;
        if (val.startsWith('ins:')) {
          row.esInsumo = true;
          row.insumoId = val.slice(4);
          const targetIns = insumoMap.get(row.insumoId);
          if (targetIns?.unidad === 'g' && row.unidadTicket === 'kg' && row.cantidadTicket > 0) {
            row.cantidad = Math.round(row.cantidadTicket * 1000);
          } else if (targetIns?.unidad === 'ml' && row.unidadTicket === 'L' && row.cantidadTicket > 0) {
            row.cantidad = Math.round(row.cantidadTicket * 1000);
          } else if (!row.cantidad || row.cantidad <= 0) {
            row.cantidad = 1;
          }
        } else {
          row.esInsumo = false;
          row.insumoId = '';
          row.categoriaGasto = val.slice(4) || 'Otro';
        }
        onDestChange();
      }
    }, sortedInsumos.length ? [optInsumos, optGastos] : [optGastos]);

    sel.value = currentVal;
    return sel;
  }

  function getRowWarning(row) {
    if (!row.checked || !row.esInsumo || !row.insumoId) return null;
    const ins = insumoMap.get(row.insumoId);
    if (!ins) return null;
    const unit = row.cambiarUnidadA || ins.unidad || 'pza';
    const cant = Number(row.cantidad) || 0;

    if (unit === 'pza') {
      if ((row.unidadTicket === 'kg' || row.unidadTicket === 'g') && !row.stripsConfirmed) {
        const pesoTxt = row.cantidadTicket > 0 ? `${row.cantidadTicket} ${row.unidadTicket}` : row.unidadTicket;
        if (isSlicedByStripInsumo(ins)) {
          return {
            kind: 'bacon_weight_to_strips',
            text: row.notaRevision || `Comprado por peso (${pesoTxt}). Confirma cuántas tiras/rebanadas de tocino son en total.`
          };
        }
        return {
          kind: 'weight_in_pza',
          text: row.notaRevision || `El ticket viene por peso (${pesoTxt}), pero "${ins.nombre}" está en pza.`
        };
      }
      if (cant > 0 && !Number.isInteger(cant)) {
        if (isSlicedByStripInsumo(ins)) {
          return {
            kind: 'bacon_weight_to_strips',
            text: `"${ins.nombre}" se cuenta por tiras enteras (pza), no en decimales (${cant}). Elige o escribe las tiras.`
          };
        }
        return {
          kind: 'decimal_pza',
          text: `"${ins.nombre}" está en piezas (pza) pero tiene cantidad decimal (${cant}). Cámbialo a gramos (g) o captura piezas enteras.`
        };
      }
      if (row.unidadTicket === 'paq' && row.cantidadTicket > 0 && cant === row.cantidadTicket) {
        return {
          kind: 'pack_in_pza',
          text: row.notaRevision || `El ticket indica ${row.cantidadTicket} paquete(s). Confirma cuántas piezas (pza) trae en total.`
        };
      }
      if (row.requiereRevision && row.notaRevision) {
        return { kind: 'generic', text: row.notaRevision };
      }
    }
    return null;
  }

  function computeSuggestedGrams(row) {
    if (row.unidadTicket === 'kg' && row.cantidadTicket > 0) return Math.round(row.cantidadTicket * 1000);
    if (row.unidadTicket === 'g' && row.cantidadTicket > 0) return Math.round(row.cantidadTicket);
    const c = Number(row.cantidad) || 0;
    if (c > 0 && c < 25) return Math.round(c * 1000);
    return Math.max(1, Math.round(c));
  }

  function renderRows() {
    listWrap.replaceChildren(
      ...rows.map(row => {
        const rowCard = el('div', { className: 'ticket-row' });
        const warnSlot = el('div');

        const chk = el('input', {
          type: 'checkbox',
          className: 'ticket-check',
          checked: row.checked,
          'aria-label': 'Incluir este artículo',
          onChange: () => {
            row.checked = chk.checked;
            refreshRowState();
            updateSummary();
          }
        });

        const descInput = el('input', {
          type: 'text',
          className: 'ticket-desc-input',
          placeholder: 'Descripción del ticket',
          maxlength: '120',
          value: row.descripcion,
          onInput: () => { row.descripcion = descInput.value; }
        });

        const controlsWrap = el('div', {
          className: 'ticket-row-controls' + (row.esInsumo ? '' : ' no-qty')
        });

        const qtyLabel = el('span');
        const qtyInput = el('input', {
          type: 'number',
          min: '0.01',
          step: 'any',
          inputmode: 'decimal',
          value: row.esInsumo ? String(row.cantidad || '') : '',
          placeholder: '0',
          onInput: () => {
            row.cantidad = Number(qtyInput.value) || 0;
            refreshRowState();
          }
        });
        const qtyField = el('label', { className: 'ticket-mini-field', hidden: !row.esInsumo }, qtyLabel, qtyInput);

        const montoInput = el('input', {
          type: 'number',
          min: '0.01',
          step: 'any',
          inputmode: 'decimal',
          value: row.monto > 0 ? String(row.monto) : '',
          placeholder: '0',
          onInput: () => {
            row.monto = Number(montoInput.value) || 0;
            updateSummary();
          }
        });
        const montoField = el('label', { className: 'ticket-mini-field' },
          el('span', { text: 'Monto ($)' }),
          montoInput
        );

        const destSelect = buildDestSelect(row, () => {
          qtyInput.value = row.esInsumo ? String(row.cantidad || 1) : '';
          refreshRowState();
          updateSummary();
        });
        const destField = el('label', { className: 'ticket-mini-field' },
          el('span', { text: 'Destino' }),
          destSelect
        );

        function refreshRowState() {
          const ins = row.esInsumo ? insumoMap.get(row.insumoId) : null;
          const unit = row.cambiarUnidadA || ins?.unidad || 'pza';
          const warn = getRowWarning(row);

          rowCard.classList.toggle('is-insumo', row.esInsumo);
          rowCard.classList.toggle('unchecked', !row.checked);
          rowCard.classList.toggle('has-warn', Boolean(warn));
          controlsWrap.classList.toggle('no-qty', !row.esInsumo);
          qtyField.hidden = !row.esInsumo;
          qtyInput.step = unit === 'pza' ? '1' : 'any';
          qtyLabel.textContent = row.esInsumo
            ? (row.cambiarUnidadA ? `Cant. (${unit} • actualizará)` : `Cant. (${unit})`)
            : 'Cantidad';

          if (!warn) {
            warnSlot.replaceChildren();
            warnSlot.hidden = true;
            return;
          }

          const actionBtns = [];
          if (warn.kind === 'bacon_weight_to_strips') {
            const grams = computeSuggestedGrams(row);
            const kg = grams / 1000;
            const opts = [
              { label: `~${Math.max(1, Math.round(kg * 28))} tiras (gruesas)`, val: Math.max(1, Math.round(kg * 28)) },
              { label: `~${Math.max(1, Math.round(kg * 32))} tiras (estándar)`, val: Math.max(1, Math.round(kg * 32)), primary: true },
              { label: `~${Math.max(1, Math.round(kg * 38))} tiras (delgadas)`, val: Math.max(1, Math.round(kg * 38)) }
            ];
            opts.forEach(opt => {
              actionBtns.push(
                el('button', {
                  type: 'button',
                  className: 'ticket-fix-btn' + (opt.primary ? '' : ' soft'),
                  text: opt.label,
                  onClick: () => {
                    row.cantidad = opt.val;
                    row.stripsConfirmed = true;
                    row.requiereRevision = false;
                    qtyInput.value = String(opt.val);
                    refreshRowState();
                    updateSummary();
                  }
                })
              );
            });
          } else if (warn.kind === 'weight_in_pza' || warn.kind === 'decimal_pza') {
            const grams = computeSuggestedGrams(row);
            actionBtns.push(
              el('button', {
                type: 'button',
                className: 'ticket-fix-btn',
                text: `Cambiar a gramos (${grams} g)`,
                onClick: () => {
                  row.cambiarUnidadA = 'g';
                  row.cantidad = grams;
                  row.requiereRevision = false;
                  qtyInput.value = String(grams);
                  refreshRowState();
                  updateSummary();
                }
              }),
              el('button', {
                type: 'button',
                className: 'ticket-fix-btn soft',
                text: 'Pasar a Gasto: Verdura',
                onClick: () => {
                  row.esInsumo = false;
                  row.insumoId = '';
                  row.cambiarUnidadA = null;
                  row.categoriaGasto = 'Verdura';
                  destSelect.value = 'cat:Verdura';
                  refreshRowState();
                  updateSummary();
                }
              })
            );
          } else if (warn.kind === 'pack_in_pza') {
            const packs = Math.max(1, Math.round(row.cantidadTicket || 1));
            [8, 12, 16, 20].forEach(perPack => {
              const totalPzas = packs * perPack;
              actionBtns.push(
                el('button', {
                  type: 'button',
                  className: 'ticket-fix-btn soft',
                  text: `×${perPack} (${totalPzas} pza)`,
                  onClick: () => {
                    row.cantidad = totalPzas;
                    row.requiereRevision = false;
                    qtyInput.value = String(totalPzas);
                    refreshRowState();
                    updateSummary();
                  }
                })
              );
            });
          }

          warnSlot.hidden = false;
          warnSlot.replaceChildren(
            el('div', { className: 'ticket-warn-box' },
              el('span', { text: `⚠️ ${warn.text}` }),
              actionBtns.length ? el('div', { className: 'ticket-warn-actions' }, actionBtns) : null
            )
          );
        }

        const ticketTag = (row.cantidadTicket > 0 && row.unidadTicket && row.unidadTicket !== 'otro')
          ? el('span', { className: 'ticket-meta-tag', text: `Ticket: ${row.cantidadTicket} ${row.unidadTicket}` })
          : null;

        controlsWrap.append(destField, qtyField, montoField);
        rowCard.append(
          el('div', { className: 'ticket-row-head' }, chk, descInput),
          ticketTag,
          controlsWrap,
          warnSlot
        );
        refreshRowState();
        return rowCard;
      })
    );
    updateSummary();
  }

  confirmBtn.addEventListener('click', async () => {
    const selected = rows.filter(r => r.checked);
    if (!selected.length) return toast('Marca al menos un artículo para guardar.');

    const payloadItems = [];
    for (const r of selected) {
      const monto = Number(r.monto);
      if (!monto || monto <= 0) {
        return toast(`Revisa el monto de "${r.descripcion || 'un artículo'}".`);
      }
      if (r.esInsumo && r.insumoId) {
        const cant = Number(r.cantidad);
        if (!cant || cant <= 0) {
          return toast(`Ingresa la cantidad de stock para "${r.descripcion || 'un insumo'}".`);
        }
        const ins = insumoMap.get(r.insumoId);
        if (!ins) {
          return toast('Uno de los insumos seleccionados ya no existe.');
        }
        const unidadFinal = r.cambiarUnidadA || ins.unidad || 'pza';
        if (unidadFinal === 'pza' && !Number.isInteger(cant)) {
          return toast(`"${ins.nombre}" está en pza y tiene decimal (${cant}). Cámbialo a gramos (g) o ingresa piezas enteras.`);
        }
        payloadItems.push({
          esInsumo: true,
          insumoId: ins.id,
          insumoNombre: ins.nombre,
          unidad: ins.unidad,
          cambiarUnidadA: r.cambiarUnidadA || null,
          cantidad: cant,
          cantidadTicket: r.cantidadTicket || 0,
          unidadTicket: r.unidadTicket || '',
          monto,
          descripcion: r.descripcion
        });
      } else {
        payloadItems.push({
          esInsumo: false,
          categoriaGasto: r.categoriaGasto || 'Otro',
          descripcion: r.descripcion,
          monto
        });
      }
    }

    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Guardando en Firestore…';
    try {
      const res = await registrarTicketBatch({
        tienda,
        metodoPago,
        items: payloadItems
      });
      closeModal();
      const stockTxt = res.insumosActualizados > 0
        ? ` · ${res.insumosActualizados} ${res.insumosActualizados === 1 ? 'insumo sumado' : 'insumos sumados'}`
        : '';
      const unitTxt = res.unidadesCorregidas > 0
        ? ` · ${res.unidadesCorregidas} unidad(es) a g`
        : '';
      toast(`Ticket guardado: ${res.movimientosCreados} movs${stockTxt}${unitTxt}`);
    } catch (err) {
      console.error('[TicketBatch] Error:', err);
      toast(err?.message || 'Error al guardar el ticket.');
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Confirmar y Guardar Todo';
    }
  });

  renderPayToggle();
  renderRows();

  const metaChildren = [tiendaInput];
  if (totalDetectado > 0) {
    metaChildren.push(el('span', { className: 'ticket-detected-pill', text: `Ticket: ${money(totalDetectado)}` }));
  }

  openModal('Confirmación de Ticket', [
    rawItems.length === 0
      ? el('p', { className: 'muted', text: 'No se detectaron líneas claras en el ticket. Puedes capturarlas manualmente abajo:' })
      : el('p', { className: 'muted', text: 'Desmarca artículos personales y ajusta insumos, cantidades o montos antes de guardar.' }),
    el('div', { className: 'ticket-meta-bar' }, metaChildren),
    listWrap,
    el('button', {
      type: 'button',
      className: 'btn btn-soft btn-sm full',
      text: '+ Agregar línea manual',
      onClick: () => {
        rows.push({
          checked: true,
          descripcion: '',
          esInsumo: false,
          insumoId: '',
          categoriaGasto: 'Otro',
          cantidad: 0,
          cantidadTicket: 0,
          unidadTicket: '',
          requiereRevision: false,
          notaRevision: '',
          cambiarUnidadA: null,
          monto: 0
        });
        renderRows();
      }
    }),
    el('div', { className: 'ticket-total-box' }, totalLabelEl, totalValueEl),
    el('div', { className: 'stack' },
      el('span', { className: 'kicker', text: 'MÉTODO DE PAGO' }),
      payWrap
    ),
    confirmBtn
  ]);
}

async function handleTicketFileChange(file) {
  if (!file) return;
  setTicketScanLoading(true, 'Comprimiendo foto y leyendo ticket…');

  openModal('Escaneando ticket', [
    el('div', { className: 'ticket-loading-box' },
      el('span', { className: 'scan-spinner', 'aria-hidden': 'true' }),
      el('strong', { text: 'Leyendo ticket…' }),
      el('p', { className: 'muted', text: 'Identificando artículos, cantidades y coincidencias con tu inventario.' })
    )
  ]);

  try {
    const imageBase64 = await compressImageToBase64(file, 1200, 0.75);
    const insumosPayload = state.insumos.map(i => ({
      id: i.id,
      nombre: i.nombre,
      unidad: i.unidad
    }));

    const res = await fetch('/api/escanear-ticket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, insumos: insumosPayload })
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      throw new Error(data?.error || `Error del servidor (${res.status}).`);
    }

    openTicketConfirmModal(data);
  } catch (err) {
    console.error('[TicketScan] Error:', err);
    closeModal();
    toast(err?.message || 'No se pudo leer el ticket. Intenta con una foto más nítida.');
  } finally {
    setTicketScanLoading(false);
    const input = $('ticket-file-input');
    if (input) input.value = '';
  }
}

$('btn-scan-ticket')?.addEventListener('click', () => {
  $('ticket-file-input')?.click();
});

$('ticket-file-input')?.addEventListener('change', e => {
  const file = e.target.files?.[0];
  if (file) handleTicketFileChange(file);
});

// =========================================================================
// 3. PESTAÑA INVENTARIO (SEMÁFORO, LISTA DE SÚPER Y RECETAS)
// =========================================================================
function renderInventario() {
  const isEmpty = state.insumos.length === 0;
  $('inv-empty-box').hidden = !isEmpty;

  const dupGroups = findDuplicateInsumoGroups(state.insumos);
  const weightIssues = state.insumos.filter(isLikelyWeightInsumo);
  const healthBanner = $('inv-health-banner');
  if (healthBanner) {
    const hasIssues = dupGroups.length > 0 || weightIssues.length > 0;
    healthBanner.hidden = !hasIssues;
    if (hasIssues) {
      const parts = [];
      if (dupGroups.length) {
        const sample = dupGroups[0].items.map(i => i.nombre).join(' / ');
        parts.push(`${dupGroups.length} duplicado(s) (${sample})`);
      }
      if (weightIssues.length) {
        parts.push(`${weightIssues.length} insumo(s) por peso guardados en pza`);
      }
      $('inv-health-title').textContent = '⚠️ Inconsistencias detectadas en inventario';
      $('inv-health-desc').textContent = parts.join(' · ');
    }
  }

  const missingCount = INITIAL_INSUMOS.filter(i => !state.insumos.some(x => x.id === i.id)).length;
  $('btn-sync-missing').hidden = isEmpty || missingCount === 0;
  if (missingCount > 0) {
    $('btn-sync-missing').textContent = `+ ${missingCount} faltantes`;
  }

  let redCount = 0;
  let amberCount = 0;
  let okCount = 0;
  const superItems = [];

  for (const ins of state.insumos) {
    const st = getStockStatus(ins);
    if (st === 'red') { redCount++; superItems.push({ ...ins, st }); }
    else if (st === 'amber') { amberCount++; superItems.push({ ...ins, st }); }
    else okCount++;
  }

  $('super-count').textContent = String(superItems.length);
  const invDot = $('nav-inv-dot');
  if (invDot) invDot.hidden = redCount === 0;

  const makeKpiFilter = (key, count, label, cls) => el('button', {
    type: 'button',
    className: `traffic-kpi ${cls}` + (state.invFilter === key ? ' selected' : ''),
    onClick: () => {
      state.invFilter = state.invFilter === key ? 'all' : key;
      renderInventario();
    }
  },
    el('strong', { text: count }),
    el('span', { text: label })
  );

  $('traffic-summary').replaceChildren(
    makeKpiFilter('red', redCount, 'Crítico', 'red'),
    makeKpiFilter('amber', amberCount, 'Bajo', 'amber'),
    makeKpiFilter('ok', okCount, 'Óptimo', 'ok')
  );

  const filterLabels = {
    all: 'Mostrando todo el inventario',
    red: 'Filtro: Solo críticos (toca de nuevo para ver todo)',
    amber: 'Filtro: Solo por acabarse (toca de nuevo para ver todo)',
    ok: 'Filtro: Solo óptimos (toca de nuevo para ver todo)'
  };
  const filterLbl = $('inv-filter-label');
  if (filterLbl) filterLbl.textContent = filterLabels[state.invFilter] || filterLabels.all;

  // Lista agrupada por categoría
  const grouped = new Map();
  for (const cat of INSUMO_CATEGORIES) grouped.set(cat, []);
  for (const ins of state.insumos) {
    if (state.invFilter !== 'all' && getStockStatus(ins) !== state.invFilter) continue;
    const cat = ins.categoria || 'Otros';
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat).push(ins);
  }

  const listNodes = [];
  for (const [cat, items] of grouped.entries()) {
    if (!items.length) continue;
    items.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    listNodes.push(el('div', { className: 'inv-group-title', text: cat }));
    for (const ins of items) {
      const st = getStockStatus(ins);
      const minVal = Math.max(1, Number(ins.stock_minimo) || 1);
      const ratio = Math.max(4, Math.min(100, Math.round((Number(ins.stock_actual) / (minVal * 1.5)) * 100)));
      const fillBar = el('div', { className: `stock-fill ${st}` });
      fillBar.style.width = `${ratio}%`;

      const quickStep = ins.unidad === 'pza' ? 5 : 250;
      listNodes.push(
        el('div', { className: `inv-row status-${st}` },
          el('div', { className: 'inv-row-top' },
            el('button', {
              type: 'button',
              className: 'inv-info-btn',
              onClick: () => openInsumoModal(ins)
            },
              el('span', { className: 'inv-name', text: ins.nombre }),
              el('span', { className: 'inv-sub', text: `Mínimo: ${ins.stock_minimo} ${ins.unidad} · Toca para editar` })
            ),
            el('div', { className: 'inv-right-actions' },
              el('span', { className: `stock-pill ${st}`, text: `${ins.stock_actual} ${ins.unidad}` }),
              el('button', {
                type: 'button',
                className: 'quick-add-stock',
                title: `Sumar ${quickStep} ${ins.unidad}`,
                text: `+${quickStep}`,
                onClick: async () => {
                  try {
                    const nuevo = Number((Number(ins.stock_actual) + quickStep).toFixed(2));
                    await guardarInsumo(ins.id, { ...ins, stock_actual: nuevo });
                    toast(`${ins.nombre}: ${nuevo} ${ins.unidad}`);
                  } catch {
                    toast('Error al sumar stock');
                  }
                }
              })
            )
          ),
          el('div', { className: 'stock-track' }, fillBar)
        )
      );
    }
  }
  $('inv-list').replaceChildren(...listNodes);

  // Sub-vista: Lista de súper (solo rojo y amarillo)
  superItems.sort((a, b) => (a.st === b.st ? a.nombre.localeCompare(b.nombre, 'es') : (a.st === 'red' ? -1 : 1)));
  if (!superItems.length) {
    $('super-list').replaceChildren(
      el('p', { className: 'muted', text: 'Todo el inventario está arriba del mínimo.' })
    );
  } else {
    $('super-list').replaceChildren(
      ...superItems.map(ins =>
        el('div', { className: `inv-row status-${ins.st}` },
          el('div', { className: 'inv-info' },
            el('span', { className: 'inv-name', text: ins.nombre }),
            el('span', { className: 'inv-sub', text: `Hay ${ins.stock_actual} ${ins.unidad} · Mínimo ${ins.stock_minimo} ${ins.unidad}` })
          ),
          el('span', {
            className: `stock-pill ${ins.st}`,
            text: ins.st === 'red' ? 'Urgente' : 'Por acabarse'
          })
        )
      )
    );
  }

  // Sub-vista: Recetas
  const catalog = getDisplayCatalog();
  const insumoMap = getInsumoMap();
  $('recetas-list').replaceChildren(
    ...catalog.map(prod => {
      const rec = getRecetaForProduct(prod.id);
      const tags = rec.length
        ? rec.map(r => {
            const ins = insumoMap.get(r.insumoId);
            const label = ins ? `${r.cantidad} ${ins.unidad} ${ins.nombre}` : `${r.cantidad} × ${r.insumoId}`;
            return el('span', { className: 'recipe-tag', text: label });
          })
        : [el('span', { className: 'muted', text: 'Sin receta configurada' })];

      return el('div', { className: 'recipe-card' },
        el('div', { className: 'card-head' },
          el('strong', { text: `${prod.nombre} (${money(prod.precio)})` }),
          el('button', {
            type: 'button',
            className: 'btn btn-soft btn-sm',
            text: 'Editar',
            onClick: () => openRecipeModal(prod)
          })
        ),
        el('div', { className: 'recipe-tags' }, tags)
      );
    })
  );
}

function openInsumoModal(existing = null) {
  const isNew = !existing;
  let userPickedUnit = Boolean(existing);
  const nombreInput = el('input', { type: 'text', required: true, value: existing?.nombre || '', placeholder: 'Ej. Jamón' });
  const catSelect = el('select', { required: true },
    INSUMO_CATEGORIES.map(c => el('option', { value: c, text: c, selected: (existing?.categoria || 'Proteínas') === c }))
  );
  const UNIT_LABELS = {
    pza: 'pza (piezas enteras)',
    g: 'g (gramos / peso)',
    ml: 'ml (mililitros / líquidos)'
  };
  const unidadSelect = el('select', {
    required: true,
    onChange: () => { userPickedUnit = true; }
  },
    ['pza', 'g', 'ml'].map(u => el('option', { value: u, text: UNIT_LABELS[u], selected: (existing?.unidad || 'pza') === u }))
  );
  if (isNew) {
    nombreInput.addEventListener('input', () => {
      if (userPickedUnit) return;
      unidadSelect.value = suggestUnitForName(nombreInput.value);
    });
  }
  const stockInput = el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', required: true, value: String(existing?.stock_actual ?? 0) });
  const minInput = el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', required: true, value: String(existing?.stock_minimo ?? 10) });

  const saveBtn = el('button', { type: 'submit', className: 'btn btn-lime btn-lg full', text: 'Guardar insumo' });

  const form = el('form', {
    className: 'stack',
    onSubmit: async e => {
      e.preventDefault();
      const nombre = nombreInput.value.trim();
      if (!nombre) return toast('Escribe un nombre');
      if (isNew) {
        const key = normalizeExactInsumoName(nombre);
        const dup = state.insumos.find(i => normalizeExactInsumoName(i.nombre) === key);
        if (dup) {
          return toast(`Ya existe "${dup.nombre}" (${dup.unidad}). Usa un nombre diferente o edítalo.`);
        }
      }
      saveBtn.disabled = true;
      saveBtn.textContent = 'Guardando…';
      try {
        const id = existing ? existing.id : slugify(nombre);
        await guardarInsumo(id, {
          nombre,
          categoria: catSelect.value,
          unidad: unidadSelect.value,
          stock_actual: Number(stockInput.value) || 0,
          stock_minimo: Number(minInput.value) || 0
        });
        closeModal();
        toast(isNew ? `Insumo creado: ${nombre}` : `Stock actualizado: ${nombre}`);
      } catch (err) {
        console.error('[Insumo] Error:', err);
        toast('Error al guardar el insumo.');
        saveBtn.disabled = false;
        saveBtn.textContent = 'Guardar insumo';
      }
    }
  },
    el('label', { className: 'field' }, el('span', { text: 'Nombre' }), nombreInput),
    el('div', { className: 'field-row' },
      el('label', { className: 'field' }, el('span', { text: 'Categoría' }), catSelect),
      el('label', { className: 'field' }, el('span', { text: 'Unidad' }), unidadSelect)
    ),
    el('div', { className: 'field-row' },
      el('label', { className: 'field' }, el('span', { text: 'Stock actual' }), stockInput),
      el('label', { className: 'field' }, el('span', { text: 'Stock mínimo' }), minInput)
    ),
    saveBtn,
    !isNew
      ? el('button', {
          type: 'button',
          className: 'btn btn-danger full',
          text: 'Eliminar insumo',
          onClick: () => confirmDeleteInsumo(existing)
        })
      : null
  );

  openModal(isNew ? 'Nuevo insumo' : existing.nombre, form);
}

function confirmDeleteInsumo(ins) {
  const recetasConInsumo = [];
  for (const [prodId, ings] of state.recetas.entries()) {
    if (ings.some(i => i.insumoId === ins.id)) recetasConInsumo.push(prodId);
  }

  const warningText = recetasConInsumo.length
    ? `Se eliminará "${ins.nombre}" del inventario y también se quitará de ${recetasConInsumo.length} receta(s). El historial de gastos en Corte se conserva.`
    : `Se eliminará "${ins.nombre}" del inventario. El historial de gastos en Corte se conserva.`;

  const delBtn = el('button', {
    type: 'button',
    className: 'btn btn-danger btn-lg full',
    text: `Sí, eliminar "${ins.nombre}"`,
    onClick: async () => {
      delBtn.disabled = true;
      delBtn.textContent = 'Eliminando…';
      try {
        const res = await eliminarInsumo(ins.id);
        closeModal();
        const recTxt = res.recetasActualizadas > 0
          ? ` · ${res.recetasActualizadas} receta(s) actualizadas`
          : '';
        toast(`Insumo eliminado: ${ins.nombre}${recTxt}`);
      } catch (err) {
        console.error('[Eliminar insumo] Error:', err);
        toast('No se pudo eliminar el insumo.');
        delBtn.disabled = false;
        delBtn.textContent = `Sí, eliminar "${ins.nombre}"`;
      }
    }
  });

  openModal('¿Eliminar insumo?', [
    el('p', { text: warningText }),
    delBtn,
    el('button', {
      type: 'button',
      className: 'btn btn-soft full',
      text: 'Cancelar',
      onClick: () => openInsumoModal(ins)
    })
  ]);
}

function openInventoryCleanupModal() {
  const dupGroups = findDuplicateInsumoGroups(state.insumos);
  const weightIssues = state.insumos.filter(isLikelyWeightInsumo);
  const nodes = [];

  if (dupGroups.length) {
    nodes.push(el('span', { className: 'kicker', text: 'INSUMOS DUPLICADOS' }));
    nodes.push(el('p', { className: 'muted', text: 'Elige el insumo principal a conservar; el duplicado se fusionará (stock, recetas y movimientos históricos).' }));

    for (const group of dupGroups) {
      let targetId = group.items[0].id;
      let sumarStock = true;
      const radioName = 'dup-' + group.key.replace(/\s+/g, '-');

      const sumChk = el('input', {
        type: 'checkbox',
        checked: true,
        onChange: () => { sumarStock = sumChk.checked; }
      });

      const mergeBtn = el('button', {
        type: 'button',
        className: 'btn btn-lime btn-sm full',
        text: `Fusionar en "${group.items[0].nombre}"`,
        onClick: async () => {
          const sources = group.items.filter(i => i.id !== targetId);
          if (!sources.length) return;
          mergeBtn.disabled = true;
          mergeBtn.textContent = 'Fusionando…';
          try {
            let movs = 0;
            let recs = 0;
            for (const src of sources) {
              const res = await fusionarInsumos({ sourceId: src.id, targetId, sumarStock });
              movs += res.movimientosActualizados;
              recs += res.recetasActualizadas;
            }
            toast(`Fusionado · ${movs} movs y ${recs} recetas actualizados`);
            closeModal();
          } catch (err) {
            console.error('[Fusionar] Error:', err);
            toast(err?.message || 'No se pudo fusionar el insumo.');
            mergeBtn.disabled = false;
            mergeBtn.textContent = 'Reintentar fusión';
          }
        }
      });

      const optionNodes = group.items.map((ins, idx) => {
        const radio = el('input', {
          type: 'radio',
          name: radioName,
          checked: idx === 0,
          onChange: () => {
            targetId = ins.id;
            mergeBtn.textContent = `Fusionar en "${ins.nombre}"`;
          }
        });
        const badge = CANONICAL_INSUMO_IDS.has(ins.id) ? ' · principal' : '';
        return el('div', { className: 'dup-option' },
          el('label', null,
            radio,
            el('div', null,
              el('strong', { text: ins.nombre }),
              el('small', { text: `ID: ${ins.id}${badge} · Stock: ${ins.stock_actual} ${ins.unidad}` })
            )
          )
        );
      });

      nodes.push(
        el('div', { className: 'dup-group-card' },
          ...optionNodes,
          el('label', { className: 'muted dup-sum-check' },
            sumChk,
            'Sumar el stock del duplicado al principal'
          ),
          mergeBtn
        )
      );
    }
  }

  if (weightIssues.length) {
    nodes.push(el('span', { className: 'kicker', text: 'UNIDADES POR PESO GUARDADAS EN PZA' }));
    nodes.push(el('p', { className: 'muted', text: 'Estos insumos tienen stock decimal o suelen comprarse por kilo/gramo, pero están configurados en piezas (pza).' }));

    for (const ins of weightIssues) {
      const stockNum = Number(ins.stock_actual) || 0;
      const isBacon = isSlicedByStripInsumo(ins);

      if (isBacon) {
        const estTiras = stockNum > 0 && stockNum < 25
          ? Math.max(1, Math.round(stockNum * 32))
          : Math.max(1, Math.round(stockNum));
        const fixBaconBtn = el('button', {
          type: 'button',
          className: 'btn btn-dark btn-sm',
          text: `Guardar ${estTiras} tiras`,
          onClick: async () => {
            fixBaconBtn.disabled = true;
            fixBaconBtn.textContent = 'Guardando…';
            try {
              await guardarInsumo(ins.id, {
                ...ins,
                unidad: 'pza',
                stock_actual: estTiras
              });
              toast(`${ins.nombre} corregido a ${estTiras} pza (tiras)`);
              closeModal();
            } catch (err) {
              console.error('[Tocino] Error:', err);
              toast('No se pudo actualizar.');
              fixBaconBtn.disabled = false;
            }
          }
        });
        nodes.push(
          el('div', { className: 'dup-option' },
            el('div', null,
              el('strong', { text: ins.nombre }),
              el('small', { text: `Actual: ${ins.stock_actual} pza (decimal) · Se mantiene en tiras (pza)` })
            ),
            fixBaconBtn
          )
        );
        continue;
      }

      const convertedStock = (stockNum > 0 && stockNum < 25 && !Number.isInteger(stockNum))
        ? Math.round(stockNum * 1000)
        : Math.round(stockNum);

      const fixBtn = el('button', {
        type: 'button',
        className: 'btn btn-dark btn-sm',
        text: `Pasar a g (${convertedStock} g)`,
        onClick: async () => {
          fixBtn.disabled = true;
          fixBtn.textContent = 'Actualizando…';
          try {
            const minActual = Number(ins.stock_minimo) || 0;
            const nuevoMin = minActual > 0 && minActual < 50 ? 500 : minActual;
            await guardarInsumo(ins.id, {
              ...ins,
              unidad: 'g',
              stock_actual: convertedStock,
              stock_minimo: nuevoMin
            });
            toast(`${ins.nombre} actualizado a gramos (${convertedStock} g)`);
            closeModal();
          } catch (err) {
            console.error('[Unidad] Error:', err);
            toast('No se pudo cambiar la unidad.');
            fixBtn.disabled = false;
          }
        }
      });

      nodes.push(
        el('div', { className: 'dup-option' },
          el('div', null,
            el('strong', { text: ins.nombre }),
            el('small', { text: `Actual: ${ins.stock_actual} ${ins.unidad} · Mínimo: ${ins.stock_minimo}` })
          ),
          fixBtn
        )
      );
    }
  }

  if (!nodes.length) {
    nodes.push(el('p', { className: 'muted', text: 'No hay duplicados ni unidades inconsistentes.' }));
  }

  openModal('Limpieza de inventario', nodes);
}

function openRecipeModal(prod) {
  const rows = getRecetaForProduct(prod.id).map(r => ({ insumoId: r.insumoId, cantidad: r.cantidad }));
  const sortedInsumos = [...state.insumos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  const listWrap = el('div', { className: 'stack' });

  function renderRows() {
    if (!rows.length) {
      listWrap.replaceChildren(el('p', { className: 'muted', text: 'Agrega los insumos que descuenta este producto.' }));
      return;
    }
    listWrap.replaceChildren(
      ...rows.map((row, idx) => {
        const sel = el('select', {
          onChange: () => { row.insumoId = sel.value; }
        },
          sortedInsumos.map(ins =>
            el('option', {
              value: ins.id,
              text: `${ins.nombre} (${ins.unidad})`,
              selected: ins.id === row.insumoId
            })
          )
        );
        const qty = el('input', {
          type: 'number',
          min: '0.01',
          step: 'any',
          inputmode: 'decimal',
          value: String(row.cantidad),
          onInput: () => { row.cantidad = Number(qty.value) || 0; }
        });
        const del = el('button', {
          type: 'button',
          className: 'icon-btn-dark',
          'aria-label': 'Quitar ingrediente',
          onClick: () => {
            rows.splice(idx, 1);
            renderRows();
          }
        }, svgIcon('x'));

        return el('div', { className: 'recipe-editor-row' }, sel, qty, del);
      })
    );
  }

  renderRows();

  const saveBtn = el('button', {
    type: 'button',
    className: 'btn btn-lime btn-lg full',
    text: 'Guardar receta',
    onClick: async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Guardando…';
      try {
        await guardarReceta(prod.id, rows);
        closeModal();
        toast(`Receta guardada: ${prod.nombre}`);
      } catch (err) {
        console.error('[Receta] Error:', err);
        toast('No se pudo guardar la receta.');
        saveBtn.disabled = false;
        saveBtn.textContent = 'Guardar receta';
      }
    }
  });

  openModal(`Receta: ${prod.nombre}`, [
    listWrap,
    el('button', {
      type: 'button',
      className: 'btn btn-soft full',
      text: '+ Agregar insumo',
      onClick: () => {
        if (!sortedInsumos.length) return toast('Primero carga el inventario.');
        rows.push({ insumoId: sortedInsumos[0].id, cantidad: 1 });
        renderRows();
      }
    }),
    saveBtn
  ]);
}

$('inv-subtabs').addEventListener('click', e => {
  const btn = e.target.closest('button[data-sub]');
  if (!btn) return;
  state.invSubTab = btn.dataset.sub;
  [...$('inv-subtabs').children].forEach(b => {
    const active = b === btn;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  $('sub-stock').hidden = state.invSubTab !== 'stock';
  $('sub-super').hidden = state.invSubTab !== 'super';
  $('sub-recetas').hidden = state.invSubTab !== 'recetas';
});

async function handleLoadInsumos(btn) {
  btn.disabled = true;
  const prevText = btn.textContent;
  btn.textContent = 'Cargando…';
  try {
    const n = await cargarInventarioInicial();
    toast(n > 0 ? `Se cargaron ${n} insumos iniciales` : 'El inventario ya tiene todos los insumos');
  } catch (err) {
    console.error('[Insumos] Error:', err);
    toast('Error al cargar inventario inicial.');
  } finally {
    btn.disabled = false;
    btn.textContent = prevText;
  }
}

$('btn-load-insumos').addEventListener('click', () => handleLoadInsumos($('btn-load-insumos')));
$('btn-sync-missing').addEventListener('click', () => handleLoadInsumos($('btn-sync-missing')));
$('btn-new-insumo').addEventListener('click', () => openInsumoModal(null));
$('btn-fix-inv-health')?.addEventListener('click', openInventoryCleanupModal);

$('btn-seed-recetas').addEventListener('click', async () => {
  const btn = $('btn-seed-recetas');
  btn.disabled = true;
  btn.textContent = 'Cargando…';
  try {
    const res = await precargarMenuYRecetas({ forzarRecetas: true });
    toast(`Recetas sincronizadas (${res.recetasAltas}) · Insumos +${res.insumosAltas}`);
  } catch (err) {
    console.error('[Recetas] Error:', err);
    toast('No se pudieron precargar las recetas.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Precargar recetas';
  }
});

$('btn-copy-super').addEventListener('click', async () => {
  const rojos = state.insumos.filter(i => getStockStatus(i) === 'red');
  const amarillos = state.insumos.filter(i => getStockStatus(i) === 'amber');
  if (!rojos.length && !amarillos.length) {
    return toast('No hay faltantes para comprar.');
  }
  const lines = ['🛒 *LISTA DE SÚPER — EL FLACO TUX*', ''];
  if (rojos.length) {
    lines.push('🔴 *URGENTE (en 0 o bajo mínimo):*');
    rojos.forEach(i => lines.push(`• ${i.nombre} (hay ${i.stock_actual} ${i.unidad}, mín ${i.stock_minimo})`));
    lines.push('');
  }
  if (amarillos.length) {
    lines.push('🟡 *POR ACABARSE:*');
    amarillos.forEach(i => lines.push(`• ${i.nombre} (hay ${i.stock_actual} ${i.unidad}, mín ${i.stock_minimo})`));
  }
  const text = lines.join('\n');
  try {
    await navigator.clipboard.writeText(text);
    toast('Lista copiada para WhatsApp');
  } catch {
    openModal('Copiar lista de súper', [
      el('p', { className: 'muted', text: 'Selecciona y copia el texto:' }),
      el('textarea', { rows: '10', value: text })
    ]);
  }
});

// =========================================================================
// 4. PESTAÑA CORTE DEL DÍA
// =========================================================================
function renderCorte() {
  let ventasTotal = 0;
  let gastosTotal = 0;
  let salariosTotal = 0;

  let efIn = 0;
  let efOut = 0;
  let trIn = 0;
  let trOut = 0;

  const productTotals = new Map();

  for (const v of state.ventasPeriodo) {
    const monto = Number(v.total) || 0;
    ventasTotal += monto;
    if (v.metodo_pago === 'Transferencia') trIn += monto;
    else efIn += monto;

    for (const item of (v.items || [])) {
      const key = item.nombre || item.productoId;
      const cur = productTotals.get(key) || { nombre: key, qty: 0, total: 0 };
      cur.qty += Number(item.cantidad) || 0;
      cur.total += Number(item.subtotal) || 0;
      productTotals.set(key, cur);
    }
  }

  for (const m of state.movsPeriodo) {
    const monto = Number(m.monto) || 0;
    if (m.tipo === 'salario') salariosTotal += monto;
    else gastosTotal += monto;

    if (m.metodo_pago === 'Transferencia') trOut += monto;
    else efOut += monto;
  }

  const neta = ventasTotal - gastosTotal - salariosTotal;
  const margen = ventasTotal > 0 ? Math.round((neta / ventasTotal) * 100) : 0;
  const marginEl = $('kpi-margin');
  if (marginEl) marginEl.textContent = `${margen >= 0 ? '+' : ''}${margen}% margen`;

  $('kpi-neta').textContent = money(neta);
  $('kpi-ventas').textContent = money(ventasTotal);
  $('kpi-gastos').textContent = money(gastosTotal);
  $('kpi-salarios').textContent = money(salariosTotal);

  $('cash-efectivo').textContent = money(efIn - efOut);
  $('cash-efectivo-det').textContent = `+${money(efIn)} / -${money(efOut)}`;
  $('cash-transfer').textContent = money(trIn - trOut);
  $('cash-transfer-det').textContent = `+${money(trIn)} / -${money(trOut)}`;

  const efBar = $('split-bar-ef');
  const trBar = $('split-bar-tr');
  if (efBar && trBar) {
    const totalIn = efIn + trIn;
    const efPct = totalIn > 0 ? Math.round((efIn / totalIn) * 100) : 50;
    efBar.style.width = `${efPct}%`;
    trBar.style.width = `${100 - efPct}%`;
  }

  // Top 5 productos con barra proporcional
  const top5 = [...productTotals.values()]
    .sort((a, b) => b.qty - a.qty || b.total - a.total)
    .slice(0, 5);

  if (!top5.length) {
    $('top-products').replaceChildren(el('p', { className: 'muted', text: 'Sin ventas en este periodo.' }));
  } else {
    const maxQty = Math.max(1, top5[0].qty);
    $('top-products').replaceChildren(
      ...top5.map((item, idx) => {
        const fill = el('div', { className: 'top-bar-fill' });
        fill.style.width = `${Math.max(12, Math.round((item.qty / maxQty) * 100))}%`;
        return el('div', { className: 'top-item' },
          el('div', { className: 'top-row' },
            el('span', { className: 'top-rank', text: idx + 1 }),
            el('span', { className: 'top-name', text: item.nombre }),
            el('span', { className: 'top-qty', text: `${item.qty} pz · ${money(item.total)}` })
          ),
          el('div', { className: 'top-bar-track' }, fill)
        );
      })
    );
  }

  // Historial combinado
  const history = [
    ...state.ventasPeriodo.map(v => ({ kind: 'venta', ts: v.fecha?.toMillis?.() || Date.now(), data: v })),
    ...state.movsPeriodo.map(m => ({ kind: 'mov', ts: m.fecha?.toMillis?.() || Date.now(), data: m }))
  ].sort((a, b) => b.ts - a.ts);

  $('history-count').textContent = `${history.length} registros`;

  if (!history.length) {
    $('history-list').replaceChildren(el('p', { className: 'muted', text: 'No hay registros en este periodo.' }));
    return;
  }

  $('history-list').replaceChildren(
    ...history.map(entry => {
      if (entry.kind === 'venta') {
        const v = entry.data;
        const resumen = (v.items || []).map(i => {
          const extra = i.extra_carnes ? ` (+${i.extra_carnes}c)` : '';
          const sab = i.sabores?.length ? ` [${i.sabores.join('/')}]` : '';
          return `${i.cantidad}× ${i.nombre}${extra}${sab}`;
        }).join(', ');

        return el('div', { className: 'hist-row in' },
          el('div', { className: 'hist-info' },
            el('span', { className: 'hist-title', text: resumen || 'Venta POS' }),
            el('span', { className: 'hist-meta', text: `${formatShortDate(v.fecha)} · ${v.metodo_pago} · ${v.origen || 'Local'}` })
          ),
          el('div', { className: 'hist-right' },
            el('span', { className: 'hist-amount in', text: `+${money(v.total)}` }),
            el('button', {
              type: 'button',
              className: 'hist-del',
              text: 'Anular',
              onClick: () => confirmCancelVenta(v)
            })
          )
        );
      }

      const m = entry.data;
      return el('div', { className: 'hist-row out' },
        el('div', { className: 'hist-info' },
          el('span', { className: 'hist-title', text: m.descripcion || m.categoria }),
          el('span', { className: 'hist-meta', text: `${formatShortDate(m.fecha)} · ${m.metodo_pago} · ${m.categoria}` })
        ),
        el('div', { className: 'hist-right' },
          el('span', { className: 'hist-amount out', text: `-${money(m.monto)}` }),
          el('button', {
            type: 'button',
            className: 'hist-del',
            text: 'Eliminar',
            onClick: () => confirmCancelMov(m)
          })
        )
      );
    })
  );
}

function confirmCancelVenta(venta) {
  const btn = el('button', {
    type: 'button',
    className: 'btn btn-danger btn-lg full',
    text: `Sí, anular venta (${money(venta.total)})`,
    onClick: async () => {
      btn.disabled = true;
      btn.textContent = 'Revirtiendo stock…';
      try {
        await anularVenta(venta);
        closeModal();
        toast('Venta anulada y stock restaurado');
      } catch (err) {
        console.error('[Anular venta] Error:', err);
        toast('No se pudo anular la venta.');
        btn.disabled = false;
      }
    }
  });

  openModal('¿Anular venta?', [
    el('p', { text: 'Se eliminará esta venta del corte y se devolverán automáticamente los insumos descontados al inventario.' }),
    btn,
    el('button', { type: 'button', className: 'btn btn-soft full', text: 'Cancelar', onClick: closeModal })
  ]);
}

function confirmCancelMov(mov) {
  const btn = el('button', {
    type: 'button',
    className: 'btn btn-danger btn-lg full',
    text: `Sí, eliminar (${money(mov.monto)})`,
    onClick: async () => {
      btn.disabled = true;
      btn.textContent = 'Eliminando…';
      try {
        await anularMovimiento(mov);
        closeModal();
        toast(mov.tipo === 'compra_insumo' ? 'Compra eliminada y stock ajustado' : 'Movimiento eliminado');
      } catch (err) {
        console.error('[Eliminar mov] Error:', err);
        toast('No se pudo eliminar el movimiento.');
        btn.disabled = false;
      }
    }
  });

  openModal('¿Eliminar movimiento?', [
    el('p', {
      text: mov.tipo === 'compra_insumo'
        ? 'Se eliminará este gasto y también se restará del stock la cantidad que se había sumado.'
        : 'Se eliminará este registro del corte del día.'
    }),
    btn,
    el('button', { type: 'button', className: 'btn btn-soft full', text: 'Cancelar', onClick: closeModal })
  ]);
}

$('corte-period').addEventListener('click', e => {
  const btn = e.target.closest('button[data-period]');
  if (!btn) return;
  state.cortePeriod = btn.dataset.period;
  [...$('corte-period').children].forEach(b => b.classList.toggle('active', b === btn));
  subscribePeriodData();
});

// =========================================================================
// NAVEGACIÓN DE PESTAÑAS INFERIORES
// =========================================================================
function switchTab(tab) {
  state.activeTab = tab;
  ['vender', 'gastos', 'inventario', 'corte'].forEach(t => {
    $(`view-${t}`).hidden = t !== tab;
  });
  [...$('bottom-nav').children].forEach(btn => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  renderCartBar();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

$('bottom-nav').addEventListener('click', e => {
  const btn = e.target.closest('button[data-tab]');
  if (!btn) return;
  switchTab(btn.dataset.tab);
});

// =========================================================================
// SUSCRIPCIONES EN TIEMPO REAL Y CICLO DE SESIÓN
// =========================================================================
function clearPeriodSubscriptions() {
  unsubPeriod.forEach(fn => { try { fn(); } catch {} });
  unsubPeriod = [];
}

function subscribePeriodData() {
  clearPeriodSubscriptions();
  const { start, end } = getPeriodRange(state.cortePeriod);
  const onErr = err => console.error('[Firestore period]', err);

  unsubPeriod.push(
    suscribirVentas(start, end, list => {
      state.ventasPeriodo = list;
      renderCorte();
    }, onErr),
    suscribirMovimientos(start, end, list => {
      state.movsPeriodo = list;
      renderCorte();
    }, onErr)
  );
}

function startSubscriptions() {
  stopSubscriptions();
  const onErr = err => {
    console.error('[Firestore]', err);
    toast('Error de sincronización con Firestore');
  };

  const { start: todayStart, end: todayEnd } = getPeriodRange('hoy');

  unsubs.push(
    suscribirProductos(list => {
      state.productos = list;
      renderPos();
      renderInventario();
    }, onErr),
    suscribirInsumos(list => {
      state.insumos = list;
      renderPos();
      renderGastos();
      renderInventario();
    }, onErr),
    suscribirRecetas(map => {
      state.recetas = map;
      renderPos();
      renderInventario();
    }, onErr),
    suscribirVentas(todayStart, todayEnd, list => {
      state.ventasHoy = list;
      const totHoy = list.reduce((acc, v) => acc + (Number(v.total) || 0), 0);
      const pillEl = $('top-sales-today');
      if (pillEl) pillEl.textContent = money(totHoy);
    }, onErr),
    suscribirMovimientos(todayStart, todayEnd, list => {
      state.movsHoy = list;
      renderGastos();
    }, onErr)
  );

  subscribePeriodData();
}

function stopSubscriptions() {
  unsubs.forEach(fn => { try { fn(); } catch {} });
  unsubs = [];
  clearPeriodSubscriptions();
}

function enterApp(user) {
  state.user = user;
  $('user-email').textContent = user.email || 'Conectado';
  $('auth-gate').hidden = true;
  $('app-shell').hidden = false;
  renderPos();
  renderGastos();
  renderInventario();
  renderCorte();
  startSubscriptions();
}

function exitApp() {
  stopSubscriptions();
  state.user = null;
  state.cart = [];
  $('app-shell').hidden = true;
  $('auth-gate').hidden = false;
  $('btn-google').disabled = false;
  $('btn-google').textContent = 'Continuar con Google';
}

const AUTH_ERRORS = {
  'auth/popup-closed-by-user': 'Se cerró la ventana de Google. Intenta de nuevo.',
  'auth/popup-blocked': 'Permite ventanas emergentes para iniciar sesión.',
  'auth/network-request-failed': 'Sin conexión a internet.',
  'permission-denied': 'Tu cuenta de Google no está autorizada para el panel de control.',
  'unverified': 'Usa una cuenta de Google con correo verificado.'
};

$('btn-google').addEventListener('click', async () => {
  const btn = $('btn-google');
  btn.disabled = true;
  btn.textContent = 'Verificando acceso…';
  $('auth-error').textContent = '';
  try {
    const user = await ingresar();
    enterApp(user);
  } catch (err) {
    $('auth-error').textContent = AUTH_ERRORS[err?.code] || 'No pudimos confirmar el acceso. Verifica tu cuenta autorizada y las reglas de Firestore.';
    btn.disabled = false;
    btn.textContent = 'Continuar con Google';
  }
});

$('btn-logout').addEventListener('click', async () => {
  await salir();
  exitApp();
  toast('Sesión cerrada');
});

// Arranque: comprobar si ya hay sesión autorizada activa
(async () => {
  const user = await verificarStaff();
  if (user) {
    enterApp(user);
  } else {
    $('btn-google').disabled = false;
    $('btn-google').textContent = 'Continuar con Google';
  }
})();
