// A small host for plugins that come as WebAssembly with the CLAP interface, on one thread. It reaches nothing but the plugin's own
// memory: no files, no network, no page. Written from the public CLAP headers. Runs in the sound thread and in a worker.
const TYPE={i:0x7f,I:0x7e,d:0x7c};
// A function of ours as one the plugin can call: a tiny module that only passes it on.
function handed(f,args,back=''){
 const a=[...args].map(c=>TYPE[c]),r=[...back].map(c=>TYPE[c]),type=[1,0x60,a.length,...a,r.length,...r];
 return new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0,97,115,109,1,0,0,0,1,type.length,...type,2,7,1,1,97,1,98,0,0,7,5,1,1,99,0,0])),{a:{b:f}}).exports.c;
}
// How much memory a module wants when it brings none of its own, and whether it must be shared.
function wantedMemory(b){
 let p=8;const v=()=>{let r=0,s=0,x;do{x=b[p++];r+=(x&127)*2**s;s+=7;}while(x&128);return r;},skip=()=>{const n=v();p+=n;};
 while(p<b.length){const id=b[p++],n=v(),end=p+n;
  if(id===2)for(let k=v();k--;){skip();skip();const kind=b[p++];if(kind===2){const f=b[p++],initial=v();return {initial,maximum:f&1?v():65536,shared:!!(f&2)};}
   if(kind===0)v();else if(kind===1){p++;const f=b[p++];v();if(f&1)v();}else p+=2;}
  p=end;}
 return null;
}
function openPlugin(module,want,{rate,block=128,id,said=()=>{}}){
 let ex,memory,time=0,dice=1,higher=1;const dv=()=>new DataView(memory.buffer),bytes=()=>new Uint8Array(memory.buffer),u=p=>dv().getUint32(p,true),set=(p,v)=>dv().setUint32(p,v,true);
 // What a plugin may ask of a system. There are no files here, so all of those say "no such file".
 const wasi={environ_sizes_get:(a,b)=>{set(a,0);set(b,0);return 0;},environ_get:()=>0,args_sizes_get:(a,b)=>{set(a,0);set(b,0);return 0;},args_get:()=>0,
  clock_time_get:(id,p,at)=>{dv().setBigUint64(at,BigInt(Math.round(time/rate*1e9)),true);return 0;},sched_yield:()=>0,proc_exit:code=>{throw Error('The plugin ended itself · '+code);},
  // Chance falls the same way every time, or a song would never sound twice alike.
  random_get:(p,n)=>{for(let i=0;i<n;i++){dice=dice*48271%2147483647;bytes()[p+i]=dice>>8;}return 0;},
  fd_write:(fd,list,n,out)=>{let all=0,text='';for(let k=0;k<n;k++){const p=u(list+8*k),l=u(list+8*k+4);all+=l;for(let i=0;i<Math.min(l,200);i++)text+=String.fromCharCode(bytes()[p+i]);}set(out,all);said(text);return 0;}};
 // A plugin that wants threads of its own gets the answer that there are none, and goes on without.
 const imports={wasi_snapshot_preview1:wasi,wasi:{'thread-spawn':()=>-1}};if(want){memory=new WebAssembly.Memory(want);imports.env={memory};}
 for(const {module:from,name,kind} of WebAssembly.Module.imports(module))if(!imports[from]?.[name]){if(from!=='wasi_snapshot_preview1'||kind!=='function')throw Error('It needs something that Clankbox does not have: '+from+' '+name);wasi[name]=()=>8;}
 ex=new WebAssembly.Instance(module,imports).exports;memory??=ex.memory;ex._initialize?.();
 const table=ex.__indirect_function_table,fn=(f,a,r)=>{const i=table.length;table.grow(1);table.set(i,handed(f,a,r));return i;},call=(p,...a)=>table.get(u(p))(...a);
 const room=n=>{const p=ex.malloc(n);if(!p)throw Error('no memory');bytes().fill(0,p,p+n);return p;},text=s=>{const p=room(s.length+1);for(let i=0;i<s.length;i++)bytes()[p+i]=s.charCodeAt(i);return p;};
 const read=(p,most=4096)=>{if(!p)return '';const b=bytes();let e=p;while(b[e]&&e-p<most)e++;let s='';for(let i=p;i<e;){const c=b[i++],n=c<128?0:c<224?1:c<240?2:3;let v=n?c&(63>>n):c;for(let k=0;k<n;k++)v=v<<6|b[i++]&63;s+=String.fromCodePoint(v);}return s;};
 const entry=ex.clap_entry.value??ex.clap_entry;if(!call(entry+12,text('/plugin')))throw Error('It does not start');
 const factory=call(entry+20,text('clap.plugin-factory')),list=[];for(let i=0;i<call(factory,factory);i++){const d=call(factory+4,factory,i),features=[];for(let p=u(d+44);p&&u(p);p+=4)features.push(read(u(p)));list.push({id:read(u(d+12)),name:read(u(d+16)),vendor:read(u(d+20)),version:read(u(d+36)),features,at:u(d+12)});}
 const wanted=id?list.find(d=>d.id===id):list[0];if(!wanted)throw Error('The file has no plugin named '+id);
 const host=room(48),nothing=fn(()=>{},'i');let wantsMain=false;set(host,1);set(host+4,2);for(const [o,s] of [[16,'Host'],[20,''],[24,''],[28,'1']])set(host+o,text(s));
 set(host+32,fn(()=>0,'ii','i'));set(host+36,nothing);set(host+40,nothing);set(host+44,fn(()=>{wantsMain=true;},'i'));
 const plug=call(factory+8,factory,host,wanted.at);if(!plug||!call(plug+8,plug))throw Error('It does not start');
 const ext=name=>call(plug+40,plug,text(name)),params=ext('clap.params'),state=ext('clap.state'),ports=ext('clap.audio-ports'),late=ext('clap.latency');
 // The buffers, as many as the plugin has ports.
 const portsOf=input=>{const r=[],q=room(276);for(let i=0,n=ports?call(ports,plug,input):0;i<n;i++)if(call(ports+4,plug,i,input,q))r.push(u(q+264));return r;};
 const inputs=portsOf(1),outputs=portsOf(0),buffers=counts=>{const p=room(24*Math.max(1,counts.length)),all=counts.map((n,i)=>{const list=room(4*n),c=Array.from({length:n},(_,k)=>{const d=room(4*block);set(list+4*k,d);return d;});set(p+24*i,list);set(p+24*i+8,n);return c;});return {p,all};};
 const ins=buffers(inputs),outs=buffers(outputs);
 let events=[],given=null,at=0;const source=room(8);set(source+4,fn((q,p,n)=>{const l=Math.min(Number(n),given.length-at);bytes().set(given.subarray(at,at+l),p);at+=l;return BigInt(l);},'iiI','I'));
 const pool=Array.from({length:256},()=>room(48)),from=room(12),to=room(8);set(from+4,fn(()=>events.length,'i','i'));set(from+8,fn((l,i)=>events[i],'ii','i'));
 const told=[];set(to+4,fn((l,e)=>{if(dv().getUint16(e+10,true)===5)told.push([u(e+16),dv().getFloat64(e+40,true)]);return 1;},'ii','i'));
 const clock=room(104);set(clock,104);dv().setUint16(clock+10,9,true);const job=room(40);set(job+12,clock);set(job+16,ins.p);set(job+20,outs.p);set(job+24,inputs.length);set(job+28,outputs.length);set(job+32,from);set(job+36,to);
 if(!call(plug+16,plug,rate,1,block))throw Error('It does not take this sample rate');call(plug+24,plug);
 if(params)for(let i=Math.min(4096,call(params,plug));i--;)pool.push(room(48));
 // Memory can grow but never shrink, and a plugin that is put back forgets what it had grown by. So it gets some to spare first.
 const spare=ex.malloc(Math.max(2**20,Math.min(2**24,memory.buffer.byteLength/2)));if(spare)ex.free?.(spare);
 const event=(size,type,at)=>{if(events.length>=pool.length)return 0;const p=pool[events.length],v=dv();v.setUint32(p,size,true);v.setUint32(p+4,at,true);v.setUint16(p+8,0,true);v.setUint16(p+10,type,true);v.setUint32(p+12,0,true);events.push(p);return p;};
 const main=()=>{if(wantsMain){wantsMain=false;call(plug+44,plug);}};
 return {id:wanted.id,
  // Pitch between two keys. No way that plugins are told of it works in all of them. So the plugin calculates for a sample rate that
  // is a little off, is heard at the real one, and sounds higher by this factor. The song's clock below makes up for it.
  get higher(){return higher;},
  tune(factor){if(factor===higher)return;call(plug+28,plug);call(plug+20,plug);if(!call(plug+16,plug,rate/factor,1,block))throw Error('It does not take this pitch');call(plug+24,plug);higher=factor;},
  list,inputs,outputs,told,
  // All that a plugin knows is in its memory. A copy of it, put back, is the plugin as it was then.
  // Compared with another one, only the pieces of 4 KB that differ are kept.
  mark(base){
   const all=bytes(),then=[time,dice,higher],back=()=>{[time,dice,higher]=then;events=[];};
   if(!base){let n=all.length;while(n&&!all[n-1])n--;n=Math.min(all.length,Math.ceil(n/4096)*4096);const kept=all.slice(0,n);return {kept,then,back(){const now=bytes();now.set(kept);now.fill(0,n);back();}};}
   const a=new Uint32Array(memory.buffer),b=new Uint32Array(base.kept.buffer),pieces=[];
   for(let i=0;i<a.length;i+=1024){let j=i;const end=i+1024;if(i<b.length)while(j<end&&a[j]===b[j])j++;else while(j<end&&!a[j])j++;if(j<end)pieces.push([i*4,all.slice(i*4,end*4)]);}
   return {pieces,then,back(){base.back();const now=bytes();for(const [at,piece] of pieces)now.set(piece,at);back();}};
  },
  latency:()=>late?call(late,plug):0,memory:()=>memory.buffer.byteLength,
  knobs(){const r=[],q=room(1320),v=room(8);for(let i=0,n=params?call(params,plug):0;i<n;i++){if(!call(params+4,plug,i,q))continue;const d=dv(),id=u(q),flags=u(q+4);call(params+8,plug,id,v);r.push({id,flags,name:read(q+12,256),group:read(q+268,1024),min:d.getFloat64(q+1296,true),max:d.getFloat64(q+1304,true),def:d.getFloat64(q+1312,true),now:dv().getFloat64(v,true)});}ex.free?.(q);
   // Some knobs report a wrong place and say the right number in words, the same words for every value asked. The words count then.
   for(const k of r){const words=k.max>k.min?this.said(k.id,k.max):'',n=Number(words);if(words&&n>=k.min&&n<=k.max&&this.said(k.id,k.min)===words){k.now=n;k.mute=true;}}
   return r;},
  said(id,value){if(!params||!u(params+12))return '';const q=room(256);call(params+12,plug,id,value,q,256);const s=read(q,256);ex.free?.(q);return s;},
  note(on,key,velocity=.8,at=0){const p=event(40,on?0:1,at),v=dv();if(!p)return;v.setInt32(p+16,-1,true);v.setInt16(p+20,0,true);v.setInt16(p+22,0,true);v.setInt16(p+24,key,true);v.setFloat64(p+32,velocity,true);},
  turn(id,value,at=0){const p=event(48,5,at),v=dv();if(!p)return;v.setUint32(p+16,id,true);v.setUint32(p+20,0,true);v.setInt32(p+24,-1,true);for(const o of [28,30,32])v.setInt16(p+o,-1,true);v.setFloat64(p+40,value,true);},
  // The song's clock: its speed, and while it plays, where it is, counted in beats of four steps.
  song(speed,beat=null,bar=4){
   const tempo=speed/higher,v=dv(),fixed=x=>BigInt(Math.round(x*2**31)),whole=Number.isInteger(bar);v.setUint32(clock+16,beat===null?9:31,true);v.setFloat64(clock+40,tempo,true);v.setUint16(clock+100,whole?bar:bar*2,true);v.setUint16(clock+102,whole?4:8,true);if(beat===null)return;
   const bars=Math.floor(beat/bar+1e-9);v.setBigInt64(clock+24,fixed(beat),true);v.setBigInt64(clock+32,fixed(beat*60/tempo),true);v.setBigInt64(clock+88,fixed(bars*bar),true);v.setInt32(clock+96,bars,true);
  },
  // `input` and `output` are lists of channels. A plugin with one channel is heard on both sides.
  run(input,output,frames=block){
   ins.all.forEach((c,k)=>c.forEach((p,i)=>{const at=new Float32Array(memory.buffer,p,block),s=k?null:input?.[i]??input?.[0];if(s)at.set(s.length>frames?s.subarray(0,frames):s);else at.fill(0);
    // A plugin with one channel hears the middle of both sides.
    if(s&&c.length===1&&input[1])for(let j=0;j<frames;j++)at[j]=(at[j]+input[1][j])/2;}));
   const v=dv();v.setBigInt64(job,BigInt(time),true);v.setUint32(job+8,frames,true);const how=call(plug+36,plug,job);events=[];time+=frames;main();
   const o=outs.all[0]??[];output.forEach((c,i)=>{const p=o[i]??o[0];if(p)c.set(new Float32Array(memory.buffer,p,frames));else c.fill(0);});return how;
  },
  save(){if(!state)return null;const parts=[],s=room(8);set(s+4,fn((q,p,n)=>{parts.push(bytes().slice(p,p+Number(n)));return n;},'iiI','I'));if(!call(state,plug,s))return null;const all=new Uint8Array(parts.reduce((a,b)=>a+b.length,0));let at=0;for(const b of parts){all.set(b,at);at+=b.length;}return all;},
  load(data){if(!state)return false;given=data;at=0;return !!call(state+4,plug,source);}
 };
}

// The two things below run in the sound thread. Every plugin has a node that stays, and each note comes as a small node of its own:
// what it brings is there before the next block, live and in an export.
// The memory of a plugin just started is the same for all of one kind, so they share the copy of it.
const open=new Map(),GROWN=128*2**20;
function firstMark(p,kind){for(const o of open.values())if(o.kind===kind&&o.first){const m=p.mark(o.first);if(!m.pieces.length&&String(m.then)===String(o.first.then))return o.first;}return p.mark();}
registerProcessor('clankerstudio-open',class extends AudioWorkletProcessor{
 static get parameterDescriptors(){return Array.from({length:8},(_,i)=>({name:'move'+(i+1),defaultValue:0,minValue:0,maxValue:1}));}
 constructor({processorOptions:o}){
  super();this.key=o.key;open.set(o.key,this);this.frame=0;this.queue=[];this.held=new Map();this.turns=new Map();this.closed=false;this.good=0;this.said=false;
  this.port.onmessage=({data})=>this.take(data);this.begin(o);
 }
 begin(o){
  const {module,want,which,sha,state,knobs,late}=this.is=o;this.tempo=o.tempo;this.higher=o.higher;this.moves=o.moves??[];this.moved=[];this.first=null;
  this.plugin=null;this.held.clear();this.turns.clear();this.good=0;this.said=false;this.wait=null;this.last=[0,0];this.fade=[0,0];
  this.late=late;this.ring=[new Float32Array(late+128),new Float32Array(late+128)];this.at=0;if(!module)return;
  try{
   const p=openPlugin(module,want,{rate:sampleRate,id:which});this.kind=sha+' '+which;this.first=firstMark(p,this.kind);this.plugin=p;this.size=p.memory();this.sound(state,knobs);
  }catch(error){this.fail(error);}
 }
 fail(error){this.plugin=null;this.port.postMessage({error:String(error?.message??error).slice(0,200)});}
 // Another sound for the same plugin, from the same beginning.
 sound(state,knobs){
  const p=this.plugin;this.is={...this.is,state,knobs};this.first.back();p.song(this.tempo);if(state)p.load(state);p.run([],[],128);this.had=new Map(p.knobs().map(k=>[k.id,k.now]));this.knobs=new Map(knobs);this.now=p.mark(this.first);this.renew(true);
 }
 // The plugin as it was when it came, with the knobs of now. So the song meets the same plugin at every start, live and in an export.
 renew(there=false){
  if(this.plugin.memory()>this.size+GROWN){this.begin({...this.is,knobs:[...this.knobs]});return;}
  if(!there)this.now.back();this.plugin.tune(this.higher);this.held.clear();this.turns.clear();this.moved=[];this.plugin.song(this.tempo);for(const [id,v] of this.knobs)if(this.had.get(id)!==v)this.plugin.turn(id,v);this.plugin.run([],[],128);
 }
 take(m){
  // The browser may keep a node long after it was closed, so what is large goes at once.
  if(m==='close'){this.closed=true;open.delete(this.key);this.plugin=this.first=this.now=this.is=this.had=this.knobs=null;this.queue=[];}
  else if(this.closed)return;
  else if(m.begin)this.begin(m.begin);
  else if(m.sound){if(this.plugin)try{const was=this.last;this.sound(m.sound.state,m.sound.knobs);this.fade=was;this.last=[0,0];}catch(error){this.fail(error);}}
  else if(m.moves){this.moves=this.is.moves=m.moves;this.moved=[];}
  // Heard from the next note on. The notes before it end there.
  else if(m.higher)this.higher=this.is.higher=m.higher;
  else if(m.tempo)this.tempo=this.is.tempo=m.tempo;
  else if(m.turns)for(const [id,v] of m.turns){this.knobs?.set(id,v);this.turns.set(id,v);}
  // The song starts at this frame. Until then the plugin stands still, unless a key is played.
  else if(m.starts!==undefined){
   this.queue=this.queue.filter(e=>e.frame>=m.starts);if(!this.plugin)return;
   try{this.renew();this.wait=this.began=m.starts;this.fade=this.last;this.last=[0,0];}catch(error){this.fail(error);}
  }
  else if(m.stop!==undefined){
   // A note that has not begun is taken back, and one that sounds ends now.
   const on=this.queue.some(e=>e.id===m.stop&&e.on&&e.frame>=m.frame);this.queue=this.queue.filter(e=>e.id!==m.stop||e.on&&!on);if(!on)this.put({id:m.stop,on:false,key:m.key,frame:m.frame});
  }else this.put(m);
 }
 // Tells the plugin where the song is at a frame. In a loop the beats go round with it.
 where(frame){
  const p=placeAt(frame);if(!p||frame>=p.until){this.plugin.song(this.tempo);return;}
  let steps=(frame-p.anchor)/p.step;if(p.length)steps-=Math.floor(steps/p.length+1e-7)*p.length;this.plugin.song(this.tempo,Math.max(0,(steps+p.origin)/4),p.bar/4);
 }
 // Where the automated knobs stand at a sample of this block.
 move(places,i){
  this.moves.forEach((m,k)=>{
   if(!m)return;const [id,,min,max,whole]=m,p=places['move'+(k+1)],x=min+(max-min)*(p[i]??p[0]),v=whole?Math.round(x):x;if(v!==this.moved[k]){this.moved[k]=v;this.plugin.turn(id,v);}
  });
 }
 // In time, and at the same moment the end of one note before the start of the next.
 put(e){let i=this.queue.length;while(i&&(this.queue[i-1].frame>e.frame||this.queue[i-1].frame===e.frame&&!e.on&&this.queue[i-1].on))i--;this.queue.splice(i,0,e);}
 play(e,at){
  const n=this.held.get(e.key)??new Set();this.held.set(e.key,n);
  // The same key twice at once ends with the last of them.
  if(e.on){n.add(e.id);this.plugin.note(true,e.key,e.velocity,at);}else if(n.delete(e.id)&&!n.size)this.plugin.note(false,e.key,0,at);
 }
 process([input],[out,dry],places){
  if(this.closed)return false;
  // Chrome's frame counter now and then stands still for a few blocks, so the blocks count themselves.
  const now=Math.max(this.frame,currentFrame),n=out[0].length,size=this.ring[0].length;this.frame=now+n;
  if(dry){for(let c=0;c<2;c++){const s=input[c]??input[0],r=this.ring[c],o=dry[c];for(let i=0;i<n;i++){r[(this.at+i)%size]=s?s[i]:0;o[i]=r[(this.at+i+size-this.late)%size];}}this.at=(this.at+n)%size;}
  if(!this.plugin){if(dry)for(let c=0;c<2;c++)out[c].set(dry[c]);while(this.queue.length&&this.queue[0].frame<now+n)this.queue.shift();return true;}
  try{
   let done=0;
   if(this.higher!==this.plugin.higher&&this.queue.some(e=>e.on&&e.frame<now+n)){this.plugin.tune(this.higher);this.fade=this.last;this.last=[0,0];}
   if(this.wait!==null){const go=Math.max(now,Math.min(this.wait,this.queue[0]?.frame??Infinity));if(go<now+n)this.wait=null;done=Math.min(n,go-now);for(const c of out)c.fill(0,0,done);}
   if(done<n){for(const [id,v] of this.turns)this.plugin.turn(id,v);this.turns.clear();}const until=to=>{if(to>done){this.where(now+done);this.plugin.run(done?input.map(c=>c.subarray(done)):input,done||to<n?out.map(c=>c.subarray(done,to)):out,to-done);}done=to;};
   // Automated knobs are read every 128 samples, counted from the start of the song and not of the browser's blocks. So they stand
   // at the same places live and in an export.
   let point=this.moves.length?((((this.began??0)-now)%128)+128)%128:Infinity;const reach=at=>{if(at<point)return;if(point>=done){until(point);this.move(places,point);}point=Infinity;};
   while(this.queue.length&&this.queue[0].frame<now+n){const e=this.queue.shift(),at=Math.max(done,e.frame-now);reach(at);this.play(e,at-done);}
   reach(n-1);until(n);
   // What is no number would stay in every filter behind it.
   for(const c of out)for(let i=0;i<n;i++)if(!(c[i]>-64&&c[i]<64))c[i]=0;
   // What still sounded when the song started fades within a few milliseconds.
   out.forEach((c,k)=>{let f=this.fade[k];if(Math.abs(f)>1e-6)for(let i=0;i<n;i++)c[i]+=f*=.99;this.fade[k]=Math.abs(f)>1e-6?f:0;this.last[k]=c[n-1];});
  }catch(error){for(const c of out)c.fill(0);this.fail(error);}
  if(!this.said&&(this.good+=n)>=OPEN_FINE*sampleRate){this.said=true;this.port.postMessage({fine:true});}
  return true;
 }
});
registerProcessor('clankerstudio-openNotes',class extends AudioWorkletProcessor{
 constructor({processorOptions:{key,events}}){super();for(const e of events)open.get(key)?.take(e);}
 process(){return false;}
});
