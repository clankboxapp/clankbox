// The checks of open plugins. The plugins are other people's work and no part of the project, so these checks run only by hand, with the
// files brought along: PLUGINS="folder" node test/open-plugins-checks.mjs chrome,edge,firefox ["only"]. A release needs them as well as the full run.
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';import {createServer} from 'node:http';
const {openers,executable}=await import('./openers.mjs');
const page=fileURLToPath(new URL('../',import.meta.url)),b64=f=>readFileSync((process.env.PLUGINS??'')+'/'+f).toString('base64');
const files={bass:['openrb-bass.wclap.tar.gz',b64('openrb-bass.wclap.tar.gz')],basics:['basics.wclap.tar.gz',b64('basics.wclap.tar.gz')]};
// A large plugin and a few of its sounds, when they are given: BIG="file" SOUNDS="file|file". The sounds are FXP files, whose data is the plugin's state.
const {basename}=await import('node:path'),big=process.env.BIG&&{name:basename(process.env.BIG),sounds:(process.env.SOUNDS??'').split('|').filter(Boolean).map(f=>[basename(f,'.fxp'),readFileSync(f).subarray(60).toString('base64')])};
const html=readFileSync(page+'test.html','utf8').replace('<head>',()=>'<head><script>globalThis.openPluginFiles='+JSON.stringify(files)+(big?';globalThis.openPluginBig='+JSON.stringify(big):'')+'</script>'),shipped=readFileSync(page+'index.html','utf8');
const s=createServer((q,r)=>{r.setHeader('content-type','text/html;charset=utf-8');if(q.url==='/index.html')r.end(shipped);else if(big&&q.url==='/big')r.end(readFileSync(process.env.BIG));else if(q.url.startsWith('/?test'))r.end(html);else r.writeHead(204).end();}).listen(0,'127.0.0.1');await new Promise(ok=>s.once('listening',ok));
for(const name of (process.argv[2]??'chrome').split(',')){const b=await openers[name==='firefox'?'firefox':'chromium'](executable(name),name);
 try{await b.open('http://127.0.0.1:'+s.address().port+'/?test&only='+encodeURIComponent(process.argv[3]??'Clankbox plugins'));let r;for(let i=0;i<300;i++){await new Promise(ok=>setTimeout(ok,1000));r=JSON.parse(await b.evaluate('JSON.stringify(window.__testResults??null)'));if(!r&&i>20)throw Error('the page did not start');if(r?.complete||r?.done||r?.finished||r&&!r.current&&r.tests?.length)break;}
  console.log('=== '+name+' passed '+r.passed+' failed '+r.failed);for(const t of r.tests)console.log((t.ok?'ok   ':'FAIL ')+((t.ms??0)/1000).toFixed(1)+' s '+t.name+(t.ok?'':'\n     '+t.error+'\n'+String(t.stack??'').slice(0,500)));for(const e of r.errors??[])console.log('error',e);for(const m of r.metrics??[])if(/^open plugin/.test(m[0]))console.log('  '+m[0].slice(12)+': '+m[1]);
 }catch(e){console.log(name,'FAILED',e.message);}finally{await b.close();}}
s.close();s.closeAllConnections();
