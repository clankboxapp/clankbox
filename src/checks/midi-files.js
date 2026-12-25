// MIDI files for the tests, written byte by byte here. None comes from anywhere else.
export const v=n=>{const out=[n%128];while((n=Math.floor(n/128)))out.unshift(128|n%128);return out;};
const text=(kind,s)=>{const b=typeof s==='string'?[...new TextEncoder().encode(s)]:s;return [255,kind,...v(b.length),...b];};
export const say={name:s=>text(3,s),instrument:s=>text(4,s),lyric:s=>text(5,s),tempo:us=>[255,81,3,us>>>16,us>>>8&255,us&255],signature:(n,power)=>[255,88,4,n,power,24,8],
 on:(c,k,vel=100)=>[0x90|c,k,vel],off:(c,k,vel=0)=>[0x80|c,k,vel],control:(c,n,x)=>[0xB0|c,n,x],program:(c,p)=>[0xC0|c,p],bend:(c,x)=>[0xE0|c,x&127,x>>7],pressure:(c,x)=>[0xD0|c,x],sysex:b=>[0xF0,...v(b.length),...b]};
const chunk=(id,b)=>[...[...id].map(c=>c.charCodeAt(0)),b.length>>>24,b.length>>>16&255,b.length>>>8&255,b.length&255,...b];
// Events are [tick, bytes]. A track ends at `end`, or where its last event is.
export function track(events,end=null,closed=true){
 const out=[];let now=0;
 for(const [tick,bytes] of [...events].sort((a,b)=>a[0]-b[0])){out.push(...v(tick-now),...bytes);now=tick;}
 if(closed)out.push(...v(Math.max(0,(end??now)-now)),255,47,0);
 return out;
}
export const midi=(tracks,{type=tracks.length>1?1:0,division=96,count=tracks.length}={})=>
 new Uint8Array([...chunk('MThd',[0,type,count>>8,count&255,division>>8,division&255]),...tracks.flatMap(b=>chunk('MTrk',b))]);
// A note from tick `a` for `length` ticks.
export const note=(c,k,a,length,vel=100)=>[[a,say.on(c,k,vel)],[a+length,say.off(c,k)]];
// Two bars twice over, with drums, a bass, a pad that rings into the third bar and a title.
export function smallSong(){
 const bar=384,drums=[],low=[],pads=[];
 for(let b=0;b<8;b++){for(const beat of [0,2])drums.push(...note(9,36,b*bar+beat*96,24,127));for(const beat of [1,3])drums.push(...note(9,38,b*bar+beat*96,24,90));
  for(let i=0;i<8;i++){drums.push(...note(9,42,b*bar+i*48,12,60+i));low.push(...note(1,36+[0,0,3,5][b%4],b*bar+i*48,40,100));}}
 for(const [b,keys] of [[0,[60,64,67]],[4,[57,60,64]]])for(const k of keys)pads.push(...note(2,k,b*bar,bar*4+48,80));
 return midi([track([[0,say.name('Small song')],[0,say.tempo(500000)],[0,say.signature(4,2)]]),track([[0,say.name('Kit')],...drums]),
  track([[0,say.name('Deep end')],[0,say.program(1,38)],...low]),track([[0,say.name('Wide')],[0,say.program(2,88)],[10,say.control(2,64,127)],...pads])]);
}
