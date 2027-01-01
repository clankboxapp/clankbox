// A short run of index.html, the file that ships. Nothing in it is changed:
// the page is driven through its own buttons, from localhost and as a file.
// It makes a song, saves it, reloads, opens it and exports. test.html then
// exports the same song, and the two WAV files must agree.
// node test/ship.mjs [--browser=chrome,edge,firefox]
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {shownVersion} from '../build.mjs';
import {executable} from './browser.mjs';
import {createProject,makeChannel,newStep,pianoNote,samplerDefaults,toDocument} from '../src/core/project.js';
import {makeLayer,makePad} from '../src/core/pads.js';
import {PADS} from '../src/core/limits.js';
import {sizes} from '../src/theme.js';
import {makeLink} from '../src/core/song-link.js';

// Runs inside the page and touches only what a person could.
export async function drive(job){
 const $=id=>document.getElementById(id),nap=ms=>new Promise(ok=>setTimeout(ok,ms)),errors=[];
 const until=async(test,label)=>{
  for(const end=performance.now()+20000;;await nap(20)){
   const value=await test();if(value)return value;
   if(performance.now()>end)throw Error('Timed out · '+label+' · '+$('toast').textContent);
  }
 };
 const button=(text,box=$('dialog'))=>[...box.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(text)&&!b.disabled);
 const press=async(text,box)=>(await until(()=>button(text,box),'button '+text)).click();
 addEventListener('error',e=>errors.push(e.message));addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 // Without a save dialog the app falls back to a download. Keep its bytes.
 const files=[],make=URL.createObjectURL;window.showSaveFilePicker=undefined;
 URL.createObjectURL=blob=>{files.push(blob);return make.call(URL,blob);};
 HTMLAnchorElement.prototype.click=function(){};
 const result={line:$('startMsg').textContent,tests:!!(window.clankerTest||window.__testResults)};
 // What stands behind the welcome screen as soon as anything does.
 const behind=await until(()=>getComputedStyle($('studio')).visibility==='visible'&&(!job.open||!$('goOn').hidden)&&$('projectName').textContent,'the studio');
 if(!$('overlay').hidden){$('start').click();await until(()=>$('overlay').hidden,'audio');}
 result.first=[behind,$('projectName').textContent,$('song').classList.contains('on')?'Song':'Pattern',$('time').textContent,$('play').classList.contains('on')].join();
 // Someone who comes back is told where the saved songs are.
 if(job.open)result.told=await until(()=>!$('toast').hidden&&$('toast').firstChild?.textContent,'where the saved songs are');
 if(job.make){
  result.told=$('toast').hidden?'':$('toast').textContent;$('newProject').click();await press('Blank Project');await until(()=>!$('dialog').open,'blank project');
  const row=await until(()=>$('rows').querySelector('.row'),'first channel');
  for(const i of [0,4,8,12])row.querySelector('[data-i="'+i+'"]').click();
  for(const plugin of ['tripleOsc','fmDuo']){
   $('add').click();(await until(()=>$('dialog').querySelector('[data-plugin='+plugin+']'),plugin)).click();await nap(200);
   if($('dialog').open)$('closeDialog').click();
   $('rows').lastElementChild.querySelector('[data-i="2"]').click();
  }
  // The first save of a new song asks for its name.
  $('saveNow').click();if($('content').querySelector('input').value!=='Untitled')throw Error('no question for the name');await press('Save');await until(()=>/^Saved .* in this browser/.test($('toast').textContent)&&$('toast').getClientRects().length,'save');
  $('saveFile').click();const song=await until(()=>files.find(f=>f.type.includes('json')),'project file');result.song=await song.text();
 }
 if(job.open){
  $('openProject').click();(await until(()=>$('dialog').querySelector('.fileRow button'),'saved project')).click();
  await until(()=>!$('dialog').open,'open');
 }
 if(job.song)await window.goldenHost.loadDocument(JSON.parse(job.song));
 if(job.diagnostics){
  let text;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{text=t;}}});
  $('projects').click();await press('Report a problem');await press('Copy');text=await until(()=>text,'report');result.version=JSON.parse(text.slice(text.lastIndexOf('--- DATA ---')+12)).Program['Clankbox version'];$('closeDialog').click();
 }
 $('exportNow').click();
 {const range=$('dialog').querySelector('select');range.value='pattern';range.dispatchEvent(new Event('change'));}await press('Export WAV');
 const wav=await until(()=>files.find(f=>f.type.includes('wav')),'WAV');
 const bytes=new Uint8Array(await wav.arrayBuffer());let text='';
 for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));
 result.wav=btoa(text);result.channels=$('rows').children.length;result.errors=errors;
 return JSON.stringify(result);
}

// A song with a recording, an import, a multisample and a pad kit, from the shipped page
// alone: `save` makes it, saves it with its sounds and exports it, `open` opens the file
// in a browser whose data was cleared and exports it again.
export async function carry(job){
 const $=id=>document.getElementById(id),nap=ms=>new Promise(ok=>setTimeout(ok,ms)),files=[],errors=[],make=URL.createObjectURL;
 const until=async(test,label)=>{for(const end=performance.now()+20000;;await nap(20)){const value=await test();if(value)return value;if(performance.now()>end)throw Error('Timed out · '+label+' · '+$('toast').textContent);}};
 addEventListener('error',e=>errors.push(e.message));addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 window.showSaveFilePicker=undefined;URL.createObjectURL=blob=>{files.push(blob);return make.call(URL,blob);};HTMLAnchorElement.prototype.click=function(){};
 const press=async(text,box=$('dialog'))=>(await until(()=>[...box.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(text)),text)).click();
 const text64=async blob=>{const b=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s);};
 const put=(input,...list)=>{const data=new DataTransfer();for(const f of list)data.items.add(f);$(input).files=data.files;$(input).dispatchEvent(new Event('change'));};
 const name=()=>$('projectName').textContent;
 if(!$('overlay').hidden){$('start').click();await until(()=>$('overlay').hidden,'audio');}
 if(job.save){
  const rate=48000,tone=freq=>{const n=rate*.3,v=new DataView(new ArrayBuffer(44+n*2));[...'RIFF'].forEach((c,i)=>v.setUint8(i,c.charCodeAt()));v.setUint32(4,36+n*2,true);[...'WAVEfmt '].forEach((c,i)=>v.setUint8(8+i,c.charCodeAt()));
   v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);[...'data'].forEach((c,i)=>v.setUint8(36+i,c.charCodeAt()));v.setUint32(40,n*2,true);
   for(let i=0;i<n;i++)v.setInt16(44+i*2,12000*Math.sin(2*Math.PI*freq*i/rate)*(1-i/n),true);return v.buffer;};
  const ctx=new AudioContext(),out=ctx.createMediaStreamDestination(),osc=ctx.createOscillator(),chunks=[],rec=new MediaRecorder(out.stream);osc.connect(out);osc.start();
  rec.ondataavailable=e=>chunks.push(e.data);const done=new Promise(ok=>{rec.onstop=ok;});rec.start(100);
  // A busy computer may bring the sound late. A recording without any is only a header of 110 bytes, and Clankbox rightly refuses it.
  await nap(600);await until(()=>chunks.reduce((n,c)=>n+c.size,0)>2000,'sound in the recording');rec.stop();await done;await ctx.close();
  const list=[new File(chunks,'Recording.'+(rec.mimeType.includes('ogg')?'ogg':'webm'),{type:rec.mimeType}),...[220,262,330,392].map(f=>new File([tone(f)],'Tone '+f+'.wav',{type:'audio/wav'}))];
  put('audioFiles',...list);const report=await until(()=>/^5 imported/.test($('toast').textContent)?'5':$('libraryReport')?.textContent,'import');if(report!=='5')throw Error('import · '+report);
  const hash=async f=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
  let doc=job.song;for(const [i,f] of list.entries())doc=doc.replaceAll('@hash'+i+'@',await hash(f)).replaceAll('"@size'+i+'@"',f.size);
  put('loadProjectFile',new File([doc],'x.json'));
 }else put('loadProjectFile',new File([Uint8Array.from(atob(job.file),c=>c.charCodeAt())],'My song.clankbox'));
 await until(()=>name()==='Carried'||[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent==='Discard')?.click(),'the song');
 const result={said:$('dialog').open?$('dialog').textContent:''};if($('dialog').open)$('closeDialog').click();
 if(!job.save){const f=await until(()=>[...$('folderView').options].some(o=>o.text==='Projects')&&$('folderView'),'the folder Projects');f.value=[...f.options].find(o=>o.text==='Projects').value;f.dispatchEvent(new Event('change'));await until(()=>document.querySelector('.sampleName'),'its sounds');}
 result.names=[...document.querySelectorAll('.sampleName')].map(n=>n.textContent).filter(t=>/^(Tone|Recording)/.test(t)).sort();
 if(job.save){
  $('saveFile').click();await press('Song with sounds');await press('Continue',await until(()=>$('licenceReview'),'the review'));
  result.file=await text64(await until(()=>files.find(f=>f.type==='application/octet-stream'),'the song file'));
 }
 $('exportNow').click();{const range=$('dialog').querySelector('select');range.value='pattern';range.dispatchEvent(new Event('change'));}await press('Export WAV');await press('Continue',await until(()=>$('licenceReview'),'the review of the export'));
 result.wav=await text64(await until(()=>files.find(f=>f.type.includes('wav')),'WAV'));result.errors=errors;
 return JSON.stringify(result);
}
// The song for it, written here. The page fills in what it recorded.
function carriedSong(){
 const p=createProject(true),q=p.patterns[0],ids=[0,1,2,3,4].map(i=>String(i).repeat(32));p.tempo=125;
 const add=(c,notes)=>{p.channels.push(c);q.tracks[c.id]=Array.from({length:q.length},()=>newStep());q.notes[c.id]=notes;return c;};
 const sampler=i=>Object.assign(makeChannel('sampler'),samplerDefaults({id:ids[i],name:'Sound '+i,duration:.3}));
 add(sampler(0),[pianoNote(60,0,3)]);add(sampler(1),[pianoNote(60,4,3)]);
 add(sampler(2),[pianoNote(50,8,2),pianoNote(74,10,2)]).zones=[{sampleId:ids[2],low:0,high:59,root:50},{sampleId:ids[3],low:60,high:127,root:72}];
 const pads=makeChannel('drumPads');pads.kit={pads:Array.from({length:PADS},(_,i)=>makePad(i))};pads.kit.pads[0].layers=[makeLayer({id:ids[4],name:'Sound 4'})];
 add(pads,[pianoNote(pads.kit.pads[0].key,12,2)]);
 const samples=ids.map((id,i)=>({id,name:i?'Tone '+i:'Recording',author:'Someone',source:'A shed',licence:'CC-BY',tags:[],rootNote:null,hash:'@hash'+i+'@',size:'@size'+i+'@'}));
 return JSON.stringify(toDocument(p,'Carried',samples));
}
// `emptied` is a second place whose storage holds nothing. The browser then forgets the first one too.
// Your first beat, step by step with the words of Help. Then a browser without a drawing function that Clankbox needs,
// a processor that stops, and the report about both. No request leaves the page.
async function beatAndReport({ruler,track}){
 const $=id=>document.getElementById(id),nap=ms=>new Promise(ok=>setTimeout(ok,ms));
 const until=async(test,label)=>{for(const end=performance.now()+20000;;await nap(20)){const value=await test();if(value)return value;if(performance.now()>end)throw Error('Timed out · '+label+' · '+$('toast').textContent);}};
 const seen=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden',named=(text,box=document)=>[...box.querySelectorAll('button')].find(b=>seen(b)&&!b.disabled&&(b.querySelector('strong')?.textContent??b.textContent).trim()===text);
 const press=async(text,box)=>(await until(()=>named(text,box),'button '+text)).click(),nodes=[],out={},opened=[];
 const data=text=>JSON.parse(text.slice(text.lastIndexOf('\n--- DATA ---\n')+14)),report=async()=>{await until(()=>$('dialogTitle').textContent==='Report a problem'&&$('problemReport').value.startsWith('Clankbox report'),'the report');return $('problemReport').value;};
 window.open=(...a)=>{opened.push(a);return null;};const Node=window.AudioWorkletNode;window.AudioWorkletNode=class extends Node{constructor(...a){super(...a);nodes.push([a[1],this]);}};
 await until(()=>getComputedStyle($('studio')).visibility==='visible'&&$('projectName').textContent,'the studio');
 // The sound cannot start.
 const Context=window.AudioContext;window.AudioContext=class{constructor(){throw new TypeError('no device');}};
 $('start').click();await until(()=>seen($('startReport')),'the button on the start screen');$('startReport').click();out.start=data(await report()).Errors.at(-1)?.Message;$('closeDialog').click();
 window.AudioContext=Context;$('start').click();await until(()=>$('overlay').hidden,'audio');
 // The report of a real fault, in the song that opens first.
 const line=CanvasRenderingContext2D.prototype.roundRect;
 $('play').click();await nap(700);const dead=nodes.findLast(([type])=>type==='clankerstudio-limiter2'||/limiter/.test(type))??nodes.at(-1);dead[1].onprocessorerror?.(new Event('processorerror'));$('toast').hidden=true;
 delete CanvasRenderingContext2D.prototype.roundRect;
 try{$('viewRoll').click();await nap(300);$('viewRack').click();await nap(300);$('pattern').selectedIndex=1;$('pattern').dispatchEvent(new Event('change',{bubbles:true}));await nap(400);}finally{Object.defineProperty(CanvasRenderingContext2D.prototype,'roundRect',{configurable:true,writable:true,value:line});}
 $('stop').click();$('help').click();await press('Report a problem');await report();const [what,want]=$('dialog').querySelectorAll('.field textarea');
 what.value='I changed the pattern while the song played. The notes in the Beat Grid vanished, and the song got louder.';want.value='To see the notes of the other pattern.';for(const n of [what,want])n.dispatchEvent(new Event('input',{bubbles:true}));
 out.report=$('problemReport').value;out.data=data(out.report);$('closeDialog').click();
 // The eight steps.
 const row=name=>[...$('rows').children].find(r=>[...r.querySelectorAll('button')].some(b=>b.textContent.trim()===name)),box=(name,i)=>row(name).querySelector('[data-i="'+(i-1)+'"]').click();
 await press('New Project');await press('Blank Project');await until(()=>$('projectName').textContent==='Untitled'||named('Discard'),'a blank song');named('Discard')?.click();await until(()=>$('projectName').textContent==='Untitled'&&!$('dialog').open,'a blank song');
 for(const i of [1,5,9,13])box('Kick',i);for(const i of [5,13])box('Clap',i);for(let i=1;i<16;i+=2)box('Closed Hat',i);
 document.body.dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true,cancelable:true}));await until(()=>$('play').classList.contains('on'),'the beat');
 // Only a real mouse and real keys show what a click does to the number.
 const real=async(at,keys,dx=0,dy=0,more={})=>{const r=at.getBoundingClientRect();window.realInput={x:r.left+r.width/2,y:r.top+r.height/2,dx,dy,keys,...more};await until(()=>!window.realInput,'the real mouse');await nap(60);};
 const tempo=$('tempo'),marked=()=>getSelection().toString();out.tempos=[];
 for(const text of ['100','140','100']){await real(tempo,text+'\n');out.tempos.push(tempo.value);}
 // A second click places the caret. A drag changes the number and leaves the box.
 await real(tempo,'');out.marked=marked();await nap(600);await real(tempo,'');out.caret=marked();tempo.blur();
 await real(tempo,'',0,-20);out.dragged=[Number(tempo.value)>100,document.activeElement===tempo].join();await real(tempo,'100\n');await press('Add Channel');await until(()=>$('dialog').open,'the choice');(await until(()=>$('dialog').querySelector('[data-plugin=fmDuo]'),'FM Duo')).click();await nap(200);if($('dialog').open)$('closeDialog').click();
 for(const i of [1,4,7])box('FM Duo',i);out.beat=['Kick','Clap','Closed Hat','FM Duo'].map(name=>row(name).querySelectorAll('.step.active').length).join();out.tempo=$('tempo').value;
 // Ctrl+S asks for a name, and Ctrl+S again saves with it.
 const ctrlS=()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'s',code:'KeyS',ctrlKey:true,bubbles:true,cancelable:true}));
 ctrlS();out.nameAsked=[$('dialog').open,$('dialogTitle').textContent,getSelection().toString()||$('content').querySelector('input').value].join();ctrlS();
 await until(()=>/^Saved Untitled/.test($('toast').textContent)&&!$('dialog').open&&$('toast').getClientRects().length,'the save');await press('Export');await until(()=>named('Export WAV'),'Export WAV');$('closeDialog').click();$('stop').click();
 // “Turn your beat into a song”, the eight steps after that.
 const key=(key,code=key)=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key,code,bubbles:true,cancelable:true})),choose=async name=>{const list=$('clipPattern');list.value=[...list.options].find(o=>o.text===name).value;list.dispatchEvent(new Event('change',{bubbles:true}));await nap(60);};
 const steps=name=>row(name).querySelectorAll('.step.active').length;
 $('patterns').click();await press('Clone pattern',$('menu'));await until(()=>$('pattern').selectedOptions[0]?.text==='Pattern 1 copy','the copy');
 for(const i of [3,7,11])box('Snare',i);out.copy=[steps('Snare'),steps('Kick')].join();
 key('F5');await until(()=>seen($('plCanvas')),'the Timeline');await nap(100);const canvas=$('plCanvas'),bars=new Map(),write=CanvasRenderingContext2D.prototype.fillText;
 // The numbers of the bars are drawn. This notes where, so the mouse can go below them.
 CanvasRenderingContext2D.prototype.fillText=function(text,x,y){if(this.canvas===canvas&&y===28&&/^\d+$/.test(text))bars.set(Number(text),x);return write.apply(this,arguments);};
 key('F6');await nap(100);key('F5');await until(()=>seen(canvas)&&bars.size,'the numbers of the bars');
 const at=(bar,line,side=8)=>{const r=canvas.getBoundingClientRect();if(!(bars.get(bar)<r.width))throw Error('bar '+bar+' is not on the screen');return {x:r.left+bars.get(bar)+side,y:r.top+ruler+track*(line+.6)};};
 const saved=async()=>{$('toast').textContent='';await press('Save in browser');await until(()=>/^Saved Untitled/.test($('toast').textContent),'the song in the browser');return new Promise((ok,no)=>{indexedDB.databases().then(async all=>{for(const {name} of all){const db=await new Promise(done=>{const r=indexedDB.open(name);r.onsuccess=()=>done(r.result);});if(!db.objectStoreNames.contains('projects')){db.close();continue;}const r=db.transaction('projects').objectStore('projects').getAll();r.onsuccess=()=>{db.close();const {doc}=r.result.sort((a,b)=>b.updated-a.updated)[0],names=new Map(doc.project.patterns.map(p=>[p.id,p.name]));ok(doc.project.playlist.clips.map(c=>[names.get(c.patternId??c.pattern),c.track,c.start/16+1].join(' ')).sort());};}}).catch(no);});};
 await choose('Pattern 1');for(const bar of [1,2,3])await real(canvas,'',0,0,at(bar,0));await choose('Pattern 1 copy');await real(canvas,'',0,0,at(4,0));
 await press('Song');await nap(60);key(' ','Space');await until(()=>$('play').classList.contains('on'),'the song');out.song=$('song').classList.contains('on');$('stop').click();
 key('F6');await until(()=>seen($('rows')),'the Beat Grid');const melody=row('FM Duo');[...melody.querySelectorAll('button')].find(b=>b.textContent.trim()==='FX').click();
 await until(()=>named('Add effect'),'the slots');named('Add effect').click();await until(()=>[...document.querySelectorAll('button')].some(b=>seen(b)&&b.textContent.trim().startsWith('Delay')),'Delay');[...document.querySelectorAll('button')].find(b=>seen(b)&&b.textContent.trim().startsWith('Delay')).click();await nap(200);if($('dialog').open)$('closeDialog').click();
 await press('Export');await until(()=>named('Export WAV'),'Export WAV');out.range=$('dialog').querySelector('select').selectedOptions[0].text;$('closeDialog').click();out.clips=await saved();
 // Hands on the Timeline: a drag and the middle button move the view, Ctrl and drag paints a row.
 key('F5');await until(()=>seen(canvas),'the Timeline again');await nap(100);for(let i=0;i<3;i++)$('plZoomIn').click();await nap(100);const view=()=>[$('plHorz').scrollLeft,$('plVert').scrollTop].map(Math.round),clips=()=>$('historyCount').textContent,rest=async()=>{$('plHorz').scrollLeft=0;$('plVert').scrollTop=0;await nap(100);};
 await rest();const before=clips();
 await real(canvas,'',-160,-30,at(2,3));out.dragged2=[view()[0]>100,view()[1]>10,clips()===before].join();
 await rest();await real(canvas,'',-160,-30,{...at(2,0,30),button:1});out.middle=[view()[0]>100,view()[1]>10,clips()===before].join();
 await rest();const from=at(1,4),to=at(2,4);await real(canvas,'',to.x-from.x,0,{...from,ctrl:true});out.row=(await saved()).filter(c=>/ 4 /.test(c)).length;
 // A long pattern placed near the end reaches beyond the view, and the view stays.
 key('F6');await nap(100);[...$('lengths').children].find(b=>b.textContent==='64').click();await until(()=>$('marks').children.length===64,'64 steps');key('F5');await until(()=>seen(canvas),'the Timeline once more');
 await choose($('pattern').selectedOptions[0].text);$('plFit').click();await nap(100);const place=()=>[bars.get(1),bars.get(2),...view()].map(v=>v.toFixed(2)).join(),still=place(),long=$('songDuration').textContent;
 await real(canvas,'',0,0,at(4,6));await nap(100);out.still=[place()===still,$('songDuration').textContent!==long].join(); // The same in the Piano Roll, on a channel without steps. Draw draws, and the middle button starts on that very note.
 const rollList=$('rollChannel');key('F7');await until(()=>seen($('pianoCanvas')),'the Piano Roll');rollList.value=[...rollList.options].find(o=>o.text==='Glass Pluck').value;rollList.dispatchEvent(new Event('change',{bubbles:true}));await nap(150);
 const piano=$('pianoCanvas'),spot=()=>{const r=piano.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};},where=()=>[$('timeScroll').scrollLeft,$('pitchScroll').scrollTop],stat=()=>$('rollStat').textContent.replace(/^.*\/ /,'');
 const pulls=async(more={})=>{const [x,y]=where(),count=clips(),notes=stat();await real(piano,'',-120,40,{...spot(),...more});const [a,b]=where();return [Math.abs(a-x-120)<2,Math.abs(y-b-40)<2,clips()===count,stat()===notes].join();};
 const count=Number(clips());await real(piano,'',120,0,spot());out.drew=[stat(),Number(clips())-count].join();out.pulled=[await pulls({button:1})];
 key('v','KeyV');out.pulled.push(await pulls());key('v','KeyV');out.pulled.push($('drawNotes').classList.contains('on'));CanvasRenderingContext2D.prototype.fillText=write;
 out.asked=performance.getEntriesByType('resource').map(e=>e.name).filter(n=>!/^(blob|data):/.test(n));out.opened=opened;return JSON.stringify(out);
}
async function reported(b,url,name){
 await b.open('about:blank');await b.open(url);
 // The page asks for the mouse, because it cannot move it.
 let done=false;const running=b.call(beatAndReport,{ruler:sizes.trackRuler,track:sizes.trackRow}).finally(()=>{done=true;});running.catch(()=>{});
 while(!done){const job=JSON.parse(await b.evaluate('JSON.stringify(window.realInput??null)'));if(job){await b.hand(job);await b.evaluate('window.realInput=null');}await new Promise(ok=>setTimeout(ok,40));}
 const r=JSON.parse(await running);
 assert.equal(r.start,'TypeError · no device','the start screen reports why it could not start');
 const {Errors:errors,Faults:faults,Sound:sound}=r.data;
 assert(errors.some(e=>/roundRect/.test(e.Message)&&e.Calls.some(c=>/ · page \d+:\d+$/.test(c))),'the drawing error and its place · '+JSON.stringify(errors));
 assert(faults['Stopped on this visit'].some(f=>/slot \d/.test(f)),'the effect that stopped · '+JSON.stringify(faults));assert.equal(typeof sound['Sample rate'],'number');
 assert.equal(r.beat,'4,2,8,3','the first beat');assert.equal(r.nameAsked,'true,Save in browser,Untitled','the first save asks for a name');assert.equal(r.tempo,'100');assert.deepEqual(r.tempos,['100','140','100'],'the tempo after one click and typing, as Help says');
 assert.deepEqual([r.marked,r.caret,r.dragged],['100','','true,false'],'first click, second click, drag');assert.equal(r.copy,'3,4','the copy of the pattern');assert.equal(r.song,true,'Song mode');assert.deepEqual(r.clips,['Pattern 1 0 1','Pattern 1 0 2','Pattern 1 0 3','Pattern 1 copy 0 4'],'the clips of the song');assert.match(r.range,/^Full song/);assert.deepEqual([r.dragged2,r.middle,r.row],['true,true,true','true,true,true',2],'a drag, the middle button, Ctrl and drag on the Timeline');assert.equal(r.still,'true,true','a clip beyond the end leaves the view alone, and makes the song longer');assert.deepEqual([r.drew,...r.pulled],['1 notes,1','true,true,true,true','true,true,true,true',true],'Draw, the middle button and Move in the Piano Roll');assert.deepEqual(r.asked,[],'requests');assert.deepEqual(r.opened,[],'windows');
 const example=process.argv.find(a=>a.startsWith('--example='));if(example)writeFileSync(example.slice(10),r.report);
 console.log(name+' first beat, that beat as a song, a real mouse on the Timeline, a report after a real error, no request');
}
// A song in a link, opened with a real mouse: from the start screen, and again while the app is open.
async function linked(b,urls,name){
 const doc=toDocument(createProject(true),'From a friend',[]);doc.project.tempo=97;
 const link=await makeLink(doc),hash=link.slice(link.indexOf('#'));
 const wait=async(text,label)=>{for(const end=Date.now()+20000;;await new Promise(ok=>setTimeout(ok,40))){const r=JSON.parse(await b.evaluate('JSON.stringify(('+text+')??null)'));if(r)return r;if(Date.now()>end)throw Error(name+': timed out · '+label);}};
 // Recover last session comes a moment later and moves the start screen, so the place has to stay the same for a while.
 const still=async(text,label)=>{for(let was='',n=0;;){const at=await wait(middle(text),label),now=JSON.stringify(at);n=now===was?n+1:0;was=now;if(n>=8)return at;}};
 const middle=text=>"(()=>{const n="+text+";if(!n||n.hidden||!n.getClientRects().length)return null;const r=n.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()";
 const state="({name:document.getElementById('projectName').textContent,tempo:document.getElementById('tempo').value,hash:location.hash,play:document.getElementById('play').classList.contains('on'),unsaved:document.getElementById('saveNow').classList.contains('unsaved'),asked:performance.getEntriesByType('resource').map(e=>e.name).filter(n=>!/^(blob|data):/.test(n))})";
 const good={name:'From a friend',tempo:'97',hash:'',play:false,unsaved:true,asked:[]};
 for(const [place,url] of urls){
  await b.open('about:blank');await b.open(url+hash);
  // The last song from here is looked up first. Its button moves this one, and only then does the studio show.
  await wait("getComputedStyle(document.getElementById('studio')).visibility==='visible'",place+', the first screen');
  const at=await still("document.getElementById('openLink')",place+', Open this song');assert.equal(await b.evaluate("document.getElementById('linkNote').textContent"),'“From a friend” came with this link.');
  await b.hand({...at,keys:''});await wait("document.getElementById('overlay').hidden&&document.getElementById('projectName').textContent==='From a friend'&&!location.hash",place+', the song');
  assert.deepEqual(await wait(state,'the state'),good,name+' '+place+' from the start screen');
  // Work on it, then the same link again.
  await b.evaluate("document.querySelector('#rows [data-i=\"3\"]').click();location.hash="+JSON.stringify(hash));
  await b.hand({...await still("[...document.querySelectorAll('#dialogFoot button')].find(n=>n.textContent==='Open this song')",place+', the offer'),keys:''});
  await b.hand({...await still("[...document.querySelectorAll('#dialogFoot button')].find(n=>n.textContent==='Discard')",place+', the question about unsaved work'),keys:''});
  await wait("!document.getElementById('dialog').open&&!location.hash",place+', the song again');assert.deepEqual(await wait(state,'the state'),good,name+' '+place+' while the app is open');
 }
 await b.open('about:blank');console.log(name+': a song in a link opened with a real mouse, from localhost and as a file, no request');
}
async function carried(b,origin,name,emptied){
 await b.open(origin);const made=JSON.parse(await b.call(carry,{save:true,song:carriedSong()}));
 assert.deepEqual(made.errors,[]);assert.equal(made.said,'','the song with its sounds in the library');
 await b.evaluate("(async()=>{const all=await indexedDB.databases();localStorage.clear();await Promise.all(all.map(({name})=>new Promise(ok=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=r.onerror=r.onblocked=ok;})));})()");
 for(const [place,url] of [['cleared',origin],['another address',emptied]]){
  await b.open('about:blank');await b.open(url);const back=JSON.parse(await b.call(carry,{file:made.file}));
  assert.deepEqual(back.errors,[]);assert.equal(back.said,'',place);assert.deepEqual(back.names.length,5,place+' sounds '+back.names);
  compareWav(made.wav,back.wav,name+' '+place+' song with sounds');
 }
 console.log(name+': song with sounds passed. Its export is the same after the browser’s data was cleared and at another address.');
}

// A real drop, which only the browser itself can make: a sound, a wrong file and a folder.
async function dropped(b,url,name,place){
 const dir=mkdtempSync(join(tmpdir(),'clankbox-drop-')),folder=join(dir,'Folder'),wav=Buffer.alloc(44+8820);
 // A tenth of a second in mono, 16 bits.
 wav.write('RIFF',0);wav.writeUInt32LE(36+8820,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(44100,24);wav.writeUInt32LE(88200,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(8820,40);
 for(let i=0;i<4410;i++)wav.writeInt16LE(Math.round(Math.sin(i/9)*13000),44+i*2);
 mkdirSync(folder);writeFileSync(join(dir,'Dropped.wav'),wav);wav.writeInt16LE(99,44);writeFileSync(join(folder,'Inside.wav'),wav);writeFileSync(join(dir,'Letter.txt'),'Not a sound');
 try{
  await b.open('about:blank');await b.open(url);
  await b.evaluate("(async()=>{const wait=async f=>{for(const end=performance.now()+20000;!f();)if(performance.now()>end)throw Error('no start');else await new Promise(ok=>setTimeout(ok,20));},$=id=>document.getElementById(id);await wait(()=>getComputedStyle($('studio')).visibility==='visible');$('start').click();await wait(()=>$('overlay').hidden);})()");
  const said={};
  for(const file of ['Dropped.wav','Letter.txt','Folder'])for(const target of ['browser','rack']){
   if(target==='rack'&&file!=='Dropped.wav')continue;
   await b.evaluate("document.getElementById('toast').hidden=true;document.getElementById('toast').textContent='';if(document.getElementById('dialog').open)document.getElementById('closeDialog').click()");
   const spot=JSON.parse(await b.evaluate("(()=>{const r=document.getElementById('"+(target==='rack'?'rows':'library')+"').getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+Math.min(r.height,300)/2});})()"));
   await b.drop(spot,join(dir,file));
   // What failed is listed in a window of its own.
   const read="(()=>{const t=document.getElementById('toast'),d=document.getElementById('dialog');if(d.open)return document.getElementById('dialogTitle').textContent+' · '+document.getElementById('content').textContent;return t.hidden||t.textContent.startsWith('Your saved songs')?'':t.textContent;})()";
   for(const end=Date.now()+15000;!(said[file+' '+target]=await b.evaluate(read));await new Promise(ok=>setTimeout(ok,40)))if(Date.now()>end)throw Error(name+' '+place+': nothing was said about '+file+' on '+target);
  }
  await b.evaluate("if(document.getElementById('dialog').open)document.getElementById('closeDialog').click()");
  const names=await b.evaluate("(async()=>{const f=document.getElementById('folderView');f.value='all';f.dispatchEvent(new Event('change'));await new Promise(ok=>setTimeout(ok,300));return [...document.querySelectorAll('.sampleName')].map(n=>n.textContent).join();})()");
  const row=await b.evaluate("document.getElementById('rows').lastElementChild.textContent.includes('Dropped')"),all=JSON.stringify(said)+' '+names;
  assert(!/URI|malformed|undefined/.test(all),name+' '+place+' '+all);
  assert(/Dropped/.test(names)&&row,name+' '+place+' the sound is not there: '+all);
  assert(/^1 imported/.test(said['Dropped.wav browser']),all);assert.equal(said['Letter.txt browser'].replace(/\s+/g,' '),'Import report · 0 imported · 1 failed Letter.txt — Audio could not be decoded. Try a valid PCM WAV or MP3.');
  if(place==='file')assert.equal(said['Folder browser'],'A folder cannot be dropped when Clankbox runs from a file. Use the folder button in the Browser.');
  else assert(/^1 imported/.test(said['Folder browser'])&&/Inside/.test(names),all);
  return said;
 }finally{await rm(dir,{recursive:true,force:true,maxRetries:20,retryDelay:250});}
}

// Two tabs of the shipped page. `step` names what one of them does.
export async function second(step){
 const $=id=>document.getElementById(id),nap=ms=>new Promise(ok=>setTimeout(ok,ms));
 const until=async(test,label)=>{
  for(const end=performance.now()+15000;;await nap(20)){
   const value=await test();if(value)return value;
   if(performance.now()>end)throw Error(step+' · timed out · '+label+' · '+$('toast').textContent+' · '+$('storageNotice').textContent);
  }
 };
 const notice=()=>$('storageNotice').hidden?'':$('storageNotice').textContent;
 const click=i=>$('rows').querySelector('[data-i="'+i+'"]').click();
 const saved=async()=>{$('saveNow').click();await until(()=>/^Saved .* in this browser/.test($('toast').textContent),'save');$('toast').textContent='';};
 const rows=async()=>{$('openProject').click();const n=(await until(()=>{const r=$('dialog').querySelectorAll('.fileRow button[title^="Open"],.fileRow button:first-child');return r.length&&r;},'projects')).length;$('closeDialog').click();return n;};
 // Once the studio stands behind it, the small button starts with the example. Before that it goes on with the last song.
 // On a busy machine the studio shows before the last song is read, so its own button is waited for. Every step here has one.
 const enter=async()=>{if(!$('overlay').hidden){await until(()=>getComputedStyle($('studio')).visibility==='visible'&&!$('goOn').hidden,'the first screen with the last song');$('start').click();await until(()=>$('overlay').hidden,'audio');}};
 if(step==='first'){await enter();await saved();return JSON.stringify({notice:notice(),rows:await rows()});}
 if(step==='first saves'){click(5);await saved();return '{}';}
 if(step==='first reloaded'){await enter();return JSON.stringify({notice:notice()});}
 if(step==='second'){
  const files=[],make=URL.createObjectURL;window.showSaveFilePicker=undefined;HTMLAnchorElement.prototype.click=function(){};
  URL.createObjectURL=blob=>{files.push(blob);return make.call(URL,blob);};
  await enter();$('openProject').click();(await until(()=>$('dialog').querySelector('.fileRow button'),'saved project')).click();await until(()=>!$('dialog').open,'open');
  click(6);const said=notice();
  $('toast').textContent='';$('saveNow').click();const refused=await until(()=>$('toast').textContent,'the answer to Save');
  const button=$('storageNotice').querySelector('button');if(!button)return JSON.stringify({said,refused,button:null});
  const label=button.textContent;button.click();const song=JSON.parse(await (await until(()=>files.find(f=>f.type.includes('json')),'project file')).text());
  await nap(100);const leave=new Event('beforeunload',{cancelable:true});dispatchEvent(leave);
  const p=song.project,track=p.patterns.find(q=>q.id===p.pattern).tracks[p.channels[0].id];
  return JSON.stringify({said,refused,button:label,kept:track[6].on,warns:leave.defaultPrevented});
 }
 if(step==='second takes over'){
  const button=await until(()=>[...$('storageNotice').querySelectorAll('button')].find(b=>b.textContent==='Take over saving'),'the offer');
  // Save says the same as the bar, with the same button.
  $('toast').textContent='';$('saveNow').click();const answer=await until(()=>$('toast').textContent,'the answer to Save'),offer=$('toast').querySelector('button');
  const said=notice();if(answer!==said||offer?.textContent!=='Take over saving')throw Error('the bar says '+said+', Save says '+answer);offer.click();await until(()=>!/tab/.test(notice()),'taking over');const told=$('toast').textContent;await saved();return JSON.stringify({said,told,rows:await rows()});
 }
}
async function twoTabs(b,url,name){
 const say=async(page,step)=>JSON.parse(await page.evaluate('('+second+')('+JSON.stringify(step)+')'));
 await b.open(url);const first=await say(b,'first'),other=await b.tab();
 assert.equal(first.notice,'');await other.open(url);const two=await say(other,'second');
 const message='This song is open in another tab, so this tab can’t save in the browser. Use Save to file to keep changes made here.';
 assert(two.said.startsWith(message),'second tab says '+two.said);assert(two.refused.includes(message),'Save says '+two.refused);
 assert.deepEqual([two.button,two.kept,two.warns],['Save to file',true,true],'second tab '+JSON.stringify(two));
 // Reloading the first tab must not hand saving to the second.
 await b.open(url);assert.equal((await say(b,'first reloaded')).notice,'','first tab after a reload');
 await b.open('about:blank');await other.evaluate('new Promise(ok=>setTimeout(()=>ok(1),50))');
 await b.open(url);await say(b,'first reloaded');await b.evaluate("(async()=>{document.getElementById('openProject').click();for(let r;!(r=document.querySelector('#dialog .fileRow button'));)await new Promise(ok=>setTimeout(ok,20));document.querySelector('#dialog .fileRow button').click();})()");
 await b.evaluate("(async()=>{while(document.getElementById('dialog').open)await new Promise(ok=>setTimeout(ok,20));})()");
 await say(b,'first saves');await b.open('about:blank');
 const last=await say(other,'second takes over');
 assert.equal(last.rows,first.rows+1,'the newer save of the first tab must stay: '+JSON.stringify(last));
 await other.close();console.log(name+': second tab passed. It says so, saves to a file, warns before a reload and takes over saving.');
}
export async function chromium(bin,name){
 const {chromium}=createRequire(import.meta.url)('playwright');
 const browser=await chromium.launch({executablePath:bin,headless:true,args:['--autoplay-policy=no-user-gesture-required']});
 const context=await browser.newContext(),page=await context.newPage();
 const tab=page=>({open:url=>page.goto(url),evaluate:text=>page.evaluate(text),close:()=>page.close()});
 const cdp=await context.newCDPSession(page),drag=(type,{x,y},file)=>cdp.send('Input.dispatchDragEvent',{type,x,y,data:{items:[],files:[file],dragOperationsMask:1}});
 const hand=async({x,y,dx,dy,keys,button=0,ctrl})=>{const {mouse,keyboard}=page,which={button:['left','middle'][button]};await mouse.move(x,y);if(ctrl)await keyboard.down('Control');await mouse.down(which);if(dx||dy)await mouse.move(x+dx,y+dy,{steps:5});await mouse.up(which);if(ctrl)await keyboard.up('Control');for(const key of keys)await keyboard.press(key==='\n'?'Enter':key);};
 return {...tab(page),hand,drop:async(at,file)=>{for(const type of ['dragEnter','dragOver','drop'])await drag(type,at,file);},call:(fn,job)=>page.evaluate('('+fn+')('+JSON.stringify(job)+')'),run:job=>page.evaluate('('+drive+')('+JSON.stringify(job)+')'),tab:async()=>tab(await context.newPage()),
  hook:()=>page.waitForFunction(()=>window.goldenHost),close:()=>browser.close()};
}
// Stock Firefox speaks WebDriver BiDi, which also reaches file pages.
export async function firefox(bin){
 const dir=mkdtempSync(join(tmpdir(),'clankerstudio-ship-'));
 writeFileSync(join(dir,'user.js'),'user_pref("media.autoplay.default",0);\nuser_pref("browser.shell.checkDefaultBrowser",false);\nuser_pref("browser.startup.homepage_override.mstone","ignore");\nuser_pref("media.volume_scale","0.0");\nuser_pref("browser.startup.page",0);');
 const child=spawn(bin,['-headless','-no-remote','-profile',dir,'--remote-debugging-port','0'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
 const close=async()=>{
  if(child.exitCode===null){const gone=once(child,'exit');child.kill();await gone;}
  await rm(dir,{recursive:true,force:true,maxRetries:20,retryDelay:250}).catch(error=>console.warn('Left behind: '+dir+' ('+error.code+')'));
 };
 try{
  const address=await new Promise((ok,no)=>{
   let text='';const timer=setTimeout(()=>no(Error('Firefox did not open its test port')),30000);
   child.stderr.on('data',d=>{text+=d;const m=/listening on (ws:\S+)/.exec(text);if(m){clearTimeout(timer);ok(m[1]);}});
  });
  const socket=new WebSocket(address+'/session'),waiting=new Map();let id=0;
  await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=()=>no(Error('Firefox refused the test connection'));});
  socket.onmessage=({data})=>{const m=JSON.parse(data),w=waiting.get(m.id);if(w){waiting.delete(m.id);m.type==='error'?w.no(Error(m.error+' '+m.message)):w.ok(m.result);}};
  // Without a limit one lost answer holds up a whole run.
  const send=(method,params,limit=300)=>new Promise((ok,no)=>{const n=++id,timer=setTimeout(()=>{waiting.delete(n);no(Error('Firefox gave no answer in '+limit+' s to '+method));},limit*1000),end=f=>x=>{clearTimeout(timer);f(x);};waiting.set(n,{ok:end(ok),no:end(no)});socket.send(JSON.stringify({id:n,method,params}));});
  await send('session.new',{capabilities:{}});
  // On a busy machine the port answers before the first window has its name.
  let context;
  for(const end=Date.now()+20000;!context;await new Promise(ok=>setTimeout(ok,50))){
   context=(await send('browsingContext.getTree',{})).contexts[0]?.context;
   if(!context&&Date.now()>end)throw Error('Firefox opened no window');
  }
  // The first page can get lost while Firefox still opens its own. Nothing was tested then, and it is started once more.
  await send('browsingContext.navigate',{context,url:'about:blank',wait:'complete'},20);
  const evaluateIn=async(context,expression)=>{
   const r=await send('script.evaluate',{expression,awaitPromise:true,target:{context}});
   if(r.type!=='success')throw Error(r.exceptionDetails.text);
   return r.result.value;
  };
  const tab=context=>({open:url=>send('browsingContext.navigate',{context,url,wait:'complete'},60),evaluate:text=>evaluateIn(context,text),
   close:()=>send('browsingContext.close',{context})});
  const evaluate=text=>evaluateIn(context,text);
  const hand=({x,y,dx,dy,keys,button=0,ctrl})=>{
   const move=(a,b)=>({type:'pointerMove',x:Math.round(a),y:Math.round(b),duration:20}),slide=dx||dy?[1,2,3,4,5].map(i=>move(x+dx*i/5,y+dy*i/5)):[];
   const mouse={type:'pointer',id:'mouse',parameters:{pointerType:'mouse'},actions:[move(x,y),{type:'pointerDown',button},...slide,{type:'pointerUp',button}]};
   const held=i=>!ctrl?{type:'pause'}:i===0?{type:'keyDown',value:'\uE009'}:i===mouse.actions.length-1?{type:'keyUp',value:'\uE009'}:{type:'pause'};
   const typed={type:'key',id:'keys',actions:[...mouse.actions.map((_,i)=>held(i)),...[...keys].flatMap(key=>['keyDown','keyUp'].map(type=>({type,value:key==='\n'?'\uE007':key})))]};
   return send('input.performActions',{context,actions:[mouse,typed]});
  };
  return {...tab(context),hand,tab:async()=>tab((await send('browsingContext.create',{type:'tab'})).context),call:(fn,job)=>evaluate('('+fn+')('+JSON.stringify(job)+')'),run:job=>evaluate('('+drive+')('+JSON.stringify(job)+')'),
   hook:()=>evaluate('new Promise(ok=>{const t=setInterval(()=>{if(window.goldenHost){clearInterval(t);ok(true);}},20);})'),close};
 }catch(error){await close();throw error;}
}
// 24-bit stereo samples. A song render moves in its last float digit, because
// browsers add parallel inputs in no fixed order, so one step is allowed.
export function compareWav(a,b,label){
 const [x,y]=[a,b].map(s=>Buffer.from(s,'base64'));
 assert.equal(x.toString('latin1',0,4),'RIFF');assert.equal(x.readUInt16LE(34),24);assert.equal(x.length,y.length,label+' length');
 assert(x.subarray(0,44).equals(y.subarray(0,44)),label+' header');
 let peak=0,apart=0;
 for(let i=44;i+2<x.length;i+=3){const v=x.readIntLE(i,3);peak=Math.max(peak,Math.abs(v));apart=Math.max(apart,Math.abs(v-y.readIntLE(i,3)));}
 assert(peak>8388608/50,label+' is silent');assert(apart<=1,label+' differs by '+apart+' of 24 bits');
 return apart;
}
export async function shipped(names){
 const page=readFileSync('index.html'),version=shownVersion(JSON.parse(readFileSync('package.json')).version);
 const mark='const base = projectDocument();',test=readFileSync('test.html','utf8').split(mark);
 if(test.length!==2)throw Error('Missing test hook');
 const hooked=test.join(mark+'window.goldenHost={loadDocument};await new Promise(()=>{});');
 const server=createServer((req,res)=>{
  const path=req.url.split('?')[0];
  if(path!=='/'&&path!=='/test.html')return res.writeHead(204).end();
  res.setHeader('Content-Type','text/html;charset=utf-8');res.end(path==='/'?page:hooked);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port+'/';
 try{
  for(const name of names){
   const bin=executable(name);
   if(!bin){console.log(name+': shipped file skipped (not installed)');continue;}
   // Now and then Firefox starts without a window. Nothing was tested then, so it is started once more.
   const b=name==='firefox'?await firefox(bin).catch(error=>{console.warn('firefox did not start, trying again: '+error.message);return firefox(bin);}):await chromium(bin,name),wavs=[];
   try{
    for(const [place,url] of [['localhost',origin],['file',pathToFileURL(resolve('index.html')).href]]){
     await b.open(url+'?test');
     const made=JSON.parse(await b.run({make:true,diagnostics:true}));
     assert(made.line.includes('test.html'),'?test line: '+made.line);assert.equal(made.tests,false,'test code in the shipped page');
     assert.equal(made.version,version,'version in the report');
     await b.open(url);const back=JSON.parse(await b.run({open:true}));
     assert.equal(back.channels,made.channels,'reopened channels');assert.deepEqual([...made.errors,...back.errors],[]);
     // Phase 28.1: a new visitor gets Night Stocker. This one sees the saved song first, and takes the example here.
     assert.equal(made.first,'Night Stocker,Night Stocker,Song,001:01:01,false','the first song');assert.equal(back.first,'Untitled,Night Stocker,Song,001:01:01,false','the start of someone with a saved song');
     assert.deepEqual([made.told,back.told],['','Your saved songs are in Open Project.'],place+' the message at the start');
     assert(!back.line.includes('test.html'),'test line without ?test');
     compareWav(made.wav,back.wav,name+' '+place+' reopened');wavs.push([place,back.wav,made.song]);
    }
    await twoTabs(b,origin,name);
    await reported(b,origin.replace('127.0.0.1','report.localhost'),name);
    if(b.drop){
     for(const [place,url] of [['localhost',origin.replace('127.0.0.1','drop.localhost')],['file',pathToFileURL(resolve('index.html')).href]])await dropped(b,url,name,place);
     console.log(name+': a sound, a wrong file and a folder dropped, from localhost and as a file');
    }
    await linked(b,[['localhost',origin.replace('127.0.0.1','link.localhost')],['file',pathToFileURL(resolve('index.html')).href]],name);
    await carried(b,origin.replace('127.0.0.1','localhost'),name,origin.replace('127.0.0.1','carried.localhost'));
    await b.open(origin+'test.html');await b.hook();
    const other=JSON.parse(await b.run({song:wavs[0][2]}));
    const apart=wavs.map(([place,wav])=>place+' '+compareWav(wav,other.wav,name+' '+place+' against the test page'));
    console.log(name+': shipped file passed from localhost and as a file. Largest WAV difference from the test page, 24-bit steps: '+apart.join(', '));
   }finally{await b.close();}
  }
 }finally{server.close();server.closeAllConnections();}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)
 await shipped(process.argv.find(a=>a.startsWith('--browser='))?.split('=')[1].split(',')??['chrome','edge','firefox']);
