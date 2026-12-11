// Servidor local: entrega o site e usa as mesmas rotas e regras da função da Netlify.
// Modo demonstração: hotel "demo" com usuários ana, lucia, maria, carlos, paulo, rui e bia (senha demo1234).
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const rotas=require('./netlify/lib/rotas.js'),arquivo=require('./netlify/lib/store-arquivo.js'),demo=require('./netlify/lib/demo.js'),disco=require('./netlify/lib/arquivos-disco.js'),email=require('./netlify/lib/email.js'),push=require('./netlify/lib/push.js');
const PORT=process.env.PORT||8000;
const store=arquivo.criar(path.join(__dirname,'data','db.json'));
const cfg={demo:process.env.DEMO!=='0',cadastro:true,codigoCadastro:process.env.CODIGO_CADASTRO||'',permitirReset:true,exigeAceite:true,suporte:process.env.SUPORTE_CONTATO||'',arquivos:disco.criar(path.join(__dirname,'data','arquivos')),backups:disco.criar(path.join(__dirname,'data','backups')),siteUrl:(process.env.SITE_URL||'').replace(/\/$/,''),
 email:process.env.RESEND_API_KEY?email.criar({chave:process.env.RESEND_API_KEY,de:process.env.EMAIL_FROM||''}):{pronto:true,enviar:async m=>{console.log('\n[e-mail de teste para '+m.para+']\n'+m.assunto+'\n'+m.texto+'\n')}}, // sem chave: o e-mail aparece aqui no terminal
 mp:{token:process.env.MP_ACCESS_TOKEN||'',secret:process.env.MP_WEBHOOK_SECRET||'',siteUrl:(process.env.SITE_URL||'').replace(/\/$/,'')}};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const lan=()=>Object.values(os.networkInterfaces()).flat().filter(i=>i&&i.family==='IPv4'&&!i.internal).map(i=>i.address);
const send=(res,code,body,type='application/json',extra={})=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store',...extra});res.end(typeof body==='string'||Buffer.isBuffer(body)?body:JSON.stringify(body))};
const lerCorpo=req=>new Promise((ok,no)=>{let b='';req.on('data',d=>{b+=d;if(b.length>8e6){no(new Error('grande'));req.destroy()}});req.on('end',()=>ok(b));req.on('error',no)});
try{if(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY)cfg.push=push.criarEnvio(require('web-push'),{subject:process.env.VAPID_SUBJECT||'mailto:suporte@exemplo.com',publicKey:process.env.VAPID_PUBLIC_KEY,privateKey:process.env.VAPID_PRIVATE_KEY})}catch(e){console.log('Avisos no celular desligados (rode npm install para instalar web-push).')}
const pronto=cfg.demo?demo.iniciarDemo(store):Promise.resolve();
http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://x');
 if(u.pathname.startsWith('/api/')){
  try{
   await pronto;
   let corpo={};
   if(req.method==='POST'){try{corpo=JSON.parse(await lerCorpo(req)||'{}')}catch(e){return send(res,400,{erro:'JSON inválido'})}}
   const r=await rotas.tratar(store,{method:req.method,path:u.pathname,query:u.searchParams,headers:req.headers,corpo,seguro:false},cfg);
   if(r.binario)return send(res,200,r.binario.buf,r.binario.tipo,{'Cache-Control':'private, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'});
   return send(res,r.status,r.corpo,'application/json',{...(r.cookie?{'Set-Cookie':r.cookie}:{}),...(r.arquivoNome?{'Content-Disposition':'attachment; filename="'+r.arquivoNome.replace(/[^A-Za-z0-9._-]/g,'_')+'"'}:{})})
  }catch(e){console.error(e);return send(res,500,{erro:'Erro interno'})}}
 const f=path.join(__dirname,decodeURIComponent(u.pathname==='/'?'index.html':u.pathname));
 if(!f.startsWith(__dirname+path.sep)||/[\\/](data|node_modules|netlify|test)[\\/]|server\.js$/.test(f))return send(res,404,'Não encontrado','text/plain');
 fs.readFile(f,(e,d)=>e?send(res,404,'Não encontrado','text/plain'):send(res,200,d,types[path.extname(f)]||'application/octet-stream'));
}).listen(PORT,'0.0.0.0',()=>{
 console.log('\nHotel Task rodando.\n  Neste computador: http://localhost:'+PORT);
 lan().forEach(ip=>console.log('  No celular (mesmo Wi-Fi): http://'+ip+':'+PORT));
 if(cfg.demo)console.log('\nModo demonstração. Hotel: demo · usuários: ana (gerente), lucia, maria, carlos, paulo, rui, bia · senha: '+demo.SENHA_DEMO);
 console.log('\nSe o celular não abrir, libere o Node no firewall do Windows (rede privada).\n')});
