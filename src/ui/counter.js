// How often the studio is opened, and how many beats and WAVs are made. On https://clankbox.app the app tells the website
// one of the words `open`, `phone`, `beat` and `wav`, and the website adds one to the number of that day. This file is all of it.
// Nothing goes along: no song, no name, no version, no number of a person. A downloaded file and any other address say
// nothing, and neither does a browser that asks not to be tracked. Set COUNTING to false and nothing is sent or remembered.
import {Project} from '../core/project.js';

const COUNTING=true,HOME='https://clankbox.app';
// A beat is a song with this many steps or notes that somebody put there, once it plays. Keep it, or the totals mean nothing.
const ENOUGH=8;
// Someone may place and take away again for a long time. More than this is not remembered.
const MOST=200;
const counts=()=>COUNTING&&location.origin===HOME&&!navigator.webdriver&&!navigator.globalPrivacyControl&&navigator.doNotTrack!=='1';
// One try. Nobody waits for it, and nobody hears of it if it fails.
function tell(word){
 if(!counts())return;
 try{fetch(HOME+'/api/n/'+word,{method:'POST',keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}).catch(()=>{});}catch{}
}
// The page for phones says `phone` as well.
export const countOpen=phone=>{tell('open');if(phone)tell('phone');},countWav=()=>tell('wav');

// The names of the edits in which somebody places notes: clicked, drawn, played or recorded. A demo, an opened song, a MIDI
// file, Surprise me, New pattern, a copy and Paste have other names. test/counter.test.js looks each of these up in the code.
export const BY_HAND=new Set(['Toggle step','Paint steps','Draw note','Paint notes','Stamp chord','Record note','Record notes','Record step','Tap it in','Fill boxes','Add hit','Add note','Add Acid Bass note']);
// Steps have a place and notes an ID. A note that moves stays the same one.
function placed(music){
 const steps=new Set(),notes=new Map();
 for(const p of music.patterns){
  for(const [c,track] of Object.entries(p.tracks))track.forEach((s,i)=>{if(s.on)steps.add(p.id+'/'+c+'/'+i);});
  for(const [c,list] of Object.entries(p.notes))for(const n of list)notes.set('n'+n.id,p.id+'/'+c+'/'+Math.floor(n.start));
 }
 return {steps,notes};
}
// What is in the song now and was not there before. A step that became a note is not a new one.
export function added(before,now){
 const a=placed(before),b=placed(now);
 return [...[...b.steps].filter(at=>!a.steps.has(at)),...[...b.notes].filter(([id,at])=>!a.notes.has(id)&&!a.steps.has(at)).map(([id])=>id)];
}
// Of the ones made by hand, how many are still there. After Undo or Delete they no longer count.
export function still(made,now){
 const {steps,notes}=placed(now),places=new Set(notes.values());
 return made.filter(m=>steps.has(m)||notes.has(m)||places.has(m)).length;
}

// Remembered in this browser only, never in the song: for each song what was placed so far, or 1 once it was counted.
const KEPT='Clankbox.counted',SONGS=300;
let names=()=>[];
export const nameSongs=fn=>{names=fn;};
function look(){
 let list=[];try{const kept=JSON.parse(localStorage.getItem(KEPT));if(Array.isArray(kept))list=kept.filter(x=>Array.isArray(x)&&x.length===2);}catch{}
 const mine=new Set(names()),own=list.filter(([id])=>mine.has(id)).map(([,v])=>v);
 return {done:own.includes(1),made:[...new Set(own.flatMap(v=>Array.isArray(v)?v:[]))],
  keep(value){try{localStorage.setItem(KEPT,JSON.stringify([...list.filter(([id])=>!mine.has(id)),...[...mine].map(id=>[id,value])].slice(-SONGS)));}catch{}}};
}
export function countPlay(){
 if(!counts())return;
 const song=look();if(song.done||still(song.made,Project)<ENOUGH)return;
 song.keep(1);tell('beat');
}
export function countEdit(label,before,playing){
 if(!BY_HAND.has(label)||!counts())return;
 const song=look();if(song.done)return;
 const made=[...new Set([...song.made,...added(JSON.parse(before),Project)])];
 if(made.length===song.made.length)return;
 song.keep(made.slice(-MOST));if(playing)countPlay();
}
// A saved song gets a name of its own, and what is known about it goes along.
export function countSaved(){if(!counts())return;const song=look();if(song.done||song.made.length)song.keep(song.done?1:song.made);}
