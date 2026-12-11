// Fotos e notas no Netlify Blobs. Recebe getStore de @netlify/blobs.
function criar(getStore,nome='hotel-arquivos'){
 const st=()=>getStore(nome);
 const chave=(h,id)=>h+'/'+id;
 return{
  async guardar(hotelId,id,buf,meta){await st().set(chave(hotelId,id),buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),{metadata:meta||{}})},
  async ler(hotelId,id){const r=await st().getWithMetadata(chave(hotelId,id),{type:'arrayBuffer'});return r?{buf:Buffer.from(r.data),meta:r.metadata||{}}:null},
  async listar(hotelId){const r=await st().list({prefix:hotelId+'/'});const o=[];for(const b of r.blobs||[]){const m=await st().getMetadata(b.key);o.push({id:b.key.slice(hotelId.length+1),meta:(m&&m.metadata)||{}})}return o},
  // Apaga em lotes até o tempo acabar; "restante" diz se ainda sobrou algo (a rotina diária termina).
  async apagarTodos(hotelId,{ate}={}){const limite=ate||Date.now()+15000;
   const r=await st().list({prefix:hotelId+'/'});const chaves=(r.blobs||[]).map(b=>b.key);
   for(let i=0;i<chaves.length;i+=20){if(Date.now()>limite)return{restante:true};await Promise.all(chaves.slice(i,i+20).map(k=>st().delete(k)))}
   return{restante:false}},
  async apagar(hotelId,id){await st().delete(chave(hotelId,id))},
  async meta(hotelId,id){const r=await st().getMetadata(chave(hotelId,id));return r?r.metadata||{}:null}}}
module.exports={criar};
