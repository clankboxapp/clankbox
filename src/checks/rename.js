// Phase 26: the app is called Clankbox. Everything saved under its two earlier
// names still opens.
import {$} from '../ui/dom.js';
import {projectDocument} from '../ui/projects.js';
import {FORMATS} from '../core/format.js';
import {buildBank,parseBank} from '../storage/library.js';
import {showPane} from '../ui/dock.js';

export async function renameChecks({test,assert,loadDocument}){
 await test('Phase 26 · songs and backups with all three names open, and a save changes only the name',async()=>{
  assert(FORMATS.join()==='Clankbox,ClankerStudio,Pulse Studio','names '+FORMATS);
  const start=projectDocument();assert(start.format==='Clankbox'&&start.version===9,'a save writes '+start.format+' v'+start.version);
  for(const format of FORMATS){
   const doc={...structuredClone(start),format};await loadDocument(doc);
   assert(JSON.stringify(projectDocument())===JSON.stringify({...doc,format:'Clankbox'}),format+' changed more than its name');
  }
  let refused='';try{await loadDocument({...start,format:'Clank Box'});}catch(e){refused=e.message;}
  assert(refused==='Expected a Clankbox project file.','another format '+refused);
  // The signature is as it was, so every earlier build reads new backups too.
  const bank=await buildBank();assert(await bank.slice(0,8).text()==='CLANKBK1','signature');
  for(const signature of ['CLANKBK1','PULSEBN1'])assert(Array.isArray((await parseBank(new Blob([signature,bank.slice(8)]))).entries),signature);
 });
 await test('Phase 26 · the panels, their buttons and the page title carry the new names',async()=>{
  const names={rack:'Beat Grid',arrange:'Timeline'},buttons={viewRack:'Beat Grid',viewPlaylist:'Timeline',pat:'Pattern',song:'Song'};
  try{
   for(const [pane,name] of Object.entries(names)){showPane(pane);assert($(pane).querySelector('h2').textContent.trim()===name,pane+' heading '+$(pane).querySelector('h2').textContent);}
   for(const [id,name] of Object.entries(buttons))assert($(id).textContent.startsWith(name),id+' '+$(id).textContent);
   assert($('viewRack').textContent.endsWith('F6')&&$('viewPlaylist').textContent.endsWith('F5'),'keys');
   assert(document.title.startsWith('Clankbox')&&document.querySelector('.brand').textContent==='Clankbox','title '+document.title);
  }finally{showPane('rack');}
 });
}
