import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PATIENT_TEXT} from '../components/copy.ts';
import {speak} from '../components/voice.ts';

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
