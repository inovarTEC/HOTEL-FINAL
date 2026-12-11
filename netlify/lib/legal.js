// Termos de uso e privacidade: versão em vigor e dados da empresa (legal/empresa.json).
// Mude TERMOS_VERSAO quando os textos mudarem: todos precisam aceitar de novo.
const TERMOS_VERSAO='2026-12-10';
let empresa=null;
try{empresa=require('../../legal/empresa.json')}catch(e){}
// "Pronto" = nenhum campo ainda com [PREENCHER...].
const empresaPronta=()=>!!empresa&&Object.values(empresa).every(v=>typeof v==='string'&&v.trim()&&!/\[|\]|preencher/i.test(v));
module.exports={TERMOS_VERSAO,empresaPronta,empresa:()=>empresa};
