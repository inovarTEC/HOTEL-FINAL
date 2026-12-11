// Rotas /api/*, iguais na função da Netlify e no servidor local.
// req = {method, path, query:URLSearchParams, headers:{...minúsculas}, corpo, seguro}
// devolve {status, corpo, cookie?}
const auth=require('./auth.js'),sync=require('./sync.js'),perm=require('./permissoes.js'),conv=require('./convidado.js'),demo=require('./demo.js'),cobranca=require('./cobranca.js'),push=require('./push.js'),backup=require('./backup.js'),legal=require('./legal.js');
const COOKIE='ht_s',DIAS=30,LIMITE_FALHAS=5,BLOQUEIO_MIN=15,MAX_ARQUIVO=3*1024*1024;
const TIPOS={'image/jpeg':b=>b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF,'image/png':b=>b.slice(0,4).equals(Buffer.from([0x89,0x50,0x4E,0x47])),'image/webp':b=>b.slice(0,4).toString()==='RIFF'&&b.slice(8,12).toString()==='WEBP','application/pdf':b=>b.slice(0,4).toString()==='%PDF'};
const ID_ARQ=/^[a-f0-9]{32}$/;

const slugar=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)||'hotel';
const loginOk=s=>/^[a-z0-9._-]{3,40}$/.test(s);
const norm=s=>String(s||'').trim().toLowerCase();
const cookies=h=>Object.fromEntries(String(h.cookie||'').split(';').map(x=>x.trim().split('=')).filter(x=>x[0]).map(([k,...v])=>[k,v.join('=')]));
const resp=(status,corpo,extra={})=>({status,corpo,...extra});
const erro=(status,msg)=>resp(status,{erro:msg});
const setCookie=(token,seguro,dias=DIAS)=>`${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token?dias*86400:0}${seguro?'; Secure':''}`;

const eu=(u,hotel,cfg,acesso)=>({termos:{versao:legal.TERMOS_VERSAO,aceito:!cfg.exigeAceite||!!(hotel&&hotel.demo)||u.aceiteVersao===legal.TERMOS_VERSAO},suporte:cfg.suporte||null,acesso,email:u.email||null,recursos:{push:!!(cfg.push&&cfg.push.publicKey),email:!!(cfg.email&&cfg.email.pronto),backup:!!cfg.backups},pessoaId:u.pessoaId,papel:u.papel,login:u.login,trocarSenha:!!u.trocarSenha,permitirReset:!!(cfg.permitirReset&&u.papel==='gerente'),hotel:{slug:hotel.slug,nome:hotel.nome,demo:!!hotel.demo}});

async function abrirSessao(store,u,seguro){
 const t=auth.novoToken();
 await store.criarSessao({hash:auth.resumo(t),hotelId:u.hotelId,usuarioId:u.id,expira:Date.now()+DIAS*864e5});
 return setCookie(t,seguro)}

async function contexto(store,req){
 const t=cookies(req.headers)[COOKIE];if(!t)return null;
 const s=await store.sessaoPorHash(auth.resumo(t));if(!s)return null;
 const u=await store.usuarioPorId(s.hotelId,s.usuarioId);if(!u||u.ativo===false)return null;
 return{hotelId:s.hotelId,usuario:u,papel:u.papel,pessoaId:u.pessoaId,token:t}}

function mesmaOrigem(req){
 if(req.method==='GET')return true;
 const o=req.headers.origin;if(!o)return true;
 try{return new URL(o).host===(req.headers['x-forwarded-host']||req.headers.host)}catch(e){return false}}

// Valida e guarda um arquivo enviado em base64. Devolve o id ou {erro}.
async function receberArquivo(cfg,hotelId,b,meta){
 if(!cfg.arquivos)return{erro:'Armazenamento de arquivos não configurado.',status:503};
 const tipo=String(b.tipo||'');if(!TIPOS[tipo])return{erro:'Tipo de arquivo não permitido (use foto ou PDF).',status:400};
 if(typeof b.b64!=='string'||b.b64.length>MAX_ARQUIVO*1.4)return{erro:'Arquivo maior que 3 MB.',status:413};
 const buf=Buffer.from(b.b64,'base64');if(!buf.length||buf.length>MAX_ARQUIVO)return{erro:'Arquivo maior que 3 MB.',status:413};
 if(!TIPOS[tipo](buf))return{erro:'O arquivo não é do tipo informado.',status:400};
 const id=auth.aleatorio(16);await cfg.arquivos.guardar(hotelId,id,buf,{tipo,...meta,em:Date.now()});return{id}}
const binario=(x)=>resp(200,null,{binario:{buf:x.buf,tipo:x.meta.tipo||'application/octet-stream'}});
const urlArq=id=>'/api/arquivo/'+id;
const acessoDe=async(store,hotelId,hotel)=>cobranca.situacao(await store.registro(hotelId,'assinatura','plano'),hotel);
const travado=a=>resp(402,{erro:'Assinatura vencida: o sistema está somente para leitura. O gerente pode regularizar em Gestão › Plano.',bloqueado:true,ate:a.ate});
const siteUrl=(req,cfg)=>cfg.siteUrl||(cfg.mp&&cfg.mp.siteUrl)||((req.seguro?'https':'http')+'://'+(req.headers['x-forwarded-host']||req.headers.host||'localhost'));

async function tratar(store,req,cfg={}){
 const rota=req.path.replace(/^\/api\/?/,'').replace(/\/$/,''),m=req.method,b=req.corpo||{};
 if(!mesmaOrigem(req))return erro(403,'Origem não permitida');

 // ---------- público
 if(rota==='info')return resp(200,{ips:[]});
 if(rota==='auth/config')return resp(200,{demo:!!cfg.demo,cadastro:!!cfg.cadastro,exigeCodigo:!!cfg.codigoCadastro,exigeAceite:!!cfg.exigeAceite,suporte:cfg.suporte||null,termosVersao:legal.TERMOS_VERSAO});

 if(rota==='auth/cadastro'&&m==='POST'){
  if(!cfg.cadastro)return erro(403,'Cadastro de novos hotéis está fechado.');
  if(cfg.exigeLegal&&!legal.empresaPronta())return erro(503,'Cadastro indisponível: os dados da empresa em legal/empresa.json ainda não foram preenchidos.');
  if(cfg.exigeAceite&&b.aceite!==true)return erro(400,'É preciso aceitar os Termos de Uso e a Política de Privacidade.');
  if(cfg.codigoCadastro&&!auth.igual(b.codigo||'',cfg.codigoCadastro))return erro(403,'Código de cadastro incorreto.');
  const hotel=String(b.hotel||'').trim(),nome=String(b.nome||'').trim(),login=norm(b.usuario),senha=String(b.senha||''),email=String(b.email||'').trim().toLowerCase();
  if(email&&!cobranca.emailOk(email))return erro(400,'E-mail inválido.');
  if(hotel.length<2||hotel.length>80)return erro(400,'Informe o nome do hotel.');
  if(nome.length<2||nome.length>80)return erro(400,'Informe o seu nome.');
  if(!loginOk(login))return erro(400,'Usuário: 3 a 40 letras minúsculas, números, ponto, hífen ou sublinhado.');
  if(senha.length<8)return erro(400,'A senha precisa de pelo menos 8 caracteres.');
  if(senha.toLowerCase()===login)return erro(400,'A senha não pode ser igual ao usuário.');
  let slug=slugar(hotel);for(let i=2;await store.hotelPorSlug(slug);i++)slug=slugar(hotel).slice(0,34)+'-'+i;
  const hid='h_'+auth.aleatorio(6),pid='p_'+auth.aleatorio(4);
  await store.criarHotel({id:hid,slug,nome:hotel,demo:false});
  await sync.gravarDocumento(store,hid,demo.docNovo(hotel,pid,nome));
  const u={hotelId:hid,id:'u_'+pid,pessoaId:pid,login,papel:'gerente',senhaHash:await auth.hashSenha(senha),ativo:true,falhas:0,bloqueadoAte:0,trocarSenha:false,email:email||null,aceiteVersao:cfg.exigeAceite?legal.TERMOS_VERSAO:null,aceiteEm:cfg.exigeAceite?Date.now():null};
  await store.criarUsuario(u);
  return resp(201,{ok:true,eu:eu(u,{slug,nome:hotel,demo:false},cfg,cobranca.situacao(cobranca.assinaturaTeste(),{demo:false}))},{cookie:await abrirSessao(store,u,req.seguro)})}

 if(rota==='auth/login'&&m==='POST'){
  const slug=norm(b.hotel),login=norm(b.usuario),senha=String(b.senha||'');
  const h=await store.hotelPorSlug(slug),u=h?await store.usuarioPorLogin(h.id,login):null;
  const falha=erro(401,'Hotel, usuário ou senha incorretos.');
  if(u&&u.bloqueadoAte>Date.now())return erro(429,'Muitas tentativas. Tente de novo em alguns minutos.');
  const certo=await auth.conferirSenha(senha,u&&u.senhaHash);
  if(!u||!certo){if(u){const f=(u.falhas||0)+1;await store.atualizarUsuario(h.id,u.id,f>=LIMITE_FALHAS?{falhas:0,bloqueadoAte:Date.now()+BLOQUEIO_MIN*60000}:{falhas:f})}return falha}
  if(u.ativo===false)return falha;
  await store.atualizarUsuario(h.id,u.id,{falhas:0,bloqueadoAte:0});
  return resp(200,{ok:true,eu:eu(u,h,cfg,await acessoDe(store,h.id,h))},{cookie:await abrirSessao(store,u,req.seguro)})}

 // ---------- recuperar senha por e-mail (público)
 if(rota==='auth/esqueci'&&m==='POST'){
  const generico=resp(200,{ok:true,mensagem:'Se os dados estiverem certos e houver e-mail cadastrado, enviamos um link para criar uma nova senha. Ele vale por 1 hora.'});
  const h=await store.hotelPorSlug(norm(b.hotel)),u=h?await store.usuarioPorLogin(h.id,norm(b.usuario)):null;
  if(!u||u.ativo===false||!u.email||!cfg.email||!cfg.email.pronto)return generico;
  if(await store.contarRedefinicoes(h.id,u.id,Date.now()-3600e3)>=3)return generico; // no máximo 3 pedidos por hora
  const t=auth.novoToken();
  await store.criarRedefinicao({hash:auth.resumo(t),hotelId:h.id,usuarioId:u.id,expira:Date.now()+3600e3,criadoEm:Date.now()});
  const link=siteUrl(req,cfg)+'/?redefinir='+t+'&hotel='+encodeURIComponent(h.slug);
  try{await cfg.email.enviar({para:u.email,assunto:'Redefinir sua senha do Hotel Task',
   texto:'Olá!\n\nRecebemos um pedido para criar uma nova senha no Hotel Task ('+(h.nome||h.slug)+').\n\nAbra o link abaixo (vale por 1 hora e só pode ser usado uma vez):\n'+link+'\n\nSe não foi você, ignore esta mensagem: sua senha atual continua valendo.',
   html:'<p>Olá!</p><p>Recebemos um pedido para criar uma nova senha no Hotel Task ('+String(h.nome||h.slug).replace(/[<>&]/g,'')+').</p><p><a href="'+link+'">Criar nova senha</a><br>O link vale por 1 hora e só pode ser usado uma vez.</p><p>Se não foi você, ignore esta mensagem: sua senha atual continua valendo.</p>'})}
  catch(e){console.error('esqueci: e-mail não enviado',e.message)}
  return generico}
 if(rota==='auth/redefinir'&&m==='POST'){
  const senha=String(b.senha||''),r=await store.redefinicaoPorHash(auth.resumo(String(b.token||'')));
  if(!r)return erro(400,'Link inválido ou vencido. Peça um novo.');
  if(senha.length<8)return erro(400,'A senha precisa de pelo menos 8 caracteres.');
  const u=await store.usuarioPorId(r.hotelId,r.usuarioId),h=await store.hotelPorId(r.hotelId);
  if(!u||u.ativo===false)return erro(400,'Link inválido ou vencido. Peça um novo.');
  await store.atualizarUsuario(r.hotelId,r.usuarioId,{senhaHash:await auth.hashSenha(senha),trocarSenha:false,falhas:0,bloqueadoAte:0});
  await store.apagarRedefinicoesDe(r.hotelId,r.usuarioId);await store.apagarSessoesDe(r.hotelId,r.usuarioId);
  return resp(200,{ok:true,hotel:h&&h.slug})}

 // ---------- aviso do Mercado Pago (vem do servidor deles, sem login)
 if(rota==='mp/webhook'&&m==='POST'){
  if(!cfg.mp||!cfg.mp.secret||!cfg.mp.token)return erro(503,'Cobrança ainda não configurada.');
  const dataId=String(req.query.get('data.id')||(b.data&&b.data.id)||'');
  if(!cobranca.validarAssinatura(cfg.mp.secret,req.headers,dataId))return erro(401,'Assinatura do aviso inválida.');
  try{await cobranca.processarEvento(store,cfg,{tipo:req.query.get('type')||b.type||'',id:dataId});return resp(200,{ok:true})}
  catch(e){console.error('mp/webhook',e.detalhe||e.message);return erro(500,'Falha ao processar o aviso.')} // 500: o Mercado Pago tenta de novo
 }

 // ---------- convidado (código do link)
 if(rota.startsWith('g/')){
  const t=req.query.get('t')||b.t,x=await store.chamadoPorToken(t);
  if(!x||!conv.ativo(x.dados))return erro(404,'Link inválido ou cancelado.');
  if(rota==='g/ver'&&m==='GET'){const e=await store.estadoRapido(x.hotelId);return resp(200,{rev:e.rev,u:x.dados.u||0})}
  if(rota==='g/dados'&&m==='GET'){
   const h=await store.hotelPorId(x.hotelId),regras=(await store.registros(x.hotelId,'regras')).filter(r=>/foto/i.test(JSON.stringify(r)));
   const e=await store.estadoRapido(x.hotelId);
   return resp(200,{rev:e.rev,...conv.visao(x.dados,{nome:(await metaHotel(store,x.hotelId))||h&&h.nome},regras,t)})}
  if((rota==='g/arquivo'||rota==='g/enviar')&&m==='POST'){const ac=await acessoDe(store,x.hotelId,await store.hotelPorId(x.hotelId));if(!ac.ok)return travado(ac)}
  if(rota==='g/arquivo'&&m==='POST'){
   const r=await receberArquivo(cfg,x.hotelId,b,{por:'convidado',chamado:x.dados.id});
   return r.erro?erro(r.status,r.erro):resp(201,{url:'/api/g/arquivo/'+r.id+'?t='+encodeURIComponent(t)})}
  if(rota.startsWith('g/arquivo/')&&m==='GET'){
   const id=rota.slice('g/arquivo/'.length);if(!ID_ARQ.test(id)||!cfg.arquivos)return erro(404,'Não encontrado');
   const f=await cfg.arquivos.ler(x.hotelId,id);
   if(!f||!(f.meta.chamado===x.dados.id||JSON.stringify(x.dados).includes(urlArq(id))))return erro(404,'Não encontrado');
   return binario(f)}
  if(rota==='g/enviar'&&m==='POST'){
   b.chamado=await conv.aceitarArquivos(b.chamado,async id=>{const mt=ID_ARQ.test(id)&&cfg.arquivos?await cfg.arquivos.meta(x.hotelId,id):null;return!!(mt&&mt.chamado===x.dados.id)});
   const r=await store.tx(x.hotelId,async tx=>{
    const o=(await tx.buscar([['chamados',x.dados.id]])).get('chamados\u0000'+x.dados.id);
    const n=o&&conv.aplicar(o,b.chamado);if(!n)return null;
    const est=await tx.estado(),rev=est.rev+1;n.u=Date.now();
    await tx.gravar([{lista:'chamados',id:n.id,dados:n,u:n.u}],rev);await tx.definir({rev});return n});
   if(!r)return erro(400,'Nada para gravar.');
   await push.avisar(store,cfg,x.hotelId,push.eventosConvidado(x.dados,r));
   const h=await store.hotelPorId(x.hotelId);
   return resp(200,{ok:true,...conv.visao(r,{nome:(await metaHotel(store,x.hotelId))||h.nome},[],t)})}
  return erro(404,'Não encontrado')}

 // ---------- precisam de login
 const c=await contexto(store,req);
 if(!c)return erro(401,'Entre para continuar.');
 const hotel=await store.hotelPorId(c.hotelId)||{slug:null,nome:'',demo:false};

 if(rota==='auth/eu'&&m==='GET')return resp(200,eu(c.usuario,hotel,cfg,await acessoDe(store,c.hotelId,hotel)));
 if(rota==='auth/logout'&&m==='POST'){await store.apagarSessao(auth.resumo(c.token));return resp(200,{ok:true},{cookie:setCookie('',req.seguro)})}
 if(rota==='auth/senha'&&m==='POST'){
  const nova=String(b.nova||'');
  if(!(await auth.conferirSenha(String(b.atual||''),c.usuario.senhaHash)))return erro(403,'Senha atual incorreta.');
  if(nova.length<8)return erro(400,'A nova senha precisa de pelo menos 8 caracteres.');
  if(nova===String(b.atual))return erro(400,'Escolha uma senha diferente da atual.');
  await store.atualizarUsuario(c.hotelId,c.usuario.id,{senhaHash:await auth.hashSenha(nova),trocarSenha:false});
  return resp(200,{ok:true})}

 if(rota==='auth/aceite'&&m==='POST'){
  if(String(b.versao||'')!==legal.TERMOS_VERSAO)return erro(409,'Os termos mudaram. Recarregue a página e leia a versão atual.');
  await store.atualizarUsuario(c.hotelId,c.usuario.id,{aceiteVersao:legal.TERMOS_VERSAO,aceiteEm:Date.now()});return resp(200,{ok:true})}

 // Exclusão da conta do hotel: apaga dados, pessoas, logins, fotos e cópias. Cancela a cobrança antes.
 if(rota==='conta/excluir'&&m==='POST'){
  if(c.papel!=='gerente')return erro(403,'Só o gerente pode fazer isso.');
  if(hotel.demo)return erro(400,'O hotel de demonstração não pode ser excluído.');
  if(!(await auth.conferirSenha(String(b.senha||''),c.usuario.senhaHash)))return erro(403,'Senha incorreta.');
  if(String(b.confirmacao||'').trim().toLowerCase()!==String(hotel.slug||'#'))return erro(400,'Digite o código do hotel para confirmar.');
  const a=await store.registro(c.hotelId,'assinatura','plano');
  if(a&&a.mpId&&a.status!=='cancelada'&&cfg.mp&&cfg.mp.token){
   try{await cobranca.cancelarNoMP(cfg,a.mpId)}catch(e){console.error('excluir conta: não cancelou a cobrança',e.detalhe||e.message);return erro(502,'Não foi possível cancelar a cobrança agora. Nada foi apagado; tente de novo em alguns minutos.')}}
  await store.registrarExclusao(c.hotelId);await store.excluirHotel(c.hotelId);
  let sobrou=false;
  for(const bk of[cfg.arquivos,cfg.backups])if(bk){try{const r=await bk.apagarTodos(c.hotelId);if(r.restante)sobrou=true}catch(e){sobrou=true;console.error('excluir conta: arquivos',e.message)}}
  if(!sobrou)await store.apagarExclusao(c.hotelId);
  return resp(200,{ok:true},{cookie:setCookie('',req.seguro)})}

 if(rota==='auth/perfil'&&m==='POST'){
  const email=String(b.email||'').trim().toLowerCase();
  if(email&&!cobranca.emailOk(email))return erro(400,'E-mail inválido.');
  await store.atualizarUsuario(c.hotelId,c.usuario.id,{email:email||null});return resp(200,{ok:true,email:email||null})}

 // ---------- avisos no celular
 if(rota==='push/chave'&&m==='GET'){if(!cfg.push||!cfg.push.publicKey)return erro(503,'Avisos no celular não estão configurados neste ambiente.');return resp(200,{chave:cfg.push.publicKey})}
 if(rota==='push/inscrever'&&m==='POST'){
  if(!cfg.push||!cfg.push.publicKey)return erro(503,'Avisos no celular não estão configurados neste ambiente.');
  if(!push.inscricaoOk(b.inscricao))return erro(400,'Inscrição inválida.');
  await store.salvarPush({endpoint:b.inscricao.endpoint,hotelId:c.hotelId,usuarioId:c.usuario.id,p256dh:b.inscricao.keys.p256dh,auth:b.inscricao.keys.auth,criadoEm:Date.now()});
  return resp(200,{ok:true})}
 if(rota==='push/cancelar'&&m==='POST'){await store.apagarPushDe(c.hotelId,c.usuario.id,typeof b.endpoint==='string'?b.endpoint:undefined);return resp(200,{ok:true})}

 // ---------- backup (só o gerente; baixar e ver a lista nunca são bloqueados)
 if(rota.startsWith('backup')){
  if(c.papel!=='gerente')return erro(403,'Só o gerente pode fazer isso.');
  const nome=id=>'hotel-task-backup-'+(hotel.slug||'hotel')+'-'+id+'.json';
  if(rota==='backup'&&m==='GET'){const d=await backup.gerar(store,c.hotelId);return resp(200,d,{arquivoNome:nome(d.geradoEm.slice(0,10))})}
  if(rota==='backup/lista'&&m==='GET')return resp(200,{copias:await backup.listar(cfg,c.hotelId)});
  if(rota==='backup/baixar'&&m==='GET'){
   const id=String(req.query.get('id')||'');if(!backup.idValido(id)||!cfg.backups)return erro(404,'Cópia não encontrada.');
   const f=await cfg.backups.ler(c.hotelId,id);return f?resp(200,JSON.parse(f.buf.toString('utf8')),{arquivoNome:nome(id)}):erro(404,'Cópia não encontrada.')}
  if(rota==='backup/restaurar'&&m==='POST'){
   const ac=await acessoDe(store,c.hotelId,hotel);if(!ac.ok)return travado(ac);
   let doc=b.documento;
   if(!doc&&b.id){if(!backup.idValido(String(b.id))||!cfg.backups)return erro(404,'Cópia não encontrada.');const f=await cfg.backups.ler(c.hotelId,String(b.id));if(!f)return erro(404,'Cópia não encontrada.');doc=JSON.parse(f.buf.toString('utf8'))}
   const v=backup.validar(doc);if(!v.ok)return erro(400,v.erro);
   if(cfg.backups)await backup.guardarAntes(store,cfg,c.hotelId).catch(e=>console.error('backup antes de restaurar',e.message)); // desfazer fica possível
   const r=await backup.restaurar(store,c.hotelId,doc);return resp(200,{ok:true,registros:r.registros})}
  return erro(404,'Não encontrado')}

 if(rota==='auth/usuarios'){
  if(c.papel!=='gerente')return erro(403,'Só o gerente pode fazer isso.');
  if(m==='GET')return resp(200,{usuarios:(await store.listarUsuarios(c.hotelId)).map(u=>({id:u.id,pessoaId:u.pessoaId,login:u.login,papel:u.papel,ativo:u.ativo!==false,trocarSenha:!!u.trocarSenha}))});
  if(m==='POST'){
   const ac=await acessoDe(store,c.hotelId,hotel);if(!ac.ok)return travado(ac);
   const pid=String(b.pessoaId||'');
   const pessoa=await store.registro(c.hotelId,'pessoas',pid);
   if(!pessoa)return erro(404,'Pessoa não encontrada na equipe.');
   const todos=await store.listarUsuarios(c.hotelId),ex=todos.find(u=>u.pessoaId===pid);
   const papel=b.papel!==undefined?String(b.papel):(ex?ex.papel:pessoa.papel);
   if(!perm.PAPEIS.includes(papel))return erro(400,'Papel inválido.');
   const senha=b.senha!==undefined&&b.senha!==''?String(b.senha):null;
   if(senha&&senha.length<8)return erro(400,'A senha precisa de pelo menos 8 caracteres.');
   const gerentesAtivos=todos.filter(u=>u.papel==='gerente'&&u.ativo!==false&&u.pessoaId!==pid).length;
   if(ex&&ex.papel==='gerente'&&gerentesAtivos===0&&(papel!=='gerente'||b.ativo===false))return erro(400,'Precisa existir pelo menos um gerente ativo.');
   if(!ex){
    const login=norm(b.login);if(!loginOk(login))return erro(400,'Usuário: 3 a 40 letras minúsculas, números, ponto, hífen ou sublinhado.');
    if(!senha)return erro(400,'Informe uma senha temporária (mínimo 8 caracteres).');
    if(todos.some(u=>u.login===login))return erro(409,'Este usuário já existe.');
    const email=String(b.email||'').trim().toLowerCase();if(email&&!cobranca.emailOk(email))return erro(400,'E-mail inválido.');
    await store.criarUsuario({hotelId:c.hotelId,id:'u_'+pid,pessoaId:pid,login,papel,senhaHash:await auth.hashSenha(senha),ativo:true,falhas:0,bloqueadoAte:0,trocarSenha:true,email:email||null})}
   else{
    const patch={papel};if(b.ativo!==undefined)patch.ativo=!!b.ativo;
    if(b.login!==undefined&&norm(b.login)!==ex.login){const l=norm(b.login);if(!loginOk(l))return erro(400,'Usuário inválido.');if(todos.some(u=>u.login===l&&u.id!==ex.id))return erro(409,'Este usuário já existe.');patch.login=l}
    if(b.email!==undefined){const email=String(b.email||'').trim().toLowerCase();if(email&&!cobranca.emailOk(email))return erro(400,'E-mail inválido.');patch.email=email||null}
    if(senha){patch.senhaHash=await auth.hashSenha(senha);patch.trocarSenha=true;patch.falhas=0;patch.bloqueadoAte=0}
    await store.atualizarUsuario(c.hotelId,ex.id,patch);
    if(senha||patch.ativo===false||papel!==ex.papel)await store.apagarSessoesDe(c.hotelId,ex.id);
    if(patch.ativo===false)await store.apagarPushDe(c.hotelId,ex.id)}
   await sync.ajustarRegistro(store,c.hotelId,'pessoas',pid,p=>p.papel===papel?null:{...p,papel});
   return resp(200,{ok:true})}}

 // ---------- fotos e notas (sempre do hotel da sessão)
 if(rota==='arquivos'&&m==='POST'){const ac=await acessoDe(store,c.hotelId,hotel);if(!ac.ok)return travado(ac);const r=await receberArquivo(cfg,c.hotelId,b,{por:c.pessoaId});return r.erro?erro(r.status,r.erro):resp(201,{url:urlArq(r.id)})}
 if(rota.startsWith('arquivo/')&&m==='GET'){const id=rota.slice(8);if(!ID_ARQ.test(id)||!cfg.arquivos)return erro(404,'Não encontrado');const f=await cfg.arquivos.ler(c.hotelId,id);return f?binario(f):erro(404,'Não encontrado')}

 // ---------- assinatura (só o gerente; sempre permitido, mesmo com o plano vencido)
 if(rota.startsWith('assinatura')){
  if(c.papel!=='gerente')return erro(403,'Só o gerente pode fazer isso.');
  const pronto=!!(cfg.mp&&cfg.mp.token);
  const ver=async()=>{const a=await store.registro(c.hotelId,'assinatura','plano'),sit=cobranca.situacao(a,hotel);
   const uso={quartos:(await store.registros(c.hotelId,'quartos')).length,pessoas:(await store.registros(c.hotelId,'pessoas')).filter(p=>p.ativo!==false).length};
   const planos=Object.fromEntries(Object.entries(cobranca.PLANOS).map(([k,p])=>[k,{nome:p.nome,preco:p.preco,quartos:p.quartos,func:p.func}]));
   return{assinatura:a,acesso:sit,uso,planos,cobrancaPronta:pronto}};
  try{
   if(rota==='assinatura'&&m==='GET')return resp(200,await ver());
   if(rota==='assinatura/criar'&&m==='POST'){const r=await cobranca.criarAssinatura(store,cfg,{hotelId:c.hotelId,hotel:{nome:hotel.nome},plano:String(b.plano||''),email:String(b.email||'').trim(),siteUrl:siteUrl(req,cfg)});return r.erro?erro(r.status,r.erro):resp(200,{url:r.url})}
   if(rota==='assinatura/atualizar'&&m==='POST'){if(pronto)await cobranca.atualizarAgora(store,cfg,c.hotelId);return resp(200,await ver())}
   if(rota==='assinatura/cancelar'&&m==='POST'){const r=await cobranca.cancelar(store,cfg,c.hotelId);return r.erro?erro(r.status,r.erro):resp(200,await ver())}
  }catch(e){if(e instanceof cobranca.ErroMP){console.error('assinatura',rota,e.detalhe||e.message);return erro(e.status,e.message)}throw e}
  return erro(404,'Não encontrado')}

 // ---------- dados do hotel (sempre o hotel da sessão)
 const ctx={papel:c.papel,pessoaId:c.pessoaId};
 if(rota==='ver'&&m==='GET')return resp(200,await sync.versao(store,c.hotelId));
 if(rota==='delta'&&m==='GET')return resp(200,await sync.diferencas(store,c.hotelId,{rev:req.query.get('since'),epoch:req.query.get('epoch')},ctx));
 if(rota==='sync'&&m==='POST'){const acesso=await acessoDe(store,c.hotelId,hotel);if(!acesso.ok)return travado(acesso);const r=await sync.sincronizar(store,c.hotelId,b,{...ctx,limites:acesso.limites});
  if(r.mudancas&&r.mudancas.length)await push.avisar(store,cfg,c.hotelId,push.eventos(r.mudancas),{exceto:c.pessoaId});
  return resp(r.status,r.corpo)}
 if(rota==='reset'&&m==='POST'){
  if(!cfg.permitirReset||c.papel!=='gerente')return erro(403,'Restaurar o exemplo está desativado neste ambiente.');
  if(!hotel.demo)return erro(403,'Só o hotel de demonstração pode ser restaurado.');
  await demo.restaurarDemo(store,c.hotelId);return resp(200,{ok:true})}
 return erro(404,'Não encontrado')}

async function metaHotel(store,hotelId){
 return store.tx(hotelId,async tx=>((await tx.estado()).meta||{}).hotel&&(await tx.estado()).meta.hotel.nome)}

module.exports={tratar};
