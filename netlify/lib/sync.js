// Regras de sincronização por diferenças. Não conhece o banco: recebe um "store" (arquivo local ou Postgres).
// ctx = {papel, pessoaId} aplica as permissões. Sem ctx (uso interno e testes) vale acesso total.
const {merge,LISTAS,jsonEstavel}=require('../../js/merge.js');
const perm=require('./permissoes.js');
const MAX_REG=2_000_000; // bytes por registro (fotos ainda ficam dentro dos dados)
const MAX_LOTE=500;      // registros por envio

const idOk=x=>typeof x==='string'&&x.length>0&&x.length<=100;
function limpar(changes){
 const out=[];let erro=null;
 if(changes==null)return{out,erro};
 if(typeof changes!=='object'||Array.isArray(changes))return{out,erro:'changes inválido'};
 for(const lista of Object.keys(changes)){
  if(!LISTAS.includes(lista))return{out,erro:'lista desconhecida: '+String(lista).slice(0,30)};
  const arr=changes[lista];if(!Array.isArray(arr))return{out,erro:'lista inválida'};
  for(const r of arr){
   if(!r||typeof r!=='object'||Array.isArray(r)||!idOk(r.id))return{out,erro:'registro sem id'};
   if(JSON.stringify(r).length>MAX_REG)return{out,erro:'registro grande demais: '+r.id};
   out.push({lista,id:r.id,dados:r})}}
 if(out.length>MAX_LOTE)return{out,erro:'lote grande demais'};
 return{out,erro}}

const agrupar=lista=>{const o={};for(const x of lista)(o[x.lista]=o[x.lista]||[]).push(x.dados);return o};
const mescla=(lista,antigo,novo)=>merge({[lista]:[antigo]},{[lista]:[novo]})[lista][0];
const ver=(ctx,x)=>ctx?perm.filtrarLeitura(ctx.papel,ctx.pessoaId,x.lista,x.dados):x.dados;
const visiveis=(ctx,mud)=>{const o=[];for(const x of mud){const d=ver(ctx,x);if(d)o.push({lista:x.lista,id:x.id,dados:d})}return o};
const metaVisivel=(ctx,meta)=>({hotel:meta.hotel,seq:meta.seq});

// req: {rev, epoch, changes:{lista:[registro]}, meta:{hotel,seq}}  (tudo opcional)
async function sincronizar(store,hotelId,req,ctx){
 req=req||{};
 const {out,erro}=limpar(req.changes);
 if(erro)return{status:400,corpo:{erro}};
 return store.tx(hotelId,async tx=>{
  const est=await tx.estado();
  const desde=Number(req.rev)||0;
  if(req.epoch!=null&&String(req.epoch)!==String(est.epoch))
   return{status:409,corpo:{reset:true,epoch:est.epoch,rev:est.rev}};
  const novaRev=est.rev+1,existentes=await tx.buscar(out.map(x=>[x.lista,x.id]));
  const gravar=[],negados=[],corrigir=[],uso={};
  const limite=async(lista,o,novo)=>{ // limite de quartos e de pessoas ativas do plano
   if(!ctx||!ctx.limites||(lista!=='quartos'&&lista!=='pessoas'))return false;
   const entra=lista==='quartos'?!o:(novo.ativo!==false&&(!o||o.ativo===false));
   if(!entra)return false;
   if(uso[lista]===undefined)uso[lista]=(await tx.listar(lista)).filter(r=>lista==='quartos'||r.ativo!==false).length;
   if(uso[lista]>=(lista==='quartos'?ctx.limites.quartos:ctx.limites.func))return true;
   uso[lista]++;return false};
  for(const x of out){
   const o=existentes.get(x.lista+'\u0000'+x.id);
   if(ctx&&!perm.podeEscrever(ctx.papel,ctx.pessoaId,x.lista,o,x.dados)){
    negados.push({lista:x.lista,id:x.id});
    const v=o?ver(ctx,{lista:x.lista,dados:o}):null;
    corrigir.push(v?{lista:x.lista,id:x.id,dados:v}:{lista:x.lista,id:x.id,apagar:true});continue}
   if(await limite(x.lista,o,x.dados)){negados.push({lista:x.lista,id:x.id,motivo:'limite'});const v=o?ver(ctx,{lista:x.lista,dados:o}):null;corrigir.push(v?{lista:x.lista,id:x.id,dados:v}:{lista:x.lista,id:x.id,apagar:true});continue}
   if(!o){gravar.push({...x,u:+x.dados.u||0});continue}
   const m=mescla(x.lista,o,x.dados);
   if(jsonEstavel(m)!==jsonEstavel(o))gravar.push({lista:x.lista,id:x.id,dados:m,u:+m.u||0})}
  const meta={...(est.meta||{})};let metaMudou=false;
  const mi=req.meta||{};
  const gerente=!ctx||ctx.papel==='gerente';
  if(gerente&&mi.hotel&&typeof mi.hotel==='object'&&(+mi.hotel.u||0)>=(+((meta.hotel||{}).u)||0)&&jsonEstavel(mi.hotel)!==jsonEstavel(meta.hotel||null)){meta.hotel=mi.hotel;metaMudou=true}
  if(Number.isFinite(+mi.seq)&&+mi.seq>(+meta.seq||0)){meta.seq=+mi.seq;metaMudou=true}
  let rev=est.rev;
  if(gravar.length||metaMudou){
   rev=novaRev;if(metaMudou)meta.rev=rev;
   if(gravar.length)await tx.gravar(gravar,rev);
   await tx.definir({rev,meta})}
  const mud=desde<rev?visiveis(ctx,await tx.mudancas(desde)):[];
  const devolveMeta=desde===0||(+meta.rev||0)>desde;
  const corpo={rev,epoch:est.epoch,changes:agrupar(mud),meta:devolveMeta?metaVisivel(ctx,meta):undefined};
  if(negados.length){corpo.negados=negados;corpo.corrigir=corrigir}
  return{status:200,corpo,mudancas:gravar.map(g=>({lista:g.lista,id:g.id,antes:existentes.get(g.lista+'\u0000'+g.id)||null,depois:g.dados}))}})}

// Só leitura: o que mudou desde "rev". Se o aparelho está numa época antiga (houve reset), manda tudo.
async function diferencas(store,hotelId,{rev,epoch},ctx){
 return store.tx(hotelId,async tx=>{
  const est=await tx.estado();let desde=Number(rev)||0,reset=false;
  if(epoch!=null&&epoch!==''&&String(epoch)!==String(est.epoch)){reset=true;desde=0}
  const mud=desde<est.rev?visiveis(ctx,await tx.mudancas(desde)):[];
  const devolveMeta=desde===0||(+(est.meta||{}).rev||0)>desde;
  return{rev:est.rev,epoch:est.epoch,reset,changes:agrupar(mud),meta:devolveMeta?metaVisivel(ctx,est.meta||{}):undefined}})}

// Versão barata para o "tem novidade?": uma leitura de uma linha só.
async function versao(store,hotelId){const e=await store.estadoRapido(hotelId);return{rev:e.rev,epoch:e.epoch}}

async function reiniciar(store,hotelId){
 return store.tx(hotelId,async tx=>{const est=await tx.estado();await tx.apagarTudo();const rev=est.rev+1;await tx.definir({rev,meta:{},epoch:Date.now()});return{rev,epoch:(await tx.estado()).epoch}})}

// Grava um documento inteiro (hotel novo, demonstração). Cada lista vira registros; "u" ganha a hora atual se faltar.
async function gravarDocumento(store,hotelId,doc){
 const regs=[];
 for(const k of LISTAS)for(const r of doc[k]||[])if(r&&idOk(r.id)){const d={...r,u:r.u||1};regs.push({lista:k,id:r.id,dados:d,u:+d.u||0})}
 return store.tx(hotelId,async tx=>{
  const est=await tx.estado(),rev=est.rev+1,meta={...(est.meta||{}),hotel:{...(doc.hotel||{}),u:Date.now()},seq:Math.max(+(est.meta||{}).seq||0,+doc.seq||1),rev};
  if(regs.length)await tx.gravar(regs,rev);
  await tx.definir({rev,meta});return{rev}})}

// Troca um campo de um registro (usado quando o gerente muda o papel de alguém).
async function ajustarRegistro(store,hotelId,lista,id,fn){
 return store.tx(hotelId,async tx=>{
  const o=(await tx.buscar([[lista,id]])).get(lista+'\u0000'+id);if(!o)return false;
  const n=fn({...o});if(!n||jsonEstavel(n)===jsonEstavel(o))return false;
  const est=await tx.estado(),rev=est.rev+1;n.u=Date.now();
  await tx.gravar([{lista,id,dados:n,u:n.u}],rev);await tx.definir({rev});return true})}

// Restaura um backup: troca todos os dados do hotel pelos do arquivo. Plano/cobrança e as pessoas que têm login ficam.
async function restaurarDocumento(store,hotelId,doc){
 return store.tx(hotelId,async tx=>{
  const est=await tx.estado(),rev=est.rev+1,agora=Date.now();
  const assin=(await tx.listar('assinatura'));
  const pessoasAtuais=await tx.listar('pessoas');
  const donos=new Set((await store.listarUsuarios(hotelId)).map(u=>u.pessoaId));
  const lista=Object.assign({},doc.listas);
  const nasDoBackup=new Set((lista.pessoas||[]).map(p=>p.id));
  lista.pessoas=[...(lista.pessoas||[]),...pessoasAtuais.filter(p=>donos.has(p.id)&&!nasDoBackup.has(p.id))];
  const regs=[];
  for(const k of LISTAS)for(const r of lista[k]||[])if(r&&idOk(r.id))regs.push({lista:k,id:r.id,dados:{...r,u:Math.max(+r.u||0,1)},u:Math.max(+r.u||0,1)});
  for(const a of assin)regs.push({lista:'assinatura',id:a.id,dados:a,u:+a.u||0});
  await tx.apagarTudo();
  if(regs.length)await tx.gravar(regs,rev);
  const meta={hotel:{...((doc.meta||{}).hotel||(est.meta||{}).hotel||{}),u:agora},seq:Math.max(+(doc.meta||{}).seq||0,+(est.meta||{}).seq||0,1),rev};
  await tx.definir({rev,meta,epoch:agora});
  return{registros:regs.length}})}

module.exports={restaurarDocumento,sincronizar,diferencas,versao,reiniciar,limpar,gravarDocumento,ajustarRegistro};
