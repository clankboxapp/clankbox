// What a microphone records is written down piece by piece while it runs, so a closed page or a crash costs a second and not
// the recording. It has a database of its own: the one with the songs keeps its version, and an older Clankbox still opens it.
import {databaseName} from '../environment.js';
import {act} from '../core/journal.js';

const STORE='parts',here=new Set();let opening=null;
const open=()=>opening??=new Promise((ok,no)=>{
 const ask=indexedDB.open(databaseName+'-recording',1);ask.onupgradeneeded=()=>ask.result.createObjectStore(STORE);ask.onerror=()=>no(ask.error);
 ask.onsuccess=()=>{const db=ask.result;db.onversionchange=()=>{db.close();opening=null;};db.onclose=()=>{opening=null;};ok(db);};
}).catch(error=>{opening=null;throw error;});
async function store(mode,fn){
 const db=await open();return new Promise((ok,no)=>{const tx=db.transaction(STORE,mode),got=fn(tx.objectStore(STORE));tx.oncomplete=()=>ok(got);tx.onerror=tx.onabort=()=>no(tx.error);});
}
// All parts of one recording. The first says what it is, the others are its sound.
const all=id=>IDBKeyRange.bound([id],[id,[]]);
// `add` takes the next piece. When the browser cannot store it, recording goes on without a copy.
export function writeDown(about){
 const id=Date.now()+'-'+Math.random().toString(36).slice(2,8);let n=0,line=Promise.resolve(),failed=false;here.add(id);
 const put=value=>{const key=[id,n++];line=line.then(()=>failed?null:store('readwrite',s=>s.put(value,key))).catch(()=>{if(!failed)act('A recording has no copy');failed=true;});return line;};
 put({...about,at:Date.now()});
 return {id,add:put,done(){here.delete(id);line=line.then(()=>forget(id)).catch(()=>{});return line;},leave(){here.delete(id);return line;}};
}
export const forget=id=>store('readwrite',s=>s.delete(all(id)));
// Recordings that never came to their end, the oldest first. One without any sound is thrown away.
export async function unfinished(){
 const found=new Map();
 await store('readonly',s=>{s.openCursor().onsuccess=e=>{const c=e.target.result;if(!c)return;const [id,n]=c.key;if(!here.has(id)){if(!n)found.set(id,{id,about:c.value,parts:[]});else found.get(id)?.parts.push(c.value);}c.continue();};});
 const list=[...found.values()];for(const r of list)if(!r.parts.length)await forget(r.id);return list.filter(r=>r.parts.length);
}
