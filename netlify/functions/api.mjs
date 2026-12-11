// Netlify Function: rotas /api/* do Hotel Task. Dados no Netlify Database (Postgres), arquivos no Netlify Blobs.
import {getDatabase} from '@netlify/database';
import {getStore} from '@netlify/blobs';
import rotas from '../lib/rotas.js';
import pg from '../lib/store-pg.js';
import demo from '../lib/demo.js';
import blobs from '../lib/arquivos-blobs.js';
import email from '../lib/email.js';
import push from '../lib/push.js';

let store=null,pronto=null,cfgCache=null;
const armazem=()=>store||(store=pg.criar(getDatabase()));
const jsonErr=(status,erro)=>new Response(JSON.stringify({erro}),{status,headers:{'Content-Type':'application/json'}});

async function montarConfig(){
 if(cfgCache)return cfgCache;
 const e=process.env,c={
  demo:e.DEMO==='1',                       // hotel de demonstração (não use em produção)
  cadastro:e.CADASTRO_ABERTO==='1',        // permite criar hotéis novos
  codigoCadastro:e.CODIGO_CADASTRO||'',    // se definido, o cadastro exige este código
  permitirReset:e.ALLOW_RESET==='1',
  exigeAceite:e.DEMO!=='1',                // quem cria conta precisa aceitar os termos
  exigeLegal:e.DEMO!=='1'&&e.PERMITIR_SEM_DADOS_LEGAIS!=='1', // só aceita cadastros com legal/empresa.json preenchido
  suporte:e.SUPORTE_CONTATO||'',           // e-mail, WhatsApp (só números) ou link
  siteUrl:(e.SITE_URL||'').replace(/\/$/,''),            // vazio = usa o endereço pelo qual a pessoa acessou (certo também nos deploy previews)
  arquivos:blobs.criar(getStore,'hotel-arquivos'),
  backups:blobs.criar(getStore,'hotel-backups'),
  mp:{token:e.MP_ACCESS_TOKEN||'',secret:e.MP_WEBHOOK_SECRET||'',siteUrl:(e.SITE_URL||'').replace(/\/$/,'')},
  email:email.criar({chave:e.RESEND_API_KEY||'',de:e.EMAIL_FROM||''})};
 if(e.VAPID_PUBLIC_KEY&&e.VAPID_PRIVATE_KEY){
  const lib=(await import('web-push')).default;
  c.push=push.criarEnvio(lib,{subject:e.VAPID_SUBJECT||'mailto:suporte@exemplo.com',publicKey:e.VAPID_PUBLIC_KEY,privateKey:e.VAPID_PRIVATE_KEY})}
 return cfgCache=c}

export default async (req)=>{
 const url=new URL(req.url);
 try{
  const st=armazem(),c=await montarConfig();
  if(c.demo)await (pronto||(pronto=demo.iniciarDemo(st)));
  let corpo={};
  if(req.method==='POST'){try{corpo=await req.json()}catch(e){return jsonErr(400,'JSON inválido')}}
  const r=await rotas.tratar(st,{method:req.method,path:url.pathname,query:url.searchParams,headers:Object.fromEntries(req.headers),corpo,seguro:url.protocol==='https:'},c);
  const h=new Headers({'Content-Type':'application/json','Cache-Control':'no-store'});
  if(r.cookie)h.append('Set-Cookie',r.cookie);
  if(r.arquivoNome)h.set('Content-Disposition','attachment; filename="'+r.arquivoNome.replace(/[^A-Za-z0-9._-]/g,'_')+'"');
  if(r.binario)return new Response(r.binario.buf,{status:200,headers:{'Content-Type':r.binario.tipo,'Cache-Control':'private, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}});
  return new Response(JSON.stringify(r.corpo),{status:r.status,headers:h});
 }catch(e){console.error('api',url.pathname,e);return jsonErr(500,'Erro interno')}
};
export const config={path:'/api/*'};
