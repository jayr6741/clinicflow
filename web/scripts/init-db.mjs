import {openDatabase} from '../server/database.mjs';
import {readConfig} from '../server/config.mjs';
const cfg=readConfig(process.env,{allowLocalHttp:true});
const dbc=await openDatabase(cfg.MONGODB_URI,cfg.MONGODB_DB,{initialize:true});
try{console.log('MongoDB collections and required indexes verified.')}
finally{await dbc.close()}
