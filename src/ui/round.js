// The two buttons under a recording: it goes round and round, alone or with the beat, in whole bars. Used by Tune and by the phone.
import {Project,barSize} from '../core/project.js';
import {clipSpan} from '../core/clips.js';
import {engine} from '../engine/audio-engine.js';
import {btn,toggle} from './dom.js';
import {safe} from './browser.js';

// `here` gives the clip as it is now. `what` may give a stand-in for it, or null when there is nothing to hear yet.
export function roundButtons(here,what=()=>undefined){
 let on=null,turn=0;
 const show=()=>{toggle(alone,on===true);toggle(both,on===false);};
 const start=async want=>{
  const mine=++turn,play=await what();if(mine!==turn||play===null)return;
  const clip=here();if(!clip)return;
  const now=on===null?{clip:clip.id,region:[Math.floor(clip.start/barSize()+1e-6)*barSize(),Math.ceil((clip.start+clipSpan(clip))/barSize()-1e-6)*barSize()],ended:()=>{on=null;turn++;show();}}:{};
  if(on===null&&engine.playing)engine.halt();
  engine.playRound({...now,alone:want,play});if(engine.playing){on=want;show();}
 };
 const press=want=>safe(async()=>{if(on===want){engine.halt();return;}await start(want);});
 const alone=btn('Voice alone','Hear only your voice, round and round. Press again to stop',press(true)),both=btn('With the beat','Hear it in your song, round and round. Press again to stop',press(false));
 return {alone,both,stop:()=>{turn++;if(on!==null)engine.halt();},refresh:()=>{if(on!==null)safe(()=>start(on))();},get playing(){return on!==null;}};
}
