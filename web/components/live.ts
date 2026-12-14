export function watchQueue<T>(path:string,receive:(data:T)=>void,failed:(status:number)=>void){
 let stream:EventSource|undefined;
 function stop(){stream?.close();stream=undefined}
 function resume(){if(!stream)connect()}
 function connect(){
  stop();
  if(document.hidden)return;
  const source=stream=new EventSource(path);
  source.onmessage=event=>{
   if(source!==stream)return;
   const data=JSON.parse(event.data);
   if(data.error){
    if([401,403].includes(data.error))stop();
    failed(data.error);
   }else receive(data);
  };
  source.onerror=()=>{if(source===stream)failed(503)};
 }
 connect();
 document.addEventListener('visibilitychange',connect);
 window.addEventListener('online',connect);
 window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',resume);
 return ()=>{
  stop();
  document.removeEventListener('visibilitychange',connect);
  window.removeEventListener('online',connect);
  window.removeEventListener('pagehide',stop);
  window.removeEventListener('pageshow',resume);
 };
}
