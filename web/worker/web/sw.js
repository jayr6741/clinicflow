'use strict';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
const copy={
 en:{title:'It’s your turn!',body:n=>'Token #'+n+' is being called. Please go to reception.'},
 hi:{title:'आपकी बारी आ गई!',body:n=>'टोकन #'+n+' बुलाया गया है। कृपया रिसेप्शन पर जाएँ।'},
 gu:{title:'તમારો વારો આવી ગયો!',body:n=>'ટોકન #'+n+' બોલાવવામાં આવ્યો છે. કૃપા કરીને રિસેપ્શન પર જાઓ.'}
};
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let data;try{data=event.data?.json()}catch{return}
  if(!data||!Number.isSafeInteger(data.number)||data.number<1||!(/^[\w-]{1,80}$/.test(data.clinicId))||!(/^[\w-]{1,80}$/.test(data.tokenId)))return;
  const l=copy[data.lang]||copy.en;
  await self.registration.showNotification(l.title,{body:l.body(data.number),tag:'clinicflow-turn-'+data.tokenId,renotify:true,icon:'/icon-192.png',badge:'/icon-192.png',vibrate:[200,100,200],data:{path:'/book/'+data.clinicId}});
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const path=event.notification.data?.path;
  if(typeof path!=='string'||!/^\/book\/[\w-]{1,80}$/.test(path))return;
  const url=new URL(path,self.location.origin).href;
  const all=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const current=all.find(c=>c.url.split('?')[0]===url);if(current){await current.focus();return}
  await self.clients.openWindow(url);
 })());
});
