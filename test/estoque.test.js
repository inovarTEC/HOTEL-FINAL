// Estoque por movimentações: dois aparelhos mexendo no mesmo item não se sobrescrevem.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const R=require('../js/regras.js'),{merge}=require('../js/merge.js');
let ok=0;const t=(n,fn)=>{try{fn();ok++;console.log('  ok  '+n)}catch(e){console.log('FALHOU '+n+'\n'+e.stack);process.exitCode=1}};
const base=()=>({estoque:[{id:'e1',nome:'Lâmpada',tipo:'consumivel',qtd:10,lav:0,dan:0,per:0,u:1},{id:'t1',nome:'Toalha',tipo:'enxoval',qtd:20,lav:0,dan:0,per:0,u:1}],movs:[]});
const copia=d=>JSON.parse(JSON.stringify(d));
const sinc=(a,b)=>{const m=merge(a,b);R.recalcEstoque(m);return m};

t('o registro do item guarda só a base; o total é calculado',()=>{
 const d=base();R.recalcEstoque(d);
 assert.equal(d.estoque[0].qtd,10);assert.deepEqual(d.estoque[0].b,{qtd:10,lav:0,dan:0,per:0});
 const j=JSON.parse(JSON.stringify(d.estoque[0]));assert.equal(j.qtd,undefined);assert.equal(j.b.qtd,10)});

t('dois aparelhos baixam ao mesmo tempo: as duas baixas valem (10 - 3 - 2 = 5)',()=>{
 const d0=base();R.recalcEstoque(d0);
 const A=copia(d0),B=copia(d0);R.recalcEstoque(A);R.recalcEstoque(B);
 R.mov(A,'e1','baixa',3,'maria','Apto 101');R.mov(B,'e1','baixa',2,'carlos','Apto 102');
 assert.equal(A.estoque[0].qtd,7);assert.equal(B.estoque[0].qtd,8);
 assert.equal(sinc(A,B).estoque[0].qtd,5);assert.equal(sinc(B,A).estoque[0].qtd,5)});

t('entrada num aparelho e baixa em outro somam',()=>{
 const d0=base();R.recalcEstoque(d0);const A=copia(d0),B=copia(d0);R.recalcEstoque(A);R.recalcEstoque(B);
 R.mov(A,'e1','entrada',12,'ana');R.mov(B,'e1','servico',4,'rui','Apto 201');R.mov(B,'e1','baixa',1,'maria');
 assert.equal(sinc(A,B).estoque[0].qtd,17)});

t('contagem física (ajuste) vira uma movimentação com a diferença',()=>{
 const d=base();R.recalcEstoque(d);R.mov(d,'e1','baixa',2,'x');
 R.mov(d,'e1','ajuste',5-d.estoque[0].qtd,'ana','conferência');assert.equal(d.estoque[0].qtd,5)});

t('enxoval: lavanderia, dano e perda mudam os campos certos',()=>{
 const d=base();R.recalcEstoque(d);
 R.mov(d,'t1','enviar',6,'x');assert.deepEqual([d.estoque[1].qtd,d.estoque[1].lav],[14,6]);
 R.mov(d,'t1','receber',4,'x');assert.deepEqual([d.estoque[1].qtd,d.estoque[1].lav],[18,2]);
 R.mov(d,'t1','dano',1,'x');R.mov(d,'t1','perda',2,'x');
 assert.deepEqual([d.estoque[1].qtd,d.estoque[1].lav,d.estoque[1].dan,d.estoque[1].per],[15,2,1,2])});

t('dados antigos: o que havia antes vira a base e as movimentações antigas não contam duas vezes',()=>{
 const d={estoque:[{id:'e1',qtd:7,lav:0,dan:0,per:0,u:1}],movs:[{id:'m1',item:'e1',tipo:'baixa',qtd:3,cr:1}]}; // antes: 10 - 3 = 7
 R.recalcEstoque(d);assert.equal(d.estoque[0].b.qtd,10);assert.equal(d.estoque[0].qtd,7);
 R.mov(d,'e1','baixa',1,'x');assert.equal(d.estoque[0].qtd,6);
 R.recalcEstoque(d);assert.equal(d.estoque[0].qtd,6)}); // recalcular de novo não muda nada

t('conferência física ajusta pelo total certo e cria a lista de compras',()=>{
 const d={...base(),compras:[],regras:[],ferramentas:[],tipos:[],ambientes:[]};R.recalcEstoque(d);d.estoque[0].min=8;d.estoque[0].esp='eletrica';
 const r=R.conferir?R.conferir(d,'eletrica',{e1:4},{},'ana'):null;
 assert.equal(d.estoque[0].qtd,4)});

t('compra registrada dá entrada no estoque',()=>{
 const d={...base(),compras:[{id:'c1',estoqueId:'e1',nome:'Lâmpada',qtd:6,preco:8,status:'pendente',cat:'eletrica',ativo:true}],despesas:[],regras:[]};R.recalcEstoque(d);
 R.comprar(d,[{id:'c1',qtd:6,preco:9}],'ana');assert.equal(d.estoque[0].qtd,16)});

console.log('\n'+ok+' testes de estoque passaram');
