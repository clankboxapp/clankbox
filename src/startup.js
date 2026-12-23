// Startup timing. Imported first, so its clock starts with the script. With
// ?debug the report is printed once the first screen is painted, and again
// when audio has started. Times are ms since the script started.
const marks=[['Script start',performance.now()]];
function mark(name){marks.push([name,performance.now()]);}
// Work that happens in pieces, such as making the starter sounds, is summed.
const totals=new Map();
function count(name,ms){const t=totals.get(name)??{count:0,ms:0};t.count++;t.ms+=ms;totals.set(name,t);}
function startupReport(){
 const zero=marks[0][1],at=name=>marks.find(m=>m[0]===name)?.[1];
 return {pageToScript:Math.round(zero),usable:Math.round((at('First paint')??NaN)-zero),
  steps:marks.slice(1).map(([name,time],i)=>({step:name,at:Math.round(time-zero),ms:Math.round(time-marks[i][1])})),
  totals:Object.fromEntries([...totals].map(([name,t])=>[name,{count:t.count,ms:Math.round(t.ms)}]))};
}
window.clankerStartup={marks,report:startupReport};
export {count,mark,startupReport};
