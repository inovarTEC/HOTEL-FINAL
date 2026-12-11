// Acesso do convidado (prestador externo): só enxerga e mexe no chamado do link dele.
const PROTEGIDOS=['id','local','cat','item','esp','equip','problema','prio','desc','foto','autor','cr','plano','responsavel','horario','data','auto','fechado','mat','chk','lido','lidoPor','u'];
const SUB_LIVRES=['interesse','cond','pergunta'];            // convite: o convidado pode preencher
const SUB_PROTEGIDOS=['token','nome','contato','fase','nivel','validade','resposta']; // convite: só o hotel mexe
const TRANSICOES={aceito:['andamento'],andamento:['aprovacao']};
const gid=c=>'g'+c.convite.token.slice(0,6);
const txt=(s,n)=>String(s==null?'':s).slice(0,n);

function ativo(c){return!!(c&&c.convite&&c.convite.token&&c.convite.fase!=='cancelado')}

// O que o convidado vê: sem histórico interno, sem nomes da equipe.
const URL_EQUIPE=/^\/api\/arquivo\/([a-f0-9]{32})$/,URL_CONV=/^\/api\/g\/arquivo\/([a-f0-9]{32})(\?.*)?$/;
// Troca endereços de arquivo da equipe pelos do convidado (e o contrário), em qualquer lugar do registro.
function trocar(o,fn){if(Array.isArray(o))return o.map(x=>trocar(x,fn));if(o&&typeof o==='object'){const n={};for(const k of Object.keys(o))n[k]=trocar(o[k],fn);return n}return typeof o==='string'?fn(o):o}
function visao(c,hotel,regras,token){
 const v=c.convite,{hist,responsavel,autor,mat,chk,lido,lidoPor,...resto}=c;
 const paraConv=s=>{const m=URL_EQUIPE.exec(s);return m&&token?'/api/g/arquivo/'+m[1]+'?t='+encodeURIComponent(token):s};
 return{hotel:{nome:(hotel||{}).nome||''},regras:regras||[],chamado:trocar({...resto,hist:[],convite:{...v,contato:undefined}},paraConv)}}
// Do convidado só entram arquivos que ele mesmo enviou para este chamado; endereços voltam ao formato interno.
async function aceitarArquivos(inc,ok){
 if(!inc||typeof inc!=='object')return inc;
 const ids=[];trocar(inc,s=>{const m=URL_CONV.exec(s);if(m)ids.push(m[1]);return s});
 const bons=new Set();for(const id of new Set(ids))if(await ok(id))bons.add(id);
 return trocar(inc,s=>{const m=URL_CONV.exec(s);return m?(bons.has(m[1])?'/api/arquivo/'+m[1]:null):s})}

// Aplica só o que o convidado pode mudar. Devolve o novo registro (ou null se nada mudou).
function aplicar(ex,inc){
 if(!ativo(ex)||!inc||!inc.convite||inc.convite.token!==ex.convite.token)return null;
 const n=JSON.parse(JSON.stringify(ex)),g=gid(ex);
 if(inc.status!==ex.status&&(TRANSICOES[ex.status]||[]).includes(inc.status))n.status=inc.status;
 const jaTem=new Set((ex.msgs||[]).map(m=>m.t+'|'+m.de+'|'+m.txt));
 let novas=0;
 for(const m of inc.msgs||[]){if(novas>=5)break;if(!m||m.de!==g)continue;const k=m.t+'|'+m.de+'|'+m.txt;if(jaTem.has(k))continue;n.msgs=(n.msgs||[]).concat({de:g,txt:txt(m.txt,1000),t:txt(m.t,40)});novas++}
 let h=0;
 for(const e of inc.hist||[]){if(h>=10)break;if(!e||typeof e.txt!=='string')continue;n.hist=(n.hist||[]).concat({...e,txt:txt(e.txt,300),t:txt(e.t,40)});h++}
 const fase=ex.convite.fase;
 if(inc.convite.interesse!==undefined&&fase==='visualizacao')n.convite.interesse=txt(inc.convite.interesse,20);
 if(inc.convite.cond!==undefined&&fase==='visualizacao')n.convite.cond=inc.convite.cond&&typeof inc.convite.cond==='object'?{hora:txt(inc.convite.cond.hora,10),valor:txt(inc.convite.cond.valor,20)}:null;
 if(inc.convite.pergunta!==undefined&&fase==='visualizacao'&&!ex.convite.pergunta)n.convite.pergunta=txt(inc.convite.pergunta,500);
 if(inc.convite.resultado&&typeof inc.convite.resultado==='object'&&ex.status==='andamento'&&n.status==='aprovacao'){
  const r=inc.convite.resultado;n.convite.resultado={valor:txt(r.valor,20),material:txt(r.material,300),nota:typeof r.nota==='string'&&r.nota.length<1_500_000?r.nota:null,notaNome:txt(r.notaNome,120),foto:typeof r.foto==='string'&&r.foto.length<1_500_000?r.foto:null,limpo:!!r.limpo,semFoto:r.semFoto?txt(r.semFoto,300):undefined}}
 // demais campos escalares que as regras gravam ao iniciar/concluir (ex.: horários); nunca os protegidos
 for(const k of Object.keys(inc)){if(PROTEGIDOS.includes(k)||['convite','msgs','hist','status'].includes(k))continue;
  const val=inc[k];if(val===null||['string','number','boolean'].includes(typeof val))n[k]=typeof val==='string'?txt(val,2000):val;
  else if(typeof val==='object'&&JSON.stringify(val).length<200000)n[k]=val}
 return n}

module.exports={visao,aplicar,aceitarArquivos,ativo,gid,PROTEGIDOS};
