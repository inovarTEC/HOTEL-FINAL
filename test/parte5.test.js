// Parte 5: recuperar senha por e-mail, avisos no celular (push) e backup.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const rotas=require('../netlify/lib/rotas.js'),arq=require('../netlify/lib/store-arquivo.js'),disco=require('../netlify/lib/arquivos-disco.js'),auth=require('../netlify/lib/auth.js'),email=require('../netlify/lib/email.js'),push=require('../netlify/lib/push.js'),backup=require('../netlify/lib/backup.js');
let ok=0;const t=async(n,fn)=>{try{await fn();ok++;console.log('  ok  '+n)}catch(e){console.log('FALHOU '+n+'\n'+e.stack);process.exitCode=1}};
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'h5-'));
const mk=()=>{const d=tmp(),enviados=[],avisos=[];
 const E={dir:d,enviados,avisos,s:arq.criar(path.join(d,'db.json')),cfg:{demo:false,cadastro:true,permitirReset:false,siteUrl:'https://hotel.test',
  arquivos:disco.criar(path.join(d,'a')),backups:disco.criar(path.join(d,'b')),
  email:{pronto:true,enviar:async m=>{enviados.push(m)}},
  push:{publicKey:'CHAVE-PUBLICA',enviar:async(sub,payload)=>{avisos.push({endpoint:sub.endpoint,...JSON.parse(payload)});if(E.pushFalha)throw Object.assign(new Error('x'),{statusCode:E.pushFalha})}}}};return E};
const chamar=async(E,m,p,corpo,cookie)=>{const u=new URL('http://x'+p),h={host:'hotel.test'};if(cookie)h.cookie=cookie;const r=await rotas.tratar(E.s,{method:m,path:u.pathname,query:u.searchParams,headers:h,corpo,seguro:true},E.cfg);r.c=r.cookie?r.cookie.split(';')[0]:cookie;return r};
const hotel=async(E,extra={})=>{const r=await chamar(E,'POST','/api/auth/cadastro',{hotel:'Hotel Sol',nome:'Dono',usuario:'dono',senha:'senhaforte1',email:'dono@hotel.com',...extra});return{...r,slug:r.corpo.eu&&r.corpo.eu.hotel.slug,hid:(await E.s.hotelPorSlug('hotel-sol')||{}).id}};
const login=(E,u,s='temporaria1',h='hotel-sol')=>chamar(E,'POST','/api/auth/login',{hotel:h,usuario:u,senha:s});
const equipe=async(E,g)=>{
 const pessoas=[['maria','funcionario'],['carlos','profissional'],['lucia','supervisor'],['bia','recepcao']].map(([n,p])=>({id:'p_'+n,nome:n,papel:p,u:2}));
 await chamar(E,'POST','/api/sync',{rev:0,changes:{pessoas}},g.c);const ck={gerente:g.c};
 for(const[n,p]of[['maria','funcionario'],['carlos','profissional'],['lucia','supervisor'],['bia','recepcao']]){await chamar(E,'POST','/api/auth/usuarios',{pessoaId:'p_'+n,login:n,senha:'temporaria1',papel:p},g.c);ck[n]=(await login(E,n)).c}return ck};
const sub=(n)=>({endpoint:'https://push.exemplo.com/envio/'+n+'x'.repeat(20),keys:{p256dh:'BPchave'+n,auth:'auth'+n}});
const inscrever=async(E,cookie,n)=>chamar(E,'POST','/api/push/inscrever',{inscricao:sub(n)},cookie);
const fsLer=async E=>{await new Promise(r=>setTimeout(r,200));return fs.readFileSync(path.join(E.dir,'db.json'),'utf8')};
const tokenDoEmail=m=>/redefinir=([A-Za-z0-9_-]+)/.exec(m.texto)[1];

(async()=>{
// ---------------- recuperar senha
await t('esqueci a senha: manda e-mail com link de uso único; resposta é a mesma para qualquer usuário',async()=>{
 const E=mk(),g=await hotel(E);
 const a=await chamar(E,'POST','/api/auth/esqueci',{hotel:'hotel-sol',usuario:'dono'}),b=await chamar(E,'POST','/api/auth/esqueci',{hotel:'hotel-sol',usuario:'naoexiste'}),c=await chamar(E,'POST','/api/auth/esqueci',{hotel:'nenhum',usuario:'dono'});
 assert.deepEqual(a.corpo,b.corpo);assert.deepEqual(a.corpo,c.corpo);assert.equal(E.enviados.length,1);
 const m=E.enviados[0];assert.equal(m.para,'dono@hotel.com');assert.match(m.texto,/https:\/\/hotel\.test\/\?redefinir=[A-Za-z0-9_-]+&hotel=hotel-sol/);assert.match(m.texto,/1 hora/)});

await t('redefinir: troca a senha, derruba sessões, serve uma vez e o código não fica guardado em texto',async()=>{
 const E=mk(),g=await hotel(E);await chamar(E,'POST','/api/auth/esqueci',{hotel:'hotel-sol',usuario:'dono'});
 const tk=tokenDoEmail(E.enviados[0]);
 const guardado=await fsLer(E);assert.ok(guardado.length>100);assert.equal(guardado.includes(tk),false);
 assert.equal((await chamar(E,'POST','/api/auth/redefinir',{token:tk,senha:'curta'})).status,400);
 const r=await chamar(E,'POST','/api/auth/redefinir',{token:tk,senha:'novasenha99'});assert.equal(r.status,200);assert.equal(r.corpo.hotel,'hotel-sol');
 assert.equal((await chamar(E,'GET','/api/ver',null,g.c)).status,401);
 assert.equal((await login(E,'dono','senhaforte1','hotel-sol')).status,401);assert.equal((await login(E,'dono','novasenha99','hotel-sol')).status,200);
 assert.equal((await chamar(E,'POST','/api/auth/redefinir',{token:tk,senha:'outrasenha1'})).status,400);
 assert.equal((await chamar(E,'POST','/api/auth/redefinir',{token:'inventado',senha:'novasenha99'})).status,400)});

await t('redefinir também destrava usuário bloqueado por tentativas',async()=>{
 const E=mk(),g=await hotel(E);for(let i=0;i<5;i++)await login(E,'dono','errada1234','hotel-sol');
 assert.equal((await login(E,'dono','senhaforte1','hotel-sol')).status,429);
 await chamar(E,'POST','/api/auth/esqueci',{hotel:'hotel-sol',usuario:'dono'});
 await chamar(E,'POST','/api/auth/redefinir',{token:tokenDoEmail(E.enviados[0]),senha:'novasenha99'});
 assert.equal((await login(E,'dono','novasenha99','hotel-sol')).status,200)});

await t('no máximo 3 pedidos por hora; sem e-mail cadastrado ou sem serviço de e-mail, nada é enviado',async()=>{
 const E=mk(),g=await hotel(E);for(let i=0;i<5;i++)await chamar(E,'POST','/api/auth/esqueci',{hotel:'hotel-sol',usuario:'dono'});assert.equal(E.enviados.length,3);
 const E2=mk(),g2=await hotel(E2,{email:''});await chamar(E2,'POST','/api/auth/esqueci',{hotel:'hotel-sol',usuario:'dono'});assert.equal(E2.enviados.length,0);
 const E3=mk();E3.cfg.email=null;await hotel(E3);assert.equal((await chamar(E3,'POST','/api/auth/esqueci',{hotel:'hotel-sol',usuario:'dono'})).status,200)});

await t('e-mail: gerente cadastra o do funcionário; cada um muda o próprio; e-mail inválido é recusado',async()=>{
 const E=mk(),g=await hotel(E),ck=await equipe(E,g);
 assert.equal((await chamar(E,'POST','/api/auth/perfil',{email:'sem-arroba'},ck.maria)).status,400);
 assert.equal((await chamar(E,'POST','/api/auth/perfil',{email:'Maria@Hotel.com'},ck.maria)).status,200);
 await chamar(E,'POST','/api/auth/esqueci',{hotel:'hotel-sol',usuario:'maria'});assert.equal(E.enviados.at(-1).para,'maria@hotel.com');
 assert.equal((await chamar(E,'POST','/api/auth/usuarios',{pessoaId:'p_carlos',email:'carlos@hotel.com'},g.c)).status,200);
 await chamar(E,'POST','/api/auth/esqueci',{hotel:'hotel-sol',usuario:'carlos'});assert.equal(E.enviados.at(-1).para,'carlos@hotel.com');
 assert.equal((await chamar(E,'GET','/api/auth/eu',null,ck.maria)).corpo.email,'maria@hotel.com');
 assert.equal((await chamar(E,'POST','/api/auth/cadastro',{hotel:'Outro',nome:'X',usuario:'xx1',senha:'senhaforte1',email:'ruim'})).status,400)});

await t('serviço de e-mail (Resend): monta o pedido certo e falha com mensagem clara',async()=>{
 let visto=null;const ok1=email.criar({chave:'re_abc',de:'Hotel Task <nao-responda@hotel.test>',fetch:async(u,o)=>{visto={u,o};return{ok:true,status:200}}});
 await ok1.enviar({para:'a@b.com',assunto:'Oi',texto:'t',html:'<p>t</p>'});
 assert.equal(visto.u,'https://api.resend.com/emails');assert.equal(visto.o.headers.Authorization,'Bearer re_abc');const c=JSON.parse(visto.o.body);assert.deepEqual([c.from,c.to,c.subject],['Hotel Task <nao-responda@hotel.test>',['a@b.com'],'Oi']);
 const ruim=email.criar({chave:'re_abc',de:'x@y.com',fetch:async()=>({ok:false,status:403})});await assert.rejects(ruim.enviar({para:'a@b.com',assunto:'x',texto:'x'}),/403/);
 assert.equal(email.criar({chave:'',de:''}).pronto,false)});

// ---------------- avisos no celular
await t('push: sem configuração a rota avisa; inscrição inválida é recusada; só quem está logado inscreve',async()=>{
 const E=mk(),g=await hotel(E);
 assert.equal((await chamar(E,'GET','/api/push/chave',null,g.c)).corpo.chave,'CHAVE-PUBLICA');
 assert.equal((await chamar(E,'POST','/api/push/inscrever',{inscricao:sub(1)})).status,401);
 for(const ruim of[null,{},{endpoint:'http://inseguro.com/x'.padEnd(40,'y'),keys:{p256dh:'a',auth:'b'}},{endpoint:'https://x.com/'+'y'.repeat(30)},{endpoint:'https://x.com/'+'y'.repeat(600),keys:{p256dh:'a',auth:'b'}}])
  assert.equal((await chamar(E,'POST','/api/push/inscrever',{inscricao:ruim},g.c)).status,400);
 const E2=mk();E2.cfg.push=undefined;const g2=await hotel(E2);assert.equal((await chamar(E2,'GET','/api/push/chave',null,g2.c)).status,503);assert.equal(g2.corpo.eu.recursos.push,false)});

await t('push: problema novo avisa gerente e supervisor, não quem abriu nem os outros',async()=>{
 const E=mk(),g=await hotel(E),ck=await equipe(E,g);
 for(const[n,c]of Object.entries(ck))await inscrever(E,c,n);
 const r=await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[{id:'c1',autor:'p_maria',local:'Apto 101',problema:'Lâmpada queimada',prio:3,status:'aberto',msgs:[],hist:[],u:5}]}},ck.maria);
 assert.equal(r.status,200);const para=E.avisos.map(a=>a.endpoint.split('/').pop().replace(/x+$/,'')).sort();
 assert.deepEqual(para,['gerente','lucia']);assert.equal(E.avisos[0].titulo,'Novo problema');assert.match(E.avisos[0].texto,/Apto 101 · Lâmpada queimada/)});

await t('push: urgente, atribuição, aprovação e resolvido chegam às pessoas certas',async()=>{
 const E=mk(),g=await hotel(E),ck=await equipe(E,g);for(const[n,c]of Object.entries(ck))await inscrever(E,c,n);
 const quem=()=>E.avisos.map(a=>a.endpoint.split('/').pop().replace(/x+$/,'')+':'+a.titulo).sort();
 await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[{id:'c1',autor:'p_bia',local:'Apto 2',problema:'Vazamento',prio:1,status:'aberto',msgs:[],hist:[],u:5}]}},ck.bia);
 assert.deepEqual(quem(),['gerente:Problema urgente','lucia:Problema urgente']);E.avisos.length=0;
 await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[{id:'c1',autor:'p_bia',local:'Apto 2',problema:'Vazamento',prio:1,status:'atribuido',responsavel:'p_carlos',msgs:[],hist:[],u:9}]}},ck.lucia);
 assert.deepEqual(quem(),['carlos:Chamado atribuído a você']);E.avisos.length=0;
 await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[{id:'c1',autor:'p_bia',local:'Apto 2',problema:'Vazamento',prio:1,status:'aprovacao',responsavel:'p_carlos',msgs:[],hist:[],u:12}]}},ck.carlos);
 assert.deepEqual(quem(),['gerente:Serviço aguardando aprovação','lucia:Serviço aguardando aprovação']);E.avisos.length=0;
 await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[{id:'c1',autor:'p_bia',local:'Apto 2',problema:'Vazamento',prio:1,status:'concluido',responsavel:'p_carlos',msgs:[],hist:[],u:15}]}},ck.gerente);
 assert.deepEqual(quem(),['bia:Problema resolvido'])});

await t('push: limpeza atribuída, pronta para inspeção e com correção',async()=>{
 const E=mk(),g=await hotel(E),ck=await equipe(E,g);for(const[n,c]of Object.entries(ck))await inscrever(E,c,n);
 const quem=()=>E.avisos.map(a=>a.endpoint.split('/').pop().replace(/x+$/,'')+':'+a.titulo).sort();
 await chamar(E,'POST','/api/sync',{rev:0,changes:{limpezas:[{id:'l1',quarto:'Apto 102',tipo:'checkout',resp:'p_maria',status:'pendente',hist:[],u:5}]}},ck.lucia);assert.deepEqual(quem(),['maria:Nova limpeza para você']);E.avisos.length=0;
 await chamar(E,'POST','/api/sync',{rev:0,changes:{limpezas:[{id:'l1',quarto:'Apto 102',tipo:'checkout',resp:'p_maria',status:'inspecao',hist:[],u:9}]}},ck.maria);assert.deepEqual(quem(),['gerente:Limpeza pronta para inspeção','lucia:Limpeza pronta para inspeção']);E.avisos.length=0;
 await chamar(E,'POST','/api/sync',{rev:0,changes:{limpezas:[{id:'l1',quarto:'Apto 102',tipo:'checkout',resp:'p_maria',status:'correcao',hist:[],u:12}]}},ck.lucia);assert.deepEqual(quem(),['maria:Limpeza precisa de correção'])});

await t('push: aparelho expirado (410) é removido; falha no envio não atrapalha a gravação',async()=>{
 const E=mk(),g=await hotel(E),ck=await equipe(E,g);await inscrever(E,ck.gerente,'gerente');
 E.pushFalha=410;let r=await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[{id:'c1',autor:'p_maria',local:'1',status:'aberto',msgs:[],hist:[],u:5}]}},ck.maria);
 assert.equal(r.status,200);assert.equal((await E.s.listarPush(g.hid,['u_'+(await E.s.listarUsuarios(g.hid)).find(u=>u.login==='dono').pessoaId.replace(/^u_/,'')])).length,0);
 await inscrever(E,ck.gerente,'gerente');E.pushFalha=500;
 r=await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[{id:'c2',autor:'p_maria',local:'2',status:'aberto',msgs:[],hist:[],u:5}]}},ck.maria);assert.equal(r.status,200);
 assert.ok((await chamar(E,'GET','/api/delta?since=0',null,ck.gerente)).corpo.changes.chamados.some(c=>c.id==='c2'))});

await t('push: desativar o login apaga os aparelhos; cancelar apaga só o pedido; envio igual sem mudança não avisa',async()=>{
 const E=mk(),g=await hotel(E),ck=await equipe(E,g);await inscrever(E,ck.maria,'a');await inscrever(E,ck.maria,'b');
 const uid=(await E.s.listarUsuarios(g.hid)).find(u=>u.login==='maria').id;
 assert.equal((await E.s.listarPush(g.hid,[uid])).length,2);
 await chamar(E,'POST','/api/push/cancelar',{endpoint:sub('a').endpoint},ck.maria);assert.equal((await E.s.listarPush(g.hid,[uid])).length,1);
 await chamar(E,'POST','/api/auth/usuarios',{pessoaId:'p_maria',ativo:false},g.c);assert.equal((await E.s.listarPush(g.hid,[uid])).length,0);
 const E2=mk(),g2=await hotel(E2),ck2=await equipe(E2,g2);await inscrever(E2,ck2.gerente,'gerente');
 const c={id:'c1',autor:'p_maria',local:'1',status:'aberto',msgs:[],hist:[],u:5};
 await chamar(E2,'POST','/api/sync',{rev:0,changes:{chamados:[c]}},ck2.maria);const n=E2.avisos.length;
 await chamar(E2,'POST','/api/sync',{rev:0,changes:{chamados:[c]}},ck2.maria);assert.equal(E2.avisos.length,n)});

await t('push: convidado interessado/pergunta/concluiu avisa a gestão',async()=>{
 const E=mk(),g=await hotel(E),ck=await equipe(E,g);await inscrever(E,ck.gerente,'gerente');await inscrever(E,ck.carlos,'carlos');
 const c={id:'cv1',autor:'p_maria',local:'Apto 3',problema:'Tomada',status:'aberto',msgs:[],hist:[],convite:{token:'tok123abcd',nome:'Zé',fase:'visualizacao',validade:new Date(Date.now()+864e5).toISOString()},u:5};
 await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[c]}},ck.gerente);E.avisos.length=0;
 await chamar(E,'POST','/api/g/enviar',{t:'tok123abcd',chamado:{...c,convite:{...c.convite,interesse:'sim'}}});
 assert.deepEqual(E.avisos.map(a=>a.titulo),['Resposta do convidado']);assert.match(E.avisos[0].texto,/Zé · Apto 3/)});

await t('push: texto curto e sem quebra de linha (aparece na tela bloqueada)',()=>{
 const ev=push.eventos([{lista:'chamados',id:'c',antes:null,depois:{id:'c',local:'Apto\n101',problema:'x'.repeat(300),autor:'a',prio:3}}]);
 assert.ok(ev[0].texto.length<=115);assert.equal(/\n/.test(ev[0].texto),false)});

// ---------------- backup
const dadosDoHotel=async(E,g)=>{await chamar(E,'POST','/api/sync',{rev:0,changes:{estoque:[{id:'e1',nome:'Lâmpada',b:{qtd:10,lav:0,dan:0,per:0},u:5}],movs:[{id:'m1',item:'e1',tipo:'baixa',qtd:2,d:{qtd:-2},u:5}],despesas:[{id:'d1',valor:100,u:5}]}},g.c)};
await t('backup: só o gerente; arquivo traz os dados, sem plano nem senhas',async()=>{
 const E=mk(),g=await hotel(E),ck=await equipe(E,g);await dadosDoHotel(E,g);
 for(const[m,p]of[['GET','/api/backup'],['GET','/api/backup/lista'],['POST','/api/backup/restaurar']])assert.equal((await chamar(E,m,p,{},ck.maria)).status,403,p);
 const r=await chamar(E,'GET','/api/backup',null,g.c);assert.equal(r.status,200);assert.match(r.arquivoNome,/^hotel-task-backup-hotel-sol-\d{4}-\d{2}-\d{2}\.json$/);
 assert.equal(r.corpo.programa,'hotel-task');assert.equal(r.corpo.listas.estoque.length,1);assert.equal(r.corpo.listas.despesas[0].valor,100);assert.equal(r.corpo.listas.assinatura,undefined);
 const txt=JSON.stringify(r.corpo);assert.equal(/senha|scrypt|hash/i.test(txt.replace(/"aviso":"[^"]*"/,'')),false)});

await t('restaurar: volta ao estado do backup, mantém plano e logins, avisa os aparelhos (época nova) e deixa cópia para desfazer',async()=>{
 const E=mk(),g=await hotel(E),ck=await equipe(E,g);await dadosDoHotel(E,g);
 const bk=(await chamar(E,'GET','/api/backup',null,g.c)).corpo;
 await chamar(E,'POST','/api/sync',{rev:0,changes:{despesas:[{id:'d1',valor:999,u:50},{id:'d2',valor:5,u:50}],estoque:[{id:'e9',nome:'Lixo',b:{qtd:1},u:50}]}},g.c);
 const antes=await E.s.estadoRapido(g.hid);const assinAntes=await E.s.registro(g.hid,'assinatura','plano');
 const r=await chamar(E,'POST','/api/backup/restaurar',{documento:bk},g.c);assert.equal(r.status,200);
 const d=(await chamar(E,'GET','/api/delta?since=0',null,g.c)).corpo.changes;
 assert.equal(d.despesas.length,1);assert.equal(d.despesas[0].valor,100);assert.deepEqual(d.estoque.map(e=>e.id),['e1']);
 assert.deepEqual(await E.s.registro(g.hid,'assinatura','plano'),assinAntes);
 assert.notEqual((await E.s.estadoRapido(g.hid)).epoch,antes.epoch);
 assert.equal((await login(E,'maria')).status,200); // logins continuam valendo
 assert.ok(d.pessoas.some(p=>p.id==='p_maria'),'a pessoa que tem login não some, mesmo que o backup seja antigo');
 const lista=(await chamar(E,'GET','/api/backup/lista',null,g.c)).corpo.copias;assert.ok(lista.some(c=>c.antesDeRestaurar));
 // desfazer: restaurar a cópia "antes"
 const idAntes=lista.find(c=>c.antesDeRestaurar).id;assert.equal((await chamar(E,'POST','/api/backup/restaurar',{id:idAntes},g.c)).status,200);
 const d2=(await chamar(E,'GET','/api/delta?since=0',null,g.c)).corpo.changes;assert.equal(d2.despesas.length,2);assert.equal(d2.despesas.find(x=>x.id==='d1').valor,999)});

await t('restaurar: arquivo errado, de outro programa ou com lista estranha é recusado e nada muda',async()=>{
 const E=mk(),g=await hotel(E);await dadosDoHotel(E,g);const antes=(await chamar(E,'GET','/api/delta?since=0',null,g.c)).corpo;
 for(const ruim of[null,{},{programa:'outro',versao:1,listas:{}},{programa:'hotel-task',versao:2,listas:{}},{programa:'hotel-task',versao:1,listas:{usuarios:[{id:'x'}]}},{programa:'hotel-task',versao:1,listas:{assinatura:[{id:'plano',plano:'premium'}]}},{programa:'hotel-task',versao:1,listas:{estoque:[{nome:'sem id'}]}},{programa:'hotel-task',versao:1,listas:{estoque:'nao-lista'}}])
  assert.equal((await chamar(E,'POST','/api/backup/restaurar',{documento:ruim},g.c)).status,400);
 assert.equal((await chamar(E,'POST','/api/backup/restaurar',{id:'../../etc/passwd'},g.c)).status,404);
 assert.deepEqual((await chamar(E,'GET','/api/delta?since=0',null,g.c)).corpo.changes.estoque,antes.changes.estoque)});

await t('backup diário: uma cópia por dia, guarda só as 14 últimas, ignora demonstração e pode ser baixada',async()=>{
 const E=mk(),g=await hotel(E);await dadosDoHotel(E,g);
 const dia=n=>Date.UTC(2026,7,1)+n*864e5+12*3600e3;
 for(let i=0;i<20;i++)await backup.diario(E.s,E.cfg,dia(i));
 const lista=(await chamar(E,'GET','/api/backup/lista',null,g.c)).corpo.copias;
 assert.equal(lista.length,14);assert.equal(lista[0].id,'2026-08-20');assert.equal(lista.at(-1).id,'2026-08-07');
 const bx=await chamar(E,'GET','/api/backup/baixar?id=2026-08-20',null,g.c);assert.equal(bx.status,200);assert.equal(bx.corpo.listas.estoque.length,1);assert.match(bx.arquivoNome,/2026-08-20/);
 assert.equal((await chamar(E,'GET','/api/backup/baixar?id=../x',null,g.c)).status,404);assert.equal((await chamar(E,'GET','/api/backup/baixar?id=1999-01-01',null,g.c)).status,404);
 await E.s.criarHotel({id:'demo1',slug:'demo',nome:'Demo',demo:true});const r=await backup.diario(E.s,E.cfg,dia(30));assert.equal(r.hoteis,1)});

await t('plano vencido: baixar backup continua liberado; restaurar não',async()=>{
 const E=mk(),g=await hotel(E);await dadosDoHotel(E,g);const bk=(await chamar(E,'GET','/api/backup',null,g.c)).corpo;
 await E.s.tx(g.hid,async tx=>{const a=(await tx.buscar([['assinatura','plano']])).get('assinatura\u0000plano');const est=await tx.estado();await tx.gravar([{lista:'assinatura',id:'plano',dados:{...a,status:'ativa',ate:'2020-01-01',venc:'2020-01-01'},u:Date.now()}],est.rev+1);await tx.definir({rev:est.rev+1})});
 assert.equal((await chamar(E,'GET','/api/backup',null,g.c)).status,200);assert.equal((await chamar(E,'POST','/api/backup/restaurar',{documento:bk},g.c)).status,402)});

console.log('\n'+ok+' testes da parte 5 passaram');
})();
