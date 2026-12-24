// The shipped page in a frame of any size, with audio on. What the frame left in the settings goes away again.
export async function shippedPage(until,use){
 const frame=document.createElement('iframe'),key='clankerstudio.dock',kept=localStorage.getItem(key);
 const doc=()=>frame.contentDocument,at=id=>doc().getElementById(id),drawn=async()=>{for(let i=0;i<4;i++)await new Promise(ok=>frame.contentWindow.requestAnimationFrame(ok));};
 const size=async(w,h)=>{frame.style.width=w+'px';frame.style.height=h+'px';await drawn();};
 frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;width:1920px;height:945px;visibility:visible';
 try{
  localStorage.removeItem(key);frame.src='index.html';document.body.append(frame);
  await until(()=>doc()?.getElementById('rows')?.children.length===9&&at('start'),'the app in a frame',20000);
  at('start').click();await until(()=>at('overlay').hidden,'audio in the frame');await doc().fonts.ready;
  await use({at,doc,size,drawn,box:n=>n.getBoundingClientRect(),style:n=>frame.contentWindow.getComputedStyle(n)});
 }finally{frame.remove();if(kept===null)localStorage.removeItem(key);else localStorage.setItem(key,kept);}
}
