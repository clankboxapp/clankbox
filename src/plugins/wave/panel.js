import {channelColors,colors,fade} from '../../theme.js';
import {clamp} from '../../core/math.js';
import {instrumentFor} from '../../core/registry.js';
import {channelTarget,targetInfo} from '../../core/automation.js';
import {Project} from '../../core/project.js';
import {engine} from '../../engine/audio-engine.js';
import {$,btn,canvas2d,el,options,pointIn,tint,toast,toggle} from '../../ui/dom.js';
import {actionButton,drag,fieldControl,formatTimeParam,modal,popup,tip} from '../../ui/controls.js';
import {envelopeView} from '../../ui/envelope.js';
import {commitEdit} from '../../ui/history.js';
import {panText} from '../../ui/rack.js';
import {openWindow,windowFoot} from '../../ui/oscillators.js';
import {instrumentPresetTools} from '../../ui/presets.js';
import {CONNECTIONS,SHAPES,SHAPE_POINTS,SOURCE_NAMES,TARGETS,shapeAt} from './plugin.js';
import {readTable,writeTable} from './own-table.js';
import {TABLE_LEVELS,TABLE_SIZE} from './table-size.js';
import {cyclesOf,readWav} from './wav.js';
import {filterLevel,movement,tableId} from './voice.js';
import {tableFor} from './engine.js';

const SVG='http://www.w3.org/2000/svg';
const sourceColors=Object.fromEntries([['e1','fizz'],['e2','tangerine'],['e3','lemon'],['l1','mint'],['l2','sky'],['l3','grape'],['vel','orchid'],['key','lime'],['rand','cloud']].map(([k,name])=>[k,channelColors[name]]));
const order=['e1','e2','e3','l1','l2','l3','vel','key','rand'];
const about={vel:'A hard note moves the knob, a soft one hardly does.',key:'High notes move the knob up, low notes down. C5 leaves it alone.',rand:'Every note moves the knob somewhere else, up or down.'};
// How far a new connection goes. Pitch gets an octave, fine tuning a light vibrato.
const first=to=>/Semi$/.test(to)?.5:/Fine$/.test(to)?.15:.3;
const percent=v=>Number((v*100).toFixed(1))+'%';
// What is open in the lower half stays that way for the next window.
let shown='l1';
export default function waveEditor(c,colorFocus=false){
 const def=instrumentFor(c),title=def.label;
 if(colorFocus){
  const box=modal(title),color=el('input');color.type='color';color.value=c.color;color.title='Channel color';
  box.append(color);actionButton('Apply color',()=>{c.color=color.value;commitEdit('Recolor channel');});color.focus();return;
 }
 const box=openWindow(c,title,'waveEditor','wave'),dialog=$('dialog'),panel=el('div','windowBody wavePanel'),refreshers=[],painters=[],knobs={};
 instrumentPresetTools(box,c);tint(panel,c.color,'accent');panel.dataset.instrument='wave';box.append(panel);
 const edited=()=>{const picker=box.querySelector('.presetTools select');if(picker)picker.value='';};
 const repaint=()=>{for(const paint of painters)paint();},refresh=()=>{for(const r of refreshers)r();repaint();};
 const edit=(fn,action)=>{engine.change(fn);edited();repaint();if(action)commitEdit(action);};
 const format=p=>p.unit==='%'?percent:p.unit==='s'?formatTimeParam:p.unit==='pan'?panText:v=>((v>0&&/^(st|ct)$/.test(p.unit)?'+':'')+Number(v.toFixed(2))+' '+p.unit).trim();
 // A knob, a switch or a list for one setting. `into` gets what the lower half throws away again.
 function control(parent,key,into=refreshers){
  const p=def.params[key],cell=el('div','control');cell.dataset.param=key;parent.append(cell);const set=v=>edit(()=>c[key]=v);
  if(p.options?.length===2&&p.options[0]==='Off'){
   const b=btn(p.label,p.full+' • '+p.help,()=>{set(c[key]==='On'?'Off':'On');commitEdit('Switch '+p.full);refresh();}),show=()=>toggle(b,c[key]==='On');show();
   cell.classList.add('switchCell');cell.append(b);into.push(show);return cell;
  }
  if(p.options){
   const list=el('select'),show=()=>options(list,p.options.map(v=>[v,v]),c[key]);list.title=p.full+' • '+p.help;list.setAttribute('aria-label',p.full);show();
   list.onchange=()=>{set(list.value);commitEdit('Change '+p.full);refresh();};cell.append(el('span','caps',p.label),list);into.push(show);return cell;
  }
  const target=channelTarget(c,key),knob=fieldControl(cell,{...p,format:format(p),get:()=>c[key],set,reset:p.default,action:'Adjust '+p.full,target:targetInfo(target,Project)?target:null});
  if(key.endsWith('Pan'))knob.classList.add('middle');
  into.push(knob.refresh);knobs[key]=knob;
  if(TARGETS.includes(key)){cell.dataset.takes=key;rings(cell,knob,key);}
  return cell;
 }
 const section=(parent,label,cls='')=>{const s=el('section','box '+cls);s.setAttribute('aria-label',label);parent.append(s);return s;};
 const dials=(parent,keys,cls='')=>{const line=el('div','dials '+cls);parent.append(line);for(const k of keys)control(line,k);return line;};
 const link=(from,to)=>c.links.find(l=>l.from===from&&l.to===to);

 // The arcs around a knob: one for each source, from where the knob stands to where it is taken.
 function rings(cell,knob,key){
  const svg=document.createElementNS(SVG,'svg');svg.setAttribute('class','waveRings');svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','-50 -50 100 100');knob.append(svg);let now='';
  painters.push(()=>{
   const own=c.links.filter(l=>l.to===key),next=JSON.stringify([own,c[key]]);if(next===now)return;now=next;
   cell.classList.toggle('moved',own.length>0);svg.replaceChildren(...own.map((l,i)=>{
    const r=47-(i%3)*6,[from,to]=movement(c,l).map(u=>(u*270-225)*Math.PI/180),path=document.createElementNS(SVG,'path'),end=Math.max(to,from+.03);
    path.setAttribute('d',`M${r*Math.cos(from)} ${r*Math.sin(from)}A${r} ${r} 0 ${end-from>Math.PI?1:0} 1 ${r*Math.cos(end)} ${r*Math.sin(end)}`);path.style.stroke=sourceColors[l.from];path.dataset.from=l.from;return path;
   }));
   const said=own.map(l=>SOURCE_NAMES[l.from]+' '+percent(l.amount)).join(', ');cell.title=said?'Moved by '+said:'';
  });
 }
 function connect(from,to){
  const name=SOURCE_NAMES[from]+' to '+def.params[to].full;
  if(!link(from,to)){
   if(c.links.length>=CONNECTIONS){toast('A patch can have '+CONNECTIONS+' connections. Remove one first.');return;}
   edit(()=>c.links=[...c.links,{from,to,amount:first(to)}],'Connect '+name);
  }
  show(from);const line=[...panel.querySelectorAll('.waveLink')].find(r=>r.dataset.link===from+'>'+to);line?.scrollIntoView({block:'nearest'});line?.querySelector('[role=slider]').focus({preventScroll:true});
 }

 // Oscillators
 function waveView(k){
  const canvas=el('canvas','waveView');canvas.title='Drag across to move through the table';
  painters.push(canvas.repaint=()=>{
   const w=canvas.clientWidth,h=canvas.clientHeight;if(w<20)return;
   const {data,frames}=tableFor(tableId(c,k)),g=canvas2d(canvas),lines=Math.min(frames,14),at=c[k+'Pos'],dim=c[k+'On']!=='On',deep=24,wide=w-deep*.8-12,tall=(h-deep-10)/2;
   const line=(pos,color,width,fill)=>{
    const f=pos*(frames-1),a=Math.max(0,Math.min(Math.floor(f),frames-2)),m=frames>1?f-a:0,A=(a*TABLE_LEVELS+2)*TABLE_SIZE,B=frames>1?A+TABLE_LEVELS*TABLE_SIZE:A,x0=6+pos*deep*.8,y0=h-5-tall-pos*deep;
    g.beginPath();for(let i=0;i<=96;i++){const n=Math.min(TABLE_SIZE-1,Math.round(i/96*TABLE_SIZE)),v=data[A+n]+(data[B+n]-data[A+n])*m;g.lineTo(x0+i/96*wide,y0-clamp(v,-1,1)*tall*.95);}
    g.strokeStyle=color;g.lineWidth=width;g.stroke();
    if(fill){g.lineTo(x0+wide,y0);g.lineTo(x0,y0);g.fillStyle=fill;g.fill();}
   };
   // From the back to the front, and the one that plays above all.
   for(let i=lines-1;i>=0;i--)line(lines>1?i/(lines-1):0,fade(colors.wave,dim?.12:.26),1);
   line(at,dim?colors.quiet:colors.wave,2.2,fade(colors.wave,dim?.05:.16));
  });
  canvas.onpointerdown=e=>{
   if(e.button!==0)return;e.preventDefault();const knob=knobs[k+'Pos'].wheelSpec,from=c[k+'Pos'],x=pointIn(canvas,e).x;
   drag(e,ev=>{knob.update(clamp(from+(pointIn(canvas,ev).x-x)*(ev.shiftKey?.1:1)/(canvas.clientWidth-20),0,1));dialog.append($('tip'));tip(ev,'Position  '+percent(c[k+'Pos']));},undefined,knob.action);
  };
  return canvas;
 }
 async function loadTable(k,file){
  try{
   if(file.size>32*2**20)throw new Error('This file is too large for a wave table. Choose one below 32 MB.');
   const text=writeTable(file.name.replace(/\.wav$/i,''),cyclesOf(readWav(await file.arrayBuffer())));
   if(!dialog.open||!Project.channels.includes(c))return;
   edit(()=>{c[k+'Own']=text;c[k+'Table']='Own';},'Load a table into oscillator '+k.toUpperCase());refresh();toast('Loaded '+readTable(text).name+' with '+readTable(text).cycles.length+(readTable(text).cycles.length===1?' cycle':' cycles'));
  }catch(error){toast(error.message);}
 }
 function oscillator(k){
  const name='Oscillator '+k.toUpperCase(),s=section(panel,name,'waveOsc'),head=el('div','waveHead'),file=el('input'),load=btn('Load table','Load a WAV with one cycle, or with cycles of 2,048 samples in a row',()=>file.click());
  file.type='file';file.accept='.wav,audio/wav';file.hidden=true;file.onchange=()=>{const [chosen]=file.files;file.value='';if(chosen)loadTable(k,chosen);};
  s.append(head);control(head,k+'On').querySelector('button').textContent=name;control(head,k+'Table');head.append(load,file);control(head,k+'To');
  const table=head.querySelector('[data-param='+k+'Table] select');
  // An own table shows its name in the list.
  const named=()=>{const own=readTable(c[k+'Own']),last=table.options[table.options.length-1];last.textContent=own?'Own: '+own.name:'Own (load one)';last.disabled=!own&&c[k+'Table']!=='Own';};named();refreshers.push(named);
  const top=el('div','waveTop');s.append(top);top.append(waveView(k));dials(top,[k+'Pos',k+'Level',k+'Pan'],'big');
  dials(s,['Semi','Fine','Voices','Detune','Spread','Phase'].map(x=>k+x));painters.push(()=>s.classList.toggle('waveOff',c[k+'On']!=='On'));
 }
 function filterView(n){
  const k='f'+n,canvas=el('canvas','waveCurve'),span=(w,hz)=>Math.log(hz/20)/Math.log(1000)*w;canvas.title='Drag across for Cutoff, up and down for Resonance';
  painters.push(canvas.repaint=()=>{
   const w=canvas.clientWidth,h=canvas.clientHeight;if(w<20)return;const g=canvas2d(canvas),y=hz=>h*.36-20*Math.log10(Math.max(1e-4,filterLevel(c[k+'Kind'],c[k+'Cut'],c[k+'Res'],hz)))*h/72,on=c[k+'On']==='On';
   g.strokeStyle=colors.soft;g.lineWidth=1;for(const hz of [100,1000,10000]){const x=Math.round(span(w,hz))+.5;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();}
   g.beginPath();for(let x=0;x<=w;x+=2)g.lineTo(x,clamp(y(20*1000**(x/w)),2,h+4));g.strokeStyle=on?colors.wave:colors.quiet;g.lineWidth=2.2;g.stroke();g.lineTo(w,h+4);g.lineTo(0,h+4);g.fillStyle=fade(colors.wave,on?.14:.05);g.fill();
  });
  canvas.onpointerdown=e=>{
   if(e.button!==0)return;e.preventDefault();const cut=knobs[k+'Cut'].wheelSpec,res=knobs[k+'Res'].wheelSpec,at=pointIn(canvas,e),from=cut.axis.unit(c[k+'Cut']),held=c[k+'Res'];
   drag(e,ev=>{const to=pointIn(canvas,ev),fine=ev.shiftKey?.1:1;cut.update(cut.axis.value(clamp(from+(to.x-at.x)*fine/canvas.clientWidth,0,1)));res.update(clamp(held+(at.y-to.y)*fine/canvas.clientHeight,0,1));dialog.append($('tip'));tip(ev,cut.format(c[k+'Cut'])+' · '+percent(c[k+'Res']));},undefined,'Shape filter '+n);
  };
  return canvas;
 }
 function filter(n){
  const k='f'+n,s=section(panel,'Filter '+n,'waveFilter'),head=el('div','waveHead');s.append(head);control(head,k+'On');control(head,k+'Kind');if(n===2)control(head,'order');
  const line=el('div','waveTop');s.append(line);line.append(filterView(n));dials(line,[k+'Cut',k+'Res',k+'Drive',k+'Key']);painters.push(()=>s.classList.toggle('waveOff',c[k+'On']!=='On'));
 }
 oscillator('a');oscillator('b');
 const side=el('div','waveSide');panel.append(side);
 const sub=section(side,'Sub'),subHead=el('div','waveHead'),noise=section(side,'Noise'),noiseHead=el('div','waveHead'),voice=section(side,'Voice'),voiceHead=el('div','waveHead');
 sub.append(subHead);control(subHead,'subOn');control(subHead,'subTo');dials(sub,['subOct','subLevel']);painters.push(()=>sub.classList.toggle('waveOff',c.subOn!=='On'));
 noiseHead.append(el('h3','','Noise'));noise.append(noiseHead);control(noiseHead,'noiseTo');dials(noise,['noiseLevel','noiseTone']);
 voiceHead.append(el('h3','','Voice'));voice.append(voiceHead);control(voiceHead,'mono');dials(voice,['vol','glide','velVol']);
 filter(1);filter(2);

 // The lower half: what can move something, one of them in detail, and the list of connections.
 const move=section(panel,'Movement','waveMove'),bar=el('div','waveSources'),detail=el('div','waveDetail'),list=el('div','waveLinks');
 bar.append(el('h3','','Drag onto a knob'));move.append(bar,detail,list);const own=[];let drawn=[];
 for(const source of order){
  const name=SOURCE_NAMES[source],chip=btn(name,'Drag '+name+' onto a knob to move it • Click to see it',()=>{if(!dragged)show(source);},'waveChip');let dragged=false;chip.dataset.source=source;tint(chip,sourceColors[source]);bar.append(chip);
  chip.onpointerdown=e=>{
   dragged=false;if(e.button!==0)return;let over=null;const {clientX:x,clientY:y}=e;
   drag(e,ev=>{
    if(!dragged&&Math.hypot(ev.clientX-x,ev.clientY-y)<6)return;
    if(!dragged){dragged=true;panel.classList.add('waveTakes');dialog.append($('tip'));}
    const at=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-takes]')??null;
    if(at!==over){over?.classList.remove('waveOver');at?.classList.add('waveOver');over=at;}
    tip(ev,name+(at?' → '+def.params[at.dataset.takes].full:''));
   },ev=>{panel.classList.remove('waveTakes');over?.classList.remove('waveOver');if(dragged){if(over&&ev.type==='pointerup')connect(source,over.dataset.takes);setTimeout(()=>{dragged=false;});}});
  };
 }
 function show(source){
  shown=source;from.value=source;own.length=0;drawn=[];detail.replaceChildren();for(const chip of bar.querySelectorAll('.waveChip'))toggle(chip,chip.dataset.source===source);
  const n=source[1],color=sourceColors[source];detail.dataset.kind=/^e\d/.test(source)?'envelope':/^l\d/.test(source)?'lfo':'plain';
  if(detail.dataset.kind==='envelope'){
   const view=envelopeView(SOURCE_NAMES[source]+(n==='1'?': the volume':''),color,()=>({attack:c['e'+n+'A'],decay:c['e'+n+'D'],sustain:c['e'+n+'S'],release:c['e'+n+'R']}),()=>({attack:knobs['e'+n+'A'],decay:knobs['e'+n+'D'],sustain:knobs['e'+n+'S'],release:knobs['e'+n+'R']}));
   detail.append(view);const line=el('div','dials');view.append(line);for(const x of 'ADSR')control(line,'e'+n+x,own);drawn.push(view.refresh);
  }else if(detail.dataset.kind==='lfo')lfo(n,color);
  else detail.append(el('h3','',SOURCE_NAMES[source]),el('p','infoLine',about[source]));
  for(const paint of drawn)paint();
 }
 refreshers.push(()=>{for(const r of own)r();});painters.push(()=>{for(const paint of drawn)paint();});

 // A drawn LFO. Drag a point, or the line between two to bend it. A double-click adds or removes a point.
 function lfo(n,color){
  const key='l'+n+'Shape',canvas=el('canvas','waveLfo'),line=el('div','waveLfoSettings'),pad=8;let chosen=0;canvas.tabIndex=0;canvas.setAttribute('role','application');
  const X=x=>pad+x*(canvas.clientWidth-2*pad),Y=y=>pad+(1-y)/2*(canvas.clientHeight-2*pad),snap=v=>Math.round(v*16)/16,round=v=>Math.round(v*1000)/1000;
  const say=()=>{chosen=Math.min(chosen,c[key].length-1);const [x,y]=c[key][chosen];canvas.setAttribute('aria-label','Shape of LFO '+n+', point '+(chosen+1)+' of '+c[key].length+' at '+percent(x)+', height '+percent(y)+'. Left and Right choose a point, Up and Down move it, with Shift they move it in time. Insert adds one, Delete removes it.');};
  const put=(shape,action)=>{edit(()=>c[key]=shape,action);say();preset();};
  const add=(x,y)=>{if(c[key].length>=SHAPE_POINTS){toast('A shape can have '+SHAPE_POINTS+' points.');return false;}const i=c[key].filter(p=>p[0]<=x).length;put([...c[key].slice(0,i),[round(x),round(clamp(y,-1,1)),0],...c[key].slice(i)]);chosen=i;say();return true;};
  const remove=i=>{if(!i){toast('The first point stays. Move it up or down.');return;}chosen=i-1;put(c[key].filter((_,k)=>k!==i),'Remove a point of LFO '+n);};
  const moveTo=(i,x,y)=>{const s=structuredClone(c[key]);s[i][1]=round(clamp(y,-1,1));if(i)s[i][0]=round(clamp(x,s[i-1][0],s[i+1]?.[0]??1));put(s);};
  const nearest=at=>{let best=-1,near=13;c[key].forEach(([x,y],i)=>{const d=Math.hypot(X(x)-at.x,Y(y)-at.y)-i*.01;if(d<near){near=d;best=i;}});return best;};
  drawn.push(canvas.repaint=()=>{
   const w=canvas.clientWidth,h=canvas.clientHeight,s=c[key];if(w<20)return;const g=canvas2d(canvas);chosen=Math.min(chosen,s.length-1);
   g.lineWidth=1;for(let i=0;i<=16;i++){g.strokeStyle=i%4?fade(colors.line,.45):colors.line;const x=Math.round(X(i/16))+.5;g.beginPath();g.moveTo(x,pad);g.lineTo(x,h-pad);g.stroke();}
   g.strokeStyle=colors.line;g.beginPath();g.moveTo(X(0),Y(0));g.lineTo(X(1),Y(0));g.stroke();
   g.beginPath();s.forEach((p,i)=>{const [x1,y1]=s[i+1]??[1,s[0][1]];g.lineTo(X(p[0]),Y(p[1]));if(p[2])for(let k=1;k<20;k++){const x=p[0]+(x1-p[0])*k/20;g.lineTo(X(x),Y(shapeAt(s.slice(0,i+2),x)));}if(i===s.length-1&&x1>p[0])g.lineTo(X(x1),Y(y1));});
   g.strokeStyle=color;g.lineWidth=2.4;g.stroke();g.lineTo(X(1),Y(0));g.lineTo(X(0),Y(0));g.fillStyle=fade(color,.14);g.fill();
   s.forEach(([x,y],i)=>{g.beginPath();g.arc(X(x),Y(y),i===chosen&&canvas.matches(':focus-visible')?6:4,0,7);g.fillStyle=i===chosen&&canvas.matches(':focus-visible')?colors.text:color;g.fill();});
  });
  canvas.onfocus=canvas.onblur=canvas.repaint;
  canvas.title='Drag a point, or the line between two points to bend it • Double-click adds or removes a point • Shift leaves the grid';
  canvas.onpointerdown=e=>{
   if(e.button!==0)return;const at=pointIn(canvas,e),i=nearest(at),start=structuredClone(c[key]);
   if(i>=0){
    chosen=i;canvas.repaint();say();
    drag(e,ev=>{const to=pointIn(canvas,ev),x=(to.x-pad)/(canvas.clientWidth-2*pad),y=1-(to.y-pad)/(canvas.clientHeight-2*pad)*2;moveTo(i,ev.shiftKey?x:snap(x),ev.shiftKey?y:Math.round(y*20)/20);dialog.append($('tip'));tip(ev,percent(c[key][i][0])+' · '+percent(c[key][i][1]));},undefined,'Shape LFO '+n);return;
   }
   const x=clamp((at.x-pad)/(canvas.clientWidth-2*pad),0,1),part=start.filter(p=>p[0]<=x).length-1,rising=(start[part+1]?.[1]??start[0][1])>=start[part][1]?1:-1;
   drag(e,ev=>{const by=at.y-pointIn(canvas,ev).y,s=structuredClone(c[key]);if(Math.abs(by)<3||!s[part])return;s[part][2]=round(clamp(start[part][2]+rising*by/(canvas.clientHeight/2),-1,1));put(s);},undefined,'Bend LFO '+n);
  };
  canvas.ondblclick=e=>{const at=pointIn(canvas,e),i=nearest(at);if(i>=0)remove(i);else if(add(clamp((at.x-pad)/(canvas.clientWidth-2*pad),0,1),1-(at.y-pad)/(canvas.clientHeight-2*pad)*2))commitEdit('Add a point to LFO '+n);};
  canvas.oncontextmenu=e=>{e.preventDefault();const at=pointIn(canvas,e),i=nearest(at);dialog.append($('menu'));dialog.addEventListener('close',()=>{document.body.append($('menu'));$('menu').hidden=true;},{once:true});
   popup(e,[i>=0?['Remove this point',()=>remove(i)]:['Add a point here',()=>{if(add(clamp((at.x-pad)/(canvas.clientWidth-2*pad),0,1),1-(at.y-pad)/(canvas.clientHeight-2*pad)*2))commitEdit('Add a point to LFO '+n);}],['Turn it upside down',()=>put(c[key].map(([x,y,b])=>[x,-y,b]),'Turn LFO '+n+' upside down')]]);};
  canvas.onkeydown=e=>{
   const [x,y]=c[key][chosen]??c[key][0],across={ArrowLeft:-1,ArrowRight:1}[e.key],up={ArrowUp:1,ArrowDown:-1}[e.key];
   if(across&&e.shiftKey){moveTo(chosen,x+across/16,y);commitEdit('Shape LFO '+n);}
   else if(across){chosen=clamp(chosen+across,0,c[key].length-1);say();canvas.repaint();}
   else if(up){moveTo(chosen,x,y+up*(e.shiftKey?.01:.1));commitEdit('Shape LFO '+n);}
   else if(e.key==='Insert'||e.key==='+'){const to=c[key][chosen+1]?.[0]??1;if(add((x+to)/2,shapeAt(c[key],(x+to)/2)))commitEdit('Add a point to LFO '+n);}
   else if(e.key==='Delete'||e.key==='Backspace')remove(chosen);else return;
   e.preventDefault();e.stopPropagation();
  };
  // The ready shapes. A drawn one has no name.
  const cell=el('div','control'),pick=el('select'),preset=()=>{const now=JSON.stringify(c[key]),name=Object.keys(SHAPES).find(k=>JSON.stringify(SHAPES[k])===now);options(pick,[...(name?[]:[['','Drawn']]),...Object.keys(SHAPES).map(k=>[k,k])],name??'');};
  pick.title='Begin with a ready shape';pick.setAttribute('aria-label','Shape of LFO '+n);pick.onchange=()=>{if(SHAPES[pick.value]){chosen=0;put(structuredClone(SHAPES[pick.value]),'Change the shape of LFO '+n);}};
  cell.append(el('span','caps','Shape'),pick);preset();own.push(preset,say);detail.append(canvas,line);line.append(cell);control(line,'l'+n+'Start',own);
  control(line,'l'+n+'Sync',own);const rate=control(line,'l'+n+'Rate',own),hz=control(line,'l'+n+'Hz',own),timed=()=>{rate.hidden=c['l'+n+'Sync']!=='On';hz.hidden=!rate.hidden;};own.push(timed);drawn.push(timed);say();
 }

 // The connections in words, with how far each goes. The two lists above them do the same as dragging, for the keyboard.
 const pair=el('div','waveAdd'),from=el('select'),into=el('select'),rows=el('div','waveRows');list.append(pair,rows);
 from.setAttribute('aria-label','What moves');into.setAttribute('aria-label','What is moved');options(from,order.map(k=>[k,SOURCE_NAMES[k]]),shown);options(into,TARGETS.map(k=>[k,def.params[k].full]),'aPos');
 pair.append(from,el('span','','moves'),into,btn('Connect','Let the first one move the second',()=>connect(from.value,into.value)));let built=null;const amounts=[];
 painters.push(()=>{
  const now=c.links.map(l=>l.from+'>'+l.to).join();if(now===built)return;built=now;amounts.length=0;
  rows.replaceChildren(...c.links.map(({from:a,to:b})=>{
   const row=el('div','waveLink'),source=btn(SOURCE_NAMES[a],'Show '+SOURCE_NAMES[a],()=>show(a),'waveChip'),name=SOURCE_NAMES[a]+' to '+def.params[b].full;row.dataset.link=a+'>'+b;tint(source,sourceColors[a]);row.append(source,el('span','waveInto',def.params[b].full));
   const slider=fieldControl(row,{label:'Amount',full:'Amount of '+name,help:'Set how far it moves. Below zero it goes the other way',kind:'slider',min:-1,max:1,step:.005,reset:0,format:percent,get:()=>link(a,b)?.amount??0,set:v=>edit(()=>c.links=c.links.map(l=>l.from===a&&l.to===b?{...l,amount:v}:l)),action:'Adjust '+name});
   slider.classList.add('bipolar');amounts.push(slider.refresh);
   row.append(btn('×','Remove '+name,()=>{edit(()=>c.links=c.links.filter(l=>l.from!==a||l.to!==b),'Remove '+name);(rows.querySelector('[role=slider]')??from).focus();},'waveRemove'));return row;
  }));
  if(!c.links.length)rows.append(el('p','infoLine','Nothing moves yet. Drag a source onto a knob, and a ring shows how far it goes.'));
 });
 refreshers.push(()=>{for(const show of amounts)show();});
 dialog.editor={channel:c,refresh(){refresh();box.querySelector('.presetTools').refresh();}};
 show(shown);refresh();windowFoot(c);
}
