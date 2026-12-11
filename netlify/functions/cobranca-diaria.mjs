// Roda uma vez por dia: confere com o Mercado Pago as assinaturas que podem ter perdido algum aviso.
import {getDatabase} from '@netlify/database';
import pg from '../lib/store-pg.js';
import cobranca from '../lib/cobranca.js';

export default async()=>{
 const cfg={mp:{token:process.env.MP_ACCESS_TOKEN||'',secret:process.env.MP_WEBHOOK_SECRET||''}};
 if(!cfg.mp.token){console.log('cobranca-diaria: Mercado Pago não configurado, nada a fazer.');return}
 const r=await cobranca.reconciliar(pg.criar(getDatabase()),cfg);
 console.log('cobranca-diaria:',JSON.stringify(r));
};
export const config={schedule:'@daily'};
