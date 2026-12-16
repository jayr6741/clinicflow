import type {Lang} from './types';

// Use the browser's own installed speech voices. Desktop and mobile may offer
// different voices; prefer a recognizably female matching-language voice.
const locales:Record<Lang,string>={en:'en-IN',hi:'hi-IN',gu:'gu-IN'};
const femaleName=/\b(female|woman|zira|heera|samantha|karen|moira|tessa|veena|lekha|raveena|aditi|sangeeta|swara|dhwani|kalpana|jenny|aria|sonia|libby|serena|susan|hazel|neerja)\b/i;
let sequence=0;
export function matchingNativeVoice(lang:Lang,voices:SpeechSynthesisVoice[]):SpeechSynthesisVoice|undefined{
 const matching=voices.filter(v=>v.lang.toLowerCase().split(/[-_]/)[0]===lang);
 const score=(v:SpeechSynthesisVoice)=>(femaleName.test(v.name)?100:0)+(v.lang.toLowerCase()===locales[lang].toLowerCase()?10:0)+(v.default?1:0);
 return matching.reduce<SpeechSynthesisVoice|undefined>((best,v)=>!best||score(v)>score(best)?v:best,undefined);
}
export function prepareVoice(_lang:Lang):void{
 try{if(typeof window!=='undefined'&&window.speechSynthesis){window.speechSynthesis.getVoices();window.speechSynthesis.resume()}}catch{}
}
export function stopVoice():void{
 sequence++;try{if(typeof window!=='undefined')window.speechSynthesis?.cancel()}catch{}
}
export function speakText(message:string,lang:Lang,onUnavailable:()=>void):void{
 stopVoice();const call=sequence;
 const fail=()=>{if(call===sequence){sequence++;onUnavailable()}};
 if(typeof window==='undefined'||!window.speechSynthesis||typeof SpeechSynthesisUtterance==='undefined'){fail();return}
 try{
  const speech=window.speechSynthesis,voices=speech.getVoices(),voice=matchingNativeVoice(lang,voices);
  // Do not accidentally announce Gujarati/Hindi in an installed English voice.
  // An empty list can occur while mobile voices are loading; let the browser
  // resolve the requested locale then, rather than rejecting it immediately.
  if(voices.length&&!voice){fail();return}
  const utterance=new SpeechSynthesisUtterance(message);
  utterance.lang=voice?.lang||locales[lang];if(voice)utterance.voice=voice;
  utterance.onerror=event=>{if(event.error!=='canceled'&&event.error!=='interrupted')fail()};
  speech.resume();speech.speak(utterance);
 }catch{fail()}
}
export function queueAnnouncement(number:number|null,lang:Lang):string{
 if(number===null)return {en:'No patients waiting.',hi:'अभी कोई मरीज इंतज़ार में नहीं है।',gu:'હાલ કોઈ દર્દી રાહ જોઈ રહ્યો નથી.'}[lang];
 return {en:'Token number '+number+', please come for your consultation.',hi:'टोकन नंबर '+number+', कृपया जांच के लिए आइए।',gu:'ટોકન નંબર '+number+', કૃપા કરીને તપાસ માટે આવો.'}[lang];
}
export function announceQueueTurn(number:number|null,lang:Lang,onUnavailable:()=>void){speakText(queueAnnouncement(number,lang),lang,onUnavailable)}
export function announceGenerated(number:number,lang:Lang,onUnavailable:()=>void){speakText({en:'Your token is '+number+'.',hi:'आपका टोकन नंबर '+number+' है।',gu:'તમારો ટોકન નંબર '+number+' છે.'}[lang],lang,onUnavailable)}
export function announceHelp(lang:Lang,onUnavailable:()=>void){speakText({en:'Open Live queue to call the next patient. Open QR booking to print your clinic code. Use Subscription to purchase or renew your plan.',hi:'अपना क्लिनिक और प्लान देखें। टोकन कतार में अगला मरीज बुलाएँ। क्यू आर कोड प्रिंट करके क्लिनिक में लगाएँ।',gu:'તમારું ક્લિનિક અને પ્લાન જુઓ. ટોકન કતારમાં આગળના દર્દીને બોલાવો. ક્યુ આર કોડ પ્રિન્ટ કરીને ક્લિનિકમાં લગાવો.'}[lang],lang,onUnavailable)}
