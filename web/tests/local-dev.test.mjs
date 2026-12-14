import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer as createNetServer} from 'node:net';
import {get as httpGet} from 'node:http';
import worker from '../dist/server/index.js';
import {testRepository} from './test-repository.mjs';
import {initializeOwner} from '../server/owner.mjs';
import {createClinicServer} from '../server/http.mjs';
import {createEncryptedVapid} from '../scripts/vapid-env.mjs';
import {readConfig} from '../server/config.mjs';
const dev={allowLocalHttp:true};
const base={PUBLIC_ORIGIN:'http://localhost:3000',PORT:'3000',MONGODB_URI:'mongodb://127.0.0.1:27017/?replicaSet=test',MONGODB_DB:'clinicflow_dev_qa',OWNER_EMAIL:'owner@clinic-test.example',CONFIG_ENCRYPTION_KEY:'45'.repeat(32)};
base.WEB_PUSH_VAPID_ENCRYPTED=await createEncryptedVapid(base.CONFIG_ENCRYPTION_KEY);

test('local HTTP configuration is explicit, loopback only and barred in production',()=>{
 assert.throws(()=>readConfig(base),/HTTPS/);
 assert.equal(readConfig(base,dev).localDev,true);
 assert.equal(readConfig(base,dev).workerEnv.LOCAL_DEV_HTTP,true);
 assert.equal(readConfig({...base,PUBLIC_ORIGIN:'http://127.0.0.1:3000'},dev).localDev,true);
 for(const url of ['http://192.168.1.3:3000','http://example.com:3000','http://localhost:3000/path','http://user@localhost:3000','https://YOUR_DOMAIN']){
  assert.throws(()=>readConfig({...base,PUBLIC_ORIGIN:url},dev),/HTTPS/);
 }
 assert.throws(()=>readConfig({...base,PORT:'3001'},dev),/port must match/);
 assert.throws(()=>readConfig({...base,NODE_ENV:'production'},dev),/HTTPS/);
 assert.throws(()=>readConfig({...base,VERCEL:'1'},dev),/HTTPS/);
 const p=readConfig({...base,PUBLIC_ORIGIN:'https://clinic.example'});
 assert.equal(p.localDev,false);assert.equal(p.workerEnv.LOCAL_DEV_HTTP,undefined);
});

test('local HTTP owner login, session, logout and origin/host enforcement',async()=>{
 const reserve=createNetServer();reserve.listen(0,'127.0.0.1');await once(reserve,'listening');const port=reserve.address().port;
 await new Promise(resolve=>reserve.close(resolve));
 const origin='http://127.0.0.1:'+port,cfg=readConfig({...base,PUBLIC_ORIGIN:origin,PORT:String(port)},dev),dbc=await testRepository();
 const env={...cfg.workerEnv,DB:dbc.DB},password='isolated-test-only-42';
 await initializeOwner(dbc.DB,env,password);
 const {server,drain}=createClinicServer(worker,env,origin);server.listen(port,'127.0.0.1');await once(server,'listening');
 try{
  assert.equal((await fetch(origin+'/api/health')).status,200);
  const request=(path,{method='GET',cookie,body,headers={}}={})=>fetch(origin+path,{method,headers:{...headers,...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{'Content-Type':'application/json',Origin:origin}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
  const login=await request('/api/auth/admin-login',{method:'POST',body:{email:base.OWNER_EMAIL,password}});
  assert.equal(login.status,200);assert.equal((await login.json()).super,true);
  const cookie=login.headers.get('set-cookie');
  assert.match(cookie,/^clinicflow_local_dev_session=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=Lax/);
  assert.doesNotMatch(cookie,/Secure;/);
  const token=cookie.split(';')[0];
  assert.equal((await request('/api/super/overview',{cookie:token})).status,200);
  assert.equal((await worker.fetch(new Request('https://clinic.example/api/super/overview',{headers:{Cookie:token}}),env)).status,401);
  const invalidHostStatus=await new Promise((resolve,reject)=>{httpGet(origin+'/api/health',{headers:{Host:'evil.example'}},res=>{res.resume();resolve(res.statusCode)}).on('error',reject)});
  assert.equal(invalidHostStatus,400);
  const denied=await fetch(origin+'/api/auth/logout',{method:'POST',headers:{Cookie:token,Origin:'http://evil.example','Content-Type':'application/json'},body:'{}'});
  assert.equal(denied.status,403);
  const logout=await request('/api/auth/logout',{method:'POST',cookie:token,body:{}});
  assert.equal(logout.status,200);assert.match(logout.headers.get('set-cookie'),/^clinicflow_local_dev_session=; Path=\/; HttpOnly; SameSite=Lax; Max-Age=0$/);
  assert.equal((await request('/api/super/overview',{cookie:token})).status,401);
 }finally{await new Promise(resolve=>server.close(resolve));await drain();await dbc.close()}
});
