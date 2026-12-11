// Parte 6: aceite dos termos, textos legais, exclusão de conta e arquivos do app.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const rotas=require('../netlify/lib/rotas.js'),arq=require('../netlify/lib/store-arquivo.js'),disco=require('../netlify/lib/arquivos-disco.js'),legal=require('../netlify/lib/legal.js'),cob=require('../netlify/lib/cobranca.js'),demo=require('../netlify/lib/demo.js'),backup=require('../netlify/lib/backup.js');
const raiz=path.join(__dirname,'..');
let ok=0;const t=async(n,fn)=>{try{await fn();ok++;console.log('  ok  '+n)}catch(e){console.log('FALHOU '+n+'\n'+e.stack);process.exitCode=1}};
const mk=(extra={})=>{const d=tmp();const E={dir:d,s:arq.criar(path.join(d,'db.json')),cfg:{demo:false,cadastro:true,permitirReset:false,arquivos:disco.criar(path.join(d,'a')),backups:disco.criar(path.join(d,'b')),...extra}};return E};
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'h6-'));
const chamar=async(E,m,p,corpo,cookie)=>{const u=new URL('http://x'+p),h={host:'hotel.test'};if(cookie)h.cookie=cookie;const r=await rotas.tratar(E.s,{method:m,path:u.pathname,query:u.searchParams,headers:h,corpo,seguro:true},E.cfg);r.c=r.cookie?r.cookie.split(';')[0]:cookie;return r};
const hotel=async(E,nome='Hotel Sol',extra={})=>{const r=await chamar(E,'POST','/api/auth/cadastro',{hotel:nome,nome:'Dono',usuario:'dono',senha:'senhaforte1',email:'dono@h.com',aceite:true,...extra});const h=r.corpo.eu?await E.s.hotelPorSlug(r.corpo.eu.hotel.slug):null;return{...r,slug:r.corpo.eu&&r.corpo.eu.hotel.slug,hid:h&&h.id}};
const login=(E,u,s='temporaria1',h='hotel-sol')=>chamar(E,'POST','/api/auth/login',{hotel:h,usuario:u,senha:s});
const JPG=Buffer.concat([Buffer.from([0xFF,0xD8,0xFF,0xE0]),Buffer.alloc(100,1)]).toString('base64');

(async()=>{
await t('configuração informa se precisa aceitar termos, o suporte e a versão dos termos',async()=>{
 const E=mk({exigeAceite:true,suporte:'ajuda@hotel.com'});const c=(await chamar(E,'GET','/api/auth/config')).corpo;
 assert.equal(c.exigeAceite,true);assert.equal(c.suporte,'ajuda@hotel.com');assert.equal(c.termosVersao,legal.TERMOS_VERSAO)});

await t('criar conta exige aceitar os termos e registra versão e hora',async()=>{
 const E=mk({exigeAceite:true});
 assert.equal((await chamar(E,'POST','/api/auth/cadastro',{hotel:'Hotel Sol',nome:'Dono',usuario:'dono',senha:'senhaforte1'})).status,400);
 assert.equal((await chamar(E,'POST','/api/auth/cadastro',{hotel:'Hotel Sol',nome:'Dono',usuario:'dono',senha:'senhaforte1',aceite:'sim'})).status,400);
 const r=await hotel(E);assert.equal(r.status,201);assert.equal(r.corpo.eu.termos.aceito,true);
 const u=await E.s.usuarioPorLogin(r.hid,'dono');assert.equal(u.aceiteVersao,legal.TERMOS_VERSAO);assert.ok(Math.abs(u.aceiteEm-Date.now())<5000)});

await t('funcionário criado pelo gerente precisa aceitar no primeiro acesso; aceite fica registrado',async()=>{
 const E=mk({exigeAceite:true}),g=await hotel(E);
 await chamar(E,'POST','/api/sync',{rev:0,changes:{pessoas:[{id:'p_m',nome:'Maria',papel:'funcionario',u:2}]}},g.c);
 await chamar(E,'POST','/api/auth/usuarios',{pessoaId:'p_m',login:'maria',senha:'temporaria1',papel:'funcionario'},g.c);
 let m=await login(E,'maria');assert.equal(m.corpo.eu.termos.aceito,false);assert.equal(m.corpo.eu.termos.versao,legal.TERMOS_VERSAO);
 assert.equal((await chamar(E,'POST','/api/auth/aceite',{versao:'1999-01-01'},m.c)).status,409);
 assert.equal((await chamar(E,'POST','/api/auth/aceite',{versao:legal.TERMOS_VERSAO})).status,401);
 assert.equal((await chamar(E,'POST','/api/auth/aceite',{versao:legal.TERMOS_VERSAO},m.c)).status,200);
 m=await login(E,'maria');assert.equal(m.corpo.eu.termos.aceito,true);
 const u=await E.s.usuarioPorLogin(g.hid,'maria');assert.equal(u.aceiteVersao,legal.TERMOS_VERSAO)});

await t('quando os termos mudam todos precisam aceitar de novo; sem exigência ou na demonstração não pede',async()=>{
 const E=mk({exigeAceite:true}),g=await hotel(E);
 await E.s.atualizarUsuario(g.hid,(await E.s.usuarioPorLogin(g.hid,'dono')).id,{aceiteVersao:'2020-01-01'});
 assert.equal((await login(E,'dono','senhaforte1')).corpo.eu.termos.aceito,false);
 const E2=mk({exigeAceite:false}),g2=await hotel(E2);assert.equal((await login(E2,'dono','senhaforte1')).corpo.eu.termos.aceito,true);
 const E3=mk({exigeAceite:true,demo:true});await demo.iniciarDemo(E3.s);assert.equal((await chamar(E3,'POST','/api/auth/login',{hotel:'demo',usuario:'ana',senha:demo.SENHA_DEMO})).corpo.eu.termos.aceito,true)});

await t('só cria hotel novo se os dados da empresa em legal/empresa.json estiverem preenchidos',async()=>{
 assert.equal(legal.empresaPronta(),false,'o arquivo entregue tem [PREENCHER...]: o cadastro público fica travado até o dono preencher');
 const E=mk({exigeLegal:true});const r=await chamar(E,'POST','/api/auth/cadastro',{hotel:'Hotel Sol',nome:'Dono',usuario:'dono',senha:'senhaforte1',aceite:true});
 assert.equal(r.status,503);assert.match(r.corpo.erro,/legal\/empresa\.json/);
 assert.equal((await hotel(mk({exigeLegal:false}))).status,201)});

// ---------------- excluir conta
const comDados=async(E)=>{const g=await hotel(E);
 await chamar(E,'POST','/api/sync',{rev:0,changes:{pessoas:[{id:'p_m',nome:'Maria',papel:'funcionario',u:2}],estoque:[{id:'e1',b:{qtd:5},u:3}]}},g.c);
 await chamar(E,'POST','/api/auth/usuarios',{pessoaId:'p_m',login:'maria',senha:'temporaria1',papel:'funcionario'},g.c);
 const m=await login(E,'maria');
 const f=await chamar(E,'POST','/api/arquivos',{tipo:'image/jpeg',b64:JPG},g.c);
 await backup.guardarDia(E.s,E.cfg,g.hid);
 await E.s.salvarPush({endpoint:'https://push.exemplo.com/x'.padEnd(40,'y'),hotelId:g.hid,usuarioId:'u_p_m',p256dh:'a',auth:'b'});
 return{g,m,f}};
await t('excluir conta: senha, código do hotel e perfil são exigidos; a demonstração não pode ser excluída',async()=>{
 const E=mk(),{g,m}=await comDados(E);
 assert.equal((await chamar(E,'POST','/api/conta/excluir',{senha:'senhaforte1',confirmacao:g.slug},m.c)).status,403);
 assert.equal((await chamar(E,'POST','/api/conta/excluir',{senha:'errada',confirmacao:g.slug},g.c)).status,403);
 assert.equal((await chamar(E,'POST','/api/conta/excluir',{senha:'senhaforte1',confirmacao:'outro'},g.c)).status,400);
 assert.equal((await chamar(E,'POST','/api/conta/excluir',{senha:'senhaforte1'},g.c)).status,400);
 assert.equal((await chamar(E,'POST','/api/conta/excluir',{senha:'senhaforte1',confirmacao:g.slug})).status,401);
 assert.ok(await E.s.hotelPorId(g.hid));
 const E2=mk({demo:true});await demo.iniciarDemo(E2.s);const a=await chamar(E2,'POST','/api/auth/login',{hotel:'demo',usuario:'ana',senha:demo.SENHA_DEMO});
 assert.equal((await chamar(E2,'POST','/api/conta/excluir',{senha:demo.SENHA_DEMO,confirmacao:'demo'},a.c)).status,400)});

await t('excluir conta: apaga dados, logins, sessões, avisos, fotos e cópias; outros hotéis ficam intactos',async()=>{
 const E=mk(),{g,m,f}=await comDados(E);
 const outro=await hotel(E,'Hotel Lua',{usuario:'lua'});await chamar(E,'POST','/api/sync',{rev:0,changes:{estoque:[{id:'ouro',b:{qtd:1},u:3}]}},outro.c);
 const idArq=f.corpo.url.split('/').pop();
 assert.ok(await E.cfg.arquivos.ler(g.hid,idArq));assert.equal((await backup.listar(E.cfg,g.hid)).length,1);
 const r=await chamar(E,'POST','/api/conta/excluir',{senha:'senhaforte1',confirmacao:g.slug.toUpperCase()},g.c);assert.equal(r.status,200);assert.match(r.cookie,/Max-Age=0/);
 assert.equal(await E.s.hotelPorId(g.hid),null);assert.equal(await E.s.hotelPorSlug(g.slug),null);
 assert.equal((await login(E,'dono','senhaforte1')).status,401);assert.equal((await login(E,'maria')).status,401);
 assert.equal((await chamar(E,'GET','/api/ver',null,g.c)).status,401);assert.equal((await chamar(E,'GET','/api/ver',null,m.c)).status,401);
 assert.equal(await E.cfg.arquivos.ler(g.hid,idArq),null);assert.equal((await backup.listar(E.cfg,g.hid)).length,0);
 assert.deepEqual(await E.s.listarPush(g.hid,['u_p_m']),[]);assert.deepEqual(await E.s.registros(g.hid,'estoque'),[]);assert.deepEqual(await E.s.listarExclusoes(),[]);
 assert.equal((await chamar(E,'GET','/api/delta?since=0',null,outro.c)).corpo.changes.estoque[0].id,'ouro')});

await t('excluir conta: cancela a cobrança antes; se o Mercado Pago falhar, nada é apagado',async()=>{
 const E=mk();let chamadas=[],falha=false;E.cfg.mp={token:'tk',secret:'s',siteUrl:'https://h.test',fetch:async(url,o)=>{chamadas.push(o.method+' '+new URL(url).pathname);if(falha)return{ok:false,status:500,json:async()=>({})};return{ok:true,status:200,json:async()=>({})}}};
 const g=await hotel(E);await E.s.tx(g.hid,async tx=>{const a=(await tx.buscar([['assinatura','plano']])).get('assinatura\u0000plano');const est=await tx.estado();await tx.gravar([{lista:'assinatura',id:'plano',dados:{...a,status:'ativa',mpId:'pre9',ate:'2030-01-01'},u:Date.now()}],est.rev+1);await tx.definir({rev:est.rev+1})});
 falha=true;let r=await chamar(E,'POST','/api/conta/excluir',{senha:'senhaforte1',confirmacao:g.slug},g.c);
 assert.equal(r.status,502);assert.ok(await E.s.hotelPorId(g.hid));assert.equal((await login(E,'dono','senhaforte1')).status,200);
 falha=false;chamadas=[];r=await chamar(E,'POST','/api/conta/excluir',{senha:'senhaforte1',confirmacao:g.slug},g.c);
 assert.equal(r.status,200);assert.deepEqual(chamadas,['PUT /preapproval/pre9']);assert.equal(await E.s.hotelPorId(g.hid),null)});

await t('excluir conta: se sobrarem arquivos, o pedido de exclusão fica registrado para a rotina diária terminar',async()=>{
 const E=mk();E.cfg.arquivos={...E.cfg.arquivos,apagarTodos:async()=>({restante:true})};
 const g=await hotel(E);const r=await chamar(E,'POST','/api/conta/excluir',{senha:'senhaforte1',confirmacao:g.slug},g.c);
 assert.equal(r.status,200);assert.equal(await E.s.hotelPorId(g.hid),null);assert.deepEqual((await E.s.listarExclusoes()).map(x=>x.hotelId),[g.hid])});

// ---------------- textos e arquivos do app
const ler=f=>fs.readFileSync(path.join(raiz,f),'utf8');
await t('termos e privacidade usam só campos que existem em legal/empresa.json',()=>{
 const emp=JSON.parse(ler('legal/empresa.json'));
 for(const f of['termos.html','privacidade.html']){const campos=[...ler(f).matchAll(/data-e="([A-Za-z]+)"/g)].map(m=>m[1]);assert.ok(campos.length>3,f);for(const c of campos)assert.ok(c in emp,f+' usa '+c)}});
await t('os textos legais dizem o mesmo que o código (teste, tolerância, backups, versão)',()=>{
 const T=ler('termos.html').replace(/<[^>]+>/g,' '),P=ler('privacidade.html').replace(/<[^>]+>/g,' ');
 assert.match(T,new RegExp(cob.TESTE_DIAS+' dias de teste'));assert.match(T,new RegExp(cob.GRACA_DIAS+' dias de tolerância'));
 assert.match(T,/últimos 14 dias/);assert.match(P,/mantidas por 14 dias/);
 assert.match(ler('termos.html'),new RegExp('<span id="versao">'+legal.TERMOS_VERSAO+'</span>'));assert.match(ler('privacidade.html'),new RegExp('<span id="versao">'+legal.TERMOS_VERSAO+'</span>'));
 for(const k of['Netlify','Mercado Pago','Resend','ANPD','LGPD'])assert.ok(P.includes(k),'privacidade cita '+k)});
await t('service worker: todo arquivo que ele guarda existe; manifest e ícones existem',()=>{
 const lista=[...ler('sw.js').match(/const ESTATICOS=\[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
 for(const f of lista)if(f!=='/')assert.ok(fs.existsSync(path.join(raiz,f.slice(1))),'falta '+f);
 assert.ok(lista.includes('/termos.html')&&lista.includes('/privacidade.html'));
 const man=JSON.parse(ler('manifest.json'));for(const i of man.icons)assert.ok(fs.existsSync(path.join(raiz,i.src.slice(1))),'falta '+i.src);
 const html=ler('index.html');for(const s of[...html.matchAll(/src="([^"]+\.js)"/g)].map(m=>m[1]))if(s.startsWith('js/'))assert.ok(lista.includes('/'+s),s+' não está no cache offline')});
await t('todas as migrações seguem o padrão de nome do Netlify Database',()=>{
 const arqs=fs.readdirSync(path.join(raiz,'netlify/database/migrations'));assert.ok(arqs.length>=4);
 for(const a of arqs)assert.match(a,/^\d+_[a-z0-9_-]+\.sql$/,a);assert.deepEqual([...arqs].sort(),arqs)});

console.log('\n'+ok+' testes da parte 6 passaram');
})();
