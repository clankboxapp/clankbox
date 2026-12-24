// Serve only the built test page on loopback. Each launch owns a fresh profile.
// Results come from the same test.html a developer opens by hand.
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {existsSync,readFileSync,mkdtempSync,writeFileSync} from 'node:fs';
import {rm} from 'node:fs/promises';
import {join,resolve,delimiter} from 'node:path';
import {tmpdir,homedir} from 'node:os';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {compareGolden,compareWorklets} from './golden.mjs';
import {groupOf,groups} from '../src/checks/groups.js';

const require=createRequire(import.meta.url);
const available=['chrome','edge','firefox'];
// Minutes a browser may take for its checks. --limit=N sets another one.
export function minutes(args,normal=15){
 const text=args.find(arg=>arg.startsWith('--limit='))?.slice('--limit='.length);
 if(text===undefined)return normal;
 if(!(Number(text)>0)||!/^\d+(\.\d+)?$/.test(text))throw Error('Use --limit=N with the minutes a browser may take.');
 return Number(text);
}
// A run that takes too long is an answer, so it is not tried again.
const tooLong=(name,limit,at)=>Object.assign(Error(name+' stopped after '+limit+' min. It was running: '+(at?at.current+' ('+at.done+' checks were done)':'nothing yet')),{limit:true});
export function executable(name){
 const win={chrome:'Google/Chrome/Application/chrome.exe',edge:'Microsoft/Edge/Application/msedge.exe',firefox:'Mozilla Firefox/firefox.exe'};
 const mac={chrome:'Google Chrome',edge:'Microsoft Edge',firefox:'Firefox'};
 const bin={chrome:['google-chrome','google-chrome-stable'],edge:['microsoft-edge','microsoft-edge-stable'],firefox:['firefox']};
 const env=process.env,override=env[name.toUpperCase()+'_BIN'];
 if(override){
  if(!existsSync(override))throw Error('Missing executable '+override);
  return resolve(override);
 }
 const candidates=[env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA].filter(Boolean).map(dir=>join(dir,win[name]));
 for(const base of ['/Applications',join(homedir(),'Applications')])
  candidates.push(join(base,mac[name]+'.app','Contents/MacOS',name==='firefox'?'firefox':mac[name]));
 for(const dir of (env.PATH||'').split(delimiter).filter(Boolean))
  for(const cmd of bin[name])candidates.push(join(dir,cmd+(process.platform==='win32'?'.exe':'')));
 return candidates.find(p=>existsSync(p));
}

async function chromiumRun(name,bin,url,golden,limit){
 let chromium;
 try{({chromium}=require('playwright'));}
 catch{throw Error('Install optional test tooling with npm install --no-save playwright');}
 const browser=await chromium.launch({executablePath:bin,headless:true,args:['--autoplay-policy=no-user-gesture-required']});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  console.log(browser.version());
  await page.goto(url);
  if(golden){
   await page.waitForFunction(()=>window.goldenHost,null,{timeout:30000});
   const pages=[page];
   while(pages.length<5){
    const more=await (await browser.newContext()).newPage();more.on('pageerror',e=>errors.push(String(e)));
    await more.goto(url);await more.waitForFunction(()=>window.goldenHost,null,{timeout:30000});pages.push(more);
   }
   await compareGolden(pages);
   if(errors.length)throw Error(errors.join('\n'));
   return;
  }
  try{await page.waitForFunction(()=>window.__testResults?.done,null,{timeout:limit*60000});}
  catch(error){
   if(error.name!=='TimeoutError')throw error;
   // A page that hangs cannot answer.
   const at=page.evaluate(()=>window.__testResults&&{current:window.__testResults.current,done:window.__testResults.tests.length});
   throw tooLong(name,limit,await Promise.race([at.catch(()=>null),new Promise(ok=>setTimeout(ok,5000,null))]));
  }
  const result=await page.evaluate(()=>window.__testResults);
  if(errors.length){result.errors.push(...errors);result.failed+=errors.length;}
  return result;
 }finally{await browser.close();}
}

// Stock Firefox does not expose Playwright's patched Firefox protocol.
async function firefoxRun(bin,url,result,limit,running){
 const dir=mkdtempSync(join(tmpdir(),'clankerstudio-firefox-'));
 let child,timer,silent;
 try{
  writeFileSync(join(dir,'user.js'),'user_pref("media.autoplay.default",0);\nuser_pref("browser.shell.checkDefaultBrowser",false);\nuser_pref("browser.startup.homepage_override.mstone","ignore");\nuser_pref("media.volume_scale","0.0");');
  child=spawn(bin,['-headless','-no-remote','-profile',dir,url],{windowsHide:true,stdio:'ignore'});
  return await Promise.race([result,once(child,'exit').then(()=>{throw Error('Firefox closed early');}),
   // In a milestone two of nine browsers started and never opened the page. That gets the second try.
   new Promise((_,reject)=>{silent=setTimeout(()=>{if(!running.at)reject(Error('Firefox did not start a check in 2 minutes'));},120000);}),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(tooLong('firefox',limit,running.at)),limit*60000);})]);
 }finally{
  clearTimeout(timer);clearTimeout(silent);
  if(child?.pid&&child.exitCode===null&&child.signalCode===null){
   const closed=once(child,'exit');child.kill();await closed;
  }
  // Windows may hold a file of the profile a while longer. That is no reason to lose the results.
  await rm(dir,{recursive:true,force:true,maxRetries:20,retryDelay:250}).catch(error=>console.warn('Left behind: '+dir+' ('+error.code+')'));
 }
}

function replaceOnce(html,mark,next){
 if(html.split(mark).length!==2)throw Error('Missing or ambiguous test hook '+mark);
 return html.replace(mark,()=>next);
}
export async function launch(name,{phase='',golden=false,isolated=false,skip=[],part='',only=isolated?'Phase 12 · 16 active':'',limit=15}={}){
 const bin=executable(name);
 if(!bin){console.log(name+': skipped (not installed)');return null;}
 console.log(name,golden?'audio references':isolated?'isolated timing':'in-page '+phase+(part?'part '+part:''));
 let html=readFileSync('test.html','utf8');const shipped=readFileSync('index.html','utf8');
 if(golden){
  // Only the in-memory test response exposes the existing engine to Node.
  const mark='const base = projectDocument();';
  html=replaceOnce(html,mark,mark+'window.goldenHost={base,loadDocument,projectDocument,renderAudio,traced,ready:engine.workletsReady};await new Promise(()=>{});');
 }
 let finish;const running={at:null};
 const result=new Promise(ok=>finish=ok);
 if(name==='firefox'){
  const report='<script>let told="";const poll=setInterval(()=>{const r=window.__testResults;if(r?.current&&r.current!==told){told=r.current;fetch("/running",{method:"POST",body:JSON.stringify({current:told,done:r.tests.length})});}if(r?.done){clearInterval(poll);fetch("/result",{method:"POST",body:JSON.stringify(window.__testResults)})}},250);</script>';
  html=replaceOnce(html,'</body>',report+'</body>');
 }
 const server=createServer((req,res)=>{
  if(req.url==='/running'&&req.method==='POST'&&req.headers.origin===origin){
   let text='';req.on('data',chunk=>text+=chunk);req.on('end',()=>{try{running.at=JSON.parse(text);}catch{}res.end('ok');});
  }else if(req.url==='/result'&&req.method==='POST'&&req.headers.origin===origin){
   let text='';req.on('data',chunk=>text+=chunk);
   req.on('end',()=>{try{finish(JSON.parse(text));res.end('ok');}catch{res.writeHead(400).end();}});
  }else if(req.url==='/index.html'){
   // The look checks open the shipped page in a frame.
   res.setHeader('Content-Type','text/html;charset=utf-8');res.end(shipped);
  }else if(req.url.startsWith('/?test')){
   res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);
  }else res.writeHead(204).end();
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 const url=origin+'/?test'+(phase?'='+encodeURIComponent(phase):'')+(skip.length?'&skip='+skip:'')+(part?'&part='+part:'')+(only?'&only='+encodeURIComponent(only):'');
 const started=performance.now();
 try{
  const r=name==='firefox'?await firefoxRun(bin,url,result,limit,running):await chromiumRun(name,bin,url,golden,limit);
  if(golden)return true;
  console.log(name+': '+r.passed+' passed, '+r.failed+' failed');
  for(const t of r.tests.filter(t=>!t.ok))console.error(name+' FAILED · '+t.name,t.error,t.stack);
  for(const error of r.errors)console.error(name+' runtime error',error);
  for(const metric of r.metrics)if(/^Phase (1[6-9]|[2-9]\d)/.test(metric[0])||['16 inserts peak ms','Off limiter steady peak / cap fraction'].includes(metric[0]))console.log(JSON.stringify(metric));
  if(!r.tests.length)throw Error('No tests matched'+(phase?' phase '+phase:'')+(only?' “'+only+'”':''));
  report(name,r,(performance.now()-started)/1000);
  return r;
 }finally{server.close();server.closeAllConnections();}
}

// Where the time went, so that a slow check is noticed when it is added.
function report(name,r,seconds){
 if(r.skipped.length){
  const count={};for(const test of r.skipped){const id=groupOf(test);count[id]=(count[id]??0)+1;}
  console.log(name+' skipped '+r.skipped.length+': '+Object.entries(count).map(([id,n])=>groups[id].label+' '+n).join(', '));
 }
 console.log(name+' slowest: '+[...r.tests].sort((a,b)=>(b.ms??0)-(a.ms??0)).slice(0,10).map(t=>'\n  '+((t.ms??0)/1000).toFixed(1)+' s  '+t.name).join(''));
 console.log(name+' total: '+seconds.toFixed(0)+' s for '+r.tests.length+' checks');
}

export function repeatCount(args){
 const flags=args.filter(arg=>arg==='--repeat'||arg.startsWith('--repeat='));
 if(!flags.length)return 1;
 const value=flags[0].slice('--repeat='.length);
 if(flags.length!==1||!/^[1-9]\d*$/.test(value)||!Number.isSafeInteger(Number(value)))
  throw Error('Use --repeat=N with a positive whole number.');
 return Number(value);
}

export function summarize(runs){
 const summary={passed:0,failed:0,clean:0,failures:new Map()};
 for(const run of runs){
  summary.passed+=run.passed;summary.failed+=run.failed;
  if(!run.failed)summary.clean++;
  const names=new Set([...run.tests.filter(t=>!t.ok).map(t=>t.name),...run.errors.map(e=>'runtime · '+e)]);
  for(const name of names)summary.failures.set(name,(summary.failures.get(name)||0)+1);
 }
 return summary;
}
function printSummary(name,runs){
 const {passed,failed,clean,failures}=summarize(runs);
 const percent=value=>(value*100).toFixed(2)+'%';
 console.log(name+' total: '+clean+'/'+runs.length+' clean runs ('+percent(clean/runs.length)+'), '+
  passed+' passed, '+failed+' failed ('+percent(passed/(passed+failed))+' pass rate)');
 for(const [test,count] of failures){
  console.error(name+' · '+test+' · failed in '+count+'/'+runs.length+' runs, '+percent(1-count/runs.length)+' clean');
 }
}
export async function suites({names=available,phase='',golden=false,onlyGolden=false,isolated=false,repeat=1,skip=[],part,only,limit}={}){
 const results={},broken=[];
 if(golden||onlyGolden){
  compareWorklets();
  if(!await launch('chrome',{golden:true})){
   if(onlyGolden)throw Error('Chrome required for golden renders');
   console.warn('Skipped browser goldens. Install Chrome to compare the reference audio.');
  }
  if(onlyGolden)return results;
 }
 for(const name of names){
  if(!available.includes(name))throw Error('Unknown browser '+name);
  const runs=[],seen=new Set();
  for(let i=1;i<=repeat;i++){
   if(repeat>1)console.log(name+' run '+i+'/'+repeat);
   // One browser that starts slowly or not at all must not cost the results of
   // the others. It gets a second try, and the run still fails without it.
   let result=null;
   for(const last of [false,true])try{result=await launch(name,{phase,isolated,skip,part,only,limit});break;}
   catch(error){
    if(error.limit){console.error(error.message);broken.push(name);break;}
    console.error(name+(last?' could not run: ':' did not finish, trying again: ')+error.message.split('\n')[0]);if(last)broken.push(name);
   }
   if(!result)break;
   runs.push(result);
   // Do not keep retrying a known, reproducible failure.
   const errors=new Set([...result.tests.filter(t=>!t.ok).map(t=>t.name+' · '+t.error),...result.errors]);
   for(const error of errors){
    if(seen.has(error)){printSummary(name,runs);throw Error(name+' repeated failure: '+error);}
    seen.add(error);
   }
  }
  if(!runs.length)continue;
  if(repeat>1)printSummary(name,runs);
  results[name]={...runs.at(-1),runs};
 }
 if(broken.length)throw Error('No result from '+broken.join(' and '));
 if(!Object.keys(results).length)throw Error('No installed browsers found');
 if(Object.values(results).some(r=>r.runs.some(run=>run.failed)))throw Error('Browser test failure');
 return results;
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2),value=key=>args.find(s=>s.startsWith('--'+key+'='))?.split('=')[1];
 const repeat=repeatCount(args);
 if(args.includes('--record')){
  const {recordBaseline}=await import('./performance.mjs');
  await recordBaseline(suites,{repeat,golden:args.includes('--golden')});
 }else{
  await suites({repeat,limit:minutes(args),names:value('browser')?.split(','),phase:value('phase'),only:value('only'),part:value('part'),skip:value('skip')?.split(','),golden:args.includes('--golden'),
   onlyGolden:args.includes('--golden-only'),isolated:args.includes('--isolated')});
 }
}
