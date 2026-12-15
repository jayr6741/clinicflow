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
export function speak(message:string,lang:Lang,onUnsupported:()=>void){
 if(typeof window==='undefined'||!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance==='undefined'){onUnsupported();return}
 try{
  window.speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(message);
  u.lang=voiceLocales[lang];
  const voice=matchingNativeVoice(lang);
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
