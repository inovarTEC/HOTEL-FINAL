// Dados padrão e dados de exemplo. Usado pelo navegador (demonstração) e pelo servidor (hotel novo e demonstração).
const Padrao=(()=>{
const fresh=()=>({
 hotel:{nome:'Hotel Luxo Center'},
 pessoas:[
  {id:'p1',nome:'Ana Souza',papel:'supervisor',titulo:'Gerente'},
  {id:'p2',nome:'Maria Lima',papel:'funcionario',titulo:'Camareira'},
  {id:'p3',nome:'Carlos Silva',papel:'profissional',titulo:'Eletricista',esp:['eletrica']},
  {id:'p4',nome:'Paulo Reis',papel:'profissional',titulo:'Refrigerista',esp:['ar']},
  {id:'p5',nome:'Rui Alves',papel:'profissional',titulo:'Faz-tudo',esp:['eletrica','hidraulica','moveis']}],
 locais:['Apto 101','Apto 102','Apto 103','Apto 201','Apto 202','Apto 203','Corredor 1º andar','Corredor 2º andar','Recepção','Restaurante','Piscina'],
 catalogo:[
  {id:'eletrica',nome:'Elétrica',itens:[{n:'Lâmpada queimada',p:3},{n:'Tomada sem energia',p:2},{n:'Chuveiro elétrico não esquenta',p:2},{n:'Disjuntor desarmando',p:1}]},
  {id:'hidraulica',nome:'Hidráulica',itens:[{n:'Vazamento',p:1},{n:'Descarga com defeito',p:2},{n:'Ralo entupido',p:2},{n:'Torneira pingando',p:3}]},
  {id:'ar',nome:'Ar-condicionado',itens:[{n:'Não liga',p:2},{n:'Não gela',p:2},{n:'Pinga água',p:3},{n:'Barulho',p:3}]},
  {id:'tv',nome:'TV e internet',itens:[{n:'TV sem sinal',p:2},{n:'Wi-Fi sem sinal',p:2},{n:'Controle com defeito',p:3}]},
  {id:'moveis',nome:'Móveis e portas',itens:[{n:'Fechadura ou porta',p:2},{n:'Gaveta ou cama quebrada',p:3},{n:'Janela ou cortina',p:3}]},
  {id:'piscina',nome:'Piscina',itens:[{n:'Água turva',p:2},{n:'Bomba ou filtro',p:1},{n:'Iluminação',p:3}]}],
 chamados:[],convidados:[],limpezas:[],presencas:[],modelos:[],assinatura:[],imoveis:[],tipos:[],ambientes:[],sugestoes:[],auditoria:[],leituras:[],equipamentos:[],planos:[],contratos:[],estoque:[],movs:[],regras:[],liberacoes:[],hospedagens:[],pecas:[],lancamentos:[],despesas:[],compras:[],ferramentas:[],arquivos:[],quartos:['Apto 101','Apto 102','Apto 103','Apto 201','Apto 202','Apto 203'].map(id=>({id,ocupado:['Apto 102','Apto 201','Apto 203'].includes(id),u:1})),seq:1});
const CATALOGO_PADRAO=()=>fresh().catalogo;
// Sequência de dados de exemplo (só demonstração). R = regras.js
const semear=(db,R)=>{
 if(!db.chamados.length)R.seed(db);
 if(db.pessoas.some(p=>!p.dias))R.seedEscala(db);
 if(!db.modelos.length||!db.assinatura.length)R.seedGestao(db);
 if(db.catalogo.some(k=>!db.modelos.some(m=>m.id==='area_'+k.id)))R.seedAreas(db);
 if(!db.pessoas.some(p=>p.id==='p6'))R.seedRecepcao(db);
 if(!db.imoveis.length)R.seed7a(db);
 if(!db.equipamentos.length&&!db.planos.length)R.seed7b(db);
 if(!db.estoque.length)R.seed7c(db);
 if(!db.pecas.length)R.seedPecas(db);
 if(!R.regra(db,'seedF3',false))R.seedF3(db);
 if(db.pessoas.some(p=>p.id==='p1'&&p.papel==='supervisor')||!db.pessoas.some(p=>p.id==='p7'))R.migrarPapeis(db);
 if(!db.limpezas.length)R.seedLimpezas(db);
 if(!R.regra(db,'seedF2',false))R.seedF2(db)};
return{fresh,CATALOGO_PADRAO,semear}})();
if(typeof module!=='undefined')module.exports=Padrao;
