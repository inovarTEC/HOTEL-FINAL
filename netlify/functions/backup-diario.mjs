// Roda uma vez por dia: guarda uma cópia de segurança de cada hotel (mantém as últimas 14).
import {getDatabase} from '@netlify/database';
import {getStore} from '@netlify/blobs';
import pg from '../lib/store-pg.js';
import blobs from '../lib/arquivos-blobs.js';
import backup from '../lib/backup.js';

export default async()=>{
 const r=await backup.diario(pg.criar(getDatabase()),{backups:blobs.criar(getStore,'hotel-backups')});
 console.log('backup-diario:',JSON.stringify(r));
};
export const config={schedule:'@daily'};
