import {createHmac,pbkdf2Sync,randomBytes,randomUUID} from 'node:crypto';
export async function initializeOwner(db,env,password){
 const mail=env.OWNER_EMAIL?.trim().toLowerCase(),key=env.CONFIG_ENCRYPTION_KEY;
 if(!mail||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail))throw Error('Set OWNER_EMAIL first');
 if(!/^[a-f0-9]{64}$/i.test(key||''))throw Error('Invalid CONFIG_ENCRYPTION_KEY');
 const min=env.LOCAL_DEV_HTTP===true?8:14;
 if(typeof password!=='string'||password.length<min||password.length>128)throw Error('Use an initial owner password of '+min+'–128 characters');
 const existing=await db.findOne('accounts',{email:mail});
 if(existing)throw Error('Owner account already exists; this command never resets or elevates an account');
 const salt=randomBytes(16).toString('hex');
 const peppered=createHmac('sha256',Buffer.from(key,'hex')).update('clinicflow-password-v1:'+password).digest();
 const hash=pbkdf2Sync(peppered,Buffer.from(salt,'hex'),100000,32,'sha256').toString('hex');
 await db.insert('accounts',{email:mail,principal_id:'local:'+randomUUID(),salt,password_hash:hash,legacy_verified:1,created_at:Date.now()});
}
