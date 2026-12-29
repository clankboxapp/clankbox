// How long sound needs to the ear, as the browser states it. On a phone one browser stated 27 ms and ten seconds in the same
// minute, so a number nobody can mean is not believed: then the last good one counts.
import {LATE_MOST} from './limits.js';

const good=new WeakMap(),meant=v=>v>0&&v<=LATE_MOST;
export function heardLate(ctx){
 if(!ctx)return 0;
 if(meant(ctx.outputLatency))good.set(ctx,ctx.outputLatency);
 return good.get(ctx)??(meant(ctx.baseLatency)?ctx.baseLatency:0);
}
// The way through the microphone as well. Both together are believed up to the same limit.
export function statedLate(ctx,track){
 const out=heardLate(ctx),mic=track?.getSettings?.().latency;
 return meant(mic)&&out+mic<=LATE_MOST?out+mic:out;
}
// While somebody records it is looked at again and again. The one in the middle counts, so a single jump moves nothing.
export const middle=list=>list.length?[...list].sort((a,b)=>a-b)[list.length>>1]:0;
