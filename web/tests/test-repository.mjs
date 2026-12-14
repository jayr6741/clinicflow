// Isolated in-memory contract fixture only; NEVER used by a deployed app.
// API regression tests can instead run against a real disposable MongoDB database.
import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import {createModels,definitions} from '../server/models.mjs';
import {openDatabase} from '../server/database.mjs';
const clone=v=>structuredClone(v);
function match(d,f={}){return Object.entries(f).every(([k,v])=>{if(k==='$or')return v.some(x=>match(d,x));const x=d[k];if(v===null)return x==null;if(typeof v!=='object'||v instanceof Date)return x===v;return Object.entries(v).every(([op,y])=>{switch(op){case '$gt':return x!=null&&x>y;case '$lt':return x!=null&&x<y;case '$ne':return x!==y;case '$in':return y.includes(x);case '$type':return typeof x===y;default:throw Error('Unsupported fixture condition '+op)}});})}
export class FixtureRepository {
 constructor(state=null,models=null,inside=false,lock=null){this.state=state||Object.fromEntries(Object.keys(definitions).map(k=>[k,[]]));this.models=models||createModels(mongoose.createConnection());this.inside=inside;this.lock=lock||{tail:Promise.resolve()}}
 async findOne(t,f={},sort={}){return (await this.find(t,f,sort,1))[0]||null}
 async find(t,f={},sort={},limit=0){const a=this.state[t].filter(x=>match(x,f)).sort((a,b)=>{for(const [k,dir] of Object.entries(sort)){const c=(a[k]>b[k]?1:a[k]<b[k]?-1:0)*dir;if(c)return c}return 0});return clone(limit?a.slice(0,limit):a)}
 async value(t,data){const model=new this.models[t](data);await model.validate();const {_id,...v}=model.toObject();return v}
 unique(t,v,existing=null){for(const [keys,o] of definitions[t].indexes){if(!o.unique)continue;if(o.partialFilterExpression&&!match(v,o.partialFilterExpression))continue;if(this.state[t].some(d=>d!==existing&&(!o.partialFilterExpression||match(d,o.partialFilterExpression))&&Object.keys(keys).every(k=>d[k]===v[k])))throw Object.assign(Error('Duplicate key'),{code:11000})}}
 async insert(t,data){const v=await this.value(t,data);this.unique(t,v);this.state[t].push(v);return clone(v)}
 async update(t,f,u,{upsert=false,many=false}={}){let rows=this.state[t].filter(x=>match(x,f));if(!many)rows=rows.slice(0,1);if(!rows.length&&upsert){const source=Object.fromEntries(Object.entries(f).filter(([k,v])=>!k.startsWith('$')&&(typeof v!=='object'||v===null)));Object.assign(source,u.$setOnInsert,u.$set);for(const [k,v] of Object.entries(u.$inc||{}))source[k]=(source[k]||0)+v;await this.insert(t,source);return {matchedCount:0,upsertedCount:1}}for(const row of rows){const updated={...row,...u.$set};for(const [k,v] of Object.entries(u.$inc||{}))updated[k]=(updated[k]||0)+v;const v=await this.value(t,updated);this.unique(t,v,row);Object.assign(row,v)}return {matchedCount:rows.length,modifiedCount:rows.length}}
 async remove(t,f){const n=this.state[t].length;this.state[t]=this.state[t].filter(x=>!match(x,f));return {deletedCount:n-this.state[t].length}}
 async count(t,f={}){return this.state[t].filter(x=>match(x,f)).length}
 async sum(t,f,k){return this.state[t].filter(x=>match(x,f)).reduce((n,d)=>n+(d[k]||0),0)}
 async ping(){}
 async transaction(fn){if(this.inside)return fn(this);const previous=this.lock.tail;let release;this.lock.tail=new Promise(r=>release=r);await previous;const backup=clone(this.state);try{return await fn(new FixtureRepository(this.state,this.models,true,this.lock))}catch(e){for(const k of Object.keys(this.state))this.state[k]=backup[k];throw e}finally{release()}}
 async clinicTransaction(cid,fn){return this.transaction(async tx=>{const r=await tx.update('clinics',{id:cid},{$inc:{revision:1}});if(!r.matchedCount)throw Object.assign(Error('Clinic not found'),{status:404});return fn(tx)})}
}
export async function testRepository(){
 const uri=process.env.MONGODB_TEST_URI;
 if(!uri){const DB=new FixtureRepository();return {DB,kind:'isolated Mongoose schema/API fixture',close:async()=>{}}}
 // Always use a fresh random DB name, never the database from the URI.
 const name='clinicflow_qa_'+randomUUID().replaceAll('-','');
 const handle=await openDatabase(uri,name,{initialize:true});
 return {DB:handle.DB,kind:'real MongoDB replica set',close:async()=>{try{await handle.conn.dropDatabase()}finally{await handle.close()}}};
}
