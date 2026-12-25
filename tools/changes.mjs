// Tells which files of a folder were saved. It compares their times again and again: the messages of the
// system stop, on Linux for good, when an editor writes a new file and gives it the name of the old one.
import {readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';

const EVERY=250;
function look(folder,wanted){
 const all=new Map();
 for(const name of readdirSync(folder,{recursive:true})){
  if(!wanted.test(name))continue;
  // A file can be gone for a moment, between its old and its new version.
  try{const s=statSync(join(folder,name));if(s.isFile())all.set(name.replaceAll('\\','/'),[s.mtimeMs,s.size,s.ino].join());}catch{}
 }
 return all;
}
// Calls `told` with the names once nothing more has changed since the last look, as an editor may save in several steps.
export function changes(folder,wanted,told){
 let before=look(folder,wanted),timer;const names=new Set();
 const round=()=>{
  let now=before;try{now=look(folder,wanted);}catch{}
  const news=[...new Set([...before.keys(),...now.keys()])].filter(name=>before.get(name)!==now.get(name));before=now;
  for(const name of news)names.add(name);
  if(!news.length&&names.size){const all=[...names];names.clear();told(all);}
  timer=setTimeout(round,EVERY);
 };
 timer=setTimeout(round,EVERY);return ()=>clearTimeout(timer);
}
