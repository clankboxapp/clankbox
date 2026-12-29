// Several takes of one clip: listen to them in the song, choose one, sing another. Only the chosen one plays.
import * as limits from '../core/limits.js';
import {Project} from '../core/project.js';
import {clipSpan} from '../core/clips.js';
import {alone,keepTakes,otherTake} from '../core/stretched.js';
import {takeOf,takesOf} from '../core/voice-take.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {$,btn,el,toggle} from './dom.js';
import {modal} from './controls.js';
import {loadForPlacement,safe} from './browser.js';
import {editPlaylist,placed,songPosition,songSeek} from './playlist.js';
import {recordVoice} from './voice.js';

const nameOf=id=>library.item(id)?.name??Project.samples.find(s=>s.id===id)?.name??'Missing sound';
export async function chooseTake(clip,id){
 await loadForPlacement(clip.timing?.find(t=>t.take===id)?.copy??id);editPlaylist('Choose take',()=>alone(Project.playlist.clips,[clip],()=>{clip.takes=takesOf(clip);otherTake(clip,id,nameOf);}));
}
function dropTake(clip,id){
 const all=takesOf(clip),at=all.indexOf(id),rest=all.filter(x=>x!==id);
 const gone=takeOf(clip)===id,next=rest[Math.min(at,rest.length-1)];
 editPlaylist('Remove take',()=>alone(Project.playlist.clips,[clip],()=>{if(gone)otherTake(clip,next,nameOf);keepTakes(clip,rest);}));
}
export function takesWindow(clip=placed().find(c=>c.type==='audio')){
 if(!clip)return;
 const box=modal('Takes'),list=el('div','takes'),{id}=clip,here=()=>Project.playlist.clips.find(c=>c.id===id);
 const play=()=>{if(engine.playing)engine.halt();songSeek(here().start);engine.play();},end=c=>c.start+clipSpan(c);
 let timer=null;
 const stop=()=>{clearInterval(timer);timer=null;if(engine.playing)engine.halt();toggle(listen,false);listen.textContent='Listen';};
 // The clip goes round until it is stopped, so that takes can be compared.
 const listen=btn('Listen','Play the song at this clip, round and round',safe(()=>{
  if(timer){stop();return;}
  play();toggle(listen,true);listen.textContent='Stop';timer=setInterval(()=>{const c=here();if(!c){stop();return;}const at=songPosition();if(!engine.playing||at>=end(c)||at<c.start-.01)play();},limits.VOICE_LOOK);
 }));
 const paint=()=>{
  const c=here();list.replaceChildren();if(!c){$('dialog').close();return;}
  const all=takesOf(c);
  all.forEach((take,i)=>{
   const row=el('div','flex take'),pick=btn(nameOf(take),'Play this take in the song',safe(async()=>{const now=here();if(now&&takeOf(now)!==take){await chooseTake(now,take);paint();list.children[i]?.firstChild.focus();}}),'grow');
   toggle(pick,take===takeOf(c));row.append(pick);
   const away=btn('','Remove '+nameOf(take)+' from this clip. It stays in the Browser',()=>{dropTake(here(),take);paint();(list.children[Math.min(i,list.children.length-1)]?.firstChild??listen).focus();},'flat icon','close');
   away.disabled=all.length<2;row.append(away);list.append(row);
  });
 };
 const more=btn('Sing another','Record this clip once more, after a bar of clicks',safe(async()=>{stop();$('dialog').close();const c=here();if(c)await recordVoice({into:c});}));
 box.append(el('p','','One of them plays in the song. The others wait here.'),list,el('p','infoLine','Split the clip in the Timeline to choose another take for each part.'));
 paint();$('dialogFoot').append(more,listen,btn('Done','Close',()=>$('dialog').close(),'primary'));
 $('dialog').addEventListener('close',()=>{if(timer)stop();},{once:true});
 // Undo while this window is open changes the clip as well.
 $('dialog').editor={takes:true,refresh:paint};
}
