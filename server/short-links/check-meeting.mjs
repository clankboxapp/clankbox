// Sends one test song through the meetings of a website and compares it: node server/short-links/check-meeting.mjs https://clankbox.app
// It plays both sides, the computer and the phone. Needs Node 22 or newer. Add --sleep to let the line rest for two minutes
// first, so that Cloudflare puts the meeting to sleep.
import {isLock,lockFor,makeMeeting,readCode} from '../../src/core/meet.js';

const site=process.argv[2]?.replace(/\/$/,''),rest=process.argv.includes('--sleep')?120000:0,said=(ok,text)=>{console.log((ok?'ok    ':'WRONG ')+text);if(!ok)process.exitCode=1;};
if(!/^https?:\/\//.test(site??'')){console.log('Which website? For example: node server/short-links/check-meeting.mjs https://clankbox.app');process.exit(2);}
const status=await fetch(site+'/api/m/k7x2ab').then(r=>r.status,()=>0);
if(status===503){console.log('off   The server part is there and switched off (MEETING). Nothing was sent.');process.exit(0);}
if(status!==404){said(false,'The meetings do not answer as they should, but with '+status+'.');process.exit(1);}
const meeting=await makeMeeting(),song=crypto.getRandomValues(new Uint8Array(60000)),same=(a,b)=>!!a&&a.length===b.length&&a.every((v,i)=>v===b[i]);
const line=new WebSocket(site.replace(/^http/,'ws')+'/api/m?lock='+meeting.lock);line.binaryType='arraybuffer';let got=null,alive=0;
const code=await new Promise(ok=>{const late=setTimeout(ok,15000,'');line.onmessage=e=>{clearTimeout(late);ok(readCode(JSON.parse(e.data).code));};line.onerror=()=>ok('');});
said(!!code,'the computer gets its letters');if(!code){line.close();process.exit(1);}
const ended=new Promise(ok=>{line.onclose=e=>ok(e.reason);setTimeout(ok,rest+60000,'not at all').unref();});
line.onmessage=async e=>{if(e.data==='!'){alive++;return;}got=await meeting.open(new Uint8Array(e.data));line.send(got?'yes':'no');};
line.send('?');const beat=setInterval(()=>line.send('?'),30000);if(rest)console.log('      waiting two minutes …');await new Promise(ok=>setTimeout(ok,rest||1000));clearInterval(beat);
said(alive>0,'the website answers the sign of life');
const {lock}=await (await fetch(site+'/api/m/'+code)).json();said(isLock(lock)&&lock===meeting.lock,'the phone gets the key of this computer');
const sent=await fetch(site+'/api/m/'+code,{method:'POST',body:await lockFor(lock,song)});said(sent.status===200,'the phone hears that the song has arrived ('+sent.status+')');
said(same(got,song),'the song is the same to the last byte');said(await ended==='done','the line ends');
said((await fetch(site+'/api/m/'+code)).status===404,'the letters are used up');
console.log(process.exitCode?'Something is wrong. Set MEETING to "off".':'All good.');process.exit();
