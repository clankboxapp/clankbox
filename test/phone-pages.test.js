import test from 'node:test';
import assert from 'node:assert/strict';
import {createProject,feeds,makeFx,toDocument} from '../src/core/project.js';
import {canEcho,dropEcho,echoAmount,echoOf,setEcho} from '../src/core/echo.js';
import {partOf,surprise} from '../src/core/surprise.js';
import {alongBeat,onItsOwn,toBoxes} from '../src/core/tap-rhythm.js';
import {freeName} from '../src/core/free-name.js';
import {validateDocument} from '../src/core/validation.js';

test('Clankbox phone · an echo gets a track of its own and changes nothing else',()=>{
 const p=createProject(),before=JSON.stringify(p),c=p.channels[1],was=c.route;assert(was>0);
 const others=p.channels.filter(q=>q!==c).map(q=>q.route);
 assert(setEcho(p,c,.5));assert.notEqual(c.route,was);const {strip,slot}=echoOf(p,c);assert.equal(strip.output,was);assert.equal(slot.type,'delay');
 assert(Math.abs(strip.volume*(1-slot.mix)-1)<1e-9,'the sound itself stays as loud');assert(Math.abs(echoAmount(p,c)-.5)<1e-9);
 assert.deepEqual(p.channels.filter(q=>q!==c).map(q=>q.route),others);assert.equal(p.channels.filter(q=>feeds(q,strip.id)).length,1);
 validateDocument(toDocument(p,'Echo',[]));
 setEcho(p,c,1);assert(strip.volume<=1.6+1e-9);assert(Math.abs(strip.volume*(1-slot.mix)-1)<1e-9);
 setEcho(p,c,0);assert(dropEcho(p,c));assert.equal(JSON.stringify(p),before);
 // A track that something listens to, or that moves by itself, is not free.
 const q=createProject();for(const s of q.mixer.slice(0,16)){s.slots[1]??=makeFx('drive');}assert.equal(canEcho(q,q.channels[1]),false);assert.equal(setEcho(q,q.channels[1],.5),false);
 // An echo from a computer: the slider moves it and never throws its track away.
 const r=createProject(),d=r.channels[2];d.route=9;r.mixer[8].volume=.7;r.mixer[8].slots[2]=makeFx('delay',.3);assert(echoAmount(r,d)>.5);setEcho(r,d,.2);assert(Math.abs(r.mixer[8].volume*(1-r.mixer[8].slots[2].mix)-.49)<1e-9);setEcho(r,d,0);assert.equal(dropEcho(r,d),false);assert.equal(d.route,9);
});
test('Clankbox phone · Surprise me changes two or three boxes and never the first beat',()=>{
 let seed=7;const random=()=>(seed=seed*16807%2147483647)/2147483647,on=l=>Array.from({length:16},(_,i)=>l.includes(i));
 const beats=[[['kick',[0,4,8,12]],['snare',[]],['clap',[4,12]],['hat',[2,6,10,14]],['open',[]]],[['hat',[...Array(16).keys()]],['kick',[...Array(16).keys()]]],[['other',[]]]];
 for(const beat of beats){
  const rows=beat.map(([part,l])=>({part,boxes:on(l)})),seen=new Set();
  for(let k=0;k<400;k++){
   const picks=surprise(rows,4,random);assert(picks.length===2||picks.length===3,'changes '+picks.length);assert.equal(new Set(picks.map(q=>q.row+'/'+q.box)).size,picks.length);
   for(const q of picks){assert(q.box>=4&&q.box<16);assert.equal(q.on,!rows[q.row].boxes[q.box]);if(q.on)assert(q.velocity>.2&&q.velocity<=1);}
   assert(picks.filter(q=>!q.on).length<=(rows.every(r=>r.boxes.every(Boolean))?3:1));seen.add(JSON.stringify(picks));
  }
  assert(seen.size>50,'only '+seen.size+' ideas');
 }
 assert.deepEqual(surprise([],4,random),[]);
 for(const [type,name,want] of [['kick','Kick','kick'],['closed','Hat','hat'],['open','Open hat','open'],['','SD 2','snare'],['cowbell','Bell','other']])assert.equal(partOf(type,name),want);
});
test('Clankbox phone · two songs never get the same name',()=>{
 assert.equal(freeName('Rain',new Set(['Snow'])),'Rain');assert.equal(freeName('Rain',new Set(['Rain'])),'Rain 2');assert.equal(freeName('Rain 2',new Set(['Rain','Rain 2','Rain 3'])),'Rain 4');assert.equal(freeName('My beat 1',new Set(['My beat 1'])),'My beat 2');
 const long='x'.repeat(90);assert.equal(freeName(long,new Set([long])).length,90);
});
test('Clankbox 1.2.1 · loose taps along with the beat find their boxes, late as a whole and off one by one',()=>{
 let seed=5;const random=()=>(seed=seed*16807%2147483647)/2147483647,off=()=>(random()+random()+random()-1.5)*.04,step=60/118/4,where={size:16,length:16,beat:4};
 for(const rhythm of [[0,4,8,12],[4,12],[2,6,10,14],[0,3,6,10,12],[0,7,10],[0]])for(const late of [0,.04,.07]){
  let right=0;for(let k=0;k<100;k++)right+=toBoxes(alongBeat(rhythm.map(b=>b+32+(late+off())/step),4),where).map(h=>h.box).join()===rhythm.join();
  assert(right>=(late>.05?80:90),rhythm+' with '+late+' s: '+right+' of 100');
 }
});
test('Clankbox 1.2.1 · without a beat the rhythm counts, not the speed',()=>{
 const step=60/118/4,where={size:16,length:16,beat:4},boxes=(rhythm,slow)=>toBoxes(onItsOwn(rhythm.map(b=>7+b*step*slow),step,4,16),where).map(h=>h.box);
 for(const slow of [.85,1,1.2])for(const rhythm of [[0,4,8,12],[0,8],[0,2,4,6,8,10,12,14]])assert.deepEqual(boxes(rhythm,slow),rhythm,rhythm+' at '+slow);
 assert.deepEqual(boxes([0],1),[0]);assert.deepEqual(onItsOwn([],step,4),[]);assert.deepEqual(toBoxes([],where),[]);
});
test('Clankbox 1.2.1 · straighter, looser, earlier and later stay inside the bars that were tapped in',()=>{
 const where={size:16,length:32,beat:4},boxes=(l,more)=>toBoxes(l,{...where,...more}).map(h=>h.box);
 assert.deepEqual(boxes([16,19.1,31]),[16,19,31]);assert.deepEqual(boxes([16,19.1,31],{by:1}),[16,17,20]);assert.deepEqual(boxes([16],{by:-1}),[31]);assert.deepEqual(boxes([31.8]),[0]);assert.deepEqual(boxes([3.1,4.2],{how:0}),[4]);
 const loose=toBoxes([3.8,8.3,12.49],{...where,how:2});assert.deepEqual(loose.map(h=>h.box),[4,8,12]);assert(loose[0].start===4&&Math.abs(loose[1].start-8.3)<1e-9&&loose[2].start<=12.45+1e-9);
 assert.deepEqual(toBoxes([2.9,3.2],{size:9,length:9,beat:3,how:0}).map(h=>h.box),[3],'a beat of three has no half');
});
