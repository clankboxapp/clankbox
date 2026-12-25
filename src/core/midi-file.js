// Reads a Standard MIDI file of type 0 or 1. The file is a stranger's: every length is checked before it is used,
// and whatever is wrong ends with a sentence and no result. What the notes become is in midi-song.js.
import * as limits from './limits.js';

const damaged=()=>new Error('This MIDI file is damaged, so nothing was opened.');
const cutOff=()=>new Error('This MIDI file is cut off, so nothing was opened. Copy or download it again.');
// What a file may hold and a song here does not take over, in the words of the window.
const controllers={1:'modulation wheel',7:'volume changes',10:'pan changes',11:'volume changes',64:'sustain pedal'};
// Bank numbers, fine values and parameter numbers say nothing by themselves.
const silent=new Set([0,6,32,38,96,97,98,99,100,101,120,121,122,123,124,125,126,127]);

export const isMidi=bytes=>bytes.length>=4&&bytes[0]===77&&bytes[1]===84&&bytes[2]===104&&bytes[3]===100;

// Names come as UTF-8 or in an old Western character set, and nothing in the file says which.
export function midiText(bytes,most=limits.TRACK_NAME){
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{text=new TextDecoder('windows-1252').decode(bytes);}
 return [...text.replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]+/gu,' ').replace(/\s+/g,' ').trim()].slice(0,most).join('').trim();
}

export function readMidi(bytes){
 if(!isMidi(bytes))throw new Error('This is not a MIDI file, whatever its name says.');
 if(bytes.length>limits.MIDI_FILE)throw new Error('This MIDI file is larger than '+limits.MIDI_FILE/limits.MiB+' MB. That is far more than a song needs, so nothing was opened.');
 const u16=at=>bytes[at]<<8|bytes[at+1],u32=at=>u16(at)*65536+u16(at+2);
 if(bytes.length<14)throw cutOff();
 const header=u32(4),type=u16(8),announced=u16(10),division=u16(12);
 if(header<6)throw damaged();
 if(type===2)throw new Error('This MIDI file is of type 2: several separate pieces in one file. Clankbox opens types 0 and 1.');
 if(type>2||!division)throw damaged();
 if(division&0x8000)throw new Error('This MIDI file counts time in film frames and not in beats, so nothing was opened.');
 const file={type,division,parts:[],tempos:[],signatures:[],left:new Map()},programs=Array.from({length:16},()=>[]);
 // What is left out, and the channels it belongs to. Lyrics belong to none.
 const leave=(what,channel=null)=>file.left.set(what,(file.left.get(what)??new Set()).add(channel));
 let at=8+header,tracks=0,notes=0;
 while(at<bytes.length){
  // Some programs leave a few bytes behind the last track.
  if(at+8>bytes.length||at+8+u32(at+4)>bytes.length){if(tracks>=announced&&tracks)break;throw cutOff();}
  const size=u32(at+4),track=bytes[at]===77&&bytes[at+1]===84&&bytes[at+2]===114&&bytes[at+3]===107;
  if(track)readTrack(at+8,at+8+size,tracks++);
  at+=8+size;
 }
 if(!tracks||tracks<announced)throw cutOff();
 // The instrument of a part is the last one that was chosen before its first note, in its own track if there is one there.
 for(const part of file.parts){
  const mine=programs[part.channel],from=part.notes[0].start,to=part.notes.at(-1).start,before=list=>list.filter(p=>p.tick<=from).at(-1);
  part.program=(before(mine.filter(p=>p.track===part.track))??before(mine))?.program??null;
  if(mine.some(p=>p.tick>from&&p.tick<=to&&p.program!==part.program))leave('later changes of instrument',part.channel);
 }
 for(const list of [file.tempos,file.signatures])list.sort((a,b)=>a.tick-b.tick);
 return file;

 function readTrack(from,stop,track){
  let at=from,tick=0,status=0,name='',instrument='';
  const parts=new Map(),sounding=new Map(),next=()=>{if(at>=stop)throw damaged();return bytes[at++];};
  const size=()=>{let n=0;for(let k=0;k<4;k++){const b=next();n=n*128+(b&127);if(b<128)return n;}throw damaged();};
  const data=()=>{const b=next();if(b>127)throw damaged();return b;};
  // An end belongs to the oldest note on its key. `off` remembers it for a newer one, in case that never gets its own.
  const end=id=>{const [n,...rest]=sounding.get(id)??[];if(!n)return;n.end=tick;for(const m of rest)m.off=tick;if(rest.length)sounding.set(id,rest);else sounding.delete(id);};
  while(at<stop){
   tick+=size();
   let first=next();
   if(first===255){
    const kind=next(),length=size(),body=at;if(at+length>stop)throw damaged();at+=length;
    if(kind===47)break;
    if(kind===3)name||=midiText(bytes.subarray(body,at));
    else if(kind===4)instrument||=midiText(bytes.subarray(body,at));
    else if(kind===5&&length)leave('lyrics');
    else if(kind===81){if(length!==3)throw damaged();const us=bytes[body]*65536+u16(body+1);if(us)file.tempos.push({tick,us});}
    else if(kind===88){if(length<2)throw damaged();file.signatures.push({tick,numerator:bytes[body],power:bytes[body+1]});}
    continue;
   }
   if(first===240||first===247){const length=size();if(at+length>stop)throw damaged();at+=length;continue;}
   if(first>240)throw damaged();
   // Running status: the same kind of message again, without saying so.
   if(first<128){if(!status)throw damaged();at--;first=status;}else status=first;
   const kind=first>>4,channel=first&15;
   if(kind===8||kind===9){
    const key=data(),velocity=data(),id=channel*128+key,old=sounding.get(id)??[],same=old.find(n=>n.start===tick);
    if(kind===8||!velocity){end(id);continue;}
    // The same key twice at one moment is one note, as strong as the stronger one.
    if(same){same.velocity=Math.max(same.velocity,velocity);parts.get(channel).doubled++;continue;}
    if(++notes>limits.MIDI_READ)throw new Error('This MIDI file holds more than '+limits.MIDI_READ.toLocaleString('en')+' notes. No song here can, so nothing was opened.');
    if(old.length>=limits.MIDI_RINGING)end(id);
    const note={key,start:tick,end:tick,velocity};
    sounding.set(id,[...(sounding.get(id)??[]).filter(n=>n.off===undefined||(n.end=n.off,false)),note]);
    if(!parts.has(channel))parts.set(channel,{track,channel,notes:[],hanging:0,doubled:0});
    parts.get(channel).notes.push(note);
   }else if(kind===11){
    const number=data(),value=data();
    if(number===120||number===123){for(const id of [...sounding.keys()])if(id>>7===channel)while(sounding.has(id))end(id);}
    else if(!silent.has(number)&&!(number===64&&value===0))leave(controllers[number]??'other controllers',channel);
   }else if(kind===12){const list=programs[channel],program=data(),old=list.at(-1);if(old?.program!==program||old.track!==track)list.push({track,tick,program});}
   else if(kind===14){const low=data(),high=data();if(low+high*128!==8192)leave('pitch bend',channel);}
   else if(kind===10){data();data();leave('key pressure',channel);}
   else if(kind===13){data();leave('key pressure',channel);}
  }
  for(const [id,ringing] of sounding)for(const note of ringing){note.end=note.off??tick;if(note.off===undefined)parts.get(id>>7).hanging++;}
  for(const channel of [...parts.keys()].sort((a,b)=>a-b)){
   const part=parts.get(channel);part.name=name;part.instrument=instrument;part.alone=parts.size===1;file.parts.push(part);
   if(file.parts.length>limits.MIDI_PARTS)throw new Error('This MIDI file has more than '+limits.MIDI_PARTS+' tracks with notes. That is more than a song here can hold, so nothing was opened.');
  }
 }
}
