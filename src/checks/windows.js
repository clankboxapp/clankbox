// Phase 27.5: the look of the plugin windows. Sizes are tried on the shipped page
// in a frame, as in look.js. Everything else runs in this page.
import {calm} from './calm.js';
import {firstPicture,firstVisitor} from './shipped-page.js';
import {Project,createProject,toDocument} from '../core/project.js';
import {effectTypes} from '../plugins.js';
import {tripleMix} from '../core/oscillators.js';
import {hexaParams} from '../core/hexa.js';
import {library} from '../storage/library.js';
import {$} from '../ui/dom.js';
import {settings} from '../ui/instrument.js';
import {addChannel} from '../ui/rack.js';
import {installSample,showPicker} from '../ui/browser.js';
import {engine} from '../engine/audio-engine.js';
import {addPads,closePads} from '../ui/pads.js';
import {mixView,mixerVisible,putEffect,renderInspector,selectStrip} from '../ui/mixer.js';
import {windows} from '../theme.js';
import {audit} from './audit.js';

// The page sizes a window has to fit, in pixels of the page. The last three are
// 1366 × 768, 1366 × 640 and 1920 × 1080 at 125% scaling.
const sizes=[[1366,768],[1366,640],[1920,1080],[1093,614],[1093,512],[1536,864]];
const strict=['1366,640','1093,512'];

export async function windowChecks({test,assert,nap,until,log,loadDocument}){
 const blank=async()=>loadDocument(toDocument(createProject(),'Windows',[]));
 const open=async type=>{addChannel(type);const c=Project.channels.at(-1);settings(c);await nap(40);return c;};
 const pointer=(node,x,y,more={})=>({clientX:x,clientY:y,button:0,pointerId:1,bubbles:true,cancelable:true,...more});
 // Presses at one place of a picture and lets go at another. Both are parts of its size.
 async function pull(node,from,to){
  const r=node.getBoundingClientRect(),at=([x,y])=>[r.left+r.width*x,r.top+r.height*y];node.setPointerCapture=()=>{};
  node.dispatchEvent(new PointerEvent('pointerdown',pointer(node,...at(from))));
  for(const target of [node,window])target.dispatchEvent(new PointerEvent('pointermove',pointer(node,...at(to))));
  for(const target of [node,window])target.dispatchEvent(new PointerEvent('pointerup',pointer(node,...at(to))));
  await nap(20);
 }
 await test('Phase 27.5 · every plugin window fits, can be read and shows the keyboard focus',async()=>{
  const back=await firstVisitor(),wrong=[],kinds=new Set(),frame=document.createElement('iframe');let seen=0;
  const doc=()=>frame.contentDocument,at=id=>doc().getElementById(id);
  const drawn=()=>new Promise(ok=>frame.contentWindow.requestAnimationFrame(()=>frame.contentWindow.requestAnimationFrame(ok)));
  const button=(text,root)=>[...root.querySelectorAll('button')].find(b=>b.textContent===text);
  frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;width:1366px;height:768px;visibility:visible';
  localStorage.removeItem('clankerstudio.dock');localStorage.removeItem('ClankerStudio.padsAdvanced');frame.src='index.html';document.body.append(frame);
  // Tries one open window at every size. `kind` is its line in src/theme.js.
  async function look(name,root,kind){
   seen++;
   for(const [w,h] of sizes){
    frame.style.width=w+'px';frame.style.height=h+'px';await drawn();
    const say=text=>wrong.push(name+' at '+w+' × '+h+': '+text),r=root.getBoundingClientRect(),fit=Number(frame.contentWindow.getComputedStyle(root).getPropertyValue('--fit'));
    if(r.left<-.5||r.top<-.5||r.right>w+.5||r.bottom>h+.5)say('leaves the page '+[r.left,r.top,r.right,r.bottom].map(Math.round));
    const [ww,wh]=windows[kind];if(Math.abs(r.width-ww*fit)>1||wh&&Math.abs(r.height-wh*fit)>1)say('is '+Math.round(r.width)+' × '+Math.round(r.height)+' at '+fit);
    if(fit<1&&w>=ww+16&&h>=(wh||0)+16&&wh)say('is smaller than it has to be');
    if(!strict.includes(w+','+h))continue;
    const count={};for(const x of audit(root,{fit,count}))say(x);
    // An audit that sees nothing finds nothing: most controls on the page must have been looked at.
    const there=[...root.querySelectorAll('button,select,input,textarea,summary,[role=slider]')].filter(n=>n.checkVisibility({visibilityProperty:true})).length;
    if(count.controls<there*.8)say('only '+count.controls+' of '+there+' controls were looked at');
    for(const box of root.querySelectorAll('.windowBody,.box,.dials,.padBody,.padSide,.padLeft,.presetTools,#dialogFoot,.padFoot,.patchColumn'))
     if(box.checkVisibility()&&!box.matches('.padLayers,.layerList')&&(box.scrollWidth>box.clientWidth+2||box.scrollHeight>box.clientHeight+2))say('spills out of '+box.className+' '+box.scrollWidth+'/'+box.clientWidth+' '+box.scrollHeight+'/'+box.clientHeight);
   }
   for(const n of root.querySelectorAll('button,select,input,textarea,summary,[tabindex="0"]')){
    const type=n.tagName+(n.type??'')+n.className.toString().replace(/ ?\b(on|used|selected|zero)\b/g,'');
    if(kinds.has(type)||n.disabled||!n.getClientRects().length)continue;kinds.add(type);
    n.focus({focusVisible:true,preventScroll:true});if(!n.matches(':focus-visible'))continue;
    const s=frame.contentWindow.getComputedStyle(n);if(s.outlineStyle==='none'||parseFloat(s.outlineWidth)<1.5)wrong.push(name+' shows no focus on '+type);
   }
  }
  const add=async id=>{
   frame.style.width='1366px';frame.style.height='768px';if(at('dialog').open)at('closeDialog').click();await drawn();
   at('add').click();at('content').querySelector('[data-plugin="'+id+'"]').click();await drawn();
  };
  try{
   await until(()=>doc()?.getElementById('rows')?.children.length&&firstPicture(doc()),'the app in a frame',20000);
   at('start').click();await until(()=>at('overlay').hidden,'audio in the frame');await doc().fonts.ready;
   await add('hexa');for(const tab of ['main','op1','f1','fx']){doc().querySelector('.hexaTab[data-tab='+tab+']').click();await look('Hexa Synth '+tab,at('dialog'),'hexa');}
   await add('wave');for(const source of ['e1','l1','vel']){doc().querySelector('.waveSources [data-source='+source+']').click();await look('Wave Synth '+source,at('dialog'),'wave');}
   await add('tripleOsc');await look('Triple Osc',at('dialog'),'tripleOsc');
   for(const b of doc().querySelectorAll('.shapeButtons [title=Custom]'))b.click();await look('Triple Osc with Custom shapes',at('dialog'),'tripleOsc');
   doc().querySelector('.channelSettingsButton').click();await drawn();await look('Channel settings',at('dialog'),'settings');
   await add('fmDuo');await look('FM Duo',at('dialog'),'fmDuo');
   await add('synth');await look('Advanced Synth',at('dialog'),'synth');
   for(const id of ['kick','bass','layer','chime']){await add(id);await look(id,at('dialog'),'basic');}
   await add('sampler');[...doc().querySelectorAll('#samplePicker .pick')].at(2).click();
   await until(()=>doc().querySelector('#dialog .waveBox'),'the Sampler');await look('Sampler',at('dialog'),'sampler');
   doc().querySelector('.zones').open=true;await drawn();for(let i=0;i<3;i++)button('Add zone',at('dialog')).click();
   await until(()=>at('dialog').dataset.window==='samplerOpen','the open zones');await look('Sampler with zones',at('dialog'),'samplerOpen');
   await add('drumPads');await until(()=>at('padPanel'),'the pads');await look('Drum pads',at('padPanel'),'pads');
   at('padPanel').querySelector('.padAdvanced').open=true;await until(()=>at('padPanel').dataset.window==='padsOpen','Advanced');await look('Drum pads with Advanced',at('padPanel'),'padsOpen');
   at('padPanel').querySelector('.padAdvanced').open=false;await until(()=>at('padPanel').dataset.window==='pads','Advanced closed');at('padPanel').querySelector('.padBanks').lastChild.click();await drawn();await look('Drum pads, an empty pad',at('padPanel'),'pads');
   // One effect on a strip: only Studio EQ is taller than the side panel, and only on a page of 640.
   at('padPanel').querySelector('[title^="Close"]').click();frame.style.width='1366px';frame.style.height='768px';at('viewMixer').click();await drawn();
   // The strip is an insert in use, with a channel routed to it: one without shows a note above its effects.
   // A scripted click selects it only through its name. Insert 9 is empty in both example songs.
   const route=at('rows').querySelector('select[title^="Mixer output"]');route.value='9';route.dispatchEvent(new Event('change',{bubbles:true}));await drawn();
   const detail=at('mixDetail');at('mixStrip9').querySelector('.trackLabel').click();await drawn();
   const shown=detail.querySelector('.mixHeader strong').textContent,used=detail.querySelectorAll('.fxName:not(.empty)').length;
   const note=detail.querySelector('.routeHint')?.textContent??'';
   assert(shown==='Insert 09'&&!used&&note.startsWith('Choose an empty slot'),'the side panel shows '+shown+' with '+used+' effects, '+note);
   for(const [id,def] of Object.entries(effectTypes)){
    detail.querySelector('.fxName.empty').click();at('content').querySelector('[data-plugin="'+id+'"]').click();await drawn();seen++;
    const panel=detail.querySelector('.fxPanel');assert(panel.querySelector('strong').textContent===def.label,'no panel of '+def.label);
    for(const d of panel.querySelectorAll('details'))d.open=true;
    for(const h of [768,640]){
     frame.style.height=h+'px';await drawn();
     for(const x of audit(panel))wrong.push(def.label+' at '+h+': '+x);
     if(panel.scrollWidth>panel.clientWidth+1)wrong.push(def.label+' is too wide');
     if((id!=='eq7'||h===768)&&detail.scrollHeight>detail.clientHeight+1)wrong.push(def.label+' at '+h+' scrolls '+detail.scrollHeight+' in '+detail.clientHeight);
    }
    panel.querySelector('[title="Remove '+def.label+'"]').click();await drawn();
   }
  }finally{frame.remove();await back();localStorage.removeItem('clankerstudio.dock');localStorage.removeItem('ClankerStudio.padsAdvanced');}
  log('Phase 27.5 windows, pages and effects looked at, kinds of control with focus',seen,kinds.size);
  assert(seen===21+Object.keys(effectTypes).length&&kinds.size>20&&!wrong.length,seen+' windows, '+wrong.length+' findings: '+[...new Set(wrong)].slice(0,60).join(' | '));
 });
 await test('Phase 27.5 · Hexa Synth uses full words, tooltips start with the full name and the old words are found',async()=>{
  await blank();const c=await open('hexa'),dialog=$('dialog'),wrong=[],labels={};
  for(const tab of dialog.querySelectorAll('.hexaTab')){
   tab.click();
   for(const cell of dialog.querySelectorAll('[data-param]')){
    const p=hexaParams[cell.dataset.param],control=cell.querySelector('[role=slider],select,button'),shown=cell.querySelector('.caps')?.textContent??control.textContent;
    labels[cell.dataset.param]=shown;
    if(shown!==p.label||!control.title.startsWith(p.full+' •'))wrong.push(cell.dataset.param+' '+shown+' '+control.title.slice(0,40));
   }
  }
  const expected={uniPitch:'Detune',uniEnv:'Variation',uniOsc:'Merge voices',op1Sh:'Morph',op1Sn:'Fold',op1Phs:'Start phase',porta:'Glide',portaTime:'Glide time',f1Cut:'Cutoff',f1Res:'Resonance',
   f1CutEnv:'Cutoff env.',f1ResEnv:'Res. env.',fxOrd:'Layers',fxDp:'Depth',fxSp:'Speed',fxDl:'Delay',fxSr:'Spread',fxCr:'Cross',fxVl:'Volume'};
  for(const [key,label] of Object.entries(expected))if(labels[key]!==label)wrong.push(key+' is '+labels[key]);
  const shouting=Object.entries(labels).filter(([,label])=>/^[A-Z.]{2,}$/.test(label)&&label!=='LFO');
  assert(!wrong.length&&!shouting.length&&Object.keys(labels).length>120,wrong.concat(shouting).slice(0,8).join(' | ')+' of '+Object.keys(labels).length);
  // Columns send, rows receive, as in the engine: operator 2 into operator 1 is fm[1].
  const cell=dialog.querySelector('[data-cell="fm:0:1"] [role=slider]');assert(cell.title.startsWith('FM from Op 2 into Op 1 •'),cell.title);
  // A zero is not shown until its knob has the keyboard or the pointer. It can be typed over at any time.
  const zero=cell.closest('.control').querySelector('output'),ink=()=>getComputedStyle(zero).color;
  assert(zero.textContent==='0%'&&/, 0\)$/.test(ink()),'a zero shows at rest '+ink());cell.focus();
  // A window without the system's focus, as Firefox has here, never matches :focus.
  if(document.hasFocus())assert(!/, 0\)$/.test(ink()),'a zero stays hidden '+ink());
  document.activeElement.blur();zero.click();assert(zero.contains(document.activeElement),'a zero cannot be typed over');document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  cell.wheelSpec.update(.25);assert(c.fm[1]===.25&&c.fm[6]===0,'fm '+c.fm.slice(0,8));
  assert(dialog.querySelector('.matrixFrom').textContent==='From'&&dialog.querySelector('.matrixInto').textContent==='Into'&&!dialog.querySelector('.later,.matrixLater,.hexaTab:disabled'),'headings or grey parts');
  dialog.close();
  for(const word of ['porta','svf','strings','six operator','glide']){
   $('add').click();const box=$('content').querySelector('.fxSearch');box.value=word;box.dispatchEvent(new Event('input',{bubbles:true}));
   const found=[...$('content').querySelectorAll('[data-plugin]')].filter(b=>b.checkVisibility()).map(b=>b.dataset.plugin);
   if(word!=='glide')assert(found.includes('hexa'),'"'+word+'" finds '+found);$('dialog').close();
  }
 });
 await test('Phase 27.5 · labels of Triple Osc, Drum pads and Finisher, and the same saved values',async()=>{
  await blank();const c=await open('tripleOsc');
  Object.assign(c,{o2Level:.35,o3Level:.25});$('dialog').editor.refresh();
  const bar=document.querySelector('.mixBar'),part=[...bar.querySelectorAll('.mixShares span')],shares=tripleMix(c),sum=shares.reduce((a,b)=>a+b);
  part.forEach((n,i)=>assert(Math.abs(n.getBoundingClientRect().width/bar.querySelector('.mixShares').getBoundingClientRect().width-shares[i]/sum)<.01,'share '+(i+1)+' is drawn wrong'));
  assert(bar.title.includes('Gets what 2 and 3 leave')&&!$('content').textContent.includes('Gets what')&&bar.textContent.includes('1: '+Math.round(shares[0]/sum*100)+'%'),bar.title);
  $('dialog').close();
  await addPads();const panel=$('padPanel'),choke=[...panel.querySelectorAll('.box')].find(b=>b.getAttribute('aria-label')==='Choke group');
  assert([...choke.querySelectorAll('.caps')].map(n=>n.textContent).join()==='Cut,By'&&choke.querySelector('[data-param=cut]')&&choke.querySelector('[data-param=by]'),'Choke group');closePads();
  mixerVisible(true);selectStrip(3);putEffect(3,0,'finisher');mixView.slot=0;renderInspector();
  const modes=[...$('mixDetail').querySelectorAll('[role=radio]')];assert(modes.map(b=>b.textContent).join()==='Clean,Warm,Loud,Bright','modes '+modes.map(b=>b.textContent));
  for(const [i,saved] of ['A','B','C','D'].entries()){modes[(i+1)%4].click();modes[i].click();assert(Project.mixer.find(s=>s.id===3).slots[0].values.mode===saved,modes[i].textContent+' is not saved as '+saved);}
  assert(effectTypes.finisher.params.mode.options.join()==='A,B,C,D','the saved options changed');
 });
 await test('Phase 27.5 · a point follows the pointer in a window that is shown smaller',async()=>{
  await blank();const dialog=$('dialog'),results={};
  // The same drag, in parts of the picture, has to give the same values at both sizes.
  async function both(name,start,view,from,to,read){
   const out=[];
   for(const fit of [1,.7]){
    await start();dialog.style.setProperty('--fit',fit);dialog.editor.refresh();await nap(60);
    const node=view(),ratio=node.getBoundingClientRect().width/node.offsetWidth;assert(Math.abs(ratio-fit)<.02,name+' is shown at '+ratio);
    const before=read().slice();await pull(node,from,to);out.push(read().slice());
    assert(out.at(-1).some((v,k)=>Math.abs(v-before[k])>.02),name+' did not move at '+fit+' '+before);dialog.close();await nap(10);
   }
   results[name]=out;const span=Math.max(...out.flat().map(Math.abs));
   assert(out[0].every((v,k)=>Math.abs(v-out[1][k])<=.02*span),name+' '+JSON.stringify(out));
  }
  let c;
  await both('articulation',async()=>{c=await open('hexa');for(const q of ['[data-tab=op1]','[data-target=Vol]','[data-source=env]'])dialog.querySelector(q).click();},()=>dialog.querySelector('.artView'),[.437,.24],[.6,.6],()=>c.op1ArtVol.env.t.concat(c.op1ArtVol.env.y??[]));
  await both('volume envelope',async()=>{c=await open('tripleOsc');Object.assign(c,{envelopeOn:'On',decay:.5});dialog.querySelector('.channelSettingsButton').click();await nap(20);},()=>dialog.querySelector('.envelopeView canvas'),[.5,.4],[.6,.7],()=>[c.decay,c.sustain]);
  await both('sample end',async()=>{await installSample(library.item('factory:1:thump'));c=Project.channels.at(-1);if(!dialog.open)settings(c);await nap(40);},()=>$('waveEditor'),[.9,.2],[.6,.2],()=>[c.end]);
  log('Phase 27.5 the same drag at 100% and at 70%',JSON.stringify(results));
 });
 await test('Phase 28.2 · a Sampler that opens in the moment another window closes keeps its keys and its footer',async()=>{
  await blank();const dialog=$('dialog');await installSample(library.item('factory:1:thump'));const c=Project.channels.at(-1);
  for(const before of ['the same window','the list of sounds']){
   if(before==='the same window'){if(!dialog.open)settings(c);}else{dialog.close();await nap(60);showPicker();}
   dialog.close();settings(c);await nap(80);
   const text=[...dialog.querySelectorAll('#dialogFoot *')].find(n=>/ at C5, /.test(n.textContent)&&!n.children.length),r=text.getBoundingClientRect();
   const hit=document.elementFromPoint(r.left+r.width*.1,r.top+r.height/2);assert(text.contains(hit),'after '+before+' '+(hit.className||hit.tagName)+' lies on the footer');
   const heard=()=>[...engine.voices].filter(v=>v.channel===c&&!v.cancelled).length,was=heard();
   dialog.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyA',key:'a',bubbles:true}));const now=heard();dialog.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyA',key:'a',bubbles:true}));
   assert(now===was+1,'after '+before+' the A key plays '+(now-was)+' sounds');
  }
  dialog.close();await calm(40);assert(!dialog.open&&!dialog.classList.contains('sampling')&&!dialog.dataset.window,'the closed window keeps '+dialog.className);
 });
 await test('Phase 27.5 · a window opened right after another keeps its frame, and a plain window has none',async()=>{
  await blank();const dialog=$('dialog');
  await open('fmDuo');dialog.close();addChannel('hexa');settings(Project.channels.at(-1));await calm(60);
  assert(dialog.open&&dialog.dataset.window==='hexa'&&Math.round(dialog.offsetWidth)===Math.round(windows.hexa[0]*Number(dialog.style.getPropertyValue('--fit'))),'the frame is '+dialog.dataset.window+' '+dialog.offsetWidth);
  dialog.close();$('help').click();await calm(40);
  assert(dialog.open&&!dialog.classList.contains('plugin')&&dialog.offsetWidth<700&&getComputedStyle(dialog.querySelector('.logo')).display==='none','Help looks like a plugin');dialog.close();
 });
}
