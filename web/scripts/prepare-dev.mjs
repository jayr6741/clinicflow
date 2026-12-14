// Local-only, idempotent bootstrap. Never auto-promote a user or overwrite existing secrets.
import {copyFileSync,constants,chmodSync,readFileSync,writeFileSync,renameSync,unlinkSync,existsSync} from 'node:fs';
import {randomBytes,randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {parseEnv} from 'node:util';
import {readConfig} from '../server/config.mjs';
import {openDatabase} from '../server/database.mjs';
import {definitions} from '../server/models.mjs';
import {initializeOwner} from '../server/owner.mjs';
import {createEncryptedVapid} from './vapid-env.mjs';

const keys=['CONFIG_ENCRYPTION_KEY','WEB_PUSH_VAPID_ENCRYPTED','OWNER_INITIAL_PASSWORD'];
const envLine=(name)=>new RegExp('^[ \\t]*(?:export[ \\t]+)?'+name+'[ \\t]*=[^\\r\\n]*','gm');
function patchEnv(text,updates){
 for(const [name,value] of Object.entries(updates)){
  if(!keys.includes(name)||/[\r\n]/.test(value))throw Error('Invalid local environment update');
  const pattern=envLine(name);
  if(pattern.test(text)){pattern.lastIndex=0;text=text.replace(pattern,()=>name+'='+value)}
  else text=text.replace(/\s*$/,'')+'\n'+name+'='+value+'\n';
 }
 return text;
}
function writeLocalEnv(path,original,updates){
 if(!Object.keys(updates).length)return original;
 if(readFileSync(path,'utf8')!==original)throw Error('.env changed during setup; save your edits and run npm run dev again');
 const updated=patchEnv(original,updates),temp=path+'.dev-'+randomUUID();
 try{writeFileSync(temp,updated,{encoding:'utf8',flag:'wx',mode:0o600});renameSync(temp,path)}
 finally{if(existsSync(temp))unlinkSync(temp)}
 return updated;
}
export async function prepareLocalDevelopment({envFile=resolve('.env'),template=resolve('.env.example'),connect=openDatabase,log=console.log,systemEnv=process.env}={}){
 try{copyFileSync(template,envFile,constants.COPYFILE_EXCL);chmodSync(envFile,0o600);log('Created .env from .env.example. Fill in OWNER_EMAIL, MONGODB_URI and OWNER_INITIAL_PASSWORD, then run npm run dev again.')}
 catch(e){if(e.code!=='EEXIST')throw e}
 let text=readFileSync(envFile,'utf8');
 const local=parseEnv(text);
 // .env is authoritative for this local process; inherited deployment flags still prevent production bootstrap.
 const input={...local,NODE_ENV:systemEnv.NODE_ENV==='production'||local.NODE_ENV==='production'?'production':local.NODE_ENV||systemEnv.NODE_ENV,VERCEL:systemEnv.VERCEL||local.VERCEL};
 // Single-line fields ensure a consumed password or key can be removed safely without leaking fragments.
 for(const name of keys){
  if(/[\r\n]/.test(local[name]||'')||(text.match(envLine(name))||[]).length>1)throw Error(name+' must appear at most once in .env and contain a single line');
 }
 const password=local.OWNER_INITIAL_PASSWORD||systemEnv.OWNER_INITIAL_PASSWORD||'';
 if(/[\r\n]/.test(password))throw Error('OWNER_INITIAL_PASSWORD must be a single line');
 const keyMissing=!(local.CONFIG_ENCRYPTION_KEY||'').trim(),vapidMissing=!(local.WEB_PUSH_VAPID_ENCRYPTED||'').trim();
 if(keyMissing&&!vapidMissing)throw Error('CONFIG_ENCRYPTION_KEY is missing but a notification identity exists. Restore the original key instead of generating a replacement.');
 const generated={};
 if(keyMissing)generated.CONFIG_ENCRYPTION_KEY=randomBytes(32).toString('hex');
 if(vapidMissing)generated.WEB_PUSH_VAPID_ENCRYPTED=await createEncryptedVapid(generated.CONFIG_ENCRYPTION_KEY||local.CONFIG_ENCRYPTION_KEY);
 const config=readConfig({...input,...generated},{allowLocalHttp:true});
 if(!config.localDev)throw Error('npm run dev is loopback-only. Use PUBLIC_ORIGIN=http://localhost:PORT; use npm start for initialized HTTPS deployments.');
 let dbc;
 // Fast restarts verify existing indexes without recreating them. Only missing/mismatched
 // namespaces or indexes trigger initialization; authentication/network errors propagate.
 try{dbc=await connect(config.MONGODB_URI,config.MONGODB_DB,{initialize:false})}
 catch(error){
  if(error?.code!==26&&!String(error?.message||'').startsWith('MongoDB index missing or incompatible:'))throw error;
  dbc=await connect(config.MONGODB_URI,config.MONGODB_DB,{initialize:true});
 }
 try{
  const owner=await dbc.DB.findOne('accounts',{email:config.workerEnv.OWNER_EMAIL});
  if(owner&&owner.legacy_verified!==1)throw Error('OWNER_EMAIL belongs to a normal clinic account. Existing accounts are never promoted automatically. Use the original owner email or a fresh development database.');
  // Generate secrets or create a new owner only for a genuinely empty database.
  if(Object.keys(generated).length||!owner){
   const records=await Promise.all(Object.keys(definitions).map(name=>dbc.DB.findOne(name)));
   if(records.some(Boolean))throw Error('This database already contains records. Restore its original encryption/VAPID keys and original owner, or use a fresh development database. Automatic setup never replaces credentials or creates a new owner in an existing database.');
   if(typeof password!=='string'||password.length<8||password.length>128)throw Error('Set OWNER_INITIAL_PASSWORD in .env to an 8–128 character local testing password.');
  }
  // Persist encryption material before creating any password hashes. Never rotate it.
  if(Object.keys(generated).length){text=writeLocalEnv(envFile,text,generated);log('Created private encryption and notification keys.')}
  if(!owner){
   await initializeOwner(dbc.DB,config.workerEnv,password);
   log('Initial local Super Admin created.');
  }else log('Existing Super Admin verified; password unchanged.');
  if(local.OWNER_INITIAL_PASSWORD)text=writeLocalEnv(envFile,text,{OWNER_INITIAL_PASSWORD:''});
  log('MongoDB collections and indexes ready.');
  const values=parseEnv(text);delete values.OWNER_INITIAL_PASSWORD;
  return {values,origin:config.origin};
 }finally{await dbc.close()}
}
