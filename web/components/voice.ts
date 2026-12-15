import type {Lang} from './types';

// Speech is best-effort: browser autoplay rules and installed voices vary.
export function speak(message:string,lang:Lang,onUnsupported:()=>void){
 if(typeof window==='undefined'||!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance==='undefined'){onUnsupported();return}
 try{
  window.speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(message);
  u.lang={en:'en-IN',hi:'hi-IN',gu:'gu-IN'}[lang];
  const voices=window.speechSynthesis.getVoices();
  const voice=voices.find(v=>v.lang.toLowerCase()===u.lang.toLowerCase())??voices.find(v=>v.lang.toLowerCase().split('-')[0]===lang);
  if(voice)u.voice=voice;
  // A previous utterance may be intentionally cancelled by the replay button.
  u.onerror=event=>{if(event.error!=='canceled'&&event.error!=='interrupted')onUnsupported()};
  window.speechSynthesis.speak(u);
 }catch{onUnsupported()}
}
