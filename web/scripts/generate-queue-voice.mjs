// Optional offline asset generator. Normal builds need neither eSpeak NG nor ffmpeg.
// npm pack espeak-ng@1.0.2, extract it, then:
// node scripts/generate-queue-voice.mjs /absolute/path/to/package/dist/espeak-ng.js gu
// and repeat with hi and en. Only generated sound recordings and cue data are shipped.
import {writeFileSync,mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const [modulePath,lang]=process.argv.slice(2);
if(!modulePath||!['en','hi','gu'].includes(lang))throw Error('Pass eSpeak module path and language en, hi or gu');
const {default:ESpeak}=await import(pathToFileURL(resolve(modulePath)).href);
const phrases={
 en:{prefix:'Token number',suffix:'Please come for your consultation.',empty:'No patients waiting.',hundred:'hundred',thousand:'thousand',lakh:'lakh',crore:'crore'},
 gu:{prefix:'ટોકન નંબર',suffix:'કૃપા કરીને તપાસ માટે આવો.',empty:'હાલ કોઈ દર્દી રાહ જોઈ રહ્યો નથી.',hundred:'સો',thousand:'હજાર',lakh:'લાખ',crore:'કરોડ'},
 hi:{prefix:'टोकन नंबर',suffix:'कृपया जाँच के लिए आइए।',empty:'अभी कोई मरीज़ इंतज़ार में नहीं है।',hundred:'सौ',thousand:'हज़ार',lakh:'लाख',crore:'करोड़'}
}[lang];
Object.assign(phrases,{
  "en": {
    "your": "Your token is",
    "serving": "It is your turn. Please go to reception.",
    "ahead": "Patients ahead of you:",
    "now": "Now serving token",
    "noCurrent": "No token is being called yet.",
    "missed": "Please contact reception to rejoin with this same token.",
    "completed": "Your visit is completed.",
    "cancelled": "Your token is cancelled.",
    "expired": "Your token has expired.",
    "inactive": "Your token is no longer active.",
    "intro": "Tap the green button to get your token. Follow your number on this screen. Go to reception when it is your turn.",
    "offline": "Booking is unavailable. Please speak to clinic reception.",
    "help": "Open Live queue to call the next patient. Open QR booking to print your clinic code. Use Subscription to purchase or renew your plan."
  },
  "hi": {
    "your": "आपका टोकन नंबर",
    "serving": "आपकी बारी आ गई है। रिसेप्शन पर जाएँ।",
    "ahead": "आपसे पहले मरीजों की संख्या",
    "now": "अभी चल रहा टोकन नंबर",
    "noCurrent": "अभी कोई नंबर नहीं बुलाया गया।",
    "missed": "इसी टोकन से दोबारा कतार में लगने के लिए रिसेप्शन से बात करें।",
    "completed": "आपकी मुलाकात पूरी हो गई है।",
    "cancelled": "आपका टोकन रद्द हो गया है।",
    "expired": "आपका टोकन समाप्त हो गया है।",
    "inactive": "आपका टोकन अब सक्रिय नहीं है।",
    "intro": "हरा बटन दबाकर अपना टोकन लें। इस स्क्रीन पर अपना नंबर देखें। अपनी बारी आने पर रिसेप्शन पर जाएँ।",
    "offline": "बुकिंग अभी बंद है। कृपया क्लिनिक रिसेप्शन से बात करें।",
    "help": "अपना क्लिनिक और प्लान देखें। टोकन कतार में अगला मरीज बुलाएँ। क्यू आर कोड प्रिंट करके क्लिनिक में लगाएँ।"
  },
  "gu": {
    "your": "તમારો ટોકન નંબર",
    "serving": "તમારો વારો આવી ગયો છે. કૃપા કરીને રિસેપ્શન પર જાઓ.",
    "ahead": "તમારી પહેલાં દર્દીઓની સંખ્યા",
    "now": "હાલ ચાલુ ટોકન નંબર",
    "noCurrent": "હાલ કોઈ નંબર બોલાવવામાં આવ્યો નથી.",
    "missed": "આ જ ટોકનથી ફરી કતારમાં જોડાવા રિસેપ્શનનો સંપર્ક કરો.",
    "completed": "તમારી મુલાકાત પૂર્ણ થઈ ગઈ છે.",
    "cancelled": "તમારો ટોકન રદ થયો છે.",
    "expired": "તમારો ટોકન સમાપ્ત થયો છે.",
    "inactive": "તમારો ટોકન હવે સક્રિય નથી.",
    "intro": "લીલું બટન દબાવી તમારો ટોકન મેળવો. આ સ્ક્રીન પર તમારો નંબર જુઓ. તમારો વારો આવે ત્યારે રિસેપ્શન પર જાઓ.",
    "offline": "બુકિંગ અત્યારે બંધ છે. કૃપા કરીને ક્લિનિકના રિસેપ્શનનો સંપર્ક કરો.",
    "help": "તમારું ક્લિનિક અને પ્લાન જુઓ. ટોકન કતારમાં આગળના દર્દીને બોલાવો. ક્યુ આર કોડ પ્રિન્ટ કરીને ક્લિનિકમાં લગાવો."
  }
}[lang]);
for(let n=0;n<100;n++)phrases[String(n)]=String(n);
const chunks=[],cues={};let rate=0,offset=0;
for(const [key,phrase] of Object.entries(phrases)){
 const m=await ESpeak({arguments:['-v',lang+'+f3','-s','145','-w','clip.wav',phrase],printErr:(s)=>{throw Error(s)}});
 const wav=Buffer.from(m.FS.readFile('clip.wav'));let fmt,data;
 for(let i=12;i+8<=wav.length;){const tag=wav.toString('ascii',i,i+4),size=wav.readUInt32LE(i+4);if(tag==='fmt ')fmt=wav.subarray(i+8,i+8+size);if(tag==='data')data=wav.subarray(i+8,i+8+size);i+=8+size+(size%2)}
 if(!fmt||!data||fmt.readUInt16LE(0)!==1||fmt.readUInt16LE(2)!==1||fmt.readUInt16LE(14)!==16||data.length<100)throw Error('Unexpected PCM wave for '+key);
 const sampleRate=fmt.readUInt32LE(4);if(rate&&sampleRate!==rate)throw Error('Different sample rate');rate=sampleRate;
 // Crop excessive end pauses so stitched number words flow naturally. Retain
 // a small safety interval around the last voiced sample.
 let start=0,end=data.length/2;
 while(start<end-1&&Math.abs(data.readInt16LE(start*2))<160)start++;
 while(end>start+1&&Math.abs(data.readInt16LE((end-1)*2))<160)end--;
 start=Math.max(0,start-Math.round(rate*.035));end=Math.min(data.length/2,end+Math.round(rate*.08));
 const clip=data.subarray(start*2,end*2),gap=Buffer.alloc(Math.round(rate*.10)*2);
 const clipSeconds=clip.length/(2*rate);
 cues[key]=[offset/(2*rate),clipSeconds];
 chunks.push(clip,gap);offset+=clip.length+gap.length;
 if(/^\d+$/.test(key)&&Number(key)%25===0)console.log(lang,key);
}
const temp=mkdtempSync(join(tmpdir(),'clinicflow-voice-'));
try{
 const input=join(temp,'sprite.pcm');writeFileSync(input,Buffer.concat(chunks));
 mkdirSync('public/voice',{recursive:true});
 execFileSync('ffmpeg',['-y','-loglevel','error','-f','s16le','-ar',String(rate),'-ac','1','-i',input,'-codec:a','libmp3lame','-b:a','24k','public/voice/'+lang+'-v3.mp3']);
 writeFileSync('public/voice/'+lang+'-v3.json',JSON.stringify({language:lang,voice:'female-f3',clips:cues})+'\n');
 console.log(lang,Object.keys(cues).length,'clips',Math.round(offset/(2*rate))+'s');
}finally{rmSync(temp,{recursive:true,force:true})}
