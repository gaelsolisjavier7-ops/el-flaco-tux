'use strict';
const $ = id => document.getElementById(id);
const icons = {
  bag:'M4 7h16l1 14H3z M8 10V6a4 4 0 0 1 8 0v4',
  plus:'M12 5v14M5 12h14', x:'M6 6l12 12M18 6 6 18',
  down:'M12 3v17M5 13l7 7 7-7', search:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  pin:'M12 22S4 15 4 10a8 8 0 1 1 16 0c0 5-8 12-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  fire:'M12 22c-8 0-10-9-5-14 0 3 2 3 2 3s-1-6 4-9c-1 6 6 7 6 13 0 4-3 7-7 7ZM10 21c-2-3 2-5 2-7 3 3 4 5 2 7',
  all:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  burgers:'M3 10c0-9 18-9 18 0zM2 13h5l4 2 3-2h8M3 17h18q0 4-4 4H7q-4 0-4-4ZM10 7h.2m4 0h.2',
  combos:'M2 14c0-6 12-6 12 0zm0 3h12M3 20h10M11 7h11l-2 13h-3M16 7l1-4h4',
  boneless:'M9 14C5 10 12 2 16 3c10 1 4 16-4 13zM9 14l-4 3c-4-2-4 4 0 3 0 4 6 2 3-1l4-4',
  hotdogs:'M3 13 13 3q5-4 7 2 5 3 1 7L11 22q-5 3-7-2-5-3-1-7ZM4 19 19 4M7 21 21 7',
  sides:'M4 10q8 5 16 0l-2 11H6zM7 11 5 4M10 12 9 2M14 12l1-9M17 11l3-8'
};
function icon(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'}
document.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon));
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => '$'+Number(n.toFixed(2)).toLocaleString('es-MX',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2});
const img = p => p.photo || p.image;
const cats={all:'Todo',burgers:'Burguers',combos:'Combos',boneless:'Boneless',hotdogs:'Hot dogs',sides:'Botanas'};
const clean = s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const products=MENU_DATA.map(p=>({...p,name:p.name.replace(' (combo.sh)',''),sold:false}));
const product=id=>products.find(p=>p.id===id);
const special=product('smash-tocino');
const original=p=>MENU_DATA.find(x=>x.id===p.id);
const bag=[];
const customerDraft={name:'',phone:'',address:'',payment:'Efectivo',change:'',notes:''};
let category='all',mode='Recoger',timer;
function toast(msg){
  $('notice').textContent=msg;clearTimeout(timer);
  timer=setTimeout(()=>$('notice').textContent='',2800);
}
function openSheet(title,html){
  $('title').textContent=title;
  $('body').innerHTML=html;
  if(!$('sheet').open)$('sheet').showModal();
  $('sheet').scrollTop=0;
}
$('close').onclick=()=>$('sheet').close();
$('sheet').onclick=e=>{
  if(e.target!==$('sheet'))return;
  const r=e.target.getBoundingClientRect();
  if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)$('sheet').close();
};
document.querySelectorAll('[data-info]').forEach(btn=>btn.onclick=()=>openSheet('Horarios y entrega',
  '<h3>Nanchital, Veracruz</h3><p>Preparamos nuestras burguers al momento con carne 100% de res casera.</p><p>Jueves a domingo de 6 p. m. a medianoche. Cerrado de lunes a miércoles.</p><p>Puedes recoger tu pedido o solicitar entrega a domicilio en Nanchital y zonas cercanas. El costo de envío se confirma según tu colonia.</p>'));
function render(){
  document.querySelector('.hero').hidden=!special.visible;
  $('cover').dataset.cover=special.id;
  $('cover').src=img(special); $('cover').alt=special.name;
  $('cost').textContent=money(special.price);
  $('caption').textContent=special.description;
  $('featured').disabled=special.sold;
  $('featured').innerHTML=special.sold?'Agotada':'Pedir ahora '+icon('plus');
  const q=clean($('query').value.trim());
  const list=products.filter(p=>p.visible&&(category==='all'||p.category===category)&&
     clean([p.name,p.description,cats[p.category],p.category==='burgers'?'hamburguesas':'',...(p.sauces||[])].join(' ')).includes(q));
  $('cards').innerHTML=list.map(p=>`
    <button class="card" data-product="${p.id}" ${p.sold?'disabled':''}>
      <img data-cover="${p.id}" src="${esc(img(p))}" alt="" loading="lazy">
      <span class="info"><span class="name">${esc(p.name)}</span><span class="desc">${esc(p.description)}</span>
      <span class="row">${money(p.price)}${p.sold?'<small>Agotado</small>':'<span class="round">'+icon('plus')+'</span>'}</span></span>
    </button>`).join('')||'<p>Sin resultados. <button class="link" id="reset">Ver todo el menú</button></p>';
  if(estado)$('cards').textContent=estado;
  observarFotos();
  $('cards').querySelectorAll('[data-product]').forEach(b=>b.onclick=()=>choose(product(b.dataset.product)));
  if($('reset'))$('reset').onclick=()=>{$('query').value='';$('tabs').firstChild.click()};
}
$('tabs').innerHTML=Object.entries(cats).map(([key,label])=>`<button data-cat="${key}" aria-pressed="${key==='all'}">${icon(key)}${label}</button>`).join('');
$('tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{
  category=b.dataset.cat;
  [...$('tabs').children].forEach(t=>t.setAttribute('aria-pressed',t===b));
  render();
});
$('query').oninput=render;
$('featured').onclick=()=>choose(special);
const qty=n=>`<div class="qty"><button type="button" aria-label="Quitar una unidad">−</button><b>${n}</b><button type="button" aria-label="Agregar una unidad">+</button></div>`;
const options=(key,labels)=>labels.map((s,i)=>`<label class="choice"><input type="checkbox" name="${key}" value="${i}">${esc(s)}</label>`).join('');
function choose(p){
  if(!p.visible||p.sold)return;
  let n=1;
  const sauces=p.sauces||[];
  const extras=CUSTOM_OPTIONS.extras.filter(x=>x.id!=='extra-carne'||p.category==='burgers');
  openSheet(p.name,`<img data-cover="${p.id}" src="${esc(img(p))}" class="pic" alt=""><p>${esc(p.description)}</p>
   ${sauces.length?`<fieldset><legend>Elige una o dos salsas</legend><div class="srow">${options('sauce',sauces)}</div></fieldset>`:''}
   <fieldset><legend>Extras opcionales</legend><div class="srow">${options('extra',extras.map(x=>x.label+' +'+money(x.price)))}</div></fieldset>
   <label class="field">Indicaciones<input id="notes" maxlength="130" placeholder="Ej. Sin cebolla"></label>
   <p class="alert" role="alert" id="error"></p>
   <div class="row action">${qty(n)}<button class="pill lime" id="add"></button></div>`);
  observarFotos();
  const selected=(key,data)=>[...$('body').querySelectorAll('input[name="'+key+'"]:checked')].map(c=>data[c.value]);
  const amount=()=>p.price+selected('extra',extras).reduce((a,x)=>a+x.price,0);
  function calc(){
    $('add').textContent='Agregar · '+money(n*amount());
    $('body').querySelector('.qty b').textContent=n;
    $('error').textContent='';
  }
  $('body').querySelectorAll('.qty button').forEach((b,i)=>b.onclick=()=>{n=Math.max(1,n+(i?1:-1));calc()});
  $('body').querySelectorAll('input').forEach(c=>c.onchange=()=>{
    calc();
    if(selected('sauce',sauces).length>2){c.checked=false;$('error').textContent='Elige hasta dos salsas.'}
  });
  calc();
  $('add').onclick=()=>{
    if(!p.visible||p.sold){$('error').textContent='Producto no disponible.';return}
    const chosen=selected('sauce',sauces);
    if(sauces.length&&!chosen.length){$('error').textContent='Selecciona al menos una salsa.';return}
    bag.push({p,n,extra:selected('extra',extras),chosen,note:$('notes').value.trim()});
    $('sheet').close();refreshBag();toast('Agregaste '+n+' × '+p.name);
  };
}
const lineSum=b=>b.n*(b.p.price+b.extra.reduce((a,x)=>a+x.price,0));
const total=()=>bag.reduce((a,b)=>a+lineSum(b),0);
const details=b=>[...b.chosen,...b.extra.map(x=>x.label),b.note].filter(Boolean).join(' · ');
function refreshBag(){
  const n=bag.reduce((a,b)=>a+b.n,0);
  $('count').textContent=n;$('floating').hidden=!n;
  $('floating').querySelector('b').textContent=n+' · '+money(total());
}
function cart(){
  if(!bag.length){
    openSheet('Mi pedido','<p>Tu bolsa está vacía.</p><button class="pill lime full" id="back">Explorar el menú</button>');
    $('back').onclick=()=>{$('sheet').close();location.hash='menu'};
    return;
  }
  openSheet('Mi pedido',bag.map(b=>`<div class="summary"><div><strong>${esc(b.p.name)} · ${money(lineSum(b))}</strong><p>${esc(details(b))}</p></div>${qty(b.n)}</div>`).join('')+
    `<div class="srow">${['Recoger','A domicilio'].map(s=>`<label class="choice"><input type="radio" name="mode" ${mode===s?'checked':''} value="${s}">${s}</label>`).join('')}</div>
    <div class="row"><strong>Subtotal</strong><strong>${money(total())} MXN</strong></div>
    <p class="muted">${mode==='Recoger'?'Para recoger en Nanchital.':'Falta agregar el envío según tu colonia.'}</p>
    <button class="pill full lime" id="checkoutBtn">Continuar con el pedido</button>`);
  $('body').querySelectorAll('.qty').forEach((el,i)=>el.querySelectorAll('button').forEach((b,j)=>b.onclick=()=>{
    bag[i].n+=j?1:-1;if(!bag[i].n)bag.splice(i,1);refreshBag();cart()
  }));
  $('body').querySelectorAll('[name=mode]').forEach(r=>r.onchange=()=>{mode=r.value;cart()});
  $('checkoutBtn').onclick=checkout;
}
function checkout(){
  if(!bag.length)return cart();
  openSheet('Confirmar pedido',`<form id="checkoutForm">
    <div class="srow">${['Recoger','A domicilio'].map(s=>`<label class="choice"><input type="radio" name="cMode" ${mode===s?'checked':''} value="${s}">${s}</label>`).join('')}</div>
    <label class="field">Nombre completo *<input id="cName" type="text" required maxlength="80" autocomplete="name" value="${esc(customerDraft.name)}" placeholder="Ej. Gael Sánchez"></label>
    <label class="field">Teléfono de contacto *<input id="cPhone" type="tel" required maxlength="25" autocomplete="tel" value="${esc(customerDraft.phone)}" placeholder="Ej. 56 1234 5678"></label>
    <label class="field" id="addressWrap" ${mode==='A domicilio'?'':'hidden'}>Dirección completa de entrega *<textarea id="cAddress" rows="2" maxlength="220" ${mode==='A domicilio'?'required':''} placeholder="Calle, número, colonia y referencias">${esc(customerDraft.address)}</textarea></label>
    <label class="field">Forma de pago<select id="cPayment">
      <option value="Efectivo" ${customerDraft.payment==='Efectivo'?'selected':''}>Efectivo al recibir</option>
      <option value="Efectivo (Cambio)" ${customerDraft.payment==='Efectivo (Cambio)'?'selected':''}>Efectivo (Requiero cambio)</option>
      <option value="Transferencia" ${customerDraft.payment==='Transferencia'?'selected':''}>Transferencia bancaria</option>
    </select></label>
    <label class="field" id="changeWrap" ${customerDraft.payment==='Efectivo (Cambio)'?'':'hidden'}>¿Con cuánto pagarás?<input id="cChange" type="text" maxlength="50" value="${esc(customerDraft.change)}" placeholder="Ej. Billete de $500"></label>
    <label class="field">Notas o instrucciones adicionales<input id="cNotes" type="text" maxlength="160" value="${esc(customerDraft.notes)}" placeholder="Ej. Tocar el timbre, salsa aparte…"></label>
    <div class="row"><strong>Total estimado</strong><strong>${money(total())} MXN</strong></div>
    <p class="muted" id="deliveryHint">${mode==='Recoger'?'Para recoger en Nanchital.':'Falta agregar el costo de envío según tu colonia.'}</p>
    <p class="alert" role="alert" id="checkoutError"></p>
    <div class="row action"><button type="button" id="backCart" class="link">Volver al pedido</button><button type="submit" class="pill lime" id="sendOrder">Enviar por WhatsApp</button></div>
  </form>`);
  const syncDraft=()=>{
    customerDraft.name=$('cName').value;
    customerDraft.phone=$('cPhone').value;
    customerDraft.address=$('cAddress').value;
    customerDraft.payment=$('cPayment').value;
    customerDraft.change=$('cChange').value;
    customerDraft.notes=$('cNotes').value;
  };
  const syncVisibility=()=>{
    const isDelivery=mode==='A domicilio';
    $('addressWrap').hidden=!isDelivery;
    $('cAddress').required=isDelivery;
    $('deliveryHint').textContent=isDelivery?'Falta agregar el costo de envío según tu colonia.':'Para recoger en Nanchital.';
    $('changeWrap').hidden=$('cPayment').value!=='Efectivo (Cambio)';
  };
  $('body').querySelectorAll('[name=cMode]').forEach(r=>r.onchange=()=>{mode=r.value;syncDraft();syncVisibility()});
  $('cPayment').onchange=()=>{syncDraft();syncVisibility()};
  ['cName','cPhone','cAddress','cChange','cNotes'].forEach(id=>$(id).oninput=syncDraft);
  $('backCart').onclick=()=>{syncDraft();cart()};
  $('checkoutForm').onsubmit=e=>{
    e.preventDefault();
    syncDraft();
    const errEl=$('checkoutError');
    errEl.textContent='';
    const hadInvalid=bag.some(b=>!b.p.visible||b.p.sold);
    if(hadInvalid){
      for(let i=bag.length-1;i>=0;i--)if(!bag[i].p.visible||bag[i].p.sold)bag.splice(i,1);
      refreshBag();
      errEl.textContent='Uno o más productos ya no están disponibles y se quitaron de tu pedido.';
      return;
    }
    if(!bag.length){
      errEl.textContent='Tu bolsa está vacía.';
      return;
    }
    const name=customerDraft.name.trim();
    const phone=customerDraft.phone.trim();
    const address=customerDraft.address.trim();
    const payment=customerDraft.payment;
    const changeAmount=payment==='Efectivo (Cambio)'?customerDraft.change.trim():'';
    const notes=customerDraft.notes.trim();
    if(!name||!phone||(mode==='A domicilio'&&!address)){
      errEl.textContent='Completa los campos obligatorios para continuar.';
      return;
    }
    const orderType=mode==='A domicilio'?'delivery':'pickup';
    const finalAddress=orderType==='delivery'?address:'Recoger en Sucursal / Para Llevar';
    const subtotalVal=Number(total().toFixed(2));
    const lines=[
      `🍔 *¡NUEVO PEDIDO - ${STORE_CONFIG.name}!*`,
      '───────────────────────',
      `👤 *Cliente:* ${name}`,
      `📱 *Teléfono:* ${phone}`,
      `📍 *Modalidad:* ${orderType==='delivery'?'🛵 Entrega a Domicilio':'🥡 Para Recoger en Sucursal'}`
    ];
    if(orderType==='delivery')lines.push(`🏠 *Dirección:* ${address}`);
    lines.push(`💳 *Pago:* ${payment}${changeAmount?` (Paga con: ${changeAmount})`:''}`);
    lines.push('───────────────────────');
    lines.push('📋 *RESUMEN DEL PEDIDO:*');
    bag.forEach(b=>{
      lines.push('');
      lines.push(`• *${b.n}x ${b.p.name}* (${money(lineSum(b))})`);
      if(b.chosen.length)lines.push(`   ↳ 🌶️ _Salsa: ${b.chosen.join(', ')}_`);
      if(b.extra.length)lines.push(`   ↳ ✨ _Extras: ${b.extra.map(x=>x.label).join(', ')}_`);
      if(b.note)lines.push(`   ↳ 📝 _Nota: ${b.note}_`);
    });
    lines.push('');
    lines.push('───────────────────────');
    lines.push(`💵 *Subtotal:* ${money(subtotalVal)}`);
    if(orderType==='delivery')lines.push('🛵 *Envío:* Según zona de entrega');
    lines.push(`🔥 *TOTAL ESTIMADO: ${money(subtotalVal)} MXN*`);
    lines.push(`📍 *Entrega:* ${orderType==='delivery'?'A Domicilio 🛵':'Para Recoger en Sucursal 🥡'}`);
    lines.push('───────────────────────');
    if(notes)lines.push(`📌 *Instrucción Especial:* ${notes}`,'');
    lines.push('¡Hola! Me gustaría confirmar este pedido. Quedo atento a su confirmación. 🙌');
    const message=lines.join('\n');
    const itemsSnapshot=bag.map(b=>{
      const unit=b.p.price+b.extra.reduce((a,x)=>a+x.price,0);
      return {
        nombre:b.p.name,
        cantidad:b.n,
        precio_unitario:unit,
        subtotal:Number((unit*b.n).toFixed(2)),
        extras:b.extra.map(x=>({id:x.id,label:x.label,price:x.price})),
        exclusiones:[],
        salsa:b.chosen.length?b.chosen.join(', '):null,
        nota:b.note||null
      };
    });
    // 1. Abrir WhatsApp de forma síncrona para preservar el gesto del usuario.
    window.open('https://wa.me/'+STORE_CONFIG.whatsappNumber+'?text='+encodeURIComponent(message),'_blank','noopener');
    // 2. Registrar el pedido en Firestore en segundo plano sin bloquear la interfaz.
    servicio().then(c=>c.registrarPedido({
      name,
      phone,
      address:finalAddress,
      orderType,
      payment,
      changeAmount,
      notes,
      items:itemsSnapshot,
      subtotal:subtotalVal
    })).catch(err=>console.warn('No se pudo registrar el pedido en Firestore:',err));
    // 3. Limpiar carrito y campos temporales del pedido.
    bag.length=0;
    customerDraft.change='';
    customerDraft.notes='';
    refreshBag();
    $('sheet').close();
    toast('¡Pedido listo! Abriendo WhatsApp…');
  };
}
document.querySelectorAll('[data-cart]').forEach(b=>b.onclick=cart);

async function compress(file){
  if(!file.type.startsWith('image/') || file.size>30*1024*1024)throw new Error('Elige una imagen de hasta 30 MB.');
  const im=new Image(), url=URL.createObjectURL(file);
  try{
    im.src=url;await im.decode();
    const canvas=document.createElement('canvas');
    let ratio=Math.min(1,1440/Math.max(im.naturalWidth,im.naturalHeight));
    for(let step=0;step<5;step++){
      canvas.width=Math.max(1,Math.round(im.naturalWidth*ratio));
      canvas.height=Math.max(1,Math.round(im.naturalHeight*ratio));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff9e9';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(im,0,0,canvas.width,canvas.height);
      let data=canvas.toDataURL('image/webp',0.84);
      if(!data.startsWith('data:image/webp;'))data=canvas.toDataURL('image/jpeg',0.84);
      if(/^data:image\/(webp|jpeg);base64,/.test(data) && data.length<=218400)return data;
      ratio*=.76;
    }
    throw new Error('Prueba con una foto de menor resolución.');
  }finally{URL.revokeObjectURL(url)}
}
// El catálogo nace vacío. Solo una acción explícita del propietario importa las fichas.
let registros=new Map(), estado='Buscando el catálogo…', revision=0;
const fotos=new Map();
function fotoActual(p){
  if(!p.version)return Promise.resolve(img(p));
  const key=p.id+'/'+p.version;
  if(!fotos.has(key))fotos.set(key,authClient.foto(p.id,p.version).catch(err=>{fotos.delete(key);throw err}));
  return fotos.get(key);
}
const lazy=new IntersectionObserver(entries=>{
 for(const entry of entries)if(entry.isIntersecting){
   const node=entry.target;
   lazy.unobserve(node);
   const p=product(node.dataset.cover);
   const version=p.version;
   fotoActual(p).then(url=>{
     if(node.isConnected && p.version===version)node.src=url;
   }).catch(()=>{if(node.isConnected)node.alt='Imagen de referencia'});
 }
},{rootMargin:'80px'});
function observarFotos(){
  lazy.disconnect();
  document.querySelectorAll('img[data-cover]').forEach(n=>{
    const p=product(n.dataset.cover);
    if(p?.version && (p.visible || (ownerId && n.closest('#items'))))lazy.observe(n);
  });
}
function actualizar(map){
  registros=map;
  products.forEach(p=>{
    const r=map.get(p.id);
    const orig=original(p);
    Object.assign(p,{visible:r?.publicado===true,price:r?r.precioCentavos/100:orig.price,
      sold:r?.agotado===true,version:r?.fotoVersion||'',photo:r?.fotoUrl?.startsWith('https://')?r.fotoUrl:'',
      name:orig.name.replace(' (combo.sh)',''),description:orig.description});
  });
  estado=products.some(p=>p.visible)?'':'Todavía no hay productos publicados.';
  for(let i=bag.length-1;i>=0;i--)if(!bag[i].p.visible||bag[i].p.sold)bag.splice(i,1);
  refreshBag();render();
}
function avisoError(e){
  if(e.code==='conflict')return 'La ficha cambió en otro dispositivo. Actualiza el catálogo y revisa los datos.';
  if(e.code==='permission-denied')return 'Firebase denegó el cambio. Revisa tu cuenta y las reglas del catálogo y de fotos.';
  return 'No se pudo confirmar la operación. Revisa tu conexión y actualiza el catálogo.';
}
async function servicio(){
  if(!authClient){
    const client=await import('./acceso.js');
    if(!authClient){
      authClient=client;
      client.observar(uid=>{if(ownerId && uid!==ownerId)resetEditor()});
    }
  }
  return authClient;
}
async function refrescar(privado=false){
  const rev=++revision;
  const result=await (await servicio()).listar(privado);
  if(rev===revision && (!privado||ownerId))actualizar(result);
}
async function publico(){
  try{await refrescar()}catch(e){
    if(!ownerId){
      estado='No se pudo consultar el menú. Revisa tu conexión y recarga la página.';
      render();
    }
  }
}
function manager(msg=''){
  if(!ownerId)return askAccess();
  const pendientes=products.filter(p=>!registros.has(p.id));
  const desactualizados=products.filter(p=>{
    const r=registros.get(p.id);
    return r && (r.nombre!==p.name || r.descripcion!==p.description);
  });
  const texto=pendientes.length===products.length?'Cargar los 19 productos':'Agregar '+pendientes.length+' faltantes';
  openSheet('Editar menú',`<div class="row"><button id="visit" class="pill lime">Vista previa</button><button id="leave" class="link">Cerrar sesión</button></div>
  <p class="muted">Los cambios se guardan en Firestore. Cualquier persona puede consultar los productos publicados y sus fotos.</p>
  ${pendientes.length?`<button class="pill full black" id="seed">${texto}</button>`:''}
  ${desactualizados.length?`<button class="pill full black" id="syncTexts">Actualizar nombres y descripciones en Firebase</button>`:''}
  <p role="status" id="managerStatus">${esc(msg)}</p>
  <div class="row"><label class="search"><i>${icon('search')}</i><input id="find" type="search" placeholder="Buscar producto" aria-label="Buscar producto"></label>
  <button class="link" id="sync">Actualizar</button></div><div id="items"></div>`);
  const status=$('managerStatus');
  $('visit').onclick=()=>{$('sheet').close();location.hash='';window.scrollTo(0,0)};
  $('leave').onclick=logout;
  $('sync').onclick=async()=>{
    try{await refrescar(true);if(status.isConnected)manager('Catálogo actualizado.')}
    catch(e){status.textContent=avisoError(e)}
  };
  if($('syncTexts'))$('syncTexts').onclick=async e=>{
    if(!confirm('¿Actualizar nombres y descripciones en Firestore para '+desactualizados.length+' productos? Se conservarán precios, fotos, stock y visibilidad.'))return;
    e.currentTarget.disabled=true;status.textContent='Actualizando textos en Firestore…';
    try{
      const n=await authClient.sincronizarTextos(desactualizados);
      if(!ownerId)return;
      await refrescar(true);
      if(status.isConnected)manager(n+' productos actualizados.');
    }catch(err){status.textContent=avisoError(err);if($('syncTexts'))$('syncTexts').disabled=false}
  };
  if($('seed'))$('seed').onclick=async e=>{
    if(!confirm('¿Crear y publicar en productos_tux las '+pendientes.length+' fichas faltantes con sus precios del menú original? Serán de lectura pública. Los productos existentes se conservarán.'))return;
    e.currentTarget.disabled=true;status.textContent='Comprobando las fichas existentes…';
    try{
      const n=await authClient.cargarInicial(pendientes.map(p=>({...original(p),name:p.name})));
      if(!ownerId)return;
      await refrescar(true);
      if(status.isConnected)manager(n+' productos creados.');
    }catch(err){status.textContent=avisoError(err);if($('seed'))$('seed').disabled=false}
  };
  function show(){
    const q=clean($('find').value);
    $('items').innerHTML=products.filter(p=>registros.has(p.id)&&clean(p.name).includes(q)).map(p=>`
      <button class="summary" data-edit="${p.id}"><img data-cover="${p.id}" loading="lazy" src="${esc(img(p))}" alt="">
      <div>${esc(p.name)}<p>${money(p.price)} · ${!p.visible?'Oculto':p.sold?'Agotado':'Disponible'}</p></div>${icon('edit')}</button>`).join('')||(registros.size?'Sin resultados.':'');
    $('items').querySelectorAll('button').forEach(b=>b.onclick=()=>edit(product(b.dataset.edit)));
    observarFotos();
  }
  $('find').oninput=show;show();
}
function edit(p){
  if(!ownerId)return askAccess();
  const previo=registros.get(p.id);
  let cambio, run=0;
  openSheet(p.name,`<form id="editForm"><img src="${esc(img(p))}" class="pic" id="preview" alt="Foto del producto">
    <input type="file" hidden id="file" accept="image/*">
    <button type="button" class="pill black full" id="replace">${icon('edit')} Cambiar foto</button>
    <button type="button" class="link" id="resetPhoto">Usar foto original</button>
    <div class="row"><label class="field">Precio en MXN<input id="price" type="number" step="0.01" inputmode="decimal" required min="1" max="9999" value="${p.price}"></label>
    <label class="field">Disponibilidad<select id="stock"><option value="yes">Disponible</option><option value="no" ${p.sold?'selected':''}>Agotado</option></select></label></div>
    <label class="choice"><input id="visible" type="checkbox" ${p.visible?'checked':''}>Mostrar en el menú público</label>
    <p class="muted" role="status" id="hint">La imagen se optimiza antes de enviarse. Al guardar se actualiza Firestore.</p>
    <div class="row"><button type="button" id="cancel" class="link">Volver</button><button id="store" class="pill lime">Guardar en Firebase</button></div></form>`);
  const form=$('editForm'),preview=$('preview'),hint=$('hint'),file=$('file'),store=$('store');
  if(p.version)fotoActual(p).then(url=>{if(run===0)preview.src=url}).catch(()=>{if(run===0)hint.textContent='No se pudo cargar la portada. Si no la cambias se conservará.'});
  $('cancel').onclick=()=>manager();
  $('resetPhoto').onclick=()=>{
    run++;store.disabled=false;cambio=null;file.value='';preview.src=img(original(p));hint.textContent='Al guardar se quitará la foto subida y se usará la original.';
  };
  $('replace').onclick=()=>file.click();
  file.onchange=async()=>{
    if(!file.files.length)return;
    const n=++run;
    store.disabled=true;hint.textContent='Optimizando foto…';
    try{
      const data=await compress(file.files[0]);
      if(n!==run)return;
      preview.src=cambio=data;
      hint.textContent='Foto optimizada · '+Math.ceil(data.length*.75/1024)+' KB. Lista para guardar.';
    }catch(e){
      if(n===run){hint.textContent='No se pudo procesar. Prueba con un JPG o PNG de hasta 30 MB.';return}
    }finally{if(n===run)store.disabled=false}
  };
  form.onsubmit=async e=>{
    e.preventDefault();if(store.disabled||!ownerId)return;
    const data={nombre:p.name,descripcion:p.description,precioCentavos:Math.round(Number($('price').value)*100),agotado:$('stock').value==='no',publicado:$('visible').checked};
    if(!data.publicado && previo.publicado && !confirm('¿Ocultar el producto y su foto en el catálogo?'))return;
    if(data.publicado && (!previo.publicado||cambio!==undefined) && !confirm('¿Guardar este producto y dejar su foto visible para los clientes?'))return;
    const uid=ownerId;
    form.querySelectorAll('input,button,select').forEach(n=>n.disabled=true);
    hint.textContent='Guardando en Firestore…';
    try{
      const saved=await authClient.guardar(p.id,previo,data,cambio);
      if(uid!==ownerId)return;
      revision++;
      if(cambio)fotos.set(p.id+'/'+saved.fotoVersion,Promise.resolve(cambio));
      actualizar(new Map(registros).set(p.id,saved));
      if(form.isConnected&&$('sheet').open)manager(p.name+' · Guardado en Firestore.');
    }catch(err){
      form.querySelectorAll('input,button,select').forEach(n=>n.disabled=false);
      hint.textContent=avisoError(err);hint.className='alert';
    }
  };
}
// El SDK queda listo antes del clic para conservar el gesto del usuario en Safari.
let authClient, ownerId;
const responses={
 'auth/popup-closed-by-user':'Se cerró la ventana de Google. Puedes volver a intentarlo.',
 'auth/cancelled-popup-request':'Vuelve a abrir el acceso con Google.',
 'auth/popup-blocked':'Permite las ventanas emergentes para este sitio y vuelve a intentarlo.',
 'auth/unauthorized-domain':'Comprueba que se haya autorizado este dominio en Firebase Authentication.',
 'auth/operation-not-allowed':'Comprueba que el proveedor Google esté habilitado en Firebase Authentication.',
 'auth/network-request-failed':'Comprueba tu conexión y vuelve a intentarlo.',
 'permission-denied':'Firestore denegó el acceso. Revisa la cuenta propietaria y la publicación de las reglas de productos_tux.',
 'unverified':'Usa una cuenta de Google verificada.',
 'unavailable':'No se pudo comprobar el permiso. Inténtalo al recuperar la conexión.'
};
function resetEditor(){
  ownerId=null;
  $('manage').hidden=true;
  revision++;fotos.clear();
  actualizar(new Map([...registros].filter(([,r])=>r.publicado===true)));
  bag.length=0;refreshBag();render();
  $('sheet').close();$('body').replaceChildren();$('notice').textContent='';
  if(location.hash==='#editar')location.hash='';
  toast('Sesión cerrada');
}
async function logout(){
  resetEditor();
  try{await authClient.salir()}catch{location.reload()}
}
async function askAccess(){
  if(ownerId)return manager();
  openSheet('Administración',`
   <div class="entry"><img src="assets/images/el_flaco_tux_logo.png" alt="">
   <h3>El Flaco Tux</h3><p>Inicia sesión con la cuenta de Google autorizada para editar el menú.</p></div>
   <button class="pill black full" id="google" disabled>Preparando acceso…</button>
   <p id="authStatus" class="alert" role="status"></p>
   <p class="muted">Los clientes pueden ver el menú sin iniciar sesión. Los cambios del editor se guardarán en Firebase.</p>`);
  const google=$('google'), status=$('authStatus');
  const isLocal=['localhost','127.0.0.1'].includes(location.hostname);
  if(!['http:','https:'].includes(location.protocol)||(!isLocal&&location.protocol!=='https:')){
    google.hidden=true;
    status.textContent='Abre el panel desde localhost o mediante una conexión segura (HTTPS).';
    return;
  }
  try{
    await servicio();
  }catch{
    google.textContent='Volver a cargar';google.disabled=false;
    google.onclick=()=>location.reload();
    status.textContent='No se pudo iniciar Firebase. Revisa tu conexión a internet.';return;
  }
  google.disabled=false;google.textContent='Continuar con Google';
  google.onclick=async()=>{
    google.disabled=true;google.textContent='Verificando acceso…';status.textContent='';
    try{
      const uid=await authClient.ingresar();
      if(!google.isConnected||!$('sheet').open){await authClient.salir();return}
      ownerId=uid;
      try{await refrescar(true)}catch(e){
        ownerId=null;await authClient.salir();throw e;
      }
      $('manage').hidden=false;
      if(ownerId===uid && google.isConnected && $('sheet').open)manager();
    }catch(err){
      status.textContent=responses[err.code]||'No pudimos confirmar el acceso. Comprueba tu cuenta, la conexión y las reglas de Firebase.';
      google.disabled=false;google.textContent='Continuar con Google';
    }
  };
}
$('manage').onclick=askAccess;
render();
publico();
if(new URLSearchParams(location.search).get('view')==='menu')$('menu').scrollIntoView();
if(location.hash==='#editar')askAccess();
window.addEventListener('hashchange',()=>{if(location.hash==='#editar')askAccess()});

if('serviceWorker' in navigator){
  const isLocalhost=['localhost','127.0.0.1','[::1]'].includes(window.location.hostname);
  if(window.location.protocol==='https:'||isLocalhost){
    window.addEventListener('load',()=>{
      navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(err=>{
        console.warn('[PWA] No se pudo registrar el Service Worker:',err);
      });
    });
  }
}
