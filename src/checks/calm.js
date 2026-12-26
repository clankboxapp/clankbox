// A wait before a check that looks at the page. On a busy computer a fixed time can be over before the page was drawn once, and
// then the check sees what was there before. So this waits for the time and for two pictures that follow it, 3 s at most.
export const calm=ms=>new Promise(ok=>setTimeout(ok,ms)).then(()=>Promise.race([
 new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(ok)))),new Promise(ok=>setTimeout(ok,3000))]));
