/* Conecta la app con Supabase: entrada, datos, fotos y copia de seguridad.
   Expone window.CK, con la misma forma de datos que usa index.html. */
{
const COLS=['productos','ingresos','ventas','deudas','cuenta'],PAGE=1000,WEEK=604800;
const cfg=window.CK_CONFIG||{},el=i=>document.getElementById(i);
const sb=cfg.url&&cfg.key?supabase.createClient(cfg.url,cfg.key):null;
const store=Object.fromEntries(COLS.map(c=>[c,new Map])),subs=[],urls=new Map;
let changes=0,loading=null,loaded=false;
const fail=e=>{const s=String(e?.statusCode||e?.status||''),x=new Error(e?.message||'');
 x.code=e?.code==='42501'||s==='403'||/row-level security/i.test(x.message)?'invalid_argument':'unavailable';return x};
const ok=r=>{if(r.error)throw fail(r.error);return r.data};
/* ---------- datos ---------- */
const freeze=o=>{for(const v of Object.values(o))if(v&&typeof v==='object')freeze(v);return Object.freeze(o)};
const emit=c=>{if(!loaded)return;const docs=[...store[c]].map(([id,d])=>({id,data:()=>d}));for(const s of subs)if(s.c===c)s.f({docs,metadata:{fromCache:false}})};
const setRow=(c,id,d)=>{changes++;d?store[c].set(id,freeze(structuredClone(d))):store[c].delete(id)};
async function sign(ids){ids=[...new Set(ids)].filter(i=>i&&!urls.has(i));
 for(let i=0;i<ids.length;i+=200){const{data}=await sb.storage.from('fotos').createSignedUrls(ids.slice(i,i+200),WEEK);for(const r of data||[])if(r.signedUrl)urls.set(r.path,r.signedUrl)}}
const photos=()=>[...store.productos.values()].map(p=>p.photo);
async function fetchAll(){const out=[];for(let i=0;;i+=PAGE){const l=ok(await sb.from('docs').select('col,id,data').order('col').order('id').range(i,i+PAGE-1));out.push(...l);if(l.length<PAGE)return out}}
/* Vuelve a leer si algo cambió durante la lectura, para no pisar un cambio reciente. */
const load=()=>loading??=(async()=>{try{for(let n=0;n<5;n++){const was=changes,rows=await fetchAll();if(was!==changes)continue;
  for(const c of COLS)store[c].clear();for(const r of rows)store[r.col]?.set(r.id,freeze(r.data));
  await sign(photos()).catch(()=>{});loaded=true;COLS.forEach(emit);return}}finally{loading=null}})();
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function start(){
 for(let t=2000;!loaded;t=Math.min(t*2,30000)){try{await load()}catch{}if(!loaded)await wait(t)}
 sb.channel('docs').on('postgres_changes',{event:'*',schema:'public',table:'docs'},async m=>{
  const r=m.eventType==='DELETE'?m.old:m.new;if(!store[r?.col])return;
  setRow(r.col,r.id,m.eventType==='DELETE'?null:r.data);if(r.col==='productos'&&r.data?.photo)await sign([r.data.photo]).catch(()=>{});emit(r.col);
 }).subscribe(s=>{if(s==='SUBSCRIBED')load().catch(()=>{})});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)load().catch(()=>{})});
}
const db={
 doc(p){const[c,id]=p.split('/');return{
  async set(d){ok(await sb.from('docs').upsert({col:c,id,data:d,updated_at:new Date().toISOString()}));setRow(c,id,d);emit(c)},
  async update(d){await this.set({...store[c].get(id),...d})},
  async delete(){ok(await sb.from('docs').delete().eq('col',c).eq('id',id));setRow(c,id,null);emit(c)}}},
 collection:c=>({onSnapshot(f){subs.push({c,f});if(loaded)emit(c)}})};
const assets={
 async upload(b){const id=crypto.randomUUID()+'.jpg';ok(await sb.storage.from('fotos').upload(id,b,{contentType:'image/jpeg',cacheControl:'31536000'}));await sign([id]);return{id}},
 async delete(id){ok(await sb.storage.from('fotos').remove([id]));urls.delete(id)}};
/* ---------- entrada ---------- */
let enter;const inside=new Promise(r=>enter=r);let member=true;
const say=m=>{el('lerr').textContent=m;el('lerr').hidden=!m};
async function gate(){
 if(!sb){say('Falta conectar la base de datos.');el('lgo').disabled=true;return}
 el('login').addEventListener('submit',async e=>{e.preventDefault();say('');el('lgo').disabled=true;
  const{error}=await sb.auth.signInWithPassword({email:el('lmail').value.trim(),password:el('lpass').value}).catch(error=>({error}));
  el('lgo').disabled=false;
  if(error)say(error.code==='invalid_credentials'?'El correo o la contraseña no coinciden.':error.status===429?'Demasiados intentos. Espera unos minutos.':'No se pudo entrar. Revisa tu conexión y vuelve a intentar.');
  else{el('lpass').value='';open()}});
 sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT')location.reload()});
 const{data}=await sb.auth.getSession();data.session?open():el('gate').classList.add('ready');
}
let opened=false;
async function open(){if(opened)return;opened=true;el('gate').hidden=true;const r=await sb.rpc('es_miembro');if(r.data===false)member=false;start();enter()}
/* ---------- copia de seguridad ---------- */
async function backup(){await load();const a=document.createElement('a'),d=new Date();
 a.href=URL.createObjectURL(new Blob([JSON.stringify(Object.fromEntries(COLS.map(c=>[c,Object.fromEntries(store[c])])),null,1)],{type:'application/json'}));
 a.download=`ck-copia-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
/* Agrega lo que falte y nunca reemplaza lo que ya está. */
async function restore(file){const j=JSON.parse(await file.text()),rows=[];await load();
 for(const c of COLS)for(const[id,data]of Object.entries(j[c]||{}))if(!store[c].has(id))rows.push({col:c,id,data});
 for(let i=0;i<rows.length;i+=200)ok(await sb.from('docs').upsert(rows.slice(i,i+200),{ignoreDuplicates:true}));await load();return rows.length}
window.CK={use:async n=>{await inside;return{db,assets:member?assets:null,user:{can:async()=>member}}[n]||null},photo:id=>urls.get(id)||'',backup,restore,exit:()=>sb.auth.signOut({scope:'local'})};
gate();
}
