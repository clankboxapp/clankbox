// Versioned factory recipes. These make finite one-shots, never a live
// instrument. IDs also serve as stable references in portable projects.
const rate=24000;
export const starter=new Map();
function add(key,name,kind,seconds,rootNote,variant,extra){
 const id='factory:1:'+key;
 starter.set(id,{id,name,kind,variant,duration:seconds,rootNote,channels:2,size:44+4*Math.round(rate*seconds),
  folder:'Starter sounds',author:'Clankbox',source:'Original generator · own / CC0',
  tags:[kind,extra,'starter'],licence:'CC0',date:0});
 return id;
}
add('thump','Thump','kick',.55,36,0,'deep');
add('snap','Snap','kick',.34,40,1,'tight');
add('wire','Wire','snare',.32,55,0,'bright');
add('dusk','Dusk','snare',.47,52,1,'dark');
add('tick','Tick','hat',.115,null,0,'closed');
add('mist','Mist','hat',.68,null,1,'open');
add('hands','Hands','clap',.34,null,0,'dry');
add('crowd','Crowd','clap',.58,null,1,'wide');
add('ember','Ember','bass',1.7,33,0,'sub');
add('reed','Reed','bass',1.1,36,1,'pluck');
add('night','Nightfall','bass',2,31,2,'round');
add('veil','Veil','pad',3,60,0,'soft');
add('halo','Halo','pad',3.5,64,1,'bright');
add('tide','Tide','pad',4,55,2,'warm');
add('lift','Lift','riser',2,null,0,'noise');
add('launch','Launch','riser',4,null,1,'noise');
const low=add('bow48','Bowed string · C4','string',2.5,48,0,'bowed');
export const bowedId=add('bow60','Bowed string · Multi','string',2.5,60,1,'bowed');
const high=add('bow72','Bowed string · C6','string',2.5,72,2,'bowed');
export function starterZones(id){
 return id===bowedId?[
  {sampleId:low,low:0,high:54,root:48},
  {sampleId:bowedId,low:55,high:66,root:60},
  {sampleId:high,low:67,high:127,root:72}
 ]:[];
}

export function factoryPCM(item){
 const {kind,duration,variant:v,rootNote}=item;
 const data=new Float32Array(Math.round(rate*duration));
 const peaks=new Float32Array(256),tau=2*Math.PI,f=440*2**(((rootNote??60)-69)/12);
 let seed=14321+v,previous=0;
 for(let i=0;i<data.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const n=seed/2147483648-1,air=(n-previous)*.5;
  previous=n;
  const t=i/rate,x=t/duration,p=tau*t*f,decay=Math.exp(-6*x);
  const {sin,exp}=Math;
  let y=0;
  switch(kind){
   case 'kick':y=(sin(p+(16+6*v)*(1-exp(-70*t)))+.18*n*exp(-280*t))*exp(-5*x);break;
   case 'snare':y=.65*(v?n:air)*decay+.47*sin(p)*exp(-29*t);break;
   case 'hat':y=air*exp(-5*x)*(.8+.2*sin(35700*t));break;
   case 'clap':{
    const gap=.011+v*.005,age=t-gap*Math.min(3,Math.floor(t/gap));
    y=(.6*n+.28*air)*exp(-age*(t<3*gap?210:6/duration));break;
   }
   case 'bass':y=(.8*sin(p)+(.06+.1*v)*sin(2*p)+.16*v*sin(3*p)*exp(-7*t))*decay;break;
   case 'pad':y=(.44*sin(p)+.33*sin(p*1.006)+.17*sin((2+v)*p))*sin(Math.PI*x)**1.5;break;
   case 'riser':y=(n*(1-x)+air*x)*x*x*(.76+.24*sin(20*t+v*70*t*t));break;
   case 'string':{
    const phase=p+.11*sin(34*t);
    for(let h=1;h<=10-v;h++)y+=.52*sin(h*phase)/h;
    y=(y+.035*air)*(1-exp(-18*t))*Math.min(1,(duration-t)*3);break;
   }
  }
  data[i]=.78*y*Math.min(1,t*850,(duration-t)*140);
  const bin=Math.floor(i*256/data.length);
  peaks[bin]=Math.max(peaks[bin],Math.abs(data[i]));
 }
 item.peaks=peaks;
 // Feed the same PCM encoder and decoder used by user samples.
 return {length:data.length,sampleRate:rate,numberOfChannels:2,getChannelData:()=>data};
}
