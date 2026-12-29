// What was sung, on a phone: the line at the bottom of Song while it records, its picture in the parts, and the small window
// for each recording. The recording itself is voice.js, the same as on a computer.
import * as limits from '../core/limits.js';
import {Project,feeds} from '../core/project.js';
import {clipSpan} from '../core/clips.js';
import {freeTrack} from '../core/echo.js';
import {isInsert} from '../core/routing.js';
import {plainName,takeOf,takesOf} from '../core/voice-take.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {btn,el,toast} from './dom.js';
import {commitEdit} from './history.js';
import {safe} from './browser.js';
import {editPlaylist} from './playlist.js';
import {roundButtons} from './round.js';
import {choices,closeSheet,openSheet,slider} from './phone-pages.js';
import {chooseTake} from './takes.js';
import {tuneWindow} from './tune.js';
import {endVoice,learnLate,recordVoice,voiceLine} from './voice.js';

export const recordings=()=>Project.playlist.clips.filter(c=>c.type==='audio').sort((a,b)=>a.start-b.start||a.track-b.track);
const nameOf=clip=>library.item(clip.sampleId)?.name??clip.name;

let line=null;
export function recordingLine(box){
 const time=el('b'),level=el('div','ideaLevel'),done=btn('Done','Stop and keep it',safe(()=>endVoice()),'primary'),away=btn('Throw away','Stop and keep nothing',safe(()=>endVoice(true)));
 time.setAttribute('role','status');done.id='voiceDone';level.append(el('i'));box.replaceChildren(time,level,done,away);line={time,level,done};drawLine();
}
export function drawLine(){
 const now=voiceLine();if(!now||!line?.time.isConnected)return;
 if(line.time.textContent!==now.text)line.time.textContent=now.text;line.level.style.setProperty('--v',now.level);line.done.disabled=!now.ready;
}
// The part of each recording that lies between two steps, as an outline of its loudness.
export function drawRecordings(g,from,to,w,h,color){
 for(const clip of recordings()){
  const end=clip.start+clipSpan(clip),a=Math.max(from,clip.start),b=Math.min(to,end),item=library.item(clip.sampleId);if(b-a<1e-6)continue;
  const x=(a-from)/(to-from)*w,wide=(b-a)/(to-from)*w,peaks=item?.peaks??[],middle=h*.5;g.fillStyle=color;
  for(let i=0;i<wide;i+=3){
   const at=clip.offset+((a+i/w*(to-from)-clip.start)/(end-clip.start))*clip.length,v=peaks[Math.floor(at/(item?.duration||1)*peaks.length)]??0;
   const tall=Math.max(2,Math.min(1,v*1.6)*h*.5);g.fillRect(x+i,middle-tall/2,2,tall);
  }
 }
}
// The volume of a recording is a mixer track of its own. It is made when somebody first moves the slider, and sounds the same until then.
const stripOf=clip=>{
 const at=Project.playlist.tracks[clip.track],id=at.route;
 return isInsert(id)&&!Project.channels.some(c=>feeds(c,id))&&!Project.mixer.some(s=>s.output===id)&&Project.playlist.tracks.every((t,i)=>i===clip.track||t.route!==id||!Project.playlist.clips.some(c=>c.type==='audio'&&c.track===i))?Project.mixer[id-1]:null;
};
function setVolume(clip,v){
 let strip=stripOf(clip);
 if(!strip){strip=freeTrack(Project);if(!strip)return false;const at=Project.playlist.tracks[clip.track];strip.name='Voice';strip.output=at.route;at.route=strip.id;}
 strip.volume=v;return true;
}
// In the song it moves, and at its very beginning into the sound.
export function nudge(clip,ms){
 editPlaylist('Move voice',()=>{
  const step=engine.stepSeconds,to=clip.start+ms/1000/step;
  if(to<0){const cut=Math.min(-to*step,clip.length-limits.VOICE_LEAST);if(cut>0){clip.offset+=cut;clip.length-=cut;}clip.start=0;}else clip.start=to;
 });
}
// What there is to say about a new recording. It stands in its sheet, where a message would lie over the buttons.
export const remarks=new Map();
export function voiceSheet(box,id){
 const all=recordings(),clip=all.find(c=>c.id===id)??all[0],here=()=>Project.playlist.clips.find(c=>c.id===clip?.id);
 box.append(el('h2','',clip?plainName(nameOf(clip)):'Recordings'));if(!clip){box.append(el('p','','Nothing recorded yet.'));return;}
 const remark=remarks.get(clip.sampleId);if(remark)box.append(el('p','voiceRemark',remark));
 const picks=[];
 if(all.length>1){const names=all.map((c,i)=>String(i+1));picks.push(el('p','','Recording'),choices(names,all.indexOf(clip),i=>openSheet('voice:'+all[i].id)));}
 const takes=takesOf(clip);
 if(takes.length>1)picks.push(el('p','','Take'),choices(takes.map((_,i)=>String(i+1)),takes.indexOf(takeOf(clip)),i=>safe(async()=>{const now=here();if(now&&takeOf(now)!==takes[i])await chooseTake(now,takes[i]);})()));
 let told=false;
 const loud=slider('How loud',()=>stripOf(here()??clip)?.volume??1,v=>engine.change(()=>{
  const now=here();if(!now)return;if(!setVolume(now,Math.round(v*50)/50)&&!told){told=true;toast('No mixer track is free for its volume.');}engine.sync();
 }),()=>commitEdit('Adjust voice volume'),limits.STRIP_GAIN);
 const moved=el('output','',''),by=ms=>()=>{const now=here();if(!now)return;nudge(now,ms);learnLate(ms);shift+=ms;say();},say=()=>{moved.textContent=shift?Math.abs(shift)+' ms '+(shift<0?'earlier':'later'):'On the beat?';};let shift=0;say();
 const place=el('div','ideaTempo');place.append(btn('Earlier','Move this recording a little to the front',by(-limits.VOICE_NUDGE)),moved,btn('Later','Move this recording a little to the back',by(limits.VOICE_NUDGE)));
 const row=el('div','ideaMenu'),listen=roundButtons(here);listen.both.classList.add('primary');row.append(listen.alone,listen.both,
  btn('Keep','It stays in your song',closeSheet));
 const end=el('div','ideaMenu'),out=btn('Take it out','Take this recording out of the song',()=>{closeSheet();editPlaylist('Take out recording',()=>{Project.playlist.clips=Project.playlist.clips.filter(c=>c.id!==clip.id);});});
 // What one needs right after singing comes first.
 box.append(row,...picks,place,loud,end);end.append(btn('Tune','Move what you sang to the notes of the song',()=>{const now=here();closeSheet();if(engine.playing)engine.halt();if(now)tuneWindow(now);}),
  btn('Again','Sing it once more. This one stays as a take',safe(async()=>{const now=here();closeSheet();if(engine.playing)engine.halt();if(now)await recordVoice({into:now});})),out);
}
