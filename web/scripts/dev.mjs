// Windows, macOS and Linux local launch: validate/setup first, then build and serve.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {resolve,relative,join} from 'node:path';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,existsSync,writeFileSync} from 'node:fs';
import {prepareLocalDevelopment} from './prepare-dev.mjs';

let active;
const forward=signal=>{if(active?.exitCode===null)active.kill(signal);else process.exit(signal==='SIGINT'?130:143)};
process.on('SIGINT',()=>forward('SIGINT'));
process.on('SIGTERM',()=>forward('SIGTERM'));
async function run(command,args,env){
 active=spawn(command,args,{stdio:'inherit',env});
 const [code,signal]=await once(active,'exit');active=undefined;
 if(code!==0)throw Error(signal?'Stopped by '+signal:'Command failed (exit '+code+')');
}
function buildFingerprint(env){
 const hash=createHash('sha256');
 function visit(file){
  for(const child of readdirSync(file,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   const path=join(file,child.name);if(child.isDirectory())visit(path);else if(child.isFile())add(path);
  }
 }
 function add(path){const bytes=readFileSync(path);hash.update(relative(process.cwd(),resolve(path)).replaceAll('\\','/')+'\0'+bytes.length+'\0');hash.update(bytes)}
 for(const path of ['app','components','worker'])visit(path);
 for(const path of ['package.json','package-lock.json','next.config.ts','tsconfig.json','postcss.config.mjs','scripts/build-worker.mjs'])add(path);
 hash.update(process.version+'|'+process.platform+'|'+process.arch);
 // Only intentionally public Next.js build settings affect the compile fingerprint.
 for(const name of Object.keys(env).filter(name=>name.startsWith('NEXT_PUBLIC_')).sort())hash.update(name+'='+env[name]+'\0');
 return hash.digest('hex');
}
try{
 const {values,origin}=await prepareLocalDevelopment();
 const env={...process.env,...values};delete env.OWNER_INITIAL_PASSWORD;delete env.LOCAL_DEV_HTTP;
 const npm=process.env.npm_execpath;
 if(!npm)throw Error('Run this command with npm run dev.');
 const fingerprint=buildFingerprint(env),marker='dist/server/.dev-fingerprint';
 const ready=existsSync('dist/server/index.js')&&existsSync(marker)&&readFileSync(marker,'utf8')===fingerprint&&readFileSync('dist/server/index.js','utf8').startsWith('const TRUST_SITES_IDENTITY=false;');
 if(!ready){
  await run(process.execPath,[npm,'run','build'],env);
  writeFileSync(marker,fingerprint);
 }else console.log('Using unchanged local web build.');
 logReady();
 await run(process.execPath,[resolve('server/index.mjs'),'--dev'],env);
 function logReady(){console.log('Starting ClinicFlow at '+origin+' ...')}
}catch(error){console.error('ClinicFlow local setup: '+(error?.message||'Unknown error'));process.exitCode=1}
