// Hotel de demonstração (só no computador local) e hotel novo.
const P=require('../../js/padrao.js'),R=require('../../js/regras.js'),sync=require('./sync.js'),auth=require('./auth.js'),cobranca=require('./cobranca.js');
const DEMO=[['p1','ana','gerente'],['p7','lucia','supervisor'],['p2','maria','funcionario'],['p3','carlos','profissional'],['p4','paulo','profissional'],['p5','rui','profissional'],['p6','bia','recepcao']];
const SENHA_DEMO='demo1234';

function docDemo(){const d=P.fresh();P.semear(d,R);R.recalcEstoque(d);return d}
function docNovo(nomeHotel,pessoaId,nomeGerente){
 const agora=Date.now();
 const d={hotel:{nome:nomeHotel},seq:1,
  pessoas:[{id:pessoaId,nome:nomeGerente,papel:'gerente',titulo:'Gerente',dias:[0,1,2,3,4,5,6],ini:'00:00',fim:'23:59',cr:agora,u:agora}],
  catalogo:P.CATALOGO_PADRAO().map(k=>({...k,u:1})),modelos:[],assinatura:[],regras:[]};
 R.seedGestao(d);R.seedAreas(d);
 d.assinatura=[cobranca.assinaturaTeste(agora)];
 return d}

async function criarDemo(store,hotelId,slug){
 await store.criarHotel({id:hotelId,slug,nome:'Hotel Luxo Center',demo:true});
 await sync.gravarDocumento(store,hotelId,docDemo());
 const hash=await auth.hashSenha(SENHA_DEMO);
 for(const[pid,login,papel]of DEMO)if(!(await store.usuarioPorLogin(hotelId,login)))
  await store.criarUsuario({hotelId,id:'u_'+pid,pessoaId:pid,login,papel,senhaHash:hash,ativo:true,falhas:0,bloqueadoAte:0,trocarSenha:false})}

async function iniciarDemo(store,hotelId='principal',slug='demo'){
 const h=await store.hotelPorSlug(slug);if(h)return h;
 await criarDemo(store,hotelId,slug);return store.hotelPorSlug(slug)}

async function restaurarDemo(store,hotelId){await sync.reiniciar(store,hotelId);await sync.gravarDocumento(store,hotelId,docDemo())}

module.exports={DEMO,SENHA_DEMO,docDemo,docNovo,iniciarDemo,restaurarDemo};
