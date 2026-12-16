import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matchingNativeVoice,queueAnnouncement,speakText,announceQueueTurn,announceGenerated,prepareVoice,stopVoice} from '../components/voice.ts';
import {PATIENT_TEXT} from '../components/copy.ts';
const token={id:'qa',number:42,status:'Waiting',ahead:3,nowServing:39,clinic:'qa'};
test('native voice chooses matching locale and prefers identifiable female voices',()=>{
 const voices=[{lang:'en-US',name:'David'},{lang:'en-IN',name:'Veena'},{lang:'hi-IN',name:'Hemant'},{lang:'hi-IN',name:'Swara Female'},{lang:'gu-IN',name:'Gujarati Female'}];
 assert.equal(matchingNativeVoice('en',voices).name,'Veena');
 assert.equal(matchingNativeVoice('hi',voices).name,'Swara Female');
 assert.equal(matchingNativeVoice('gu',voices).name,'Gujarati Female');
 assert.equal(matchingNativeVoice('gu',voices.slice(0,2)),undefined);
});
test('patient and clinic share native speech language, including all live numbers, never fetch packed audio',()=>{
 const saved={window:globalThis.window,SpeechSynthesisUtterance:globalThis.SpeechSynthesisUtterance,fetch:globalThis.fetch};const spoken=[];let failures=0;
 try{
  const voices=['en','hi','gu'].map(lang=>({lang:lang+'-IN',name:lang+' Female'}));
  globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  globalThis.window={speechSynthesis:{getVoices:()=>voices,cancel(){},resume(){},speak(u){spoken.push(u)}}};
  globalThis.fetch=()=>{throw Error('No packed audio may be fetched')};
  for(const lang of ['en','hi','gu']){
   prepareVoice(lang);speakText(PATIENT_TEXT[lang].voiceStatus(token),lang,()=>failures++);
   const patient=spoken.at(-1);for(const n of [42,3,39])assert.ok(patient.text.includes(String(n)));
   announceQueueTurn(42,lang,()=>failures++);assert.equal(spoken.at(-1).voice,patient.voice);assert.equal(spoken.at(-1).text,queueAnnouncement(42,lang));
   announceGenerated(43,lang,()=>failures++);assert.match(spoken.at(-1).text,/43/);
   announceQueueTurn(null,lang,()=>failures++);assert.doesNotMatch(spoken.at(-1).text,/\d/);
  }
  assert.equal(failures,0);
  globalThis.window.speechSynthesis.getVoices=()=>[voices[0]];
  let count=spoken.length;announceQueueTurn(2,'gu',()=>failures++);assert.equal(failures,1);assert.equal(spoken.length,count);
  globalThis.window.speechSynthesis.getVoices=()=>[];
  announceQueueTurn(2,'gu',()=>failures++);assert.equal(spoken.at(-1).lang,'gu-IN');spoken.at(-1).onerror({error:'not-allowed'});assert.equal(failures,2);
 }finally{stopVoice();for(const [k,v] of Object.entries(saved)){if(v===undefined)delete globalThis[k];else globalThis[k]=v}}
});
test('token generation still announces only confirmed results and listen uses native engine',()=>{
 const patient=readFileSync('components/Patient.tsx','utf8'),clinic=readFileSync('components/Workspace.tsx','utf8');
 const book=patient.slice(patient.indexOf('async function book()'),patient.indexOf('const listen='));
 assert.ok(book.indexOf('prepareVoice(lang)')<book.indexOf('await post'));assert.ok(book.indexOf('await post')<book.indexOf('speakText(l.voiceStatus(t),lang'));
 assert.match(patient,/token-listen.*onClick=\{listen\}.*\{l.listen\}/);
 const advance=clinic.slice(clinic.indexOf('async function advanceQueue('),clinic.indexOf('const queued=tokens.filter'));
 assert.ok(advance.indexOf('await post')<advance.indexOf('announceQueueTurn(called.number'));assert.match(advance,/active\?\.id===called.id&&active.called_at===called.calledAt/);
 assert.match(clinic,/announceQueueTurn\(serving.number,voiceLang,/);
 assert.match(clinic,/announceGenerated\(result.number,voiceLang,/);
});
