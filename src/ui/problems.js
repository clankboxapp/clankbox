import {act,journal,keep} from '../core/journal.js';
import {songSounds} from '../storage/song-file.js';
import {download,writeFile} from './browser.js';
import {$,btn,el,toast,keyNames} from './dom.js';
import {field,modal} from './controls.js';
import {openGuide} from './guide.js';
import {callsOf,clock,collect,messageOf,readPage,reportText,songForReport} from './report.js';

// What went wrong on this visit, and the window that puts it into one file.
const PAUSE=60000,told=new Set();
let toldAt=-Infinity,booted=false,lastRaw=null;
const seen=new WeakSet();
export function note(error){
 // The same object, told by the engine and again by who called it.
 if(error&&typeof error==='object'){if(seen.has(error))return journal.errors.at(-1)?.text??'';seen.add(error);}
 // The same error in every frame costs one comparison.
 const raw=error+'\n'+(error?.stack??'');
 if(raw===lastRaw&&journal.errors.length){const last=journal.errors.at(-1);last.times++;last.at=Date.now();return last.text;}
 let text='An error that could not be read',calls=[];
 try{text=messageOf(error);calls=callsOf(error);}catch{}
 keep('errors',{text,calls},e=>e.text===text&&e.calls[0]===calls[0]);lastRaw=raw;return text;
}
// An error nobody expected: one sentence and a button, once for the same error and
// once a minute at most. An error in every frame would otherwise never stop talking.
export function problem(error,said='Something went wrong. Your song is still open.'){
 const text=note(error),now=performance.now();
 if(!booted){
  $('startMsg').textContent='Clankbox could not start. Reload the page, or try another browser.';$('startReport').hidden=false;return;
 }
 if(told.has(text)||now-toldAt<PAUSE)return;
 told.add(text);toldAt=now;
 toast(said,['Report',showReport]);
}
// The engine tells of a part that stopped. The Master badge names it.
export function report(error){console.error(error);problem(error,'A part of the sound stopped working. Your song is still open.');}
export function showReport(){
 const box=el('div','problemWindow'),at=Date.now(),area=label=>{const input=field(box,label,el('textarea'));input.rows=2;input.maxLength=4000;return input;};
 modal('Report a problem').append(box);
 const happened=area('What happened?'),expected=area('What did you expect?');
 const tick=el('input'),line=el('label','reportSong'),about=el('small');tick.type='checkbox';tick.id='reportSong';
 line.append(tick,el('span','','Include this song. It helps us repeat the problem.'),about);box.append(line);
 const fold=el('details'),view=el('textarea');view.readOnly=true;view.rows=12;view.id='problemReport';view.title='The full text of the report';view.value='Collecting…';
 fold.append(el('summary','','See what is in the report'),view);
 box.append(fold,el('p','infoLine','This file is not sent by itself. The Full guide says where to send this file, and a screenshot helps.'));
 const where=el('div','helpMore');where.append(btn('Where to send it','Open the guide at the address for reports',()=>openGuide('#report')),el('span','grow','The full guide needs the internet.'));box.append(where);
 let facts=null,song=null;
 // A song that cannot be read must not stop the report.
 try{song=structuredClone(songForReport());}catch{tick.disabled=true;about.textContent='The song could not be read.';}
 const text=withSong=>reportText(facts,{happened:happened.value,expected:expected.value,at,song:withSong?song:null});
 const show=()=>{if(facts)view.value=text(tick.checked);},ready=collect().then(all=>{facts=all;show();});
 if(song)songSounds(song).then(({here,missing})=>{
  const n=here.length+missing.length;about.textContent=n?'Imported sounds are not included: '+n+'.':'This song has no imported sounds.';
 },()=>{about.textContent='Imported sounds are not included.';});
 for(const input of [happened,expected,tick])input.oninput=show;
 const say=error=>{if(error.name!=='AbortError')toast('Could not save the report. Copy it instead.');};
 $('dialogFoot').append(btn('Copy','Copy the report without the song',async()=>{
  await ready;
  try{await navigator.clipboard.writeText(text(false));toast('Report copied, without the song.');}
  catch{tick.checked=false;show();fold.open=true;view.focus();view.select();toast(keyNames('Press Ctrl + C to copy the marked text.'));}
 }),btn('Save report','Save the report as a text file',async()=>{
  await ready;
  const name='Clankbox report '+clock(at,true).replace(/:/g,'.')+'.txt';
  try{const done=await writeFile(new Blob([text(tick.checked)],{type:'text/plain'}),name,'Clankbox report',window.showSaveFilePicker?.bind(window),download);act('Report saved');toast(done?'Report saved.':'Download requested: '+name);}
  catch(error){say(error);}
 },'primary'));
 happened.focus();
}
export const started=()=>{booted=true;};
export function installProblems(){
 readPage();$('startReport').onclick=showReport;
 // An error of an image or a script of an extension is not ours and has no message.
 addEventListener('error',e=>{if(e.message)problem(e.error??e.message);});
 addEventListener('unhandledrejection',e=>{if(e.reason?.name!=='AbortError')problem(e.reason);});
 // Only what was pressed, never what it holds. ui/report.js decides which words may be shown.
 addEventListener('click',e=>{
  const b=e.target.closest?.('button,summary,[role=button],[role=menuitem]');
  // Opening a song presses the switch of the Master panel itself.
  if(b&&(e.isTrusted||b.id!=='clip'))act('Pressed',[b.title,b.getAttribute('aria-label')??'',b.textContent.slice(0,80),b.classList[0]||b.id||'a button']);
 },true);
 addEventListener('change',e=>{const s=e.target.closest?.('select');if(s)act('Chosen in a list',[s.title,s.getAttribute('aria-label')??'',s.id||s.classList[0]||'a list']);},true);
}
