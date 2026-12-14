// Create only a blank local template. Never modify an existing environment file.
import {copyFileSync,constants,chmodSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export function ensureLocalEnv({envFile=resolve('.env'),template=resolve('.env.example')}={}){
 try{copyFileSync(template,envFile,constants.COPYFILE_EXCL);chmodSync(envFile,0o600);return true}
 catch(error){if(error.code==='EEXIST')return false;throw error}
}
const enabled=value=>typeof value==='string'&&value!==''&&!['0','false','no'].includes(value.toLowerCase());
export function prepareEnvOnInstall({envFile=resolve('.env'),template=resolve('.env.example'),env=process.env,log=console.log}={}){
 // Hosted builds and CI use provider-managed variables, not a localhost file.
 if(env.NODE_ENV==='production'||enabled(env.VERCEL)||enabled(env.CI))return 'skipped';
 if(!ensureLocalEnv({envFile,template}))return 'existing';
 log('Created .env. Set OWNER_EMAIL, MONGODB_URI and OWNER_INITIAL_PASSWORD for a new local database; then run npm run dev.');
 return 'created';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)prepareEnvOnInstall();
