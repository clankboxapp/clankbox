// Stands in front of the app in the page of npm run dev, and also when there is no app to show. It listens for new
// builds and shows what went wrong. BUILD and STYLE come from dev.mjs.
(()=>{
 const build=BUILD;let box,from='';
 const line=(tag,text,style='')=>{const e=document.createElement(tag);e.textContent=text;e.style.cssText=style;return e;};
 function show(title,problems,source){
  hide();from=source;box=document.createElement('div');box.id='devProblem';box.setAttribute('role','alert');box.style.cssText=STYLE.box;
  const close=line('button','×',STYLE.close);close.title='Hide this';close.onclick=()=>hide();
  box.append(close,line('strong',title,STYLE.title));
  for(const p of problems){
   if(p.file)box.append(line('div',p.file+(p.line?', line '+p.line:''),STYLE.file));
   if(p.code)box.append(line('pre',p.code.trim(),STYLE.code));
   box.append(line('div',p.text,STYLE.text));
  }
  (document.body??document.documentElement).append(box);
 }
 function hide(){box?.remove();box=null;from='';}
 window.clankboxShell={show,hide,stopped:false};
 const news=new EventSource('/news');
 news.onmessage=async e=>{
  const m=JSON.parse(e.data);
  if(m.problems)show(build?'Clankbox still plays the version before. This needs a fix:':'This needs a fix before Clankbox can open:',m.problems,'build');
  else if(m.build!==build){try{await window.clankboxDev?.keep();}catch(error){console.warn(error);}location.reload();}
  else if(from==='build'||from==='gone')hide();
 };
 news.onerror=()=>{if(!from)show('npm run dev has stopped.',[{text:'Start it again in the terminal. This page then goes on by itself.'}],'gone');};
 // An error while the page runs. The server knows which line of which file it was.
 async function failed(error){
  if(!error?.stack)return;
  try{
   const found=await (await fetch('/where',{method:'POST',body:JSON.stringify({message:String(error.message),stack:String(error.stack)})})).json();
   if(found.file){window.clankboxShell.stopped=true;show('This stopped while it was playing:',[found],'run');}
  }catch{}
 }
 addEventListener('error',e=>failed(e.error));addEventListener('unhandledrejection',e=>failed(e.reason));
 const log=console.error;console.error=(...all)=>{log.apply(console,all);failed(all.find(x=>x instanceof Error));};
})();
