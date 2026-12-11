// Hotel Task: funcionamento sem internet e avisos no celular.
// O app só funciona com o servidor (login e dados), mas o que já foi carregado abre e funciona sem internet:
// o que a pessoa fizer fica no aparelho e é enviado quando a conexão volta.
const VERSAO='ht-v6-1';
const ESTATICOS=['/','/index.html','/css/style.css','/js/qrcode.js','/js/merge.js','/js/padrao.js','/js/dados.js','/js/regras.js','/js/app.js','/manifest.json','/termos.html','/privacidade.html','/legal/empresa.json','/icons/icon-192.png','/icons/icon-512.png','/icons/badge-96.png'];

self.addEventListener('install',e=>{
 e.waitUntil(caches.open(VERSAO).then(c=>c.addAll(ESTATICOS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{
 e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('ht-')&&k!==VERSAO).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});

// Arquivos do app: internet primeiro (sempre a versão mais nova); sem internet, o que está guardado. Dados (/api) nunca passam por aqui.
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
 e.respondWith((async()=>{
  try{
   const rede=await fetch(r);
   const raiz=u.pathname==='/'||u.pathname==='/index.html';
   if(rede.ok&&(ESTATICOS.includes(u.pathname)||(r.mode==='navigate'&&raiz))){const c=await caches.open(VERSAO);c.put(r.mode==='navigate'&&raiz?'/index.html':r,rede.clone())}
   return rede;
  }catch(err){
   const c=await caches.open(VERSAO);
   return (await c.match(r,{ignoreSearch:true}))||(r.mode==='navigate'&&(u.pathname==='/'||u.pathname==='/index.html')?await c.match('/index.html'):null)||Response.error()}})())});

// Avisos (Web Push)
self.addEventListener('push',e=>{
 let d={};try{d=e.data?e.data.json():{}}catch(x){d={titulo:'Hotel Task',texto:e.data?e.data.text():''}}
 e.waitUntil(self.registration.showNotification(d.titulo||'Hotel Task',{body:d.texto||'',icon:'/icons/icon-192.png',badge:'/icons/badge-96.png',tag:d.tag||undefined,renotify:!!d.tag,data:{url:d.url||'/'}}))});
self.addEventListener('notificationclick',e=>{
 e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'/';
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
  for(const c of cs){if('focus' in c){c.focus();if('navigate' in c&&url!=='/')c.navigate(url);return}}
  return self.clients.openWindow(url)}))});
