// Cobrança com Mercado Pago (simulado): criar assinatura, avisos assinados, bloqueio por vencimento e limites do plano.
const assert=require('assert'),crypto=require('crypto'),fs=require('fs'),os=require('os'),path=require('path');
const rotas=require('../netlify/lib/rotas.js'),arq=require('../netlify/lib/store-arquivo.js'),disco=require('../netlify/lib/arquivos-disco.js'),cob=require('../netlify/lib/cobranca.js'),demo=require('../netlify/lib/demo.js');
let ok=0;const t=async(n,fn)=>{try{await fn();ok++;console.log('  ok  '+n)}catch(e){console.log('FALHOU '+n+'\n'+e.stack);process.exitCode=1}};
const SEGREDO='segredo-do-webhook',TOKEN='APP_USR-token-secreto-123';

// Mercado Pago de mentira: guarda as chamadas e responde conforme o "estado" combinado no teste.
const novoMP=()=>{const mp={chamadas:[],preapprovals:{},pagamentos:{},falha:false,
 fetch:async(url,o={})=>{const u=new URL(url),corpo=o.body?JSON.parse(o.body):null,m=o.method||'GET';mp.chamadas.push({m,p:u.pathname,corpo,auth:o.headers&&o.headers.Authorization});
  const R=(s,j)=>({ok:s<400,status:s,json:async()=>j});
  if(mp.falha)return R(500,{message:'erro interno com '+TOKEN});
  if(m==='POST'&&u.pathname==='/preapproval'){const id='pre'+(Object.keys(mp.preapprovals).length+1);mp.preapprovals[id]={id,status:'pending',external_reference:corpo.external_reference,init_point:'https://mp.test/checkout?preapproval_id='+id,next_payment_date:null};return R(201,mp.preapprovals[id])}
  let x=/^\/preapproval\/(.+)$/.exec(u.pathname);
  if(x&&m==='GET')return mp.preapprovals[x[1]]?R(200,mp.preapprovals[x[1]]):R(404,{});
  if(x&&m==='PUT'){if(!mp.preapprovals[x[1]])return R(404,{});Object.assign(mp.preapprovals[x[1]],corpo);return R(200,mp.preapprovals[x[1]])}
  x=/^\/authorized_payments\/(.+)$/.exec(u.pathname);if(x&&m==='GET')return mp.pagamentos[x[1]]?R(200,mp.pagamentos[x[1]]):R(404,{});
  return R(404,{})}};return mp};
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'hc-'));
const mk=()=>{const d=tmp(),mp=novoMP();return{mp,s:arq.criar(path.join(d,'db.json')),cfg:{demo:false,cadastro:true,permitirReset:false,arquivos:disco.criar(path.join(d,'a')),mp:{token:TOKEN,secret:SEGREDO,siteUrl:'https://hotel.test',fetch:mp.fetch}}}};
const chamar=async(E,m,p,corpo,{cookie,headers={}}={})=>{const u=new URL('http://x'+p),h={host:'hotel.test',...headers};if(cookie)h.cookie=cookie;const r=await rotas.tratar(E.s,{method:m,path:u.pathname,query:u.searchParams,headers:h,corpo,seguro:true},E.cfg);r.c=r.cookie?r.cookie.split(';')[0]:cookie;return r};
const hotel=async(E,nome='Hotel Sol')=>{const r=await chamar(E,'POST','/api/auth/cadastro',{hotel:nome,nome:'Dono',usuario:'dono',senha:'senhaforte1'});const h=await E.s.hotelPorSlug(r.corpo.eu.hotel.slug);return{...r,hotelId:h.id}};
const aviso=(E,tipo,id,{segredo=SEGREDO,ts='1742505638683',rid='req-1'}={})=>{
 const idm=/^[a-z0-9]+$/i.test(id)?id.toLowerCase():id;const v1=crypto.createHmac('sha256',segredo).update(`id:${idm};request-id:${rid};ts:${ts};`).digest('hex');
 return chamar(E,'POST','/api/mp/webhook?data.id='+encodeURIComponent(id)+'&type='+tipo,{type:tipo,data:{id}},{headers:{'x-signature':`ts=${ts},v1=${v1}`,'x-request-id':rid}})};
const assin=async(E,hid)=>E.s.registro(hid,'assinatura','plano');
const assinar=async(E,a,plano='essencial')=>{const r=await chamar(E,'POST','/api/assinatura/criar',{plano,email:'dono@hotel.com'},{cookie:a.c});assert.equal(r.status,200,JSON.stringify(r.corpo));return r};
const autorizar=async(E,a,id='pre1',prox='2026-09-08T10:00:00.000-04:00')=>{E.mp.preapprovals[id].status='authorized';E.mp.preapprovals[id].next_payment_date=prox;return aviso(E,'subscription_preapproval',id)};
const vencer=async(E,hid)=>E.s.tx(hid,async tx=>{const a=(await tx.buscar([['assinatura','plano']])).get('assinatura\u0000plano');const est=await tx.estado();await tx.gravar([{lista:'assinatura',id:'plano',dados:{...a,status:'ativa',ate:'2020-01-01',venc:'2020-01-01'},u:Date.now()}],est.rev+1);await tx.definir({rev:est.rev+1})});

(async()=>{
await t('assinatura do aviso: aceita a certa, recusa segredo, id, data e cabeçalho errados',()=>{
 const sig=(seg,id,rid,ts)=>crypto.createHmac('sha256',seg).update(`id:${id};request-id:${rid};ts:${ts};`).digest('hex');
 const h=(v1,ts='111',rid='r1')=>({'x-signature':`ts=${ts},v1=${v1}`,'x-request-id':rid});
 assert.equal(cob.validarAssinatura('s',h(sig('s','abc','r1','111')),'abc'),true);
 assert.equal(cob.validarAssinatura('s',h(sig('s','abc','r1','111')),'ABC'),true); // id alfanumérico vai em minúsculas
 assert.equal(cob.validarAssinatura('s',h(sig('s','abc','r1','111')),'abd'),false);
 assert.equal(cob.validarAssinatura('outro',h(sig('s','abc','r1','111')),'abc'),false);
 assert.equal(cob.validarAssinatura('s',h(sig('s','abc','r1','111'),'222'),'abc'),false);
 assert.equal(cob.validarAssinatura('s',{},'abc'),false);assert.equal(cob.validarAssinatura('',h('x'),'abc'),false);
 assert.equal(cob.validarAssinatura('s',{'x-signature':'lixo','x-request-id':'r1'},'abc'),false)});

await t('hotel novo começa em teste de 14 dias',async()=>{
 const E=mk(),a=await hotel(E);const r=await assin(E,a.hotelId);
 assert.equal(r.status,'teste');assert.equal(r.plano,'profissional');assert.equal(r.ate,cob.somaDias(cob.hojeBR(),14));
 assert.equal(a.corpo.eu.acesso.ok,true);assert.equal(a.corpo.eu.acesso.estado,'teste')});

await t('criar assinatura: preço e plano vêm do servidor; devolve o link de pagamento',async()=>{
 const E=mk(),a=await hotel(E);
 const r=await chamar(E,'POST','/api/assinatura/criar',{plano:'essencial',email:'dono@hotel.com',preco:1,valor:1,transaction_amount:1},{cookie:a.c});
 assert.equal(r.status,200);assert.equal(r.corpo.url,'https://mp.test/checkout?preapproval_id=pre1');
 const c=E.mp.chamadas[0];assert.equal(c.m,'POST');assert.equal(c.p,'/preapproval');assert.equal(c.auth,'Bearer '+TOKEN);
 assert.equal(c.corpo.auto_recurring.transaction_amount,99);assert.equal(c.corpo.auto_recurring.currency_id,'BRL');assert.equal(c.corpo.auto_recurring.frequency_type,'months');
 assert.equal(c.corpo.external_reference,a.hotelId);assert.equal(c.corpo.payer_email,'dono@hotel.com');assert.equal(c.corpo.status,'pending');assert.equal(c.corpo.back_url,'https://hotel.test/?assinatura=retorno');
 const reg=await assin(E,a.hotelId);assert.equal(reg.mpId,'pre1');assert.equal(reg.planoNovo,'essencial');assert.equal(reg.status,'teste'); // continua no teste até autorizar
 assert.equal(reg.plano,'profissional')});

await t('criar assinatura: plano e e-mail inválidos, cobrança não configurada, só o gerente',async()=>{
 const E=mk(),a=await hotel(E);
 assert.equal((await chamar(E,'POST','/api/assinatura/criar',{plano:'gratis',email:'a@b.com'},{cookie:a.c})).status,400);
 assert.equal((await chamar(E,'POST','/api/assinatura/criar',{plano:'essencial',email:'sem-arroba'},{cookie:a.c})).status,400);
 assert.equal(E.mp.chamadas.length,0);
 const E2=mk();E2.cfg.mp.token='';const a2=await hotel(E2);assert.equal((await chamar(E2,'POST','/api/assinatura/criar',{plano:'essencial',email:'a@b.com'},{cookie:a2.c})).status,503);
 // funcionária não acessa
 await chamar(E,'POST','/api/sync',{rev:0,changes:{pessoas:[{id:'p_m',nome:'Maria',papel:'funcionario',u:2}]}},{cookie:a.c});
 await chamar(E,'POST','/api/auth/usuarios',{pessoaId:'p_m',login:'maria',senha:'temporaria1',papel:'funcionario'},{cookie:a.c});
 const m=await chamar(E,'POST','/api/auth/login',{hotel:a.corpo.eu.hotel.slug,usuario:'maria',senha:'temporaria1'});
 for(const[mt,p]of[['GET','/api/assinatura'],['POST','/api/assinatura/criar'],['POST','/api/assinatura/cancelar'],['POST','/api/assinatura/atualizar']])assert.equal((await chamar(E,mt,p,{plano:'essencial',email:'a@b.com'},{cookie:m.c})).status,403,p)});

await t('aviso assinado ativa o plano; repetir o aviso não muda nada',async()=>{
 const E=mk(),a=await hotel(E);await assinar(E,a);
 const r=await autorizar(E,a);assert.equal(r.status,200);
 const reg=await assin(E,a.hotelId);assert.equal(reg.status,'ativa');assert.equal(reg.plano,'essencial');assert.equal(reg.planoNovo,undefined);
 assert.equal(reg.venc,'2026-09-08');assert.equal(reg.ate,cob.somaDias('2026-09-08',cob.GRACA_DIAS));
 const antes=JSON.stringify(reg);await aviso(E,'subscription_preapproval','pre1',{rid:'req-2'});
 const dep=await assin(E,a.hotelId);assert.equal(dep.status,'ativa');assert.equal(dep.venc,reg.venc)});

await t('aviso sem assinatura válida ou do tipo errado não muda nada',async()=>{
 const E=mk(),a=await hotel(E);await assinar(E,a);E.mp.preapprovals.pre1.status='authorized';E.mp.preapprovals.pre1.next_payment_date='2026-09-08T10:00:00-04:00';
 assert.equal((await aviso(E,'subscription_preapproval','pre1',{segredo:'errado'})).status,401);
 assert.equal((await chamar(E,'POST','/api/mp/webhook?data.id=pre1&type=subscription_preapproval',{})).status,401);
 assert.equal((await assin(E,a.hotelId)).status,'teste');
 assert.equal((await aviso(E,'payment','123')).status,200);assert.equal((await aviso(E,'topic_chargebacks_wh','9')).status,200);
 assert.equal((await assin(E,a.hotelId)).status,'teste');
 const E2=mk();E2.cfg.mp.secret='';assert.equal((await aviso(E2,'subscription_preapproval','x')).status,503)});

await t('aviso de assinatura que não é a atual do hotel (ou de hotel inexistente) é ignorado',async()=>{
 const E=mk(),a=await hotel(E);await assinar(E,a);
 E.mp.preapprovals.estranha={id:'estranha',status:'authorized',external_reference:a.hotelId,next_payment_date:'2030-01-01T00:00:00Z'};
 E.mp.preapprovals.fantasma={id:'fantasma',status:'authorized',external_reference:'h_naoexiste',next_payment_date:'2030-01-01T00:00:00Z'};
 assert.equal((await aviso(E,'subscription_preapproval','estranha')).status,200);assert.equal((await aviso(E,'subscription_preapproval','fantasma')).status,200);
 assert.equal((await assin(E,a.hotelId)).status,'teste')});

await t('fatura recorrente entra no histórico de pagamentos, sem repetir',async()=>{
 const E=mk(),a=await hotel(E);await assinar(E,a);await autorizar(E,a);
 E.mp.pagamentos.ap1={id:'ap1',preapproval_id:'pre1',status:'processed',transaction_amount:99,date_created:'2026-08-08T10:00:00.000-04:00'};
 await aviso(E,'subscription_authorized_payment','ap1');await aviso(E,'subscription_authorized_payment','ap1',{rid:'req-9'});
 const reg=await assin(E,a.hotelId);assert.equal(reg.pagamentos.length,1);assert.deepEqual([reg.pagamentos[0].data,reg.pagamentos[0].valor,reg.pagamentos[0].status],['2026-08-08',99,'processed'])});

await t('cancelar: Mercado Pago cancela; o acesso continua até o fim do período pago',async()=>{
 const E=mk(),a=await hotel(E);await assinar(E,a);await autorizar(E,a,'pre1',cob.somaDias(cob.hojeBR(),20)+'T10:00:00.000-04:00');
 const r=await chamar(E,'POST','/api/assinatura/cancelar',{},{cookie:a.c});assert.equal(r.status,200);
 const put=E.mp.chamadas.find(c=>c.m==='PUT');assert.equal(put.p,'/preapproval/pre1');assert.equal(put.corpo.status,'cancelled');
 const reg=await assin(E,a.hotelId);assert.equal(reg.status,'cancelada');assert.ok(reg.ate>=cob.hojeBR());
 assert.equal((await chamar(E,'GET','/api/auth/eu',null,{cookie:a.c})).corpo.acesso.ok,true)});

await t('trocar de plano: o antigo segue valendo até o novo ser autorizado, depois é cancelado',async()=>{
 const E=mk(),a=await hotel(E);await assinar(E,a,'essencial');await autorizar(E,a,'pre1');
 await assinar(E,a,'profissional');let reg=await assin(E,a.hotelId);
 assert.equal(reg.mpId,'pre2');assert.equal(reg.mpIdAnterior,'pre1');assert.equal(reg.status,'ativa');assert.equal(reg.plano,'essencial');
 E.mp.preapprovals.pre1.status='cancelled';assert.equal((await aviso(E,'subscription_preapproval','pre1')).status,200);assert.equal((await assin(E,a.hotelId)).status,'ativa'); // aviso da antiga é ignorado
 await autorizar(E,a,'pre2','2026-10-08T10:00:00.000-04:00');reg=await assin(E,a.hotelId);
 assert.equal(reg.plano,'profissional');assert.equal(reg.mpIdAnterior,undefined);
 const canc=E.mp.chamadas.filter(c=>c.m==='PUT'&&c.p==='/preapproval/pre1');assert.equal(canc.length,1)});

await t('plano vencido: só leitura. Escrita, upload e novos acessos recebem 402; gerente ainda assina',async()=>{
 const E=mk(),a=await hotel(E);await vencer(E,a.hotelId);
 const eu=await chamar(E,'GET','/api/auth/eu',null,{cookie:a.c});assert.equal(eu.corpo.acesso.ok,false);assert.equal(eu.corpo.acesso.estado,'vencida');
 const w=await chamar(E,'POST','/api/sync',{rev:0,changes:{estoque:[{id:'e1',u:1}]}},{cookie:a.c});assert.equal(w.status,402);assert.equal(w.corpo.bloqueado,true);
 assert.equal((await chamar(E,'GET','/api/delta?since=0',null,{cookie:a.c})).status,200);assert.equal((await chamar(E,'GET','/api/ver',null,{cookie:a.c})).status,200);
 const JPG=Buffer.concat([Buffer.from([0xFF,0xD8,0xFF,0xE0]),Buffer.alloc(100,1)]).toString('base64');
 assert.equal((await chamar(E,'POST','/api/arquivos',{tipo:'image/jpeg',b64:JPG},{cookie:a.c})).status,402);
 assert.equal((await chamar(E,'POST','/api/auth/usuarios',{pessoaId:'x',login:'novo',senha:'12345678',papel:'funcionario'},{cookie:a.c})).status,402);
 assert.equal((await chamar(E,'GET','/api/assinatura',null,{cookie:a.c})).status,200);
 const c=await chamar(E,'POST','/api/assinatura/criar',{plano:'essencial',email:'dono@hotel.com'},{cookie:a.c});assert.equal(c.status,200);
 await autorizar(E,a,'pre1',cob.somaDias(cob.hojeBR(),25)+'T10:00:00.000-04:00');
 assert.equal((await chamar(E,'POST','/api/sync',{rev:0,changes:{estoque:[{id:'e1',u:1}]}},{cookie:a.c})).status,200)}); // pagou: volta a gravar

await t('plano vencido também trava o convidado',async()=>{
 const E=mk(),a=await hotel(E);
 await chamar(E,'POST','/api/sync',{rev:0,changes:{chamados:[{id:'cv1',autor:'x',status:'aberto',msgs:[],hist:[],convite:{token:'tok123abcd',fase:'visualizacao',validade:new Date(Date.now()+864e5).toISOString()},u:5}]}},{cookie:a.c});
 assert.equal((await chamar(E,'POST','/api/g/enviar',{t:'tok123abcd',chamado:{id:'cv1',status:'aberto',msgs:[],hist:[],convite:{token:'tok123abcd',interesse:'sim'}}})).status,200);
 await vencer(E,a.hotelId);
 assert.equal((await chamar(E,'POST','/api/g/enviar',{t:'tok123abcd',chamado:{id:'cv1',status:'aberto',msgs:[],hist:[],convite:{token:'tok123abcd',interesse:'nao'}}})).status,402);
 assert.equal((await chamar(E,'GET','/api/g/dados?t=tok123abcd')).status,200)});

await t('tolerância de 7 dias depois do vencimento; no oitavo dia trava',()=>{
 const hoje=cob.hojeBR(),a=(d)=>({plano:'essencial',status:'ativa',ate:d});
 assert.equal(cob.situacao(a(hoje),{}).ok,true);assert.equal(cob.situacao(a(cob.somaDias(hoje,-1)),{}).ok,false);
 const ate=cob.somaDias('2026-09-08',cob.GRACA_DIAS);assert.equal(ate,'2026-09-15');
 assert.equal(cob.situacao({status:'ativa',ate:'2026-09-15',plano:'essencial'},{},Date.parse('2026-09-15T12:00:00Z')).ok,true);
 assert.equal(cob.situacao({status:'ativa',ate:'2026-09-15',plano:'essencial'},{},Date.parse('2026-09-16T12:00:00Z')).ok,false)});

await t('hotel de demonstração nunca trava; hotel antigo sem data também não',()=>{
 assert.equal(cob.situacao({status:'ativa',ate:'2020-01-01',plano:'essencial'},{demo:true}).ok,true);
 assert.equal(cob.situacao({status:'ativa',plano:'essencial'},{demo:false}).ok,true);assert.equal(cob.situacao(null,{demo:false}).ok,true)});

await t('limites do plano valem no servidor: quartos e pessoas ativas',async()=>{
 const E=mk(),a=await hotel(E);await assinar(E,a,'essencial');await autorizar(E,a,'pre1',cob.somaDias(cob.hojeBR(),20)+'T10:00:00.000-04:00');
 const quartos=[...Array(16)].map((_,i)=>({id:'q'+i,ocupado:false,u:2}));
 let r=await chamar(E,'POST','/api/sync',{rev:0,changes:{quartos}},{cookie:a.c});
 assert.equal(r.status,200);assert.equal(r.corpo.negados.length,1);assert.equal(r.corpo.negados[0].motivo,'limite');assert.equal((await E.s.registros(a.hotelId,'quartos')).length,15);
 // editar quarto existente continua permitido
 r=await chamar(E,'POST','/api/sync',{rev:0,changes:{quartos:[{id:'q0',ocupado:true,u:9}]}},{cookie:a.c});assert.equal(r.corpo.negados,undefined);
 // pessoas: o gerente já é 1 de 5
 const ps=[...Array(5)].map((_,i)=>({id:'pp'+i,nome:'P'+i,papel:'funcionario',u:2}));
 r=await chamar(E,'POST','/api/sync',{rev:0,changes:{pessoas:ps}},{cookie:a.c});assert.equal(r.corpo.negados.length,1);assert.equal((await E.s.registros(a.hotelId,'pessoas')).filter(p=>p.ativo!==false).length,5);
 // inativas não contam; reativar além do limite é negado
 r=await chamar(E,'POST','/api/sync',{rev:0,changes:{pessoas:[{id:'pp0',nome:'P0',papel:'funcionario',ativo:false,u:9}]}},{cookie:a.c});assert.equal(r.corpo.negados,undefined);
 r=await chamar(E,'POST','/api/sync',{rev:0,changes:{pessoas:[{id:'novo',nome:'Novo',papel:'funcionario',u:9},{id:'pp0',nome:'P0',papel:'funcionario',ativo:true,u:20}]}},{cookie:a.c});
 assert.equal(r.corpo.negados.length,1)}); // só um dos dois cabe

await t('durante o teste valem os limites do plano Profissional',async()=>{
 const E=mk(),a=await hotel(E);
 const r=await chamar(E,'POST','/api/sync',{rev:0,changes:{quartos:[...Array(30)].map((_,i)=>({id:'q'+i,u:2}))}},{cookie:a.c});assert.equal(r.corpo.negados,undefined)});

await t('rotina diária recupera aviso perdido (inclusive de quem pagou ainda no teste)',async()=>{
 const E=mk(),a=await hotel(E);await assinar(E,a);
 E.mp.preapprovals.pre1.status='authorized';E.mp.preapprovals.pre1.next_payment_date='2026-09-08T10:00:00-04:00'; // o aviso nunca chegou
 assert.equal((await assin(E,a.hotelId)).status,'teste');
 const r=await cob.reconciliar(E.s,E.cfg);assert.equal(r.vistos,1);assert.equal(r.erros,0);
 const reg=await assin(E,a.hotelId);assert.equal(reg.status,'ativa');assert.equal(reg.plano,'essencial');
 const r2=await cob.reconciliar(E.s,E.cfg);assert.equal(r2.vistos,1);assert.equal((await assin(E,a.hotelId)).status,'ativa')});

await t('"Atualizar situação" (volta do pagamento) busca no Mercado Pago',async()=>{
 const E=mk(),a=await hotel(E);await assinar(E,a);E.mp.preapprovals.pre1.status='authorized';E.mp.preapprovals.pre1.next_payment_date='2026-09-08T10:00:00-04:00';
 const r=await chamar(E,'POST','/api/assinatura/atualizar',{},{cookie:a.c});assert.equal(r.status,200);assert.equal(r.corpo.assinatura.status,'ativa');assert.equal(r.corpo.acesso.plano,'essencial')});

await t('erro do Mercado Pago não vaza o token nem derruba o app',async()=>{
 const E=mk(),a=await hotel(E);E.mp.falha=true;
 const r=await chamar(E,'POST','/api/assinatura/criar',{plano:'essencial',email:'dono@hotel.com'},{cookie:a.c});
 assert.equal(r.status,502);assert.equal(JSON.stringify(r.corpo).includes(TOKEN),false);assert.equal((await assin(E,a.hotelId)).mpId,undefined)});

await t('GET /api/assinatura mostra plano, preços do servidor, uso e se a cobrança está pronta',async()=>{
 const E=mk(),a=await hotel(E);const r=await chamar(E,'GET','/api/assinatura',null,{cookie:a.c});
 assert.equal(r.corpo.planos.essencial.preco,99);assert.equal(r.corpo.planos.profissional.preco,249);assert.equal(r.corpo.cobrancaPronta,true);
 assert.deepEqual([r.corpo.uso.quartos,r.corpo.uso.pessoas],[0,1])});

console.log('\n'+ok+' testes de cobrança passaram');
})();
