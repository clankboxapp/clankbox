import {LEGACY_DB_NAME} from '../environment.js';
import {library} from '../storage/library.js';

// A frame shares the storage of this page, and offers to go on with the last song it finds there. So what other
// checks left is put aside, and the frame starts like the first visit. Call the answer when the frame is gone.
export async function firstVisitor(){
 // The frame before this one may still be writing its last copy.
 await new Promise(ok=>setTimeout(ok,300));
 const stores=['projects','sessions'],kept=await Promise.all(stores.map(s=>library.entries(s)));
 await library.write(stores,s=>{for(const name of stores)s(name).clear();});
 return ()=>library.write(stores,s=>stores.forEach((name,i)=>{s(name).clear();for(const [key,record] of kept[i])s(name).put(record,key);}));
}
// A frame saves its songs where the shipped page does, not in the storage of this page. The answer takes away only what came
// since, because on somebody's own computer their songs are in there too.
export async function ownSongs(){
 const open=async()=>{
  if(!(await indexedDB.databases()).some(db=>db.name===LEGACY_DB_NAME))return null;
  const db=await new Promise((ok,no)=>{const r=indexedDB.open(LEGACY_DB_NAME);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
  if(db.objectStoreNames.contains('projects'))return db;db.close();return null;
 };
 const each=async use=>{const db=await open();if(!db)return;try{await new Promise((ok,no)=>{const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects'),r=store.getAllKeys();r.onsuccess=()=>use(r.result,store);tx.oncomplete=ok;tx.onerror=tx.onabort=()=>no(tx.error);});}finally{db.close();}};
 const before=new Set();await each(keys=>keys.forEach(k=>before.add(k)));
 return async()=>{await new Promise(ok=>setTimeout(ok,300));await each((keys,store)=>{for(const k of keys)if(!before.has(k))store.delete(k);});};
}
// The start screen is ready once the studio stands behind it. From then on the small button starts with the example,
// whatever a frame that has just gone may still have written.
export const firstPicture=doc=>doc.getElementById('start')&&doc.defaultView.getComputedStyle(doc.getElementById('studio')).visibility==='visible';
// The shipped page in a frame of any size, with audio on. What the frame left in the settings goes away again.
export async function shippedPage(until,use){
 const frame=document.createElement('iframe'),key='clankerstudio.dock',kept=localStorage.getItem(key);
 const doc=()=>frame.contentDocument,at=id=>doc().getElementById(id),drawn=async()=>{for(let i=0;i<4;i++)await new Promise(ok=>frame.contentWindow.requestAnimationFrame(ok));};
 const size=async(w,h)=>{frame.style.width=w+'px';frame.style.height=h+'px';await drawn();};
 const back=await firstVisitor();
 frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;width:1920px;height:945px;visibility:visible';
 try{
  localStorage.removeItem(key);frame.src='index.html';document.body.append(frame);
  await until(()=>doc()?.getElementById('rows')?.children.length&&firstPicture(doc()),'the app in a frame',20000);
  at('start').click();await until(()=>at('overlay').hidden,'audio in the frame');await doc().fonts.ready;
  await use({at,doc,size,drawn,box:n=>n.getBoundingClientRect(),style:n=>frame.contentWindow.getComputedStyle(n)});
 }finally{frame.remove();await back();if(kept===null)localStorage.removeItem(key);else localStorage.setItem(key,kept);}
}
