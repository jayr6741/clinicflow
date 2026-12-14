import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {createEncryptedVapid} from './vapid-env.mjs';
const key=randomBytes(32).toString('hex'),vapid=await createEncryptedVapid(key);
const text=['# Private server environment. Never commit or copy to mobile.','PUBLIC_ORIGIN=http://localhost:3000','OWNER_EMAIL=','CONFIG_ENCRYPTION_KEY='+key,'WEB_PUSH_VAPID_ENCRYPTED='+vapid,'RAZORPAY_KEY_ID=','RAZORPAY_KEY_SECRET=','RAZORPAY_WEBHOOK_SECRET=','MONGODB_URI=','MONGODB_DB=clinicflow_dev','PORT=3000','OWNER_INITIAL_PASSWORD=',''].join('\n');
try{writeFileSync('.env',text,{flag:'wx',mode:0o600});console.log('Created private .env. Fill MONGODB_URI and OWNER_EMAIL, and OWNER_INITIAL_PASSWORD for a fresh local database. Local development uses localhost; set a real HTTPS PUBLIC_ORIGIN before production. Optionally configure all three Razorpay credentials.')}
catch(e){if(e.code==='EEXIST')throw Error('.env already exists; refusing to replace keys');throw e}
