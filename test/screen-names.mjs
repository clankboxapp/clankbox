import {readFileSync,readdirSync} from 'node:fs';

// Help marks what is written on the screen as {Name}. Each has to be there, letter for letter.
export function missingNames(help,screen){
 const names=new Set([...help.matchAll(/\{([^{}\n]+)\}/g)].map(m=>m[1]).filter(n=>/^[A-Z“]/.test(n)));
 return {names,missing:[...names].filter(n=>!new RegExp('[\'">]'+n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\w ]*[a-z]*\\w)').test(screen))};
}
// Made of two parts in the code.
const composed={'Save kit':"btn('Save '+noun"};
const files=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?files(dir+'/'+f.name):/\.(js|html)$/.test(f.name)&&f.name!=='help.js'?[dir+'/'+f.name]:[]);
export const screenText=()=>[...files('src/ui'),...files('src/plugins'),...files('src/core'),'src/index.html','src/style.css'].map(f=>readFileSync(f,'utf8')).join('\n')+Object.entries(composed).map(([name,code])=>readFileSync('src/ui/presets.js','utf8').includes(code)?"'"+name+"'":'').join('\n');
