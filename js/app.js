'use strict';

const $ = id => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
const BAG_STORAGE_KEY = 'tux_bag_v1';
const CUSTOMER_STORAGE_KEY = 'tux_customer_v1';
const BAG_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_COVER_BYTES = 163840;
const MAX_CONCURRENT_COVERS = 3;
const DUPLICATE_COOLDOWN_MS = 20000;
const EMPTY_IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

const icons = {
  bag: 'M4 7h16l1 14H3z M8 10V6a4 4 0 0 1 8 0v4',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6 6 18',
  down: 'M12 3v17M5 13l7 7 7-7',
  search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  pin: 'M12 22S4 15 4 10a8 8 0 1 1 16 0c0 5-8 12-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  edit: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  fire: 'M12 22c-8 0-10-9-5-14 0 3 2 3 2 3s-1-6 4-9c-1 6 6 7 6 13 0 4-3 7-7 7ZM10 21c-2-3 2-5 2-7 3 3 4 5 2 7',
  all: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  burgers: 'M3 10c0-9 18-9 18 0zM2 13h5l4 2 3-2h8M3 17h18q0 4-4 4H7q-4 0-4-4ZM10 7h.2m4 0h.2',
  combos: 'M2 14c0-6 12-6 12 0zm0 3h12M3 20h10M11 7h11l-2 13h-3M16 7l1-4h4',
  boneless: 'M9 14C5 10 12 2 16 3c10 1 4 16-4 13zM9 14l-4 3c-4-2-4 4 0 3 0 4 6 2 3-1l4-4',
  hotdogs: 'M3 13 13 3q5-4 7 2 5 3 1 7L11 22q-5 3-7-2-5-3-1-7ZM4 19 19 4M7 21 21 7',
  sides: 'M4 10q8 5 16 0l-2 11H6zM7 11 5 4M10 12 9 2M14 12l1-9M17 11l3-8',
  copy: 'M9 9h10v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  check: 'M5 13l4 4L19 7'
};

function svgIcon(key) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.85');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', icons[key] || '');
  svg.appendChild(path);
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
      else if (k === 'checked' || k === 'disabled' || k === 'required' || k === 'hidden' || k === 'selected' || k === 'readOnly') node[k] = Boolean(v);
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

const trustedBlobUrls = new Set();
function registerBlobUrl(blob) {
  const url = URL.createObjectURL(blob);
  trustedBlobUrls.add(url);
  return url;
}

function safeUrl(raw) {
  if (typeof raw !== 'string') return '';
  const value = raw.trim();
  if (!value) return '';
  if (/^assets\/[a-zA-Z0-9_./-]+$/.test(value)) return value;
  if (trustedBlobUrls.has(value)) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') return parsed.href;
  } catch {
    return '';
  }
  return '';
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const money = n => '$' + Number(n.toFixed(2)).toLocaleString('es-MX', {
  minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
  maximumFractionDigits: 2
});
const img = p => safeUrl(p.photo) || safeUrl(p.image) || 'assets/images/el_flaco_tux_logo.png';
const clean = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const cats = {
  all: 'Todo',
  combos: 'Combos',
  burgers: 'Burguers',
  hotdogs: 'Hot Dogs',
  boneless: 'Boneless',
  sides: 'Botanas'
};

// Reemplazar placeholders de iconos estáticos sin innerHTML.
document.querySelectorAll('[data-icon]').forEach(n => {
  n.replaceChildren(svgIcon(n.dataset.icon));
});

const products = MENU_DATA.map(p => ({
  ...p,
  name: p.name.replace(' (combo.sh)', ''),
  sold: false,
  visible: true,
  version: '',
  photo: ''
}));
const product = id => products.find(p => p.id === id);
const special = product('smash-tocino');
const original = p => MENU_DATA.find(x => x.id === p.id);

const PINEAPPLE_IDS = new Set(['smash-hawaiana', 'hotdog-hawaiano', 'hotdog-combinado']);
const EXCLUSION_COMBO_IDS = new Set(['combo-flaco', 'combo-sudo', 'combo-ping', 'combo-cluster']);
const BURGER_COMBO_IDS = new Set(['combo-flaco', 'combo-sudo', 'combo-cluster']);
const UPSELL_IDS = ['papas-gajo', 'aros-cebolla', 'dedos-queso'];

function exclusionsFor(p) {
  const allowed = p.category === 'burgers' || p.category === 'hotdogs' || EXCLUSION_COMBO_IDS.has(p.id);
  if (!allowed) return [];
  return CUSTOM_OPTIONS.exclusions.filter(ex => {
    if (ex.id === 'sin-pina') return PINEAPPLE_IDS.has(p.id);
    if (ex.id === 'sin-cebolla') return p.category === 'burgers' || BURGER_COMBO_IDS.has(p.id);
    return true;
  });
}

// =========================================================================
// HORARIO CONFIGURABLE DE NANCHITAL (America/Mexico_City)
// =========================================================================
const HOURS_STORAGE_KEY = 'tux_hours_v1';
const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const WEEKDAY_MAP = {
  Sun: 'sun', Mon: 'mon', Tue: 'tue', Wed: 'wed', Thu: 'thu', Fri: 'fri', Sat: 'sat'
};
const DAY_LABELS = {
  mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves', fri: 'Viernes', sat: 'Sábado', sun: 'Domingo'
};
const DAY_SHORT = {
  mon: 'lun', tue: 'mar', wed: 'mié', thu: 'jue', fri: 'vie', sat: 'sáb', sun: 'dom'
};
const DAY_SHORT_CAP = {
  mon: 'Lun', tue: 'Mar', wed: 'Mié', thu: 'Jue', fri: 'Vie', sat: 'Sáb', sun: 'Dom'
};

function buildDefaultHoursConfig() {
  const h = typeof STORE_CONFIG !== 'undefined' && STORE_CONFIG?.hours ? STORE_CONFIG.hours : {};
  const openH = Number.isInteger(h.openHour) ? Math.max(0, Math.min(23, h.openHour)) : 18;
  const closeH = Number.isInteger(h.closeHour) ? (h.closeHour === 24 ? 0 : Math.max(0, Math.min(23, h.closeHour))) : 0;
  const closedSet = new Set(Array.isArray(h.closedDays) ? h.closedDays : [1, 2, 3]);
  const jsDayByKey = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  const pad2 = n => String(n).padStart(2, '0');
  const start = `${pad2(openH)}:00`;
  const end = `${pad2(closeH)}:00`;
  const dias = {};
  for (const k of DAY_KEYS) {
    dias[k] = { open: !closedSet.has(jsDayByKey[k]), start, end };
  }
  return { modo: 'auto', nota: '', dias };
}

function isValidTimeStr(v) {
  return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

function normalizeHoursConfig(raw) {
  const base = buildDefaultHoursConfig();
  if (!raw || typeof raw !== 'object') return base;
  const modo = raw.modo === 'open' || raw.modo === 'closed' ? raw.modo : 'auto';
  const nota = typeof raw.nota === 'string' ? raw.nota.trim().slice(0, 160) : '';
  const dias = {};
  const srcDays = raw.dias && typeof raw.dias === 'object' ? raw.dias : {};
  for (const k of DAY_KEYS) {
    const def = base.dias[k];
    const d = srcDays[k];
    dias[k] = d && typeof d === 'object'
      ? {
          open: typeof d.open === 'boolean' ? d.open : def.open,
          start: isValidTimeStr(d.start) ? d.start : def.start,
          end: isValidTimeStr(d.end) ? d.end : def.end
        }
      : { ...def };
  }
  return { modo, nota, dias };
}

function parseMinutes(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function formatTime12(hhmm) {
  const [rawH, rawM] = String(hhmm || '00:00').split(':').map(Number);
  const h = Number.isFinite(rawH) ? rawH : 0;
  const m = Number.isFinite(rawM) ? rawM : 0;
  const period = h >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function joinSpanishList(items) {
  if (!items.length) return '';
  if (items.length === 1) return items[0];
  return items.slice(0, -1).join(', ') + ' y ' + items[items.length - 1];
}

function formatDayKeysGroup(keys, map) {
  const idxs = keys.map(k => DAY_KEYS.indexOf(k)).filter(i => i >= 0).sort((a, b) => a - b);
  if (!idxs.length) return '';
  const runs = [];
  let current = [idxs[0]];
  for (let i = 1; i < idxs.length; i++) {
    if (idxs[i] === current[current.length - 1] + 1) {
      current.push(idxs[i]);
    } else {
      runs.push(current);
      current = [idxs[i]];
    }
  }
  runs.push(current);
  const parts = runs.map(run => {
    if (run.length >= 3) return `${map[DAY_KEYS[run[0]]]} a ${map[DAY_KEYS[run[run.length - 1]]]}`;
    if (run.length === 2) return `${map[DAY_KEYS[run[0]]]} y ${map[DAY_KEYS[run[1]]]}`;
    return map[DAY_KEYS[run[0]]];
  });
  return joinSpanishList(parts);
}

function formatScheduleSummary(cfg = storeHours) {
  const openKeys = DAY_KEYS.filter(k => cfg.dias[k]?.open);
  const closedKeys = DAY_KEYS.filter(k => !cfg.dias[k]?.open);

  if (cfg.modo === 'closed' || !openKeys.length) {
    return {
      shortSummary: 'Cerrado temporalmente',
      fullSummary: cfg.nota || 'Cerrado temporalmente.',
      footerLine: cfg.nota || 'Cerrado temporalmente.'
    };
  }

  // Agrupar días abiertos consecutivos con mismo horario de apertura y cierre
  const groups = [];
  for (const k of openKeys) {
    const { start, end } = cfg.dias[k];
    const last = groups[groups.length - 1];
    const kIdx = DAY_KEYS.indexOf(k);
    if (last && last.start === start && last.end === end && kIdx === DAY_KEYS.indexOf(last.keys[last.keys.length - 1]) + 1) {
      last.keys.push(k);
    } else {
      groups.push({ keys: [k], start, end });
    }
  }

  const openLowerNames = Object.fromEntries(DAY_KEYS.map(k => [k, DAY_LABELS[k].toLowerCase()]));
  const openFullParts = groups.map(g =>
    `${formatDayKeysGroup(g.keys, openLowerNames)} de ${formatTime12(g.start)} a ${formatTime12(g.end)}`
  );
  const openShortParts = groups.map(g =>
    `${formatDayKeysGroup(g.keys, DAY_SHORT_CAP)} · ${formatTime12(g.start)} a ${formatTime12(g.end)}`
  );

  const closedText = closedKeys.length
    ? ` Cerrado ${formatDayKeysGroup(closedKeys, openLowerNames)}.`
    : ' Abierto todos los días.';

  const openSentence = joinSpanishList(openFullParts);
  const capitalized = openSentence.charAt(0).toUpperCase() + openSentence.slice(1);
  const footerEnd = capitalized.endsWith('.') ? '' : '.';

  return {
    shortSummary: openShortParts.join(' · '),
    fullSummary: `Horario de cocina: ${openSentence} (hora de Veracruz).${closedText}`,
    footerLine: `${capitalized}${footerEnd}`
  };
}

let storeHours = buildDefaultHoursConfig();

function loadCachedHours() {
  const saved = safeStorageGet(HOURS_STORAGE_KEY);
  if (saved) storeHours = normalizeHoursConfig(saved);
}

function applyHoursConfig(raw, persistLocal = true) {
  storeHours = normalizeHoursConfig(raw);
  if (persistLocal) safeStorageSet(HOURS_STORAGE_KEY, storeHours);
  updateHoursUI();
}

function getStoreStatus(now = new Date(), cfg = storeHours) {
  if (cfg.modo === 'closed') {
    return {
      state: 'closed',
      isOpen: false,
      label: cfg.nota || 'Cerrado temporalmente',
      shortLabel: 'Cerrado',
      nextOpen: cfg.nota ? `próximamente (${cfg.nota})` : 'próximamente'
    };
  }

  if (cfg.modo === 'open') {
    return {
      state: 'open',
      isOpen: true,
      label: cfg.nota || 'Abierto ahora · Servicio activo',
      shortLabel: 'Abierto ahora',
      nextOpen: 'hoy'
    };
  }

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Mexico_City',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(now);
    const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
    const todayKey = WEEKDAY_MAP[map.weekday] || 'thu';
    const todayIdx = DAY_KEYS.indexOf(todayKey);
    const yestKey = DAY_KEYS[(todayIdx + 6) % 7];
    const rawHour = Number(map.hour);
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(map.minute);
    const nowMin = hour * 60 + minute;

    // 1. Revisar si sigue activo el turno que abrió ayer y cruza la medianoche
    const yest = cfg.dias[yestKey];
    if (yest?.open) {
      const yStart = parseMinutes(yest.start);
      const yEnd = parseMinutes(yest.end);
      if (yEnd <= yStart && nowMin < yEnd) {
        const remaining = yEnd - nowMin;
        const end12 = formatTime12(yest.end);
        const isClosing = remaining <= 45;
        return {
          state: isClosing ? 'closing' : 'open',
          isOpen: true,
          label: isClosing ? `Últimos minutos · Cerramos a las ${end12}` : `Abierto hasta las ${end12}`,
          shortLabel: isClosing ? `Cierra ${end12}` : `Abierto · Hasta ${end12}`,
          nextOpen: `hoy hasta las ${end12}`
        };
      }
    }

    // 2. Revisar horario de hoy
    const today = cfg.dias[todayKey];
    if (today?.open) {
      const tStart = parseMinutes(today.start);
      const tEnd = parseMinutes(today.end);
      const effectiveEnd = tEnd <= tStart ? tEnd + 1440 : tEnd;
      const start12 = formatTime12(today.start);
      const end12 = formatTime12(today.end);

      if (nowMin >= tStart && nowMin < effectiveEnd) {
        const remaining = effectiveEnd - nowMin;
        const isClosing = remaining <= 45;
        return {
          state: isClosing ? 'closing' : 'open',
          isOpen: true,
          label: isClosing ? `Últimos minutos · Cerramos a las ${end12}` : `Abierto hoy hasta las ${end12}`,
          shortLabel: isClosing ? `Cierra ${end12}` : `Abierto · Hasta ${end12}`,
          nextOpen: `hoy hasta las ${end12}`
        };
      }

      if (nowMin < tStart) {
        return {
          state: 'closed',
          isOpen: false,
          label: `Cerrado · Abrimos hoy a las ${start12}`,
          shortLabel: `Abre hoy ${start12}`,
          nextOpen: `hoy a las ${start12}`
        };
      }
    }

    // 3. Buscar el próximo día abierto
    for (let offset = 1; offset <= 7; offset++) {
      const nextKey = DAY_KEYS[(todayIdx + offset) % 7];
      const nextCfg = cfg.dias[nextKey];
      if (!nextCfg?.open) continue;
      const start12 = formatTime12(nextCfg.start);
      if (offset === 1) {
        return {
          state: 'closed',
          isOpen: false,
          label: `Cerrado · Abrimos mañana a las ${start12}`,
          shortLabel: `Abre mañana ${start12}`,
          nextOpen: `mañana a las ${start12}`
        };
      }
      const dayName = DAY_LABELS[nextKey].toLowerCase();
      return {
        state: 'closed',
        isOpen: false,
        label: `Cerrado · Abrimos el ${dayName} a las ${start12}`,
        shortLabel: `Abre ${DAY_SHORT[nextKey]} ${start12}`,
        nextOpen: `el ${dayName} a las ${start12}`
      };
    }

    return {
      state: 'closed',
      isOpen: false,
      label: cfg.nota || 'Cerrado temporalmente',
      shortLabel: 'Cerrado',
      nextOpen: 'próximamente'
    };
  } catch {
    const summary = formatScheduleSummary(cfg);
    return {
      state: 'open',
      isOpen: true,
      label: summary.shortSummary,
      shortLabel: summary.shortSummary,
      nextOpen: summary.shortSummary
    };
  }
}

function updateHoursUI() {
  const st = getStoreStatus();
  const heroPill = $('hero-status');
  const heroText = $('hero-status-text');
  const headerText = $('header-status-text');
  const footerText = $('footer-hours-text');
  if (heroPill) {
    heroPill.classList.remove('is-open', 'is-closing', 'is-closed');
    heroPill.classList.add('is-' + st.state);
  }
  if (heroText) heroText.textContent = st.label;
  if (headerText) headerText.textContent = st.shortLabel;
  if (footerText) footerText.textContent = formatScheduleSummary(storeHours).footerLine;
}

// =========================================================================
// ESTADO DE BOLSA, BORRADOR DEL CLIENTE Y PERSISTENCIA SEGURA
// =========================================================================
const bag = [];
const customerDraft = { name: '', phone: '', address: '', payment: 'Efectivo', change: '', notes: '' };
let category = 'all';
let mode = 'Recoger';
let toastTimer = null;
let lastFocusedEl = null;
let loadingCatalog = true;
let catalogSynced = false;
let estado = '';
let submittingOrder = false;
let lastOrderSig = '';
let lastOrderAt = 0;

function safeStorageGet(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Modo privado o cuota llena: degrada con elegancia a memoria.
  }
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignorar.
  }
}

function saveBag() {
  if (!bag.length) {
    safeStorageRemove(BAG_STORAGE_KEY);
    return;
  }
  safeStorageSet(BAG_STORAGE_KEY, {
    savedAt: Date.now(),
    mode,
    items: bag.map(b => ({
      id: b.p.id,
      n: b.n,
      unitPrice: b.p.price,
      chosen: b.chosen,
      extraIds: b.extra.map(x => x.id),
      exclusions: b.exclusions,
      note: b.note
    }))
  });
}

function loadBag() {
  const saved = safeStorageGet(BAG_STORAGE_KEY);
  if (!saved || typeof saved.savedAt !== 'number' || (Date.now() - saved.savedAt) > BAG_TTL_MS) {
    if (saved) safeStorageRemove(BAG_STORAGE_KEY);
    return;
  }
  if (saved.mode === 'Recoger' || saved.mode === 'A domicilio') mode = saved.mode;
  if (!Array.isArray(saved.items)) return;
  for (const item of saved.items.slice(0, 40)) {
    const p = product(item.id);
    if (!p) continue;
    const n = Math.max(1, Math.min(20, Math.floor(Number(item.n) || 1)));
    const validSauces = Array.isArray(p.sauces) ? p.sauces : [];
    const chosen = Array.isArray(item.chosen)
      ? item.chosen.filter(s => validSauces.includes(s)).slice(0, 2)
      : [];
    const extraList = Array.isArray(item.extraIds)
      ? item.extraIds
          .map(id => CUSTOM_OPTIONS.extras.find(x => x.id === id))
          .filter(x => x && (x.id !== 'extra-carne' || p.category === 'burgers'))
      : [];
    const validEx = exclusionsFor(p).map(x => x.label);
    const exclusions = Array.isArray(item.exclusions)
      ? item.exclusions.filter(lbl => validEx.includes(lbl))
      : [];
    const note = typeof item.note === 'string' ? item.note.slice(0, 130).trim() : '';
    bag.push({
      p,
      n,
      extra: extraList,
      chosen,
      exclusions,
      note,
      cachedPrice: typeof item.unitPrice === 'number' ? item.unitPrice : p.price
    });
  }
}

function loadCustomerDraft() {
  const saved = safeStorageGet(CUSTOMER_STORAGE_KEY);
  if (!saved || typeof saved !== 'object') return;
  if (typeof saved.name === 'string') customerDraft.name = saved.name.slice(0, 80);
  if (typeof saved.phone === 'string') customerDraft.phone = saved.phone.slice(0, 20);
  if (typeof saved.address === 'string') customerDraft.address = saved.address.slice(0, 250);
  if (saved.mode === 'Recoger' || saved.mode === 'A domicilio') mode = saved.mode;
}

function saveCustomerDraft() {
  safeStorageSet(CUSTOMER_STORAGE_KEY, {
    name: customerDraft.name.trim().slice(0, 80),
    phone: customerDraft.phone.trim().slice(0, 20),
    address: customerDraft.address.trim().slice(0, 250),
    mode
  });
}

function clearCustomerDraft() {
  customerDraft.name = '';
  customerDraft.phone = '';
  customerDraft.address = '';
  customerDraft.change = '';
  customerDraft.notes = '';
  safeStorageRemove(CUSTOMER_STORAGE_KEY);
}

// =========================================================================
// CACHÉ PERSISTENTE DE PORTADAS EN INDEXEDDB + COLA DE CONCURRENCIA (3)
// =========================================================================
const COVER_DB_NAME = 'tux_covers_v1';
const COVER_STORE = 'covers';
let coverDbPromise = null;

function openCoverDb() {
  if (coverDbPromise) return coverDbPromise;
  coverDbPromise = new Promise(resolve => {
    if (!('indexedDB' in window)) return resolve(null);
    try {
      const req = indexedDB.open(COVER_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(COVER_STORE)) {
          db.createObjectStore(COVER_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return coverDbPromise;
}

async function idbGetCover(id, version) {
  const db = await openCoverDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(COVER_STORE, 'readonly');
      const req = tx.objectStore(COVER_STORE).get(id);
      req.onsuccess = () => {
        const rec = req.result;
        if (rec && rec.version === version && rec.blob instanceof Blob) resolve(rec.blob);
        else resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetLatestCover(id) {
  const db = await openCoverDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(COVER_STORE, 'readonly');
      const req = tx.objectStore(COVER_STORE).get(id);
      req.onsuccess = () => {
        const rec = req.result;
        if (rec && rec.blob instanceof Blob) resolve(rec);
        else resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutCover(id, version, blob) {
  const db = await openCoverDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(COVER_STORE, 'readwrite');
      tx.objectStore(COVER_STORE).put({ id, version, blob, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDeleteCover(id) {
  const db = await openCoverDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(COVER_STORE, 'readwrite');
      tx.objectStore(COVER_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

const coverQueue = [];
let activeCoverFetches = 0;

function enqueueCoverTask(fn) {
  return new Promise((resolve, reject) => {
    coverQueue.push({ fn, resolve, reject });
    drainCoverQueue();
  });
}

function drainCoverQueue() {
  while (activeCoverFetches < MAX_CONCURRENT_COVERS && coverQueue.length) {
    const task = coverQueue.shift();
    activeCoverFetches++;
    Promise.resolve()
      .then(task.fn)
      .then(task.resolve, task.reject)
      .finally(() => {
        activeCoverFetches--;
        drainCoverQueue();
      });
  }
}

// =========================================================================
// DIÁLOGO ÚNICO Y TOAST ACCESIBLES
// =========================================================================
function toast(msg) {
  $('notice').textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $('notice').textContent = '';
  }, 3200);
}

function openSheet(title, contentNodes) {
  const sheet = $('sheet');
  if (!sheet.open) {
    lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  $('title').textContent = title;
  const body = $('body');
  if (Array.isArray(contentNodes)) body.replaceChildren(...contentNodes.filter(Boolean));
  else if (contentNodes instanceof Node) body.replaceChildren(contentNodes);
  else body.replaceChildren();
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  $('close').focus({ preventScroll: true });
}

$('close').addEventListener('click', () => $('sheet').close());
$('sheet').addEventListener('close', () => {
  if (lastFocusedEl && lastFocusedEl.isConnected) {
    lastFocusedEl.focus({ preventScroll: true });
  }
  lastFocusedEl = null;
});
$('sheet').addEventListener('click', e => {
  if (e.target !== $('sheet')) return;
  const r = e.target.getBoundingClientRect();
  if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) {
    $('sheet').close();
  }
});

function openHoursSheet() {
  const st = getStoreStatus();
  const summary = formatScheduleSummary(storeHours);
  openSheet('Horarios y entrega', [
    el('div', { className: 'sync-pill ' + (st.isOpen ? 'ok' : 'warn') }, st.label),
    storeHours.nota ? el('div', { className: 'hours-banner', role: 'note' }, storeHours.nota) : null,
    el('h3', { text: 'Nanchital, Veracruz' }),
    el('p', { text: 'Preparamos nuestras burguers al momento con carne 100% de res casera, además de boneless y botanas recién hechas.' }),
    el('p', { text: summary.fullSummary }),
    el('p', { text: 'Puedes pasar a recoger tu pedido o solicitar entrega a domicilio en Nanchital y zonas cercanas. El costo de envío se confirma según tu colonia.' }),
    el('p', { className: 'muted', text: 'WhatsApp directo: ' + STORE_CONFIG.phone })
  ]);
}
document.querySelectorAll('[data-info]').forEach(btn => btn.addEventListener('click', openHoursSheet));

// =========================================================================
// RENDERIZADO DEL HERO, TABS, SKELETONS Y TARJETAS
// =========================================================================
function applyHeroCover(url) {
  const cover = $('cover');
  if (!cover || !url) return;
  if (cover.getAttribute('src') !== url && cover.src !== url) {
    cover.src = url;
  }
  cover.classList.add('is-ready');
}

function buildHero() {
  const hero = document.querySelector('.hero');
  if (!special) return;
  hero.hidden = catalogSynced && !special.visible;
  const cover = $('cover');
  cover.dataset.cover = special.id;
  cover.alt = special.name + ' con carne 100% de res casera';

  if (catalogSynced) {
    if (special.version) {
      const key = special.id + '/' + special.version;
      const cachedUrl = resolvedFotoUrls.get(key);
      if (cachedUrl) {
        applyHeroCover(cachedUrl);
      } else {
        const expectedVersion = special.version;
        fotoActual(special).then(url => {
          const safe = safeUrl(url);
          if (special.version === expectedVersion && safe) applyHeroCover(safe);
        }).catch(() => {
          applyHeroCover(img(special));
        });
      }
    } else {
      applyHeroCover(img(special));
    }
  } else if (!loadingCatalog) {
    applyHeroCover(img(special));
  }

  $('cost').textContent = money(special.price);
  $('caption').textContent = special.description;
  const featuredBtn = $('featured');
  featuredBtn.disabled = Boolean(special.sold);
  featuredBtn.setAttribute('aria-disabled', special.sold ? 'true' : 'false');
  if (special.sold) {
    featuredBtn.replaceChildren(document.createTextNode('Agotada hoy'));
  } else {
    featuredBtn.replaceChildren(document.createTextNode('Pedir ahora '), svgIcon('plus'));
  }
}

function buildSkeletonCards(count = 6) {
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push(
      el('div', { className: 'card-skeleton', 'aria-hidden': 'true' },
        el('div', { className: 'skel-img' }),
        el('div', { className: 'skel-body' },
          el('div', { className: 'skel-line sm' }),
          el('div', { className: 'skel-line lg' }),
          el('div', { className: 'skel-line' }),
          el('div', { className: 'skel-line sm' })
        )
      )
    );
  }
  return list;
}

function buildProductCard(p) {
  const resolvedUrl = p.version ? resolvedFotoUrls.get(p.id + '/' + p.version) : '';
  const initialSrc = p.version ? (resolvedUrl || EMPTY_IMG) : img(p);
  const mediaChildren = [
    el('img', {
      dataset: { cover: p.id },
      className: p.version && !resolvedUrl ? 'is-loading' : '',
      src: initialSrc,
      alt: '',
      width: '660',
      height: '400',
      loading: 'lazy',
      decoding: 'async'
    })
  ];

  if (p.sold) {
    mediaChildren.push(el('span', { className: 'media-pill sold', text: 'Agotado hoy' }));
  } else if (p.badge && /^Ahorra/i.test(p.badge)) {
    mediaChildren.push(el('span', { className: 'media-pill save', text: p.badge }));
  } else if (p.popular) {
    mediaChildren.push(el('span', { className: 'media-pill top', text: p.badge || 'Favorita' }));
  }

  mediaChildren.push(el('span', { className: 'price-tag', text: money(p.price) }));

  const badges = [];
  if (p.category === 'burgers') {
    badges.push(el('span', { className: 'badge beef', text: '100% Res Casera' }));
  }
  if (p.includes) {
    const cleanInc = p.includes.replace(/^🍟\s*/u, '');
    const isNoFries = /sin papas/i.test(cleanInc);
    badges.push(el('span', { className: 'badge' + (isNoFries ? ' combo' : ''), text: isNoFries ? 'Sin papas · Combo TUX' : 'Incluye papas' }));
  }
  if (p.isShareable) {
    badges.push(el('span', { className: 'badge', text: 'Para compartir' }));
  }

  const actionNode = p.sold
    ? el('span', { className: 'sold-tag', text: 'Agotado hoy' })
    : el('span', { className: 'round', 'aria-hidden': 'true' }, svgIcon('plus'));

  return el('button', {
    type: 'button',
    className: 'card' + (p.sold ? ' is-sold' : ''),
    dataset: { product: p.id },
    disabled: p.sold,
    'aria-disabled': p.sold ? 'true' : 'false',
    'aria-label': p.name + ', ' + money(p.price) + (p.sold ? ', agotado hoy' : '')
  },
    el('span', { className: 'card-media' }, mediaChildren),
    el('span', { className: 'info' },
      badges.length ? el('span', { className: 'badges' }, badges) : null,
      el('span', { className: 'name', text: p.name }),
      el('span', { className: 'desc', text: p.description }),
      el('span', { className: 'row' },
        el('span', { className: 'price-inline', text: money(p.price) }),
        actionNode
      )
    )
  );
}

function render() {
  buildHero();
  const cardsEl = $('cards');
  const queryEl = $('query');
  const clearBtn = $('clear-query');
  if (clearBtn) clearBtn.hidden = !queryEl.value.trim();

  if (loadingCatalog) {
    cardsEl.replaceChildren(...buildSkeletonCards(6));
    return;
  }

  if (estado) {
    cardsEl.replaceChildren(
      el('div', { className: 'empty-state' },
        el('p', { text: estado }),
        el('button', {
          type: 'button',
          className: 'pill soft',
          text: 'Reintentar',
          onClick: () => {
            loadingCatalog = true;
            estado = '';
            render();
            publico();
          }
        })
      )
    );
    return;
  }

  const q = clean(queryEl.value.trim());
  const list = products.filter(p =>
    p.visible &&
    (category === 'all' || p.category === category) &&
    clean([
      p.name,
      p.description,
      cats[p.category],
      p.category === 'burgers' ? 'hamburguesas carne res casera' : '',
      p.badge || '',
      p.includes || '',
      ...(p.sauces || [])
    ].join(' ')).includes(q)
  );

  if (!list.length) {
    cardsEl.replaceChildren(
      el('div', { className: 'empty-state' },
        el('p', { text: 'No encontramos platillos con esa búsqueda.' }),
        el('button', {
          type: 'button',
          className: 'pill lime',
          text: 'Ver todo el menú',
          onClick: () => {
            $('query').value = '';
            selectCategory('all');
          }
        })
      )
    );
    return;
  }

  cardsEl.replaceChildren(...list.map(buildProductCard));
  observarFotos();
}

function selectCategory(catKey) {
  category = catKey;
  [...$('tabs').children].forEach(t => {
    const active = t.dataset.cat === catKey;
    t.setAttribute('aria-selected', active ? 'true' : 'false');
    t.setAttribute('tabindex', active ? '0' : '-1');
  });
  render();
}

// Construir pestañas de categoría y delegación de eventos.
$('tabs').replaceChildren(
  ...Object.entries(cats).map(([key, label]) =>
    el('button', {
      type: 'button',
      role: 'tab',
      dataset: { cat: key },
      'aria-selected': key === 'all' ? 'true' : 'false',
      tabindex: key === 'all' ? '0' : '-1'
    }, svgIcon(key), label)
  )
);

$('tabs').addEventListener('click', e => {
  const btn = e.target.closest('button[data-cat]');
  if (!btn) return;
  selectCategory(btn.dataset.cat);
});

$('cards').addEventListener('click', e => {
  const card = e.target.closest('button[data-product]');
  if (!card || card.disabled) return;
  const p = product(card.dataset.product);
  if (p) choose(p);
});

$('query').addEventListener('input', render);
$('clear-query').addEventListener('click', () => {
  $('query').value = '';
  $('query').focus();
  render();
});
$('featured').addEventListener('click', () => {
  if (special) choose(special);
});

// =========================================================================
// PERSONALIZACIÓN DEL PLATILLO (SALSAS, EXCLUSIONES, EXTRAS, CANTIDAD)
// =========================================================================
function qtyControl(count, onDelta) {
  const countNode = el('b', { text: count, 'aria-live': 'polite' });
  const minusBtn = el('button', { type: 'button', 'aria-label': 'Quitar una unidad', text: '−', onClick: () => onDelta(-1, countNode) });
  const plusBtn = el('button', { type: 'button', 'aria-label': 'Agregar una unidad', text: '+', onClick: () => onDelta(1, countNode) });
  return { root: el('div', { className: 'qty' }, minusBtn, countNode, plusBtn), countNode };
}

function choose(p) {
  if (!p.visible || p.sold) return;
  let n = 1;
  const sauces = Array.isArray(p.sauces) ? p.sauces : [];
  const exclusions = exclusionsFor(p);
  const extras = CUSTOM_OPTIONS.extras.filter(x => x.id !== 'extra-carne' || p.category === 'burgers');

  const chosenSauces = new Set();
  const chosenExclusions = new Set();
  const chosenExtras = new Set();

  const sauceMeta = el('span', { className: 'legend-meta req', text: '0/2 · Obligatorio' });
  const sauceError = el('p', { className: 'alert', role: 'alert' });
  const addBtn = el('button', { type: 'button', className: 'pill lime' });
  const errorEl = el('p', { className: 'alert', role: 'alert' });

  const unitAmount = () => p.price + [...chosenExtras].reduce((a, x) => a + x.price, 0);
  const updateCta = () => {
    addBtn.textContent = 'Agregar · ' + money(n * unitAmount());
    errorEl.textContent = '';
  };

  let sauceFieldset = null;
  if (sauces.length) {
    const sauceBoxes = sauces.map(s => {
      const cb = el('input', {
        type: 'checkbox',
        name: 'sauce',
        onChange: () => {
          sauceError.textContent = '';
          if (cb.checked) {
            if (chosenSauces.size >= 2) {
              cb.checked = false;
              sauceError.textContent = 'Elige máximo dos salsas.';
              return;
            }
            chosenSauces.add(s);
          } else {
            chosenSauces.delete(s);
          }
          sauceMeta.textContent = chosenSauces.size + '/2 · Obligatorio';
          sauceMeta.className = 'legend-meta' + (chosenSauces.size ? '' : ' req');
          updateCta();
        }
      });
      return el('label', { className: 'choice' }, cb, s);
    });
    sauceFieldset = el('fieldset', { id: 'sauce-group' },
      el('legend', null, 'Elige 1 o 2 salsas', sauceMeta),
      el('div', { className: 'srow' }, sauceBoxes),
      sauceError
    );
  }

  let exclusionFieldset = null;
  if (exclusions.length) {
    const exBoxes = exclusions.map(ex => {
      const cb = el('input', {
        type: 'checkbox',
        name: 'exclusion',
        onChange: () => {
          if (cb.checked) chosenExclusions.add(ex.label);
          else chosenExclusions.delete(ex.label);
        }
      });
      return el('label', { className: 'choice' }, cb, ex.label);
    });
    exclusionFieldset = el('fieldset', null,
      el('legend', null, 'Quitar ingredientes', el('span', { className: 'legend-meta', text: 'Opcional' })),
      el('div', { className: 'srow' }, exBoxes)
    );
  }

  const extraBoxes = extras.map(x => {
    const cb = el('input', {
      type: 'checkbox',
      name: 'extra',
      onChange: () => {
        if (cb.checked) chosenExtras.add(x);
        else chosenExtras.delete(x);
        updateCta();
      }
    });
    return el('label', { className: 'choice' }, cb, x.label + ' +' + money(x.price));
  });

  const notesInput = el('input', {
    id: 'notes',
    type: 'text',
    maxlength: '130',
    placeholder: 'Ej. Salsa aparte, bien dorada…'
  });

  const qtyUi = qtyControl(n, (delta, countNode) => {
    n = Math.max(1, Math.min(20, n + delta));
    countNode.textContent = String(n);
    updateCta();
  });

  addBtn.addEventListener('click', () => {
    if (!p.visible || p.sold) {
      errorEl.textContent = 'Este platillo ya no está disponible.';
      return;
    }
    if (sauces.length && !chosenSauces.size) {
      sauceError.textContent = 'Selecciona al menos una salsa para continuar.';
      sauceFieldset?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    bag.push({
      p,
      n,
      extra: [...chosenExtras],
      chosen: [...chosenSauces],
      exclusions: [...chosenExclusions],
      note: notesInput.value.trim().slice(0, 130),
      cachedPrice: p.price
    });
    saveBag();
    $('sheet').close();
    refreshBag();
    toast('Agregaste ' + n + ' × ' + p.name);
  });

  updateCta();

  const badges = [];
  if (p.category === 'burgers') badges.push(el('span', { className: 'badge beef', text: '100% Res Casera' }));
  if (p.includes) {
    const cleanInc = p.includes.replace(/^🍟\s*/u, '');
    badges.push(el('span', { className: 'badge', text: cleanInc }));
  }

  openSheet(p.name, [
    el('img', {
      dataset: { cover: p.id },
      src: img(p),
      className: 'pic',
      alt: p.name,
      width: '660',
      height: '400',
      decoding: 'async'
    }),
    badges.length ? el('div', { className: 'badges' }, badges) : null,
    el('p', { text: p.description }),
    sauceFieldset,
    exclusionFieldset,
    el('fieldset', null,
      el('legend', null, 'Extras opcionales', el('span', { className: 'legend-meta', text: 'Opcional' })),
      el('div', { className: 'srow' }, extraBoxes)
    ),
    el('label', { className: 'field' }, 'Indicaciones', notesInput),
    errorEl,
    el('div', { className: 'row action' }, qtyUi.root, addBtn)
  ]);

  observarFotos();
}

// =========================================================================
// BOLSA, UPSELL CONTEXTUAL, CHECKOUT RESILIENTE Y CONFIRMACIÓN
// =========================================================================
const lineUnit = b => b.p.price + b.extra.reduce((a, x) => a + x.price, 0);
const lineSum = b => b.n * lineUnit(b);
const total = () => bag.reduce((a, b) => a + lineSum(b), 0);
const details = b => [
  b.chosen.length ? 'Salsa: ' + b.chosen.join(', ') : '',
  ...(b.exclusions || []),
  ...b.extra.map(x => x.label),
  b.note
].filter(Boolean).join(' · ');

function refreshBag() {
  const n = bag.reduce((a, b) => a + b.n, 0);
  $('count').textContent = String(n);
  const fl = $('floating');
  fl.hidden = !n;
  $('floating-count').textContent = String(n);
  $('floating-total').textContent = money(total());
}

function closedHoursBanner() {
  const st = getStoreStatus();
  if (st.isOpen) return null;
  const summary = formatScheduleSummary(storeHours);
  const text = storeHours.modo === 'closed'
    ? (storeHours.nota || 'Cerrado temporalmente.') + ' Puedes enviar tu mensaje por WhatsApp como consulta.'
    : `Abrimos ${st.nextOpen} (${summary.shortSummary}). Puedes enviar tu mensaje por WhatsApp como consulta o pedido anticipado.`;
  return el('div', { className: 'hours-banner', role: 'note' },
    el('strong', { text: 'Cocina cerrada en este momento' }),
    text
  );
}

function buildUpsellSection() {
  const hasSidesOrCombos = bag.some(b => b.p.category === 'sides' || b.p.category === 'combos');
  if (hasSidesOrCombos) return null;
  const suggestions = UPSELL_IDS
    .map(id => product(id))
    .filter(p => p && p.visible && !p.sold)
    .slice(0, 3);
  if (!suggestions.length) return null;

  return el('div', { className: 'upsell' },
    el('div', { className: 'upsell-hd', text: '¿Completamos tu antojo?' }),
    el('div', { className: 'upsell-list' },
      suggestions.map(sp =>
        el('div', { className: 'upsell-item' },
          el('img', { dataset: { cover: sp.id }, src: img(sp), alt: '', width: '46', height: '46', decoding: 'async' }),
          el('div', { className: 'upsell-info' },
            el('strong', { text: sp.name }),
            el('span', { text: money(sp.price) })
          ),
          el('button', {
            type: 'button',
            className: 'upsell-add',
            text: '+ Agregar',
            onClick: () => {
              const existing = bag.find(b => b.p.id === sp.id && !b.extra.length && !b.exclusions.length && !b.chosen.length && !b.note);
              if (existing) existing.n = Math.min(20, existing.n + 1);
              else bag.push({ p: sp, n: 1, extra: [], chosen: [], exclusions: [], note: '', cachedPrice: sp.price });
              saveBag();
              refreshBag();
              toast('Agregaste ' + sp.name);
              cart();
            }
          })
        )
      )
    )
  );
}

function cart() {
  if (!bag.length) {
    openSheet('Mi pedido', [
      el('p', { text: 'Tu bolsa está vacía. Arma tu pedido con nuestras burguers de carne 100% de res casera, boneless o combos TUX.' }),
      el('button', {
        type: 'button',
        className: 'pill lime full',
        text: 'Explorar el menú',
        onClick: () => {
          $('sheet').close();
          location.hash = 'menu';
        }
      })
    ]);
    return;
  }

  const itemRows = bag.map((b, i) => {
    const qtyUi = qtyControl(b.n, delta => {
      bag[i].n += delta;
      if (bag[i].n <= 0) bag.splice(i, 1);
      else bag[i].n = Math.min(20, bag[i].n);
      saveBag();
      refreshBag();
      cart();
    });
    const detailText = details(b);
    return el('div', { className: 'summary' },
      el('div', null,
        el('strong', { text: b.p.name + ' · ' + money(lineSum(b)) }),
        detailText ? el('p', { text: detailText }) : null
      ),
      qtyUi.root
    );
  });

  const modeRadios = ['Recoger', 'A domicilio'].map(m => {
    const r = el('input', {
      type: 'radio',
      name: 'mode',
      value: m,
      checked: mode === m,
      onChange: () => {
        mode = m;
        saveBag();
        cart();
      }
    });
    return el('label', { className: 'choice' }, r, m);
  });

  openSheet('Mi pedido', [
    closedHoursBanner(),
    ...itemRows,
    buildUpsellSection(),
    el('div', { className: 'srow' }, modeRadios),
    el('div', { className: 'row' },
      el('strong', { text: 'Subtotal' }),
      el('strong', { text: money(total()) + ' MXN' })
    ),
    el('p', {
      className: 'muted',
      text: mode === 'Recoger'
        ? 'Para recoger en sucursal (Nanchital).'
        : 'Falta agregar el costo de envío según tu colonia.'
    }),
    el('button', {
      type: 'button',
      className: 'pill full lime',
      id: 'checkoutBtn',
      text: 'Continuar con el pedido',
      onClick: checkout
    })
  ]);
  observarFotos();
}

function normalizeMxPhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('521')) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith('52')) digits = digits.slice(2);
  return digits;
}

function extractNumericAmount(raw) {
  const cleaned = String(raw || '').replace(/,/g, '');
  const match = cleaned.match(/\d+(?:\.\d{1,2})?/);
  return match ? Number(match[0]) : NaN;
}

async function copyTextSafe(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback abajo.
  }
  try {
    const ta = el('textarea', { value: text, readOnly: true, className: 'hp-field' });
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function showConfirmation({ itemsSnapshot, subtotalVal, orderType, waUrl, message, popupOpened, syncPill }) {
  const copyBtn = el('button', {
    type: 'button',
    className: 'pill soft full',
    onClick: async () => {
      const ok = await copyTextSafe(message);
      toast(ok ? 'Mensaje copiado al portapapeles' : 'No se pudo copiar automáticamente.');
    }
  }, svgIcon('copy'), 'Copiar mensaje del pedido');

  openSheet('Pedido listo', [
    el('div', { className: 'confirm-box' },
      el('strong', { text: popupOpened ? 'Abrimos WhatsApp con tu pedido' : 'Pulsa abajo para abrir WhatsApp' }),
      el('p', {
        className: 'muted',
        text: popupOpened
          ? 'Si no se abrió WhatsApp automáticamente (común en navegadores dentro de Instagram o Facebook), usa el botón verde de abajo.'
          : 'Tu navegador bloqueó la ventana automática. Toca «Abrir WhatsApp ahora» para enviar tu pedido sin perder nada.'
      }),
      el('ul', { className: 'confirm-list' },
        itemsSnapshot.map(it =>
          el('li', { text: it.cantidad + '× ' + it.nombre + ' · ' + money(it.subtotal) })
        )
      ),
      el('div', { className: 'row' },
        el('strong', { text: orderType === 'delivery' ? 'Total estimado (+ envío)' : 'Total estimado' }),
        el('strong', { text: money(subtotalVal) + ' MXN' })
      )
    ),
    syncPill,
    el('div', { className: 'stack' },
      el('a', {
        href: waUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'pill lime full'
      }, 'Abrir WhatsApp ahora'),
      copyBtn,
      el('button', {
        type: 'button',
        className: 'pill black full',
        text: 'Nuevo pedido',
        onClick: () => {
          $('sheet').close();
          location.hash = 'menu';
        }
      })
    )
  ]);
}

function checkout() {
  if (!bag.length) return cart();

  const nameInput = el('input', {
    id: 'cName',
    type: 'text',
    required: true,
    minlength: '2',
    maxlength: '80',
    autocomplete: 'name',
    value: customerDraft.name,
    placeholder: 'Ej. Gael Sánchez'
  });
  const phoneInput = el('input', {
    id: 'cPhone',
    type: 'tel',
    required: true,
    maxlength: '20',
    inputmode: 'tel',
    autocomplete: 'tel',
    value: customerDraft.phone,
    placeholder: '10 dígitos · Ej. 56 1234 5678'
  });
  const addressInput = el('textarea', {
    id: 'cAddress',
    rows: '2',
    maxlength: '250',
    required: mode === 'A domicilio',
    placeholder: 'Calle, número, colonia y referencias',
    value: customerDraft.address
  });
  const addressWrap = el('label', { className: 'field', id: 'addressWrap', hidden: mode !== 'A domicilio' },
    'Dirección completa de entrega *',
    addressInput
  );

  const paymentSelect = el('select', { id: 'cPayment' },
    el('option', { value: 'Efectivo', selected: customerDraft.payment === 'Efectivo', text: 'Efectivo al recibir' }),
    el('option', { value: 'Efectivo (Cambio)', selected: customerDraft.payment === 'Efectivo (Cambio)', text: 'Efectivo (Requiero cambio)' }),
    el('option', { value: 'Transferencia', selected: customerDraft.payment === 'Transferencia', text: 'Transferencia bancaria' })
  );
  const changeInput = el('input', {
    id: 'cChange',
    type: 'text',
    maxlength: '60',
    inputmode: 'decimal',
    value: customerDraft.change,
    placeholder: 'Ej. 500 (o Billete de $500)'
  });
  const changeWrap = el('label', { className: 'field', id: 'changeWrap', hidden: customerDraft.payment !== 'Efectivo (Cambio)' },
    '¿Con cuánto pagarás? *',
    changeInput
  );
  const notesInput = el('input', {
    id: 'cNotes',
    type: 'text',
    maxlength: '300',
    value: customerDraft.notes,
    placeholder: 'Ej. Tocar el timbre, salsa aparte…'
  });

  // Honeypot anti-bots invisible sin atributo style ni name que dispare autofill.
  const hpInput = el('input', {
    id: 'field_hp_aux',
    type: 'text',
    className: 'hp-field',
    tabindex: '-1',
    'aria-hidden': 'true',
    autocomplete: 'off',
    dataset: { hp: '1' }
  });

  const deliveryHint = el('p', {
    className: 'muted',
    id: 'deliveryHint',
    text: mode === 'Recoger'
      ? 'Para recoger en sucursal (Nanchital).'
      : 'Falta agregar el costo de envío según tu colonia.'
  });
  const errEl = el('p', { className: 'alert', role: 'alert', id: 'checkoutError' });
  const sendBtn = el('button', { type: 'submit', className: 'pill lime', id: 'sendOrder', text: 'Enviar por WhatsApp' });

  const syncDraft = () => {
    customerDraft.name = nameInput.value;
    customerDraft.phone = phoneInput.value;
    customerDraft.address = addressInput.value;
    customerDraft.payment = paymentSelect.value;
    customerDraft.change = changeInput.value;
    customerDraft.notes = notesInput.value;
  };

  const syncVisibility = () => {
    const isDelivery = mode === 'A domicilio';
    addressWrap.hidden = !isDelivery;
    addressInput.required = isDelivery;
    deliveryHint.textContent = isDelivery
      ? 'Falta agregar el costo de envío según tu colonia.'
      : 'Para recoger en sucursal (Nanchital).';
    changeWrap.hidden = paymentSelect.value !== 'Efectivo (Cambio)';
  };

  const modeRadios = ['Recoger', 'A domicilio'].map(m => {
    const r = el('input', {
      type: 'radio',
      name: 'cMode',
      value: m,
      checked: mode === m,
      onChange: () => {
        mode = m;
        syncDraft();
        saveBag();
        syncVisibility();
      }
    });
    return el('label', { className: 'choice' }, r, m);
  });

  paymentSelect.addEventListener('change', () => {
    syncDraft();
    syncVisibility();
  });
  [nameInput, phoneInput, addressInput, changeInput, notesInput].forEach(inp => {
    inp.addEventListener('input', () => {
      syncDraft();
      errEl.textContent = '';
    });
  });

  const hasSavedCustomer = Boolean(customerDraft.name || customerDraft.phone || customerDraft.address);
  const clearSavedBtn = hasSavedCustomer
    ? el('button', {
        type: 'button',
        className: 'link',
        text: 'Limpiar datos guardados',
        onClick: () => {
          clearCustomerDraft();
          toast('Datos guardados borrados');
          checkout();
        }
      })
    : null;

  const form = el('form', { id: 'checkoutForm', novalidate: true },
    closedHoursBanner(),
    el('div', { className: 'srow' }, modeRadios),
    el('label', { className: 'field' }, 'Nombre completo *', nameInput),
    el('label', { className: 'field' }, 'Teléfono de contacto (10 dígitos) *', phoneInput),
    addressWrap,
    el('label', { className: 'field' }, 'Forma de pago', paymentSelect),
    changeWrap,
    el('label', { className: 'field' }, 'Notas o instrucciones adicionales', notesInput),
    hpInput,
    clearSavedBtn,
    el('div', { className: 'row' },
      el('strong', { text: 'Total estimado' }),
      el('strong', { text: money(total()) + ' MXN' })
    ),
    deliveryHint,
    errEl,
    el('div', { className: 'row action' },
      el('button', {
        type: 'button',
        id: 'backCart',
        className: 'link',
        text: 'Volver al pedido',
        onClick: () => {
          syncDraft();
          cart();
        }
      }),
      sendBtn
    )
  );

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (submittingOrder) return;
    syncDraft();
    errEl.textContent = '';

    const hadInvalid = bag.some(b => !b.p.visible || b.p.sold);
    if (hadInvalid) {
      for (let i = bag.length - 1; i >= 0; i--) {
        if (!bag[i].p.visible || bag[i].p.sold) bag.splice(i, 1);
      }
      saveBag();
      refreshBag();
      errEl.textContent = 'Uno o más productos ya no están disponibles y se quitaron de tu pedido.';
      return;
    }
    if (!bag.length) {
      errEl.textContent = 'Tu bolsa está vacía.';
      return;
    }

    const name = customerDraft.name.trim().slice(0, 80);
    const phoneDigits = normalizeMxPhone(customerDraft.phone);
    const address = customerDraft.address.trim().slice(0, 250);
    const payment = customerDraft.payment;
    const changeRaw = payment === 'Efectivo (Cambio)' ? customerDraft.change.trim().slice(0, 60) : '';
    const notes = customerDraft.notes.trim().slice(0, 300);
    const subtotalVal = Number(total().toFixed(2));

    if (name.length < 2) {
      errEl.textContent = 'Escribe tu nombre completo (mínimo 2 caracteres).';
      nameInput.focus();
      return;
    }
    if (phoneDigits.length !== 10) {
      errEl.textContent = 'Ingresa un teléfono válido de 10 dígitos.';
      phoneInput.focus();
      return;
    }
    if (mode === 'A domicilio' && address.length < 5) {
      errEl.textContent = 'Ingresa tu calle, número y colonia para entregar el pedido.';
      addressInput.focus();
      return;
    }
    if (payment === 'Efectivo (Cambio)') {
      const paidNum = extractNumericAmount(changeRaw);
      if (!changeRaw || Number.isNaN(paidNum)) {
        errEl.textContent = 'Indica con cuánto pagarás para llevarte cambio (ej. 500).';
        changeInput.focus();
        return;
      }
      if (paidNum < subtotalVal) {
        errEl.textContent = 'El monto con el que pagas debe ser al menos ' + money(subtotalVal) + '.';
        changeInput.focus();
        return;
      }
    }

    const orderType = mode === 'A domicilio' ? 'delivery' : 'pickup';
    const finalAddress = orderType === 'delivery' ? address : 'Recoger en Sucursal / Para Llevar';
    const itemsSnapshot = bag.map(b => {
      const unit = Number(lineUnit(b).toFixed(2));
      return {
        nombre: b.p.name,
        cantidad: b.n,
        precio_unitario: unit,
        subtotal: Number((unit * b.n).toFixed(2)),
        extras: b.extra.map(x => ({ id: x.id, label: x.label, price: x.price })),
        exclusiones: Array.isArray(b.exclusions) ? [...b.exclusions] : [],
        salsa: b.chosen.length ? b.chosen.join(', ') : null,
        nota: b.note || null
      };
    });

    const sig = JSON.stringify({ phoneDigits, orderType, subtotalVal, itemsSnapshot });
    if (sig === lastOrderSig && (Date.now() - lastOrderAt) < DUPLICATE_COOLDOWN_MS) {
      errEl.textContent = 'Ese mismo pedido ya fue enviado hace unos segundos.';
      return;
    }

    submittingOrder = true;
    sendBtn.disabled = true;

    const st = getStoreStatus();
    const lines = [
      `🍔 *¡NUEVO PEDIDO - ${STORE_CONFIG.name}!*`,
      '───────────────────────',
      `👤 *Cliente:* ${name}`,
      `📱 *Teléfono:* ${phoneDigits}`,
      `📍 *Modalidad:* ${orderType === 'delivery' ? '🛵 Entrega a Domicilio' : '🥡 Para Recoger en Sucursal'}`
    ];
    if (orderType === 'delivery') lines.push(`🏠 *Dirección:* ${address}`);
    lines.push(`💳 *Pago:* ${payment}${changeRaw ? ` (Paga con: ${changeRaw})` : ''}`);
    if (!st.isOpen) lines.push(`⏰ *Nota:* Pedido anticipado / consulta fuera de horario`);
    lines.push('───────────────────────');
    lines.push('📋 *RESUMEN DEL PEDIDO:*');
    bag.forEach(b => {
      lines.push('');
      lines.push(`• *${b.n}x ${b.p.name}* (${money(lineSum(b))})`);
      if (b.chosen.length) lines.push(`   ↳ 🌶️ _Salsa: ${b.chosen.join(', ')}_`);
      if (b.exclusions.length) lines.push(`   ↳ ⛔ _${b.exclusions.join(', ')}_`);
      if (b.extra.length) lines.push(`   ↳ ✨ _Extras: ${b.extra.map(x => x.label).join(', ')}_`);
      if (b.note) lines.push(`   ↳ 📝 _Nota: ${b.note}_`);
    });
    lines.push('');
    lines.push('───────────────────────');
    lines.push(`💵 *Subtotal:* ${money(subtotalVal)}`);
    if (orderType === 'delivery') lines.push('🛵 *Envío:* Según zona de entrega');
    lines.push(`🔥 *TOTAL ESTIMADO: ${money(subtotalVal)} MXN*`);
    lines.push(`📍 *Entrega:* ${orderType === 'delivery' ? 'A Domicilio 🛵' : 'Para Recoger en Sucursal 🥡'}`);
    lines.push('───────────────────────');
    if (notes) lines.push(`📌 *Instrucción Especial:* ${notes}`, '');
    lines.push('¡Hola! Me gustaría confirmar este pedido. Quedo atento a su confirmación. 🙌');

    const message = lines.join('\n');
    const waUrl = 'https://wa.me/' + STORE_CONFIG.whatsappNumber + '?text=' + encodeURIComponent(message);

    // 1. Disparo síncrono a WhatsApp antes de cualquier await para evitar bloqueadores.
    const waWin = window.open(waUrl, '_blank', 'noopener,noreferrer');

    // 2. Guardar borrador conveniente del cliente y registrar cooldown anti-duplicado.
    customerDraft.phone = phoneDigits;
    saveCustomerDraft();
    lastOrderSig = sig;
    lastOrderAt = Date.now();

    // 3. Limpiar bolsa activa y mostrar pantalla de confirmación resiliente.
    bag.length = 0;
    customerDraft.change = '';
    customerDraft.notes = '';
    saveBag();
    refreshBag();

    const syncPill = el('div', { className: 'sync-pill', role: 'status' }, 'Registrando pedido en cocina…');
    showConfirmation({
      itemsSnapshot,
      subtotalVal,
      orderType,
      waUrl,
      message,
      popupOpened: Boolean(waWin),
      syncPill
    });

    // 4. Registro en Firestore en paralelo con 1 reintento silencioso (omitido si saltó el honeypot).
    const payload = {
      name,
      phone: phoneDigits,
      address: finalAddress,
      orderType,
      payment,
      changeAmount: changeRaw,
      notes,
      items: itemsSnapshot,
      subtotal: subtotalVal
    };

    const isBot = Boolean(hpInput.value.trim());
    if (isBot) {
      syncPill.className = 'sync-pill ok';
      syncPill.textContent = 'Listo para enviar por WhatsApp.';
      submittingOrder = false;
      return;
    }

    const persistOrder = async () => {
      const client = await servicio();
      await client.registrarPedido(payload);
    };

    persistOrder()
      .catch(() => new Promise(r => setTimeout(r, 1500)).then(persistOrder))
      .then(() => {
        if (syncPill.isConnected) {
          syncPill.className = 'sync-pill ok';
          syncPill.replaceChildren(svgIcon('check'), 'Pedido registrado en cocina');
        }
      })
      .catch(err => {
        console.warn('No se pudo registrar el pedido en Firestore:', err);
        if (syncPill.isConnected) {
          syncPill.className = 'sync-pill warn';
          syncPill.textContent = 'Tu mensaje de WhatsApp sigue listo aunque no conectó con cocina.';
        }
      })
      .finally(() => {
        submittingOrder = false;
      });
  });

  openSheet('Confirmar pedido', [form]);
}

document.querySelectorAll('[data-cart]').forEach(b => b.addEventListener('click', cart));

// =========================================================================
// COMPRESIÓN ESTRICTA DE PORTADAS (<= 163840 BYTES) Y CARGA DIFERIDA
// =========================================================================
function canvasToBlob(canvas, type, quality) {
  return new Promise(resolve => {
    try {
      canvas.toBlob(blob => resolve(blob), type, quality);
    } catch {
      resolve(null);
    }
  });
}

async function compress(file) {
  if (!file || !file.type.startsWith('image/') || file.size > 30 * 1024 * 1024) {
    throw new Error('Elige una imagen de hasta 30 MB.');
  }
  const im = new Image();
  const url = URL.createObjectURL(file);
  try {
    im.src = url;
    await im.decode();
    const canvas = document.createElement('canvas');
    let ratio = Math.min(1, 1440 / Math.max(im.naturalWidth, im.naturalHeight));

    for (let step = 0; step < 6; step++) {
      canvas.width = Math.max(1, Math.round(im.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(im.naturalHeight * ratio));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff9e9';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(im, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.84, 0.72, 0.60]) {
        let blob = await canvasToBlob(canvas, 'image/webp', quality);
        if (!blob || blob.type !== 'image/webp') {
          blob = await canvasToBlob(canvas, 'image/jpeg', quality);
        }
        if (blob && ['image/webp', 'image/jpeg'].includes(blob.type) && blob.size > 0 && blob.size <= MAX_COVER_BYTES) {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const previewUrl = registerBlobUrl(blob);
          return { tipo: blob.type, bytes, blob, previewUrl };
        }
      }
      ratio *= 0.75;
    }
    throw new Error('Prueba con una foto de menor resolución.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

let registros = new Map();
let revision = 0;
const fotos = new Map();
const resolvedFotoUrls = new Map();

function fotoActual(p) {
  if (!p.version) return Promise.resolve(img(p));
  const key = p.id + '/' + p.version;
  if (!fotos.has(key)) {
    const task = (async () => {
      const cachedBlob = await idbGetCover(p.id, p.version);
      if (cachedBlob) {
        const url = registerBlobUrl(cachedBlob);
        resolvedFotoUrls.set(key, url);
        return url;
      }
      const { blob } = await enqueueCoverTask(() => authClient.foto(p.id, p.version));
      await idbPutCover(p.id, p.version, blob);
      const url = registerBlobUrl(blob);
      resolvedFotoUrls.set(key, url);
      return url;
    })().catch(err => {
      fotos.delete(key);
      throw err;
    });
    fotos.set(key, task);
  }
  return fotos.get(key);
}

const lazy = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const node = entry.target;
    lazy.unobserve(node);
    const p = product(node.dataset.cover);
    if (!p || !p.version) continue;
    const version = p.version;
    fotoActual(p).then(url => {
      const safe = safeUrl(url);
      if (node.isConnected && p.version === version && safe) {
        node.src = safe;
        node.classList.remove('is-loading');
        if (node.id === 'cover') node.classList.add('is-ready');
      }
    }).catch(() => {
      if (node.isConnected) {
        node.src = img(p);
        node.classList.remove('is-loading');
        if (node.id === 'cover') node.classList.add('is-ready');
        node.alt = 'Imagen de referencia';
      }
    });
  }
}, { rootMargin: '120px' });

function observarFotos() {
  lazy.disconnect();
  document.querySelectorAll('img[data-cover]').forEach(n => {
    const p = product(n.dataset.cover);
    if (p?.version && (p.visible || (ownerId && n.closest('#items')))) lazy.observe(n);
  });
}

// =========================================================================
// SINCRONIZACIÓN DE CATÁLOGO Y RECONCILIACIÓN DE BOLSA
// =========================================================================
function actualizar(map) {
  registros = map;
  catalogSynced = true;
  loadingCatalog = false;

  products.forEach(p => {
    const r = map.get(p.id);
    const orig = original(p);
    const safeRemote = r?.fotoUrl ? safeUrl(r.fotoUrl) : '';
    Object.assign(p, {
      visible: r?.publicado === true,
      price: r && typeof r.precioCentavos === 'number' ? r.precioCentavos / 100 : orig.price,
      sold: r?.agotado === true,
      version: typeof r?.fotoVersion === 'string' ? r.fotoVersion : '',
      photo: safeRemote,
      name: orig.name.replace(' (combo.sh)', ''),
      description: orig.description
    });
  });

  estado = products.some(p => p.visible) ? '' : 'Todavía no hay productos publicados.';

  let removedCount = 0;
  let priceChanged = false;
  for (let i = bag.length - 1; i >= 0; i--) {
    const item = bag[i];
    if (!item.p.visible || item.p.sold) {
      bag.splice(i, 1);
      removedCount++;
    } else if (typeof item.cachedPrice === 'number' && item.cachedPrice !== item.p.price) {
      item.cachedPrice = item.p.price;
      priceChanged = true;
    }
  }
  if (removedCount || priceChanged) saveBag();
  if (removedCount) {
    toast('Actualizamos tu pedido: ' + removedCount + (removedCount === 1 ? ' producto ya no está disponible.' : ' productos ya no están disponibles.'));
  } else if (priceChanged) {
    toast('Los precios de tu pedido se actualizaron con el menú vigente.');
  }

  refreshBag();
  render();
}

function avisoError(e) {
  if (e?.code === 'conflict') return 'La ficha cambió en otro dispositivo. Actualiza el catálogo y revisa los datos.';
  if (e?.code === 'permission-denied') return 'Firebase denegó el cambio. Revisa tu cuenta y las reglas del catálogo y de fotos.';
  return 'No se pudo confirmar la operación. Revisa tu conexión y actualiza el catálogo.';
}

let authClient = null;
let ownerId = null;

async function servicio() {
  if (!authClient) {
    const client = await import('./acceso.js');
    if (!authClient) {
      authClient = client;
      client.observar(uid => {
        if (ownerId && uid !== ownerId) resetEditor();
      });
    }
  }
  return authClient;
}

async function refrescarHorarios() {
  try {
    const client = await servicio();
    const remote = await client.leerHorarios();
    if (remote) applyHoursConfig(remote, true);
  } catch (err) {
    console.warn('[Horarios] Usando horario local:', err?.code || err?.message || err);
  }
}

async function refrescar(privado = false) {
  const rev = ++revision;
  const [result] = await Promise.all([
    (await servicio()).listar(privado),
    refrescarHorarios()
  ]);
  if (rev === revision && (!privado || ownerId)) actualizar(result);
}

async function publico() {
  try {
    await refrescar(false);
  } catch {
    if (!ownerId) {
      loadingCatalog = false;
      estado = 'No se pudo consultar el menú. Revisa tu conexión y recarga la página.';
      render();
    }
  }
}

// =========================================================================
// PANEL DE ADMINISTRACIÓN OCULTO (/#editar)
// =========================================================================
function manager(msg = '') {
  if (!ownerId) return askAccess();
  const pendientes = products.filter(p => !registros.has(p.id));
  const desactualizados = products.filter(p => {
    const r = registros.get(p.id);
    return r && (r.nombre !== p.name || r.descripcion !== p.description);
  });
  const seedLabel = pendientes.length === products.length
    ? 'Cargar los 19 productos'
    : 'Agregar ' + pendientes.length + ' faltantes';

  const statusNode = el('p', { role: 'status', id: 'managerStatus', text: msg });
  const findInput = el('input', {
    id: 'find',
    type: 'search',
    placeholder: 'Buscar producto',
    'aria-label': 'Buscar producto',
    maxlength: '60'
  });
  const itemsWrap = el('div', { id: 'items' });

  const seedBtn = pendientes.length
    ? el('button', {
        type: 'button',
        className: 'pill full black',
        id: 'seed',
        text: seedLabel,
        onClick: async e => {
          if (!confirm('¿Crear y publicar en productos_tux las ' + pendientes.length + ' fichas faltantes con sus precios del menú original? Serán de lectura pública. Los productos existentes se conservarán.')) return;
          const btn = e.currentTarget;
          btn.disabled = true;
          statusNode.textContent = 'Comprobando las fichas existentes…';
          try {
            const n = await authClient.cargarInicial(pendientes.map(p => ({ ...original(p), name: p.name })));
            if (!ownerId) return;
            await refrescar(true);
            if (statusNode.isConnected) manager(n + ' productos creados.');
          } catch (err) {
            statusNode.textContent = avisoError(err);
            btn.disabled = false;
          }
        }
      })
    : null;

  const syncTextsBtn = desactualizados.length
    ? el('button', {
        type: 'button',
        className: 'pill full soft',
        id: 'syncTexts',
        text: 'Actualizar nombres y descripciones en Firebase (' + desactualizados.length + ')',
        onClick: async e => {
          if (!confirm('¿Actualizar nombres y descripciones en Firestore para ' + desactualizados.length + ' productos? Se conservarán precios, fotos, stock y visibilidad.')) return;
          const btn = e.currentTarget;
          btn.disabled = true;
          statusNode.textContent = 'Actualizando textos en Firestore…';
          try {
            const n = await authClient.sincronizarTextos(desactualizados);
            if (!ownerId) return;
            await refrescar(true);
            if (statusNode.isConnected) manager(n + ' productos actualizados.');
          } catch (err) {
            statusNode.textContent = avisoError(err);
            btn.disabled = false;
          }
        }
      })
    : null;

  const showItems = () => {
    const q = clean(findInput.value);
    const matching = products.filter(p => registros.has(p.id) && clean(p.name).includes(q));
    if (!matching.length) {
      itemsWrap.replaceChildren(registros.size ? el('p', { className: 'muted', text: 'Sin resultados.' }) : document.createTextNode(''));
      return;
    }
    itemsWrap.replaceChildren(
      ...matching.map(p =>
        el('button', {
          type: 'button',
          className: 'summary',
          dataset: { edit: p.id },
          onClick: () => edit(p)
        },
          el('img', { dataset: { cover: p.id }, loading: 'lazy', decoding: 'async', src: img(p), alt: '', width: '64', height: '66' }),
          el('div', null,
            el('strong', { text: p.name }),
            el('p', { text: money(p.price) + ' · ' + (!p.visible ? 'Oculto' : p.sold ? 'Agotado' : 'Disponible') })
          ),
          svgIcon('edit')
        )
      )
    );
    observarFotos();
  };

  findInput.addEventListener('input', showItems);

  const hoursCardBtn = el('button', {
    type: 'button',
    id: 'edit-hours-btn',
    className: 'summary hours-card-btn',
    onClick: () => editHours()
  },
    el('div', null,
      el('strong', { text: 'Horarios de atención' }),
      el('p', { text: formatScheduleSummary(storeHours).shortSummary }),
      el('p', { text: 'Estado actual: ' + getStoreStatus().label })
    ),
    svgIcon('edit')
  );

  openSheet('Editar menú', [
    el('div', { className: 'row' },
      el('button', {
        type: 'button',
        id: 'visit',
        className: 'pill lime',
        text: 'Vista previa',
        onClick: () => {
          $('sheet').close();
          location.hash = '';
          window.scrollTo(0, 0);
        }
      }),
      el('button', { type: 'button', id: 'leave', className: 'link', text: 'Cerrar sesión', onClick: logout })
    ),
    el('p', { className: 'muted', text: 'Los cambios se guardan en Firestore. Cualquier persona puede consultar los productos publicados y sus fotos.' }),
    hoursCardBtn,
    seedBtn,
    syncTextsBtn,
    statusNode,
    el('div', { className: 'row' },
      el('label', { className: 'search' }, el('i', null, svgIcon('search')), findInput),
      el('button', {
        type: 'button',
        className: 'link',
        id: 'sync',
        text: 'Actualizar',
        onClick: async () => {
          try {
            await refrescar(true);
            if (statusNode.isConnected) manager('Catálogo actualizado.');
          } catch (e) {
            statusNode.textContent = avisoError(e);
          }
        }
      })
    ),
    itemsWrap
  ]);

  showItems();
}

function edit(p) {
  if (!ownerId) return askAccess();
  const previo = registros.get(p.id);
  let cambio;
  let run = 0;

  const preview = el('img', { src: img(p), className: 'pic', id: 'preview', alt: 'Foto de ' + p.name, width: '660', height: '400' });
  const fileInput = el('input', { type: 'file', hidden: true, id: 'file', accept: 'image/*' });
  const priceInput = el('input', {
    id: 'price',
    type: 'number',
    step: '0.01',
    inputmode: 'decimal',
    required: true,
    min: '1',
    max: '9999',
    value: String(p.price)
  });
  const stockSelect = el('select', { id: 'stock' },
    el('option', { value: 'yes', selected: !p.sold, text: 'Disponible' }),
    el('option', { value: 'no', selected: p.sold, text: 'Agotado' })
  );
  const visibleCheck = el('input', { id: 'visible', type: 'checkbox', checked: p.visible });
  const hint = el('p', { className: 'muted', role: 'status', id: 'hint', text: 'La imagen se optimiza (≤ 160 KB) antes de enviarse a Firestore.' });
  const storeBtn = el('button', { type: 'submit', id: 'store', className: 'pill lime', text: 'Guardar en Firebase' });

  if (p.version) {
    fotoActual(p).then(url => {
      const safe = safeUrl(url);
      if (run === 0 && safe) preview.src = safe;
    }).catch(() => {
      if (run === 0) hint.textContent = 'No se pudo cargar la portada. Si no la cambias se conservará.';
    });
  }

  fileInput.addEventListener('change', async () => {
    if (!fileInput.files.length) return;
    const n = ++run;
    storeBtn.disabled = true;
    hint.className = 'muted';
    hint.textContent = 'Optimizando foto…';
    try {
      const result = await compress(fileInput.files[0]);
      if (n !== run) return;
      cambio = result;
      preview.src = result.previewUrl;
      hint.textContent = 'Foto optimizada · ' + Math.ceil(result.bytes.byteLength / 1024) + ' KB (' + result.tipo.replace('image/', '').toUpperCase() + '). Lista para guardar.';
    } catch {
      if (n === run) {
        hint.className = 'alert';
        hint.textContent = 'No se pudo procesar. Prueba con un JPG o PNG de hasta 30 MB.';
      }
    } finally {
      if (n === run) storeBtn.disabled = false;
    }
  });

  const form = el('form', { id: 'editForm' },
    preview,
    fileInput,
    el('button', {
      type: 'button',
      className: 'pill black full',
      id: 'replace',
      onClick: () => fileInput.click()
    }, svgIcon('edit'), 'Cambiar foto'),
    el('button', {
      type: 'button',
      className: 'link',
      id: 'resetPhoto',
      text: 'Usar foto original',
      onClick: () => {
        run++;
        storeBtn.disabled = false;
        cambio = null;
        fileInput.value = '';
        preview.src = img(original(p));
        hint.className = 'muted';
        hint.textContent = 'Al guardar se quitará la foto subida y se usará la original.';
      }
    }),
    el('div', { className: 'row' },
      el('label', { className: 'field' }, 'Precio en MXN', priceInput),
      el('label', { className: 'field' }, 'Disponibilidad', stockSelect)
    ),
    el('label', { className: 'choice' }, visibleCheck, 'Mostrar en el menú público'),
    hint,
    el('div', { className: 'row action' },
      el('button', { type: 'button', id: 'cancel', className: 'link', text: 'Volver', onClick: () => manager() }),
      storeBtn
    )
  );

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (storeBtn.disabled || !ownerId) return;
    const data = {
      nombre: p.name,
      descripcion: p.description,
      precioCentavos: Math.round(Number(priceInput.value) * 100),
      agotado: stockSelect.value === 'no',
      publicado: visibleCheck.checked
    };
    if (!data.publicado && previo.publicado && !confirm('¿Ocultar el producto y su foto en el catálogo?')) return;
    if (data.publicado && (!previo.publicado || cambio !== undefined) && !confirm('¿Guardar este producto y dejar su foto visible para los clientes?')) return;

    const uid = ownerId;
    form.querySelectorAll('input,button,select').forEach(n => { n.disabled = true; });
    hint.className = 'muted';
    hint.textContent = 'Guardando en Firestore…';

    try {
      const saved = await authClient.guardar(p.id, previo, data, cambio);
      if (uid !== ownerId) return;
      revision++;
      if (cambio && saved.fotoVersion) {
        await idbPutCover(p.id, saved.fotoVersion, cambio.blob);
        const key = p.id + '/' + saved.fotoVersion;
        fotos.set(key, Promise.resolve(cambio.previewUrl));
        resolvedFotoUrls.set(key, cambio.previewUrl);
      } else if (cambio === null) {
        await idbDeleteCover(p.id);
      }
      actualizar(new Map(registros).set(p.id, saved));
      if (form.isConnected && $('sheet').open) manager(p.name + ' · Guardado en Firestore.');
    } catch (err) {
      form.querySelectorAll('input,button,select').forEach(n => { n.disabled = false; });
      hint.textContent = avisoError(err);
      hint.className = 'alert';
    }
  });

  openSheet(p.name, [form]);
}

function editHours() {
  if (!ownerId) return askAccess('hours');
  const draft = normalizeHoursConfig(storeHours);

  const modeSelect = el('select', { id: 'hours-mode' },
    el('option', { value: 'auto', selected: draft.modo === 'auto', text: 'Automático según horario' }),
    el('option', { value: 'open', selected: draft.modo === 'open', text: 'Forzar abierto ahora' }),
    el('option', { value: 'closed', selected: draft.modo === 'closed', text: 'Cerrado temporalmente' })
  );

  const noteInput = el('input', {
    id: 'hours-note',
    type: 'text',
    maxlength: '160',
    value: draft.nota,
    placeholder: 'Ej. Cerrado hoy por lluvia o día festivo'
  });

  const firstOpen = DAY_KEYS.find(k => draft.dias[k].open) || 'thu';
  const quickStart = el('input', { id: 'quick-start', type: 'time', value: draft.dias[firstOpen].start });
  const quickEnd = el('input', { id: 'quick-end', type: 'time', value: draft.dias[firstOpen].end });

  const previewStatus = el('div', { className: 'sync-pill ok' });
  const previewText = el('p', { className: 'muted' });
  const hint = el('p', { className: 'muted', role: 'status', id: 'hours-hint', text: 'Se guarda en Firestore (config/horarios_tux) y actualiza el sitio en vivo.' });
  const saveBtn = el('button', { type: 'submit', id: 'save-hours', className: 'pill lime', text: 'Guardar horarios' });

  const dayControls = new Map();

  function refreshPreview() {
    const st = getStoreStatus(new Date(), draft);
    const summary = formatScheduleSummary(draft);
    previewStatus.className = 'sync-pill ' + (st.isOpen ? 'ok' : 'warn');
    previewStatus.textContent = st.label;
    previewText.textContent = summary.fullSummary;
  }

  const daysWrap = el('div', { className: 'hours-days-list' },
    DAY_KEYS.map(key => {
      const d = draft.dias[key];
      const chk = el('input', { type: 'checkbox', checked: d.open, 'aria-label': `Abrir ${DAY_LABELS[key]}` });
      const startIn = el('input', { type: 'time', value: d.start, 'aria-label': `Apertura ${DAY_LABELS[key]}` });
      const endIn = el('input', { type: 'time', value: d.end, 'aria-label': `Cierre ${DAY_LABELS[key]}` });
      const timesBox = el('div', { className: 'hours-day-times', hidden: !d.open },
        startIn,
        el('span', { className: 'muted', text: 'a' }),
        endIn
      );
      const closedTag = el('span', { className: 'hours-day-closed', hidden: d.open, text: 'Cerrado' });
      const rowEl = el('div', { className: 'hours-day-row' + (d.open ? '' : ' is-off') },
        el('label', { className: 'hours-day-toggle' }, chk, DAY_LABELS[key]),
        timesBox,
        closedTag
      );

      const syncRow = () => {
        d.open = chk.checked;
        d.start = isValidTimeStr(startIn.value) ? startIn.value : d.start;
        d.end = isValidTimeStr(endIn.value) ? endIn.value : d.end;
        timesBox.hidden = !d.open;
        closedTag.hidden = d.open;
        rowEl.classList.toggle('is-off', !d.open);
        refreshPreview();
      };

      chk.addEventListener('change', syncRow);
      startIn.addEventListener('change', syncRow);
      endIn.addEventListener('change', syncRow);
      dayControls.set(key, { chk, startIn, endIn, syncRow });
      return rowEl;
    })
  );

  const applyQuickBtn = el('button', {
    type: 'button',
    className: 'pill soft',
    id: 'apply-quick-hours',
    text: 'Aplicar a días abiertos',
    onClick: () => {
      if (!isValidTimeStr(quickStart.value) || !isValidTimeStr(quickEnd.value)) {
        hint.className = 'alert';
        hint.textContent = 'Elige una hora de apertura y cierre válidas.';
        return;
      }
      if (quickStart.value === quickEnd.value) {
        hint.className = 'alert';
        hint.textContent = 'La hora de cierre debe ser distinta a la de apertura.';
        return;
      }
      let updated = 0;
      for (const [, ctrl] of dayControls) {
        if (!ctrl.chk.checked) continue;
        ctrl.startIn.value = quickStart.value;
        ctrl.endIn.value = quickEnd.value;
        ctrl.syncRow();
        updated++;
      }
      hint.className = 'muted';
      hint.textContent = updated
        ? `Horario ${formatTime12(quickStart.value)} a ${formatTime12(quickEnd.value)} aplicado a ${updated} día(s).`
        : 'Activa al menos un día para aplicar este horario.';
    }
  });

  const resetBtn = el('button', {
    type: 'button',
    className: 'link',
    id: 'reset-hours-default',
    text: 'Restablecer horario habitual (Jue a Dom)',
    onClick: () => {
      const def = buildDefaultHoursConfig();
      draft.modo = def.modo;
      draft.nota = def.nota;
      modeSelect.value = def.modo;
      noteInput.value = def.nota;
      quickStart.value = def.dias.thu.start;
      quickEnd.value = def.dias.thu.end;
      for (const k of DAY_KEYS) {
        const ctrl = dayControls.get(k);
        ctrl.chk.checked = def.dias[k].open;
        ctrl.startIn.value = def.dias[k].start;
        ctrl.endIn.value = def.dias[k].end;
        ctrl.syncRow();
      }
      hint.className = 'muted';
      hint.textContent = 'Borrador restablecido. Presiona "Guardar horarios" para publicar.';
    }
  });

  modeSelect.addEventListener('change', () => {
    draft.modo = modeSelect.value;
    refreshPreview();
  });
  noteInput.addEventListener('input', () => {
    draft.nota = noteInput.value.trim().slice(0, 160);
    refreshPreview();
  });

  const form = el('form', { id: 'hoursForm' },
    el('label', { className: 'field' }, 'Modo de servicio', modeSelect),
    el('label', { className: 'field' }, 'Nota o aviso (opcional)', noteInput),
    el('div', { className: 'hours-quick-box' },
      el('strong', { text: 'Aplicar horario rápido' }),
      el('div', { className: 'srow' },
        el('label', { className: 'field' }, 'Abre', quickStart),
        el('label', { className: 'field' }, 'Cierra', quickEnd)
      ),
      applyQuickBtn
    ),
    el('div', { className: 'field' },
      el('span', { text: 'Días y horas de cocina (hora de Veracruz)' }),
      daysWrap
    ),
    resetBtn,
    el('div', { className: 'hours-preview-box' },
      el('strong', { text: 'Vista previa para clientes' }),
      previewStatus,
      previewText
    ),
    hint,
    el('div', { className: 'row action' },
      el('button', { type: 'button', id: 'hours-back', className: 'link', text: 'Volver', onClick: () => manager() }),
      saveBtn
    )
  );

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (saveBtn.disabled || !ownerId) return;

    const payload = normalizeHoursConfig({
      modo: modeSelect.value,
      nota: noteInput.value,
      dias: draft.dias
    });

    for (const k of DAY_KEYS) {
      const d = payload.dias[k];
      if (d.open && d.start === d.end) {
        hint.className = 'alert';
        hint.textContent = `Revisa ${DAY_LABELS[k]}: la hora de cierre debe ser distinta a la de apertura.`;
        return;
      }
    }

    const uid = ownerId;
    form.querySelectorAll('input,button,select').forEach(n => { n.disabled = true; });
    hint.className = 'muted';
    hint.textContent = 'Guardando horarios en Firestore…';

    try {
      const saved = await authClient.guardarHorarios(payload);
      if (uid !== ownerId) return;
      applyHoursConfig(saved, true);
      render();
      if (form.isConnected && $('sheet').open) manager('Horarios guardados en Firestore.');
    } catch (err) {
      form.querySelectorAll('input,button,select').forEach(n => { n.disabled = false; });
      hint.className = 'alert';
      hint.textContent = err?.code === 'permission-denied'
        ? 'Firebase denegó el cambio en config/horarios_tux. Publica las reglas actualizadas de firestore.rules en Firebase Console.'
        : avisoError(err);
    }
  });

  refreshPreview();
  openSheet('Editar horarios', [form]);
}

const responses = {
  'auth/popup-closed-by-user': 'Se cerró la ventana de Google. Puedes volver a intentarlo.',
  'auth/cancelled-popup-request': 'Vuelve a abrir el acceso con Google.',
  'auth/popup-blocked': 'Permite las ventanas emergentes para este sitio y vuelve a intentarlo.',
  'auth/missing-initial-state': 'El navegador bloqueó el estado de sesión. Intenta recargar o abrir el enlace en Safari/Chrome.',
  'auth/unauthorized-domain': 'Comprueba que se haya autorizado este dominio en Firebase Authentication.',
  'auth/operation-not-allowed': 'Comprueba que el proveedor Google esté habilitado en Firebase Authentication.',
  'auth/network-request-failed': 'Comprueba tu conexión y vuelve a intentarlo.',
  'permission-denied': 'Firestore denegó el acceso. Revisa la cuenta propietaria y la publicación de las reglas de productos_tux.',
  'unverified': 'Usa una cuenta de Google verificada.',
  'unavailable': 'No se pudo comprobar el permiso. Inténtalo al recuperar la conexión.'
};

function resetEditor() {
  ownerId = null;
  $('manage').hidden = true;
  revision++;
  fotos.clear();
  actualizar(new Map([...registros].filter(([, r]) => r.publicado === true)));
  $('sheet').close();
  $('body').replaceChildren();
  $('notice').textContent = '';
  if (location.hash === '#editar' || location.hash === '#horarios') location.hash = '';
  toast('Sesión cerrada');
}

async function logout() {
  resetEditor();
  try {
    await authClient.salir();
  } catch {
    location.reload();
  }
}

async function askAccess(target = 'manager') {
  if (ownerId) return target === 'hours' ? editHours() : manager();

  const googleBtn = el('button', { type: 'button', className: 'pill black full', id: 'google', disabled: true, text: 'Preparando acceso…' });
  const authStatus = el('p', { id: 'authStatus', className: 'alert', role: 'status' });

  openSheet('Administración', [
    el('div', { className: 'entry' },
      el('img', { src: 'assets/images/el_flaco_tux_logo.png', alt: '', width: '70', height: '70' }),
      el('h3', { text: 'El Flaco Tux' }),
      el('p', { text: 'Inicia sesión con la cuenta de Google autorizada para editar el menú.' })
    ),
    googleBtn,
    authStatus,
    el('p', { className: 'muted', text: 'Los clientes pueden ver el menú sin iniciar sesión. Los cambios del editor se guardarán en Firebase.' })
  ]);

  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!['http:', 'https:'].includes(location.protocol) || (!isLocal && location.protocol !== 'https:')) {
    googleBtn.hidden = true;
    authStatus.textContent = 'Abre el panel desde localhost o mediante una conexión segura (HTTPS).';
    return;
  }

  try {
    await servicio();
  } catch {
    googleBtn.textContent = 'Volver a cargar';
    googleBtn.disabled = false;
    googleBtn.addEventListener('click', () => location.reload(), { once: true });
    authStatus.textContent = 'No se pudo iniciar Firebase. Revisa tu conexión a internet.';
    return;
  }

  googleBtn.disabled = false;
  googleBtn.textContent = 'Continuar con Google';
  googleBtn.addEventListener('click', async () => {
    googleBtn.disabled = true;
    googleBtn.textContent = 'Verificando acceso…';
    authStatus.textContent = '';
    try {
      const uid = await authClient.ingresar();
      if (!googleBtn.isConnected || !$('sheet').open) {
        await authClient.salir();
        return;
      }
      ownerId = uid;
      try {
        await refrescar(true);
      } catch (e) {
        ownerId = null;
        await authClient.salir();
        throw e;
      }
      $('manage').hidden = false;
      if (ownerId === uid && googleBtn.isConnected && $('sheet').open) {
        if (target === 'hours') editHours();
        else manager();
      }
    } catch (err) {
      authStatus.textContent = responses[err?.code] || 'No pudimos confirmar el acceso. Comprueba tu cuenta, la conexión y las reglas de Firebase.';
      googleBtn.disabled = false;
      googleBtn.textContent = 'Continuar con Google';
    }
  });
}

$('manage').addEventListener('click', () => askAccess('manager'));

// =========================================================================
// INICIALIZACIÓN
// =========================================================================
loadCustomerDraft();
loadBag();
loadCachedHours();
updateHoursUI();
setInterval(updateHoursUI, 60000);
refreshBag();
render();
if (special) {
  idbGetLatestCover(special.id).then(rec => {
    if (!rec || catalogSynced) return;
    const url = registerBlobUrl(rec.blob);
    if (rec.version) {
      const key = special.id + '/' + rec.version;
      fotos.set(key, Promise.resolve(url));
      resolvedFotoUrls.set(key, url);
    }
    applyHeroCover(url);
  }).catch(() => {});
}
publico();

if (new URLSearchParams(location.search).get('view') === 'menu') {
  $('menu').scrollIntoView();
}
if (location.hash === '#control') {
  location.replace('control.html');
}
if (location.hash === '#editar') askAccess('manager');
if (location.hash === '#horarios') askAccess('hours');
window.addEventListener('hashchange', () => {
  if (location.hash === '#control') location.replace('control.html');
  if (location.hash === '#editar') askAccess('manager');
  if (location.hash === '#horarios') askAccess('hours');
});

if ('serviceWorker' in navigator) {
  const isLocalhost = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  if (window.location.protocol === 'https:' || isLocalhost) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(err => {
        console.warn('[PWA] No se pudo registrar el Service Worker:', err);
      });
    });
  }
}
