// Cópia de segurança de um hotel: gerar, guardar todo dia, restaurar.
const {LISTAS}=require('../../js/merge.js');
const sync=require('./sync.js');
const MAX_BYTES=4_500_000;        // limite do que entra por envio de arquivo
const GUARDAR_DIAS=14,GUARDAR_ANTES=5;
const ID_DIA=/^\d{4}-\d{2}-\d{2}$/,ID_ANTES=/^antes-\d{4}-\d{2}-\d{2}-\d{4}$/;
const SEM_BACKUP=['assinatura']; // plano e cobrança são do servidor

async function gerar(store,hotelId,agora=Date.now()){
 const h=await store.hotelPorId(hotelId)||{},listas={};
 for(const k of LISTAS){if(SEM_BACKUP.includes(k))continue;const r=await store.registros(hotelId,k);if(r.length)listas[k]=r}
 const meta=await store.tx(hotelId,async tx=>(await tx.estado()).meta||{});
 return{programa:'hotel-task',versao:1,geradoEm:new Date(agora).toISOString(),hotel:{nome:(meta.hotel&&meta.hotel.nome)||h.nome||'',codigo:h.slug||null},meta:{hotel:meta.hotel,seq:meta.seq},listas,
  aviso:'Fotos e notas ficam guardadas à parte (Netlify Blobs) e não estão dentro deste arquivo; este arquivo guarda só os endereços delas.'}}

function validar(doc){
 if(!doc||typeof doc!=='object'||doc.programa!=='hotel-task')return{erro:'Este arquivo não é um backup do Hotel Task.'};
 if(doc.versao!==1)return{erro:'Versão de backup não suportada.'};
 if(!doc.listas||typeof doc.listas!=='object'||Array.isArray(doc.listas))return{erro:'Backup sem dados.'};
 for(const k of Object.keys(doc.listas)){
  if(!LISTAS.includes(k)||SEM_BACKUP.includes(k))return{erro:'Lista desconhecida no backup: '+String(k).slice(0,30)};
  if(!Array.isArray(doc.listas[k]))return{erro:'Lista inválida no backup: '+k};
  for(const r of doc.listas[k])if(!r||typeof r!=='object'||typeof r.id!=='string'||!r.id||r.id.length>100)return{erro:'Registro inválido em '+k+'.'}}
 return{ok:true}}

async function restaurar(store,hotelId,doc){return sync.restaurarDocumento(store,hotelId,doc)}

const agoraBR=(agora=Date.now())=>new Date(agora-3*3600e3).toISOString();
async function guardar(store,cfg,hotelId,id,{agora=Date.now()}={}){
 if(!cfg.backups)return null;
 const doc=await gerar(store,hotelId,agora),buf=Buffer.from(JSON.stringify(doc));
 await cfg.backups.guardar(hotelId,id,buf,{tipo:'application/json',backup:true,id,geradoEm:doc.geradoEm,tamanho:buf.length});
 // limpeza: 14 diários e 5 "antes de restaurar"
 const todos=await cfg.backups.listar(hotelId);
 const velhos=[...todos.filter(x=>ID_DIA.test(x.id)).map(x=>x.id).sort().reverse().slice(GUARDAR_DIAS),...todos.filter(x=>ID_ANTES.test(x.id)).map(x=>x.id).sort().reverse().slice(GUARDAR_ANTES)];
 for(const v of velhos)await cfg.backups.apagar(hotelId,v);
 return{id,tamanho:buf.length}}
const guardarDia=(store,cfg,hotelId,agora=Date.now())=>guardar(store,cfg,hotelId,agoraBR(agora).slice(0,10),{agora});
const guardarAntes=(store,cfg,hotelId,agora=Date.now())=>guardar(store,cfg,hotelId,'antes-'+agoraBR(agora).slice(0,16).replace('T','-').replace(':',''),{agora});
async function listar(cfg,hotelId){
 if(!cfg.backups)return[];
 return(await cfg.backups.listar(hotelId)).filter(x=>ID_DIA.test(x.id)||ID_ANTES.test(x.id)).map(x=>({id:x.id,quando:x.meta.geradoEm,tamanho:x.meta.tamanho,antesDeRestaurar:ID_ANTES.test(x.id)})).sort((a,b)=>a.id<b.id?1:-1)}
const idValido=id=>ID_DIA.test(id)||ID_ANTES.test(id);

// Rotina diária: um backup por hotel de verdade (não demonstração).
async function diario(store,cfg,agora=Date.now()){
 const r={hoteis:0,erros:0};
 for(const h of await store.todosHoteis()){
  if(h.demo)continue;
  try{await guardarDia(store,cfg,h.id,agora);r.hoteis++}catch(e){r.erros++;console.error('backup diario',h.id,e.message)}}
 return r}

module.exports={gerar,validar,restaurar,guardarDia,guardarAntes,listar,idValido,diario,MAX_BYTES};
