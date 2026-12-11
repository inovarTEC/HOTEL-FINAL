// Fotos e notas no disco (servidor local). Mesma interface do Netlify Blobs.
const fs=require('fs'),path=require('path');
const seguro=s=>/^[A-Za-z0-9_-]{1,64}$/.test(s);
const idOk=s=>/^[A-Za-z0-9_-]{1,64}$/.test(s);
function criar(pasta){
 const dir=(h)=>path.join(pasta,h);
 return{
  async guardar(hotelId,id,buf,meta){if(!seguro(hotelId)||!idOk(id))throw new Error('id inválido');
   fs.mkdirSync(dir(hotelId),{recursive:true});fs.writeFileSync(path.join(dir(hotelId),id),buf);fs.writeFileSync(path.join(dir(hotelId),id+'.json'),JSON.stringify(meta||{}))},
  async ler(hotelId,id){if(!seguro(hotelId)||!idOk(id))return null;
   try{return{buf:fs.readFileSync(path.join(dir(hotelId),id)),meta:JSON.parse(fs.readFileSync(path.join(dir(hotelId),id+'.json'),'utf8'))}}catch(e){return null}},
  async listar(hotelId){if(!seguro(hotelId))return[];try{return fs.readdirSync(dir(hotelId)).filter(f=>f.endsWith('.json')).map(f=>{const id=f.slice(0,-5);try{return{id,meta:JSON.parse(fs.readFileSync(path.join(dir(hotelId),f),'utf8'))}}catch(e){return null}}).filter(Boolean)}catch(e){return[]}},
  async apagarTodos(hotelId){if(!seguro(hotelId))return{restante:false};try{fs.rmSync(dir(hotelId),{recursive:true,force:true})}catch(e){}return{restante:false}},
  async apagar(hotelId,id){if(!seguro(hotelId)||!idOk(id))return;for(const f of[id,id+'.json'])try{fs.unlinkSync(path.join(dir(hotelId),f))}catch(e){}},
  async meta(hotelId,id){const x=await this.ler(hotelId,id);return x?x.meta:null}}}
module.exports={criar};
