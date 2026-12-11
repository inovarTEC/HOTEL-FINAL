// Testes da sincronização por diferenças. Rodar: npm test
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const sync=require('../netlify/lib/sync.js'),arq=require('../netlify/lib/store-arquivo.js'),pgStore=require('../netlify/lib/store-pg.js');
const tmp=()=>path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ht-')),'db.json');
const H='h1';let ok=0;const t=async(nome,fn)=>{try{await fn();ok++;console.log('  ok  '+nome)}catch(e){console.log('FALHOU '+nome+'\n'+e.stack);process.exitCode=1}};
const n=c=>Object.values(c||{}).reduce((s,a)=>s+a.length,0);

(async()=>{
await t('envia e recebe só as diferenças',async()=>{
 const s=arq.criar(tmp());
 let a=await sync.sincronizar(s,H,{changes:{pessoas:[{id:'p1',nome:'Ana',u:5}],chamados:[{id:'c1',local:'101',u:5}]}});
 assert.equal(a.status,200);assert.equal(a.corpo.rev,1);
 let b=await sync.diferencas(s,H,{rev:0});assert.equal(n(b.changes),2);
 await sync.sincronizar(s,H,{rev:1,changes:{chamados:[{id:'c1',local:'102',u:9}]}});
 b=await sync.diferencas(s,H,{rev:1});assert.equal(n(b.changes),1);assert.equal(b.changes.chamados[0].local,'102');
 b=await sync.diferencas(s,H,{rev:b.rev});assert.equal(n(b.changes),0)});

await t('envio igual não muda a versão',async()=>{
 const s=arq.criar(tmp());
 const r1=await sync.sincronizar(s,H,{changes:{pessoas:[{id:'p1',nome:'Ana',u:5}]}});
 const r2=await sync.sincronizar(s,H,{rev:r1.corpo.rev,changes:{pessoas:[{id:'p1',nome:'Ana',u:5}]}});
 assert.equal(r2.corpo.rev,r1.corpo.rev);assert.equal(n(r2.corpo.changes),0)});

await t('versão mais nova vence; antiga não sobrescreve',async()=>{
 const s=arq.criar(tmp());
 await sync.sincronizar(s,H,{changes:{estoque:[{id:'e1',qtd:10,u:100}]}});
 await sync.sincronizar(s,H,{changes:{estoque:[{id:'e1',qtd:3,u:50}]}});
 const d=await sync.diferencas(s,H,{rev:0});assert.equal(d.changes.estoque[0].qtd,10);
 await sync.sincronizar(s,H,{changes:{estoque:[{id:'e1',qtd:7,u:200}]}});
 assert.equal((await sync.diferencas(s,H,{rev:0})).changes.estoque[0].qtd,7)});

await t('histórico e mensagens dos dois aparelhos são somados',async()=>{
 const s=arq.criar(tmp());
 await sync.sincronizar(s,H,{changes:{chamados:[{id:'c1',u:1,msgs:[{t:1,de:'a',txt:'oi'}]}]}});
 await sync.sincronizar(s,H,{changes:{chamados:[{id:'c1',u:2,msgs:[{t:2,de:'b',txt:'olá'}]}]}});
 assert.equal((await sync.diferencas(s,H,{rev:0})).changes.chamados[0].msgs.length,2)});

await t('20 envios ao mesmo tempo não perdem nada',async()=>{
 const s=arq.criar(tmp());
 await Promise.all([...Array(20)].map((_,i)=>sync.sincronizar(s,H,{changes:{despesas:[{id:'d'+i,valor:i,u:i+1}]}})));
 const d=await sync.diferencas(s,H,{rev:0});assert.equal(d.changes.despesas.length,20);assert.equal(d.rev,20)});

await t('aparelho de época antiga é recusado e depois recebe tudo',async()=>{
 const s=arq.criar(tmp());
 await sync.sincronizar(s,H,{changes:{pessoas:[{id:'p1',u:1}]}});
 const e0=(await sync.versao(s,H)).epoch;
 await sync.reiniciar(s,H);
 const r=await sync.sincronizar(s,H,{epoch:e0,changes:{pessoas:[{id:'velho',u:1}]}});
 assert.equal(r.status,409);assert.equal(r.corpo.reset,true);
 assert.equal(n((await sync.diferencas(s,H,{rev:5,epoch:e0})).changes),0)});

await t('rejeita lista desconhecida, registro sem id e lote grande',async()=>{
 const s=arq.criar(tmp());
 assert.equal((await sync.sincronizar(s,H,{changes:{usuarios:[{id:'x'}]}})).status,400);
 assert.equal((await sync.sincronizar(s,H,{changes:{pessoas:[{nome:'sem id'}]}})).status,400);
 assert.equal((await sync.sincronizar(s,H,{changes:{pessoas:[...Array(501)].map((_,i)=>({id:'p'+i}))}})).status,400);
 assert.equal((await sync.sincronizar(s,H,{changes:{pessoas:[{id:'p1',foto:'x'.repeat(2_100_000)}]}})).status,400);
 assert.equal((await sync.versao(s,H)).rev,0)});

await t('dados do hotel e contador de numeração',async()=>{
 const s=arq.criar(tmp());
 await sync.sincronizar(s,H,{meta:{hotel:{nome:'Luxo',u:5},seq:7}});
 await sync.sincronizar(s,H,{meta:{hotel:{nome:'Antigo',u:1},seq:3}});
 const d=await sync.diferencas(s,H,{rev:0});assert.equal(d.meta.hotel.nome,'Luxo');assert.equal(d.meta.seq,7)});

await t('hotéis diferentes não se misturam',async()=>{
 const s=arq.criar(tmp());
 await sync.sincronizar(s,'a',{changes:{pessoas:[{id:'p1',u:1}]}});
 assert.equal(n((await sync.diferencas(s,'b',{rev:0})).changes),0)});

await t('arquivo antigo (documento único) é convertido',async()=>{
 const f=tmp();fs.writeFileSync(f,JSON.stringify({hotel:{nome:'X'},seq:4,pessoas:[{id:'p1',u:2}],chamados:[{id:'c1',u:3}]}));
 const s=arq.criar(f);const d=await sync.diferencas(s,'principal',{rev:0});
 assert.equal(n(d.changes),2);assert.equal(d.meta.seq,4)});

await t('gravação em disco sobrevive a reinício',async()=>{
 const f=tmp();let s=arq.criar(f);
 await sync.sincronizar(s,H,{changes:{pessoas:[{id:'p1',u:1}]}});await new Promise(r=>setTimeout(r,150));
 s=arq.criar(f);assert.equal(n((await sync.diferencas(s,H,{rev:0})).changes),1)});

// Adaptador Postgres com um "banco de mentira" que só confere o fluxo (BEGIN/COMMIT/liberar conexão).
await t('adaptador Postgres: fluxo de transação e liberação da conexão',async()=>{
 const log=[];let liberou=0;
 const cli={async query(sql,p){log.push(sql.split(' ')[0]);
  if(/FROM hoteis WHERE id=\$1 FOR UPDATE/.test(sql))return{rows:[{rev:'3',epoch:'1',meta:{}}]};
  if(/FROM registros WHERE hotel_id/.test(sql))return{rows:[]};
  if(/JOIN unnest/.test(sql))return{rows:[]};return{rows:[]}},release(){liberou++}};
 const store=pgStore.criar({pool:{connect:async()=>cli,query:async()=>({rows:[{rev:'3',epoch:'1'}]})}});
 const r=await sync.sincronizar(store,H,{rev:3,changes:{pessoas:[{id:'p1',u:1}]}});
 assert.equal(r.status,200);assert.equal(r.corpo.rev,4);assert.equal(liberou,1);
 assert.equal(log[0],'BEGIN');assert.equal(log[log.length-1],'COMMIT');
 assert.deepEqual(await sync.versao(store,H),{rev:3,epoch:1});
 const ruim={async query(sql){if(/FOR UPDATE/.test(sql))throw new Error('falha');return{rows:[]}},release(){liberou++}};
 await assert.rejects(sync.sincronizar(pgStore.criar({pool:{connect:async()=>ruim}}),H,{}));assert.equal(liberou,2)});

console.log('\n'+ok+' testes passaram'+(process.exitCode?' (com falhas)':''));
})();
