import {sizes} from '../theme.js';

// One bar of a level meter. `zones` lists [upper limit in dB, colour] from the
// bottom up, `y` turns dB into pixels. Thin gaps cut the bar into blocks, but
// its end is exact.
function drawLevel(g,x,width,y,[top,floor],level,zones){
 let from=floor;
 for(const [to,color] of zones){
  const end=Math.min(level,to,top);
  if(end>from){g.fillStyle=color;g.fillRect(x,y(end),width,y(from)-y(end));}
  from=to;
 }
}
function cutBlocks(g,x,width,top,bottom){for(let at=top+sizes.meterBlock;at<bottom;at+=sizes.meterBlock+1)g.clearRect(x,at,width,1);}
export {cutBlocks,drawLevel};
