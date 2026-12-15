import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PATIENT_TEXT} from '../components/copy.ts';
import {speak,queueAnnouncement,announceQueueTurn,prepareQueueVoice,queueVoiceClips} from '../components/voice.ts';

test('booking voice uses the freshly generated token and live count in all three languages',()=>{
 const t={id:'qa-token',number:42,status:'Waiting',ahead:3,nowServing:39,clinic:'QA'};
 for(const lang of ['en','hi','gu']){
  const l=PATIENT_TEXT[lang],message=l.voiceStatus(t);
  for(const n of [42,3,39])assert.ok(message.includes(String(n)),lang+' should announce '+n);
  const serving=l.voiceStatus({...t,status:'Serving',nowServing:42,ahead:0});
  assert.ok(serving.includes('42'));assert.notEqual(serving,message);
 }
 const source=readFileSync('components/Patient.tsx','utf8');
 const start=source.indexOf('async function book()'),end=source.indexOf('const listen=',start);
 const booking=source.slice(start,end);
 assert.match(booking,/await post<PublicToken>/);
 assert.match(booking,/setToken\(t\)/);
 assert.match(booking,/speak\(l\.voiceStatus\(t\),lang/);
 assert.ok(booking.indexOf('await post')<booking.indexOf('speak(l.voiceStatus(t)'));
 assert.equal((booking.match(/speak\(/g)||[]).length,1);
 assert.match(source,/token-listen.*onClick=\{listen\}.*\{l.listen\}/);
 assert.match(source,/token\?l.voiceStatus\(token\)/);
});

test('speech chooses requested language and handles blocked playback without breaking booking',()=>{
 const originals={window:globalThis.window,SpeechSynthesisUtterance:globalThis.SpeechSynthesisUtterance};
 let utterance,calls=0,failures=0;
 try{
  globalThis.SpeechSynthesisUtterance=class{constructor(message){this.text=message}};
  globalThis.window={speechSynthesis:{cancel(){},getVoices(){return [{lang:'gu-IN'},{lang:'hi-IN'}]},speak(u){calls++;utterance=u}}};
  speak('ટોકન 42','gu',()=>failures++);
  assert.equal(calls,1);assert.equal(utterance.lang,'gu-IN');assert.equal(utterance.voice.lang,'gu-IN');
  utterance.onerror({error:'interrupted'});assert.equal(failures,0);
  utterance.onerror({error:'not-allowed'});assert.equal(failures,1);
  delete globalThis.window.speechSynthesis;
  speak('Your token is 42','en',()=>failures++);assert.equal(failures,2);
 }finally{
  for(const [key,value] of Object.entries(originals)){if(value===undefined)delete globalThis[key];else globalThis[key]=value}
 }
});


test('clinic queue uses real bundled Hindi/Gujarati audio even with only English native voice',async()=>{
 const saved={window:globalThis.window,SpeechSynthesisUtterance:globalThis.SpeechSynthesisUtterance,fetch:globalThis.fetch};
 const native=[],played=[],paths=[];let failures=0,activeContext;
 class AudioMock{
  constructor(){this.state='suspended';this.currentTime=0;this.destination={};activeContext=this}
  resume(){this.state='running';return Promise.resolve()}
  decodeAudioData(data){assert.ok(data.byteLength>100000);return Promise.resolve({duration:100})}
  createBufferSource(){return {connect(){},disconnect(){},stop(){},start(when,offset,duration){played.push([when,offset,duration])}}}
 }
 try{
  globalThis.SpeechSynthesisUtterance=class{constructor(message){this.text=message}};
  globalThis.window={AudioContext:AudioMock,speechSynthesis:{cancel(){},getVoices(){return [{lang:'en-US'}]},speak(u){native.push(u)}}};
  globalThis.fetch=async path=>{paths.push(path);const data=readFileSync('public'+path);return new Response(data)};
  for(const lang of ['hi','gu']){
   const manifest=JSON.parse(readFileSync('public/voice/'+lang+'-v1.json','utf8'));
   prepareQueueVoice(lang);assert.equal(activeContext.state,'running');
   const start=played.length;announceQueueTurn(20,lang,()=>failures++);
   await new Promise(resolve=>setTimeout(resolve,10));
   assert.deepEqual(played.slice(start).map(x=>x.slice(1)),['prefix','20','suffix'].map(k=>manifest.clips[k]));
   announceQueueTurn(null,lang,()=>failures++);await new Promise(resolve=>setTimeout(resolve,10));
   assert.deepEqual(played.at(-1).slice(1),manifest.clips.empty);
   assert.equal(paths.filter(x=>x==='/voice/'+lang+'-v1.mp3').length,1);
  }
  assert.equal(native.length,0);assert.equal(failures,0);
  // When both languages are installed, use the identical native voice object
  // selected by patient booking, not the lower-quality recorded pack.
  const guVoice={lang:'gu-IN',name:'Gujarati device voice'},hiVoice={lang:'hi-IN',name:'Hindi device voice'};
  globalThis.window.speechSynthesis.getVoices=()=>[{lang:'en-US'},guVoice,hiVoice];
  const countBefore=played.length;
  for(const [lang,voice] of [['gu',guVoice],['hi',hiVoice]]){
   speak('Patient status',lang,()=>failures++);
   const patientVoice=native.at(-1).voice;assert.equal(patientVoice,voice);
   announceQueueTurn(20,lang,()=>failures++);
   assert.equal(native.at(-1).voice,patientVoice);assert.equal(native.at(-1).text,queueAnnouncement(20,lang));
  }
  await new Promise(resolve=>setTimeout(resolve,10));assert.equal(played.length,countBefore);
  // If the preferred native voice actually errors, continue with the same
  // language's pack, not English and not a duplicate native utterance.
  native.at(-1).onerror({error:'synthesis-failed'});
  await new Promise(resolve=>setTimeout(resolve,10));
  const hiIndex=JSON.parse(readFileSync('public/voice/hi-v1.json','utf8'));
  assert.deepEqual(played.slice(countBefore).map(x=>x.slice(1)),['prefix','20','suffix'].map(k=>hiIndex.clips[k]));
  globalThis.window.speechSynthesis.getVoices=()=>[{lang:'en-US'}];

  assert.deepEqual(queueVoiceClips(1234),['prefix','1','thousand','2','hundred','34','suffix']);
  assert.deepEqual(queueVoiceClips(12345678),['prefix','1','crore','23','lakh','45','thousand','6','hundred','78','suffix']);
  announceQueueTurn(19,'en',()=>failures++);assert.equal(native.at(-1).text,queueAnnouncement(19,'en'));
  // A broken audio device with only English native voice must not read Gujarati in English.
  activeContext.state='suspended';activeContext.resume=()=>Promise.reject(Error('blocked'));
  const before=native.length;announceQueueTurn(19,'gu',()=>failures++);
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(native.length,before);assert.equal(failures,1);
 }finally{for(const [key,value] of Object.entries(saved)){if(value===undefined)delete globalThis[key];else globalThis[key]=value}}
 const source=readFileSync('components/Workspace.tsx','utf8');
 const action=source.slice(source.indexOf('async function advanceQueue('),source.indexOf('const queued=tokens.filter'));
 assert.ok(action.indexOf('prepareQueueVoice(voiceLang)')<action.indexOf('await post'));
 assert.ok(action.indexOf('await post')<action.indexOf('announceQueueTurn(called.number'));
 assert.match(action,/active\?\.id===called.id&&active.called_at===called.calledAt/);
 assert.match(action,/called===null&&!active/);
 assert.match(source,/advanceQueue\('next',serving\)/);
 assert.match(source,/advanceQueue\('skip',serving\)/);
 assert.match(source,/announceQueueTurn\(serving.number,voiceLang/);
});


test('live queue remembers a separate voice language and uses it for automatic and replay announcements',()=>{
 const source=readFileSync('components/Workspace.tsx','utf8');
 assert.match(source,/useLanguage\('clinicflow-dash-lang'\)/);
 assert.match(source,/\[voiceLang,setVoiceLang\]=useLanguage\('clinicflow-voice-lang'\)/);
 assert.match(source,/className="queue-voice-language"[\s\S]*?<select value=\{voiceLang\}[\s\S]*?setVoiceLang\(e.target.value\)/);
 for(const lang of ['en','hi','gu'])assert.ok(source.includes('<option value="'+lang+'">'));
 assert.match(source,/announceQueueTurn\(called.number,context.voiceLang,onUnavailable\)/);
 assert.match(source,/announceQueueTurn\(null,context.voiceLang,onUnavailable\)/);
 assert.match(source,/announceQueueTurn\(serving.number,voiceLang,/);
});
