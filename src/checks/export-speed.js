// How long an export takes. The check of the export window only waits for its end, this one measures. It belongs to the
// live queue, where nothing else runs beside it.
import {examples,FIRST} from '../ui/example-songs.js';
import {encodeWav,renderAudio} from '../engine/export.js';

// Seconds. On 27 December 2026 the owner's computer took 3.1 in Chrome, 3.0 in Edge and 2.1 in Firefox.
const MOST=6;
export async function exportSpeedChecks({test,assert,log,loadDocument}){
 await test('Clankbox 1.6 · live · the example song is exported quickly enough',async()=>{
  await loadDocument(examples.find(e=>e.name===FIRST).song());const times=[];
  for(let i=0;i<3;i++){const t=performance.now(),sound=await renderAudio('song');await encodeWav(sound,24);times.push((performance.now()-t)/1000);assert(sound.duration>10,'only '+sound.duration+' s');}
  log('Clankbox 1.6 export of '+FIRST+', seconds',...times.map(t=>t.toFixed(2)));const best=Math.min(...times);assert(best<MOST,'took '+best.toFixed(2)+' s, at most '+MOST);
 });
}
