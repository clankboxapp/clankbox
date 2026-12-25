import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {buildPages} from '../build.mjs';
import vm from 'node:vm';
import {blend,channelColors,colors,contrast,corners,sizes,textOn,themeCss,themeNames,themes,useTheme} from '../src/theme.js';
import {drawLevel} from '../src/ui/meter.js';
import {instrumentRegistry} from '../src/core/registry.js';

const files=readdirSync('src',{recursive:true}).map(f=>f.replaceAll('\\','/')).filter(f=>/\.(js|css|html)$/.test(f)&&!/^(checks|brand)\//.test(f)&&f!=='theme.js');
// What a loose value looks like. The theme is the only place for these.
const loose=[[/#[0-9a-f]{3,8}\b/gi,'colour'],[/\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(|\bcolor\((?=srgb|display)/gi,'colour'],
 [/font-size:\s*(?!0[;}])[\d.]/g,'font size'],[/font:[^;}"']*\d(?:px|rem|em|pt)/g,'font size'],[/font-family:\s*(?!var)/g,'font'],
 [/border-radius:(?!0[;} ])[^;}]*\d+(?:px|%)/g,'corner'],[/\bsans-serif|monospace|Consolas|Segoe/g,'font']];
const named=/(?:color|background|border(?:-color)?|outline):\s*(?:white|black|red|green|blue|gr[ae]y|orange|yellow)\b/g;
function looseIn(text,css=true){return [...loose,...(css?[[named,'colour']]:[])].flatMap(([pattern,kind])=>[...text.matchAll(pattern)].map(m=>kind+' '+m[0]));}
test('Phase 27 · no colour, corner or font stands outside the theme',()=>{
 for(const bad of ["g.fillStyle='#fff'",'a{color:rgb(1,2,3)}','a{font-size:12px}','a{font:600 11px x}','a{border-radius:4px}',"g.font='10px Consolas'",'a{color:white}'])assert.ok(looseIn(bad).length,'not found: '+bad);
 const found=files.flatMap(f=>readFileSync(join('src',f),'utf8').split('\n').flatMap((line,i)=>looseIn(line,!f.endsWith('.js')).map(x=>f+':'+(i+1)+' '+x)))
  // The pattern that recognises a colour in a song, and the entity in a page.
  // And the frozen song that links are put against, with the colours of its channels as data.
  .filter(x=>!x.startsWith('core/validation.js')&&!x.startsWith('core/link-base.js'));
 assert.deepEqual(found,[]);
});
test('Phase 27 · every variable of the stylesheet exists',()=>{
 const css=readFileSync('src/style.css','utf8'),known=new Set([...(themeCss()+css).matchAll(/(--[\w-]+)\s*:/g)].map(m=>m[1]));
 const scripts=files.filter(f=>f.endsWith('.js')).map(f=>readFileSync(join('src',f),'utf8')).join('\n');
 const used=new Set([...css.matchAll(/var\((--[\w-]+)(,)?/g)].filter(m=>!m[2]).map(m=>m[1]));
 const set=name=>scripts.includes("'"+name+"'")||['--c','--on-c','--accent','--on-accent'].includes(name);
 assert.deepEqual([...used].filter(name=>!known.has(name)&&!set(name)),[]);
});
test('Phase 27 · every colour, size and corner that a script names exists',()=>{
 const lists={colors,channelColors,sizes,corners};
 const lost=files.filter(f=>f.endsWith('.js')).flatMap(f=>[...readFileSync(join('src',f),'utf8').matchAll(/(?<![\w.])(colors|channelColors|sizes|corners)\.(\w+)/g)].filter(([,list,name])=>!(name in lists[list])).map(m=>f+' '+m[0]));
 assert.deepEqual(lost,[]);
});
// Each theme brings its own dark and light colours, so the contrast rules hold in all of them.
const inEveryTheme=check=>()=>{try{for(const name of themeNames){useTheme(name);check(name);}}finally{useTheme(themeNames[0]);}};
test('Phase 27 · text on a colour that a user picked reads at 4.5 to 1, in all themes',inEveryTheme(()=>{
 let least=99;
 for(let r=0;r<256;r+=15)for(let g=0;g<256;g+=15)for(let b=0;b<256;b+=15){
  const color='#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('');least=Math.min(least,contrast(color,textOn(color)));
 }
 assert.ok(least>=4.5,'least '+least);
}));
test('Phase 27 · what the canvases draw is readable, in all themes',inEveryTheme(theme=>{
 const {night,panel,section,chosen,stepOff}=colors,all=Object.values(channelColors);
 const pairs=[[colors.quiet,night],[colors.quiet,panel],[colors.quiet,section],[colors.quiet,chosen],[colors.text,night],[colors.text,panel],[colors.ink,colors.keyWhite],[colors.text,colors.ink]];
 for(const [a,b] of pairs)assert.ok(contrast(a,b)>=4.5,theme+' '+a+' on '+b);
 // Notes fade towards the row behind them with their velocity.
 for(const c of all)for(const v of [0,.5,1]){const shown=blend(c,colors.scaleRow,.7+.3*v);assert.ok(contrast(textOn(shown),shown)>=4.5,c+' at '+v);assert.ok(contrast(shown,colors.scaleRow)>=3,c+' at '+v+' on its row');}
 // Marks that carry a meaning.
 for(const c of [...all,colors.wave,colors.warn,colors.error,colors.on,colors.main])assert.ok(contrast(c,night)>=3&&contrast(c,stepOff)>=3,theme+' '+c+' on '+night);
}));
test('Phase 27 · meters change colour at the levels they always did',()=>{
 const drawn=(top,floor,level,zones)=>{
  const g={fillStyle:'',list:[],fillRect(x,y,w,h){this.list.push([this.fillStyle,-y,-y-h]);}};
  drawLevel(g,0,1,d=>-d,[top,floor],level,zones);return g.list;
 };
 const at=(list,d)=>list.find(([,high,low])=>d<high&&d>=low)?.[0]??'empty';
 const {wave,warn,error}=colors;
 // The rules of Phase 26.3, for each strip: Master and Mixer.
 const master=d=>d>=-3?error:d>=-12?warn:wave,mixer=d=>d>=0?error:d>=-9?warn:wave;
 for(const [top,zones,rule] of [[0,[[-12,wave],[-3,warn],[0,error]],master],[6,[[-9,wave],[0,warn],[6,error]],mixer]])
  for(const level of [-59,-30,-12,-9,-5,-3,-1,0,3,6])for(let d=-60;d<top;d+=.5)
   assert.equal(at(drawn(top,-60,level,zones),d),d<Math.min(level,top)?rule(d):'empty','level '+level+' at '+d);
});
test('Phase 27 · the page brings its fonts and logo and asks the network for nothing',async()=>{
 const page=(await buildPages())['index.html'],head=page.slice(0,page.indexOf('<script>'));
 assert.equal((head.match(/@font-face/g)??[]).length,3);
 for(const url of [...head.matchAll(/(?:src|href)=["']([^"']+)|url\(["']?([^"')]+)/g)].map(m=>m[1]??m[2]))assert.match(url,/^(data:|#)/);
 assert.match(head,/<link rel="icon"[^>]*href="data:image\/svg\+xml,/);
 for(const text of ['SIL OPEN FONT LICENSE Version 1.1','Bowlby','Figtree'])assert.ok(page.includes(text),text);
 assert.ok(!head.includes('{{'));
});
test('Phase 27 · new channels take the twelve new colours',()=>{
 const own=new Set(Object.values(channelColors));
 assert.equal(own.size,12);
 for(const [type,d] of Object.entries(instrumentRegistry))if(d.defaults?.color)assert.ok(own.has(d.defaults.color),type+' '+d.defaults.color);
});
test('Phase 27.9 · eight themes in the order of the list, all with the same colours to fill in',()=>{
 assert.deepEqual(themeNames,['Black Cherry','Tonic','Lime Soda','Blue Raspberry','Grape Soda','Cola','Rave Cherry','Studio']);
 const keys=Object.keys(themes['Rave Cherry']);
 for(const name of themeNames){
  assert.deepEqual(Object.keys(themes[name]),keys,name);for(const c of Object.values(themes[name]))assert.match(c,/^#[0-9A-F]{6}([0-9A-F]{2})?$/,name);
  // Glow, meters and status keep their colours. Studio has a glow and a text colour of its own.
  for(const key of ['wave','warn','error',...(name==='Studio'?[]:['on','text'])])assert.equal(themes[name][key],themes['Black Cherry'][key],name+' '+key);
 }
 assert.equal(useTheme('Root Beer'),'Black Cherry');assert.equal(useTheme('toString'),'Black Cherry');assert.equal(useTheme(null),'Black Cherry');
 assert.equal(new Set(themeNames.map(n=>themes[n].night+themes[n].panel)).size,8);
});
test('Clankbox 1.1 · Studio changes colours, headings, corners and glow, and no size or place',()=>{
 const css=themeCss(),at=css.indexOf('[data-theme="Studio"]'),own=css.slice(at,css.indexOf('}',at));
 assert.match(own,/--font-title:Figtree/);assert.match(own,/--title-weight:700/);assert.match(own,/--corner-panel:7px/);
 for(const size in sizes)assert.ok(!own.includes('--'+size.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+':'),size);
 // Its knob has a ring. The value on it and the line are easy to see.
 const has=name=>own.match(new RegExp('--'+name+':(#\\w+)'))?.[1];
 assert.equal(has('knob-ring'),themes.Studio.main);assert.ok(contrast(has('knob-ring'),has('knob-track'))>=3&&contrast(has('knob-line'),has('knob-body'))>=4.5);
 // The other themes keep the look they had.
 for(const name of themeNames.slice(1,-1))assert.ok(!new RegExp('data-theme="'+name+'"\\][^}]*--(corner|font|title|knob-body-end|knob-line|cap-line)').test(css),name);
 const round={...corners};useTheme('Studio');assert.ok(corners.panel<round.panel);useTheme(null);assert.deepEqual(corners,round);
});
test('Phase 27.9 · the page knows its theme before anything is drawn',async()=>{
 const page=(await buildPages())['index.html'],at=page.indexOf('<script>'),script=page.slice(at+8,page.indexOf('</script>',at));
 assert.ok(at<page.indexOf('<body>')&&script.length<300,'the script is not in the head');
 const run=getItem=>{const root={dataset:{}};vm.runInNewContext(script,{document:{documentElement:root},localStorage:{getItem}});return root.dataset.theme;};
 const css=page.slice(0,at),shown=name=>css.includes(':root[data-theme="'+name+'"]')?name:'Black Cherry';
 for(const name of themeNames)assert.equal(shown(run(key=>key==='clankerstudio.dock.theme'?name:null)),name);
 for(const get of [()=>null,()=>'Root Beer',()=>{throw Error('blocked');}])assert.equal(shown(run(get)),'Black Cherry');
});
test('Phase 27.9 · no script keeps a copy of the colours of a theme',()=>{
 // What stands outside every function is worked out once, before the theme is known.
 const copies=text=>text.split(/\n(?=\S)/).filter(part=>{const at=part.search(/(?<![\w.])colors\./);return at>=0&&!/=>|\bfunction\b/.test(part.slice(0,at));}).map(part=>part.slice(0,60));
 for(const bad of ["const zones=[[-9,colors.wave],[0,colors.warn]];","const x=1;\nconst rows={\n one:colors.main\n};"])assert.equal(copies(bad).length,1,bad);
 assert.deepEqual(copies("const row=i=>[colors.main][i];\nfunction f(){\n return colors.on;\n}"),[]);
 assert.deepEqual(files.filter(f=>f.endsWith('.js')).flatMap(f=>copies(readFileSync(join('src',f),'utf8')).map(x=>f+' '+x)),[]);
});
