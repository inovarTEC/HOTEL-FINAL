// Camada única de dados: login, cópia local e sincronização por diferenças com /api (Netlify Function ou servidor local).
const Dados=(()=>{
const K='hoteltask.v3',KE='hoteltask.epoch',KS='hoteltask.sync',KQ='hoteltask.quem',LOTE=900000,seen={};
const LISTS=LISTAS; // vem de merge.js (mesma lista do servidor)
const vazio=()=>{const d={hotel:{nome:''},seq:1,locais:[]};LISTS.forEach(k=>d[k]=[]);return d};
const hash=o=>{const t=jsonEstavel(o);let h=5381;for(let i=0;i<t.length;i++)h=((h<<5)+h+t.charCodeAt(i))|0;return(h>>>0).toString(36)+t.length.toString(36)};
const mark=db=>LISTS.forEach(k=>(db[k]||[]).forEach(c=>{seen[k+c.id]=JSON.stringify({...c,u:0})}));
const stamp=db=>{LISTS.forEach(k=>(db[k]||[]).forEach(c=>{const j=JSON.stringify({...c,u:0});if(seen[k+c.id]!==j){c.u=Date.now();seen[k+c.id]=j}}));
 if(db.hotel&&typeof db.hotel==='object'&&hash({...db.hotel,u:0})!==seen.__hotel){db.hotel.u=Date.now();seen.__hotel=hash({...db.hotel,u:0})}};
let GT=null; // código do link do convidado (modo convidado)
const json=async r=>{try{return await r.json()}catch(e){return{}}};
const ls=db=>{if(GT)return;try{localStorage.setItem(K,JSON.stringify(db))}catch(e){console.warn('Armazenamento cheio',e)}};
// Estado da sincronização: última versão do servidor que este aparelho recebeu e o que o servidor já tem de cada registro.
let bloq=0,cbBloq=()=>{},cbNegado=()=>{},cbRede=()=>{},online=true;
const KU='hoteltask.eu';
const guardarEu=e=>{try{localStorage.setItem(KU,JSON.stringify(e))}catch(x){}};
const rede=v=>{if(v!==online){online=v;cbRede(v)}};
let rev=0,sinc={},epoch=null,cb=()=>{},cbAuth=()=>{},timer=null,ocupado=false,denovo=false,caiu=false,gRev=-1,gHash=null;
try{epoch=localStorage.getItem(KE);const s=JSON.parse(localStorage.getItem(KS)||'null');if(s){rev=+s.rev||0;sinc=s.h||{}}}catch(e){}
const gSinc=()=>{if(GT)return;try{localStorage.setItem(KS,JSON.stringify({rev,h:sinc}))}catch(e){}};
const setEpoch=e=>{epoch=String(e);if(GT)return;try{localStorage.setItem(KE,epoch)}catch(x){}};
const limparLocal=()=>{rev=0;sinc={};epoch=null;Object.keys(seen).forEach(k=>delete seen[k]);try{[K,KE,KS].forEach(k=>localStorage.removeItem(k))}catch(e){}};
const recalc=d=>{try{if(typeof R!=='undefined'&&R.recalcEstoque)R.recalcEstoque(d)}catch(e){console.warn('estoque',e)}}; // estoque = base + movimentações
const apply=(db,m)=>{recalc(m);if(JSON.stringify(db)===JSON.stringify(m))return false;Object.keys(db).forEach(k=>delete db[k]);Object.assign(db,m);mark(db);ls(db);return true};
// Todas as chamadas passam por aqui: se a sessão caiu (401), a tela de login volta.
async function api(url,corpo){
 const r=await fetch(url,corpo===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(corpo)});
 if(r.status===401&&!GT&&!caiu){caiu=true;cbAuth()}
 return r}
const chave=(k,id)=>k+'|'+id;
const pendentes=db=>{const out=[];LISTS.forEach(k=>(db[k]||[]).forEach(c=>{if(sinc[chave(k,c.id)]!==hash(c))out.push([k,c])}));return out};
const metaMudou=db=>sinc.__meta!==hash({hotel:db.hotel,seq:db.seq||1});
const lotes=lista=>{const L=[];let cur={},n=0,tam=0;for(const[k,c]of lista){const t=JSON.stringify(c).length;if(n&&(tam+t>LOTE||n>=400)){L.push(cur);cur={};n=0;tam=0}(cur[k]=cur[k]||[]).push(c);n++;tam+=t}if(n||!L.length)L.push(cur);return L};
const doc=ch=>{const d={};for(const k of Object.keys(ch||{}))d[k]=ch[k];return d};
function receber(db,j){
 const inc=doc(j.changes);if(j.meta){if(j.meta.hotel)inc.hotel=j.meta.hotel;if(j.meta.seq)inc.seq=j.meta.seq}
 Object.keys(inc).forEach(k=>{if(LISTS.includes(k))inc[k].forEach(r=>{sinc[chave(k,r.id)]=hash(r)})});
 let m=merge(inc,db);
 if(j.meta&&j.meta.hotel&&db.hotel&&(+db.hotel.u||0)>(+j.meta.hotel.u||0))m.hotel=db.hotel;
 if(j.meta)sinc.__meta=hash({hotel:j.meta.hotel,seq:j.meta.seq||1});
 rev=j.rev;gSinc();return m}
// O servidor recusou algo que este aparelho tentou gravar: volta ao registro verdadeiro.
function corrigir(db,lista){for(const c of lista||[]){const arr=db[c.lista]||(db[c.lista]=[]),i=arr.findIndex(x=>x.id===c.id);
 if(c.apagar){if(i>=0)arr.splice(i,1);delete sinc[chave(c.lista,c.id)];delete seen[c.lista+c.id]}
 else{if(i>=0)arr[i]=c.dados;else arr.push(c.dados);sinc[chave(c.lista,c.id)]=hash(c.dados);seen[c.lista+c.id]=JSON.stringify({...c.dados,u:0})}}recalc(db)}
// Fotos e notas ficam em arquivo separado: no registro vai só o endereço. Se o envio falhar, o registro segue com a foto dentro.
const DATA=/^data:([a-z]+\/[a-z0-9.+-]+);base64,(.+)$/s;
async function enviarArq(v,url,extra){const m=DATA.exec(v);if(!m)return null;try{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...extra,tipo:m[1],b64:m[2]})});if(r.status===401&&!GT&&!caiu){caiu=true;cbAuth()}return r.ok?(await r.json()).url:null}catch(e){return null}}
async function trocarFotos(o,fn,cache){let mudou=false;
 const andar=async x=>{if(!x||typeof x!=='object')return;for(const k of Object.keys(x)){const v=x[k];
  if(typeof v==='string'&&v.length>2000&&v.startsWith('data:')){if(!(v in cache))cache[v]=await fn(v);if(cache[v]){x[k]=cache[v];mudou=true}}
  else if(v&&typeof v==='object')await andar(v)}};
 await andar(o);return mudou}
async function subirArquivos(db){const cache={};let mudou=false;
 for(const k of LISTS)for(const c of db[k]||[])if(JSON.stringify(c).includes('"data:')){if(await trocarFotos(c,v=>enviarArq(v,'/api/arquivos'),cache))mudou=true}
 if(mudou){stamp(db);ls(db);cb()}}
async function push(db){
 if(GT)return pushG(db);
 if(Date.now()<bloq)return; // plano vencido: tenta de novo só de minuto em minuto
 if(ocupado){denovo=true;return}
 ocupado=true;
 try{
  do{denovo=false;
   await subirArquivos(db);
   const pend=pendentes(db),meta=metaMudou(db);
   if(!pend.length&&!meta)break;
   const L=lotes(pend);
   for(let i=0;i<L.length;i++){
    const corpo={rev,epoch,changes:L[i]};if(i===L.length-1)corpo.meta={hotel:db.hotel,seq:db.seq||1};
    let r;try{r=await api('/api/sync',corpo)}catch(e){rede(false);return}
    rede(true);
    if(r.status===402){bloq=Date.now()+60000;cbBloq(await json(r));return}
    if(r.status===409){const j=await r.json();epoch=null;rev=0;sinc={};setEpoch(j.epoch);await pull(db,true);return}
    if(!r.ok)return;
    const j=await r.json();
    for(const k of Object.keys(L[i]))L[i][k].forEach(c=>{sinc[chave(k,c.id)]=hash(c)});
    if(corpo.meta)sinc.__meta=hash({hotel:db.hotel,seq:db.seq||1});
    if(j.corrigir)corrigir(db,j.corrigir);
    if(j.negados&&j.negados.length)cbNegado(j.negados);
    if(apply(db,receber(db,j))||j.corrigir)cb()}
   }while(denovo)
 }catch(e){}finally{ocupado=false}}
async function pull(db,tudo){
 if(GT)return pullG(db,tudo);
 try{
 let rv;try{rv=await api('/api/ver')}catch(e){rede(false);return false}
 rede(true);if(!rv.ok)return false;const v=await rv.json();
 if(!tudo&&v.rev===rev&&String(v.epoch)===epoch){if(pendentes(db).length||metaMudou(db))push(db);return true}
 const novaEpoca=epoch!==null&&String(v.epoch)!==epoch;
 const rd=await api('/api/delta?since='+(novaEpoca?0:rev)+(epoch!==null?'&epoch='+epoch:''));if(!rd.ok)return false;const j=await rd.json();
 let m;
 if(novaEpoca||j.reset){sinc={};const base={};const temDados=Object.keys(j.changes||{}).some(k=>j.changes[k].length);
  m=temDados?merge(receber(base,j),{}):vazio();if(!temDados){rev=j.rev;gSinc()}}
 else m=receber(db,j);
 setEpoch(j.epoch);if(apply(db,m))cb();
 if(pendentes(db).length||metaMudou(db))push(db);
 return true}catch(e){return false}}

// ----- convidado: só enxerga e mexe no chamado do link dele
async function pullG(db,tudo){try{
 const rv=await fetch('/api/g/ver?t='+encodeURIComponent(GT));
 if(!rv.ok){if(db.chamados.length){db.chamados=[];cb()}return false}
 const v=await rv.json();if(!tudo&&v.rev===gRev)return true;
 const r=await fetch('/api/g/dados?t='+encodeURIComponent(GT));if(!r.ok)return false;
 const j=await r.json();gRev=j.rev;gHash=hash(j.chamado);
 const m=vazio();m.hotel=j.hotel;m.regras=j.regras;m.chamados=[j.chamado];
 if(apply(db,m))cb();return true}catch(e){return false}}
async function pushG(db){
 const c=db.chamados[0];if(!c||hash(c)===gHash)return;
 if(ocupado){denovo=true;return}ocupado=true;
 try{await trocarFotos(c,v=>enviarArq(v,'/api/g/arquivo',{t:GT}),{});
  const r=await fetch('/api/g/enviar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({t:GT,chamado:c})});
  if(r.ok){const j=await r.json();gHash=hash(j.chamado);const m=vazio();m.hotel=j.hotel;m.regras=db.regras;m.chamados=[j.chamado];if(apply(db,m))cb()}
  else await pullG(db,true)}catch(e){}finally{ocupado=false}}

return{
 load(){let d=null;try{const s=localStorage.getItem(K);if(s)d=JSON.parse(s)}catch(e){}d=d||vazio();LISTS.forEach(k=>d[k]=d[k]||[]);d.locais=d.locais||[];d.hotel=d.hotel||{nome:''};recalc(d);mark(d);return d},
 save(db){if(GT){clearTimeout(timer);timer=setTimeout(()=>push(db),100);return}recalc(db);stamp(db);ls(db);clearTimeout(timer);timer=setTimeout(()=>push(db),150)},
 mark,pull,onChange(f){cb=f},onAuth(f){cbAuth=f},
 async force(db){return pull(db)},
 convidado(t){GT=t},
 onBloqueio(f){cbBloq=f},onNegado(f){cbNegado=f},liberar(){bloq=0},
 // ----- assinatura (Mercado Pago)
 async assinatura(){try{const r=await api('/api/assinatura');return r.ok?await r.json():null}catch(e){return null}},
 async assinar(plano,email){try{const r=await api('/api/assinatura/criar',{plano,email});const j=await json(r);return r.ok?{url:j.url}:{erro:j.erro||'Não foi possível iniciar a assinatura.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async atualizarAssinatura(){try{const r=await api('/api/assinatura/atualizar',{});return r.ok?await r.json():null}catch(e){return null}},
 async cancelarAssinatura(){try{const r=await api('/api/assinatura/cancelar',{});const j=await json(r);return r.ok?j:{erro:j.erro||'Não foi possível cancelar.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 // ----- conta
 async config(){try{return await json(await fetch('/api/auth/config'))}catch(e){return{}}},
 async eu(){try{const r=await fetch('/api/auth/eu');rede(true);if(r.ok){const e=await r.json();guardarEu(e);return e}return null}
  catch(e){rede(false);try{const c=JSON.parse(localStorage.getItem(KU)||'null');return c?{...c,offline:true}:null}catch(x){return null}}},
 onRede(f){cbRede=f},marcarRede(v){rede(v)},get online(){return online},pendentes(db){return pendentes(db).length+(metaMudou(db)?1:0)},
 async recarregar(db){if(!online||GT)return;await pull(db,true)},
 async entrar(hotel,usuario,senha){try{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hotel,usuario,senha})});const j=await json(r);caiu=false;if(r.ok)guardarEu(j.eu);return r.ok?{eu:j.eu}:{erro:j.erro||'Não foi possível entrar.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async cadastrar(corpo){try{const r=await fetch('/api/auth/cadastro',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(corpo)});const j=await json(r);caiu=false;if(r.ok)guardarEu(j.eu);return r.ok?{eu:j.eu}:{erro:j.erro||'Não foi possível criar a conta.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async sair(){try{await fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})}catch(e){}limparLocal();try{localStorage.removeItem(KQ);localStorage.removeItem(KU)}catch(e){}},
 // Troca de pessoa no mesmo aparelho: o que estava guardado aqui é descartado para não vazar dados.
 fixarUsuario(db,eu){const q=eu.hotel.slug+'|'+eu.login;let ant=null;try{ant=localStorage.getItem(KQ)}catch(e){}
  if(ant!==q){limparLocal();const v=vazio();Object.keys(db).forEach(k=>delete db[k]);Object.assign(db,v);try{localStorage.setItem(KQ,q)}catch(e){}}caiu=false},
 async trocarSenha(atual,nova){try{const r=await api('/api/auth/senha',{atual,nova});const j=await json(r);return r.ok?{}:{erro:j.erro||'Não foi possível trocar a senha.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async usuarios(){try{const r=await api('/api/auth/usuarios');return r.ok?(await r.json()).usuarios:[]}catch(e){return[]}},
 async salvarUsuario(o){try{const r=await api('/api/auth/usuarios',o);const j=await json(r);return r.ok?{}:{erro:j.erro||'Não foi possível salvar.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async salvarEmail(email){try{const r=await api('/api/auth/perfil',{email});const j=await json(r);return r.ok?{email:j.email}:{erro:j.erro||'Não foi possível salvar.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async esqueci(hotel,usuario){try{const r=await fetch('/api/auth/esqueci',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hotel,usuario})});const j=await json(r);return r.ok?{mensagem:j.mensagem}:{erro:j.erro||'Não foi possível enviar.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async redefinir(token,senha){try{const r=await fetch('/api/auth/redefinir',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,senha})});const j=await json(r);return r.ok?{hotel:j.hotel}:{erro:j.erro||'Não foi possível criar a nova senha.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async backupLista(){try{const r=await api('/api/backup/lista');return r.ok?(await r.json()).copias:[]}catch(e){return[]}},
 async backupBaixar(id){try{const r=await api(id?'/api/backup/baixar?id='+encodeURIComponent(id):'/api/backup');if(!r.ok)return{erro:(await json(r)).erro||'Não foi possível gerar o backup.'};const cd=r.headers.get('Content-Disposition')||'',nome=(/filename="([^"]+)"/.exec(cd)||[])[1]||'backup-hotel-task.json';return{blob:await r.blob(),nome}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async backupRestaurar(corpo){try{const r=await api('/api/backup/restaurar',corpo);const j=await json(r);if(r.ok){limparLocal();return{ok:true}}return{erro:j.erro||'Não foi possível restaurar.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async pushChave(){try{const r=await api('/api/push/chave');return r.ok?(await r.json()).chave:null}catch(e){return null}},
 async pushInscrever(inscricao){try{const r=await api('/api/push/inscrever',{inscricao});return r.ok}catch(e){return false}},
 async pushCancelar(endpoint){try{const r=await api('/api/push/cancelar',{endpoint});return r.ok}catch(e){return false}},
 async aceitar(versao){try{const r=await api('/api/auth/aceite',{versao});const j=await json(r);return r.ok?{}:{erro:j.erro||'Não foi possível registrar o aceite.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async excluirConta(senha,confirmacao){try{const r=await api('/api/conta/excluir',{senha,confirmacao});const j=await json(r);if(r.ok){limparLocal();try{[KQ,KU].forEach(k=>localStorage.removeItem(k))}catch(e){}return{ok:true}}return{erro:j.erro||'Não foi possível excluir a conta.'}}catch(e){return{erro:'Sem conexão com o servidor.'}}},
 async restaurarDemo(){try{const r=await api('/api/reset',{});if(!r.ok)return false;limparLocal();return true}catch(e){return false}}};
})();
