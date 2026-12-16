import type {Lang,PublicToken} from './types';

// One bundled, language-specific engine. No SpeechSynthesis or external TTS.
type VoicePack={buffer:AudioBuffer;clips:Record<string,[number,number]>};
let context:AudioContext|undefined;
const packs=new Map<Lang,Promise<VoicePack>>();
let playing:AudioBufferSourceNode[]=[];
let sequence=0;

export function numberClips(number:number):string[]{
 if(!Number.isSafeInteger(number)||number<0)throw Error('Invalid token number');
 if(number<100)return [String(number)];
 for(const [divisor,key] of [[10000000,'crore'],[100000,'lakh'],[1000,'thousand'],[100,'hundred']] as const){
  if(number>=divisor){const rest=number%divisor;return [...numberClips(Math.floor(number/divisor)),key,...(rest?numberClips(rest):[])]}
 }
 throw Error('Invalid token number');
}
export function queueVoiceClips(number:number|null):string[]{return number===null?['empty']:['prefix',...numberClips(number),'suffix']}
export function patientVoiceClips(token:PublicToken):string[]{
 const clips=['your',...numberClips(token.number)];
 switch(token.status){
  case 'Waiting':return [...clips,'ahead',...numberClips(token.ahead),...(token.nowServing!=null?['now',...numberClips(token.nowServing)]:['noCurrent'])];
  case 'Serving':return [...clips,'serving'];
  case 'Missed':return [...clips,'missed'];
  case 'Completed':return [...clips,'completed'];
  case 'Cancelled':return [...clips,'cancelled'];
  case 'Expired':return [...clips,'expired'];
  default:return [...clips,'inactive'];
 }
}
function loadPack(lang:Lang,ctx:AudioContext):Promise<VoicePack>{
 const existing=packs.get(lang);if(existing)return existing;
 const request=Promise.all([fetch('/voice/'+lang+'-v3.json'),fetch('/voice/'+lang+'-v3.mp3')]).then(async([index,audio])=>{
  if(!index.ok||!audio.ok)throw Error('Voice pack unavailable');
  const manifest=await index.json();
  if(manifest.language!==lang||manifest.voice!=='female-f3'||!manifest.clips)throw Error('Invalid voice pack');
  const buffer=await ctx.decodeAudioData(await audio.arrayBuffer());
  return {buffer,clips:manifest.clips};
 }).catch(error=>{packs.delete(lang);throw error});
 packs.set(lang,request);return request;
}
function getContext():AudioContext|undefined{
 if(typeof window==='undefined')return;
 const AudioCtx=window.AudioContext||(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
 if(!AudioCtx)return;
 if(!context||context.state==='closed'){context=new AudioCtx();packs.clear()}
 return context;
}
// Call directly from the button handler before waiting for an API response.
export function prepareVoice(lang:Lang):void{
 try{const ctx=getContext();if(!ctx)return;if(ctx.state!=='running')void ctx.resume().catch(()=>{});void loadPack(lang,ctx).catch(()=>{})}catch{}
}
export function stopVoice():void{
 sequence++;
 for(const source of playing){try{source.stop()}catch{}try{source.disconnect()}catch{}}
 playing=[];
}
export function playVoice(keys:string[],lang:Lang,onUnavailable:()=>void):void{
 stopVoice();const call=sequence;
 prepareVoice(lang);
 const ctx=context;
 const fail=()=>{if(call!==sequence)return;stopVoice();onUnavailable()};
 if(!ctx){fail();return}
 void (async()=>{
  try{
   const {buffer,clips}=await loadPack(lang,ctx);
   if(call!==sequence)return;
   if(ctx.state!=='running'){
    let timeout:ReturnType<typeof setTimeout>|undefined;
    try{await Promise.race([ctx.resume(),new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(Error('Audio permission unavailable')),3000)})])}finally{if(timeout!==undefined)clearTimeout(timeout)}
   }
   if(call!==sequence)return;
   if(ctx.state!=='running')throw Error('Audio unavailable');
   const selected=keys.map(key=>{const cue=clips[key];if(!Array.isArray(cue)||!Number.isFinite(cue[0])||!Number.isFinite(cue[1])||cue[0]<0||cue[1]<=0||cue[0]+cue[1]>buffer.duration+.05)throw Error('Invalid audio cue');return cue});
   let when=ctx.currentTime+.035;
   for(const [offset,duration] of selected){
    const source=ctx.createBufferSource();source.buffer=buffer;source.connect(ctx.destination);playing.push(source);
    source.onended=()=>{try{source.disconnect()}catch{}playing=playing.filter(node=>node!==source)};
    source.start(when,offset,duration);when+=duration+.06;
   }
  }catch{fail()}
 })();
}
export function announceQueueTurn(number:number|null,lang:Lang,onUnavailable:()=>void){try{playVoice(queueVoiceClips(number),lang,onUnavailable)}catch{onUnavailable()}}
export function announcePatient(token:PublicToken,lang:Lang,onUnavailable:()=>void){try{playVoice(patientVoiceClips(token),lang,onUnavailable)}catch{onUnavailable()}}
