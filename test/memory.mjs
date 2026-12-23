// Measures what repeated exports leave in the page's process (Chrome, Edge).
// node test/memory.mjs [--browser=chrome|edge] [--scope=pattern|song] [--page=test.html]
// Four renders warm up. Twenty more may add less than 40 MB.
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {executable} from './browser.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const option=(key,other)=>process.argv.find(s=>s.startsWith('--'+key+'='))?.split('=')[1]??other;
const name=option('browser','chrome'),scope=option('scope','pattern'),limit=40;
const mark='const base = projectDocument();',source=readFileSync(option('page','test.html'),'utf8');
if(source.split(mark).length!==2)throw Error('Missing test hook');
const html=source.replace(mark,()=>mark+'window.memoryHost={renderAudio};await new Promise(()=>{});');
const server=createServer((req,res)=>{
 res.setHeader('Content-Type','text/html;charset=utf-8');res.end(req.url.startsWith('/?test')?html:'');
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const browser=await chromium.launch({executablePath:executable(name),headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port+'/?test');
 await page.waitForFunction(()=>window.memoryHost,null,{timeout:30000});
 const tab=await page.context().newCDPSession(page),whole=await browser.newBrowserCDPSession();
 // The largest page process, in MB, after the collector has run.
 const read=async()=>{
  for(let i=0;i<4;i++){await tab.send('HeapProfiler.collectGarbage');await page.waitForTimeout(150);}
  const {processInfo}=await whole.send('SystemInfo.getProcessInfo');
  const ids=processInfo.filter(p=>p.type==='renderer').map(p=>p.id).join(',');
  const out=process.platform==='win32'
   ?execFileSync('powershell',['-NoProfile','-Command','Get-Process -Id '+ids+' | ForEach-Object {$_.PrivateMemorySize64/1KB}'],{encoding:'utf8'})
   :execFileSync('ps',['-o','rss=','-p',ids],{encoding:'utf8'});
  return Math.max(...out.trim().split(/\s+/).map(Number))/1024;
 };
 const render=n=>page.evaluate(async([n,scope])=>{for(let i=0;i<n;i++)await window.memoryHost.renderAudio(scope,scope==='song'?0:.5);},[n,scope]);
 const start=await read();await render(4);
 const warm=await read();await render(20);
 const end=await read(),grown=end-warm;
 console.log([name,browser.version(),scope,'start '+start.toFixed(0),'after 4: '+warm.toFixed(0),'after 24: '+end.toFixed(0),'20 renders added '+grown.toFixed(0)+' MB'].join(' · '));
 if(grown>=limit)process.exitCode=1;
}finally{await browser.close();server.close();server.closeAllConnections();}
