import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import worker from '../dist/server/index.js';
import {testRepository} from './test-repository.mjs';
import {initializeOwner} from '../server/owner.mjs';
import {createClinicServer} from '../server/http.mjs';
import {createEncryptedVapid} from '../scripts/vapid-env.mjs';
import {readConfig} from '../server/config.mjs';

test('portable deployment: real HTTP, Mongo repository, credentials, isolation and shared token queue',async()=>{
 assert.match(readFileSync('dist/server/index.js','utf8'),/^const TRUST_SITES_IDENTITY=false;/);
 const path=mkdtempSync(join(tmpdir(),'clinicflow-isolated-'));

 const origin='https://clinic-test.example',password='isolated-test-only-42';
 const vars={PUBLIC_ORIGIN:origin,MONGODB_URI:'mongodb://127.0.0.1:27017/?replicaSet=test',MONGODB_DB:'clinicflow_qa',OWNER_EMAIL:'owner@clinic-test.example',CONFIG_ENCRYPTION_KEY:'45'.repeat(32)};
 vars.WEB_PUSH_VAPID_ENCRYPTED=await createEncryptedVapid(vars.CONFIG_ENCRYPTION_KEY);
 const cfg=readConfig(vars);
 assert.throws(()=>readConfig({...vars,RAZORPAY_KEY_ID:'rzp_live_placeholder'}),/all three/);
 const dbc=await testRepository();
 await initializeOwner(dbc.DB,cfg.workerEnv,password);
 await assert.rejects(()=>initializeOwner(dbc.DB,cfg.workerEnv,password),/already exists/);
 const env={...cfg.workerEnv,DB:dbc.DB};
 const {server,drain}=createClinicServer(worker,env,origin);
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port;
 const request=async(path,{method='GET',cookie,body,headers={}}={})=>{
  const res=await fetch(url+path,{method,headers:{...headers,...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{'Content-Type':'application/json',Origin:origin}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
  const json=res.headers.get('content-type')?.includes('json')?await res.json():null;
  const set=res.headers.get('set-cookie');
  return {status:res.status,json,cookie:set?.split(';')[0],set};
 };
 try{
  assert.equal((await request('/api/health')).status,200);
  // Even a direct invocation with spoofed Sites identity must fail.
  const spoof={'oai-authenticated-user-id':'fake','oai-authenticated-user-email':vars.OWNER_EMAIL};
  assert.equal((await worker.fetch(new Request(origin+'/api/super/overview',{headers:spoof}),env)).status,401);
  assert.equal((await request('/api/super/overview',{headers:spoof})).status,401);
  const owner=await request('/api/auth/login',{method:'POST',body:{email:vars.OWNER_EMAIL,password}});
  assert.equal(owner.status,200);assert.equal(owner.json.super,true);
  assert.match(owner.set,/Secure; HttpOnly; SameSite=Lax/);
  const duplicate=await request('/api/auth/register',{method:'POST',body:{email:vars.OWNER_EMAIL,password}});assert.equal(duplicate.status,409);
  const user=await request('/api/auth/register',{method:'POST',body:{email:'doctor@clinic-test.example',password}});
  assert.equal(user.status,201);
  const clinic=await request('/api/clinics',{method:'POST',cookie:user.cookie,body:{name:'Isolated QA Clinic',doctor:'QA Staff'}});
  assert.equal(clinic.status,201);const id=clinic.json.id,b='/api/clinic/'+id;
  assert.equal((await request(b+'/queue',{cookie:user.cookie})).status,402);
  assert.equal((await request('/api/public/clinics/'+id)).status,423);
  assert.equal((await request('/api/super/clinics/'+id+'/trial',{method:'PATCH',cookie:owner.cookie,body:{action:'set',days:7}})).status,200);
  const invite=await request(b+'/staff',{method:'POST',cookie:user.cookie,body:{email:'staff@clinic-test.example',role:'reception'}});
  assert.equal(invite.status,201);
  const staff=await request('/api/auth/register',{method:'POST',body:{email:'staff@clinic-test.example',password,inviteCode:invite.json.inviteCode}});
  assert.equal(staff.status,201);
  assert.equal((await request(b+'/staff',{cookie:staff.cookie})).status,403);
  const manual=await request(b+'/queue',{method:'POST',cookie:staff.cookie,body:{requestId:randomUUID()}});
  assert.equal(manual.status,201);assert.equal(manual.json.number,1);
  const patient=await request('/api/public/clinics/'+id+'/tokens',{method:'POST',body:{visitor:randomUUID()}});
  assert.equal(patient.status,201);assert.equal(patient.json.number,2);
  const race=await Promise.all([user.cookie,staff.cookie].map(cookie=>request(b+'/queue/next',{method:'POST',cookie,body:{expectedServingId:null}})));
  assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);
  const queue=await request(b+'/queue',{cookie:user.cookie});
  assert.deepEqual(queue.json.tokens.map(t=>t.status),['Serving','Waiting']);
  assert.equal((await request('/api/public/tokens/'+patient.json.id)).json.nowServing,1);
  assert.equal((await request(b+'/queue/next',{method:'POST',cookie:user.cookie,body:{expectedServingId:manual.json.id}})).status,200);
  assert.equal((await request('/api/public/tokens/'+patient.json.id)).json.status,'Serving');
  assert.equal((await request('/api/auth/logout',{method:'POST',cookie:staff.cookie,body:{}})).status,200);
  assert.equal((await request(b+'/queue',{cookie:staff.cookie})).status,401);
  assert.equal(await dbc.DB.count('tokens'),2);
 }finally{
  await new Promise(resolve=>server.close(resolve));await drain();await dbc.close();rmSync(path,{recursive:true,force:true});
 }
});
