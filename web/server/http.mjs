import {liveHub,pipeLive} from './live.mjs';
import {createServer} from 'node:http';
import {isIP} from 'node:net';
const MAX_BODY=110000;
export function createClinicServer(worker,env,origin){
 const tasks=new Set(), live=liveHub(worker,env);
 const context={waitUntil(p){const task=Promise.resolve(p).catch(()=>{}).finally(()=>tasks.delete(task));tasks.add(task)}};
 const server=createServer(async(req,res)=>{
  try{
   const target=req.url||'/';
   // Local HTTP is never exposed through a public host or forwarded client IP.
   if(env.LOCAL_DEV_HTTP===true&&req.headers.host!==new URL(origin).host){res.writeHead(400);res.end('Use the configured local URL');return}
   if(!target.startsWith('/')||target.startsWith('//')){res.writeHead(400);res.end('Invalid request');return}
   const url=new URL(origin+target);
   if(url.origin!==origin){res.writeHead(400);res.end('Invalid request');return}
   const headers=new Headers();
   for(const [name,value] of Object.entries(req.headers)){
    if(value==null||name.startsWith('oai-')||name.startsWith('x-forwarded-')||['host','connection','transfer-encoding','content-length','cf-connecting-ip','x-real-ip'].includes(name))continue;
    headers.set(name,Array.isArray(value)?value.join(', '):value);
   }
   // This listener MUST stay on loopback behind a trusted TLS reverse proxy
   // that overwrites X-Real-IP with the actual client address.
   const peer=env.LOCAL_DEV_HTTP===true?undefined:req.headers['x-real-ip'];
   headers.set('cf-connecting-ip',typeof peer==='string'&&isIP(peer)?peer:(req.socket.remoteAddress||'unknown'));
   const chunks=[];let total=0;
   for await(const chunk of req){total+=chunk.length;if(total>MAX_BODY){res.writeHead(413);res.end('Request too large');return}chunks.push(chunk)}
   const hasBody=!['GET','HEAD'].includes(req.method);
   const request=new Request(url,{method:req.method,headers,body:hasBody?Buffer.concat(chunks):undefined});
   const stream=live.subscribe(request);
   if(stream?.ok)return pipeLive(stream,res);
   const response=stream??await worker.fetch(request,env,context);
   if(hasBody&&response.ok)live.publish(url.pathname);
   res.statusCode=response.status;
   response.headers.forEach((value,name)=>{if(name!=='set-cookie')res.setHeader(name,value)});
   const cookies=response.headers.getSetCookie();
   if(cookies.length)res.setHeader('Set-Cookie',cookies);
   res.end(req.method==='HEAD'?undefined:Buffer.from(await response.arrayBuffer()));
  }catch(error){if(!res.headersSent){res.writeHead(500,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:'Request failed'}))}else res.end();console.error('Request failed:',error?.name||'error')}
 });
 server.requestTimeout=30000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
 return {server,drain:()=>Promise.allSettled([...tasks])};
}
