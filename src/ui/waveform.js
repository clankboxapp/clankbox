function drawPeaks(g,peaks,width,height,color,reversed=false){
 g.fillStyle=color;
 const mid=height/2;
 for(let x=0;x<width;x++){
  const from=Math.floor(x*peaks.length/width),to=Math.ceil((x+1)*peaks.length/width);
  let peak=0;
  for(let i=from;i<to;i++)peak=Math.max(peak,peaks[reversed?peaks.length-1-i:i]);
  const amplitude=Math.max(.5,Math.min(1,peak)*(mid-1));
  g.fillRect(x,mid-amplitude,1,amplitude*2);
 }
}

export {drawPeaks};
