import test from 'node:test';
import assert from 'node:assert/strict';
import {minutes,repeatCount,summarize} from './browser.mjs';

test('repeat defaults to one and rejects ambiguous or nonpositive counts',()=>{
 assert.equal(repeatCount([]),1);
 assert.equal(repeatCount(['--browser=edge','--repeat=5']),5);
 for(const bad of ['--repeat','--repeat=-2','--repeat=0','--repeat=1.2','--repeat=NaN'])
  assert.throws(()=>repeatCount([bad]),/positive whole/);
 assert.throws(()=>repeatCount(['--repeat=2','--repeat=3']));
});
test('Phase 26.3 · the time a browser may take comes from the command line, 15 minutes without it',()=>{
 assert.equal(minutes([]),15);assert.equal(minutes(['--browser=edge','--limit=30']),30);assert.equal(minutes(['--limit=.5'.replace('=.','=0.')]),.5);
 for(const bad of ['','0','-1','x','1e3'])assert.throws(()=>minutes(['--limit='+bad]),/--limit=N/);
});
test('one clean retry never erases an earlier named failure',()=>{
 const result=summarize([
  {passed:2,failed:1,errors:[],tests:[{name:'Limiter',ok:false}]},
  {passed:3,failed:0,errors:[],tests:[{name:'Limiter',ok:true}]}
 ]);
 assert.deepEqual(result,{clean:1,passed:5,failed:1,failures:new Map([['Limiter',1]])});
});
