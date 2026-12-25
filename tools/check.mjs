// npm run check -- my-synth: is this plugin ready? It opens in a browser that nobody sees, and answers in sentences.
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync} from 'node:fs';
import {rm} from 'node:fs/promises';
import {delimiter,join} from 'node:path';
import {homedir,tmpdir} from 'node:os';
import {build,openBrowser,paint,ready,serve,tell} from './server.mjs';
import {folders} from './look.mjs';
import {findPlugin} from './names.mjs';

ready();
const stop=text=>{console.log(text);process.exit(1);},typed=process.argv.slice(2).filter(a=>!a.startsWith('--')).join(' '),all=folders();
if(typed&&!findPlugin(typed,all))stop('There is no plugin called '+typed+' in src/plugins. There are: '+all.join(', ')+'.');
const made=await build();
if(made.problems){console.log(tell(made.problems)+'\n\nNot ready yet. Fix this first.');process.exit(1);}
const id=typed?findPlugin(typed,all):made.own.length===1?made.own[0].id:null;
if(!id)stop(made.own.length?'Which one? Type its name behind it, for example: npm run check -- '+made.own[0].id:'You have no plugin of your own yet. Make one with npm run new.');

// Any browser of the Chromium family will do.
function browser(){
 const env=process.env,names={win32:['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe','Chromium/Application/chrome.exe','BraveSoftware/Brave-Browser/Application/brave.exe'],
  darwin:['Google Chrome','Microsoft Edge','Chromium','Brave Browser'].map(n=>n+'.app/Contents/MacOS/'+n)}[process.platform]??['google-chrome','google-chrome-stable','chromium','chromium-browser','microsoft-edge','brave-browser'];
 const places={win32:[env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA],darwin:['/Applications',join(homedir(),'Applications')]}[process.platform]??(env.PATH??'').split(delimiter);
 return env.CHROME_BIN??names.flatMap(name=>places.filter(Boolean).map(p=>join(p,name))).find(p=>existsSync(p));
}
let finish;const result=new Promise(ok=>{finish=ok;}),server=await serve({checked:r=>finish(r)});server.show(made);
const bin=process.argv.includes('--visible')?null:browser(),address=server.address+'/app?check='+id;let child,profile,limit;
console.log('Listening to '+(made.own.find(p=>p.id===id)?.label??id)+' (src/plugins/'+id+') …');
if(bin){
 profile=mkdtempSync(join(tmpdir(),'clankbox-check-'));
 child=spawn(bin,['--headless=new','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--mute-audio','--autoplay-policy=no-user-gesture-required',...(process.getuid?.()===0?['--no-sandbox']:[]),address],{stdio:'ignore'});
 child.on('error',()=>finish({failed:'The browser could not start.'}));
 limit=setTimeout(()=>finish({failed:'There was no answer for two minutes. Look at the plugin with npm run dev.'}),120000);
}else{console.log('No Chrome or Edge was found, so the check opens in your own browser. Click the button there.');openBrowser(address);}
const r=await result;clearTimeout(limit);
if(r.failed)console.log('\n'+(r.where?tell([r.where]):r.failed)+'\n\nNot ready yet.');
else{
 for(const {ok,text} of r.lines)console.log((ok===null?paint('  –  ','dim'):ok?paint('  ok ','green'):paint('  no ','red'))+text);
 const wrong=r.lines.filter(l=>l.ok===false).length;
 console.log('\n'+(wrong?'Not ready yet: '+wrong+(wrong===1?' point':' points')+' to fix.':paint('Ready.','green')));
}
server.close();
if(child&&child.exitCode===null){const gone=new Promise(ok=>child.once('exit',ok));child.kill();await Promise.race([gone,new Promise(ok=>setTimeout(ok,3000))]);}
if(profile)await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>{});
process.exit(r.failed||r.lines.some(l=>l.ok===false)?1:0);
