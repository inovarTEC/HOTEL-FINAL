// Senhas (scrypt) e códigos de sessão. Sem dependências externas.
const crypto=require('crypto');
const scrypt=(s,salt)=>new Promise((ok,no)=>crypto.scrypt(s,salt,64,{N:16384,r:8,p:1,maxmem:64*1024*1024},(e,k)=>e?no(e):ok(k)));
async function hashSenha(s){const salt=crypto.randomBytes(16);const k=await scrypt(String(s),salt);return'scrypt$'+salt.toString('base64')+'$'+k.toString('base64')}
async function conferirSenha(s,h){
 const[t,sa,ha]=String(h||'').split('$');
 if(t!=='scrypt'||!sa||!ha){await scrypt(String(s),Buffer.alloc(16));return false} // gasta o mesmo tempo, para não revelar se o usuário existe
 const k=await scrypt(String(s),Buffer.from(sa,'base64')),e=Buffer.from(ha,'base64');
 return e.length===k.length&&crypto.timingSafeEqual(e,k)}
const novoToken=()=>crypto.randomBytes(32).toString('base64url');
const resumo=t=>crypto.createHash('sha256').update(String(t)).digest('hex');
const igual=(a,b)=>{a=Buffer.from(String(a));b=Buffer.from(String(b));return a.length===b.length&&crypto.timingSafeEqual(a,b)};
const aleatorio=n=>crypto.randomBytes(n).toString('hex');
module.exports={hashSenha,conferirSenha,novoToken,resumo,igual,aleatorio};
