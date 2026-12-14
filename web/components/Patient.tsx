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
   },()=>setError(true));
 },[clinicId,tracked]);
 useEffect(()=>{document.documentElement.lang=lang},[lang]);
 async function getReg(){reg.current??=navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>null);const r=await reg.current;if(!r){reg.current=null;throw Error('Service worker could not start')}if(r.active)return r;return Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(Error('Notification setup timed out')),12000))])}
 async function enable(interactive=true){if(pushWorking.current||!token||!active(token)||!supported())return;const t=token;pushWorking.current=true;pushAttempt.current=t.id+lang;setPushBusy(true);setPushError('');try{let p=Notification.permission;if(p==='default'&&interactive)p=await Notification.requestPermission();setPermission(p);if(p!=='granted'){if(interactive)notify(p==='denied'?pl.blocked:pl.failed);return}const r=await getReg();let subscription=await r.pushManager.getSubscription();if(!subscription){const v=await api<{publicKey:string}>('/api/public/tokens/'+encodeURIComponent(t.id)+'/push-key');subscription=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(v.publicKey)})}await post('/api/public/tokens/'+encodeURIComponent(t.id)+'/push',{subscription:subscription.toJSON(),language:lang});setEnabled(t.id);try{localStorage.setItem(key+':notify','yes')}catch{}if(interactive)notify(pl.success)}catch(e){if(interactive){setPushError(pl.failed+(e instanceof ApiError?' '+e.message:''));notify(pl.failed)}}finally{pushWorking.current=false;setPushBusy(false)}}
 useEffect(()=>{if(!token||!active(token)||!supported()||permission!=='granted'||pushAttempt.current===token.id+lang)return;try{if(localStorage.getItem(key+':notify')==='yes')void enable(false)}catch{}},[token?.id,token?.status,lang,permission]); // explicit stored opt-in; never prompts on load
 async function disable(){if(pushWorking.current||!token)return;pushWorking.current=true;setPushBusy(true);try{const r=await getReg(),sub=await r.pushManager.getSubscription();if(sub)await api('/api/public/tokens/'+encodeURIComponent(token.id)+'/push',{method:'DELETE',body:JSON.stringify({subscription:sub.toJSON()})});setEnabled(null);try{localStorage.setItem(key+':notify','no')}catch{}notify(pl.disabled)}catch{notify(pl.failed)}finally{pushWorking.current=false;setPushBusy(false)}}
 async function book(){if(bookBusy.current)return;bookBusy.current=true;setBusy(true);try{const t=await post<PublicToken>(base+'/tokens',{visitor:visitor.current});track.current=t.id;setTracked(t.id);setToken(t);try{localStorage.setItem(key+':token',t.id)}catch{}}catch(e){notify(e instanceof Error?e.message:'Unable to book token')}finally{bookBusy.current=false;setBusy(false)}}
 const listen=()=>speak(error?l.offline+'. '+l.contact:token&&info?l.voiceStatus(token,info):l.voiceIntro,lang,()=>notify('Voice is not available on this device.'));
 const bookButton=<Button id="patient-book" kind="green full-btn patient-primary" disabled={busy} icon="plus" onClick={()=>void book()}>{token?l.again:l.get}</Button>;
 const top=<div className="patient-top"><div className="public-brand"><span className="patient-brand-mark" aria-hidden="true">✚</span><span>ClinicFlow</span></div><div className="lang-select" role="group" aria-label={l.lang}>{([['en','English'],['hi','हिन्दी'],['gu','ગુજરાતી']] as const).map(([k,label])=><button type="button" key={k} aria-pressed={lang===k} className={lang===k?'selected':''} onClick={()=>changeLang(k)}>{label}</button>)}</div></div>;
 if(error)return <main className="public-page">{top}<div className="card lock-card"><div className="lock-mark"><Icon name="lock"/></div><h1>{l.offline}</h1><p>{l.contact}</p><Button kind="green full-btn" icon="refresh" onClick={()=>void refresh()}>{l.retry}</Button><Button kind="secondary full-btn" icon="speaker" onClick={listen}>{l.help}</Button></div></main>;
 if(!info)return <main className="public-page">{top}<div className="card" aria-live="polite">Loading…</div></main>;
 const status=token?({Waiting:l.waiting,Serving:l.serving,Completed:l.completed,Missed:l.missed,Cancelled:l.cancelled,Expired:l.expired} as Record<string,string>)[token.status]||token.status:'';
 return <main className="public-page">{top}<div className="patient-clinic"><span className="tag">{l.booking}</span><h1>{info.name}</h1><p>{info.doctor} · {info.timing}</p></div><div className="now-card" aria-live="polite"><div><div className="now-label">{l.now}</div><div className="now-number">{info.nowServing==null?'—':'#'+info.nowServing}</div>{info.nowServing==null&&<p className="now-caption">{l.noCurrent}</p>}</div><div className="now-icon"><Icon name="queue"/></div></div>
 {token?<div className={'card patient-token '+(token.status==='Serving'?'your-turn':token.status==='Missed'?'missed-turn':'')}><div className="eyebrow">{l.your}</div><div className="patient-ring">#{token.number}</div><h2 aria-live="polite">{status}</h2>{token.status==='Waiting'&&<div className="patient-metrics"><div><Icon name="staff"/><b>{token.ahead}</b><span>{l.ahead}</span></div></div>}<p className="patient-hint">{token.status==='Serving'?l.report:token.status==='Missed'?l.missedHelp:l.autoupdate}</p></div>:<div className="card patient-start"><h2>{l.noToken}</h2><p>{l.noLogin}</p>{bookButton}<div className="patient-steps">{[['plus',l.step1],['history',l.step2],['check',l.step3]].map(([i,label],n)=><div key={i}><div className="step-icon"><Icon name={i}/></div><b>{n+1}. {label}</b></div>)}</div></div>}
 {active(token)&&<div className="notify-card">{permission==='unsupported'?<p>{pl.unsupported}</p>:permission==='denied'?<p>{pl.blocked}</p>:<><div className="notify-copy"><div className="notify-symbol"><Icon name="speaker"/></div><div><b>{enabled===token?.id?pl.on:pl.enable}</b><p>{pl.desc}</p></div></div>{pushError&&<p role="alert">{pushError}</p>}<Button kind={(enabled===token?.id?'secondary':'green')+' full-btn'} icon={enabled===token?.id?'check':'speaker'} disabled={pushBusy} onClick={()=>enabled===token?.id?void disable():void enable()}>{pushBusy?pl.busy:enabled===token?.id?pl.off:pl.enable}</Button></>}</div>}
 {token&&!active(token)&&bookButton}<div className="patient-actionbar" aria-label={l.booking}><Button kind="secondary full-btn patient-listen" icon="speaker" onClick={listen}>{token?l.listen:l.help}</Button><Button kind="ghost full-btn" icon="refresh" onClick={()=>void refresh()}>{l.refresh}</Button></div><div className="footer">{l.note}</div></main>
}
