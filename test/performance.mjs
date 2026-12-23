import {writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {platform,arch} from 'node:os';

// Consume the existing benchmark's five windows. Identical clock and score
// in both runs, but separate browser launches and no other tests in isolation.
function timing(result){
 const metric=result.metrics.find(([name])=>name==='16 inserts peak ms');
 const peaks=metric?.[1];
 if(peaks?.length!==5||!peaks.every(Number.isFinite))throw Error('Missing scheduler timing windows');
 return {windowsMs:peaks,worstMs:Math.max(...peaks)};
}
function voices(runs){
 const result={};
 for(const id of ['tripleOsc','fmDuo','synth']){
  const records=result[id]={limitMs:id==='synth'?null:100};
  for(const count of [8,32]){
   const samples=runs.map(run=>run.metrics.find(([label,key,n])=>label==='Phase 16 scheduler ms'&&key===id&&n===count)?.[3]);
   if(!samples.every(Number.isFinite))throw Error('Missing '+id+' '+count+'-voice timing');
   records[count]={samplesMs:samples,worstMs:Math.max(...samples)};
  }
 }
 return result;
}
export async function recordBaseline(suites,{golden=true,repeat=1}={}){
 const isolated=await suites({isolated:true,golden});
 const full=await suites({names:Object.keys(isolated),repeat});
 const browsers={};
 for(const [name,result] of Object.entries(isolated)){
  if(result.passed!==1||full[name]?.runs.length!==repeat||full[name].runs.some(r=>r.failed||r.passed!==r.tests.length||r.skipped.length))throw Error(name+' did not complete the expected tests');
  const runs=full[name].runs,windows=runs.map(timing);
  browsers[name]={isolated:timing(result),full:windows.reduce((a,b)=>a.worstMs>b.worstMs?a:b),
   fullRuns:windows,voiceScheduler:voices(runs),
   setupMs:runs.map(r=>r.metrics.filter(([label])=>label==='Phase 16.1 voice setup ms').map(([,patch,cold,ms])=>({patch,cold,ms}))) };
 }
 const report={
  generated:new Date().toISOString(),platform:platform(),arch:arch(),node:process.version,
  bundleSHA256:createHash('sha256').update(readFileSync('index.html')).digest('hex'),
  benchmark:'400 clips, 16 inserts, 1 s warm-up, five 1.5 s windows. Maximum scheduler tick lateness in ms.',
  browsers
 };
 writeFileSync('test/perf-baseline.json',JSON.stringify(report,null,2)+'\n');
 console.log('Saved test/perf-baseline.json');
}
