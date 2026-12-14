import {openDatabase} from '../server/database.mjs';
import {initializeOwner} from '../server/owner.mjs';
import {readConfig} from '../server/config.mjs';
const cfg=readConfig(process.env,{allowLocalHttp:true});
const dbc=await openDatabase(cfg.MONGODB_URI,cfg.MONGODB_DB,{initialize:true});
try{await initializeOwner(dbc.DB,cfg.workerEnv,process.env.OWNER_INITIAL_PASSWORD);console.log('Initial Super Admin created. Sign in at /super-admin.')}
finally{await dbc.close()}
