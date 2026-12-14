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
 const clients=[];
 async function subscribe(path,cookie){
  const response=await fetch(url+'/api/live/'+path,{headers:cookie?{cookie}:{},signal:AbortSignal.timeout(15000)});
  assert.match(response.headers.get('content-type'),/text\/event-stream/);
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  clients.push(reader);
  let buffer='';
  return async()=>{
   for(;;){
    if(!buffer.includes('\n\n')){
     const {value,done}=await reader.read();
     assert.ok(!done,'stream ended early');buffer+=value;continue;
    }
    const end=buffer.indexOf('\n\n'),line=buffer.slice(0,end);
    buffer=buffer.slice(end+2);
    if(line.startsWith('data: '))return JSON.parse(line.slice(6));
   }
  };
 }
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
  const owner=await request('/api/auth/admin-login',{method:'POST',body:{email:vars.OWNER_EMAIL,password}});
  assert.equal(owner.status,200);assert.equal(owner.json.super,true);
  assert.match(owner.set,/Secure; HttpOnly; SameSite=Lax/);
  const duplicate=await request('/api/auth/register',{method:'POST',body:{email:vars.OWNER_EMAIL,password}});assert.equal(duplicate.status,409);
  const user=await request('/api/auth/register',{method:'POST',body:{email:'doctor@clinic-test.example',password}});
  assert.equal(user.status,201);
  const clinic=await request('/api/clinics',{method:'POST',cookie:user.cookie,body:{name:'Isolated QA Clinic',doctor:'QA Staff'}});
  assert.equal(clinic.status,201);const id=clinic.json.id,b='/api/clinic/'+id;
  const invite=await request(b+'/staff',{method:'POST',cookie:user.cookie,body:{email:'staff@clinic-test.example',role:'reception'}});
  assert.equal(invite.status,201);
  const staff=await request('/api/auth/register',{method:'POST',body:{email:'staff@clinic-test.example',password,inviteCode:invite.json.inviteCode}});
  assert.equal(staff.status,201);
  assert.equal((await request(b+'/staff',{cookie:staff.cookie})).status,403);
  const denied=await subscribe('staff/'+id);
  assert.equal((await denied()).error,401);
  const staffLive=await subscribe('staff/'+id,staff.cookie);
  assert.deepEqual((await staffLive()).tokens,[]);
  const manual=await request(b+'/queue',{method:'POST',cookie:staff.cookie,body:{requestId:randomUUID()}});
  assert.equal(manual.status,201);assert.equal(manual.json.number,1);
  assert.equal((await staffLive()).tokens[0].status,'Serving');
  const patient=await request('/api/public/clinics/'+id+'/tokens',{method:'POST',body:{visitor:randomUUID()}});
  assert.equal(patient.status,201);assert.equal(patient.json.number,2);
  assert.equal((await staffLive()).tokens.length,2);
  const patientLive=await subscribe('patient/'+id+'?token='+patient.json.id);
  const initial=await patientLive();
  assert.equal(initial.token.ahead,1);
  assert.ok(!JSON.stringify(initial).includes(manual.json.id));
  assert.ok(!('tokens' in initial));
  const race=await Promise.all([user.cookie,staff.cookie].map(cookie=>request(b+'/queue/next',{method:'POST',cookie,body:{expectedServingId:null}})));
  assert.deepEqual(race.map(x=>x.status).sort(),[409,409]);
  assert.equal(initial.info.nowServing,1);
  const queue=await request(b+'/queue',{cookie:user.cookie});
  assert.deepEqual(queue.json.tokens.map(t=>t.status),['Serving','Waiting']);
  assert.equal((await request('/api/public/tokens/'+patient.json.id)).json.nowServing,1);
  assert.equal((await request(b+'/queue/next',{method:'POST',cookie:user.cookie,body:{expectedServingId:manual.json.id}})).status,200);
  assert.equal((await request('/api/public/tokens/'+patient.json.id)).json.status,'Serving');
  assert.equal((await patientLive()).token.status,'Serving');
  await staffLive();
  assert.equal((await request('/api/auth/logout',{method:'POST',cookie:staff.cookie,body:{}})).status,200);
  assert.equal((await request(b+'/queue',{cookie:staff.cookie})).status,401);
  assert.equal((await staffLive()).error,401);
  assert.equal(await dbc.DB.count('tokens'),2);
 }finally{
  await Promise.allSettled(clients.map(reader=>reader.cancel()));
  await new Promise(resolve=>server.close(resolve));await drain();await dbc.close();rmSync(path,{recursive:true,force:true});
 }
});
