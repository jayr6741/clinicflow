import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/dispatch.mjs';
import {createEncryptedVapid} from '../scripts/vapid-env.mjs';
import {initializeOwner} from '../server/owner.mjs';
import {testRepository} from './test-repository.mjs';
test('Vercel fetch handler: rewritten routing, auth cookies, same-origin guards, and health',async()=>{
 const repo=await testRepository();
 try{
  const owner='owner@vercel-test.example',origin='https://vercel-test.example',password='isolated-test-owner-42';
  const workerEnv={OWNER_EMAIL:owner,CONFIG_ENCRYPTION_KEY:'4a'.repeat(32)};
  workerEnv.WEB_PUSH_VAPID_ENCRYPTED=await createEncryptedVapid(workerEnv.CONFIG_ENCRYPTION_KEY);
  await initializeOwner(repo.DB,workerEnv,password);
  const handler=createHandler(()=>({origin,workerEnv}),()=>repo);
  const health=await handler(new Request(origin+'/api/dispatch?__cf_path=api%2Fhealth'));assert.equal(health.status,200);
  assert.equal((await handler(new Request(origin+'/api/health'))).status,200);
  const html=await handler(new Request(origin+'/api/dispatch?__cf_path='));assert.equal(html.status,200);assert.match(await html.text(),/ClinicFlow/);
  for(const lang of ['hi','gu']){
   const audio=await handler(new Request(origin+'/voice/'+lang+'-v1.mp3'));assert.equal(audio.status,200);assert.equal(audio.headers.get('content-type'),'audio/mpeg');assert.ok((await audio.arrayBuffer()).byteLength>100000);
   const cue=await handler(new Request(origin+'/voice/'+lang+'-v1.json'));assert.equal(cue.status,200);const pack=await cue.json();assert.equal(pack.language,lang);assert.ok(pack.clips['20'][1]>0);assert.ok(pack.clips.empty[1]>0);
  }
  const manifest=await handler(new Request(origin+'/api/dispatch?__cf_path=manifest.webmanifest&clinic=abc'));assert.equal((await manifest.json()).start_url,'/book/abc');
  const denied=await handler(new Request(origin+'/api/dispatch?__cf_path=api%2Fsuper%2Foverview',{headers:{'oai-authenticated-user-id':'fake','oai-authenticated-user-email':owner}}));assert.equal(denied.status,401);
  const login=await handler(new Request(origin+'/api/dispatch?__cf_path=api%2Fauth%2Fadmin-login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:owner,password})}));assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
  const admin=await handler(new Request(origin+'/api/dispatch?__cf_path=super-admin',{headers:{Cookie:cookie}}));assert.equal(admin.status,200);
  const attack=await handler(new Request(origin+'/api/dispatch?__cf_path=api%2Fclinics',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json',Cookie:cookie},body:'{}'}));assert.equal(attack.status,403);
  const excess=await handler(new Request(origin+'/api/dispatch?__cf_path=api%2Fclinics',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:'x'.repeat(110001)}));assert.equal(excess.status,413);
 }finally{await repo.close()}
});
