// Junção de dados entre aparelhos. Usado pelo servidor e pelo navegador.
const LISTAS_REG=['pessoas','chamados','limpezas','quartos','presencas','catalogo','modelos','assinatura','imoveis','tipos','ambientes','sugestoes','auditoria','leituras','equipamentos','planos','contratos','estoque','movs','regras','liberacoes','hospedagens','pecas','lancamentos','despesas','compras','ferramentas','arquivos'];
const LISTAS=['convidados',...LISTAS_REG];
// Texto JSON com chaves em ordem fixa: serve para comparar registros e gerar impressão digital.
function jsonEstavel(v){if(v&&typeof v==='object'){if(Array.isArray(v))return'['+v.map(jsonEstavel).join(',')+']';return'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+jsonEstavel(v[k])).join(',')+'}'}return JSON.stringify(v)===undefined?'null':JSON.stringify(v)}
function merge(a,b){
 a=a||{};b=b||{};
 const out={...b,...a},uni=(x,y,key)=>{const s=new Map();[...(x||[]),...(y||[])].forEach(e=>s.set(key(e),e));return[...s.values()].sort((p,q)=>p.t>q.t?1:p.t<q.t?-1:0)};
 for(const k of['convidados']){const m=new Map();[...(a[k]||[]),...(b[k]||[])].forEach(x=>m.set(x.id,x));out[k]=[...m.values()]}
 for(const k of LISTAS_REG){
  const m=new Map((a[k]||[]).map(c=>[c.id,c]));
  for(const c of b[k]||[]){
   const o=m.get(c.id);if(!o){m.set(c.id,c);continue}
   const n={...((c.u||0)>=(o.u||0)?c:o)};
   if(o.hist||c.hist)n.hist=uni(o.hist,c.hist,e=>e.t+e.txt);
   if(o.msgs||c.msgs)n.msgs=uni(o.msgs,c.msgs,e=>e.t+e.de+e.txt);
   m.set(c.id,n)}
  out[k]=[...m.values()].sort((x,y)=>((y.cr||0)-(x.cr||0))||(x.id<y.id?-1:1))}
 out.seq=Math.max(a.seq||1,b.seq||1);
 return out}
if(typeof module!=='undefined')module.exports={merge,LISTAS,LISTAS_REG,jsonEstavel};
