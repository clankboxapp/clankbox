// What happened on this visit, for Report a problem. It lives in memory only, at a
// fixed length, and storing a line does nothing else: the sound never waits for it.
// `raw` may hold a name. Only ui/report.js reads it, and leaves out what is not our own text.
const MOST={errors:20,actions:50,faults:20};
export const journal={opened:Date.now(),errors:[],actions:[],faults:[],saved:null,failed:null};
export function keep(list,entry,same){
 const all=journal[list],last=all.at(-1);
 if(last&&same(last)){last.times++;last.at=Date.now();return;}
 all.push({...entry,times:1,at:Date.now()});if(all.length>MOST[list])all.shift();
}
export const act=(text,raw='')=>keep('actions',{text,raw},a=>a.text===text&&a.raw===raw);
export const fault=(type,place)=>keep('faults',{type,place},f=>f.type===type&&f.place===place);
export const saved=what=>{journal.saved={what,at:Date.now()};act('Saved · '+what);};
export const saveFailed=(what,error)=>{journal.failed={what,error:error?.name??'Error',at:Date.now()};act('Could not save · '+what);};
