import type {Lang} from './types';

const voiceLocales:Record<Lang,string>={en:'en-IN',hi:'hi-IN',gu:'gu-IN'};
// Patient and clinic share exactly the same device voice selection.
export function matchingNativeVoice(lang:Lang):SpeechSynthesisVoice|undefined{
 if(typeof window==='undefined'||!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance==='undefined')return undefined;
 try{
  const voices=window.speechSynthesis.getVoices();
  return voices.find(v=>v.lang.toLowerCase()===voiceLocales[lang].toLowerCase())??voices.find(v=>v.lang.toLowerCase().split('-')[0]===lang);
 }catch{return undefined}
}

// Speech is best-effort: browser autoplay rules and installed voices vary.
export function speak(message:string,lang:Lang,onUnsupported:()=>void,requireLanguageVoice=false){
 if(typeof window==='undefined'||!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance==='undefined'){onUnsupported();return}
 try{
  window.speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(message);
  u.lang=voiceLocales[lang];
  const voice=matchingNativeVoice(lang);
  if(!voice&&requireLanguageVoice){onUnsupported();return}
  if(voice)u.voice=voice;
  // A previous utterance may be intentionally cancelled by the replay button.
  u.onerror=event=>{if(event.error!=='canceled'&&event.error!=='interrupted')onUnsupported()};
  window.speechSynthesis.speak(u);
 }catch{onUnsupported()}
}

// Announce only the number (never the patient's name or other personal data).
export function queueAnnouncement(number:number|null,lang:Lang):string{
 if(number===null)return {en:'No patients waiting.',hi:'अभी कोई मरीज इंतज़ार में नहीं है।',gu:'હાલ કોઈ દર્દી રાહ જોઈ રહ્યો નથી.'}[lang];
 return {en:'Token number '+number+', please come for your consultation.',hi:'टोकन नंबर '+number+', कृपया जांच के लिए आइए।',gu:'ટોકન નંબર '+number+', કૃપા કરીને તપાસ માટે આવો.'}[lang];
}
// Hindi and Gujarati audio packs are a fallback when the shared patient
// browser speech voice is unavailable. Compose clips using Indian number groups.
type BundledLang='hi'|'gu';
type VoicePack={buffer:AudioBuffer;clips:Record<string,[number,number]>};
let context:AudioContext|undefined;
const packs=new Map<BundledLang,Promise<VoicePack>>();
let playing:AudioBufferSourceNode[]=[];
let voiceSequence=0;
export function queueVoiceClips(number:number|null):string[]{
 if(number===null)return ['empty'];
 if(!Number.isSafeInteger(number)||number<0)throw Error('Invalid token number');
 function groups(n:number):string[]{
  if(n<100)return [String(n)];
  for(const [divisor,key] of [[10000000,'crore'],[100000,'lakh'],[1000,'thousand'],[100,'hundred']] as const){
   if(n>=divisor){const remainder=n%divisor;return [...groups(Math.floor(n/divisor)),key,...(remainder?groups(remainder):[])]}
  }
  return [];
 }
 return ['prefix',...groups(number),'suffix'];
}
function loadPack(lang:BundledLang,ctx:AudioContext):Promise<VoicePack>{
 const cached=packs.get(lang);if(cached)return cached;
 const request=Promise.all([fetch('/voice/'+lang+'-v1.json'),fetch('/voice/'+lang+'-v1.mp3')]).then(async([index,audio])=>{
  if(!index.ok||!audio.ok)throw Error('Voice pack unavailable');
  const manifest=await index.json();
  if(manifest.language!==lang||!manifest.clips)throw Error('Invalid voice pack');
  const buffer=await ctx.decodeAudioData(await audio.arrayBuffer());
  return {buffer,clips:manifest.clips};
 }).catch(error=>{packs.delete(lang);throw error});
 packs.set(lang,request);return request;
}
// Called synchronously from a user click, before the queue's async API request,
// so browser audio activation is not lost while waiting for the server.
export function prepareQueueVoice(lang:Lang):void{
 if(lang==='en'||typeof window==='undefined')return;
 try{
  const AudioCtx=window.AudioContext||(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!AudioCtx)return;
  context??=new AudioCtx();
  if(context.state==='suspended')void context.resume().catch(()=>{});
  void loadPack(lang,context).catch(()=>{});
 }catch{}
}
export function announceQueueTurn(number:number|null,lang:Lang,onUnsupported:()=>void){
 const sequence=++voiceSequence;
 for(const source of playing){try{source.stop()}catch{}try{source.disconnect()}catch{}}
 playing=[];
 if(typeof window!=='undefined'&&'speechSynthesis' in window)window.speechSynthesis.cancel();
 if(lang==='en'){speak(queueAnnouncement(number,lang),lang,onUnsupported);return}
 const message=queueAnnouncement(number,lang);
 let nativeAttempted=false,bundleAttempted=false;
 const fail=()=>{if(sequence===voiceSequence)onUnsupported()};
 const playNative=(onError:()=>void)=>{
  if(sequence!==voiceSequence)return;
  nativeAttempted=true;
  speak(message,lang,()=>{if(sequence===voiceSequence)onError()},true);
 };
 const bundleFailed=()=>{
  if(sequence!==voiceSequence)return;
  // Never fall back to an unrelated English/default native voice.
  if(!nativeAttempted&&matchingNativeVoice(lang))playNative(fail);
  else fail();
 };
 const playBundled=()=>{
  if(sequence!==voiceSequence||bundleAttempted)return;
  bundleAttempted=true;
  prepareQueueVoice(lang);
  const ctx=context;if(!ctx){bundleFailed();return}
  void (async()=>{
   try{
    const {buffer,clips}=await loadPack(lang,ctx);
    if(sequence!==voiceSequence)return;
    if(ctx.state==='suspended')await ctx.resume();
    if(sequence!==voiceSequence)return;
    if(ctx.state!=='running')throw Error('Audio unavailable');
    const selected=queueVoiceClips(number).map(key=>{
     const cue=clips[key];
     if(!cue||!Number.isFinite(cue[0])||!Number.isFinite(cue[1])||cue[0]<0||cue[1]<=0||cue[0]+cue[1]>buffer.duration+.05)throw Error('Invalid audio cue');
     return cue;
    });
    let when=ctx.currentTime+.035;
    for(const [offset,duration] of selected){
     const source=ctx.createBufferSource();source.buffer=buffer;source.connect(ctx.destination);
     playing.push(source);
     source.onended=()=>{try{source.disconnect()}catch{}playing=playing.filter(node=>node!==source)};
     source.start(when,offset,duration);when+=duration+.06;
    }
   }catch{
    if(sequence!==voiceSequence)return;
    for(const source of playing){try{source.stop()}catch{}try{source.disconnect()}catch{}}
    playing=[];bundleFailed();
   }
  })();
 };
 // Unlock the fallback on the actual click as well. The native voice is the
 // first choice, just as in Patient.tsx, and uses the same speak() function.
 prepareQueueVoice(lang);
 if(matchingNativeVoice(lang))playNative(playBundled);
 else playBundled();
}
