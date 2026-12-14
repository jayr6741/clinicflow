import {readFileSync} from 'node:fs';
import {readConfig} from './config.mjs';
import {openDatabase} from './database.mjs';
import {createClinicServer} from './http.mjs';
const cfg=readConfig(process.env,{allowLocalHttp:process.argv.includes('--dev')});
const entry=new URL('../dist/server/index.js',import.meta.url);
if(!readFileSync(entry,'utf8').startsWith('const TRUST_SITES_IDENTITY=false;'))throw Error('Production requires a standalone build. Run npm run build.');
const {default:worker}=await import(entry.href);
const dbc=await openDatabase(cfg.MONGODB_URI,cfg.MONGODB_DB,{initialize:false});
const env={...cfg.workerEnv,DB:dbc.DB};
const health=await worker.fetch(new Request(cfg.origin+'/api/health'),env);
if(!health.ok)throw Error('Database or encrypted notification key validation failed');
if(!await dbc.DB.findOne('accounts',{email:env.OWNER_EMAIL,legacy_verified:1}))throw Error('Run npm run init:owner first.');
const {server,drain}=createClinicServer(worker,env,cfg.origin);
server.listen(cfg.PORT,'127.0.0.1',()=>console.log(cfg.localDev?'ClinicFlow development ready at '+cfg.origin+' (local only).':'ClinicFlow ready on loopback port '+cfg.PORT+'. Use your HTTPS reverse proxy.'));
let closing=false;
function shutdown(){if(closing)return;closing=true;server.close(async()=>{await drain();await dbc.close();process.exit(0)});setTimeout(()=>process.exit(1),15000).unref()}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
