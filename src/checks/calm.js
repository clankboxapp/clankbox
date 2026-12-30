// A wait before a check that looks at the page. On a busy computer a fixed time can be over before the page was drawn once, and
// then the check sees what was there before. So this waits for the time and for two pictures that follow it, 3 s at most.
// Can somebody see it and reach it with the mouse? Text in the page proves nothing: a message once lay in a closed window.
export function inSight(node){
 const r=node?.isConnected&&node.getBoundingClientRect();if(!r||!r.width||!r.height||r.right<=0||r.bottom<=0||r.left>=innerWidth||r.top>=innerHeight)return false;
 const at=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return getComputedStyle(node).pointerEvents==='none'||!!at&&node.contains(at);
}
export const calm=ms=>new Promise(ok=>setTimeout(ok,ms)).then(()=>Promise.race([
 new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(ok)))),new Promise(ok=>setTimeout(ok,3000))]));
