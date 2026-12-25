// npm run new: makes the folder of a plugin that already works. With words after it, it asks nothing:
// npm run new -- synth "My Synth"
import {cpSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {className,folderName} from './names.mjs';

const kinds={synth:'an instrument that holds notes',drum:'an instrument for single hits',effect:'an effect for the Mixer'},LONGEST=40;
const plugins=new URL('../src/plugins/',import.meta.url),starts=new URL('starts/',import.meta.url);

// What is wrong with a name, or nothing.
export function nameTrouble(label){
 const id=folderName(label);
 if(!label.trim())return 'Give it a name.';
 if(label.length>LONGEST)return 'Take a shorter name, with at most '+LONGEST+' characters.';
 if(!/[A-Za-z]/.test(id))return 'Use at least one letter from A to Z, because the folder is named after it.';
 const taken=readdirSync(plugins).find(name=>name.toLowerCase()===id.toLowerCase())??builtIn().find(name=>name.toLowerCase()===id.toLowerCase());
 return taken?'There is already a plugin called '+taken+'. Take another name.':'';
}
// The plugins inside Clankbox have no folder. Their IDs stand in the tables of the format.
function builtIn(){return [...readFileSync(new URL('../docs/FORMAT-PLUGINS.md',import.meta.url),'utf8').matchAll(/^\| `(\w+)` \| \d/gm)].map(m=>m[1]);}
export function make(kind,label){
 const id=folderName(label),to=new URL(id+'/',plugins),said=label.trim().replaceAll('\\','\\\\').replaceAll("'","\\'");
 cpSync(new URL(kind+'/',starts),to,{recursive:true});
 for(const file of readdirSync(to)){
  const at=new URL(file,to),text=readFileSync(at,'utf8');
  writeFileSync(at,text.replaceAll("'NAME'",()=>"'"+said+"'").replaceAll('NAME',()=>label.trim()).replaceAll('CLASS',className(id)).replaceAll("'ID'","'"+id+"'"));
 }
 return id;
}
async function ask(){
 const lines=createInterface({input:process.stdin}),answers=lines[Symbol.asyncIterator](),leave=()=>{console.log('\nNothing was made.');process.exit(1);};
 process.on('SIGINT',leave);
 const until=async(question,good)=>{
  for(;;){
   process.stdout.write(question);const {value,done}=await answers.next();if(done)leave();
   const result=good(value.trim());if(result!==undefined)return result;
  }
 };
 const label=await until('What is it called? ',a=>{const wrong=nameTrouble(a);if(wrong){console.log(wrong);return undefined;}return a;});
 const instrument=await until('Is it an instrument or an effect? Type i or e: ',a=>/^i/i.test(a)?true:/^e/i.test(a)?false:undefined);
 const kind=instrument?await until('Start from a simple synth or from a drum? Type s or d: ',a=>/^s/i.test(a)?'synth':/^d/i.test(a)?'drum':undefined):'effect';
 lines.close();return {kind,label};
}
if(process.argv[1]&&realpathSync(fileURLToPath(import.meta.url))===realpathSync(process.argv[1])){
 const [first,...rest]=process.argv.slice(2),stop=text=>{console.log(text);process.exit(1);};
 if(first&&!Object.hasOwn(kinds,first)||first&&!rest.length)
  stop('Say what to start from and a name, for example:\n\n  npm run new -- synth "My Synth"\n\n'+Object.entries(kinds).map(([k,about])=>'  '+k.padEnd(8)+about).join('\n')+'\n\nOr type only npm run new, and it asks.');
 const wanted=first?{kind:first,label:rest.join(' ')}:await ask(),wrong=nameTrouble(wanted.label);
 if(wrong)stop(wrong);
 const id=make(wanted.kind,wanted.label);
 console.log('\n'+wanted.label.trim()+' is ready in the folder src/plugins/'+id+':');
 for(const file of readdirSync(new URL(id+'/',plugins)).sort((a,b)=>(b==='plugin.js')-(a==='plugin.js')))console.log('  '+file.padEnd(18)+(file==='plugin.js'?'its name, knobs and presets':'its sound'));
 console.log('\nHear it now:\n\n  npm run dev\n\nThen change a line marked with → and save the file.');
}
