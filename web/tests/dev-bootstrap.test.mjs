import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {parseEnv} from 'node:util';
import {randomUUID} from 'node:crypto';
import {prepareLocalDevelopment} from '../scripts/prepare-dev.mjs';
import {readConfig} from '../server/config.mjs';
import {initializeOwner} from '../server/owner.mjs';
import {openDatabase} from '../server/database.mjs';
import {testRepository} from './test-repository.mjs';
import worker from '../dist/server/index.js';

const owner='owner@clinic-test.example', password='test8abc';
const base=(uri='mongodb://127.0.0.1:27017/?replicaSet=test',db='clinicflow_dev_qa')=>[
 'PUBLIC_ORIGIN=http://localhost:4000','PORT=4000','OWNER_EMAIL='+owner,
 'MONGODB_URI='+uri,'MONGODB_DB='+db,'CONFIG_ENCRYPTION_KEY=','WEB_PUSH_VAPID_ENCRYPTED=',
 'RAZORPAY_KEY_ID=','RAZORPAY_KEY_SECRET=','RAZORPAY_WEBHOOK_SECRET=','OWNER_INITIAL_PASSWORD='+password,''
].join('\r\n');
async function testContext(t){
 const dir=mkdtempSync(join(tmpdir(),'clinicflow-bootstrap-')),envFile=join(dir,'.env');
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const realUri=process.env.MONGODB_TEST_URI,db=realUri?'clinicflow_qa_'+randomUUID().replaceAll('-',''):'clinicflow_dev_qa';
 let handle;
 const connect=async(uri,name,options)=>{
  assert.equal(name,db);
  if(!handle){
   if(realUri)handle=await openDatabase(uri,name,options);
   else if(!options.initialize)throw Object.assign(Error('Missing collection'),{code:26});
   else handle=await testRepository();
  }
  return {DB:handle.DB,close:async()=>{}};
 };
 t.after(async()=>{if(handle){if(realUri)await handle.conn.dropDatabase();await handle.close()}});
 writeFileSync(envFile,base(realUri,db),{mode:0o600});
 const prepare=(overrides={})=>prepareLocalDevelopment({envFile,connect,systemEnv:{},log:()=>{},...overrides});
 return {envFile,prepare,db:()=>handle.DB};
}
test('one-command local setup generates keys, creates the initial owner and removes the password; restart is idempotent',async t=>{
 const {envFile,prepare,db}=await testContext(t);
 const result=await prepare(),file=readFileSync(envFile,'utf8'),values=parseEnv(file);
 assert.equal(result.origin,'http://localhost:4000');
 assert.match(values.CONFIG_ENCRYPTION_KEY,/^[a-f0-9]{64}$/);
 assert.match(values.WEB_PUSH_VAPID_ENCRYPTED,/^[a-f0-9]{24}:[a-f0-9]+$/);
 assert.equal(values.OWNER_INITIAL_PASSWORD,'');
 assert.equal(result.values.OWNER_INITIAL_PASSWORD,undefined);
 assert.equal(file.includes(password),false);
 const original=await db().findOne('accounts',{email:owner});
 assert.equal(original.legacy_verified,1);
 const cfg=readConfig(values,{allowLocalHttp:true}),env={...cfg.workerEnv,DB:db()};
 const login=await worker.fetch(new Request(result.origin+'/api/auth/admin-login',{method:'POST',headers:{'Content-Type':'application/json',Origin:result.origin},body:JSON.stringify({email:owner,password})}),env);
 assert.equal(login.status,200);
 assert.equal((await login.json()).super,true);
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const panel=await worker.fetch(new Request(result.origin+'/super-admin',{headers:{Cookie:cookie}}),env);
 assert.equal(panel.status,200);
 // A later environment password must not reset the existing owner.
 writeFileSync(envFile,file.replace('OWNER_INITIAL_PASSWORD=','OWNER_INITIAL_PASSWORD=changed-pass-123'));
 await prepare();
 const newer=parseEnv(readFileSync(envFile,'utf8'));
 assert.equal(newer.CONFIG_ENCRYPTION_KEY,values.CONFIG_ENCRYPTION_KEY);
 assert.equal(newer.WEB_PUSH_VAPID_ENCRYPTED,values.WEB_PUSH_VAPID_ENCRYPTED);
 assert.equal(newer.OWNER_INITIAL_PASSWORD,'');
 assert.deepEqual(await db().findOne('accounts',{email:owner}),original);
 assert.equal(await db().count('accounts'),1);
 // No missing-key regeneration or second owner on a populated database.
 writeFileSync(envFile,readFileSync(envFile,'utf8').replace(/^CONFIG_ENCRYPTION_KEY=.*$/m,'CONFIG_ENCRYPTION_KEY='));
 await assert.rejects(prepare(),/original key/);
 assert.equal(parseEnv(readFileSync(envFile,'utf8')).CONFIG_ENCRYPTION_KEY,'');
});
test('automatic bootstrap refuses a different owner, a normal account, or missing keys in an existing database',async t=>{
 const {envFile,prepare,db}=await testContext(t);
 await prepare();const file=readFileSync(envFile,'utf8');
 writeFileSync(envFile,file.replace(owner,'new-owner@clinic-test.example'));
 await assert.rejects(prepare(),/already contains records/);
 assert.equal(await db().count('accounts'),1);
 writeFileSync(envFile,file);
 await db().insert('accounts',{email:'staff@clinic-test.example',principal_id:'local:'+randomUUID(),salt:'abc',password_hash:'test',legacy_verified:0,created_at:Date.now()});
 writeFileSync(envFile,file.replace(owner,'staff@clinic-test.example'));
 await assert.rejects(prepare(),/never promoted/);
 assert.equal((await db().findOne('accounts',{email:'staff@clinic-test.example'})).legacy_verified,0);
 writeFileSync(envFile,file.replace(/^CONFIG_ENCRYPTION_KEY=.*$/m,'CONFIG_ENCRYPTION_KEY=').replace(/^WEB_PUSH_VAPID_ENCRYPTED=.*$/m,'WEB_PUSH_VAPID_ENCRYPTED='));
 await assert.rejects(prepare(),/already contains records/);
});
test('local bootstrap rejects production mode, non-loopback origin and too-short owner passwords',async t=>{
 const {envFile,prepare,db}=await testContext(t);
 const file=readFileSync(envFile,'utf8');
 await assert.rejects(prepare({systemEnv:{NODE_ENV:'production'}}),/HTTPS/);
 writeFileSync(envFile,file.replace('http://localhost:4000','http://example.com:4000'));
 await assert.rejects(prepare(),/HTTPS/);
 writeFileSync(envFile,file.replace(password,'seven77'));
 await assert.rejects(prepare(),/8–128/);
 assert.equal(await db().count('accounts'),0);
 assert.equal(parseEnv(readFileSync(envFile,'utf8')).CONFIG_ENCRYPTION_KEY,'');
 await assert.rejects(initializeOwner(db(),{OWNER_EMAIL:owner,CONFIG_ENCRYPTION_KEY:'aa'.repeat(32)},password),/14–128/);
});
