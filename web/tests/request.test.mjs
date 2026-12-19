import test from 'node:test';
import assert from 'node:assert/strict';
import {api,ApiError} from '../components/request.ts';
test('stalled request aborts and rejects with a recoverable timeout',async()=>{
 const old=globalThis.fetch;
 try{
  globalThis.fetch=(_path,options)=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true}));
  await assert.rejects(api('/api/clinic/c1/queue/next',{method:'POST'},20),e=>e instanceof ApiError&&e.status===408);
 }finally{globalThis.fetch=old}
});
test('successful response, API error, and malformed response are distinguished',async()=>{
 const old=globalThis.fetch;
 try{
  globalThis.fetch=async()=>Response.json({ok:true});
  assert.deepEqual(await api('/api/test'),{ok:true});
  globalThis.fetch=async()=>Response.json({error:'Queue changed'},{status:409});
  await assert.rejects(api('/api/test'),e=>e.status===409&&e.message==='Queue changed');
  globalThis.fetch=async()=>new Response('<html>');
  await assert.rejects(api('/api/test'),e=>e.status===502);
 }finally{globalThis.fetch=old}
});
