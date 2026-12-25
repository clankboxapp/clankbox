// An echo for one sound. It is the Delay everybody knows, on a mixer track that belongs to this sound alone and leads
// into the track it had before. So nothing else changes, and a computer shows it as what it is.
import * as limits from './limits.js';
import {feeds,makeFx} from './project.js';
import {effectFor,instrumentFor} from './registry.js';
import {isInsert,sidechainSource} from './routing.js';

// The echo at its loudest. The track gets as much louder as the Delay takes from the sound itself, so that stays as loud
// as it was, and a track can go up to STRIP_GAIN.
export const LOUDEST=limits.STRIP_GAIN-1;
export const takesSound=(p,id)=>!id||p.channels.some(c=>feeds(c,id))||
 p.playlist.clips.some(c=>c.type==='audio'&&p.playlist.tracks[c.track].route===id)||
 p.mixer.some(s=>s.output===id||id>limits.LAST_INSERT&&s.sends[id-limits.FIRST_RETURN]>0);
export const untouched=s=>!s.output&&!s.slots.some(Boolean)&&!s.sends.some(Boolean)&&!s.mute&&s.volume>0;
export const freeTrack=p=>p.mixer.find(s=>isInsert(s.id)&&!takesSound(p,s.id)&&untouched(s));
// Nobody listens to this track and nothing moves it.
const unused=(p,s)=>s.volume===1&&s.pan===0&&s.width===1&&!s.solo&&!s.invert&&
 ![p.master,...p.mixer].some(q=>q.slots.some(slot=>slot&&sidechainSource(slot)===s.id))&&
 !p.playlist.clips.some(c=>c.type==='automation'&&c.target?.kind==='strip'&&c.target.id===s.id);
const empty=p=>p.mixer.find(s=>isInsert(s.id)&&!takesSound(p,s.id)&&untouched(s)&&unused(p,s));
const alone=(p,c)=>isInsert(c.route)&&p.channels.every(q=>q===c||!feeds(q,c.route))&&
 !p.playlist.clips.some(q=>q.type==='audio'&&p.playlist.tracks[q.track].route===c.route)&&!p.mixer.some(s=>s.output===c.route);
const delayOf=s=>s.slots.find(slot=>slot?.type==='delay'&&effectFor(slot));
// The echo this sound has, also one that was made on a computer.
export function echoOf(p,c){
 if(!alone(p,c))return null;
 const strip=p.mixer[c.route-1],slot=delayOf(strip);return slot?{strip,slot}:null;
}
// A layer and pads with tracks of their own do not send their sound through one place.
export const canEcho=(p,c)=>!instrumentFor(c)?.outputs?.(c).size&&c.type!=='layer'&&(!!echoOf(p,c)||!!empty(p));
export function echoAmount(p,c){
 const now=echoOf(p,c);if(!now||now.slot.bypass)return 0;
 return Math.min(1,now.slot.mix/(1-Math.min(.99,now.slot.mix))/LOUDEST);
}
export function setEcho(p,c,amount){
 let now=echoOf(p,c);
 if(!now){
  if(amount<=0)return true;
  const strip=empty(p);if(!strip||!canEcho(p,c))return false;
  strip.output=c.route;c.route=strip.id;strip.slots[0]=makeFx('delay',0);now={strip,slot:strip.slots[0]};
 }
 const {strip,slot}=now,direct=strip.volume*(1-(slot.bypass?0:slot.mix)),most=Math.max(0,Math.min(1,amount))*LOUDEST;
 // A track that is loud already has less room.
 slot.mix=Math.min(most/(1+most),Math.max(0,1-direct/limits.STRIP_GAIN));slot.bypass=false;strip.volume=Math.min(limits.STRIP_GAIN,direct/(1-slot.mix));return true;
}
// An echo of nothing gives its track back, if there is nothing else on it.
export function dropEcho(p,c){
 const now=echoOf(p,c);if(!now||!(now.slot.bypass||now.slot.mix===0))return false;
 const {strip,slot}=now;if(Math.abs(strip.volume-1)>1e-9||strip.slots.some(s=>s&&s!==slot)||strip.sends.some(Boolean)||strip.mute||strip.pan||strip.width!==1||strip.solo||strip.invert)return false;
 if(p.playlist.clips.some(q=>q.type==='automation'&&(q.target?.id===slot.id||q.target?.kind==='strip'&&q.target.id===strip.id)))return false;
 strip.volume=1;c.route=strip.output;strip.output=0;strip.slots[strip.slots.indexOf(slot)]=null;return true;
}
