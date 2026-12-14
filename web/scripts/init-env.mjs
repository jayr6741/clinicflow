import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {createEncryptedVapid} from './vapid-env.mjs';
const key=randomBytes(32).toString('hex'),vapid=await createEncryptedVapid(key);
const text=['# Private server environment. Never commit or copy to mobile.','PUBLIC_ORIGIN=https://YOUR_DOMAIN','OWNER_EMAIL=','CONFIG_ENCRYPTION_KEY='+key,'WEB_PUSH_VAPID_ENCRYPTED='+vapid,'RAZORPAY_KEY_ID=','RAZORPAY_KEY_SECRET=','RAZORPAY_WEBHOOK_SECRET=','MONGODB_URI=','MONGODB_DB=clinicflow','PORT=3000',''].join('\n');
try{writeFileSync('.env',text,{flag:'wx',mode:0o600});console.log('Created private .env. Fill PUBLIC_ORIGIN, MONGODB_URI, OWNER_EMAIL and optionally all three Razorpay credentials.')}
catch(e){if(e.code==='EEXIST')throw Error('.env already exists; refusing to replace keys');throw e}
