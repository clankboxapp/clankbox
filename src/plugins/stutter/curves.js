// The two lines of a Stutter pattern. A line goes through points [x, y, bend]: x is the place in the window, from 0 to 1,
// and bend says how much the way to the next point is curved. Two points at one place are a jump.
// Time says which place of the window is heard. Straight from 0 to 1 changes nothing, and nothing can be heard before it was
// played, so y never goes above x. Volume says how loud, from 0 to 1.
export const PATTERNS=12,POINTS=72;
const within=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
export const validLine=(s,time=false)=>Array.isArray(s)&&s.length>1&&s.length<=POINTS&&s[0]?.[0]===0&&s.at(-1)?.[0]===1&&
 s.every((p,i)=>Array.isArray(p)&&p.length===3&&within(p[0],i?s[i-1][0]:0,1)&&within(p[1],0,time?p[0]+1e-9:1)&&within(p[2],-1,1));
export const validPatterns=list=>Array.isArray(list)&&list.length===PATTERNS&&list.every(p=>p&&typeof p==='object'&&Object.keys(p).length===2&&validLine(p.time,true)&&validLine(p.level));
const bent=(t,b)=>b>=0?1-(1-t)**(1+4*b):t**(1-4*b);
// The line at one place. The audio code does the same with the parts that partsOf gives it.
export function lineAt(s,x){
 let i=0;while(i<s.length-2&&s[i+1][0]<=x)i++;
 const [x0,y0,b]=s[i],[x1,y1]=s[i+1];return x1>x0?y0+(y1-y0)*bent(Math.min(1,Math.max(0,(x-x0)/(x1-x0))),b):y1;
}
// Five numbers for each part between two points that takes time: from, to, how far back at each end, bend. Volume keeps its height.
export function partsOf(s,back){
 const out=[];for(let i=0;i<s.length-1;i++){const [x0,y0,b]=s[i],[x1,y1]=s[i+1];if(x1>x0)out.push(x0,x1,back?Math.max(0,x0-y0):y0,back?Math.max(0,x1-y1):y1,y0===y1?0:b);}
 return Float64Array.from(out);
}
const round=v=>Math.round(v*1e6)/1e6,line=list=>list.map(([x,y,b=0])=>[round(x),round(y),b]);
export const straight=()=>[[0,0,0],[1,1,0]],open=()=>[[0,1,0],[1,1,0]];
// Lays short lines one after another. Each is [length, from, to, bend] in parts of the window.
function laid(parts){
 let x=0,last=null;const out=[];
 for(const [w,from,to,b=0] of parts){if(!last||Math.abs(last[1]-from)>1e-9)out.push([x,from,b]);else last[2]=b;x+=w;last=[x,to,0];out.push(last);}
 out.at(-1)[0]=1;return line(out);
}
// `n` times the same piece of `w`, from a place on. `speed` is how fast it runs, below zero it runs backwards.
const again=(from,w,n,speed=1)=>Array.from({length:n},()=>speed<0?[w,from-speed*w,from]:[w,from,from+speed*w]);
const on=(from,to)=>[to-from,from,to];
export const TIMES={
 Straight:straight(),
 'Repeat halves':laid(again(0,1/2,2)),'Repeat quarters':laid(again(0,1/4,4)),'Repeat eighths':laid(again(0,1/8,8)),'Repeat sixteenths':laid(again(0,1/16,16)),'Repeat thirty-seconds':laid(again(0,1/32,32)),
 'Triplets':laid(again(0,1/12,12)),
 'Every beat its own':laid([0,1,2,3].flatMap(k=>again(k/4,1/16,4))),
 'Ends in a stutter':laid([on(0,3/4),...again(3/4,1/16,4)]),
 'Faster and faster':laid([...again(0,1/8,2),...again(1/4,1/16,4),...again(1/2,1/32,8),...again(3/4,1/64,16)]),
 'Slower and slower':laid([...again(0,1/32,8),...again(1/4,1/16,4),...again(1/2,1/8,2),on(3/4,1)]),
 'Backwards':laid([on(0,1/2),[1/2,1/2,0]]),
 'Backwards on 2 and 4':laid([on(0,1/4),[1/4,1/4,0],on(1/2,3/4),[1/4,3/4,1/2]]),
 'Backwards sixteenths':laid([on(0,1/16),...again(0,1/16,15,-1)]),
 'Half speed':laid([[1,0,1/2]]),'Half speed twice':laid([[1/2,0,1/4],[1/2,1/2,3/4]]),
 'Catch up':laid([[1/2,0,1/4],[1/2,1/4,1]]),
 'Double time':laid([on(0,1/2),[1/2,0,1]]),
 'Tape stop':laid([on(0,1/2),[1/2,1/2,3/4,.25]]),'Slow tape stop':laid([[1,0,1/2,.25]]),
 'Tape start':laid([[1/2,0,1/4,-.25],on(1/2,1)]),
 'Scratch':laid([on(0,1/4),[1/8,1/4,1/16,.1],[1/8,1/16,1/4,.1],[1/16,1/4,1/8,.1],[1/16,1/8,1/4,.1],[1/8,1/4,1/16,.1],on(3/4,1)]),
 'Scratch all over':laid([on(0,1/8),[1/8,1/8,0,.12],[1/8,0,1/8,.12],[1/16,1/8,1/32,.12],[1/16,1/32,1/8,.12],[1/8,1/8,0,.12],[3/32,0,3/16,.12],[1/32,3/16,1/8],[1/8,1/8,0,.12],[1/16,0,1/8],[1/16,1/8,0]]),
 'Falling down the stairs':laid([on(0,1/4),[3/16,1/8,1/4],[3/16,1/8,7/32],[3/16,1/8,3/16],[3/16,1/8,5/32]]),
 'Mixed up':laid([on(0,1/8),on(0,1/8),on(1/4,3/8),on(1/8,1/4),on(1/2,5/8),on(1/2,5/8),on(1/4,3/8),on(7/8,1)]),
 'Broken record':laid([on(0,3/16),...again(0,3/16,4),[1/16,0,1/16]])
};
const gate=(n,part)=>laid(Array.from({length:n},()=>[[part/n,1,1],[(1-part)/n,0,0]]).flat());
const steps=text=>laid([...text].map(ch=>{const h=ch==='x'?1:ch==='o'?.45:0;return [1/text.length,h,h];}));
export const LEVELS={
 Open:open(),
 'Gate quarters':gate(4,.5),'Gate eighths':gate(8,.5),'Gate sixteenths':gate(16,.5),'Gate short':gate(16,.28),
 'Pump':laid(Array.from({length:4},()=>[1/4,.05,1,.45])),'Pump eighths':laid(Array.from({length:8},()=>[1/8,.05,1,.35])),
 'Plucks':laid(Array.from({length:16},()=>[1/16,1,.1,.3])),
 'Rave gate':steps('x.xx.xx.x.xx.x.x'),'Off the beat':steps('..xx..xx..xx..xx'),'Three against four':steps('x..x..x..x..x..x'),'Soft and loud':steps('x.oox.o.x.oox.xo'),
 'Fade in':laid([[1,0,1]]),'Fade out':laid([[1,1,0]]),'Last beat away':laid([[3/4,1,1],[1/4,0,0]]),'Only the last beat':laid([[3/4,0,0],[1/4,1,1]])
};
export const pattern=(time='Straight',level='Open')=>({time:structuredClone(TIMES[time]),level:structuredClone(LEVELS[level])});
