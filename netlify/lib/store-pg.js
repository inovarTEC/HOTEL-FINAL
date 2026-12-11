// Armazém no Netlify Database (Postgres). Recebe o objeto de getDatabase() (precisa de db.pool).
const SEP='\u0000';
function criar(db){
 const q=(c,sql,p)=>c.query(sql,p);
 const U=r=>r?{hotelId:r.hotel_id,id:r.id,pessoaId:r.pessoa_id,login:r.login,email:r.email||null,papel:r.papel,senhaHash:r.senha_hash,ativo:r.ativo,falhas:r.falhas,bloqueadoAte:Number(r.bloqueado_ate),trocarSenha:r.trocar_senha,aceiteVersao:r.aceite_versao||null,aceiteEm:r.aceite_em==null?null:Number(r.aceite_em)}:null;
 return{

  // ----- contas
  async hotelPorSlug(slug){const r=await db.pool.query('SELECT id,slug,nome,demo FROM hoteis WHERE slug=$1',[slug]);return r.rows[0]||null},
  async hotelPorId(id){const r=await db.pool.query('SELECT id,slug,nome,demo FROM hoteis WHERE id=$1',[id]);return r.rows[0]||null},
  async criarHotel({id,slug,nome,demo}){await db.pool.query('INSERT INTO hoteis(id,slug,nome,demo) VALUES($1,$2,$3,$4) ON CONFLICT (id) DO UPDATE SET slug=EXCLUDED.slug,nome=EXCLUDED.nome,demo=EXCLUDED.demo',[id,slug,nome,!!demo]);return{id,slug,nome,demo:!!demo}},
  async usuarioPorLogin(h,login){return U((await db.pool.query('SELECT * FROM usuarios WHERE hotel_id=$1 AND login=$2',[h,login])).rows[0])},
  async usuarioPorId(h,id){return U((await db.pool.query('SELECT * FROM usuarios WHERE hotel_id=$1 AND id=$2',[h,id])).rows[0])},
  async listarUsuarios(h){return(await db.pool.query('SELECT * FROM usuarios WHERE hotel_id=$1 ORDER BY login',[h])).rows.map(U)},
  async criarUsuario(u){await db.pool.query('INSERT INTO usuarios(hotel_id,id,pessoa_id,login,papel,senha_hash,ativo,falhas,bloqueado_ate,trocar_senha,email,aceite_versao,aceite_em) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',[u.hotelId,u.id,u.pessoaId,u.login,u.papel,u.senhaHash,u.ativo!==false,u.falhas||0,u.bloqueadoAte||0,!!u.trocarSenha,u.email||null,u.aceiteVersao||null,u.aceiteEm||null])},
  async atualizarUsuario(h,id,p){const col={pessoaId:'pessoa_id',login:'login',papel:'papel',senhaHash:'senha_hash',ativo:'ativo',falhas:'falhas',bloqueadoAte:'bloqueado_ate',trocarSenha:'trocar_senha',email:'email',aceiteVersao:'aceite_versao',aceiteEm:'aceite_em'},ks=Object.keys(p).filter(k=>col[k]);if(!ks.length)return;await db.pool.query('UPDATE usuarios SET '+ks.map((k,i)=>col[k]+'=$'+(i+3)).join(',')+' WHERE hotel_id=$1 AND id=$2',[h,id,...ks.map(k=>p[k])])},
  async excluirHotel(id){const q=(s)=>db.pool.query(s,[id]);await q('DELETE FROM push_inscricoes WHERE hotel_id=$1');await q('DELETE FROM sessoes WHERE hotel_id=$1');await q('DELETE FROM redefinicoes WHERE hotel_id=$1');await q('DELETE FROM hoteis WHERE id=$1')},
  async registrarExclusao(id){await db.pool.query('INSERT INTO exclusoes(hotel_id,criado_em) VALUES($1,$2) ON CONFLICT (hotel_id) DO NOTHING',[id,Date.now()])},
  async listarExclusoes(){return(await db.pool.query('SELECT hotel_id,criado_em FROM exclusoes')).rows.map(r=>({hotelId:r.hotel_id,criadoEm:Number(r.criado_em)}))},
  async apagarExclusao(id){await db.pool.query('DELETE FROM exclusoes WHERE hotel_id=$1',[id])},
  async todosHoteis(){return(await db.pool.query('SELECT id,slug,nome,demo FROM hoteis')).rows},
  async criarRedefinicao(r){await db.pool.query('INSERT INTO redefinicoes(hash,hotel_id,usuario_id,expira,criado_em) VALUES($1,$2,$3,$4,$5)',[r.hash,r.hotelId,r.usuarioId,r.expira,r.criadoEm]);await db.pool.query('DELETE FROM redefinicoes WHERE expira<$1',[Date.now()])},
  async redefinicaoPorHash(h){const r=(await db.pool.query('SELECT * FROM redefinicoes WHERE hash=$1 AND expira>$2',[h,Date.now()])).rows[0];return r?{hash:r.hash,hotelId:r.hotel_id,usuarioId:r.usuario_id,expira:Number(r.expira),criadoEm:Number(r.criado_em)}:null},
  async contarRedefinicoes(hid,uid,desde){return Number((await db.pool.query('SELECT count(*) AS n FROM redefinicoes WHERE hotel_id=$1 AND usuario_id=$2 AND criado_em>=$3',[hid,uid,desde])).rows[0].n)},
  async apagarRedefinicao(h){await db.pool.query('DELETE FROM redefinicoes WHERE hash=$1',[h])},
  async apagarRedefinicoesDe(hid,uid){await db.pool.query('DELETE FROM redefinicoes WHERE hotel_id=$1 AND usuario_id=$2',[hid,uid])},
  async salvarPush(p){await db.pool.query('INSERT INTO push_inscricoes(endpoint,hotel_id,usuario_id,p256dh,auth,criado_em) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT (endpoint) DO UPDATE SET hotel_id=EXCLUDED.hotel_id,usuario_id=EXCLUDED.usuario_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth',[p.endpoint,p.hotelId,p.usuarioId,p.p256dh,p.auth,p.criadoEm||Date.now()])},
  async apagarPush(endpoint){await db.pool.query('DELETE FROM push_inscricoes WHERE endpoint=$1',[endpoint])},
  async apagarPushDe(hid,uid,endpoint){if(endpoint)await db.pool.query('DELETE FROM push_inscricoes WHERE hotel_id=$1 AND usuario_id=$2 AND endpoint=$3',[hid,uid,endpoint]);else await db.pool.query('DELETE FROM push_inscricoes WHERE hotel_id=$1 AND usuario_id=$2',[hid,uid])},
  async listarPush(hid,uids){if(!uids.length)return[];return(await db.pool.query('SELECT endpoint,hotel_id,usuario_id,p256dh,auth FROM push_inscricoes WHERE hotel_id=$1 AND usuario_id=ANY($2::text[])',[hid,uids])).rows.map(r=>({endpoint:r.endpoint,hotelId:r.hotel_id,usuarioId:r.usuario_id,p256dh:r.p256dh,auth:r.auth}))},
  async criarSessao(s){await db.pool.query('INSERT INTO sessoes(hash,hotel_id,usuario_id,expira) VALUES($1,$2,$3,$4)',[s.hash,s.hotelId,s.usuarioId,s.expira]);await db.pool.query('DELETE FROM sessoes WHERE expira<$1',[Date.now()])},
  async sessaoPorHash(h){const r=(await db.pool.query('SELECT hash,hotel_id,usuario_id,expira FROM sessoes WHERE hash=$1 AND expira>$2',[h,Date.now()])).rows[0];return r?{hash:r.hash,hotelId:r.hotel_id,usuarioId:r.usuario_id,expira:Number(r.expira)}:null},
  async apagarSessao(h){await db.pool.query('DELETE FROM sessoes WHERE hash=$1',[h])},
  async apagarSessoesDe(h,uid){await db.pool.query('DELETE FROM sessoes WHERE hotel_id=$1 AND usuario_id=$2',[h,uid])},
  async chamadoPorToken(t){if(!t)return null;const r=(await db.pool.query("SELECT hotel_id,dados FROM registros WHERE lista='chamados' AND dados->'convite'->>'token'=$1 LIMIT 1",[t])).rows[0];return r?{hotelId:r.hotel_id,dados:r.dados}:null},
  async todosRegistros(lista){return(await db.pool.query('SELECT hotel_id,dados FROM registros WHERE lista=$1',[lista])).rows.map(x=>({hotelId:x.hotel_id,dados:x.dados}))},
  async registro(h,lista,id){const r=(await db.pool.query('SELECT dados FROM registros WHERE hotel_id=$1 AND lista=$2 AND id=$3',[h,lista,id])).rows[0];return r?r.dados:null},
  async registros(h,lista){return(await db.pool.query('SELECT dados FROM registros WHERE hotel_id=$1 AND lista=$2',[h,lista])).rows.map(x=>x.dados)},
  async estadoRapido(id){
   const r=await db.pool.query('SELECT rev,epoch FROM hoteis WHERE id=$1',[id]);
   return r.rows[0]?{rev:Number(r.rows[0].rev),epoch:Number(r.rows[0].epoch)}:{rev:0,epoch:1}},
  async tx(id,fn){
   const c=await db.pool.connect();
   try{
    await q(c,'BEGIN');
    await q(c,'INSERT INTO hoteis(id) VALUES($1) ON CONFLICT (id) DO NOTHING',[id]);
    const e=(await q(c,'SELECT rev,epoch,meta FROM hoteis WHERE id=$1 FOR UPDATE',[id])).rows[0];
    let estado={rev:Number(e.rev),epoch:Number(e.epoch),meta:e.meta||{}};
    const r=await fn({
     async estado(){return estado},
     async buscar(pares){
      const m=new Map();if(!pares.length)return m;
      const rs=await q(c,'SELECT r.lista,r.id,r.dados FROM registros r JOIN unnest($2::text[],$3::text[]) AS k(lista,id) ON r.lista=k.lista AND r.id=k.id WHERE r.hotel_id=$1',[id,pares.map(p=>p[0]),pares.map(p=>p[1])]);
      for(const x of rs.rows)m.set(x.lista+SEP+x.id,x.dados);return m},
     async gravar(lista,rev){
      await q(c,'INSERT INTO registros(hotel_id,lista,id,dados,u,rev) SELECT $1,t.l,t.i,t.d::jsonb,t.u,$6::bigint FROM unnest($2::text[],$3::text[],$4::text[],$5::bigint[]) AS t(l,i,d,u) ON CONFLICT (hotel_id,lista,id) DO UPDATE SET dados=EXCLUDED.dados,u=EXCLUDED.u,rev=EXCLUDED.rev',
       [id,lista.map(x=>x.lista),lista.map(x=>x.id),lista.map(x=>JSON.stringify(x.dados)),lista.map(x=>x.u),rev])},
     async definir(p){
      estado={...estado,...(p.rev!=null?{rev:p.rev}:{}),...(p.meta?{meta:p.meta}:{}),...(p.epoch!=null?{epoch:p.epoch}:{})};
      await q(c,'UPDATE hoteis SET rev=$2,epoch=$3,meta=$4::jsonb WHERE id=$1',[id,estado.rev,estado.epoch,JSON.stringify(estado.meta||{})])},
     async mudancas(desde){
      const rs=await q(c,'SELECT lista,id,dados FROM registros WHERE hotel_id=$1 AND rev>$2 ORDER BY rev,lista,id',[id,desde]);
      return rs.rows.map(x=>({lista:x.lista,id:x.id,dados:x.dados}))},
     async listar(lista){return(await q(c,'SELECT dados FROM registros WHERE hotel_id=$1 AND lista=$2',[id,lista])).rows.map(x=>x.dados)},
     async apagarTudo(){await q(c,'DELETE FROM registros WHERE hotel_id=$1',[id])}});
    await q(c,'COMMIT');return r;
   }catch(err){try{await q(c,'ROLLBACK')}catch(e){}throw err}
   finally{c.release()}}}}
module.exports={criar};
