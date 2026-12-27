/**
 * CAPA DE FIREBASE AUTH + FIRESTORE PARA EL MÓDULO DE CONTROL — EL FLACO TUX
 * --------------------------------------------------------------------------
 * Conectado al mismo proyecto `entre3-finanzas`, con el mismo App Check y
 * Google Sign-In autorizado que el panel de administración.
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app-check.js';
import {
  initializeAuth,
  browserLocalPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  query,
  where,
  orderBy,
  limit,
  getDocsFromServer,
  onSnapshot,
  runTransaction,
  writeBatch,
  increment,
  setDoc,
  addDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

import {
  INITIAL_INSUMOS,
  INITIAL_CATALOG,
  INITIAL_RECETAS
} from './control-data.js';

const APP_CHECK_SITE_KEY = '6Lc_pE4uAAAAALkemQcbux12paS3Pk3_3qoqkeVP';

const authDomain = location.hostname === 'el-flaco-tux.vercel.app'
  ? location.hostname
  : 'entre3-finanzas.firebaseapp.com';

const app = initializeApp({
  apiKey: 'AIzaSyCYmj4iaPU-Ku6edzajvJXJtnX0qSSqTO4',
  authDomain,
  projectId: 'entre3-finanzas',
  storageBucket: 'entre3-finanzas.firebasestorage.app',
  messagingSenderId: '352611680426',
  appId: '1:352611680426:web:1c3e851d14f2d542da10d3'
}, 'tux-control');

if (APP_CHECK_SITE_KEY) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(APP_CHECK_SITE_KEY),
      isTokenAutoRefreshEnabled: true
    });
  } catch (err) {
    console.warn('[AppCheck] No se pudo inicializar:', err);
  }
}

const auth = initializeAuth(app, {
  persistence: [browserLocalPersistence, inMemoryPersistence],
  popupRedirectResolver: browserPopupRedirectResolver
});

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });
const db = getFirestore(app);

await auth.authStateReady();

const colProductos = collection(db, 'productos_tux');
const colInsumos = collection(db, 'insumos');
const colRecetas = collection(db, 'recetas');
const colVentas = collection(db, 'ventas');
const colMovimientos = collection(db, 'movimientos');

// =========================================================================
// AUTENTICACIÓN
// =========================================================================
export const salir = () => signOut(auth);

export async function verificarStaff() {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  try {
    await getDocsFromServer(query(colProductos, limit(1)));
    await getDocsFromServer(query(colInsumos, limit(1)));
    return user;
  } catch {
    return null;
  }
}

export async function ingresar() {
  const { user } = await signInWithPopup(auth, provider);
  try {
    if (!user.emailVerified) throw Object.assign(new Error('Cuenta no verificada'), { code: 'unverified' });
    await getDocsFromServer(query(colProductos, limit(1)));
    await getDocsFromServer(query(colInsumos, limit(1)));
    if (auth.currentUser?.uid !== user.uid) throw new Error('Sesión finalizada');
    return user;
  } catch (error) {
    await salir();
    throw error;
  }
}

export function observarAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

// =========================================================================
// SUSCRIPCIONES EN TIEMPO REAL
// =========================================================================
export function suscribirProductos(onData, onError) {
  return onSnapshot(colProductos, snap => {
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    onData(list);
  }, onError);
}

export function suscribirInsumos(onData, onError) {
  return onSnapshot(colInsumos, snap => {
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    onData(list);
  }, onError);
}

export function suscribirRecetas(onData, onError) {
  return onSnapshot(colRecetas, snap => {
    const map = new Map();
    snap.docs.forEach(d => {
      const data = d.data();
      map.set(d.id, Array.isArray(data.ingredientes) ? data.ingredientes : []);
    });
    onData(map);
  }, onError);
}

export function suscribirVentas(startDate, endDate, onData, onError) {
  const q = query(
    colVentas,
    where('fecha', '>=', Timestamp.fromDate(startDate)),
    where('fecha', '<=', Timestamp.fromDate(endDate)),
    orderBy('fecha', 'desc')
  );
  return onSnapshot(q, snap => {
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    onData(list);
  }, onError);
}

export function suscribirMovimientos(startDate, endDate, onData, onError) {
  const q = query(
    colMovimientos,
    where('fecha', '>=', Timestamp.fromDate(startDate)),
    where('fecha', '<=', Timestamp.fromDate(endDate)),
    orderBy('fecha', 'desc')
  );
  return onSnapshot(q, snap => {
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    onData(list);
  }, onError);
}

// =========================================================================
// PRECARGA DE INVENTARIO, CATÁLOGO Y RECETAS
// =========================================================================
export async function cargarInventarioInicial() {
  const existingSnap = await getDocsFromServer(colInsumos);
  const existingIds = new Set(existingSnap.docs.map(d => d.id));
  const batch = writeBatch(db);
  let agregados = 0;

  for (const ins of INITIAL_INSUMOS) {
    if (existingIds.has(ins.id)) continue;
    batch.set(doc(colInsumos, ins.id), {
      nombre: ins.nombre,
      categoria: ins.categoria,
      unidad: ins.unidad,
      stock_actual: ins.stock_actual,
      stock_minimo: ins.stock_minimo,
      actualizado: serverTimestamp()
    });
    agregados++;
  }

  if (agregados > 0) await batch.commit();
  return agregados;
}

/**
 * Precarga:
 *  - Insumos faltantes (sin sobreescribir stock existente)
 *  - Catálogo exacto de El Flaco Tux (sin combos, sin sobreescribir productos existentes)
 *  - Recetas automáticas faltantes (sin sobreescribir recetas ya editadas)
 */
export async function precargarMenuYRecetas({ forzarRecetas = false } = {}) {
  const [insSnap, prodSnap, recSnap] = await Promise.all([
    getDocsFromServer(colInsumos),
    getDocsFromServer(colProductos),
    getDocsFromServer(colRecetas)
  ]);

  const existingInsumos = new Set(insSnap.docs.map(d => d.id));
  const existingProductos = new Set(prodSnap.docs.map(d => d.id));
  const existingRecetas = new Set(recSnap.docs.map(d => d.id));

  const batch = writeBatch(db);
  let insumosAltas = 0;
  let productosAltas = 0;
  let recetasAltas = 0;

  for (const ins of INITIAL_INSUMOS) {
    if (existingInsumos.has(ins.id)) continue;
    batch.set(doc(colInsumos, ins.id), {
      nombre: ins.nombre,
      categoria: ins.categoria,
      unidad: ins.unidad,
      stock_actual: ins.stock_actual,
      stock_minimo: ins.stock_minimo,
      actualizado: serverTimestamp()
    });
    insumosAltas++;
  }

  for (const prod of INITIAL_CATALOG) {
    if (existingProductos.has(prod.id)) continue;
    batch.set(doc(colProductos, prod.id), {
      nombre: prod.nombre,
      descripcion: prod.descripcion,
      categoria: prod.categoria,
      precioCentavos: prod.precioCentavos,
      fotoUrl: '',
      agotado: false,
      publicado: true
    });
    productosAltas++;
  }

  for (const [prodId, ingredientes] of Object.entries(INITIAL_RECETAS)) {
    if (!forzarRecetas && existingRecetas.has(prodId)) continue;
    batch.set(doc(colRecetas, prodId), {
      productoId: prodId,
      ingredientes,
      actualizado: serverTimestamp()
    });
    recetasAltas++;
  }

  if (insumosAltas + productosAltas + recetasAltas > 0) {
    await batch.commit();
  }

  return { insumosAltas, productosAltas, recetasAltas };
}

// =========================================================================
// POS: REGISTRAR Y ANULAR VENTAS (CON DESCUENTO / REVERSIÓN ATÓMICA)
// =========================================================================
export async function registrarVenta({ items, total, metodoPago, origen, descuentosMap }) {
  const ventaRef = doc(colVentas);
  const descuentos = Object.entries(descuentosMap)
    .filter(([, cant]) => Number(cant) > 0)
    .map(([insumoId, cantidad]) => ({ insumoId, cantidad: Number(cantidad) }));

  await runTransaction(db, async tx => {
    const insumoRefs = descuentos.map(d => doc(colInsumos, d.insumoId));
    const snaps = await Promise.all(insumoRefs.map(r => tx.get(r)));

    snaps.forEach((snap, idx) => {
      if (!snap.exists()) return;
      const actual = Number(snap.data().stock_actual) || 0;
      const nuevo = Math.max(0, Number((actual - descuentos[idx].cantidad).toFixed(2)));
      tx.update(insumoRefs[idx], {
        stock_actual: nuevo,
        actualizado: serverTimestamp()
      });
    });

    tx.set(ventaRef, {
      fecha: serverTimestamp(),
      items,
      total: Number(total),
      metodo_pago: metodoPago,
      origen,
      descuentos,
      registrado_por: auth.currentUser?.email || ''
    });
  });

  return ventaRef.id;
}

export async function anularVenta(venta) {
  const ventaRef = doc(colVentas, venta.id);
  const descuentos = Array.isArray(venta.descuentos) ? venta.descuentos : [];

  await runTransaction(db, async tx => {
    const ventaSnap = await tx.get(ventaRef);
    if (!ventaSnap.exists()) return;

    const insumoRefs = descuentos.map(d => doc(colInsumos, d.insumoId));
    const snaps = await Promise.all(insumoRefs.map(r => tx.get(r)));

    snaps.forEach((snap, idx) => {
      if (!snap.exists()) return;
      const actual = Number(snap.data().stock_actual) || 0;
      const cant = Number(descuentos[idx].cantidad) || 0;
      tx.update(insumoRefs[idx], {
        stock_actual: Number((actual + cant).toFixed(2)),
        actualizado: serverTimestamp()
      });
    });

    tx.delete(ventaRef);
  });
}

// =========================================================================
// GASTOS, SALARIOS Y COMPRAS DE INSUMOS
// =========================================================================
export async function registrarMovimiento({
  tipo,
  categoria,
  descripcion,
  monto,
  metodoPago,
  fechaClave = ''
}) {
  const ref = await addDoc(colMovimientos, {
    fecha: serverTimestamp(),
    tipo, // 'salario' | 'gasto' | 'compra_insumo'
    categoria,
    descripcion: descripcion || categoria,
    monto: Number(monto),
    metodo_pago: metodoPago,
    fecha_clave: fechaClave,
    registrado_por: auth.currentUser?.email || ''
  });
  return ref.id;
}

export async function registrarCompraInsumo({ insumoId, insumoNombre, unidad, cantidad, monto, metodoPago }) {
  const movRef = doc(colMovimientos);
  const insRef = doc(colInsumos, insumoId);

  await runTransaction(db, async tx => {
    const snap = await tx.get(insRef);
    if (!snap.exists()) throw new Error('El insumo seleccionado no existe.');
    const actual = Number(snap.data().stock_actual) || 0;
    const cant = Number(cantidad);
    tx.update(insRef, {
      stock_actual: Number((actual + cant).toFixed(2)),
      actualizado: serverTimestamp()
    });

    tx.set(movRef, {
      fecha: serverTimestamp(),
      tipo: 'compra_insumo',
      categoria: 'Compra de insumo',
      descripcion: `${insumoNombre} (+${cant} ${unidad})`,
      monto: Number(monto),
      metodo_pago: metodoPago,
      insumo_id: insumoId,
      cantidad: cant,
      unidad,
      registrado_por: auth.currentUser?.email || ''
    });
  });

  return movRef.id;
}

export async function registrarTicketBatch({ tienda = '', metodoPago = 'Efectivo', items = [] }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('No hay artículos seleccionados para guardar.');
  }

  const batch = writeBatch(db);
  const email = auth.currentUser?.email || '';
  const tiendaLimpia = String(tienda || '').trim().slice(0, 80);
  const tiendaSuffix = tiendaLimpia ? ` · ${tiendaLimpia}` : '';

  const stockPorInsumo = new Map();
  let movimientosCreados = 0;

  for (const item of items) {
    const monto = Number((Number(item.monto) || 0).toFixed(2));
    if (monto <= 0) continue;

    if (item.esInsumo && item.insumoId) {
      const cant = Number((Number(item.cantidad) || 0).toFixed(2));
      if (cant <= 0) continue;

      const unidad = item.unidad || 'pza';
      const insumoNombre = item.insumoNombre || item.descripcion || item.insumoId;
      stockPorInsumo.set(
        item.insumoId,
        Number(((stockPorInsumo.get(item.insumoId) || 0) + cant).toFixed(2))
      );

      batch.set(doc(colMovimientos), {
        fecha: serverTimestamp(),
        tipo: 'compra_insumo',
        categoria: 'Compra de insumo',
        descripcion: `${insumoNombre} (+${cant} ${unidad})${tiendaSuffix}`,
        monto,
        metodo_pago: metodoPago,
        insumo_id: item.insumoId,
        cantidad: cant,
        unidad,
        origen_ticket: tiendaLimpia || 'Ticket IA',
        registrado_por: email
      });
      movimientosCreados++;
    } else {
      const categoria = item.categoriaGasto || 'Otro';
      const desc = String(item.descripcion || '').trim().slice(0, 100);
      batch.set(doc(colMovimientos), {
        fecha: serverTimestamp(),
        tipo: 'gasto',
        categoria,
        descripcion: desc ? `${categoria}: ${desc}${tiendaSuffix}` : `${categoria}${tiendaSuffix}`,
        monto,
        metodo_pago: metodoPago,
        origen_ticket: tiendaLimpia || 'Ticket IA',
        registrado_por: email
      });
      movimientosCreados++;
    }
  }

  for (const [insumoId, totalCant] of stockPorInsumo.entries()) {
    batch.update(doc(colInsumos, insumoId), {
      stock_actual: increment(totalCant),
      actualizado: serverTimestamp()
    });
  }

  if (movimientosCreados === 0) {
    throw new Error('Revisa que los ítems marcados tengan monto y cantidad mayores a 0.');
  }

  await batch.commit();
  return {
    movimientosCreados,
    insumosActualizados: stockPorInsumo.size
  };
}

export async function anularMovimiento(mov) {
  const movRef = doc(colMovimientos, mov.id);
  if (mov.tipo === 'compra_insumo' && mov.insumo_id && Number(mov.cantidad) > 0) {
    const insRef = doc(colInsumos, mov.insumo_id);
    await runTransaction(db, async tx => {
      const movSnap = await tx.get(movRef);
      if (!movSnap.exists()) return;
      const insSnap = await tx.get(insRef);
      if (insSnap.exists()) {
        const actual = Number(insSnap.data().stock_actual) || 0;
        const nuevo = Math.max(0, Number((actual - Number(mov.cantidad)).toFixed(2)));
        tx.update(insRef, {
          stock_actual: nuevo,
          actualizado: serverTimestamp()
        });
      }
      tx.delete(movRef);
    });
  } else {
    await deleteDoc(movRef);
  }
}

// =========================================================================
// INVENTARIO Y RECETAS
// =========================================================================
export async function guardarInsumo(id, data) {
  const ref = doc(colInsumos, id);
  await setDoc(ref, {
    nombre: data.nombre,
    categoria: data.categoria,
    unidad: data.unidad,
    stock_actual: Number(data.stock_actual),
    stock_minimo: Number(data.stock_minimo),
    actualizado: serverTimestamp()
  }, { merge: true });
}

export async function guardarReceta(productoId, ingredientes) {
  const limpios = ingredientes
    .filter(x => x.insumoId && Number(x.cantidad) > 0)
    .map(x => ({ insumoId: x.insumoId, cantidad: Number(x.cantidad) }));
  await setDoc(doc(colRecetas, productoId), {
    productoId,
    ingredientes: limpios,
    actualizado: serverTimestamp()
  });
}
