// The arpeggiator under a hand: keys that are held on a channel play one after another. While the song plays they keep
// its beat, with its swing. Without it the first key starts the count at once. In a recording the keys are written as
// they were held, so the song makes the same of them, and "Turn into notes" is there for the rest.
import * as limits from '../core/limits.js';
import {ARP_RATES,arpOf,arpTurn} from '../core/arp.js';
import {Project} from '../core/project.js';
import {instrumentFor} from '../core/registry.js';
import {engine} from '../engine/audio-engine.js';

const hands=new Map();let timer=null;
const now=()=>engine.ctx.currentTime;
// The place in the song at a time and the time of a place, also in the count-in, where the song does not move yet.
const countIn=time=>engine.playing&&time<engine.countEnd;
const placeAt=time=>countIn(time)?engine.at(engine.countEnd)-(engine.countEnd-time)/engine.stepSeconds:engine.at(time);
const timeAt=place=>{const first=engine.at(engine.countEnd);return countIn(now())&&place<first?engine.countEnd-(first-place)*engine.stepSeconds:engine.clock(engine.warp(place));};
function play(hand,arp,n,time){
 const {channel,held}=hand,rate=ARP_RATES[arp.rate],odd=((n%2)+2)%2,turn=arpTurn(held,arp,hand.count++);if(!turn.length)return;
 const seconds=Math.max(limits.MIN_NOTE,arp.gate*rate*(1+(odd?-1:1)*arp.swing/2))*engine.stepSeconds;
 for(const [state,octave] of arp.mode==='Random'?[turn[Math.floor(Math.random()*turn.length)]]:turn){
  const hit=engine.instruments.get(channel.id)?.trigger(state.key+12*octave,state.velocity,engine.whole(time),instrumentFor(channel).oneShot?undefined:seconds);
  if(hit){state.hit=hit;hand.bend(state);}
 }
}
function tick(){
 for(const [id,hand] of hands){
  const arp=arpOf(hand.channel),sound=engine.buses.get(id)?.audible;
  if(!arp||!sound||!hand.held.length){hands.delete(id);continue;}
  const rate=ARP_RATES[arp.rate],step=engine.stepSeconds,place=n=>n*rate+(((n%2)+2)%2)*rate*arp.swing/2,ahead=now()+limits.ARP_AHEAD;
  const when=engine.playing?n=>timeAt(place(n)):n=>hand.began+place(n)*step;
  // From the last hit on, so a new tempo, another rate and a jump in the song need nothing of their own here.
  let n=engine.playing?Math.floor(placeAt(hand.last)/rate)-2:Math.floor((hand.last-hand.began)/step/rate)-2;
  while(when(n)<=hand.last+1e-4)n++;
  for(let time=when(n);time<ahead;time=when(++n)){
   if(engine.playing&&!Project.loop&&place(n)>=engine.frames.length)break;
   if(time>=now()-rate*step/4)play(hand,arp,n,Math.max(time,engine.soon()));
   hand.last=time;
  }
 }
 if(!hands.size){clearInterval(timer);timer=null;}
}
// A key went down. True when the arpeggiator plays it.
export function holdForArp(state,bend){
 const {channel}=state,arp=arpOf(channel);if(!arp)return false;
 let hand=hands.get(channel.id);
 if(!hand||hand.channel!==channel){
  // A hand that comes a little late still gets the beat it meant. When nothing plays, its first key is the beat.
  const time=engine.soon(),late=ARP_RATES[arp.rate]*engine.stepSeconds/4;
  hand={channel,held:[],count:0,began:time,last:engine.playing?time-late:time-late/2,bend};hands.set(channel.id,hand);
 }
 state.start=hand.held.length?hand.held.at(-1).start+1:0;hand.held.push(state);
 tick();timer??=setInterval(tick,limits.ARP_TICK_MS);return true;
}
// A key went up. What it began rings to its own end, unless it has not begun.
export function leaveArp(state){
 const hand=hands.get(state.channel.id);if(!hand)return;
 const at=hand.held.indexOf(state);if(at<0)return;
 hand.held.splice(at,1);
 for(const v of state.hit?.children??[state.hit])if(v&&v.start>now())v.stop(now());
 if(!hand.held.length)tick();
}
