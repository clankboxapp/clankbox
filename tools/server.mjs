// The local page of npm run dev and npm run check. It answers only this computer and writes no file.
import {createServer} from 'node:http';
import {fork,spawn} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {SourceMap} from 'node:module';
import {fileURLToPath} from 'node:url';
import {lines,plain} from './words.mjs';
import {at} from './look.mjs';
import {colors} from '../src/theme.js';

const here=file=>fileURLToPath(new URL(file,import.meta.url));
export const paint=(text,color)=>process.stdout.isTTY?'\x1b['+{red:31,green:32,dim:2}[color]+'m'+text+'\x1b[0m':text;
export const tell=problems=>problems.map(p=>lines(p).map((s,i,all)=>i===all.length-1?paint(s,'red'):s).join('\n')).join('\n\n');
// Everything these commands need. A missing piece ends with what to type.
export function ready(){
 const stop=text=>{console.log(text);process.exit(1);};
 if(Number(process.versions.node.split('.')[0])<LEAST)stop('This needs Node 24. Yours is '+process.versions.node+'. Get it at nodejs.org/en/download.');
 if(!existsSync(new URL('../node_modules/esbuild/package.json',import.meta.url)))stop('One step comes first, and only once:\n\n  npm install\n\nThen try again.');
}
const LEAST=22;
export const build=()=>new Promise(done=>{
 const child=fork(here('build-page.mjs'),{serialization:'advanced',silent:true});let said='',answer=null;
 child.stderr.on('data',x=>said+=x);child.on('message',m=>{answer=m;});
 child.on('exit',()=>done(answer??{problems:[{text:plain(said.split('\n').find(s=>/Error/.test(s))??'The build stopped without a reason.')}]}));
});
const style={box:'position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483647;max-height:60vh;overflow:auto;padding:14px 18px;border:2px solid '+colors.danger+';border-radius:12px;background:#1b1116;color:#fff;font:15px/1.5 Figtree,system-ui,sans-serif;text-align:left',
 title:'display:block;margin-bottom:6px',file:'margin-top:8px;opacity:.75',code:'margin:2px 0;padding:6px 10px;overflow:auto;border-radius:6px;background:#000;font:14px/1.5 Consolas,Menlo,monospace',text:'',
 close:'float:right;width:28px;height:28px;border:0;background:none;color:inherit;font-size:20px;cursor:pointer'};
const shell=readFileSync(new URL('shell.js',import.meta.url),'utf8');
const front=id=>'<script>\n'+shell.replace('BUILD;',()=>JSON.stringify(id)+';').replaceAll('STYLE.',()=>'('+JSON.stringify(style)+').')+'</script>\n';

// Clankbox stands in a frame of a page that never reloads. Without it Firefox wants a new click after each saved change.
const frame='<!doctype html><html lang="en"><meta charset="utf-8"><title>Clankbox</title><style>html,body{height:100%;margin:0;overflow:hidden;background:#120b0e}iframe{display:block;width:100%;height:100%;border:0}</style>'+
 '<iframe title="Clankbox" allow="autoplay; microphone; midi; clipboard-read; clipboard-write; fullscreen"></iframe><script>const frame=document.querySelector("iframe");frame.onload=()=>frame.contentWindow.focus();frame.src="/app"+location.search+location.hash;</script></html>';

export async function serve({port=0,checked=()=>{}}={}){
 let page=null,problems=null,facts={};const listening=new Set();
 const news=()=>'data: '+JSON.stringify(problems?{problems}:{build:page?.id})+'\n\n';
 const body=req=>new Promise(done=>{let text='';req.on('data',x=>{text+=x;if(text.length>2e6)req.destroy();});req.on('end',()=>done(text));});
 // From a line of the page to the line of the file it was made from.
 function where({message,stack}){
  for(const [,row,column] of String(stack).matchAll(/app\.js[^:\s]*:(\d+):(\d+)/g)){
   const from=page.map.findEntry(Number(row)-1,Number(column)-1),file=from.originalSource?.replace(/^(\.\.\/)+/,'');
   if(/^src\/plugins\//.test(file)){const found=at(file,from.originalLine+1,plain(message));console.log('\n'+tell([found]));return found;}
  }
  return {};
 }
 const server=createServer(async(req,res)=>{
  const host=req.headers.host??'',own=['localhost','127.0.0.1'].some(name=>host===name+':'+server.address().port),url=new URL(req.url,'http://localhost');
  const send=(type,text,code=200)=>{res.writeHead(code,{'Content-Type':type+';charset=utf-8','Cache-Control':'no-store'});res.end(text);};
  if(!own||req.method==='POST'&&req.headers.origin!=='http://'+host)return send('text/plain','Only for this computer.',403);
  if(req.method==='POST'){
   let data;try{data=JSON.parse(await body(req));}catch{return send('text/plain','?',400);}
   if(url.pathname==='/where')return send('application/json',JSON.stringify(page?where(data):{}));
   if(url.pathname==='/checked'){checked(data);return send('application/json','{}');}
   return send('text/plain','?',404);
  }
  if(url.pathname==='/')return send('text/html',frame);
  if(url.pathname==='/app')return send('text/html',page?page.html.replace('<!-- DEV -->',()=>front(page.id)+'<script>window.clankboxFacts='+JSON.stringify({own:page.own,...facts}).replaceAll('<','\\u003c')+'</script>\n<script src="/app.js?'+page.id+'"></script>'):
   '<!doctype html><html lang="en"><meta charset="utf-8"><title>Clankbox</title><body style="background:#120b0e">'+front(null)+'</body></html>');
  if(url.pathname==='/app.js'&&page)return send('text/javascript',page.js);
  if(url.pathname==='/news'){
   res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});res.write('retry: 1000\n\n'+news());listening.add(res);req.on('close',()=>listening.delete(res));return;
  }
  send('text/plain','There is nothing here.',404);
 });
 await new Promise((ok,no)=>{server.once('error',no);server.listen(port,'localhost',ok);});
 return {
  address:'http://localhost:'+server.address().port,get pages(){return listening.size;},
  // `made` is an answer of build().
  show(made,more={}){
   if(made.problems)problems=made.problems;
   else{problems=null;facts=more;page={...made,id:Date.now().toString(36),map:new SourceMap(JSON.parse(made.map))};}
   for(const res of listening)res.write(news());
  },
  close(){for(const res of listening)res.end();server.close();server.closeAllConnections();}
 };
}
export function openBrowser(address){
 const [cmd,...args]=process.platform==='win32'?['cmd','/c','start','""',address]:process.platform==='darwin'?['open',address]:['xdg-open',address];
 const child=spawn(cmd,args,{stdio:'ignore',detached:true,windowsVerbatimArguments:true,windowsHide:true});child.on('error',()=>{});child.unref();
}
