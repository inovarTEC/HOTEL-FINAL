// Cobrança: assinatura mensal no Mercado Pago, estado do plano e bloqueio por vencimento.
// O preço e os limites vêm sempre daqui (servidor); o app só mostra.
const crypto=require('crypto');
const R=require('../../js/regras.js');
const PLANOS=R.PLANOS;
const GRACA_DIAS=7;   // dias de tolerância depois do vencimento antes de travar a escrita
const TESTE_DIAS=14;  // período de teste de um hotel novo
const API='https://api.mercadopago.com';

const hojeBR=(agora=Date.now())=>new Date(agora-3*3600e3).toISOString().slice(0,10); // horário de Brasília
const somaDias=(iso,n)=>{const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const difDias=(a,b)=>Math.round((new Date(a+'T12:00:00Z')-new Date(b+'T12:00:00Z'))/864e5);
const igual=(a,b)=>{a=Buffer.from(String(a));b=Buffer.from(String(b));return a.length===b.length&&crypto.timingSafeEqual(a,b)};

// a = registro "assinatura" do hotel. Devolve se o hotel pode gravar dados agora.
function situacao(a,hotel,agora){
 const plano=a&&PLANOS[a.plano]?a.plano:'profissional',p=PLANOS[plano],limites={quartos:p.quartos,func:p.func};
 if(hotel&&hotel.demo)return{ok:true,estado:'demo',status:'demo',plano,ate:null,dias:null,limites};
 const ate=a?(a.ate||a.venc||null):null,hoje=hojeBR(agora);
 if(!a||!ate)return{ok:true,estado:a?a.status:'sem-registro',status:a?a.status:null,plano,ate:null,dias:null,limites};
 const ok=hoje<=ate,dias=difDias(ate,hoje);
 return{ok,estado:ok?a.status:'vencida',status:a.status,plano,ate,venc:a.venc||null,dias,limites}}

// ---------- Mercado Pago
class ErroMP extends Error{constructor(status,msg,detalhe){super(msg);this.status=status;this.detalhe=detalhe}}
async function mp(cfg,metodo,caminho,corpo){
 const c=cfg.mp;if(!c||!c.token)throw new ErroMP(503,'Cobrança ainda não configurada neste ambiente.');
 const f=c.fetch||fetch,ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),15000);
 try{
  const r=await f(API+caminho,{method:metodo,headers:{'Authorization':'Bearer '+c.token,'Content-Type':'application/json'},body:corpo?JSON.stringify(corpo):undefined,signal:ctl.signal});
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw new ErroMP(502,'O Mercado Pago recusou o pedido.',{status:r.status,caminho,resposta:j});
  return j}
 catch(e){if(e instanceof ErroMP)throw e;throw new ErroMP(504,'Não foi possível falar com o Mercado Pago agora.',String(e&&e.message))}
 finally{clearTimeout(t)}}

// Confere se o aviso veio mesmo do Mercado Pago (x-signature). Modelo oficial: id:<data.id>;request-id:<x-request-id>;ts:<ts>;
function validarAssinatura(segredo,headers,dataId){
 if(!segredo)return false;
 const sig=String(headers['x-signature']||''),rid=String(headers['x-request-id']||'');
 const p={};for(const x of sig.split(',')){const i=x.indexOf('=');if(i>0)p[x.slice(0,i).trim()]=x.slice(i+1).trim()}
 if(!p.ts||!p.v1)return false;
 const id=/^[a-z0-9]+$/i.test(dataId)?String(dataId).toLowerCase():String(dataId);
 const esperado=crypto.createHmac('sha256',segredo).update(`id:${id};request-id:${rid};ts:${p.ts};`).digest('hex');
 return igual(esperado,p.v1)}

// ---------- registro da assinatura (só o servidor grava)
async function definir(store,hotelId,fn){
 return store.tx(hotelId,async tx=>{
  const o=(await tx.buscar([['assinatura','plano']])).get('assinatura\u0000plano')||null;
  const n=fn(o?{...o}:null);if(!n)return o;
  const est=await tx.estado(),rev=est.rev+1;n.id='plano';n.u=Date.now();
  await tx.gravar([{lista:'assinatura',id:'plano',dados:n,u:n.u}],rev);await tx.definir({rev});return n})}

// Traduz o que o Mercado Pago diz para o estado do hotel.
function aplicarPreapproval(a,pre,agora=Date.now()){
 const n={...a,mpStatus:pre.status,mpAtualizado:agora},prox=String(pre.next_payment_date||'').slice(0,10);
 if(pre.status==='authorized'){
  n.status='ativa';if(n.planoNovo){n.plano=n.planoNovo;delete n.planoNovo}
  if(prox){n.venc=prox;n.ate=somaDias(prox,GRACA_DIAS)}
 }else if(pre.status==='paused')n.status='suspensa';
 else if(pre.status==='cancelled')n.status='cancelada';
 else if(pre.status==='pending')n.status=a.status==='ativa'?'ativa':(a.status==='teste'?'teste':'aguardando');
 return n}
const guardarPagamento=(a,ap)=>{
 if(!ap||!ap.id)return a;
 const reg={id:String(ap.id),data:String(ap.date_created||ap.debit_date||'').slice(0,10),valor:+ap.transaction_amount||0,status:String(ap.status||'')};
 const lista=(a.pagamentos||[]).filter(p=>p&&typeof p==='object'&&p.id!==reg.id);
 return{...a,pagamentos:[...lista,reg].sort((x,y)=>x.data<y.data?-1:1).slice(-24)}};

async function atualizarPorPreapproval(store,cfg,pre,ap){
 const hotelId=String(pre.external_reference||'');
 if(!hotelId||!(await store.hotelPorId(hotelId)))return{ignorado:'hotel desconhecido'};
 let anterior=null;
 const r=await definir(store,hotelId,a=>{
  if(!a||a.mpId!==pre.id)return null; // aviso de uma assinatura que não é a atual deste hotel
  let n=aplicarPreapproval(a,pre);if(ap)n=guardarPagamento(n,ap);
  if(pre.status==='authorized'&&a.mpIdAnterior){anterior=a.mpIdAnterior;delete n.mpIdAnterior}
  return n});
 if(anterior){try{await mp(cfg,'PUT','/preapproval/'+encodeURIComponent(anterior),{status:'cancelled'})}catch(e){console.error('cobranca: não cancelou a assinatura antiga',e.detalhe||e.message)}}
 return{ok:true,estado:r&&r.status}}

// Aviso do Mercado Pago: o conteúdo do aviso não é usado; sempre se consulta a API (que só responde por esta conta).
async function processarEvento(store,cfg,{tipo,id}){
 if(!id)return{ignorado:'sem id'};
 if(tipo==='subscription_preapproval'){const pre=await mp(cfg,'GET','/preapproval/'+encodeURIComponent(id));return atualizarPorPreapproval(store,cfg,pre)}
 if(tipo==='subscription_authorized_payment'){
  const ap=await mp(cfg,'GET','/authorized_payments/'+encodeURIComponent(id));
  if(!ap.preapproval_id)return{ignorado:'fatura sem assinatura'};
  const pre=await mp(cfg,'GET','/preapproval/'+encodeURIComponent(ap.preapproval_id));return atualizarPorPreapproval(store,cfg,pre,ap)}
 return{ignorado:'tópico '+String(tipo).slice(0,40)}}

const emailOk=e=>typeof e==='string'&&e.length<=120&&/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

async function criarAssinatura(store,cfg,{hotelId,hotel,plano,email,siteUrl}){
 if(!PLANOS[plano])return{status:400,erro:'Plano inválido.'};
 if(!emailOk(email))return{status:400,erro:'Informe um e-mail válido para a cobrança.'};
 if(!cfg.mp||!cfg.mp.token)return{status:503,erro:'Cobrança ainda não configurada neste ambiente.'};
 const p=PLANOS[plano];
 const pre=await mp(cfg,'POST','/preapproval',{
  reason:`Hotel Task ${p.nome} · ${hotel.nome||hotelId}`.slice(0,120),
  external_reference:hotelId,payer_email:email,status:'pending',
  back_url:siteUrl+'/?assinatura=retorno',
  auto_recurring:{frequency:1,frequency_type:'months',transaction_amount:p.preco,currency_id:'BRL'}});
 if(!pre.id||!pre.init_point)throw new ErroMP(502,'Resposta inesperada do Mercado Pago.',pre);
 await definir(store,hotelId,a=>{
  const base=a||{plano:'profissional',status:'aguardando',pagamentos:[]};
  const n={...base,planoNovo:plano,emailCobranca:email,mpId:pre.id,mpStatus:pre.status,aguardandoDesde:Date.now()};
  if(base.mpId&&base.mpId!==pre.id&&base.status==='ativa')n.mpIdAnterior=base.mpId;
  if(base.status!=='ativa'&&base.status!=='teste')n.status='aguardando';
  return n});
 return{status:200,url:pre.init_point}}

async function atualizarAgora(store,cfg,hotelId){
 const a=await store.registro(hotelId,'assinatura','plano');
 if(!a||!a.mpId)return a;
 const pre=await mp(cfg,'GET','/preapproval/'+encodeURIComponent(a.mpId));
 await atualizarPorPreapproval(store,cfg,pre);return store.registro(hotelId,'assinatura','plano')}

async function cancelar(store,cfg,hotelId){
 const a=await store.registro(hotelId,'assinatura','plano');
 if(!a||!a.mpId)return{status:400,erro:'Não há assinatura para cancelar.'};
 await mp(cfg,'PUT','/preapproval/'+encodeURIComponent(a.mpId),{status:'cancelled'});
 return{status:200,assinatura:await atualizarAgora(store,cfg,hotelId)}}

const cancelarNoMP=(cfg,mpId)=>mp(cfg,'PUT','/preapproval/'+encodeURIComponent(mpId),{status:'cancelled'});

// Rotina diária: confere com o Mercado Pago quem pode ter ficado para trás (aviso perdido).
async function reconciliar(store,cfg){
 const todos=await store.todosRegistros('assinatura'),out={vistos:0,erros:0};
 for(const{hotelId,dados}of todos){
  if(!dados.mpId||dados.status==='cancelada')continue; // inclui quem ainda está no teste mas já abriu o pagamento
  out.vistos++;
  try{await atualizarAgora(store,cfg,hotelId)}catch(e){out.erros++;console.error('cobranca: falha ao conferir',hotelId,e.detalhe||e.message)}}
 return out}

// Período de teste de um hotel novo.
const assinaturaTeste=(agora=Date.now())=>({id:'plano',plano:'profissional',ciclo:'mensal',status:'teste',venc:null,ate:somaDias(hojeBR(agora),TESTE_DIAS),pagamentos:[],u:agora});

module.exports={cancelarNoMP,situacao,validarAssinatura,processarEvento,criarAssinatura,atualizarAgora,cancelar,reconciliar,aplicarPreapproval,assinaturaTeste,emailOk,ErroMP,PLANOS,GRACA_DIAS,TESTE_DIAS,hojeBR,somaDias};
