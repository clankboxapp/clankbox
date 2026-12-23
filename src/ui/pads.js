import * as limits from '../core/limits.js';
import {clamp,range} from '../core/math.js';
import {byId,makeChannel,pianoNote} from '../core/project.js';
import {anySolo,layerFields,layerModes,makeLayer,makePad,padAudible,padFields,padLabel,padSamples,spreadLayers,
 starterBeat} from '../core/pads.js';
import {instrumentFor} from '../core/registry.js';
import {library,noteName} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {$,btn,canvas2d,el,gainText,options,pct,semis,tabColor,toast,toggle,tint} from './dom.js';
import {actionButton,drag,fieldControl,formatTimeParam,modal} from './controls.js';
import {insertChannel,panText,reflectNotes,renderRack,routes,selectChannel} from './rack.js';
import {loadSounds,safe,showPicker} from './browser.js';
import {presetTools} from './presets.js';
import {inputOff,inputOn,releaseInputs} from './live.js';
import {drawRoll,openRoll,patternHere} from './piano-roll.js';
import {gateNotes} from './steps-or-notes.js';
import {drawPeaks} from './waveform.js';
import {songField} from './typing.js';
import {frameWindow,nameWindow,unframe,windowLogo} from './window.js';

// The panel floats beside the studio instead of blocking it. The Browser stays
// free for dragging sounds in, and Play stays one click away.
let panel=null,view=null,kitToken=0;
const advancedKey='ClankerStudio.padsAdvanced',clickVelocity=.9;
const present=layer=>library.cache.has(layer.sampleId);
const formats={'%':pct,pan:panText,st:semis,s:formatTimeParam,gain:gainText};
const group=v=>v?String(v):'Off';

function closePads(){
 if(!panel)return false;
 releaseInputs(s=>s.source==='pad');
 cancelAnimationFrame(view.frame);unframe(panel);panel.remove();panel=null;view=null;return true;
}
// Advanced opens as a third column. The panel grows and stays on the page.
function framePads(open){
 frameWindow(panel,open?'padsOpen':'pads');
 if(!panel.style.left)return;
 const {left,width}=panel.getBoundingClientRect();
 if(open&&left+width>innerWidth)panel.style.left=Math.max(0,innerWidth-width)+'px';
}
// Follow edits made elsewhere, such as undo or a deleted channel.
function refreshPads(){
 if(!panel)return;
 if(byId(view.channel.id)!==view.channel||instrumentFor(view.channel)?.id!=='drumPads')closePads();else render();
}
function change(edit,label=''){
 engine.change(edit);
 if(label)commitEdit(label);
}
function play(index,only=null){
 const c=view.channel;
 if(!engine.buses.get(c.id)?.audible){toast('This channel is muted, or another channel is soloed.');return;}
 engine.instruments.get(c.id).play(index,clickVelocity,engine.soon(),undefined,[],only);
}
// Stop pads that were just muted, or left out by another pad's Solo.
function hush(c){
 const solo=anySolo(c.kit),now=engine.ctx.currentTime;
 for(const v of engine.voices)if(v.channel===c&&v.pad!==undefined&&!padAudible(c.kit.pads[v.pad],solo))v.stop(now);
}

function paintPad(button,index){
 const c=view.channel,pad=c.kit.pads[index],first=pad.layers[0],missing=pad.layers.filter(layer=>!present(layer));
 const quiet=first&&!padAudible(pad,anySolo(c.kit));
 button.className='pad'+(index===view.pad?' selected':'')+(first?'':' vacant')+(missing.length?' missing':'')+(quiet?' quiet':'');
 const top=el('span','padTop'),wave=el('canvas');
 top.append(el('small','',padLabel(index)),el('small','',(pad.mute?'M ':'')+(pad.solo?'S ':'')+noteName(pad.key)));
 const name=missing.length?'⚠ '+missing[0].name:first?pad.name||first.name:pad.name||'Empty';
 button.replaceChildren(top,wave,el('strong','',name));
 button.title=!first?'Empty pad • Drag a sound here from Browser → Sounds':missing.length?
  'Missing sound • '+missing.map(l=>l.name).join(', ')+' • Drop a sound here to replace it':
  name+' • Click to play and select • Right-click only plays';
 button.setAttribute('aria-label',padLabel(index)+' '+name);button.setAttribute('aria-pressed',String(index===view.pad));
 const peaks=first&&!missing.length&&library.item(first.sampleId)?.peaks;
 if(peaks)drawPeaks(canvas2d(wave),peaks,wave.clientWidth,wave.clientHeight,c.color,first.reverse);
}
function paintGrid(){
 for(const button of panel.querySelectorAll('.pad'))paintPad(button,Number(button.dataset.pad));
 [...panel.querySelectorAll('.padBanks button')].forEach((b,i)=>toggle(b,i===view.bank));
}
function select(index){
 view.pad=index;paintGrid();renderSide();
}
function renderGrid(){
 const grid=panel.querySelector('.padGrid'),first=view.bank*limits.PAD_BANK;grid.replaceChildren();
 // Pad 1 sits at the bottom left, as on a hardware pad controller.
 for(let row=3;row>=0;row--)for(let col=0;col<4;col++){
  const index=first+row*4+col,button=el('button','pad'),token='pad'+index;
  button.type='button';button.dataset.pad=index;
  // The same path as a key press, so an armed Record button hears it too.
  const press=()=>{selectChannel(view.channel);inputOn(token,view.channel.kit.pads[index].key,clickVelocity,'pad');};
  button.onpointerdown=e=>{
   if(e.button!==0&&e.button!==2)return;
   e.preventDefault();button.focus({preventScroll:true});button.setPointerCapture(e.pointerId);
   press();if(e.button===0&&view.pad!==index)select(index);
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=()=>inputOff(token);
  button.onkeydown=e=>{
   if(e.key!=='Enter')return;
   e.preventDefault();e.stopPropagation();
   if(!e.repeat){press();if(view.pad!==index)select(index);}
  };
  button.onkeyup=button.onblur=()=>inputOff(token);
  grid.append(button);
 }
}

function knob(parent,fields,key,item,label){
 const {unit,...field}=fields[key],cell=el('div','control');
 cell.dataset.param=key;parent.append(cell);
 return fieldControl(cell,{...field,reset:field.default,format:['cut','by'].includes(key)?group:formats[unit],
  get:()=>item[key],set:v=>engine.change(()=>item[key]=v),action:label+' '+field.label});
}
function choose(parent,label,items,value,help,set){
 const cell=el('div','control'),input=el('select');options(input,items,value);
 input.title=help;input.setAttribute('aria-label',label);cell.append(el('span','caps',label),input);parent.append(cell);
 input.onchange=()=>{set(input.value);input.blur();};
}
function boxed(title){
 const section=el('section','box'),line=el('div','dials');
 section.setAttribute('aria-label',title);section.append(el('h3','',title),line);line.box=section;return line;
}
function renderSide(){
 const c=view.channel,index=view.pad,pad=c.kit.pads[index],side=panel.querySelector('.padSide');
 side.replaceChildren();view.ranges=[];
 const head=el('div','padName'),name=el('input');
 name.type='text';name.maxLength=limits.EDIT_NAME;name.value=pad.name;name.placeholder='Pad name';
 name.title='Name this pad. The Piano Roll shows it on the key.';name.setAttribute('aria-label','Pad name');
 songField(name,()=>pad.name).onchange=()=>{change(()=>pad.name=name.value.trim(),'Rename pad');paintGrid();drawRoll();};
 name.onkeydown=e=>{if(e.key==='Enter')name.blur();};
 head.append(el('span','padNumber',padLabel(index)),name);
 for(const [key,label,help] of [['mute','Mute','Silence this pad.'],['solo','Solo','Play only the soloed pads.']]){
  const b=btn(label,help,()=>{change(()=>pad[key]=!pad[key],label+' pad');hush(c);toggle(b,pad[key]);paintGrid();},key);
  toggle(b,pad[key]);head.append(b);
 }
 side.append(head);
 const missing=pad.layers.filter(layer=>!present(layer));
 if(!pad.layers.length)side.append(el('p','infoLine','This pad is empty. Drag a sound here from Browser → Sounds, or choose Load sound.'));
 else if(missing.length)side.append(el('p','warning','“'+missing.map(l=>l.name).join('”, “')+
  '” is missing. Restore your library backup and reopen the song, or load another sound.'));
 const main=boxed('Sound'),choke=boxed('Choke group'),lower=el('div','padSelects'),actions=el('div','padActions');
 for(const key of ['volume','pan','pitch'])knob(main,padFields,key,pad,'Adjust pad');
 for(const key of ['cut','by'])knob(choke,padFields,key,pad,'Adjust pad');
 choose(lower,'Play key',range(limits.MIDI_KEYS).map(n=>[n,noteName(n)]),pad.key,padFields.key.help,value=>{
  change(()=>pad.key=Number(value),'Change pad Play key');paintGrid();drawRoll();
  const shared=c.kit.pads.filter(p=>p!==pad&&p.key===pad.key&&p.layers.length);
  if(shared.length)toast(noteName(pad.key)+' also plays '+shared.map(p=>p.name||p.layers[0].name).join(', ')+'.');
 });
 choose(lower,'Output',[['','Channel route'],...routes()],pad.output??'','Send this pad to its own mixer insert.',value=>{
  change(()=>{pad.output=value===''?null:Number(value);engine.sync();},'Route pad');
 });
 const clear=btn('Clear pad','Remove the sounds and settings from this pad',()=>{
  const now=engine.ctx.currentTime;
  for(const v of engine.voices)if(v.channel===c&&v.pad===index)v.stop(now);
  change(()=>c.kit.pads[index]={...makePad(index),key:pad.key},'Clear pad');
  library.evict();render();renderRack();
 });
 clear.disabled=!pad.layers.length&&!pad.name;
 actions.append(btn('Load sound','Choose a sound or file for this pad',()=>showPicker(items=>putSounds(c,index,items)),'','folder'),clear,el('span','grow'),advancedSection(c,index,pad));
 side.classList.toggle('tight',!pad.layers.length||missing.length>0);
 side.append(main.box,choke.box,lower,actions);
}
function layerRow(c,index,pad,layer,i){
 const row=el('div','padLayer'),head=el('div','flex'),knobs=el('div','dials');
 const reverse=btn('Reverse','Play this layer backwards',()=>{
  if(present(layer))library.reversed(layer.sampleId);
  change(()=>layer.reverse=!layer.reverse,'Reverse layer');toggle(reverse,layer.reverse);paintGrid();
 });
 toggle(reverse,layer.reverse);
 head.append(btn((present(layer)?'':'⚠ ')+layer.name,'Play only this layer',()=>play(index,i),'flat grow layerName'),reverse,
  btn('','Remove this layer',()=>{
   change(()=>{pad.layers.splice(i,1);if(pad.layers.length&&pad.random==='Off')spreadLayers(pad.layers);},'Remove layer');
   library.evict();render();renderRack();
  },'flat icon','close'));
 for(const key of ['volume','pan','tune'])knob(knobs,layerFields,key,layer,'Adjust layer');
 for(const key of ['low','high']){
  const field=layerFields[key],cell=el('div','control'+(pad.random==='Off'?'':' idle'));cell.dataset.param=key;knobs.append(cell);
  const control=fieldControl(cell,{...field,reset:field.default,format:v=>v+' %',action:'Adjust layer velocity range',get:()=>layer[key],
   set:v=>{
    engine.change(()=>{layer[key]=v;if(key==='low')layer.high=Math.max(v,layer.high);else layer.low=Math.min(v,layer.low);});
    for(const other of view.ranges)if(other!==control)other.refresh();
   }});
  view.ranges.push(control);
 }
 row.append(head,knobs);return row;
}
function advancedSection(c,index,pad){
 const box=el('details','padAdvanced'),bar=el('div','padLayerBar'),list=el('div','padLayers'),envelope=el('div','padEnvelope');
 try{box.open=localStorage.getItem(advancedKey)==='true';}catch{}
 framePads(box.open);
 box.ontoggle=()=>{if(!box.isConnected)return;framePads(box.open);try{localStorage.setItem(advancedKey,String(box.open));}catch{}};
 choose(bar,'Random layers',layerModes.map(m=>[m,m]),pad.random,'Take one layer per hit instead of choosing by velocity.',value=>{
  change(()=>pad.random=value,'Change Random layers');renderSide();
 });
 const spread=btn('Spread even','Share the velocity range equally between the layers',()=>{
  change(()=>spreadLayers(pad.layers),'Spread layers');renderSide();
 });
 const add=btn('Add layer','Add another sound to this pad',()=>showPicker(items=>putSounds(c,index,items,true)),'','plus');
 spread.disabled=pad.layers.length<2;add.disabled=pad.layers.length>=limits.PAD_LAYERS;bar.append(spread,add);
 list.append(...pad.layers.map((layer,i)=>layerRow(c,index,pad,layer,i)),
  el('p','infoLine',pad.layers.length<2?'Drop several sounds on this pad to change the sound with velocity.':
   pad.random==='Off'?'Each hit plays the layers whose From and To include its velocity.':
   'Each hit plays one layer. From and To rest while Random layers is on.'));
 const knobs=el('div','dials'+(pad.envelope?'':' idle'));
 const power=btn('Volume envelope','Shape each hit over time. Off plays the whole sound.',()=>{
  change(()=>pad.envelope=!pad.envelope,'Toggle pad envelope');toggle(power,pad.envelope);knobs.classList.toggle('idle',!pad.envelope);
 });
 toggle(power,pad.envelope);
 for(const key of ['attack','decay','sustain','release'])knob(knobs,padFields,key,pad,'Adjust pad');
 const more=el('section','box padMore');more.setAttribute('aria-label','Advanced');more.append(el('h3','','Layers'),bar,list,envelope);
 const summary=el('summary','','Advanced');summary.title='Layers and volume envelope of this pad';
 envelope.append(power,knobs);box.append(summary,more);
 return box;
}

// One sound replaces the pad. Several sounds, or `add`, become velocity layers.
// Settings that belonged to the old sound are reset and the wiring is kept.
const putSounds=safe(async(c,index,items,add=false)=>{
 await loadSounds(items.map(item=>item.id));
 if(byId(c.id)!==c)throw new Error('That channel was removed.');
 const pad=c.kit.pads[index],old=add?pad.layers:[],fresh=items.slice(0,limits.PAD_LAYERS-old.length).map(makeLayer);
 if(!fresh.length)throw new Error('A pad holds up to '+limits.PAD_LAYERS+' layers. Remove one first.');
 change(()=>{
  if(!old.length){
   const {key,cut,by,output,mute,solo}=pad;
   Object.assign(pad,makePad(index),{key,cut,by,output,mute,solo,
    name:fresh[0].name.replace(/\.[a-z0-9]{2,4}$/i,'').slice(0,limits.EDIT_NAME)});
  }
  pad.layers=[...old,...fresh];
  if(pad.layers.length>1)spreadLayers(pad.layers);
 },add?'Add pad layer':'Load pad sound');
 library.evict();
 if(items.length>fresh.length)toast('Loaded '+fresh.length+' of '+items.length+' sounds. A pad holds up to '+limits.PAD_LAYERS+' layers.');
 if(view?.channel===c){view.pad=index;view.bank=Math.floor(index/limits.PAD_BANK);render();play(index);}
 renderRack();
});
// Where a dragged sound would land. The lower half of a filled pad adds a layer.
function padDrop(e){
 const button=e.target.closest?.('.pad'),list=e.target.closest?.('.padLayers');
 if(!view||!button&&!list)return null;
 const c=view.channel,index=list?view.pad:Number(button.dataset.pad),filled=c.kit.pads[index].layers.length>0;
 let add=!!list;
 if(button){const r=button.getBoundingClientRect();add=e.clientY>r.top+r.height/2;}
 return {node:button||list,label:!filled?'Load':add?'Add layer':'Replace',put:items=>putSounds(c,index,items,add&&filled)};
}

function addBeat(c,pattern){
 if(gateNotes(c,pattern,()=>{})===null)return;
 for(const {key,start,length,velocity} of starterBeat(c,pattern.length))pattern.notes[c.id].push(pianoNote(key,start,length,velocity));
}
const unused=(c,pattern)=>!pattern.notes[c.id].length&&pattern.tracks[c.id].every(step=>!step.on);
function render(){
 const c=view.channel;tint(panel,c.color,'accent');tabColor(panel,c.color);
 nameWindow(panel.querySelector('h2'),'Drum pads',c.name);
 renderGrid();renderSide();paintGrid();panel.querySelector('.presetTools').refresh();
 panel.querySelector('.starterBeat').hidden=!unused(c,patternHere());
 drawRoll();
}
function padEditor(c,colorFocus=false){
 if(colorFocus){
  const color=el('input');color.type='color';color.value=c.color;color.title='Channel color';
  modal(c.name+' · Drum pads').append(color);
  actionButton('Apply color',()=>{c.color=color.value;commitEdit('Recolor channel');renderRack();refreshPads();});color.focus();return;
 }
 if($('dialog').open)$('dialog').close();
 const place=panel?.getAttribute('style');closePads();
 panel=el('section','padPanel');panel.id='padPanel';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Drum pads');
 if(place)panel.setAttribute('style',place);
 view={channel:c,pad:0,bank:0,ranges:[],frame:0};
 const head=el('header','padHead'),title=el('h2'),tools=el('div','padTools grow'),body=el('div','padBody'),foot=el('div','padFoot');
 head.append(windowLogo(),title,tools,btn('','Close drum pads (Esc)',closePads,'icon','close'));
 head.onpointerdown=e=>{
  if(e.button!==0||e.target.closest('button,select,input'))return;
  const r=panel.getBoundingClientRect();e.preventDefault();
  drag(e,ev=>Object.assign(panel.style,{right:'auto',bottom:'auto',
   left:clamp(r.left+ev.clientX-e.clientX,60-r.width,innerWidth-60)+'px',top:clamp(r.top+ev.clientY-e.clientY,0,innerHeight-44)+'px'}));
 };
 presetTools(tools,instrumentFor(c),()=>c.kit,async values=>{
  const token=++kitToken;
  await loadSounds(padSamples(values).map(layer=>layer.sampleId));
  if(token!==kitToken||view?.channel!==c)return;
  change(()=>{c.kit=values;engine.sync();},'Load kit');
  library.evict();render();renderRack();play(0);
 },(key,a,b)=>JSON.stringify(a)===JSON.stringify(b),'kit');
 const left=el('div','padLeft'),banks=el('div','segment padBanks');
 for(const [i,label] of ['Bank A','Bank B'].entries())banks.append(btn(label,'Show pads '+(i?'B1 to B16':'A1 to A16'),()=>{
  view.bank=i;view.pad=i*limits.PAD_BANK+view.pad%limits.PAD_BANK;renderGrid();select(view.pad);
 }));
 left.append(banks,el('div','padGrid'));body.append(left,el('div','padSide'));
 foot.append(el('span','grow infoLine','Drag sounds from the Browser onto a pad. Draw the beat in the Piano Roll.'),
  btn('Starter beat','Write a beat for these pads into the current pattern',()=>{
   const p=patternHere();change(()=>{addBeat(c,p);engine.invalidateScore();},'Add starter beat');reflectNotes();render();
  },'starterBeat','plus'),
  btn('Piano Roll','Draw notes for these pads',()=>openRoll(c),'','piano'));
 panel.append(head,body,foot);document.body.append(panel);render();
 // Light each pad as its hit starts, whoever played it.
 const light=()=>{
  if(!view)return;
  const now=engine.ctx.currentTime,hits=new Set();
  for(const v of engine.voices)if(v.channel===view.channel&&!v.cancelled&&v.start<=now&&now<v.start+.12)hits.add(v.pad);
  for(const b of panel.querySelectorAll('.pad'))b.classList.toggle('hit',hits.has(Number(b.dataset.pad)));
  view.frame=requestAnimationFrame(light);
 };
 light();
}
const addPads=safe(async()=>{
 $('dialog').close();
 const c=makeChannel('drumPads');
 await loadSounds(padSamples(c.kit).map(layer=>layer.sampleId));
 insertChannel(c);padEditor(c);play(0);
});
export {addPads,closePads,padDrop,padEditor,putSounds,refreshPads};
