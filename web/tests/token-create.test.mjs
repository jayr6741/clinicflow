import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/api.mjs';
const origin='https://example.test';
function fixture({status='Active',role='reception',expires=Date.now()+86400000}={}){
 const rows=[],audit=[],queries=[];
 const clinic={id:'c1',status,name:'Clinic',doctor:'Doctor',duration:7,timing:'Morning'};
 const member={clinic_id:'c1',email:'staff@example.test',user_id:'staff',role};
 const matches=(row,filter)=>Object.entries(filter).every(([k,v])=>k==='$or'?v.some(f=>matches(row,f)):v&&typeof v==='object'&&'$in' in v?v.$in.includes(row[k]):row[k]===v);
 const db={
  async findOne(t,f={},sort={}){
   queries.push('findOne:'+t);
   if(t==='account_sessions')return {email:member.email};
   if(t==='accounts')return {email:member.email,principal_id:'staff',legacy_verified:1};
   if(t==='members')return matches(member,f)?member:null;
   if(t==='clinics')return matches(clinic,f)?clinic:null;
   if(t==='orders')return null;
   if(t==='clinic_trials')return {expires_at:expires,revoked_at:null};
   if(t==='tokens')return rows.filter(r=>matches(r,f)).sort((a,b)=>sort.number===-1?b.number-a.number:a.number-b.number)[0]||null;
   return null;
  },
  async find(t,f={},sort={}){queries.push('find:'+t);return t==='tokens'?rows.filter(r=>matches(r,f)).sort((a,b)=>sort.number===-1?b.number-a.number:a.number-b.number):[]},
  async insert(t,r){queries.push('insert:'+t);if(t==='tokens')rows.push({...r});if(t==='audit')audit.push(r);return {...r}},
  async update(t,f,op){queries.push('update:'+t);if(t==='tokens')for(const row of rows.filter(r=>matches(r,f)))Object.assign(row,op.$set);return {matchedCount:1}},
  async clinicTransaction(_id,fn){queries.push('transaction');return fn(db)}
 };
 const call=(key,alias='Patient')=>worker.fetch(new Request(origin+'/api/clinic/c1/queue',{method:'POST',headers:{cookie:'__Host-clinicflow_session='+ 'a'.repeat(64),origin,'content-type':'application/json'},body:JSON.stringify({requestId:key,alias})}),{DB:db,OWNER_EMAIL:'owner@example.test'});
 return {rows,audit,queries,call,db};
}
const id=n=>String(n).padStart(32,'0');
test('first manual token is persisted directly as serving, retry is idempotent, next token waits',async()=>{
 const f=fixture();
 let res=await f.call(id(1),'A');assert.equal(res.status,201);let one=await res.json();
 assert.equal(one.number,1);assert.equal(f.rows[0].status,'Serving');assert.ok(f.rows[0].called_at);
 assert.equal(f.queries.filter(q=>q==='findOne:orders').length,1);
 assert.equal(f.queries.filter(q=>q==='update:tokens').length,0);
 assert.equal(f.queries.filter(q=>q==='update:patient_push').length,0);
 assert.equal(f.queries.filter(q=>q==='find:tokens'||q==='findOne:tokens').length,2);
 res=await f.call(id(1),'A');assert.deepEqual(await res.json(),one);assert.equal(f.rows.length,1);assert.equal(f.audit.length,1);
 res=await f.call(id(2),'B');assert.equal((await res.json()).number,2);assert.equal(f.rows[1].status,'Waiting');
 f.rows[0].status='Completed';f.rows[0].active=false;
 res=await f.call(id(1),'A');assert.deepEqual(await res.json(),one);assert.equal(f.rows.length,2);
 res=await f.call(id(3),'C');assert.equal((await res.json()).number,3);assert.equal(f.rows[1].status,'Serving');assert.equal(f.rows[2].status,'Waiting');
});
test('expired or suspended clinics and nonmembers cannot generate tokens',async()=>{
 for(const opts of [{status:'Suspended'},{expires:Date.now()-1000}]){
  const f=fixture(opts);assert.equal((await f.call(id(1))).status,402);assert.equal(f.rows.length,0);
 }
 const f=fixture({role:'other'});assert.equal((await f.call(id(1))).status,403);assert.equal(f.queries.includes('transaction'),false);
});

test('call next responds after commit without waiting for browser push',async()=>{
 const f=fixture();
 const one=await (await f.call(id(1),'A')).json();
 const two=await (await f.call(id(2),'B')).json();
 let release;const pending=new Promise(resolve=>{release=resolve});
 const find=f.db.find.bind(f.db);f.db.find=(table,...args)=>table==='patient_push'?pending:find(table,...args);
 const tasks=[];
 const req=()=>new Request(origin+'/api/clinic/c1/queue/next',{method:'POST',headers:{cookie:'__Host-clinicflow_session='+'a'.repeat(64),origin,'content-type':'application/json'},body:JSON.stringify({expectedServingId:one.id,expectedCalledAt:f.rows[0].called_at})});
 const env={DB:f.db,OWNER_EMAIL:'owner@example.test'};
 const response=await Promise.race([worker.fetch(req(),env,{waitUntil:p=>tasks.push(p)}),new Promise((_,reject)=>setTimeout(()=>reject(Error('Response blocked on push')),500))]);
 assert.equal(response.status,200);const data=await response.json();assert.equal(data.calledToken.id,two.id);
 assert.equal(f.rows[0].status,'Completed');assert.equal(f.rows[1].status,'Serving');assert.equal(tasks.length,1);
 assert.equal((await worker.fetch(req(),env,{waitUntil:p=>tasks.push(p)})).status,409);
 release([]);await tasks[0];
});
