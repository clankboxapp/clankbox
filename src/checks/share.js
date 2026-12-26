// Clankbox 1.1, stage 1: a song in a link. test/song-link.test.js reads the packing, and
// ship.mjs opens a link with a real mouse on the shipped page.
import {calm} from './calm.js';
import {firstVisitor} from './shipped-page.js';
import {LINK_NOTE,PROJECT_NAME} from '../core/limits.js';
import {Project,createProject,makeChannel,stateMark,toDocument} from '../core/project.js';
import {linkOf,makeLink,readLink} from '../core/song-link.js';
import {unlock} from '../core/short-link.js';
import {validateDocument} from '../core/validation.js';
import {library} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {$} from '../ui/dom.js';
import {setTempo} from '../ui/transport.js';
import {setPhone} from '../ui/phone.js';
import {markClean,needsPrompt,projectDocument,projectKey,saveProject,sessionName} from '../ui/projects.js';
import {offerLink} from '../ui/song-link.js';
import {themeNames} from '../theme.js';
import {audit} from './audit.js';

export async function shareChecks({test,assert,until,nap,loadDocument}){
 const doc=(name='From a friend',tempo=97)=>{const p=createProject(true);p.tempo=tempo;return JSON.parse(JSON.stringify(toDocument(p,name,[])));};
 const part=async song=>{const link=await makeLink(song);return link.slice(link.indexOf('#'));};
 const press=text=>{const b=[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent===text);if(!b)throw Error('no button '+text+' in '+$('dialog').textContent);b.click();};
 const offered=()=>until(()=>$('dialog').open&&$('dialogTitle').textContent==='A song in a link','the offer'),clean=()=>!location.hash.includes('song');
 const plain=d=>{const {savedBy,...rest}=validateDocument(structuredClone(d),[],[]),sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;return JSON.stringify(sorted(rest));};
 const back=async()=>{if($('dialog').open)$('dialog').close();if(!clean())history.replaceState(null,'',location.pathname+location.search);await loadDocument(toDocument(createProject(true),'Afterwards',[]));if($('dialog').open)$('dialog').close();$('toast').hidden=true;markClean();};

 await test('Clankbox 1.1 · Copy link holds the open song, and says first what goes with it and what does not',async()=>{
  const own=Object.getOwnPropertyDescriptor(navigator,'clipboard');let copied='',fails=false,answers=true;const real=window.fetch,sent=[];
  // The website, as far as this check needs it. Nothing leaves this page.
  window.fetch=async(url,options)=>{if(!String(url).startsWith('https:'))return real.call(window,url,options);sent.push({url,...options});if(!answers)throw new TypeError('Failed to fetch');return new Response(JSON.stringify({id:'k7x2ab9q'}),{status:201});};
  // It gets the promise in the same moment as the click, or Safari would refuse.
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async items=>{if(fails)throw Error('no');copied=await (await items[0].getType('text/plain')).text();},writeText:async text=>{if(fails)throw Error('no');copied=text;}}});
  const opened=async()=>linkOf(await unlock(new Uint8Array(sent.at(-1).body),copied.split('#')[1]));
  const button=()=>[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent==='Copy link'),ready=()=>until(()=>button()&&!button().disabled,'the link');
  try{
   await loadDocument(doc('Mine'));markClean();setTempo(133);const mark=stateMark(Project);assert(!$('copyLink').hidden,'the button is hidden');
   $('copyLink').click();assert(!copied,'copied before anything was said');await ready();assert(!sent.length,'sent before the press: '+sent.map(s=>s.url));
   assert(/The song is stored locked on clankbox\.app\. Only people with the link can open it\./.test($('content').textContent)&&!/own/.test($('content').textContent),'it says '+$('content').textContent);
   assert(document.activeElement===button(),'Enter does not copy');button().click();await until(()=>!$('dialog').open,'copying');
   assert(/^https:\/\/clankbox\.app\/s\/k7x2ab9q#[\w-]{22}$/.test(copied),'the link is '+copied);assert(sent.length===1&&sent[0].url==='https://clankbox.app/api/s'&&sent[0].method==='POST'&&sent[0].credentials==='omit','sent to '+sent[0]?.url);assert(plain(await readLink(await opened()))===plain(projectDocument()),'another song');
   assert(/^Link copied/.test($('toast').textContent)&&stateMark(Project)===mark&&needsPrompt(),'copying changed or saved the song');
   // Without the website it is the long link, and one sentence says why.
   answers=false;setTempo(134);$('copyLink').click();await ready();button().click();await until(()=>!$('dialog').open,'copying without the website');assert(copied.startsWith('https://clankbox.app/studio/#song=1.')&&copied.length<LINK_NOTE,'the link starts with '+copied.slice(0,50));
   assert(plain(await readLink(copied))===plain(projectDocument()),'another song in the long link');assert($('toast').textContent.startsWith('Link copied. It is a long one, because clankbox.app could not store the song just now.')&&!/Some chats/.test($('toast').textContent),'it says '+$('toast').textContent);
   const many=doc('Long');for(const c of many.project.channels)many.project.patterns[0].tracks[c.id].forEach((s,i)=>Object.assign(s,{on:true,velocity:(i*37+c.id*53)%997/997}));
   await loadDocument(many);$('copyLink').click();await ready();button().click();await until(()=>!$('dialog').open,'copying the long one');assert(copied.length>LINK_NOTE,'the long song has '+copied.length);assert(/Some chats cut messages above 2,000 characters/.test($('toast').textContent),'no note about the length');$('copyLink').click();await ready();
   // On a phone the reason stays in the window. Then it does not also say that the song is stored.
   setPhone(true);const says=()=>$('content').textContent,stored=/stored locked/;try{assert(stored.test(says()),'before the press it says '+says());button().click();await until(()=>/could not store the song/.test(says()),'the reason in the window');assert(!stored.test(says())&&/The link holds the whole song/.test(says()),'it says both: '+says());answers=true;button().click();await until(()=>!$('dialog').open,'the short link after all');}finally{setPhone(false);answers=false;}
   $('copyLink').click();await ready();
   // Where the browser refuses, the link stands there marked.
   fails=true;button().click();await until(()=>$('content').querySelector('textarea'),'the marked link');const field=$('content').querySelector('textarea');
   assert(field.value===copied&&field.selectionStart===0&&field.selectionEnd===copied.length&&$('dialog').open,'the link by hand');$('dialog').close();fails=false;
   // Sounds of one's own.
   const p=createProject(true),c=makeChannel('sampler');Object.assign(c,{name:'Lost',sampleId:'my own',zones:[],start:0,end:1,loopStart:0,loopEnd:1});p.channels.push(c);
   for(const q of p.patterns){q.notes[c.id]=[];q.tracks[c.id]=structuredClone(q.tracks[p.channels[0].id]);}
   await loadDocument(toDocument(p,'Own sounds',[{id:'my own',name:'Rain',author:'',source:'',licence:'own',tags:[],rootNote:null}]));if($('dialog').open)$('dialog').close();
   $('copyLink').click();await ready();assert(/One sound of this song is your own\. It will be missing/.test($('content').textContent),'own sounds: '+$('content').textContent);
   assert([...$('dialogFoot').querySelectorAll('button')].map(b=>b.textContent).join()==='Cancel,Song with sounds,Copy link','the buttons');
  }finally{window.fetch=real;if(own)Object.defineProperty(navigator,'clipboard',own);else delete navigator.clipboard;await back();}
 });
 await test('Clankbox 1.1 · a link opens only after a click, as a new unsaved song, and protects the work that is open',async()=>{
  const keys=[];
  try{
   // A saved song with the same name, which must stay as it is.
   await loadDocument(doc('From a friend',150));keys.push(await saveProject('From a friend'));const stored=JSON.stringify((await library.read('projects',keys[0])).doc);
   setTempo(151);const mark=stateMark(Project),link=await part(doc());
   location.hash=link;await offered();
   assert(/“From a friend”/.test($('content').textContent)&&stateMark(Project)===mark&&!engine.playing&&projectKey===keys[0],'something changed before the click');
   // Not now: the song stays, the address is empty, and the same link works again.
   press('Not now');await until(clean,'the empty address');assert(stateMark(Project)===mark,'Not now changed the song');
   location.hash=link;await offered();$('dialog').dispatchEvent(new Event('cancel',{cancelable:true}));$('dialog').close();await until(clean,'the empty address after Esc');
   location.hash=link;await offered();press('Open this song');await until(()=>$('dialogTitle').textContent==='Unsaved changes','the question about the open work');
   assert(stateMark(Project)===mark,'opened before the answer');press('Discard');await until(()=>!$('dialog').open&&Project.tempo===97,'the song');
   assert(sessionName==='From a friend'&&projectKey===null&&clean(),'it is '+sessionName+', '+projectKey+', '+location.hash.length);
   // Marked as unsaved, but nobody is asked about a song that they have not changed.
   assert(!needsPrompt()&&$('saveNow').classList.contains('unsaved')&&!engine.playing,'it counts as saved, or it plays');
   assert(JSON.stringify((await library.read('projects',keys[0])).doc)===stored,'the saved song with its name changed');
   keys.push(await saveProject());assert(keys[1]!==keys[0],'saving replaced the other song');
  }finally{for(const key of keys)await library.write(['projects'],s=>{s('projects').delete(key);});await back();}
 });
 await test('Clankbox 1.1 · a bad link changes nothing, and a link waits for the window that is open',async()=>{
  try{
   await loadDocument(doc('Working'));setTempo(88);const mark=stateMark(Project),link=await part(doc('Second'));
   for(const bad of [link.slice(0,-40),link.replace('1.','2.'),link.slice(0,60)+'A'+link.slice(60)]){
    location.hash=bad;await offered();assert(/cut or changed|newer Clankbox/.test($('content').textContent)&&![...$('dialogFoot').querySelectorAll('button')].some(b=>/Open/.test(b.textContent)),'it says '+$('content').textContent);
    press('Close');await until(clean,'the empty address');assert(stateMark(Project)===mark&&sessionName==='Working','the song changed');
   }
   $('help').click();location.hash=link;await calm(150);assert($('dialogTitle').textContent==='Clankbox help','the link took the window away');$('dialog').close();await offered();
   // The last link counts, and markup in a name is only text.
   $('dialog').close();await until(clean,'the empty address');const name='<img src=x onerror=alert(1)>'+'y'.repeat(300);
   location.hash=await part(doc('Earlier'));location.hash=await part(doc(name));await offered();await until(()=>$('content').textContent.includes('<img'),'the last link');
   assert(!$('content').querySelector('img')&&$('content').querySelector('.linkName').textContent.length<=PROJECT_NAME+3,'the name');
   location.hash='#something-else';await nap(60);offerLink();
  }finally{await back();}
 });
 await test('Clankbox 1.1 · the start screen names the song of a link in every theme, and the keyboard alone opens it',async()=>{
  const key='clankerstudio.dock',theme=key+'.theme',kept=[key,theme].map(k=>localStorage.getItem(k)),name='A very long name that someone gave to a song, which has to wrap',link=await part(doc(name)),back=await firstVisitor();
  const open=async(hash,[w,h],colour)=>{
   const frame=document.createElement('iframe');frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;visibility:visible;width:'+w+'px;height:'+h+'px';
   if(colour)localStorage.setItem(theme,colour);else localStorage.removeItem(theme);
   frame.src='index.html'+hash;document.body.append(frame);const at=id=>frame.contentDocument.getElementById(id);
   await until(()=>frame.contentDocument?.getElementById('rows')?.children.length===9&&!at('linkNote').hidden,'the start screen',20000);return {frame,at};
  };
  try{
   const wrong=[];
   for(const [i,colour] of themeNames.entries()){
    const {frame,at}=await open(link,i%2?[1366,768]:[1920,1080],colour);
    try{
     const box=at('wake').getBoundingClientRect(),view=frame.contentWindow;assert(at('linkNote').textContent==='“'+name+'” came with this link.'&&!at('openLink').hidden&&!at('overlay').hidden,'the start screen says '+at('linkNote').textContent);
     if(box.top<0||box.bottom>view.innerHeight||frame.contentDocument.activeElement!==at('openLink'))wrong.push(colour+': it does not fit, or Enter does not open the song');
     for(const x of audit(at('wake')))wrong.push(colour+': '+x);
    }finally{frame.remove();}
   }
   assert(!wrong.length,wrong.join(' | '));
   // Enter on the button. The key goes past the shortcuts of the start screen, which would start another song.
   {const {frame,at}=await open(link,[1366,768]);
   try{
    const e=new frame.contentWindow.KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true});at('openLink').dispatchEvent(e);await calm(50);assert(!e.defaultPrevented&&!at('overlay').hidden,'the start screen took the key');
    at('openLink').click();await until(()=>at('overlay').hidden&&at('projectName').textContent===name,'the song of the link');
    assert(!frame.contentWindow.location.hash.includes('song')&&at('tempo').value==='97'&&at('saveNow').classList.contains('unsaved'),'the address, the tempo or the unsaved mark');
    assert(!at('dialog').open&&!at('play').classList.contains('on'),'a window is open, or it plays');
   }finally{frame.remove();}}
   // Whoever starts without it is asked once the app is there.
   {const {frame,at}=await open(link,[1366,768]);
   try{at('start').click();await until(()=>at('overlay').hidden&&at('dialog').open,'the offer after Start');assert(at('dialogTitle').textContent==='A song in a link','another window');}finally{frame.remove();}}
   {const {frame,at}=await open(link.slice(0,-30),[1366,768]);
   try{assert(/cut or changed/.test(at('linkNote').textContent)&&at('openLink').hidden,'a cut link says '+at('linkNote').textContent);}finally{frame.remove();}}
  }finally{await back();[key,theme].forEach((k,i)=>kept[i]===null?localStorage.removeItem(k):localStorage.setItem(k,kept[i]));}
 });
}
