import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {prepareEnvOnInstall,ensureLocalEnv} from '../scripts/ensure-env.mjs';

function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'clinicflow-env-install-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const envFile=join(dir,'.env'),template=join(dir,'.env.example');
 const blank='PUBLIC_ORIGIN=http://localhost:3000\nOWNER_EMAIL=\nMONGODB_URI=\nOWNER_INITIAL_PASSWORD=\n';
 writeFileSync(template,blank);
 return {envFile,template,blank,log:()=>{}};
}
test('local installation creates a blank private .env, then never overwrites it',t=>{
 const x=fixture(t);
 assert.equal(prepareEnvOnInstall({...x,env:{}}),'created');
 assert.equal(readFileSync(x.envFile,'utf8'),x.blank);
 if(process.platform!=='win32')assert.equal(statSync(x.envFile).mode&0o777,0o600);
 const existing='OWNER_EMAIL=owner@example.test\nCONFIG_ENCRYPTION_KEY=preserve-example\n';
 writeFileSync(x.envFile,existing);
 assert.equal(prepareEnvOnInstall({...x,env:{}}),'existing');
 assert.equal(ensureLocalEnv(x),false);
 assert.equal(readFileSync(x.envFile,'utf8'),existing);
});
test('CI and production installs skip local copies; explicit development fallback still works',t=>{
 const x=fixture(t);
 for(const env of [{CI:'true'},{VERCEL:'1'},{NODE_ENV:'production'}]){
  assert.equal(prepareEnvOnInstall({...x,env}),'skipped');assert.equal(existsSync(x.envFile),false);
 }
 assert.equal(ensureLocalEnv(x),true);assert.equal(readFileSync(x.envFile,'utf8'),x.blank);
});
