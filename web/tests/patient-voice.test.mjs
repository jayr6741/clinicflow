import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PATIENT_TEXT} from '../components/copy.ts';
import {speak,queueAnnouncement,announceQueueTurn} from '../components/voice.ts';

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


test('clinic queue announces the confirmed token number in the selected language and supports replay',()=>{
 const saved={window:globalThis.window,SpeechSynthesisUtterance:globalThis.SpeechSynthesisUtterance};
 const played=[];let failures=0;
 try{
  globalThis.SpeechSynthesisUtterance=class{constructor(message){this.text=message}};
  globalThis.window={speechSynthesis:{cancel(){},getVoices(){return []},speak(u){played.push(u)}}};
  for(const lang of ['en','hi','gu']){
   announceQueueTurn(19,lang,()=>failures++);
   const u=played.at(-1);
   assert.equal(u.text,queueAnnouncement(19,lang));
   assert.match(u.text,/19/);assert.equal(u.lang,lang+'-IN');
   announceQueueTurn(null,lang,()=>failures++);
   assert.equal(played.at(-1).text,queueAnnouncement(null,lang));
   assert.doesNotMatch(played.at(-1).text,/\d/);
  }
  assert.equal(played.length,6);assert.equal(failures,0);
  played.at(-1).onerror({error:'not-allowed'});assert.equal(failures,1);
 }finally{for(const [key,value] of Object.entries(saved)){if(value===undefined)delete globalThis[key];else globalThis[key]=value}}
 const source=readFileSync('components/Workspace.tsx','utf8');
 const action=source.slice(source.indexOf('async function advanceQueue('),source.indexOf('const queued=tokens.filter'));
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
