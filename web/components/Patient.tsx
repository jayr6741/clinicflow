'use client';
import {watchQueue} from './live';
import {useEffect,useState,useRef,useCallback} from 'react';
import {api,post,Button,Icon,useLanguage,speak,ApiError} from './common';
import {PATIENT_TEXT,PUSH_TEXT} from './copy';
import type {PublicClinic,PublicToken} from './types';
import type {Notify} from './common';
const active=(t:PublicToken|null)=>!!t&&['Waiting','Serving','Missed'].includes(t.status);
const supported=()=>typeof window!=='undefined'&&window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const bytes=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),x=>x.charCodeAt(0));
export default function Patient({clinicId,notify}:{clinicId:string;notify:Notify}){
 const [lang,changeLang]=useLanguage('clinicflow-patient-lang'),[info,setInfo]=useState<PublicClinic|null>(null),[token,setToken]=useState<PublicToken|null>(null),[error,setError]=useState(false),[busy,setBusy]=useState(false),[pushBusy,setPushBusy]=useState(false),[enabled,setEnabled]=useState<string|null>(null),[permission,setPermission]=useState<NotificationPermission|'unsupported'>('unsupported'),[pushError,setPushError]=useState('');
 const [tracked,setTracked]=useState<string|null|undefined>(undefined);
 const visitor=useRef(''),track=useRef<string|null>(null),polling=useRef(false),bookBusy=useRef(false),pushWorking=useRef(false),pushAttempt=useRef(''),reg=useRef<Promise<ServiceWorkerRegistration|null>|null>(null);
 const l=PATIENT_TEXT[lang],pl=PUSH_TEXT[lang],key='clinicflow:'+clinicId,base='/api/public/clinics/'+encodeURIComponent(clinicId);
 const refresh=useCallback(async()=>{if(polling.current)return;polling.current=true;try{const c=await api<PublicClinic>(base);setInfo(c);setError(false);if(track.current){try{const t=await api<PublicToken>('/api/public/tokens/'+encodeURIComponent(track.current));setToken(t)}catch(e){if(e instanceof ApiError&&e.status===404){track.current=null;setToken(null)}else throw e}}}catch{setError(true);setInfo(null);setToken(null)}finally{polling.current=false}},[base]);
 useEffect(()=>{try{visitor.current=localStorage.getItem(key+':visitor')||crypto.randomUUID();localStorage.setItem(key+':visitor',visitor.current);track.current=localStorage.getItem(key+':token')}catch{visitor.current=crypto.randomUUID()}
 setTracked(track.current);
 const manifest=document.createElement('link');manifest.rel='manifest';manifest.href='/manifest.webmanifest?clinic='+encodeURIComponent(clinicId);document.head.append(manifest);
 const apple=document.createElement('link');apple.rel='apple-touch-icon';apple.href='/icon-192.png';document.head.append(apple);
 if(supported()){setPermission(Notification.permission);reg.current=navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>null)}else setPermission('unsupported');
 const visible=()=>{if(!document.hidden&&supported())setPermission(Notification.permission)};
 document.addEventListener('visibilitychange',visible);
 return()=>{document.removeEventListener('visibilitychange',visible);manifest.remove();apple.remove()};
 },[clinicId,key]);
 useEffect(()=>{
  if(tracked===undefined)return;
  return watchQueue<{info:PublicClinic;token:PublicToken|null}>(
   '/api/live/patient/'+encodeURIComponent(clinicId)+(tracked?'?token='+encodeURIComponent(tracked):''),
   data=>{
    if(track.current!==tracked)return;
    setInfo(data.info);setToken(data.token);setError(false);
   },()=>{if(track.current===tracked)setError(true)});
 },[clinicId,tracked]);
 useEffect(()=>{document.documentElement.lang=lang},[lang]);
 async function getReg(){reg.current??=navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>null);const r=await reg.current;if(!r){reg.current=null;throw Error('Service worker could not start')}if(r.active)return r;return Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(Error('Notification setup timed out')),12000))])}
 async function enable(interactive=true){if(pushWorking.current||!token||!active(token)||!supported())return;const t=token;pushWorking.current=true;pushAttempt.current=t.id+lang;setPushBusy(true);setPushError('');try{let p=Notification.permission;if(p==='default'&&interactive)p=await Notification.requestPermission();setPermission(p);if(p!=='granted'){if(interactive)notify(p==='denied'?pl.blocked:pl.failed);return}const r=await getReg();let subscription=await r.pushManager.getSubscription();if(!subscription){const v=await api<{publicKey:string}>('/api/public/tokens/'+encodeURIComponent(t.id)+'/push-key');subscription=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(v.publicKey)})}await post('/api/public/tokens/'+encodeURIComponent(t.id)+'/push',{subscription:subscription.toJSON(),language:lang});setEnabled(t.id);try{localStorage.setItem(key+':notify','yes')}catch{}if(interactive)notify(pl.success)}catch(e){if(interactive){setPushError(pl.failed+(e instanceof ApiError?' '+e.message:''));notify(pl.failed)}}finally{pushWorking.current=false;setPushBusy(false)}}
 useEffect(()=>{if(!token||!active(token)||!supported()||permission!=='granted'||pushAttempt.current===token.id+lang)return;try{if(localStorage.getItem(key+':notify')==='yes')void enable(false)}catch{}},[token?.id,token?.status,lang,permission]); // explicit stored opt-in; never prompts on load
 async function disable(){if(pushWorking.current||!token)return;pushWorking.current=true;setPushBusy(true);try{const r=await getReg(),sub=await r.pushManager.getSubscription();if(sub)await api('/api/public/tokens/'+encodeURIComponent(token.id)+'/push',{method:'DELETE',body:JSON.stringify({subscription:sub.toJSON()})});setEnabled(null);try{localStorage.setItem(key+':notify','no')}catch{}notify(pl.disabled)}catch{notify(pl.failed)}finally{pushWorking.current=false;setPushBusy(false)}}
 async function book(){if(bookBusy.current)return;bookBusy.current=true;setBusy(true);try{const t=await post<PublicToken>(base+'/tokens',{visitor:visitor.current});track.current=t.id;setTracked(t.id);setToken(t);setError(false);setInfo(c=>c?{...c,nowServing:t.nowServing}:c);try{localStorage.setItem(key+':token',t.id)}catch{}speak(l.voiceStatus(t),lang,()=>notify(l.voiceRetry));}catch(e){notify(e instanceof Error?e.message:'Unable to book token')}finally{bookBusy.current=false;setBusy(false)}}
 const listen=()=>speak(error?l.offline+'. '+l.contact:token?l.voiceStatus(token):l.voiceIntro,lang,()=>notify(l.voiceUnavailable));
 const bookButton=<Button id="patient-book" kind="green full-btn patient-primary" disabled={busy} icon="plus" onClick={()=>void book()}>{token?l.again:l.get}</Button>;
 const top=<div className="patient-top"><div className="public-brand"><span className="patient-brand-mark" aria-hidden="true">✚</span><span>ClinicFlow</span></div><div className="lang-select" role="group" aria-label={l.lang}>{([['en','English'],['hi','हिन्दी'],['gu','ગુજરાતી']] as const).map(([k,label])=><button type="button" key={k} aria-pressed={lang===k} className={lang===k?'selected':''} onClick={()=>changeLang(k)}>{label}</button>)}</div></div>;
 if(error)return <main className="public-page">{top}<div className="card lock-card"><div className="lock-mark"><Icon name="lock"/></div><h1>{l.offline}</h1><p>{l.contact}</p><Button kind="green full-btn" icon="refresh" onClick={()=>void refresh()}>{l.retry}</Button><Button kind="secondary full-btn" icon="speaker" onClick={listen}>{l.help}</Button></div></main>;
 if(!info)return <main className="public-page">{top}<div className="card" aria-live="polite">Loading…</div></main>;
 const status=token?({Waiting:l.waiting,Serving:l.serving,Completed:l.completed,Missed:l.missed,Cancelled:l.cancelled,Expired:l.expired} as Record<string,string>)[token.status]||token.status:'';
 // The booked view is separate from the booking form, including restored tokens.
 if(token)return <main className="public-page patient-ticket-view">
  {top}
  <header className="ticket-clinic"><h1>{info.name}</h1><p>{info.doctor} · {info.timing}</p></header>
  <section className={'ticket-hero '+(token.status==='Serving'?'ticket-serving':token.status==='Missed'?'ticket-missed':'')} aria-label={l.your}>
   <span className="ticket-label">{l.your}</span>
   <strong className="ticket-number">#{token.number}</strong>
   <h2 aria-live="polite">{status}</h2>
   <p>{token.status==='Serving'?l.report:token.status==='Missed'?l.missedHelp:active(token)?l.autoupdate:''}</p>
  </section>
  <section className={'ticket-metrics'+(token.status==='Waiting'?'':' ticket-metrics-single')} aria-live="polite">
   <div><span><Icon name="queue"/> {l.now}</span><strong>{token.nowServing==null?'—':'#'+token.nowServing}</strong>{token.nowServing==null&&<small>{l.noCurrent}</small>}</div>
   {token.status==='Waiting'&&<div><span><Icon name="staff"/> {l.ahead}</span><strong>{token.ahead}</strong></div>}
  </section>
  <div className="ticket-actions">
   <Button kind="green full-btn token-listen" icon="speaker" onClick={listen}>{l.listen}</Button>
   <Button kind="secondary full-btn" icon="refresh" onClick={()=>void refresh()}>{l.refresh}</Button>
  </div>
  {active(token)&&<section className="ticket-notifications">
   {permission==='unsupported'?<p>{pl.unsupported}</p>:permission==='denied'?<p>{pl.blocked}</p>:<>
    <Button kind="secondary full-btn" icon={enabled===token.id?'check':'speaker'} disabled={pushBusy} onClick={()=>enabled===token.id?void disable():void enable()}>{pushBusy?pl.busy:enabled===token.id?pl.off:pl.enable}</Button>
    <p>{enabled===token.id?pl.on:pl.desc}</p>
    {pushError&&<p role="alert">{pushError}</p>}
   </>}
  </section>}
  {!active(token)&&bookButton}
  <p className="ticket-note">{l.note}</p>
  <style>{ticketCSS}</style>
 </main>;
 return <main className="public-page">{top}<div className="patient-clinic"><span className="tag">{l.booking}</span><h1>{info.name}</h1><p>{info.doctor} · {info.timing}</p></div><div className="now-card" aria-live="polite"><div><div className="now-label">{l.now}</div><div className="now-number">{info.nowServing==null?'—':'#'+info.nowServing}</div>{info.nowServing==null&&<p className="now-caption">{l.noCurrent}</p>}</div><div className="now-icon"><Icon name="queue"/></div></div>
 <div className="card patient-start"><h2>{l.noToken}</h2><p>{l.noLogin}</p>{bookButton}<div className="patient-steps">{[['plus',l.step1],['history',l.step2],['check',l.step3]].map(([i,label],n)=><div key={i}><div className="step-icon"><Icon name={i}/></div><b>{n+1}. {label}</b></div>)}</div></div>
 <div className="patient-actionbar" aria-label={l.booking}><Button kind="secondary full-btn patient-listen" icon="speaker" onClick={listen}>{l.help}</Button><Button kind="ghost full-btn" icon="refresh" onClick={()=>void refresh()}>{l.refresh}</Button></div><div className="footer">{l.note}</div></main>
}


// Scoped to the token status screen so the booking form and staff UI are unchanged.
const ticketCSS = `
.public-page.patient-ticket-view{box-sizing:border-box;max-width:500px;width:100%;min-height:100dvh;margin:0 auto;padding:10px 14px max(12px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:9px}
.patient-ticket-view .patient-top{position:static;flex-wrap:nowrap;gap:8px;padding:0;margin:0;align-items:center}
.patient-ticket-view .patient-top .public-brand{font-size:18px;gap:6px}
.patient-ticket-view .patient-brand-mark{display:grid;place-items:center;width:31px;height:31px;border-radius:9px;background:#d9eee8;color:#11776d;font-size:20px}
.patient-ticket-view .patient-top .lang-select{width:auto;flex:0 1 auto;gap:2px;padding:2px;border-radius:11px;min-width:0}
.patient-ticket-view .lang-select button{min-height:44px;flex:initial;font-size:12px;padding:5px 7px;white-space:nowrap}
.patient-ticket-view .ticket-clinic{padding:0 2px;overflow-wrap:anywhere}
.patient-ticket-view .ticket-clinic h1{font-size:clamp(19px,5.8vw,26px);line-height:1.2;letter-spacing:-.5px;margin:0;color:#193b4d}
.patient-ticket-view .ticket-clinic p{font-size:13px;line-height:1.4;margin:3px 0 0;color:#52697a}
.patient-ticket-view .ticket-hero{background:linear-gradient(145deg,#143b50,#116a67);color:#fff;border-radius:22px;padding:15px 12px;text-align:center;display:grid;justify-items:center;gap:3px}
.patient-ticket-view .ticket-label{font-size:13px;font-weight:750;letter-spacing:1px;text-transform:uppercase;color:#d3eee9}
.patient-ticket-view .ticket-number{font-size:clamp(58px,15vw,78px);font-variant-numeric:tabular-nums;line-height:1.05;letter-spacing:-2px;color:white;max-width:100%;overflow-wrap:anywhere}
.patient-ticket-view .ticket-hero h2{font-size:20px;line-height:1.25;color:white;margin:2px 0 0}
.patient-ticket-view .ticket-hero p{font-size:13px;line-height:1.35;color:#d3eee9;margin:0;overflow-wrap:anywhere}
.patient-ticket-view .ticket-hero p:empty{display:none}
.patient-ticket-view .ticket-serving{background:linear-gradient(145deg,#09634d,#11846e)}
.patient-ticket-view .ticket-missed{background:linear-gradient(145deg,#755018,#986624)}
.patient-ticket-view .ticket-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.patient-ticket-view .ticket-metrics-single{grid-template-columns:minmax(0,1fr)}
.patient-ticket-view .ticket-metrics>div{background:#fff;border:1px solid #dce7eb;border-radius:15px;padding:10px 8px;text-align:center;display:grid;gap:4px;justify-items:center;min-width:0}
.patient-ticket-view .ticket-metrics span{display:flex;align-items:center;justify-content:center;gap:5px;font-size:13px;line-height:1.3;color:#52697a;font-weight:650;flex-wrap:wrap}
.patient-ticket-view .ticket-metrics .ui-icon{width:18px;height:18px;color:#11776d;flex-shrink:0}
.patient-ticket-view .ticket-metrics strong{font-size:30px;line-height:1;color:#193b4d;font-variant-numeric:tabular-nums}
.patient-ticket-view .ticket-metrics small{font-size:12px;color:#52697a}
.patient-ticket-view .ticket-actions{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:8px}
.patient-ticket-view .full-btn{margin:0;min-height:48px;white-space:normal;line-height:1.3;padding:8px 9px;border-radius:13px;font-size:14px}
.patient-ticket-view .ticket-notifications{background:#eaf4f4;border:1px solid #d8e9e9;border-radius:15px;padding:8px;display:grid;gap:5px}
.patient-ticket-view .ticket-notifications .btn{min-height:44px}
.patient-ticket-view .ticket-notifications p,.patient-ticket-view .ticket-note{font-size:12px;line-height:1.4;text-align:center;color:#52697a;margin:0;overflow-wrap:anywhere}
.patient-ticket-view .ticket-notifications p[role=alert]{color:#9c2525}
.patient-ticket-view .ticket-note{padding:0 4px}
@media(max-width:360px){.patient-ticket-view .patient-top{flex-wrap:wrap}.patient-ticket-view .patient-top .lang-select{width:100%;flex:1 1 100%}.patient-ticket-view .lang-select button{flex:1}.public-page.patient-ticket-view{padding-inline:10px}.patient-ticket-view .ticket-hero{padding:12px 8px}}
@media(min-width:700px){.public-page.patient-ticket-view{padding:26px 18px;gap:13px}.patient-ticket-view .ticket-hero{padding:22px 16px}}
`;
