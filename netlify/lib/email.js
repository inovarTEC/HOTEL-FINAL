// Envio de e-mail pelo Resend (https://resend.com). Troque este arquivo para usar outro serviço.
function criar({chave,de,fetch:f}){
 const http=f||fetch;
 return{
  pronto:!!(chave&&de),
  async enviar({para,assunto,texto,html}){
   if(!chave||!de)throw new Error('E-mail não configurado.');
   const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),10000);
   try{
    const r=await http('https://api.resend.com/emails',{method:'POST',headers:{'Authorization':'Bearer '+chave,'Content-Type':'application/json'},body:JSON.stringify({from:de,to:[para],subject:assunto,text:texto,html}),signal:ctl.signal});
    if(!r.ok)throw new Error('O serviço de e-mail recusou o envio (status '+r.status+').');
   }finally{clearTimeout(t)}}}}
module.exports={criar};
