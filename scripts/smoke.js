#!/usr/bin/env node
// Teste de fumaça de um site publicado (deploy preview ou produção): confere banco, arquivos, login, backup, cobrança e exclusão.
//   node scripts/smoke.js https://deploy-preview-3--meusite.netlify.app --cadastrar
// --cadastrar cria um hotel de teste (precisa de CADASTRO_ABERTO=1 no site), usa, e apaga no final.
// Sem --cadastrar só faz leituras (informe --hotel, --usuario e --senha de uma conta existente).
const base=(process.argv[2]||'').replace(/\/$/,'');
const arg=n=>{const i=process.argv.indexOf('--'+n);return i>0?process.argv[i+1]:null};
const cadastrar=process.argv.includes('--cadastrar');
if(!/^https?:\/\//.test(base)){console.log('Uso: node scripts/smoke.js <endereço do site> --cadastrar\n  ou: node scripts/smoke.js <endereço> --hotel <código> --usuario <login> --senha <senha>');process.exit(2)}

let cookie='',falhas=0,passos=0;
const PNG='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
async function api(metodo,caminho,corpo,{semCookie}={}){
 const r=await fetch(base+caminho,{method:metodo,headers:{'Content-Type':'application/json',...(cookie&&!semCookie?{Cookie:cookie}:{})},body:corpo===undefined?undefined:JSON.stringify(corpo),redirect:'manual'});
 const sc=r.headers.getSetCookie?r.headers.getSetCookie():[];const novo=sc.map(x=>x.split(';')[0]).find(x=>x.startsWith('ht_s='));if(novo!==undefined)cookie=novo.length>5?novo:'';
 const tipo=r.headers.get('content-type')||'';let dados=null,bin=null;
 if(tipo.includes('json'))dados=await r.json().catch(()=>null);else bin=Buffer.from(await r.arrayBuffer());
 return{status:r.status,dados,bin,tipo}}
async function passo(nome,fn){passos++;try{const extra=await fn();console.log('  ok     '+nome+(extra?'  ('+extra+')':''))}catch(e){falhas++;console.log('  FALHOU '+nome+'\n         '+String(e.message).split('\n').join('\n         '))}}
const igual=(a,b,msg)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error((msg||'valor diferente')+': esperado '+JSON.stringify(b)+', veio '+JSON.stringify(a))};
const ve=(c,msg)=>{if(!c)throw new Error(msg)};
const sufixo=Math.random().toString(36).slice(2,7);
const D={hotel:'Hotel Teste '+sufixo,usuario:'teste'+sufixo,senha:'senhaforte-'+sufixo+'9',slug:null};

(async()=>{
 console.log('Testando '+base+(cadastrar?' (hotel de teste: '+D.hotel+')':'')+'\n');
 let cfg;
 await passo('site responde e informa a configuração',async()=>{const r=await api('GET','/api/auth/config');igual(r.status,200,'status');cfg=r.dados;return 'cadastro '+(cfg.cadastro?'aberto':'fechado')+', aceite '+(cfg.exigeAceite?'exigido':'não exigido')});
 await passo('página inicial, termos e privacidade existem',async()=>{for(const p of['/','/termos.html','/privacidade.html','/sw.js','/manifest.json']){const r=await fetch(base+p);ve(r.ok,p+' respondeu '+r.status)}});

 if(cadastrar){
  await passo('criar hotel de teste',async()=>{const r=await api('POST','/api/auth/cadastro',{hotel:D.hotel,nome:'Teste Automático',email:'teste@exemplo.com',usuario:D.usuario,senha:D.senha,aceite:true});
   if(r.status!==201)throw new Error('status '+r.status+' '+JSON.stringify(r.dados)+(r.status===403?'\n         (o site precisa de CADASTRO_ABERTO=1)':r.status===503?'\n         (preencha legal/empresa.json ou use PERMITIR_SEM_DADOS_LEGAIS=1 no preview)':''));D.slug=r.dados.eu.hotel.slug;return D.slug});
  if(!D.slug){console.log('\nSem hotel de teste não dá para continuar.');process.exit(1)}
 }else{
  D.slug=arg('hotel');D.usuario=arg('usuario');D.senha=arg('senha');
  await passo('entrar com a conta informada',async()=>{ve(D.slug&&D.usuario&&D.senha,'informe --hotel, --usuario e --senha');const r=await api('POST','/api/auth/login',{hotel:D.slug,usuario:D.usuario,senha:D.senha});igual(r.status,200,'status do login')})}

 let eu;
 await passo('sessão ativa e plano em teste',async()=>{const r=await api('GET','/api/auth/eu');igual(r.status,200,'status');eu=r.dados;if(cadastrar)igual(eu.acesso.estado,'teste','estado do plano');return 'perfil '+eu.papel+', plano '+eu.acesso.estado});
 await passo('assinatura: planos e preços vêm do servidor',async()=>{const r=await api('GET','/api/assinatura');igual(r.status,200,'status');ve(r.dados.planos.essencial.preco>0,'sem preço');return 'cobrança '+(r.dados.cobrancaPronta?'configurada':'NÃO configurada (falta MP_ACCESS_TOKEN)')});
 await passo('aviso do Mercado Pago sem assinatura válida é recusado',async()=>{const r=await api('POST','/api/mp/webhook?data.id=123&type=subscription_preapproval',{type:'subscription_preapproval',data:{id:'123'}},{semCookie:true});ve(r.status===401||r.status===503,'deveria recusar (401) ou avisar que não está configurado (503), veio '+r.status);return 'status '+r.status});
 await passo('avisos no celular: chave pública',async()=>{const r=await api('GET','/api/push/chave');ve(r.status===200||r.status===503,'status '+r.status);return r.status===200?'configurado':'não configurado (faltam VAPID_*)'});

 if(cadastrar){
  const pessoa={id:'p_smoke',nome:'Pessoa Teste',papel:'funcionario',titulo:'Camareira',u:Date.now()};
  await passo('banco: gravar e ler registros (inclusive acentos)',async()=>{
   const s=await api('POST','/api/sync',{rev:0,changes:{pessoas:[pessoa],estoque:[{id:'e_smoke',nome:'Lâmpada de teste ção',b:{qtd:10,lav:0,dan:0,per:0},u:Date.now()}],movs:[{id:'m_smoke',item:'e_smoke',tipo:'baixa',qtd:2,d:{qtd:-2},u:Date.now()}]}});igual(s.status,200,'status do sync');
   const d=await api('GET','/api/delta?since=0');ve(d.dados.changes.estoque.some(e=>e.nome==='Lâmpada de teste ção'),'registro não voltou do banco');ve(d.dados.changes.movs.length===1,'movimentação não voltou');return 'rev '+d.dados.rev});
  await passo('banco: reenviar igual não muda a versão; mudar um registro só devolve esse',async()=>{
   const a=await api('GET','/api/ver');const rep=await api('POST','/api/sync',{rev:a.dados.rev,changes:{movs:[{id:'m_smoke',item:'e_smoke',tipo:'baixa',qtd:2,d:{qtd:-2},u:(await api('GET','/api/delta?since=0')).dados.changes.movs[0].u}]}});igual((await api('GET','/api/ver')).dados.rev,a.dados.rev,'versão mudou sem necessidade');
   await api('POST','/api/sync',{rev:a.dados.rev,changes:{estoque:[{id:'e_smoke',nome:'Lâmpada renomeada',b:{qtd:10,lav:0,dan:0,per:0},u:Date.now()+5}]}});
   const d=await api('GET','/api/delta?since='+a.dados.rev);igual(Object.values(d.dados.changes).flat().length,1,'registros devolvidos')});
  await passo('banco: dois envios ao mesmo tempo não perdem nada',async()=>{
   await Promise.all([0,1,2,3,4,5].map(i=>api('POST','/api/sync',{rev:0,changes:{despesas:[{id:'d_smoke'+i,valor:i,u:Date.now()}]}})));
   const d=await api('GET','/api/delta?since=0');igual(d.dados.changes.despesas.length,6,'despesas gravadas')});
  await passo('arquivos: enviar uma foto e baixar igual (Netlify Blobs)',async()=>{
   const up=await api('POST','/api/arquivos',{tipo:'image/png',b64:PNG});igual(up.status,201,'status do envio');
   const dn=await api('GET',up.dados.url);igual(dn.status,200,'status do download');ve(dn.bin&&dn.bin.toString('base64')===PNG,'o arquivo baixado é diferente do enviado');
   const semLogin=await api('GET',up.dados.url,undefined,{semCookie:true});igual(semLogin.status,401,'sem login deveria ser 401')});
  await passo('acessos: criar login de funcionário, entrar, senha errada, sair',async()=>{
   const c=await api('POST','/api/auth/usuarios',{pessoaId:'p_smoke',login:'func'+sufixo,senha:'temporaria-'+sufixo,papel:'funcionario'});igual(c.status,200,'criar usuário '+JSON.stringify(c.dados));
   const gerente=cookie;cookie='';
   const ruim=await api('POST','/api/auth/login',{hotel:D.slug,usuario:'func'+sufixo,senha:'errada1234'});igual(ruim.status,401,'senha errada');
   const bom=await api('POST','/api/auth/login',{hotel:D.slug,usuario:'func'+sufixo,senha:'temporaria-'+sufixo});igual(bom.status,200,'login do funcionário');
   const fun=await api('GET','/api/delta?since=0');ve(!JSON.stringify(fun.dados.changes.pessoas||[]).includes('"salario"'),'funcionário não deveria ver salários');igual((fun.dados.changes.despesas||[]).length,0,'funcionário não deve ver despesas');
   await api('POST','/api/auth/logout',{});igual((await api('GET','/api/ver')).status,401,'depois de sair');cookie=gerente});
  await passo('recuperar senha: resposta é a mesma para qualquer usuário',async()=>{const a=await api('POST','/api/auth/esqueci',{hotel:D.slug,usuario:D.usuario}),b=await api('POST','/api/auth/esqueci',{hotel:D.slug,usuario:'naoexiste'});igual(a.status,200);igual(a.dados,b.dados,'respostas diferentes revelam quem existe')});
  await passo('convidado: link abre só o chamado (consulta pelo código no banco)',async()=>{
   const tok='tok'+sufixo+'abcd';await api('POST','/api/sync',{rev:0,changes:{chamados:[{id:'c_smoke',autor:'p_smoke',local:'Apto 1',problema:'Teste',status:'aberto',msgs:[],hist:[],convite:{token:tok,nome:'Zé',contato:'11999990000',fase:'visualizacao',validade:new Date(Date.now()+864e5).toISOString()},u:Date.now()}]}});
   const g=await api('GET','/api/g/dados?t='+tok,undefined,{semCookie:true});igual(g.status,200,'status');ve(!JSON.stringify(g.dados).includes('11999990000'),'o contato do convidado não deveria voltar para ele');ve(!JSON.stringify(g.dados).includes('p_smoke'),'não deveria mostrar quem abriu o chamado')});
  await passo('backup: gerar, guardar, listar e restaurar',async()=>{
   const b=await api('GET','/api/backup');igual(b.status,200,'gerar');ve(b.dados.listas.estoque.length===1,'backup sem o estoque');
   await api('POST','/api/sync',{rev:0,changes:{despesas:[{id:'d_depois',valor:99,u:Date.now()+9}]}});
   const r=await api('POST','/api/backup/restaurar',{documento:b.dados});igual(r.status,200,'restaurar '+JSON.stringify(r.dados));
   const d=await api('GET','/api/delta?since=0');ve(!(d.dados.changes.despesas||[]).some(x=>x.id==='d_depois'),'a despesa criada depois do backup deveria ter sumido');ve(d.dados.changes.estoque.length===1,'estoque voltou');
   const l=await api('GET','/api/backup/lista');ve(l.dados.copias.some(c=>c.antesDeRestaurar),'faltou a cópia "antes de restaurar" (Netlify Blobs)');return l.dados.copias.length+' cópia(s) listada(s)'});
  await passo('excluir o hotel de teste (apaga dados, arquivos e cópias)',async()=>{
   const r=await api('POST','/api/conta/excluir',{senha:D.senha,confirmacao:D.slug});igual(r.status,200,'status '+JSON.stringify(r.dados));
   igual((await api('POST','/api/auth/login',{hotel:D.slug,usuario:D.usuario,senha:D.senha})).status,401,'depois de excluir o login deveria falhar')});
 }
 console.log('\n'+(falhas?falhas+' de '+passos+' verificações FALHARAM.':'Tudo certo: '+passos+' verificações passaram.'));
 process.exit(falhas?1:0);
})().catch(e=>{console.log('Erro inesperado:',e.message);process.exit(1)});
