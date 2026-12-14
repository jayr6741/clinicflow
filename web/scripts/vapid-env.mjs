// Generate an encrypted VAPID identity for a NEW environment only.
// Do not rotate an existing identity: existing browser subscriptions depend on it.
import {pathToFileURL} from 'node:url';
export async function createEncryptedVapid(keyHex){
 if(!/^[a-f0-9]{64}$/i.test(keyHex||''))throw Error('CONFIG_ENCRYPTION_KEY must be 64 hexadecimal characters');
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const record={publicKey:Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url'),privateKey:await crypto.subtle.exportKey('jwk',pair.privateKey)};
 const key=await crypto.subtle.importKey('raw',Buffer.from(keyHex,'hex'),'AES-GCM',false,['encrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(record)));
 return Buffer.from(iv).toString('hex')+':'+Buffer.from(data).toString('hex');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.stdout.write('WEB_PUSH_VAPID_ENCRYPTED='+await createEncryptedVapid(process.env.CONFIG_ENCRYPTION_KEY)+'\n');
