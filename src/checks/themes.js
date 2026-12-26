// Phase 27.9: all themes, eight since 1.1. One walk through every screen, dialog and plugin
// window of the shipped page, in a frame, reads each of them in every theme.
import {firstPicture,firstVisitor} from './shipped-page.js';
import {Project,createProject,makeChannel,makeFx,patternClip,toDocument} from '../core/project.js';
import {channelColors,colors,contrast,themeCss,themeNames,themes,useTheme} from '../theme.js';
import {parameter} from '../ui/controls.js';
import {pct} from '../ui/dom.js';
import {panText} from '../ui/rack.js';
import {engine} from '../engine/audio-engine.js';
import {currentTheme,readTheme,setTheme} from '../ui/themes.js';
import {musicalSnapshot} from '../core/history.js';
import {audit} from './audit.js';
import {makeLink} from '../core/song-link.js';
import {projectDocument} from '../ui/projects.js';
import {armCapture} from './live-capture.js';
import {songMaker} from './wrong-sound.js';

const first=themeNames[0],last=themeNames.at(-1),key='clankerstudio.dock.theme',sizes=[[1366,768],[1920,1080]];
const rgb=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
// The colours that only one of two themes has.
const only=(a,b)=>{const other=new Set([...Object.values(themes[b]),...Object.values(channelColors)].map(c=>c.slice(0,7).toUpperCase()));return [...new Set(Object.values(themes[a]).map(c=>c.slice(0,7).toUpperCase()))].filter(c=>!other.has(c));};

export async function themeChecks({test,assert,nap,until,log,loadDocument}){
 let frame=null,back=null,errors=[];
 const doc=()=>frame.contentDocument,view=()=>frame.contentWindow,at=id=>doc().getElementById(id),q=(text,root=doc())=>root.querySelector(text);
 const frames=()=>new Promise(ok=>view().requestAnimationFrame(()=>view().requestAnimationFrame(ok)));
 const wait=(what,label)=>until(what,label+' in the frame',8000).catch(error=>{throw Error(error.message+' · '+at('toast')?.textContent);});
 async function open(size=sizes[0]){
  back??=await firstVisitor();frame=document.createElement('iframe');frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;visibility:visible;width:'+size[0]+'px;height:'+size[1]+'px';
  frame.src='index.html';document.body.append(frame);await ready();
 }
 async function ready(){
  await wait(()=>doc()?.getElementById('rows')?.children.length&&firstPicture(doc()),'the app');
  view().addEventListener('error',e=>errors.push(e.message));at('start').click();await wait(()=>at('overlay').hidden,'audio');await doc().fonts.ready;
 }
 const close=async()=>{frame?.remove();frame=null;await back?.();back=null;for(const k of ['clankerstudio.dock',key,'ClankerStudio.padsAdvanced'])localStorage.removeItem(k);};
 const button=(text,root=at('dialog'))=>{const b=[...root.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(text)&&!b.hidden);if(!b)throw Error('no button '+text+' in '+root.textContent.slice(0,80));return b;};
 const leave=async()=>{at('menu').hidden=true;for(let i=0;i<3&&at('dialog').open;i++){at('closeDialog').click();await frames();}};
 const right=(node,more={})=>{const r=node.getBoundingClientRect();node.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+8,clientY:r.top+8,...more}));};
 const menu=async(text,opened)=>{await opened();await frames();button(text,at('menu')).click();await frames();};
 const row=i=>at('rows').children[i],click=async id=>{await leave();at(id).click();await frames();return 'dialog';};
 // A switch for each. Taken from the list in Panel layout, they go on working when it is closed.
 async function switches(){
  at('layoutSwitch').click();const list=Object.fromEntries([...at('content').querySelectorAll('input[name=theme]')].map(n=>[n.value,n.onchange]));await leave();return list;
 }
 async function split(one,two){
  await leave();at('layoutSwitch').click();const [mode,a,b]=at('content').querySelectorAll('select');
  mode.value=two?'rows':'single';mode.onchange();a.value=one;if(two)b.value=two;at('dialogFoot').lastChild.click();await frames();
 }
 async function load(text){
  const files=new DataTransfer();files.items.add(new File([text],'song.json',{type:'application/json'}));
  at('loadProjectFile').files=files.files;at('loadProjectFile').dispatchEvent(new Event('change'));
 }
 const add=async id=>{await leave();at('add').click();q('[data-plugin="'+id+'"]',at('content')).click();await frames();return 'dialog';};
 const tab=name=>async()=>{q('.hexaTab[data-tab='+name+']').click();await frames();return 'dialog';};
 // A song with one of everything that opening has to report.
 function troubled(){
  const p=createProject(false),lost=makeChannel('kick'),sampler=makeChannel('sampler');
  Object.assign(lost,{type:'elsewhere',pluginId:'another.synth',pluginVersion:2,name:'Elsewhere'});Object.assign(sampler,{name:'Lost sound',sampleId:'not here',zones:[],start:0,end:1,loopStart:0,loopEnd:1});
  for(const c of [lost,sampler]){p.channels.push(c);for(const pat of p.patterns){pat.notes[c.id]=[];pat.tracks[c.id]=structuredClone(pat.tracks[p.channels[0].id]);}}
  p.channels[0].swell=1;p.channels[2].macros=[{id:77001,name:'Sweep',value:.5,mappings:[]}];
  const audio=(id,track,start,more)=>({id,type:'audio',track,start,offset:0,length:.4,sampleId:'factory:1:thump',name:'Thump',syncTempo:false,sourceBpm:122,...more});
  p.playlist.clips=[patternClip(p.patterns[0],0,0),audio(78001,1,0),audio(78002,2,5,{follow:78001}),
   {id:78003,type:'automation',track:3,start:0,length:16,target:{kind:'channel',id:p.channels[0].id,pluginId:p.channels[0].pluginId,key:'nothing'},points:[{step:0,value:0,curve:'linear'},{step:16,value:1,curve:'linear'}]},
   {id:78004,type:'automation',track:4,start:0,length:16,target:{kind:'strip',id:0,key:'volume'},points:[{step:0,value:.2,curve:'linear'},{step:16,value:.6,curve:'linear'}]}];
  const doc=toDocument(p,'Troubled',[{id:'factory:1:thump',name:'Thump',author:'',source:'',licence:'CC0',tags:[],rootNote:null},{id:'not here',name:'Not here',author:'',source:'',licence:'unknown',tags:[],rootNote:null}]);
  doc.project.mixer[4].slots[0]=makeFx('reverb');doc.project.mixer[5].slots[0]={...makeFx('delay'),id:doc.project.mixer[4].slots[0].id};
  return JSON.stringify(doc);
 }
 // The strip with the name on the first clip of a track. An audit of the page cannot
 // see into a picture, so this reads the back and the clearest part of the letters.
 const muted='Timeline, a muted track';
 function clipName(track){
  const c=at('plCanvas'),r=c.getBoundingClientRect(),scale=c.width/r.width,top=at('trackTitles').children[track].getBoundingClientRect().top-r.top+3;
  const d=c.getContext('2d').getImageData(Math.round(5*scale),Math.round((top+3)*scale),Math.round(70*scale),Math.round(12*scale)).data,seen=new Map();
  for(let i=0;i<d.length;i+=4){const color='#'+[d[i],d[i+1],d[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');seen.set(color,(seen.get(color)??0)+1);}
  const back=[...seen].sort((a,b)=>b[1]-a[1])[0][0];return {back,ratio:Math.max(...[...seen.keys()].map(k=>contrast(k,back)))};
 }
 const clipAt=async(track,type)=>{
  const c=at('plCanvas'),r=c.getBoundingClientRect(),y=at('trackTitles').children[track].getBoundingClientRect().top+20;
  c.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,clientX:r.left+12,clientY:y}));await frames();
 };
 // Every place, in the order in which one leads to the next. Each says what to read.
 const places={
  'Beat Grid, a channel muted':async()=>{await split('rack');q('.mute',row(1)).click();await frames();return 'studio';},
  'Synth sounds in the Browser':async()=>{const f=at('folderView');f.value='synths';f.dispatchEvent(new Event('change'));await frames();return 'studio';},
  'split view':async()=>{await split('rack','roll');return 'studio';},
  'live keys':async()=>{at('viewLive').click();await frames();return 'studio';},
  Timeline:async()=>{at('viewLive').click();await split('arrange');return 'studio';},
  [muted]:async()=>{at('trackTitles').querySelector('[title^="Mute "]').click();await frames();return 'studio';},
  Mixer:async()=>{at('trackTitles').querySelector('[title^="Mute "]').click();await split('mixer');return 'studio';},
  'Panel layout':()=>click('layoutSwitch'),
  'New Project':()=>click('newProject'),
  'Open Project':()=>click('openProject'),
  Projects:()=>click('projects'),
  Export:()=>click('exportNow'),
  'Copy link':async()=>{await click('copyLink');await wait(()=>!button('Copy link',at('dialogFoot')).disabled,'the link');return 'dialog';},
  'A song in a link':async()=>{await leave();const link=await makeLink(toDocument(createProject(true),'From a friend',[]));view().location.hash=link.slice(link.indexOf('#'));await wait(()=>at('dialogTitle').textContent==='A song in a link'&&at('dialog').open,'the offer');return 'dialog';},
  Help:()=>click('help'),
  'Report a problem':async()=>{await click('help');button('Report a problem').click();await frames();return 'dialog';},
  'the text of a report':async()=>{await click('help');button('Report a problem').click();await frames();q('.problemWindow summary').click();await frames();return 'dialog';},
  'Playback status':()=>click('limiter'),
  'the channel list':()=>click('add'),
  'the menu of a channel':async()=>{await leave();await split('rack');right(q('.left',row(6)));await frames();return 'menu';},
  'Rename channel':async()=>{button('Rename',at('menu')).click();await frames();return 'dialog';},
  'Macro knobs':async()=>{await leave();await menu('Macro knobs',()=>right(q('.left',row(6))));button('Add macro').click();await frames();const more=[...at('dialog').querySelectorAll('.macroCard button')].find(b=>/^Add/.test(b.textContent.trim()));more?.click();await frames();return 'dialog';},
  'Change color':async()=>{await leave();await menu('Change color',()=>right(q('.left',row(6))));return 'dialog';},
  'FX of a channel':async()=>{await leave();const b=q('[title*="FX"]',row(8))??q('[title*="ffect"]',row(8));b?.click();await frames();return at('dialog').open?'dialog':'studio';},
  'Steps and notes':async()=>{await leave();await split('rack');await menu('Convert steps',()=>right(q('.left',row(0))));if(!at('dialog').open)at('undo')?.click();return at('dialog').open?'dialog':'rack';},
  'the pattern menu':async()=>{await leave();at('patterns').click();await frames();return 'menu';},
  'Song order':async()=>{button('Edit song order',at('menu')).click();await frames();return 'dialog';},
  'Pattern color':async()=>{await leave();await menu('Recolor',()=>at('patterns').click());return 'dialog';},
  'Delete pattern':async()=>{await leave();await menu('Delete pattern',()=>at('patterns').click());return 'dialog';},
  Plugins:async()=>{await leave();await menu('Plugins',()=>at('libraryMenu').click());return 'dialog';},
  'New sample folder':async()=>{await leave();await menu('New sample folder',()=>at('libraryMenu').click());return 'dialog';},
  'Sample details':async()=>{await leave();await menu('Sound details',async()=>{at('soundsTab').click();await frames();right(q('.sampleItem'));});return 'dialog';},
  'Studio EQ':async()=>{await leave();await split('mixer');at('mixStrip9').querySelector('.trackLabel').click();await frames();if(q('#mixDetail .mixHeader strong').textContent!=='Insert 09')throw Error('another strip is selected');q('#mixDetail .fxName.empty').click();q('[data-plugin=eq7]',at('content')).click();
   // The audio thread sends the curve. A picture that comes after the first reading has other smooth edges.
   await wait(()=>{const c=at('eqCurve');return c&&(c.width!==300||c.height!==150);},'the curve');await frames();return 'mixDetail';},
  Automation:async()=>{await leave();const knob=q('#mixDetail .fxPanel .knob');right(knob);await frames();button('Create automation',at('menu')).click();await frames();
   // The new clip lies on the lowest track in use. A double-click on an empty track does nothing.
   const end=at('plCanvas').getBoundingClientRect().bottom;for(let i=at('trackTitles').children.length-1;i>=0&&!at('dialog').open;i--)if(at('trackTitles').children[i].getBoundingClientRect().bottom<end)await clipAt(i,'dblclick');return 'dialog';},
  'Timeline track':async()=>{await leave();right(at('trackTitles').children[0]);await frames();return 'dialog';},
  'Rename strip':async()=>{await leave();await split('mixer');await menu('Rename strip',()=>right(at('mixStrip3')));return 'dialog';},
  'Hexa Synth':()=>add('hexa'),'Hexa Synth, operator 1':tab('op1'),'Hexa Synth, filter':tab('f1'),'Hexa Synth, chorus':tab('fx'),'Wave Synth':()=>add('wave'),
  'Triple Osc':()=>add('tripleOsc'),
  'Channel settings':async()=>{q('.channelSettingsButton').click();await frames();return 'dialog';},
  'FM Duo':()=>add('fmDuo'),'Advanced Synth':()=>add('synth'),Kick:()=>add('kick'),'808 Bass':()=>add('bass'),Layer:()=>add('layer'),
  'Choose a sample':async()=>{const id=await add('sampler');await nap(200);return id;},
  Sampler:async()=>{[...doc().querySelectorAll('#samplePicker .pick')].at(2).click();await wait(()=>q('#dialog .waveBox'),'the Sampler');q('.zones').open=true;await frames();button('Add zone').click();await frames();return 'dialog';},
  'Drum pads':async()=>{await leave();await split('rack');at('add').click();q('[data-plugin=drumPads]',at('content')).click();await wait(()=>at('padPanel'),'the pads');at('padPanel').querySelector('.padAdvanced').open=true;await wait(()=>at('padPanel').dataset.window==='padsOpen','Advanced');await wait(()=>!q('.pad.hit'),'the end of the first hit');await frames();return 'padPanel';},
  'Unsaved changes':async()=>{at('padPanel').querySelector('[title^="Close"]').click();at('projects').click();await frames();await load(troubled());await wait(()=>at('dialogTitle').textContent==='Unsaved changes','the question');return 'dialog';},
  'what opening reports':async()=>{button('Discard').click();await wait(()=>/no longer join/.test(at('content').textContent),'the report');return 'dialog';},
  'Check sounds':async()=>{await leave();at('projects').click();await wait(()=>[...at('content').querySelectorAll('button')].some(b=>b.textContent==='Check sounds'),'Projects');button('Check sounds').click();await frames();return 'dialog';},
  'Missing instrument':async()=>{await leave();await split('rack');await menu('Instrument settings',()=>right(q('.left',row(9))));return 'dialog';},
  'missing parts':async()=>{await leave();return 'studio';},
  'Clip tempo':async()=>{await split('arrange');await clipAt(1,'dblclick');return 'dialog';},
  'Note properties':async()=>{
   await leave();await split('roll');await frames();const c=at('pianoCanvas'),r=c.getBoundingClientRect(),point=(type,x,y,more)=>c.dispatchEvent(new (type.startsWith('pointer')?PointerEvent:MouseEvent)(type,{bubbles:true,cancelable:true,clientX:r.left+x,clientY:r.top+y,button:0,buttons:type==='pointerdown'?1:0,pointerId:1,...more}));
   c.setPointerCapture=()=>{};point('pointerdown',r.width/2,r.height/2);view().dispatchEvent(new PointerEvent('pointerup',{pointerId:1,clientX:r.left+r.width/2,clientY:r.top+r.height/2}));c.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1,clientX:r.left+r.width/2,clientY:r.top+r.height/2}));await frames();
   if(at('dialog').open)return 'dialog';point('dblclick',r.width/2+2,r.height/2);await frames();return 'dialog';}
 };
 // Meters fall and scopes move, so no two pictures of them are equal.
 const moving='#scope,#spectrum,#meters,[id^=mixStrip] canvas,.waveBox canvas:last-child';
 const pictures=()=>[...doc().querySelectorAll('canvas')].filter(c=>c.getClientRects().length&&c.width>4&&c.height>4);
 const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
 const same=(a,b)=>a.length===b.length&&!new Uint32Array(a.buffer).some((v,i)=>v!==b32(b)[i]),b32=b=>words.get(b)??words.set(b,new Uint32Array(b.buffer)).get(b),words=new WeakMap();
 const named=c=>c.id||c.className||c.parentElement.className+' '+(c.closest('[id]')?.id??'');
 // How many pixels have one of these colours exactly.
 function count(data,list){
  const wanted=new Set(list.map(c=>{const [r,g,b]=rgb(c);return r<<16|g<<8|b;}));let n=0;
  for(let i=0;i<data.length;i+=4)if(data[i+3]===255&&wanted.has(data[i]<<16|data[i+1]<<8|data[i+2]))n++;return n;
 }
 // The colours of the page itself, also those that a script wrote into an element.
 function worn(list){
  const wanted=new RegExp(list.flatMap(c=>['\\('+rgb(c).join(', ')+'[,)]',encodeURIComponent(c)]).join('|')),found=new Set();
  // The logo keeps its own colours, and the theme list shows those of all themes.
  for(const n of [doc().documentElement,...doc().body.querySelectorAll('*')].filter(n=>!n.closest('.logo,.themeChips')))for(const pseudo of n.getClientRects().length?[null,'::before','::after']:[]){
   const s=view().getComputedStyle(n,pseudo);if(pseudo&&s.content==='none')continue;
   for(const part of ['color','backgroundColor','borderTopColor','borderBottomColor','outlineColor','fill','stroke','backgroundImage','boxShadow']){const hit=wanted.exec(s[part]);if(hit)found.add((n.id||n.className.baseVal||String(n.className)||n.tagName)+' '+part+' '+hit[0]);}
  }
  return [...found];
 }
 // What a mouse can press and the keyboard cannot get to.
 function mouseOnly(root){
  const pressed=n=>['onclick','onpointerdown','onmousedown','ondblclick'].some(k=>n[k]),reach=n=>n.tabIndex>=0&&!n.closest('[inert]');
  const found=new Set();
  for(const n of root.querySelectorAll('*')){
   if(!n.getClientRects().length||view().getComputedStyle(n).visibility==='hidden'||n.disabled||n.closest('label'))continue;
   if(!pressed(n)&&!n.matches('button,input,select,textarea,summary,[role=button],[role=slider]'))continue;
   // A number is typed with Enter on its knob, the tempo in its field. Arrow keys move between shapes. README names what
   // only a mouse can draw or resize.
   if(/^Click to type /.test(n.title)||n.id==='bpmLabel'||n.matches('canvas,.resize')||/^Drag to resize/.test(n.title)||n.matches('button')&&n.parentElement.querySelector('[tabindex="0"]'))continue;
   if(reach(n)||n.querySelector('button,input,select,[tabindex="0"]'))continue;
   found.add('only the mouse gets to '+(n.title||n.getAttribute('aria-label')||n.id||n.className||n.tagName));
  }
  return [...found];
 }
 // One walk serves two checks: what cannot be read, and what a switch leaves behind.
 const walks=new Map(),walk=size=>walks.get(size)??walks.set(size,go(size)).get(size);
 async function go(size){
  const wrong=[],left=[],mine=only(first,last),theirs=only(last,first);let seen=0,drawn=0,equal=0;const sounding={};errors=[];
  await close();
  {
   await open(size);
   try{
    const still=doc().createElement('style');still.textContent='*,:before,:after{transition:none!important;animation:none!important}';doc().head.append(still);
    const pick=await switches();
    for(const [name,go] of Object.entries(places)){
     let root;try{root=at(await go());await frames();}catch(error){throw Error(name+' at '+size+': '+error.message);}
     if(root.id==='dialog'&&!root.open||root.hidden||!root.getClientRects().length){wrong.push(name+' did not open');continue;}
     // A canvas that is read is drawn a little differently from then on, so the first picture is one after a reading.
     const kept=[];if(size===sizes[0]){for(const c of pictures())for(let i=0;i<3;i++)pixels(c);pick[first]();await frames();for(const c of pictures())kept.push([c,pixels(c)]);await frames();}
     const calm=kept.filter(([c,data])=>!c.matches(moving)&&c.isConnected&&same(pixels(c),data));
     for(const theme of themeNames){
      pick[theme]();useTheme(theme);seen++;
      for(const x of audit(root,{geometry:theme===first||theme==='Studio'}))wrong.push(theme+' '+size.join(' × ')+' '+name+': '+x);
      if(name==='Timeline'||name===muted){
       await frames();const now=clipName(0);if(now.ratio<4.5)wrong.push(theme+' '+name+': the name of a clip has '+now.ratio.toFixed(1)+' on '+now.back);
       if(name==='Timeline')sounding[theme]=now.back;else if(!(contrast(now.back,sounding[theme])>=2))wrong.push(theme+': a muted clip looks like one that sounds, '+now.back+' and '+sounding[theme]);
      }
      if(theme===last&&kept.length){
       await frames();
       for(const [c] of kept)if(c.isConnected){drawn++;const n=count(pixels(c),mine);if(n>c.width*c.height/500+20)left.push(name+': '+named(c)+' keeps '+n+' px of '+first);}
       for(const x of worn(mine))left.push(name+': '+x+' in '+last);
      }
     }
     pick[first]();useTheme(first);
     if(!kept.length)continue;
     await frames();
     for(const [c] of kept)if(c.isConnected){const n=count(pixels(c),theirs);if(n>4)left.push(name+': '+named(c)+' keeps '+n+' px of '+last);}
     // Drawn again, a picture is the one it was when the page had never had another theme.
     for(const [c,data] of calm)if(c.isConnected){equal++;const now=pixels(c);if(!same(now,data)){let n=0,at=-1;for(let i=0;i<data.length;i++)if(now[i]!==data[i]){n++;if(at<0)at=i&~3;}left.push(name+': '+named(c)+' is another picture than before, '+n+' values, first at '+[at/4%c.width,Math.floor(at/4/c.width)]+' '+data.slice(at,at+4)+' → '+now.slice(at,at+4));}}
     for(const x of worn(theirs))left.push(name+': '+x+' in '+first);
    }
   }finally{useTheme(currentTheme());await close();}
  }
  return {wrong,left,seen,drawn,equal};
 }
 const readable=async size=>{
  const {wrong,seen}=await walk(size);log('Phase 27.9 places read in a theme',seen);
  assert(!errors.length,'errors: '+errors);assert(seen>=Object.keys(places).length*themeNames.length&&!wrong.length,seen+' looks, '+wrong.length+' findings: '+[...new Set(wrong)].slice(0,25).join(' | '));
 };
 await test('Phase 27.9 · every screen, dialog and plugin window can be read in all themes at 1366 × 768',()=>readable(sizes[0]));
 await test('Phase 27.9 · every screen, dialog and plugin window can be read in all themes at 1920 × 1080',()=>readable(sizes[1]));
 for(const size of [[1366,640],[1093,614]])await test('Phase 28.3 · Q5 on a small screen of '+size.join(' × ')+' nothing is cut off or covered, and the keyboard gets everywhere',async()=>{
  const wrong=[];await close();await open(size);
  try{
   const still=doc().createElement('style');still.textContent='*,:before,:after{transition:none!important;animation:none!important}';doc().head.append(still);useTheme(first);
   for(const [name,go] of Object.entries(places)){
    let root;try{root=at(await go());await wait(()=>!at('dialog').inert,'the window');await frames();}catch(error){throw Error(name+' at '+size+': '+error.message);}
    for(const x of [...audit(root,{geometry:true}),...mouseOnly(root)])wrong.push(name+': '+x);
   }
  }finally{await close();useTheme(first);}
  assert(!wrong.length,wrong.length+' · '+[...new Set(wrong.map(x=>x.replace(/^.*?: /,'')))].join(' | '));
 });
 await test('Phase 27.9 · after a switch from the last theme to Black Cherry no colour of the theme before is left, on canvases either',async()=>{
  const {left,drawn,equal}=await walk(sizes[0]);log('Phase 27.9 pictures looked at, pictures equal to the first one',drawn,equal);
  assert(drawn>60&&equal>40&&!left.length,drawn+' pictures, '+equal+' compared, '+left.length+' findings: '+[...new Set(left)].slice(0,25).join(' | '));
 });
 // Every colour of the page and every picture, place by place. `start` is the theme the page opens with.
 async function record(start,theme){
  const seen=new Map();await close();localStorage.setItem(key,start);await open();
  try{
   const pick=await switches();
   for(const [name,go] of Object.entries(places)){
    await go();await frames();if(start!==theme)pick[start]();
    for(const c of pictures())for(let i=0;i<3;i++)pixels(c);
    pick[theme]();await frames();
    const page=[...doc().body.querySelectorAll('*')].filter(n=>n.getClientRects().length&&!n.closest('#toast')).map(n=>{const s=view().getComputedStyle(n);return [(n.id||n.className.baseVal||String(n.className)||n.tagName).replace(/\d+/,''),s.color,s.backgroundColor,s.borderTopColor,s.fill,s.getPropertyValue('--accent'),s.getPropertyValue('--c')].join(' ');});
    seen.set(name,{page,drawn:pictures().filter(c=>!c.matches('#scope,#spectrum,#meters')).map(c=>[named(c)||'canvas',c.width+'×'+c.height,pixels(c)])});
   }
  }finally{await close();}
  return seen;
 }
 await test('Phase 27.9 · a page that switched to Lime Soda looks exactly like one that started in it',async()=>{
  const theme='Lime Soda',fresh=await record(theme,theme),other=await record(first,theme),wrong=[];let count=0;
  for(const [name,{page,drawn}] of fresh){
   const now=other.get(name),odd=page.findIndex((x,i)=>x!==now.page[i]);if(odd>=0)wrong.push(name+': '+now.page[odd]+' instead of '+page[odd]);
   for(const [i,[what,size,data]] of drawn.entries()){
    count++;const it=now.drawn[i];if(!it||it[1]!==size){wrong.push(name+': '+what+' has another size');continue;}
    // Smooth edges may come out a little lighter or darker when a picture was kept from before.
    let far=0,off=0;if(!same(it[2],data))for(let k=0;k<data.length;k++){const d=Math.abs(data[k]-it[2][k]);if(d>1)off++;if(d>24)far++;}
    if(far>data.length/300||off>data.length/100)wrong.push(name+': '+what+' differs in '+off+' of '+data.length+' values, '+far+' by much');}
  }
  log('Phase 27.9 pictures compared with a page that started in the theme',count);
  assert(count>500&&!wrong.length,count+' pictures, '+wrong.length+' differ: '+[...new Set(wrong)].slice(0,20).join(' | '));
 });
 await test('Phase 27.9 · the theme list works by keyboard and at once, survives a reload and never touches the song',async()=>{
  await close();await open();
  const html=()=>doc().documentElement,back=()=>view().getComputedStyle(doc().body).backgroundColor,tone=name=>'rgb('+rgb(themes[name].night).join(', ')+')';
  try{
   assert(html().dataset.theme===first&&back()===tone(first)&&localStorage.getItem(key)===null,'a new user sees '+html().dataset.theme+' '+back());
   at('layoutSwitch').click();const box=at('content'),list=[...box.querySelectorAll('.themes input')];
   assert(list.map(n=>n.value).join()===themeNames.join()&&list.filter(n=>n.checked).map(n=>n.value).join()===first,'the list '+list.map(n=>n.value));
   assert(list.every(n=>n.type==='radio'&&n.name===list[0].name&&n.closest('label').textContent===n.value&&n.closest('label').querySelectorAll('.themeChips i').length>=4),'a line without its name or colours');
   const glow=box.querySelector('input[type=checkbox]').getBoundingClientRect();assert(glow.bottom<=list[0].getBoundingClientRect().top,'the list is not under Glow');
   const unsaved=at('saveNow').className,undo=at('historyCount').textContent;
   list[3].focus();list[3].click();assert(html().dataset.theme===themeNames[3]&&back()===tone(themeNames[3])&&at('dialog').open,'not at once');
   at('closeDialog').click();await frames();assert(html().dataset.theme===themeNames[3]&&localStorage.getItem(key)===themeNames[3],'forgotten when the window closes');
   assert(at('saveNow').className===unsaved&&at('historyCount').textContent===undo,'the song looks changed');
   // A reload: the head of the page sets the theme before there is a body.
   let early=null;const loaded=new Promise(ok=>frame.addEventListener('load',ok,{once:true}));view().location.reload();
   for(const end=performance.now()+15000;performance.now()<end&&early===null;await new Promise(ok=>setTimeout(ok)))try{if(doc()?.body&&doc().readyState==='loading')early=back();}catch{}
   await loaded;await ready();assert(html().dataset.theme===themeNames[3]&&back()===tone(themeNames[3])&&(early===null||early===tone(themeNames[3])),'after a reload '+html().dataset.theme+', first drawn '+early);
   localStorage.setItem(key,'Root Beer');const again=new Promise(ok=>frame.addEventListener('load',ok,{once:true}));view().location.reload();await again;await ready();assert(back()===tone(first)&&q('meta[name=theme-color]').content===themes[first].night,'an unknown name gives '+back());
   assert(!errors.length,'errors '+errors);
  }finally{await close();}
 });
 await test('Clankbox 1.1 · the ring of a Studio knob shows its value, from the middle for Pan, and the other themes keep the can',async()=>{
  // The knobs themselves with the rules of this page, drawn into a picture.
  const rules=[...document.styleSheets].flatMap(s=>[...s.cssRules]).filter(r=>r.selectorText&&/^\.knob(:+after)?$/.test(r.selectorText)).map(r=>r.cssText).join('\n'),scale=4,wrong=[];
  assert((rules.match(/\{/g)??[]).length===2,'the rules of a knob: '+rules);
  async function draw(theme,size,control){
   const text='<svg xmlns="http://www.w3.org/2000/svg" data-theme="'+theme+'" width="'+size*scale+'" height="'+size*scale+'" viewBox="0 0 '+size+' '+size+'"><style><![CDATA['+themeCss()+rules+']]></style><foreignObject width="'+size+'" height="'+size+'"><div xmlns="http://www.w3.org/1999/xhtml" class="knob" style="display:block;'+control.getAttribute('style')+';--size:'+size+'px"></div></foreignObject></svg>';
   const image=new Image();image.src='data:image/svg+xml,'+encodeURIComponent(text);await image.decode();const c=document.createElement('canvas');c.width=c.height=size*scale;const g=c.getContext('2d');g.drawImage(image,0,0);
   // Degrees from the top, and how far out from the centre.
   return (degrees,out)=>{const a=degrees*Math.PI/180,r=size*scale/2;return [...g.getImageData(Math.floor(r+Math.sin(a)*r*out),Math.floor(r-Math.cos(a)*r*out),1,1).data];};
  }
  const near=(got,color)=>got[3]>200&&rgb(color).every((v,i)=>Math.abs(v-got[i])<26);
  const kinds={Pan:[-1,1,panText,[-1,-.5,0,.5,1]],Send:[0,1,pct,[0,.2,.5,1]],Threshold:[-60,0,v=>v+' dB',[-60,-30,0]]};
  for(const size of [22,34,92])for(const [name,[min,max,format,values]] of Object.entries(kinds))for(const value of values){
   const k=parameter({label:name,min,max,get:()=>value,set(){},format}),turn=(value-min)/(max-min)*270-135,from=name==='Pan'?0:-135,what=name+' '+value+' at '+size+' px';
   const studio=await draw('Studio',size,k),can=await draw(first,size,k);
   for(let a=-125;a<=125;a+=10){
    if(Math.min(Math.abs(a-turn),Math.abs(a-from))<4)continue;
    const full=a>Math.min(from,turn)&&a<Math.max(from,turn);if(near(studio(a,.86),themes.Studio.main)!==full)wrong.push(what+': the ring at '+a+'° is '+studio(a,.86));
    if(!near(can(a,.93),themes[first].canEdge))wrong.push(what+': the can has '+can(a,.93)+' at '+a+'°');
   }
   if(studio(180,.86)[3]>60)wrong.push(what+': the ring is closed below');
   if(!near(studio(turn,.42),themes.Studio.text)||near(studio(turn+180,.42),themes.Studio.text))wrong.push(what+': the line does not point there: '+studio(turn,.42));
  }
  assert(!wrong.length,wrong.length+' findings. '+wrong.slice(0,6).join(' | '));
 });
 await test('Phase 27.9 · a theme works when the browser keeps nothing, and is in no song and no Undo step',async()=>{
  const get=Storage.prototype.getItem,put=Storage.prototype.setItem,before=currentTheme(),song=JSON.stringify(projectDocument()),past=Project.history.past.length;
  try{
   Storage.prototype.getItem=Storage.prototype.setItem=()=>{throw new DOMException('no','SecurityError');};
   setTheme('Cola');assert(currentTheme()==='Cola'&&colors.night===themes.Cola.night,'no switch');readTheme();assert(currentTheme()===first&&colors.night===themes[first].night,'starts with '+currentTheme());
  }finally{Storage.prototype.getItem=get;Storage.prototype.setItem=put;}
  setTheme('Tonic',false);assert(JSON.stringify(projectDocument())===song&&Project.history.past.length===past&&!/tonic|cherry/i.test(song),'the song knows the theme');setTheme(before,false);
 });
 await test('Phase 27.9 · ten switches while a song plays move no hit, leave no gap and change nothing in the song',async()=>{
  const chord=[0,3,7].flatMap(k=>[0,8].map(s=>[60+k,s,7]));
  await songMaker(loadDocument)([{type:'kick',steps:[0,2,4,6,8,10,12,14]},{type:'bass',notes:[[36,0,3],[39,8,3]]},{type:'tripleOsc',notes:chord}],{size:16});
  Project.loop=true;engine.sync();const rate=engine.ctx.sampleRate,seconds=2,names=[last,first];
  async function record(during){
   const tap=await armCapture(engine.ctx,engine.mixer.strips[0].output,Math.round(rate*(seconds+.2)));
   try{const data=tap.record();await until(()=>engine.ctx.currentTime>=tap.start-.02,'the recording');engine.play();const begin=Math.round((engine.anchor-tap.start)*rate),done=during();const x=(await data).filter((_,i)=>!(i%2));await done;return x.subarray(begin,begin+Math.round(seconds*rate));}
   finally{engine.halt();tap.close();await nap(300);}
  }
  const song=JSON.stringify(musicalSnapshot()),before=currentTheme();
  const plain=await record(async()=>{});let switched=0;
  const mixed=await record(async()=>{for(;switched<10;switched++){await nap(150);setTheme(names[switched%2],false);}});setTheme(before,false);
  assert(switched===10&&JSON.stringify(musicalSnapshot())===song,'the song changed');
  let loud=0,off=0,at=0;for(let i=0;i<plain.length;i++){loud=Math.max(loud,Math.abs(plain[i]));const d=Math.abs(plain[i]-(mixed[i]??0));if(d>off){off=d;at=i;}}
  log('Phase 27.9 largest difference with ten switches, of a peak of',off.toExponential(1),loud.toFixed(2));
  assert(loud>.1&&off<loud*.01,'differs by '+off.toFixed(4)+' of '+loud.toFixed(2)+' at '+(at/rate).toFixed(3)+' s');
 });
}
