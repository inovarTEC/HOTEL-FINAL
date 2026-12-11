// Avisos no celular (Web Push). Decide quem avisar quando algo muda e envia sem nunca travar a gravação.
const PRIO_ALTA=1;
const corta=(s,n)=>String(s==null?'':s).replace(/\s+/g,' ').trim().slice(0,n);
const GESTAO=['gerente','supervisor'];

// mudancas: [{lista,id,antes,depois}] -> avisos [{pessoas?:[ids], papeis?:[...], titulo, texto, tag}]
function eventos(mudancas){
 const out=[];
 for(const{lista,antes,depois}of mudancas){
  if(!depois)continue;
  if(lista==='chamados'){
   const onde=corta(depois.local||'','40'),oque=corta(depois.problema||depois.desc||'',70),txt=[onde,oque].filter(Boolean).join(' · ');
   if(!antes)out.push({papeis:GESTAO,titulo:depois.prio===PRIO_ALTA?'Problema urgente':'Novo problema',texto:txt,tag:'ch-'+depois.id,autor:depois.autor});
   if(antes&&depois.responsavel&&depois.responsavel!==antes.responsavel)out.push({pessoas:[depois.responsavel],titulo:'Chamado atribuído a você',texto:txt,tag:'ch-'+depois.id});
   if(antes&&depois.status!==antes.status){
    if(depois.status==='aprovacao')out.push({papeis:GESTAO,titulo:'Serviço aguardando aprovação',texto:txt,tag:'ch-'+depois.id});
    else if(depois.status==='recusado')out.push({papeis:GESTAO,titulo:'Chamado recusado',texto:txt,tag:'ch-'+depois.id});
    else if(depois.status==='concluido'&&depois.autor)out.push({pessoas:[depois.autor],titulo:'Problema resolvido',texto:txt,tag:'ch-'+depois.id})}}
  if(lista==='limpezas'){
   const txt=[corta(depois.quarto||'',30),corta(depois.tipo||'',30)].filter(Boolean).join(' · ');
   if(depois.resp&&(!antes||depois.resp!==antes.resp))out.push({pessoas:[depois.resp],titulo:'Nova limpeza para você',texto:txt,tag:'lp-'+depois.id});
   if(antes&&depois.status!==antes.status){
    if(depois.status==='inspecao')out.push({papeis:GESTAO,titulo:'Limpeza pronta para inspeção',texto:txt,tag:'lp-'+depois.id});
    else if(depois.status==='correcao'&&depois.resp)out.push({pessoas:[depois.resp],titulo:'Limpeza precisa de correção',texto:txt,tag:'lp-'+depois.id})}}}
 return out.slice(0,20)}

// Convidado mexeu no chamado dele
function eventosConvidado(antes,depois){
 const txt=corta(depois.local||'',40),nome=corta((depois.convite||{}).nome||'O convidado',40),o=[];
 const a=antes.convite||{},d=depois.convite||{};
 if(d.interesse&&d.interesse!==a.interesse)o.push({papeis:GESTAO,titulo:'Resposta do convidado',texto:nome+' · '+txt,tag:'cv-'+depois.id});
 if(d.pergunta&&d.pergunta!==a.pergunta)o.push({papeis:GESTAO,titulo:'Pergunta do convidado',texto:nome+' · '+txt,tag:'cv-'+depois.id});
 if(depois.status!==antes.status)o.push({papeis:GESTAO,titulo:depois.status==='aprovacao'?'Convidado concluiu o serviço':'Convidado iniciou o serviço',texto:nome+' · '+txt,tag:'cv-'+depois.id});
 return o}

// Envia. Nunca lança erro: aviso é um extra, não pode atrapalhar quem está gravando.
async function avisar(store,cfg,hotelId,avisos,{exceto}={}){
 if(!cfg.push||!cfg.push.enviar||!avisos.length)return{enviados:0};
 try{
  const usuarios=(await store.listarUsuarios(hotelId)).filter(u=>u.ativo!==false);
  const porPessoa=new Map(usuarios.map(u=>[u.pessoaId,u]));
  const alvos=[];
  for(const a of avisos){
   const ids=new Set();
   for(const pid of a.pessoas||[]){const u=porPessoa.get(pid);if(u)ids.add(u.id)}
   if(a.papeis)for(const u of usuarios)if(a.papeis.includes(u.papel))ids.add(u.id);
   for(const u of usuarios)if(u.pessoaId===exceto||u.pessoaId===a.autor)ids.delete(u.id);
   if(ids.size)alvos.push({a,ids:[...ids]})}
  if(!alvos.length)return{enviados:0};
  const subs=await store.listarPush(hotelId,[...new Set(alvos.flatMap(x=>x.ids))]);
  const porUsuario=new Map();for(const s of subs)(porUsuario.get(s.usuarioId)||porUsuario.set(s.usuarioId,[]).get(s.usuarioId)).push(s);
  const tarefas=[];
  for(const{a,ids}of alvos)for(const uid of ids)for(const s of porUsuario.get(uid)||[]){
   const payload=JSON.stringify({titulo:a.titulo,texto:a.texto,tag:a.tag,url:'/'});
   tarefas.push(Promise.resolve().then(()=>cfg.push.enviar({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}},payload)).then(()=>1,async e=>{
    if(e&&(e.statusCode===404||e.statusCode===410))await store.apagarPush(s.endpoint).catch(()=>{});
    else console.error('push:',e&&(e.statusCode||e.message));return 0}))}
  const espera=new Promise(r=>setTimeout(()=>r('tempo'),5000));
  const r=await Promise.race([Promise.all(tarefas),espera]);
  return{enviados:Array.isArray(r)?r.reduce((x,y)=>x+y,0):0}
 }catch(e){console.error('push falhou:',e.message);return{enviados:0}}}

// Envio real pela biblioteca web-push. lib = require('web-push')
function criarEnvio(lib,{subject,publicKey,privateKey}){
 return{publicKey,enviar:(sub,payload)=>lib.sendNotification(sub,payload,{vapidDetails:{subject,publicKey,privateKey},TTL:3600,urgency:'high'})}}

const inscricaoOk=s=>s&&typeof s==='object'&&typeof s.endpoint==='string'&&/^https:\/\/[^\s]{10,480}$/.test(s.endpoint)&&s.keys&&typeof s.keys.p256dh==='string'&&typeof s.keys.auth==='string'&&s.keys.p256dh.length<200&&s.keys.auth.length<100;

module.exports={eventos,eventosConvidado,avisar,criarEnvio,inscricaoOk};
