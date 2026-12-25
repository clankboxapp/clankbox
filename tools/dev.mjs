// npm run dev: Clankbox at a local address, built again whenever a file in src/ is saved.
// Nothing of this gets into index.html. npm run build makes that one, as always.
import {fileURLToPath} from 'node:url';
import {changes} from './changes.mjs';
import {build,openBrowser,paint,ready,serve,tell} from './server.mjs';

ready();
// Always the same address, because a browser keeps saved songs apart for each one.
const PORT=Number(process.argv.find(a=>a.startsWith('--port='))?.slice(7)??8123),quiet=process.argv.includes('--no-open'),src=fileURLToPath(new URL('../src/',import.meta.url));
let server;
try{server=await serve({port:PORT});}
catch(error){
 if(error.code!=='EADDRINUSE')throw error;
 console.log('Something already uses http://127.0.0.1:'+PORT+'. It is probably an npm run dev in another window. Close that one first.');process.exit(1);
}
let own=null,first=true,running=false,again=false,saved=new Set();
async function round(){
 if(running){again=true;return;}
 running=true;const from=performance.now(),files=[...saved];saved=new Set();
 const made=await build(),seconds=((performance.now()-from)/1000).toFixed(1)+' s';
 if(made.problems){server.show(made);console.log('\n'+tell(made.problems)+(first?'':'\n'+paint('Clankbox still plays the version before. Save the file again when it is fixed.','dim')));}
 else{
  // A plugin that was not there before opens in a small song of its own.
  const fresh=own&&made.own.find(p=>!own.some(q=>q.id===p.id));
  server.show(made,{fresh:fresh?.id});own=made.own;
  if(!first)console.log(paint('Saved','green')+(files.length?' '+files.slice(0,3).join(', '):'')+'. The new sound is on the page. '+paint('('+seconds+')','dim'));
 }
 if(first){
  first=false;const mine=made.own?.map(p=>p.label+' (src/plugins/'+p.id+')')??[];
  console.log((made.problems?'\nThe page is':'Clankbox is')+' open at '+server.address+
   (mine.length?'\nYour '+(mine.length>1?'plugins: ':'plugin: ')+mine.join(', ')+'\nChange a file there and save it. You hear it at once.':made.problems?'':'\nMake a plugin of your own in another window: npm run new')+'\nStop with Ctrl+C.');
  if(!quiet)openBrowser(server.address);
 }
 running=false;if(again){again=false;round();}
}
changes(src,/\.(js|css|html|json|svg)$/,files=>{for(const file of files)saved.add(file.replace(/^plugins\//,''));round();});
process.on('SIGINT',()=>{server.close();console.log('\nStopped.');process.exit(0);});
await round();
