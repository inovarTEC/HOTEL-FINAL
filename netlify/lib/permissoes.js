// Quem pode ler e gravar o quê. Vale no servidor: a tela esconder um botão não basta.
const {LISTAS}=require('../../js/merge.js');
const PAPEIS=['gerente','supervisor','recepcao','funcionario','profissional'];
const COMUNS=['pessoas','catalogo','modelos','tipos','ambientes','imoveis','regras','assinatura','quartos'];
const LEIT={
 gerente:'*',
 supervisor:{negar:['despesas','arquivos','contratos','compras','auditoria']},
 recepcao:{permitir:[...COMUNS,'hospedagens','liberacoes','limpezas','presencas','chamados']},
 funcionario:{permitir:[...COMUNS,'limpezas','presencas','chamados','estoque','movs','liberacoes','hospedagens']},
 profissional:{permitir:[...COMUNS,'chamados','presencas','lancamentos','estoque','movs','pecas','ferramentas','equipamentos']}};
const ESCR={
 supervisor:['chamados','limpezas','quartos','presencas','sugestoes','leituras','equipamentos','planos','estoque','movs','liberacoes','hospedagens','pecas','lancamentos','convidados','auditoria','ferramentas'],
 recepcao:['quartos','hospedagens','liberacoes','limpezas','presencas','auditoria','chamados'],
 funcionario:['chamados','limpezas','presencas','estoque','movs','auditoria','leituras'],
 profissional:['chamados','lancamentos','estoque','movs','presencas','pecas','ferramentas','auditoria','leituras']};

function podeLerLista(papel,lista){
 const r=LEIT[papel];if(!r||!LISTAS.includes(lista))return false;
 if(r==='*')return true;if(r.negar)return!r.negar.includes(lista);return r.permitir.includes(lista)}

// Devolve o registro como o perfil pode ver (ou null se não pode ver).
function filtrarLeitura(papel,pessoaId,lista,r){
 if(!podeLerLista(papel,lista))return null;
 if(papel==='gerente')return r;
 if(lista==='pessoas'){const{salario,vinculo,exSal,...p}=r;return p}
 if(papel==='supervisor')return r;
 if(lista==='chamados'){
  if(papel==='recepcao'){const{msgs,mat,resultado,convite,fechado,...c}=r;return c}
  if(papel==='funcionario')return r.autor===pessoaId?r:null;
  if(papel==='profissional')return r.responsavel===pessoaId?r:null}
 if(lista==='limpezas'&&papel==='funcionario')return r.resp===pessoaId?r:null;
 if(lista==='presencas')return r.pessoa===pessoaId?r:null;
 if(lista==='lancamentos'&&papel==='profissional')return r.pessoa===pessoaId?r:null;
 return r}

function podeEscrever(papel,pessoaId,lista,existente,novo){
 if(!LISTAS.includes(lista)||lista==='assinatura')return false; // plano e cobrança só o servidor altera
 if(papel==='gerente')return true;
 const ok=ESCR[papel];if(!ok||!ok.includes(lista))return false;
 if(papel==='supervisor')return true;
 const eu=pessoaId;
 if(lista==='chamados'){
  if(existente)return existente.autor===eu||(papel==='profissional'&&existente.responsavel===eu);
  return novo.autor===eu}
 if(lista==='limpezas'&&papel==='funcionario')return!!existente&&existente.resp===eu;
 if(lista==='presencas')return novo.pessoa===eu&&(!existente||existente.pessoa===eu);
 if(lista==='lancamentos')return novo.pessoa===eu&&(!existente||existente.pessoa===eu);
 return true}

module.exports={PAPEIS,podeLerLista,filtrarLeitura,podeEscrever};
