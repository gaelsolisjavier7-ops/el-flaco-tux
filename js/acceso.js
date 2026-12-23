// Firebase web. El catálogo usa consultas públicas y el editor requiere Google.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {initializeAuth, inMemoryPersistence, browserPopupRedirectResolver,
  GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged}
  from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore, getDocsFromServer, query, limit, collection, where, doc, getDocFromServer, runTransaction, Bytes, addDoc, serverTimestamp}
  from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const app = initializeApp({
    apiKey: "AIzaSyCYmj4iaPU-Ku6edzajvJXJtnX0qSSqTO4",
    authDomain: "entre3-finanzas.firebaseapp.com",
    projectId: "entre3-finanzas",
    storageBucket: "entre3-finanzas.firebasestorage.app",
    messagingSenderId: "352611680426",
    appId: "1:352611680426:web:1c3e851d14f2d542da10d3"
  }, 'tux-editor');
const auth = initializeAuth(app, {persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver});
const provider = new GoogleAuthProvider();
provider.setCustomParameters({prompt:'select_account'});
const db = getFirestore(app);
await auth.authStateReady();

export const salir = () => signOut(auth);
export const observar = callback => onAuthStateChanged(auth, user => callback(user?.uid));

export async function ingresar(){
  const {user} = await signInWithPopup(auth,provider);
  try{
    if(!user.emailVerified)throw Object.assign(new Error(),{code:'unverified'});
    // Solo la cuenta propietaria puede listar sin el filtro de publicado.
    // No se leen los campos del resultado ni se escribe en Firestore.
    await getDocsFromServer(query(collection(db,'productos_tux'),limit(1)));
    if(auth.currentUser?.uid !== user.uid)throw Error('Sesión finalizada');
    return user.uid;
  }catch(error){
    await salir();
    throw error;
  }
}

const catalog = collection(db,'productos_tux');
const coverDoc = id => doc(catalog,id,'fotos','portada');
export async function listar(privado=false){
  const result=await getDocsFromServer(privado?catalog:query(catalog,where('publicado','==',true)));
  return new Map(result.docs.map(x=>[x.id,x.data()]));
}
export async function cargarInicial(plantillas){
  return runTransaction(db,async tx=>{
    const actuales=await Promise.all(plantillas.map(p=>tx.get(doc(catalog,p.id))));
    let altas=0;
    actuales.forEach((docu,i)=>{
      if(docu.exists())return;
      const p=plantillas[i];
      tx.set(docu.ref,{nombre:p.name,descripcion:p.description,categoria:p.category,
        precioCentavos:Math.round(p.price*100),fotoUrl:'',agotado:false,publicado:true});
      altas++;
    });
    return altas;
  });
}
export async function foto(id,version){
  const snap=await getDocFromServer(coverDoc(id));
  const image=snap.data();
  if(image?.version!==version||!['image/jpeg','image/webp'].includes(image.tipo))throw Error('Foto no disponible');
  return 'data:'+image.tipo+';base64,'+image.imagen.toBase64();
}
// undefined conserva la portada, null la restaura y una URL de datos la reemplaza.
export async function guardar(id,prev,edicion,portada){
  const ref=doc(catalog,id);
  return runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    const actual=snap.data();
    if(!actual || Object.keys({...prev,...actual}).some(k=>prev[k]!==actual[k])){
      throw Object.assign(new Error('Ficha modificada'),{code:'conflict'});
    }
    const dato={...actual,...edicion};
    if(portada){
      const [,tipo,raw]=/^data:(image\/(?:jpeg|webp));base64,([a-zA-Z0-9+/=]+)$/.exec(portada);
      const version=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
      dato.fotoVersion=version;dato.fotoUrl='';
      tx.set(coverDoc(id),{tipo,version,imagen:Bytes.fromBase64String(raw)});
    }else if(portada===null){
      dato.fotoUrl='';
      if(actual.fotoVersion)tx.delete(coverDoc(id));
      delete dato.fotoVersion;
    }
    tx.set(ref,dato);
    return dato;
  });
}

export async function sincronizarTextos(plantillas){
  return runTransaction(db,async tx=>{
    const actuales=await Promise.all(plantillas.map(p=>tx.get(doc(catalog,p.id))));
    let cambios=0;
    actuales.forEach((docu,i)=>{
      if(!docu.exists())return;
      const actual=docu.data();
      const p=plantillas[i];
      if(actual.nombre===p.name && actual.descripcion===p.description)return;
      tx.set(docu.ref,{...actual,nombre:p.name,descripcion:p.description});
      cambios++;
    });
    return cambios;
  });
}

export async function registrarPedido({ name, phone, address, orderType, payment, changeAmount, notes, items, subtotal }) {
  await addDoc(collection(db, 'pedidos'), {
    fecha: serverTimestamp(),
    cliente: { nombre: name, telefono: phone, direccion: address },
    modalidad: orderType,
    metodo_pago: payment,
    cambio: changeAmount || null,
    notas: notes || null,
    productos: items,
    subtotal,
    total: subtotal,
    estado: 'Pendiente',
    origen: 'web'
  });
}
