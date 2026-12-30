// Saves everything a browser keeps with an earlier archive, then opens it with
// this build in the same profile and at the same address. Both pages are driven
// through their own controls. Needs a Chromium browser and Playwright.
// node test/upgrade.mjs [--browser=chrome,edge] [--from="ClankerStudio Phase 25.6"]
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {strict as assert} from 'node:assert';
import {shownVersion} from '../build.mjs';
import {asNine} from './as-nine.mjs';
import {executable} from './browser.mjs';
import {previousArchive} from './plan.mjs';

const option=(name,fallback)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3)??fallback;
const version=shownVersion(JSON.parse(readFileSync('package.json')).version);
const from=option('from',previousArchive(version,readdirSync('.')));
function tone(){
 const n=12000,b=Buffer.alloc(44+n*2);
 b.write('RIFF');b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
 b.writeUInt32LE(24000,24);b.writeUInt32LE(48000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++)b.writeInt16LE(Math.round(12000*Math.sin(i*.11)*(1-i/n)),44+i*2);
 return b;
}
// The page falls back to downloads, which are kept instead.
const prepare=()=>{
 window.showSaveFilePicker=undefined;window.kept=[];
 const make=URL.createObjectURL;URL.createObjectURL=blob=>{window.kept.push(blob);return make.call(URL,blob);};
 const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(!this.download)click.call(this);else window.keptName=this.download;};
};
async function visit(page,url){
 await page.goto(url);
 // From then on the small button starts with an example, and not with the work that was left.
 await page.waitForFunction(()=>getComputedStyle(document.getElementById('studio')).visibility==='visible');
 await page.click('#start');await page.waitForFunction(()=>document.getElementById('overlay').hidden);
}
async function kept(page,type,action){
 await page.evaluate(()=>{window.kept.length=0;});await action();
 await page.waitForFunction(t=>window.kept.some(b=>b.type.includes(t)),type,{timeout:60000});
 return page.evaluate(async t=>{
  const bytes=new Uint8Array(await window.kept.find(b=>b.type.includes(t)).arrayBuffer());let s='';
  for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return btoa(s);
 },type).then(s=>Buffer.from(s,'base64'));
}
// Since 28.3 a song with own sounds asks which file to write. Since 1.7 it has one choice when none of them is here any more.
const songOf=async page=>JSON.parse(await kept(page,'json',async()=>{
 await page.click('#saveFile');const only=page.locator('#dialog .projectChoice',{hasText:/^(Song only|Save anyway.*without your own sounds)/});
 await page.waitForFunction(()=>window.kept.length||document.querySelector('#dialog .projectChoice, #licenceReview'));
 if(await only.count())await only.click();
 await page.waitForFunction(()=>window.kept.length||document.querySelector('#licenceReview'));
 const go=page.locator('#licenceReview button:has-text("Continue")');if(await go.count())await go.click();
}));
const wavOf=page=>kept(page,'wav',async()=>{
 await page.click('#exportNow');await page.selectOption('#dialog select >> nth=0','song');await page.selectOption('#dialog select >> nth=2','0');await page.click('#dialog button:has-text("Export WAV")');
}).then(async wav=>{await page.evaluate(()=>{const d=document.getElementById('dialog');if(d.open)d.close();});return wav;});
const close=page=>page.evaluate(()=>{const d=document.getElementById('dialog');if(d.open)d.close();});
const named=(page,text)=>page.waitForFunction(t=>document.getElementById('projectName').textContent.startsWith(t),text);
const said=page=>page.evaluate(()=>document.getElementById('toast').textContent+(document.getElementById('dialog').open?document.getElementById('dialog').textContent:''));
const toast=(page,text)=>page.waitForFunction(t=>document.getElementById('toast').textContent.includes(t),text);

async function before(page,url){
 await visit(page,url);
 await page.click('#openProject');await page.setInputFiles('#loadProjectFile','test/fixtures/phase15.json');
 await page.waitForFunction(()=>!document.getElementById('dialog').open);await page.waitForTimeout(500);
 await page.setInputFiles('#audioFiles',{name:'Upgrade tone.wav',mimeType:'audio/wav',buffer:tone()});
 await page.waitForFunction(()=>document.getElementById('browser').textContent.includes('Upgrade tone'),null,{timeout:20000});
 await close(page);
 // An automation clip on the level of the first channel.
 await page.locator('#rows .row').first().locator('[title*="Right-click to automate"]').first().click({button:'right'});
 await page.locator('text=Create automation clip').first().click();
 await page.click('#viewRack');
 for(const [plugin,name] of [['tripleOsc','Upgrade lead'],['drumPads','Upgrade kit']]){
  await page.click('#add');await page.click('#dialog [data-plugin='+plugin+']');
  const tools=page.locator('#dialog .presetTools:visible,.padPanel .presetTools:visible').first();
  if(!await tools.waitFor({timeout:1500}).then(()=>true,()=>false))await page.locator('#rows .row').last().locator('.channel').dblclick();
  await tools.locator('input').fill(name);await tools.locator('.savePreset').click();await toast(page,'saved');
  await close(page);await page.keyboard.press('Escape');
 }
 await page.click('#layoutSwitch');await page.selectOption('#dialog select >> nth=0','cols');
 await page.selectOption('#dialog select >> nth=1','rack');await page.selectOption('#dialog select >> nth=2','mixer');
 await page.click('#dialog button:has-text("Apply layout")');
 await page.click('#saveNow');await page.waitForFunction(()=>/^Saved .* in this browser/.test(document.getElementById('toast').textContent)&&document.getElementById('toast').getClientRects().length);
 const saved=await songOf(page),wav=await wavOf(page);
 assert(saved.project.channels.some(c=>c.macros.length)&&saved.project.playlist.clips.some(c=>c.type==='automation'),'the song needs macros and automation');
 await page.locator('#rows [data-i="3"]').first().click();
 await page.evaluate(async()=>{
  Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));
  await new Promise(ok=>setTimeout(ok,600));delete document.hidden;
 });
 return {saved,wav,unsaved:await songOf(page)};
}
// Phase 26.1 changed how an export with a Classic limiter begins, so songs of
// older builds are compared from their first second on.
const skip=previousArchive('26.1',[from])?48000:0;
function apart(a,b,first=0){
 assert.equal(a.length,b.length,'WAV length');let most=0,peak=0;
 for(let i=44+6*first;i+2<a.length;i+=3){const v=a.readIntLE(i,3);peak=Math.max(peak,Math.abs(v));most=Math.max(most,Math.abs(v-b.readIntLE(i,3)));}
 assert(peak>1e5,'silent WAV');return most;
}
// Phase 27.7 moved each hit by less than a sample, and 27.8 gave every drum hit the
// same wave, so a kick and a bass add up differently (0.52 dB in one second here). The
// level of an older song is compared, second by second. From 27.8 on every sample is too.
// Two exports of 27.8 itself differ here by up to 1070 of 24 bits (−78 dB), because Chrome
// adds parallel sounds in no fixed order.
const moved=!!previousArchive('27.8',[from]);
function levelApart(a,b,first=0){
 assert.equal(a.length,b.length,'WAV length');let most=0,count=0;
 for(let i=44+6*first;i+6*48000<=a.length;i+=6*48000){
  const level=x=>{let sum=0;for(let k=i;k<i+6*48000;k+=3)sum+=(x.readIntLE(k,3)/8388608)**2;return 10*Math.log10(sum/96000);},[p,q]=[level(a),level(b)];
  if(Math.max(p,q)>-50){count++;most=Math.max(most,Math.abs(p-q));}
 }
 assert(count,'silent WAV');return most;
}
// Only the name of the app may differ, the build that saved the song, and what
// format 9 adds.
const same=(now,old,label)=>assert.deepEqual({...now,format:0,savedBy:0},{...asNine(old),format:0,savedBy:0},label);
async function after(page,url,old){
 await visit(page,url);const done=[];
 assert(await page.locator('#mixer').isVisible()&&await page.locator('#rack').isVisible(),'window layout');done.push('window layout');
 await page.locator('#browser button:has-text("Sounds")').first().click();
 await page.waitForFunction(()=>document.getElementById('browser').textContent.includes('Upgrade tone'));done.push('imported sound');
 await page.click('#overlay',{timeout:300}).catch(()=>{});
 await page.click('#projects');await page.locator('#dialog .fileRow button:has-text("Open")').first().click();
 await page.waitForFunction(()=>!document.getElementById('dialog').open);await page.waitForTimeout(500);
 // Since 1.0.1 a song with clips opens in Song, whatever was on when it was saved.
 const song=await songOf(page),{clips}=old.saved.project.playlist;assert(clips.some(c=>c.type!=='automation'),'no clips');
 same(song,{...old.saved,project:{...old.saved.project,mode:'song'}},'saved song');done.push('song, unchanged except for its app name ('+song.format+')');
 const now=await wavOf(page),level=levelApart(now,old.wav,skip),most=moved?0:apart(now,old.wav,skip);
 assert(level<=(moved?.75:.01)&&most<=4000,'song sounds different by '+level+' dB, '+most+' of 24 bits');done.push('same sound with its automation and macros'+(skip?' after the first second':'')+' (largest difference '+level.toFixed(4)+' dB in any second'+(moved?'':', '+most+' of 24 bits')+')');
 // A saved macro still moves its targets, and the shortcuts still work.
 const row=page.locator('#rows .row').first();
 await row.locator('.channel').click({button:'right'});await page.locator('text=Macro knobs').first().click();
 const macro=page.locator('#dialog [role=slider]').first();
 await macro.focus();for(let i=0;i<3;i++)await page.keyboard.press('ArrowDown');
 await close(page);
 // A macro acts on the sound and leaves the saved value of its target alone.
 assert(apart(await wavOf(page),old.wav)>1000,'the macro moves nothing');done.push('macro');
 for(const [key,pane] of [['F5','arrange'],['F6','rack'],['F7','roll'],['F9','mixer']]){
  await page.keyboard.press(key);await page.waitForFunction(id=>document.getElementById(id).getClientRects().length>0,pane,{timeout:3000});
 }
 done.push('shortcuts F5, F6, F7 and F9');
 for(const [kind,name] of [['tripleOsc','Upgrade lead'],['drumPads','Upgrade kit']]){
  await page.keyboard.press('F6');await page.click('#add');await page.click('#dialog [data-plugin='+kind+']');
  const tools=page.locator('#dialog .presetTools:visible,.padPanel .presetTools:visible').first();
  if(!await tools.waitFor({timeout:1500}).then(()=>true,()=>false))await page.locator('#rows .row').last().locator('.channel').dblclick();
  assert((await tools.locator('select').textContent()).includes(name),name);await close(page);await page.keyboard.press('Escape');
 }
 done.push('preset','kit');
 return done;
}
for(const name of option('browser','chrome').split(',')){
 // Firefox would ignore the temporary folder and start with the profile of whoever sits here.
 if(!['chrome','edge'].includes(name))throw Error('Only chrome and edge. '+name+' was not started.');
 const {chromium}=createRequire(import.meta.url)('playwright'),dir=mkdtempSync(join(tmpdir(),'clankbox-upgrade-'));
 let root=from;
 const server=createServer((q,r)=>{if(q.url!=='/')return r.writeHead(204).end();r.setHeader('Content-Type','text/html;charset=utf-8');r.setHeader('Cache-Control','no-store');r.end(readFileSync(join(root,'index.html')));});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/',errors=[];
 const session=async run=>{
  const c=await chromium.launchPersistentContext(dir,{executablePath:executable(name),headless:true,viewport:{width:1440,height:900},args:['--autoplay-policy=no-user-gesture-required']});
  try{const page=c.pages()[0];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(6000);await page.addInitScript(prepare);return await run(page);}finally{await c.close();}
 };
 try{
  const old=await session(page=>before(page,url));root='.';
  const recovered=await session(async page=>{
   await page.goto(url);
   // Since 1.1 the large button goes on with the last session, and the small one is only there for another song.
   await page.waitForFunction(()=>['recover','goOn'].some(id=>document.getElementById(id)?.getClientRects().length));await page.click(await page.isVisible('#recover')?'#recover':'#goOn');await page.waitForFunction(()=>document.getElementById('overlay').hidden);await page.waitForTimeout(500);
   return songOf(page);
  });
  same(recovered,old.unsaved,'recovery copy');assert.notDeepEqual(recovered.project,old.saved.project,'the copy holds no unsaved work');
  const done=await session(page=>after(page,url,old));assert.deepEqual(errors,[]);
  // The way back: what this build saves also opens there, once that build knows the format.
  if(!previousArchive('26.2',[from])){
   const mine=await session(async page=>{await visit(page,url);await page.setInputFiles('#loadProjectFile',{name:'locked.json',mimeType:'application/json',buffer:readFileSync('test/locked/v9.json')});await named(page,'Locked: every field');await close(page);return songOf(page);});
   root=from;
   await session(async page=>{
    await visit(page,url);await page.setInputFiles('#loadProjectFile',{name:'back.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(mine))});
    await named(page,'Locked: every field');assert.doesNotMatch(await said(page),/newer|needs Clankbox/i);await close(page);
    const back=await songOf(page);assert.deepEqual({...back,savedBy:0},{...mine,savedBy:0},'a song of this build in '+from);
    if(!previousArchive('28.3',[from])){
     await page.setInputFiles('#loadProjectFile',{name:'song.clankbox',mimeType:'application/octet-stream',buffer:readFileSync('test/locked/song.clankbox')});
     await named(page,'Locked: a song with its sound');assert.doesNotMatch(await said(page),/newer|missing/i);
    }
   });
   assert.deepEqual(errors,[]);done.push('and a song of '+version+' opens in the older build with every field');
  }
  console.log(name+': '+from+' → '+version+' at one address kept: recovery copy, '+done.join(', ')+'.');
 }finally{server.close();rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200});}
}
