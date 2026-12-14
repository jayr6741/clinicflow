import mongoose from 'mongoose';
import {createModels,definitions} from './models.mjs';
const clean=doc=>{if(!doc)return null;const {_id,...rest}=doc;return rest};
export class MongoRepository{
 constructor(conn,models,session=null){this.conn=conn;this.models=models;this.session=session}
 opts(extra={}){return {...extra,...(this.session?{session:this.session}:{})}}
 async findOne(table,filter={},sort={}){return clean(await this.models[table].findOne(filter,null,this.opts()).sort(sort).lean())}
 async find(table,filter={},sort={},limit=0){let query=this.models[table].find(filter,null,this.opts()).sort(sort).lean();if(limit)query=query.limit(limit);return (await query).map(clean)}
 async insert(table,data){const [rec]=await this.models[table].create([data],this.opts());return clean(rec.toObject())}
 async update(table,filter,update,{upsert=false,many=false}={}){const fn=many?'updateMany':'updateOne';return this.models[table][fn](filter,update,this.opts({upsert,runValidators:true,setDefaultsOnInsert:true}))}
 async remove(table,filter){return this.models[table].deleteMany(filter,this.opts())}
 async count(table,filter={}){return this.models[table].countDocuments(filter,this.opts())}
 async sum(table,filter,field){const rows=await this.models[table].aggregate([{$match:filter},{$group:{_id:null,total:{$sum:'$'+field}}}]).option(this.opts());return rows[0]?.total||0}
 async ping(){await this.conn.db.command({ping:1})}
 async transaction(fn){
  if(this.session)return fn(this);
  const session=await this.conn.startSession();
  try{return await session.withTransaction(()=>fn(new MongoRepository(this.conn,this.models,session)),{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary',maxCommitTimeMS:10000})}
  finally{await session.endSession()}
 }
 // Serialize queue, entitlement, and membership mutations for a single clinic across all server instances.
 async clinicTransaction(cid,fn){return this.transaction(async tx=>{
  const locked=await tx.update('clinics',{id:cid},{$inc:{revision:1}});
  if(!locked.matchedCount)throw Object.assign(Error('Clinic not found'),{status:404});
  return fn(tx);
 })}
}
export async function openDatabase(uri,dbName,{initialize=false}={}){
 if(!uri||!/^mongodb(\+srv)?:\/\//.test(uri))throw Error('MONGODB_URI must be set');
 const conn=mongoose.createConnection(uri,{dbName,serverSelectionTimeoutMS:10000,maxPoolSize:10,minPoolSize:0,autoIndex:false,autoCreate:false});
 try{
  await conn.asPromise();
  const hello=await conn.db.admin().command({hello:1});
  if(!hello.setName&&hello.msg!=='isdbgrid')throw Error('MongoDB replica set or Atlas cluster is required for safe transactions');
  const models=createModels(conn);
  if(initialize){
   for(const m of Object.values(models)){
    try{await m.createCollection()}catch(e){if(e.code!==48)throw e}
    await m.createIndexes();
   }
  }
  // Fail closed if a deployment points to an uninitialized database or if
  // required uniqueness/TTL indexes were accidentally removed.
  await Promise.all(Object.entries(models).map(async ([name,m])=>{
   const actual=await m.collection.indexes();
   for(const [key,opts] of definitions[name].indexes){
    const index=actual.find(x=>JSON.stringify(x.key)===JSON.stringify(key));
    if(!index||(opts.unique&&!index.unique)||(opts.expireAfterSeconds!==undefined&&index.expireAfterSeconds!==opts.expireAfterSeconds)||(opts.partialFilterExpression&&JSON.stringify(index.partialFilterExpression)!==JSON.stringify(opts.partialFilterExpression)))throw Error('MongoDB index missing or incompatible: '+name+' '+Object.keys(key).join(',')+'. Run database initialization.');
   }
  }));
  return {DB:new MongoRepository(conn,models),conn,close:()=>conn.close()};
 }catch(e){await conn.close().catch(()=>{});throw e}
}
