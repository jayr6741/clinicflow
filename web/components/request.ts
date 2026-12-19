// Bound HTTP requests so a lost mobile connection cannot leave controls stuck.
export class ApiError extends Error{status:number;constructor(message:string,status:number){super(message);this.status=status}}
export async function api<T>(path:string,options:RequestInit={},timeoutMs=/^\/api\/clinic\/[^/]+\/queue(?:\/|$)/.test(path)?15000:30000):Promise<T>{
 const controller=new AbortController();
 let timedOut=false;
 const source=options.signal;
 const relay=()=>controller.abort(source?.reason);
 if(source?.aborted)relay();else source?.addEventListener('abort',relay,{once:true});
 const timeout=setTimeout(()=>{timedOut=true;controller.abort()},timeoutMs);
 try{
  const response=await fetch(path,{...options,credentials:'same-origin',headers:{'Content-Type':'application/json',...options.headers},cache:'no-store',signal:controller.signal});
  let data;
  try{data=await response.json()}catch(e){
   if(controller.signal.aborted)throw e;
   throw new ApiError('Service returned an invalid response. Please check the queue.',response.ok?502:response.status);
  }
  if(!response.ok)throw new ApiError(data?.error||'Request failed',response.status);
  return data as T;
 }catch(e){
  if(timedOut)throw new ApiError('Connection timed out. Check the latest queue status before trying again.',408);
  throw e;
 }finally{clearTimeout(timeout);source?.removeEventListener('abort',relay)}
}
export const post=<T,>(p:string,b:unknown={})=>api<T>(p,{method:'POST',body:JSON.stringify(b)});
export const patch=<T,>(p:string,b:unknown)=>api<T>(p,{method:'PATCH',body:JSON.stringify(b)});
