// Armazém local (um arquivo JSON). Faz o mesmo que o Postgres, para rodar e testar sem internet.
const fs=require('fs'),path=require('path');
const SEP='\u0000';
function criar(arquivo){
 let d={hoteis:{},usuarios:{},sessoes:{},redefinicoes:{},push:{},exclusoes:{}},fila=Promise.resolve(),gravando=null;
 try{
  const j=JSON.parse(fs.readFileSync(arquivo,'utf8'));
  if(j&&j.hoteis){d=j;d.usuarios=d.usuarios||{};d.sessoes=d.sessoes||{};d.redefinicoes=d.redefinicoes||{};d.push=d.push||{};d.exclusoes=d.exclusoes||{}}
  else if(j&&Object.keys(j).length){ // formato antigo (documento único): vira registros
   const {LISTAS}=require('../../js/merge.js'),h={rev:1,epoch:1,meta:{hotel:j.hotel,seq:j.seq},regs:{}};
   for(const k of LISTAS)for(const r of j[k]||[])if(r&&r.id)h.regs[k+SEP+r.id]={dados:r,u:+r.u||0,rev:1};
   d.hoteis.principal=h}
 }catch(e){}
 const salvar=()=>{clearTimeout(gravando);gravando=setTimeout(()=>{try{fs.mkdirSync(path.dirname(arquivo),{recursive:true});fs.writeFileSync(arquivo,JSON.stringify(d))}catch(e){console.error('Falha ao gravar',e.message)}},50)};
 const hotel=id=>d.hoteis[id]||(d.hoteis[id]={rev:0,epoch:1,meta:{},regs:{}});
 return{
  async estadoRapido(id){const h=hotel(id);return{rev:h.rev,epoch:h.epoch}},
  // ----- contas
  async hotelPorSlug(slug){const e=Object.entries(d.hoteis).find(([,h])=>h.info&&h.info.slug===slug);return e?{id:e[0],...e[1].info}:null},
  async hotelPorId(id){const h=d.hoteis[id];return h&&h.info?{id,...h.info}:h?{id,slug:null,nome:null,demo:false}:null},
  async criarHotel({id,slug,nome,demo}){const h=hotel(id);h.info={slug,nome,demo:!!demo};salvar();return{id,slug,nome,demo:!!demo}},
  async usuarioPorLogin(hid,login){const u=Object.values(d.usuarios[hid]||{}).find(u=>u.login===login);return u?{...u}:null},
  async usuarioPorId(hid,id){const u=(d.usuarios[hid]||{})[id];return u?{...u}:null},
  async listarUsuarios(hid){return Object.values(d.usuarios[hid]||{}).map(u=>({...u}))},
  async criarUsuario(u){(d.usuarios[u.hotelId]=d.usuarios[u.hotelId]||{})[u.id]={...u};salvar()},
  async atualizarUsuario(hid,id,patch){const u=(d.usuarios[hid]||{})[id];if(u){Object.assign(u,patch);salvar()}},
  async excluirHotel(id){delete d.hoteis[id];delete d.usuarios[id];
   for(const[k,s]of Object.entries(d.sessoes))if(s.hotelId===id)delete d.sessoes[k];
   for(const[k,r]of Object.entries(d.redefinicoes))if(r.hotelId===id)delete d.redefinicoes[k];
   for(const[k,p]of Object.entries(d.push))if(p.hotelId===id)delete d.push[k];salvar()},
  async registrarExclusao(id){d.exclusoes[id]={hotelId:id,criadoEm:Date.now()};salvar()},
  async listarExclusoes(){return Object.values(d.exclusoes).map(x=>({...x}))},
  async apagarExclusao(id){delete d.exclusoes[id];salvar()},
  async todosHoteis(){return Object.entries(d.hoteis).map(([id,h])=>({id,slug:(h.info||{}).slug||null,nome:(h.info||{}).nome||null,demo:!!(h.info||{}).demo}))},
  async criarRedefinicao(r){d.redefinicoes[r.hash]={...r};salvar()},
  async redefinicaoPorHash(h){const r=d.redefinicoes[h];return r&&r.expira>Date.now()?{...r}:null},
  async contarRedefinicoes(hid,uid,desde){return Object.values(d.redefinicoes).filter(r=>r.hotelId===hid&&r.usuarioId===uid&&r.criadoEm>=desde).length},
  async apagarRedefinicao(h){delete d.redefinicoes[h];salvar()},
  async apagarRedefinicoesDe(hid,uid){for(const[k,r]of Object.entries(d.redefinicoes))if(r.hotelId===hid&&r.usuarioId===uid)delete d.redefinicoes[k];salvar()},
  async salvarPush(p){d.push[p.endpoint]={...p};salvar()},
  async apagarPush(endpoint){delete d.push[endpoint];salvar()},
  async apagarPushDe(hid,uid,endpoint){for(const[k,p]of Object.entries(d.push))if(p.hotelId===hid&&p.usuarioId===uid&&(!endpoint||k===endpoint))delete d.push[k];salvar()},
  async listarPush(hid,uids){const s=new Set(uids);return Object.values(d.push).filter(p=>p.hotelId===hid&&s.has(p.usuarioId)).map(p=>({...p}))},
  async criarSessao(s){d.sessoes[s.hash]={...s};salvar()},
  async sessaoPorHash(h){const s=d.sessoes[h];return s&&s.expira>Date.now()?s:null},
  async apagarSessao(h){delete d.sessoes[h];salvar()},
  async apagarSessoesDe(hid,uid){for(const[k,s]of Object.entries(d.sessoes))if(s.hotelId===hid&&s.usuarioId===uid)delete d.sessoes[k];salvar()},
  async chamadoPorToken(t){if(!t)return null;for(const[hid,h]of Object.entries(d.hoteis))for(const[k,x]of Object.entries(h.regs)){if(k.startsWith('chamados'+SEP)&&x.dados.convite&&x.dados.convite.token===t)return{hotelId:hid,dados:JSON.parse(JSON.stringify(x.dados))}}return null},
  async todosRegistros(lista){const o=[];for(const[hid,h]of Object.entries(d.hoteis))for(const[k,x]of Object.entries(h.regs))if(k.startsWith(lista+SEP))o.push({hotelId:hid,dados:JSON.parse(JSON.stringify(x.dados))});return o},
  async registro(hid,lista,id){const x=(d.hoteis[hid]||{regs:{}}).regs[lista+SEP+id];return x?JSON.parse(JSON.stringify(x.dados)):null},
  async registros(hid,lista){return Object.entries((d.hoteis[hid]||{regs:{}}).regs).filter(([k])=>k.startsWith(lista+SEP)).map(([,x])=>JSON.parse(JSON.stringify(x.dados)))},
  tx(id,fn){
   const run=async()=>{const h=hotel(id);let sujo=false;
    const r=await fn({
     async estado(){return{rev:h.rev,epoch:h.epoch,meta:JSON.parse(JSON.stringify(h.meta||{}))}},
     async buscar(pares){const m=new Map();for(const[l,i]of pares){const x=h.regs[l+SEP+i];if(x)m.set(l+SEP+i,JSON.parse(JSON.stringify(x.dados)))}return m},
     async gravar(lista,rev){for(const x of lista)h.regs[x.lista+SEP+x.id]={dados:x.dados,u:x.u,rev};sujo=true},
     async definir(p){if(p.rev!=null)h.rev=p.rev;if(p.meta)h.meta=p.meta;if(p.epoch!=null)h.epoch=p.epoch;sujo=true},
     async mudancas(desde){return Object.entries(h.regs).filter(([,x])=>x.rev>desde).sort((a,b)=>a[1].rev-b[1].rev).map(([k,x])=>{const[l,i]=k.split(SEP);return{lista:l,id:i,dados:x.dados}})},
     async listar(lista){return Object.entries(h.regs).filter(([k])=>k.startsWith(lista+SEP)).map(([,x])=>JSON.parse(JSON.stringify(x.dados)))},
     async apagarTudo(){h.regs={};sujo=true}});
    if(sujo)salvar();return r};
   const p=fila.then(run,run);fila=p.catch(()=>{});return p}}}
module.exports={criar};
