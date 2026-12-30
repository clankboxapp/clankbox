// npm run test:all        the end of a phase: Chrome and Firefox, skip rules on
// npm run test:milestone  everything in all three browsers, plus memory
// A browser may take 15 minutes for its checks. Add -- --limit=30 on a slow machine.
import {spawn} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {plan} from './plan.mjs';
import {minutes,suites} from './browser.mjs';

const limit=minutes(process.argv),milestone=process.argv.includes('--milestone'),start=performance.now(),times=[],failed=[];
async function step(name,run){
 const from=performance.now();
 // A milestone goes on after a failure, so that one run shows everything.
 try{await run();}catch(error){if(!milestone)throw error;failed.push(name);console.error(name+' FAILED: '+error.message);}
 times.push([name,(performance.now()-from)/1000]);
}
// Runs a script of its own and shows its output when it has ended, so that
// scripts running side by side stay readable.
const node=(...args)=>new Promise((resolve,reject)=>{
 const from=performance.now(),child=spawn(process.execPath,args),said=[];
 child.stdout.on('data',x=>said.push(x));child.stderr.on('data',x=>said.push(x));child.on('error',reject);
 child.on('close',code=>{process.stdout.write(Buffer.concat(said));console.log('Took '+((performance.now()-from)/1000).toFixed(0)+' s: '+args.slice(0,3).join(' '));if(code)reject(Error('Failed: node '+args.join(' ')));else resolve();});
});
const {lines,skip}=milestone?{lines:['Milestone: nothing is skipped.'],skip:[]}:plan();
if(!milestone)lines.push('Skips Edge, the memory test: they only run at a milestone.','Skips two walks through all themes in Firefox: Chrome does them, and a milestone does them everywhere.');
console.log(lines.join('\n'));
const names=milestone?['chrome','edge','firefox']:['chrome','firefox'];
const skips=name=>name==='firefox'&&!milestone?[...skip,'walks']:skip;
// Runs these five at a time and reports every one that failed.
const together=async jobs=>{
 const lost=[],next=async()=>{for(let args;args=jobs.shift();)await node(...args).catch(error=>lost.push(error.message));};
 await Promise.all(Array.from({length:5},next));if(lost.length)throw Error(lost.join('\n'));
};
// None of these plays in real time, so they can share the machine. The references
// open five pages of their own, so no other pages with checks run beside them.
await step('Node tests, shipped file and references',()=>together([['test/browser.mjs','--golden-only'],['--test',...readdirSync('test').filter(f=>f.endsWith('.test.js')).map(f=>'test/'+f)],
  ...names.map(name=>['test/ship.mjs','--browser='+name]),['test/phone.mjs','--browser='+names.filter(name=>name!=='firefox').join()+',webkit'],['test/guide.mjs'],['test/newcomer.mjs'],['test/counter.mjs','--browser='+names.join()],['test/short-links.mjs','--browser='+names.filter(name=>name!=='firefox').join()+',webkit'],['test/meet.mjs','--browser='+names.filter(name=>name!=='firefox').join()+',webkit']]));
// The longest first. Two pages that export sound slow each other down, so screens (4 and 5) go beside them.
const page=(name,part)=>['test/browser.mjs','--browser='+name,'--part='+part,'--limit='+limit,...(skips(name).length?['--skip='+skips(name)]:[])];
await step('Silent in-page checks',()=>together(['5','2','4','1','3'].flatMap(part=>names.map(name=>page(name,part)))));
// One after the other: many in-page checks listen to live playback.
await step('Live in-page checks',()=>suites({names,skip,limit,part:'live'}));
if(milestone)for(const name of ['chrome','edge'])await step('Memory in '+name,()=>node('test/memory.mjs','--browser='+name));
console.log('\n'+lines.join('\n'));
for(const [name,s] of times)console.log(name+': '+s.toFixed(0)+' s');
const total=Math.round((performance.now()-start)/1000);
console.log('Total: '+Math.floor(total/60)+' min '+total%60+' s'+(!milestone&&total>480?'. Over the 8 minute budget: trim something before adding checks.':''));
if(failed.length)throw Error('Failed: '+failed.join(', '));
