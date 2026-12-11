// Testes de login, isolamento entre hotéis, permissões e convidado. Rodar: npm test
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const rotas=require('../netlify/lib/rotas.js'),arq=require('../netlify/lib/store-arquivo.js'),demo=require('../netlify/lib/demo.js');
const tmp=()=>path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ha-')),'db.json');
let ok=0;const t=async(n,fn)=>{try{await fn();ok++;console.log('  ok  '+n)}catch(e){console.log('FALHOU '+n+'\n'+e.stack);process.exitCode=1}};
const CFG={demo:false,cadastro:true,codigoCadastro:'',permitirReset:false};
const chamar=async(s,m,p,corpo,{cookie,cfg=CFG,origin,host}={})=>{
 const u=new URL('http://x'+p),headers={};if(cookie)headers.cookie=cookie;if(origin){headers.origin=origin;headers.host=host||'x'}
 const r=await rotas.tratar(s,{method:m,path:u.pathname,query:u.searchParams,headers,corpo,seguro:false},cfg);
 r.c=r.cookie?r.cookie.split(';')[0]:cookie;return r};
const cadastrar=(s,hotel,usuario='dono',senha='senhaforte1')=>chamar(s,'POST','/api/auth/cadastro',{hotel,nome:'Dono '+hotel,usuario,senha});
const dados=async(s,c)=>(await chamar(s,'GET','/api/delta?since=0',null,{cookie:c})).corpo;
const enviar=(s,c,changes,extra={})=>chamar(s,'POST','/api/sync',{rev:0,changes,...extra},{cookie:c});

(async()=>{
await t('cadastro cria hotel, gerente e sessão; login funciona',async()=>{
 const s=arq.criar(tmp());const r=await cadastrar(s,'Hotel Sol');
 assert.equal(r.status,201);assert.equal(r.corpo.eu.papel,'gerente');assert.equal(r.corpo.eu.hotel.slug,'hotel-sol');
 const e=await chamar(s,'GET','/api/auth/eu',null,{cookie:r.c});assert.equal(e.status,200);
 const l=await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:'DONO',senha:'senhaforte1'});assert.equal(l.status,200);
 const d=await dados(s,l.c);assert.ok(d.changes.catalogo.length>=5);assert.ok(d.changes.modelos.length>=3);assert.equal(d.changes.pessoas.length,1);assert.equal(d.changes.assinatura[0].plano,'profissional');assert.equal(d.changes.assinatura[0].status,'teste');assert.ok(d.changes.assinatura[0].ate)});

await t('sem login nada de dados é entregue',async()=>{
 const s=arq.criar(tmp());await cadastrar(s,'Hotel Sol');
 for(const[m,p]of[['GET','/api/ver'],['GET','/api/delta?since=0'],['POST','/api/sync'],['GET','/api/auth/usuarios'],['POST','/api/reset']])assert.equal((await chamar(s,m,p,{})).status,401,p);
 assert.equal((await chamar(s,'GET','/api/ver',null,{cookie:'ht_s=inventado'})).status,401)});

await t('senha errada, bloqueio após 5 tentativas e mensagem única',async()=>{
 const s=arq.criar(tmp());await cadastrar(s,'Hotel Sol');
 const a=await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:'dono',senha:'errada123'});
 const b=await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:'naoexiste',senha:'errada123'});
 assert.equal(a.status,401);assert.deepEqual(a.corpo,b.corpo);
 for(let i=0;i<4;i++)await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:'dono',senha:'errada123'});
 assert.equal((await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:'dono',senha:'senhaforte1'})).status,429)});

await t('cadastro: validações, código de convite e fechado',async()=>{
 const s=arq.criar(tmp());
 assert.equal((await chamar(s,'POST','/api/auth/cadastro',{hotel:'A',nome:'N',usuario:'abc',senha:'12345678'})).status,400);
 assert.equal((await chamar(s,'POST','/api/auth/cadastro',{hotel:'Hotel',nome:'Nome',usuario:'Ab c',senha:'12345678'})).status,400);
 assert.equal((await chamar(s,'POST','/api/auth/cadastro',{hotel:'Hotel',nome:'Nome',usuario:'abc',senha:'curta'})).status,400);
 assert.equal((await chamar(s,'POST','/api/auth/cadastro',{hotel:'Hotel',nome:'Nome',usuario:'abc',senha:'12345678'},{cfg:{...CFG,cadastro:false}})).status,403);
 const c2={...CFG,codigoCadastro:'segredo'};
 assert.equal((await chamar(s,'POST','/api/auth/cadastro',{hotel:'Hotel',nome:'Nome',usuario:'abc',senha:'12345678',codigo:'x'},{cfg:c2})).status,403);
 assert.equal((await chamar(s,'POST','/api/auth/cadastro',{hotel:'Hotel',nome:'Nome',usuario:'abc',senha:'12345678',codigo:'segredo'},{cfg:c2})).status,201)});

await t('dois hotéis com o mesmo nome ganham códigos diferentes e não se enxergam',async()=>{
 const s=arq.criar(tmp());const a=await cadastrar(s,'Hotel Sol','dono'),b=await cadastrar(s,'Hotel Sol','dono');
 assert.notEqual(a.corpo.eu.hotel.slug,b.corpo.eu.hotel.slug);
 await enviar(s,a.c,{estoque:[{id:'segredoA',nome:'Só do A',qtd:1,u:5}]});
 assert.equal(((await dados(s,b.c)).changes.estoque||[]).length,0);
 assert.equal(((await dados(s,a.c)).changes.estoque||[]).length,1);
 // o hotel vem sempre da sessão: mandar outro hotel no corpo não adianta
 await enviar(s,b.c,{estoque:[{id:'x',u:1}]},{hotel:a.corpo.eu.hotel.slug,hotelId:'principal'});
 assert.equal((await dados(s,a.c)).changes.estoque.length,1)});

// monta um hotel com um usuário de cada papel
const montar=async()=>{
 const s=arq.criar(tmp());const g=await cadastrar(s,'Hotel Sol');
 const pg=(await dados(s,g.c)).changes.pessoas[0].id;
 const nova=[['maria','funcionario'],['carlos','profissional'],['paulo','profissional'],['bia','recepcao'],['lucia','supervisor']];
 const ids={};
 const reg=[];for(const[n,p]of nova){ids[n]='p_'+n;reg.push({id:ids[n],nome:n,papel:p,titulo:p,salario:3000,vinculo:'fixo',dias:[1],ini:'08:00',fim:'16:00',u:2})}
 await enviar(s,g.c,{pessoas:reg});
 const cks={gerente:g.c};
 for(const[n,p]of nova){const r=await chamar(s,'POST','/api/auth/usuarios',{pessoaId:ids[n],login:n,senha:'temporaria1',papel:p},{cookie:g.c});assert.equal(r.status,200,n+JSON.stringify(r.corpo));
  const l=await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:n,senha:'temporaria1'});assert.equal(l.status,200);assert.equal(l.corpo.eu.trocarSenha,true);cks[n]=l.c}
 return{s,g,pg,ids,cks}};

await t('salário só aparece para o gerente',async()=>{
 const{s,cks}=await montar();
 const gv=(await dados(s,cks.gerente)).changes.pessoas.find(p=>p.id==='p_maria');assert.equal(gv.salario,3000);
 for(const n of['maria','carlos','bia','lucia']){const p=(await dados(s,cks[n])).changes.pessoas.find(x=>x.id==='p_maria');assert.equal(p.salario,undefined,n);assert.equal(p.vinculo,undefined)}});

await t('listas financeiras: só gerente (supervisor sem despesas); outros nem veem',async()=>{
 const{s,cks}=await montar();
 await enviar(s,cks.gerente,{despesas:[{id:'d1',valor:100,u:3}],compras:[{id:'c1',u:3}],arquivos:[{id:'a1',u:3}],auditoria:[{id:'au1',u:3}]});
 const g=(await dados(s,cks.gerente)).changes;assert.ok(g.despesas&&g.compras&&g.arquivos&&g.auditoria);
 for(const n of['lucia','maria','carlos','bia']){const c=(await dados(s,cks[n])).changes;for(const l of['despesas','compras','arquivos','auditoria','contratos'])assert.equal(c[l],undefined,n+' '+l)}});

await t('profissional só vê os chamados atribuídos a ele; camareira só os que abriu',async()=>{
 const{s,cks}=await montar();
 await enviar(s,cks.gerente,{chamados:[{id:'c1',autor:'p_maria',responsavel:'p_carlos',local:'101',msgs:[],hist:[],u:5},{id:'c2',autor:'p_bia',responsavel:'p_paulo',local:'102',msgs:[{t:1,de:'x',txt:'segredo'}],mat:{mao:50},hist:[],u:5},{id:'c3',autor:'p_maria',responsavel:null,local:'103',msgs:[],hist:[],u:5}]});
 const ids=n=>((n.changes.chamados)||[]).map(c=>c.id).sort().join(',');
 assert.equal(ids(await dados(s,cks.carlos)),'c1');assert.equal(ids(await dados(s,cks.paulo)),'c2');
 assert.equal(ids(await dados(s,cks.maria)),'c1,c3');assert.equal(ids(await dados(s,cks.gerente)),'c1,c2,c3');
 const rec=(await dados(s,cks.bia)).changes.chamados.find(c=>c.id==='c2');assert.equal(rec.msgs,undefined);assert.equal(rec.mat,undefined)});

await t('escrita negada devolve o registro verdadeiro e não altera nada',async()=>{
 const{s,cks}=await montar();
 await enviar(s,cks.gerente,{estoque:[{id:'e1',nome:'Lâmpada',qtd:10,u:5}],despesas:[{id:'d1',valor:100,u:5}],assinatura:[{id:'plano',plano:'essencial',u:5}]});
 const r=await enviar(s,cks.maria,{despesas:[{id:'d1',valor:1,u:99}],pessoas:[{id:'p_maria',nome:'maria',papel:'gerente',u:99}],assinatura:[{id:'plano',plano:'essencial',u:99}],estoque:[{id:'e1',nome:'Lâmpada',qtd:7,u:99}]});
 assert.equal(r.status,200);const neg=r.corpo.negados.map(x=>x.lista).sort().join(',');assert.equal(neg,'assinatura,despesas,pessoas');
 const g=(await dados(s,cks.gerente)).changes;
 assert.equal(g.despesas[0].valor,100);assert.equal(g.assinatura[0].plano,'profissional');assert.equal(g.pessoas.find(p=>p.id==='p_maria').papel,'funcionario');
 assert.equal(g.estoque[0].qtd,7)}); // estoque a camareira pode baixar (limpeza baixa o kit)

await t('ninguém, nem o gerente, altera o plano pelo app',async()=>{
 const{s,cks}=await montar();
 const r=await enviar(s,cks.gerente,{assinatura:[{id:'plano',plano:'essencial',u:999999999999999}]});
 assert.equal(r.corpo.negados.length,1);assert.equal((await dados(s,cks.gerente)).changes.assinatura[0].plano,'profissional')});

await t('profissional só mexe nos chamados dele e nos próprios lançamentos',async()=>{
 const{s,cks}=await montar();
 await enviar(s,cks.gerente,{chamados:[{id:'c1',autor:'p_maria',responsavel:'p_carlos',status:'atribuido',msgs:[],hist:[],u:5},{id:'c2',autor:'p_maria',responsavel:'p_paulo',status:'atribuido',msgs:[],hist:[],u:5}]});
 const r=await enviar(s,cks.carlos,{chamados:[{id:'c1',autor:'p_maria',responsavel:'p_carlos',status:'andamento',msgs:[],hist:[],u:9},{id:'c2',autor:'p_maria',responsavel:'p_paulo',status:'concluido',msgs:[],hist:[],u:9}],lancamentos:[{id:'l1',pessoa:'p_carlos',valor:50,u:9},{id:'l2',pessoa:'p_paulo',valor:999,u:9}]});
 assert.deepEqual(r.corpo.negados.map(x=>x.id).sort(),['c2','l2']);
 const g=(await dados(s,cks.gerente)).changes;assert.equal(g.chamados.find(c=>c.id==='c1').status,'andamento');assert.equal(g.chamados.find(c=>c.id==='c2').status,'atribuido')});

await t('camareira não grava limpeza de outra; recepção não grava estoque; supervisor não grava pessoas',async()=>{
 const{s,cks}=await montar();
 await enviar(s,cks.gerente,{limpezas:[{id:'l1',resp:'p_maria',status:'pendente',hist:[],u:5},{id:'l2',resp:'p_outra',status:'pendente',hist:[],u:5}],estoque:[{id:'e1',qtd:5,u:5}]});
 let r=await enviar(s,cks.maria,{limpezas:[{id:'l1',resp:'p_maria',status:'andamento',hist:[],u:9},{id:'l2',resp:'p_outra',status:'concluida',hist:[],u:9}]});assert.deepEqual(r.corpo.negados.map(x=>x.id),['l2']);
 r=await enviar(s,cks.bia,{estoque:[{id:'e1',qtd:0,u:9}]});assert.equal(r.corpo.negados.length,1);
 r=await enviar(s,cks.lucia,{pessoas:[{id:'p_lucia',nome:'x',papel:'gerente',u:9}],chamados:[{id:'cx',autor:'p_lucia',msgs:[],hist:[],u:9}]});assert.deepEqual(r.corpo.negados.map(x=>x.lista),['pessoas'])});

await t('presença: cada um só grava a sua',async()=>{
 const{s,cks}=await montar();
 const r=await enviar(s,cks.maria,{presencas:[{id:'pr_p_maria_2026-08-01',pessoa:'p_maria',u:5},{id:'pr_p_bia_2026-08-01',pessoa:'p_bia',u:5}]});
 assert.deepEqual(r.corpo.negados.map(x=>x.id),['pr_p_bia_2026-08-01'])});

await t('gerente gerencia acessos: troca de papel, desativar e senha derrubam a sessão',async()=>{
 const{s,g,cks}=await montar();
 assert.equal((await chamar(s,'GET','/api/auth/usuarios',null,{cookie:cks.maria})).status,403);
 assert.equal((await chamar(s,'POST','/api/auth/usuarios',{pessoaId:'p_maria',papel:'gerente'},{cookie:cks.maria})).status,403);
 assert.equal((await chamar(s,'POST','/api/auth/usuarios',{pessoaId:'p_maria',papel:'supervisor'},{cookie:g.c})).status,200);
 assert.equal((await chamar(s,'GET','/api/ver',null,{cookie:cks.maria})).status,401); // papel mudou: sessão encerrada
 const l=await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:'maria',senha:'temporaria1'});assert.equal(l.corpo.eu.papel,'supervisor');
 assert.equal((await dados(s,g.c)).changes.pessoas.find(p=>p.id==='p_maria').papel,'supervisor');
 await chamar(s,'POST','/api/auth/usuarios',{pessoaId:'p_maria',ativo:false},{cookie:g.c});
 assert.equal((await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:'maria',senha:'temporaria1'})).status,401);
 // não pode ficar sem gerente
 const eu=await chamar(s,'GET','/api/auth/eu',null,{cookie:g.c});
 assert.equal((await chamar(s,'POST','/api/auth/usuarios',{pessoaId:eu.corpo.pessoaId,papel:'supervisor'},{cookie:g.c})).status,400)});

await t('trocar a própria senha',async()=>{
 const{s,cks}=await montar();
 assert.equal((await chamar(s,'POST','/api/auth/senha',{atual:'errada',nova:'novasenha1'},{cookie:cks.maria})).status,403);
 assert.equal((await chamar(s,'POST','/api/auth/senha',{atual:'temporaria1',nova:'curta'},{cookie:cks.maria})).status,400);
 assert.equal((await chamar(s,'POST','/api/auth/senha',{atual:'temporaria1',nova:'novasenha1'},{cookie:cks.maria})).status,200);
 const l=await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:'maria',senha:'novasenha1'});assert.equal(l.corpo.eu.trocarSenha,false)});

await t('sair encerra a sessão; origem de outro site é recusada',async()=>{
 const{s,cks}=await montar();
 assert.equal((await chamar(s,'POST','/api/auth/logout',{},{cookie:cks.maria})).status,200);
 assert.equal((await chamar(s,'GET','/api/ver',null,{cookie:cks.maria})).status,401);
 assert.equal((await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:'maria',senha:'temporaria1'},{origin:'https://mau.com',host:'hotel.com'})).status,403);
 assert.equal((await chamar(s,'POST','/api/auth/login',{hotel:'hotel-sol',usuario:'maria',senha:'temporaria1'},{origin:'https://hotel.com',host:'hotel.com'})).status,200)});

await t('reset só no demo e só gerente',async()=>{
 const{s,cks}=await montar();
 assert.equal((await chamar(s,'POST','/api/reset',{},{cookie:cks.gerente})).status,403);
 assert.equal((await chamar(s,'POST','/api/reset',{},{cookie:cks.gerente,cfg:{...CFG,permitirReset:true}})).status,403)}); // hotel real nunca é restaurado

await t('demo: usuários batem com os papéis dos dados de exemplo; restaurar volta ao início',async()=>{
 const s=arq.criar(tmp()),C={...CFG,demo:true,permitirReset:true};
 await demo.iniciarDemo(s);
 const l=await chamar(s,'POST','/api/auth/login',{hotel:'demo',usuario:'ana',senha:demo.SENHA_DEMO},{cfg:C});assert.equal(l.status,200);
 const pessoas=(await dados(s,l.c)).changes.pessoas;
 for(const[pid,login,papel]of demo.DEMO){assert.equal(pessoas.find(p=>p.id===pid).papel,papel,login);const x=await s.usuarioPorLogin('principal',login);assert.equal(x.papel,papel)}
 await enviar(s,l.c,{estoque:[{id:'lixo',qtd:1,u:99999999999999}]});
 assert.equal((await chamar(s,'POST','/api/reset',{},{cookie:l.c,cfg:C})).status,200);
 const d=await dados(s,l.c);assert.ok(!(d.changes.estoque||[]).some(e=>e.id==='lixo'));assert.ok(d.changes.chamados.length>=3)});

// ---- convidado
const comConvite=async()=>{
 const{s,cks}=await montar();
 const c={id:'cv1',autor:'p_maria',responsavel:null,local:'Apto 101',cat:'eletrica',problema:'Tomada',prio:2,desc:'sem energia',status:'aberto',msgs:[],hist:[{t:'1',txt:'Interno: fornecedor caro',q:'p_lucia'}],mat:{mao:1},
  convite:{token:'tok123abcd',nome:'Zé',contato:'11999990000',fase:'visualizacao',nivel:null,interesse:null,cond:null,pergunta:null,resposta:null,validade:new Date(Date.now()+864e5).toISOString()},u:5};
 await enviar(s,cks.gerente,{chamados:[c,{id:'outro',autor:'p_maria',local:'Apto 202',msgs:[],hist:[],u:5}],regras:[{id:'foto_corretiva',valor:'obrigatoria',u:1}]});
 return{s,cks,c}};
await t('convidado: link mostra só o chamado dele, sem dados internos',async()=>{
 const{s}=await comConvite();
 const r=await chamar(s,'GET','/api/g/dados?t=tok123abcd');assert.equal(r.status,200);
 const x=r.corpo.chamado;assert.equal(x.local,'Apto 101');assert.equal(x.hist.length,0);assert.equal(x.mat,undefined);assert.equal(x.autor,undefined);assert.equal(x.convite.contato,undefined);
 assert.equal(JSON.stringify(r.corpo).includes('fornecedor caro'),false);assert.equal(JSON.stringify(r.corpo).includes('Apto 202'),false);
 assert.equal((await chamar(s,'GET','/api/g/dados?t=errado')).status,404);assert.equal((await chamar(s,'GET','/api/g/dados')).status,404)});
await t('convidado: demonstra interesse, mas não muda o que é do hotel',async()=>{
 const{s,cks,c}=await comConvite();
 const mal={...c,local:'Suíte Presidencial',prio:1,responsavel:'p_carlos',status:'concluido',convite:{...c.convite,fase:'liberado',nivel:'completo',validade:'2099-01-01',interesse:'sim'},mat:{mao:99999}};
 assert.equal((await chamar(s,'POST','/api/g/enviar',{t:'tok123abcd',chamado:mal})).status,200);
 const g=(await dados(s,cks.gerente)).changes.chamados.find(x=>x.id==='cv1');
 assert.equal(g.convite.interesse,'sim');assert.equal(g.local,'Apto 101');assert.equal(g.prio,2);assert.equal(g.responsavel,null);assert.equal(g.status,'aberto');
 assert.equal(g.convite.fase,'visualizacao');assert.equal(g.convite.nivel,null);assert.equal(g.mat.mao,1)});
await t('convidado: execução liberada segue as etapas; mensagens só dele; link cancelado fecha',async()=>{
 const{s,cks,c}=await comConvite();
 const lib={...c,status:'aceito',responsavel:'g'+'tok123'.slice(0,0)+'gtok123'.slice(1),convite:{...c.convite,fase:'liberado',nivel:'completo'}};
 await enviar(s,cks.gerente,{chamados:[{...lib,u:50}]});
 const gid='gtok123';
 let r=await chamar(s,'POST','/api/g/enviar',{t:'tok123abcd',chamado:{...lib,status:'aprovacao',msgs:[{t:'2',de:gid,txt:'oi'},{t:'3',de:'p_lucia',txt:'forjada'}]}});
 assert.equal((await dados(s,cks.gerente)).changes.chamados.find(x=>x.id==='cv1').status,'aceito'); // pulou etapa: ignora
 r=await chamar(s,'POST','/api/g/enviar',{t:'tok123abcd',chamado:{...lib,status:'andamento',msgs:[{t:'2',de:gid,txt:'oi'},{t:'3',de:'p_lucia',txt:'forjada'}]}});
 let g=(await dados(s,cks.gerente)).changes.chamados.find(x=>x.id==='cv1');assert.equal(g.status,'andamento');assert.equal(g.msgs.length,1);assert.equal(g.msgs[0].de,gid);
 r=await chamar(s,'POST','/api/g/enviar',{t:'tok123abcd',chamado:{...lib,status:'aprovacao',convite:{...lib.convite,resultado:{valor:'150,00',material:'tomada',limpo:true}}}});
 g=(await dados(s,cks.gerente)).changes.chamados.find(x=>x.id==='cv1');assert.equal(g.status,'aprovacao');assert.equal(g.convite.resultado.valor,'150,00');
 await enviar(s,cks.gerente,{chamados:[{...g,convite:{...g.convite,fase:'cancelado'},u:99999999999999}]});
 assert.equal((await chamar(s,'GET','/api/g/dados?t=tok123abcd')).status,404)});

console.log('\n'+ok+' testes de login e permissões passaram'+(process.exitCode?' (com falhas)':''));
})();
