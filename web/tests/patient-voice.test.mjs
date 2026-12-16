import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {queueVoiceClips,numberClips,patientVoiceClips,announcePatient,announceQueueTurn,prepareVoice,stopVoice} from '../components/voice.ts';

const token={id:'qa',number:42,status:'Waiting',ahead:3,nowServing:39,clinic:'qa'};
test('live patient and queue announcements use correct clips, never call waiting patients',()=>{
 assert.deepEqual(patientVoiceClips(token),['your','42','ahead','3','now','39']);
 assert.deepEqual(patientVoiceClips({...token,nowServing:null}),['your','42','ahead','3','noCurrent']);
 assert.deepEqual(patientVoiceClips({...token,status:'Serving'}),['your','42','serving']);
 for(const [status,key] of [['Missed','missed'],['Completed','completed'],['Cancelled','cancelled'],['Expired','expired']])assert.deepEqual(patientVoiceClips({...token,status}),['your','42',key]);
 assert.deepEqual(queueVoiceClips(42),['prefix','42','suffix']);assert.deepEqual(queueVoiceClips(null),['empty']);
 assert.deepEqual(numberClips(12345),['12','thousand','3','hundred','45']);
 assert.throws(()=>numberClips(-1));
 for(const lang of ['en','hi','gu']){
  const manifest=JSON.parse(readFileSync('public/voice/'+lang+'-v3.json','utf8'));
  assert.equal(manifest.language,lang);assert.equal(manifest.voice,'female-f3');assert.equal(Object.keys(manifest.clips).length,120);
  for(const k of [...patientVoiceClips(token),...queueVoiceClips(42),'intro','offline','help','completed','cancelled','expired','missed','serving','noCurrent','inactive','hundred','thousand','lakh','crore'])assert.ok(manifest.clips[k],lang+' '+k);
  assert.ok(readFileSync('public/voice/'+lang+'-v3.mp3').length>10000);
 }
});
test('same bundled engine plays all languages without ever consulting browser speech',async()=>{
 const saved={window:globalThis.window,fetch:globalThis.fetch};
 const requests=[],started=[];let context,failures=0;
 class MockAudio{
  constructor(){context=this;this.state='suspended';this.currentTime=1;this.destination={}}
  async resume(){this.state='running'}
  async decodeAudioData(){return {duration:300}}
  createBufferSource(){return {connect(){},disconnect(){},stop(){},start(...args){started.push(args)}}}
 }
 try{
  globalThis.window={AudioContext:MockAudio,get speechSynthesis(){throw Error('Browser voice forbidden')}};
  globalThis.fetch=async url=>{requests.push(url);return {ok:true,json:async()=>JSON.parse(readFileSync('public'+url,'utf8')),arrayBuffer:async()=>new ArrayBuffer(1)}};
  for(const lang of ['en','hi','gu']){
   prepareVoice(lang);assert.equal(context.state,'running');let n=started.length;
   announceQueueTurn(42,lang,()=>failures++);
   await new Promise(resolve=>setTimeout(resolve,20));
   assert.equal(started.length-n,3);n=started.length;
   announcePatient(token,lang,()=>failures++);
   await new Promise(resolve=>setTimeout(resolve,20));
   assert.equal(started.length-n,6);
  }
  assert.equal(failures,0);
  for(const lang of ['en','hi','gu'])for(const ext of ['json','mp3'])assert.equal(requests.filter(x=>x==='/voice/'+lang+'-v3.'+ext).length,1);
  stopVoice();context.state='closed';globalThis.fetch=async()=>({ok:false});
  announceQueueTurn(3,'gu',()=>failures++);
  await new Promise(resolve=>setTimeout(resolve,20));assert.equal(failures,1);
 }finally{stopVoice();for(const [k,v] of Object.entries(saved)){if(v===undefined)delete globalThis[k];else globalThis[k]=v}}
});
test('booking and clinic queue unlock audio before API and announce only confirmed token',()=>{
 const patient=readFileSync('components/Patient.tsx','utf8');
 const booking=patient.slice(patient.indexOf('async function book()'),patient.indexOf('const listen='));
 assert.ok(booking.indexOf('prepareVoice(lang)')<booking.indexOf('await post'));
 assert.ok(booking.indexOf('await post')<booking.indexOf('announcePatient(t,lang'));
 assert.match(patient,/token-listen.*onClick=\{listen\}.*\{l.listen\}/);
 const clinic=readFileSync('components/Workspace.tsx','utf8');
 const advance=clinic.slice(clinic.indexOf('async function advanceQueue('),clinic.indexOf('const queued=tokens.filter'));
 assert.ok(advance.indexOf('prepareVoice(voiceLang)')<advance.indexOf('await post'));
 assert.ok(advance.indexOf('await post')<advance.indexOf('announceQueueTurn(called.number'));
 assert.match(advance,/active\?\.id===called.id&&active.called_at===called.calledAt/);
 assert.match(clinic,/announceQueueTurn\(serving.number,voiceLang,/);
 assert.match(clinic,/\[voiceLang,setVoiceLang\]=useLanguage\('clinicflow-voice-lang'\)/);
 for(const lang of ['en','hi','gu'])assert.ok(clinic.includes('<option value="'+lang+'">'));
 for(const file of ['voice.ts','Patient.tsx','Workspace.tsx','common.tsx'])assert.doesNotMatch(readFileSync('components/'+file,'utf8'),/window\.speechSynthesis|new SpeechSynthesisUtterance|matchingNativeVoice/);
});
