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
  anularMovimiento,
  guardarInsumo,
  guardarReceta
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
// 3. PESTAÑA INVENTARIO (SEMÁFORO, LISTA DE SÚPER Y RECETAS)
// =========================================================================
function renderInventario() {
  const isEmpty = state.insumos.length === 0;
  $('inv-empty-box').hidden = !isEmpty;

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
  const nombreInput = el('input', { type: 'text', required: true, value: existing?.nombre || '', placeholder: 'Ej. Jamón' });
  const catSelect = el('select', { required: true },
    INSUMO_CATEGORIES.map(c => el('option', { value: c, text: c, selected: (existing?.categoria || 'Proteínas') === c }))
  );
  const unidadSelect = el('select', { required: true },
    ['pza', 'g', 'ml'].map(u => el('option', { value: u, text: u, selected: (existing?.unidad || 'pza') === u }))
  );
  const stockInput = el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', required: true, value: String(existing?.stock_actual ?? 0) });
  const minInput = el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', required: true, value: String(existing?.stock_minimo ?? 10) });

  const saveBtn = el('button', { type: 'submit', className: 'btn btn-lime btn-lg full', text: 'Guardar insumo' });

  const form = el('form', {
    className: 'stack',
    onSubmit: async e => {
      e.preventDefault();
      const nombre = nombreInput.value.trim();
      if (!nombre) return toast('Escribe un nombre');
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
    saveBtn
  );

  openModal(isNew ? 'Nuevo insumo' : existing.nombre, form);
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
