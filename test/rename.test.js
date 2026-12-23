import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

// Every string of the app, so also messages no check can bring on screen.
const old=/clanker ?studio|pulse ?studio|channel rack|\brack\b|playlist|\bPAT\b|\bSONG\b/i;
// Names that stay on purpose. docs/ARCHITECTURE.md says why.
const kept=new Set(['PulseStudio','ClankerStudio-test-','ClankerStudio-writer-','clankerstudio.dock','ClankerStudio.hallAdvanced','ClankerStudio.padsAdvanced',
 // The two earlier names that saved songs may carry.
 'ClankerStudio','Pulse Studio']);
const code=/^(clankerstudio-\w*|pat|song|rack|playlist|viewPlaylist|closePlaylist|#rack|\.{1,2}\/[\w./-]+|application\/x-clankerstudio-\w+|\s*class ClankerStudioCrusher[^]*)$/;
// The everyday word "song" is fine. Only the old button in capitals is not.
const bad=text=>old.test(text.replace(/\b[Ss]ongs?\b/g,''))&&!/^\s*$/.test(text);
function strings(source){
 const found=[];
 for(let i=0;i<source.length;i++){
  const c=source[i];
  if(c==='/'&&source[i+1]==='/'){i=source.indexOf('\n',i);if(i<0)break;continue;}
  if(c!=="'"&&c!=='"'&&c!=='`')continue;
  let j=i+1;while(j<source.length&&source[j]!==c&&(c==='`'||source[j]!=='\n')){if(source[j]==='\\')j++;j++;}
  found.push(source.slice(i+1,j));i=j;
 }
 return found;
}
test('Phase 26 · no text of the app says ClankerStudio, Channel rack, Playlist, PAT or SONG',()=>{
 const wrong=[],used=new Set();
 for(const file of readdirSync('src',{recursive:true}).map(f=>f.replaceAll('\\','/')).filter(f=>f.endsWith('.js')&&!f.startsWith('checks/')))
  for(const text of strings(readFileSync('src/'+file,'utf8'))){
   if(kept.has(text)){used.add(text);continue;}
   if(bad(text)&&!code.test(text))wrong.push(file+': '+text.slice(0,120));
  }
 const page=readFileSync('src/index.html','utf8').replace(/<(style|script)>[^]*?<\/\1>/g,'').replace(/ (id|class|for|data-[\w-]+)="[^"]*"/g,'');
 for(const line of page.split('\n'))if(bad(line))wrong.push('index.html: '+line.trim().slice(0,160));
 assert.deepEqual(wrong,[]);assert.equal(used.size,kept.size,'an exception is no longer needed');
 // The search itself finds the old names.
 for(const text of ['Drag to the rack','Close Playlist','Switch to PAT','one bar in SONG','ClankerStudio help'])assert(bad(text),text);
});
