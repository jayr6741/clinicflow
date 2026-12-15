// Optional offline asset generator. Normal builds need neither eSpeak NG nor ffmpeg.
// npm pack espeak-ng@1.0.2, extract it, then:
// node scripts/generate-queue-voice.mjs /absolute/path/to/package/dist/espeak-ng.js gu
// and repeat with hi. Only generated sound recordings and cue data are shipped.
import {writeFileSync,mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const [modulePath,lang]=process.argv.slice(2);
if(!modulePath||!['hi','gu'].includes(lang))throw Error('Pass eSpeak module path and language hi or gu');
const {default:ESpeak}=await import(pathToFileURL(resolve(modulePath)).href);
const phrases={
 gu:{prefix:'ટોકન નંબર',suffix:'કૃપા કરીને તપાસ માટે આવો.',empty:'હાલ કોઈ દર્દી રાહ જોઈ રહ્યો નથી.',hundred:'સો',thousand:'હજાર',lakh:'લાખ',crore:'કરોડ'},
 hi:{prefix:'टोकन नंबर',suffix:'कृपया जाँच के लिए आइए।',empty:'अभी कोई मरीज़ इंतज़ार में नहीं है।',hundred:'सौ',thousand:'हज़ार',lakh:'लाख',crore:'करोड़'}
}[lang];
for(let n=0;n<100;n++)phrases[String(n)]=String(n);
const chunks=[],cues={};let rate=0,offset=0;
for(const [key,phrase] of Object.entries(phrases)){
 const m=await ESpeak({arguments:['-v',lang,'-s','145','-w','clip.wav',phrase],printErr:(s)=>{throw Error(s)}});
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
 execFileSync('ffmpeg',['-y','-loglevel','error','-f','s16le','-ar',String(rate),'-ac','1','-i',input,'-codec:a','libmp3lame','-b:a','24k','public/voice/'+lang+'-v1.mp3']);
 writeFileSync('public/voice/'+lang+'-v1.json',JSON.stringify({language:lang,clips:cues})+'\n');
 console.log(lang,Object.keys(cues).length,'clips',Math.round(offset/(2*rate))+'s');
}finally{rmSync(temp,{recursive:true,force:true})}
