// Roda uma vez por dia: termina de apagar fotos, notas e cópias de hotéis excluídos (quando sobrou algo).
import {getDatabase} from '@netlify/database';
import {getStore} from '@netlify/blobs';
import pg from '../lib/store-pg.js';
import blobs from '../lib/arquivos-blobs.js';

export default async()=>{
 const store=pg.criar(getDatabase()),alvos=[blobs.criar(getStore,'hotel-arquivos'),blobs.criar(getStore,'hotel-backups')];
 let feitos=0,pendentes=0;
 for(const x of await store.listarExclusoes()){
  let sobrou=false;
  for(const a of alvos){try{const r=await a.apagarTodos(x.hotelId);if(r.restante)sobrou=true}catch(e){sobrou=true;console.error('limpeza-exclusoes',x.hotelId,e.message)}}
  if(sobrou)pendentes++;else{await store.apagarExclusao(x.hotelId);feitos++}}
 console.log('limpeza-exclusoes:',JSON.stringify({feitos,pendentes}));
};
export const config={schedule:'@daily'};
