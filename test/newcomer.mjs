// The way of docs/FIRST-PLUGIN.md in a scratch copy: new, dev, a changed line, mistakes, check.
// Needs Chrome or Edge. The last part, a real page, needs Playwright too.   node test/newcomer.mjs
import {cpSync,mkdtempSync,readFileSync,realpathSync,renameSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {strict as assert} from 'node:assert';

const root=fileURLToPath(new URL('../',import.meta.url)),dir=realpathSync(mkdtempSync(join(tmpdir(),'clankbox-newcomer ')));
const node=(...args)=>new Promise(done=>{const child=spawn(process.execPath,args,{cwd:dir});let said='';child.stdout.on('data',x=>said+=x);child.stderr.on('data',x=>said+=x);child.on('close',code=>done({code,said}));});
const read=file=>readFileSync(join(dir,file),'utf8');
// Editors save in two ways: into the file, or as a new file that then gets the name of the old one. Both take turns here.
let saves=0;const write=(file,text)=>{const to=join(dir,file);if(saves++%2)writeFileSync(to,text);else{writeFileSync(to+'.tmp',text);renameSync(to+'.tmp',to);}};
const swap=(file,a,b)=>{const was=read(file),t=was.replace(a,()=>b);assert.notEqual(t,was,'nothing to change in '+file+': '+a);write(file,t);return ()=>write(file,was);};
let dev,browser;
try{
 for(const name of ['src','tools','build.mjs','package.json','docs'])cpSync(join(root,name),join(dir,name),{recursive:true,filter:f=>!/[\\/]_loose$/.test(f)});
 for(const tool of ['dev','check']){const r=await node('tools/'+tool+'.mjs');assert.equal(r.code,1);assert.match(r.said,/^One step comes first[^]*npm install/);}
 symlinkSync(join(root,'node_modules'),join(dir,'node_modules'),'junction');
 for(const args of [['synth','My Synth'],['drum','Tin Drum'],['effect','Wobble']]){const r=await node('tools/new.mjs',...args);assert.equal(r.code,0,r.said);}
 const again=await node('tools/new.mjs','synth','my synth');assert.equal(again.code,1);assert.match(again.said,/already a plugin/);
 // The guide changes a line that is really there.
 const guide=read('docs/FIRST-PLUGIN.md').replaceAll('\r\n','\n'),[before,after]=[...guide.matchAll(/```js\n(.+)\n```/g)].map(m=>m[1]);
 assert(read('src/plugins/mySynth/engine.js').includes(before)&&after&&before!==after,'the line in the guide');

 // Every starting point is ready as it comes, and so is one of ours. A plugin that is not says why.
 const checked=await Promise.all([['my-synth'],['Tin Drum'],['wobble'],['chime']].map(a=>node('tools/check.mjs',...a)));
 for(const r of checked){assert.equal(r.code,0,r.said);assert.match(r.said,/Ready\./);assert.match(r.said,/The Clankbox team adds this/);assert.doesNotMatch(r.said,/ no {2}/);}
 const spoil=async(file,a,b,id,words)=>{const back=swap(file,a,b),r=await node('tools/check.mjs',id);back();assert.equal(r.code,1,r.said);assert.match(r.said,words);};
 const engine='src/plugins/mySynth/engine.js',info='src/plugins/mySynth/plugin.js',audio='src/plugins/wobble/audio.worklet.js';
 await spoil(engine,'LEVEL=.3','LEVEL=9','my-synth',/Far too loud/);
 await spoil(engine,'LEVEL=.3','LEVEL=0','my-synth',/no sound that one could hear/);
 await spoil(engine,'volume.gain.linearRampToValueAtTime(0,voice.end);\n   for(const source of sources)source.stop(voice.end);','','my-synth',/still sounds 12 seconds|goes on after the key/);
 await spoil(audio,'out[side][i]=x*','out[side][i]=.1+x*','wobble',/noise although nothing comes in/);
 await spoil(audio,'process([input],[out],p){','process([input],[out],p){for(;;);','wobble',/This never finishes/);

 // The page: a build, a mistake that names its line and keeps the page, the mended build.
 dev=spawn(process.execPath,['tools/dev.mjs','--no-open','--port=0'],{cwd:dir});let said='';dev.stdout.on('data',x=>said+=x);dev.stderr.on('data',x=>said+=x);
 const until=async(test,what)=>{const from=performance.now();while(!test()){if(performance.now()-from>30000)throw Error(what+'\n'+said);await new Promise(ok=>setTimeout(ok,50));}};
 await until(()=>/open at (\S+)/.test(said),'npm run dev does not start');
 const home=/open at (http:\S+)/.exec(said)[1],get=async path=>(await fetch(home+path)).text(),build=async()=>/app\.js\?(\w+)/.exec(await get('/app'))?.[1];
 const news=[],stream=(await fetch(home+'/news')).body.getReader();(async()=>{for(;;){const {value,done}=await stream.read().catch(()=>({done:true}));if(done)return;for(const [,m] of new TextDecoder().decode(value).matchAll(/^data: (.+)$/gm))news.push(JSON.parse(m));}})();
 await until(()=>news.length,'no news');let shown=await build();assert.equal(news[0].build,shown);
 const lineOf=(file,text)=>read(file).split('\n').findIndex(s=>s.includes(text))+1;
 for(const [file,a,b,words] of [
  [engine,'filter.connect(volume)','filter.connect(volume',/should be/],
  [info,'1800,','18000,',/starts at 18000. That is outside 200 to 8000/],
  [info,"  detune:number(","  pan:number(",/“pan” another name/],
  [info,'{tone:500}','{tome:500}',/there is no such knob/],
  [info,"choice('Wave'","chioce('Wave'",/"chioce" is not known here/],
  [audio,'(1-depth+','(1-deepth+',/"deepth" is not known here/]
 ]){
  const line=lineOf(file,a),back=swap(file,a,b),told=news.length;await until(()=>news.slice(told).some(m=>m.problems),'no message about '+b);
  const [problem]=news.at(-1).problems;assert.equal(problem.file,file);assert(Math.abs(problem.line-line)<=1,problem.file+' says line '+problem.line+' and not '+line);assert.match(problem.text,words);assert(problem.code);
  assert(said.includes(file+', line '+problem.line),'the terminal names the place');
  assert.equal(await build(),shown,'the version before stays');
  const was=news.length;back();await until(()=>news.slice(was).some(m=>m.build),'no build after the mistake was mended');
  assert.notEqual(news.at(-1).build,shown);shown=news.at(-1).build;assert.equal(await build(),shown);
 }

 // A real page: it plays after one click, keeps the song, goes on after a mistake, and opens a plugin that is made meanwhile.
 const {chromium}=createRequire(import.meta.url)('playwright');browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 // The page itself never reloads, only Clankbox inside it. Firefox needs that to play on without a new click.
 const top=await browser.newPage();await top.goto(home);await top.evaluate(()=>{window.stays=true;});
 const inside=async page=>(await page.waitForSelector('iframe')).contentFrame(),page=await inside(top),state=(from=page)=>from.evaluate(()=>({plays:document.getElementById('play').classList.contains('on'),clock:document.getElementById('position').textContent,tempo:document.getElementById('tempo').value,name:document.getElementById('projectName').textContent,window:document.getElementById('dialog').open,problem:document.getElementById('devProblem')?.textContent??'',mark:!!window.mark})).catch(()=>null);
 let s;const see=(test,what,from)=>{s=null;return until(()=>{state(from).then(x=>{s=x;});return s&&test(s);},what);};
 const fresh=async(change,test,what)=>{await page.evaluate(()=>{window.mark=true;});change();await see(s=>!s.mark&&test(s),what);};
 await page.click('#start');await see(s=>s.plays,'no sound after the click');assert.match(s.name,/ test$/);
 await page.fill('#tempo','131');await top.keyboard.press('Enter');
 await page.evaluate(()=>document.querySelector('#rows .row [title*="settings"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));await see(s=>s.window,'the window of the plugin');
 let back;await fresh(()=>{back=swap(engine,'c.tone,1)','c.tone,12)');},s=>s.plays&&s.tempo==='131'&&s.window,'the song, its sound or the window is gone after a change');
 await fresh(()=>{back();back=swap(engine,'c.tone,1)','c.toone,1)');},s=>/engine\.js, line \d+/.test(s.problem)&&!s.plays,'no message about a mistake while playing');
 await fresh(back,s=>s.plays&&!s.problem&&s.tempo==='131','the song does not go on after the mistake');
 // A new plugin opens its own song on a page where nothing was changed, and leaves a changed song alone.
 const second=await (await browser.newContext()).newPage();await second.goto(home);const other=await inside(second);await other.click('#start');await see(s=>s.plays,'no sound on the second page',other);
 await fresh(()=>node('tools/new.mjs','drum','Second Drum'),s=>s.plays&&s.tempo==='131','a new plugin took the place of a changed song');
 await see(s=>s.name==='Second Drum test','the new plugin does not open',other);
 // The keyboard still reaches Clankbox after a reload.
 await see(s=>s.plays,'the second page stopped',other);await second.keyboard.press('Space');await see(s=>!s.plays,'the space bar does nothing after a reload',other);assert.equal(await top.evaluate(()=>window.stays),true,'the page around Clankbox reloads');
}finally{
 await browser?.close();
 if(dev&&dev.exitCode===null){const gone=new Promise(ok=>dev.once('exit',ok));dev.kill();await gone;}
 rmSync(join(dir,'node_modules'),{force:true});rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:200});
}
console.log('Newcomer: three new plugins are ready, mistakes name their line, and the page keeps the song');
