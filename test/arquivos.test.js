// Fotos e notas: envio, leitura, isolamento entre hotéis e acesso do convidado.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const rotas=require('../netlify/lib/rotas.js'),arq=require('../netlify/lib/store-arquivo.js'),disco=require('../netlify/lib/arquivos-disco.js'),conv=require('../netlify/lib/convidado.js');
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'hf-'));
let ok=0;const t=async(n,fn)=>{try{await fn();ok++;console.log('  ok  '+n)}catch(e){console.log('FALHOU '+n+'\n'+e.stack);process.exitCode=1}};
const mk=()=>{const d=tmp();return{s:arq.criar(path.join(d,'db.json')),cfg:{demo:false,cadastro:true,codigoCadastro:'',permitirReset:false,arquivos:disco.criar(path.join(d,'arq'))}}};
const chamar=async(E,m,p,corpo,cookie)=>{const u=new URL('http://x'+p),headers=cookie?{cookie}:{};const r=await rotas.tratar(E.s,{method:m,path:u.pathname,query:u.searchParams,headers,corpo,seguro:false},E.cfg);r.c=r.cookie?r.cookie.split(';')[0]:cookie;return r};
const JPG=Buffer.concat([Buffer.from([0xFF,0xD8,0xFF,0xE0]),Buffer.alloc(200,1)]).toString('base64');
const PDF=Buffer.concat([Buffer.from('%PDF-1.4\n'),Buffer.alloc(100,2)]).toString('base64');
const hotel=async(E,nome)=>chamar(E,'POST','/api/auth/cadastro',{hotel:nome,nome:'Dono',usuario:'dono',senha:'senhaforte1'});

(async()=>{
await t('envia foto e PDF e lê de volta igual',async()=>{
 const E=mk(),a=await hotel(E,'Hotel Sol');
 const r=await chamar(E,'POST','/api/arquivos',{tipo:'image/jpeg',b64:JPG},a.c);assert.equal(r.status,201);assert.match(r.corpo.url,/^\/api\/arquivo\/[a-f0-9]{32}$/);
 const g=await chamar(E,'GET',r.corpo.url,null,a.c);assert.equal(g.status,200);assert.equal(g.binario.tipo,'image/jpeg');assert.equal(g.binario.buf.toString('base64'),JPG);
 const p=await chamar(E,'POST','/api/arquivos',{tipo:'application/pdf',b64:PDF},a.c);assert.equal(p.status,201)});

await t('recusa tipo errado, arquivo que não é do tipo dito, vazio e grande demais',async()=>{
 const E=mk(),a=await hotel(E,'Hotel Sol');
 assert.equal((await chamar(E,'POST','/api/arquivos',{tipo:'text/html',b64:Buffer.from('<script>').toString('base64')},a.c)).status,400);
 assert.equal((await chamar(E,'POST','/api/arquivos',{tipo:'image/png',b64:JPG},a.c)).status,400);
 assert.equal((await chamar(E,'POST','/api/arquivos',{tipo:'image/jpeg',b64:''},a.c)).status,413);
 assert.equal((await chamar(E,'POST','/api/arquivos',{tipo:'image/jpeg',b64:Buffer.alloc(3.5*1024*1024,1).toString('base64')},a.c)).status,413)});

await t('sem login não envia nem lê; id inventado não existe',async()=>{
 const E=mk(),a=await hotel(E,'Hotel Sol');const r=await chamar(E,'POST','/api/arquivos',{tipo:'image/jpeg',b64:JPG},a.c);
 assert.equal((await chamar(E,'POST','/api/arquivos',{tipo:'image/jpeg',b64:JPG})).status,401);
 assert.equal((await chamar(E,'GET',r.corpo.url,null)).status,401);
 assert.equal((await chamar(E,'GET','/api/arquivo/'+'0'.repeat(32),null,a.c)).status,404);
 assert.equal((await chamar(E,'GET','/api/arquivo/../../etc/passwd',null,a.c)).status,404)});

await t('um hotel não lê o arquivo do outro',async()=>{
 const E=mk(),a=await hotel(E,'Hotel Sol'),b=await hotel(E,'Hotel Lua');
 const r=await chamar(E,'POST','/api/arquivos',{tipo:'image/jpeg',b64:JPG},a.c);
 assert.equal((await chamar(E,'GET',r.corpo.url,null,b.c)).status,404);assert.equal((await chamar(E,'GET',r.corpo.url,null,a.c)).status,200)});

const comConvite=async()=>{
 const E=mk(),a=await hotel(E,'Hotel Sol');
 const foto=await chamar(E,'POST','/api/arquivos',{tipo:'image/jpeg',b64:JPG},a.c);
 const outra=await chamar(E,'POST','/api/arquivos',{tipo:'image/jpeg',b64:JPG},a.c);
 const c={id:'cv1',autor:'p1',local:'Apto 101',problema:'Tomada',status:'aberto',foto:foto.corpo.url,msgs:[],hist:[],convite:{token:'tok123abcd',nome:'Zé',fase:'visualizacao',validade:new Date(Date.now()+864e5).toISOString()},u:5};
 await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[c]}},a.c);
 return{E,a,foto:foto.corpo.url,outra:outra.corpo.url}};
await t('convidado: vê a foto do chamado com endereço próprio, mas não os outros arquivos do hotel',async()=>{
 const{E,foto,outra}=await comConvite();
 const d=await chamar(E,'GET','/api/g/dados?t=tok123abcd',null);assert.match(d.corpo.chamado.foto,/^\/api\/g\/arquivo\/[a-f0-9]{32}\?t=tok123abcd$/);
 assert.equal((await chamar(E,'GET',d.corpo.chamado.foto,null)).status,200);
 const idOutra=outra.split('/').pop();assert.equal((await chamar(E,'GET','/api/g/arquivo/'+idOutra+'?t=tok123abcd',null)).status,404);
 assert.equal((await chamar(E,'GET','/api/g/arquivo/'+foto.split('/').pop()+'?t=errado',null)).status,404)});
await t('convidado: envia foto da conclusão e nota; o hotel recebe só arquivos dele',async()=>{
 const{E,a,outra}=await comConvite();
 const up=await chamar(E,'POST','/api/g/arquivo',{t:'tok123abcd',tipo:'image/jpeg',b64:JPG},null);assert.equal(up.status,201);
 assert.equal((await chamar(E,'POST','/api/g/arquivo',{t:'tok123abcd',tipo:'text/html',b64:'PGgxPg=='},null)).status,400);
 const lib={id:'cv1',autor:'p1',local:'Apto 101',status:'aceito',msgs:[],hist:[],convite:{token:'tok123abcd',nome:'Zé',fase:'liberado',nivel:'completo'},u:50};
 await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[lib]}},a.c);
 await chamar(E,'POST','/api/g/enviar',{t:'tok123abcd',chamado:{...lib,status:'andamento'}},null);
 const env=await chamar(E,'POST','/api/g/enviar',{t:'tok123abcd',chamado:{...lib,status:'aprovacao',convite:{...lib.convite,resultado:{valor:'90,00',foto:up.corpo.url,nota:'/api/g/arquivo/'+outra.split('/').pop()+'?t=tok123abcd'}}}},null);
 assert.equal(env.status,200);
 const g=(await chamar(E,'GET','/api/delta?since=0',null,a.c)).corpo.changes.chamados.find(c=>c.id==='cv1');
 assert.equal(g.status,'aprovacao');assert.equal(g.convite.resultado.foto,'/api/arquivo/'+up.corpo.url.split('/').pop().split('?')[0]);
 assert.equal(g.convite.resultado.nota,null)}); // arquivo de outra pessoa (não enviado por ele) é descartado

await t('disco: id e pasta com caracteres perigosos são recusados',async()=>{
 const d=disco.criar(path.join(tmp(),'a'));
 await assert.rejects(d.guardar('../x','0'.repeat(32),Buffer.from('a'),{}));await assert.rejects(d.guardar('h1','../../x',Buffer.from('a'),{}));
 assert.equal(await d.ler('../x','0'.repeat(32)),null)});

console.log('\n'+ok+' testes de arquivos passaram');
})();
