// Short, single-flight snapshots avoid serverless SSE lifetime limits.
// Never replace a working screen with an error on the first transient failure.
const REFRESH_EVENT='clinicflow:queue-refresh';
export function refreshQueue(){window.dispatchEvent(new Event(REFRESH_EVENT))}
export function watchQueue<T>(path:string,receive:(data:T)=>void,failed:(status:number)=>void){
 const url=path.replace('/api/live/','/api/queue-snapshot/');
 const interval=path.includes('/staff/')?3000:5000;
 let disposed=false,paused=false,timer:ReturnType<typeof setTimeout>|undefined;
 let controller:AbortController|undefined,failures=0,last='',reported=false;
 function stop(){
  clearTimeout(timer);timer=undefined;
  const current=controller;controller=undefined;current?.abort();
 }
 function schedule(delay:number){
  if(!disposed&&!paused&&!document.hidden)timer=setTimeout(()=>void poll(),delay);
 }
 async function poll(){
  if(disposed||paused||document.hidden||controller)return;
  const request=controller=new AbortController();
  const timeout=setTimeout(()=>request.abort(),12000);
  let delay=interval;
  try{
   const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal:request.signal,headers:{Accept:'application/json'}});
   if(controller!==request)return;
   if(!response.ok){
    if([400,401,403,404,423].includes(response.status)){
     last='';reported=true;failed(response.status);
     if([401,403].includes(response.status)){paused=true;return}
     delay=interval;
    }else throw Error('Temporary response');
   }else{
    const data=await response.json() as T;
    if(controller!==request)return;
    const serialized=JSON.stringify(data);
    if(serialized!==last||reported)receive(data);
    last=serialized;failures=0;reported=false;
   }
  }catch{
   if(controller!==request)return;
   failures++;
   if(failures>=2&&!reported){reported=true;failed(503)}
   delay=Math.min(30000,interval*2**Math.min(failures,3));
  }finally{
   clearTimeout(timeout);
   if(controller===request){controller=undefined;schedule(delay)}
  }
 }
 function restart(){
  stop();if(!disposed&&!paused&&!document.hidden)void poll();
 }
 function hide(){stop();paused=true}
 function show(){paused=false;restart()}
 restart();
 document.addEventListener('visibilitychange',restart);
 window.addEventListener('online',restart);
 window.addEventListener('pagehide',hide);
 window.addEventListener('pageshow',show);
 window.addEventListener(REFRESH_EVENT,restart);
 return()=>{
  disposed=true;stop();
  document.removeEventListener('visibilitychange',restart);
  window.removeEventListener('online',restart);
  window.removeEventListener('pagehide',hide);
  window.removeEventListener('pageshow',show);
  window.removeEventListener(REFRESH_EVENT,restart);
 };
}
