import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {testRepository} from './test-repository.mjs';
import {openDatabase} from '../server/database.mjs';
test('Mongo schema constraints, transaction rollback and persistence across connections',async()=>{
 const repo=await testRepository(),db=repo.DB;
 try{
  const id=randomUUID(),day='2026-12-14',time=Date.now();
  await db.insert('clinics',{id,name:'Isolated QA clinic',doctor:'QA',created_at:time});
  const make=(number,status,visitor)=>({id:randomUUID(),clinic_id:id,day,number,status,visitor_key:visitor,active:true,created_at:time});
  const first=await db.insert('tokens',make(1,'Serving','first'));
  await assert.rejects(db.insert('tokens',make(2,'Serving','other')),e=>e.code===11000);
  await assert.rejects(db.insert('tokens',make(1,'Waiting','another')),e=>e.code===11000);
  await assert.rejects(db.insert('tokens',make(2,'Waiting','first')),e=>e.code===11000);
  await assert.rejects(db.clinicTransaction(id,async tx=>{
   await tx.update('tokens',{id:first.id},{$set:{status:'Completed',active:false}});
   await tx.insert('tokens',make(2,'Serving','next'));
   throw Error('Deliberate test rollback');
  }),/Deliberate/);
  assert.equal((await db.findOne('tokens',{id:first.id})).status,'Serving');
  assert.equal(await db.count('tokens',{clinic_id:id}),1);
  if(process.env.MONGODB_TEST_URI){const second=await openDatabase(process.env.MONGODB_TEST_URI,db.conn.name);try{assert.equal((await second.DB.findOne('tokens',{id:first.id})).number,1)}finally{await second.close()}}
 }finally{await repo.close()}
});
