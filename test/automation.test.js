import test from 'node:test';
import assert from 'node:assert/strict';
import v4 from './fixtures/phase10.json' with {type:'json'};
import v5 from './fixtures/phase11.json' with {type:'json'};
import {validateDocument} from '../src/core/validation.js';
import {automationEvents,stripTarget,unitAt,newAutomation,targetInfo} from '../src/core/automation.js';
import {splitAt,copyRun} from '../src/core/clips.js';

test('Phase 10 v4 migrates with no automation, v5 fixture has four resolved lanes',()=>{
 assert.equal(v4.version,4);
 const migrated=validateDocument(v4);
 assert.equal(migrated.version,9);
 for(const c of migrated.project.channels){delete c.macros;delete c.app;}
 assert.deepEqual(migrated.project,v4.project);
 assert.equal(v4.version,4);
 const lanes=validateDocument(structuredClone(v5)).project.playlist.clips.filter(c=>c.type==='automation');
 assert.equal(lanes.length,4);
 for(const c of lanes)assert.ok(targetInfo(c.target,v5.project));
});

test('Reject invalid automation targets and points, preserve missing plugin targets',()=>{
 for(const mutate of [c=>c.target.id=-1,c=>c.target.kind='label',c=>c.target.key='',
  c=>c.points.pop(),c=>c.points=Array(257).fill(c.points[0]),c=>c.points[0].value=2,
  c=>c.points[1].step=0,c=>c.points[1].step=17,c=>c.points[0].curve='bezier']){
  const doc=structuredClone(v5);mutate(doc.project.playlist.clips.at(-1));
  assert.throws(()=>validateDocument(doc),/automation/);
 }
 const doc=structuredClone(v5),c=doc.project.playlist.clips.at(-4);
 c.target.pluginId='unavailable';
 assert.equal(targetInfo(c.target,doc.project),null);
 const upgraded=validateDocument(doc);
 assert.deepEqual(validateDocument(JSON.parse(JSON.stringify(upgraded))),upgraded);
});

test('Latest start wins, earlier ramp resumes and the ending value persists across regions',()=>{
 const target=stripTarget(1,'pan');
 const a=newAutomation(1,target,0,0,16,0),b=newAutomation(2,target,1,4,4,.8);
 a.points[1].value=1;
 const lane=(origin,length)=>automationEvents({clips:[b,a],origin,length},0).map(e=>[e.pos,e.automation.from,e.automation.to]);
 assert.deepEqual(lane(0,20),[[0,0,.25],[4,.8,.8],[8,.5,1],[16,1,1]]);
 assert.deepEqual(lane(6,4),[[0,.8,.8],[2,.5,.625]]);
 assert.deepEqual(lane(18,2),[[0,1,1]]);
 a.points[0].curve='hold';
 assert.deepEqual(lane(9,9),[[0,0,0],[7,1,1]]);
});

test('Automation split and copy retain independent point sets and curves',()=>{
 const c=newAutomation(11,stripTarget(0,'volume'),2,0,16,0);
 c.points[1].value=1;
 const right=splitAt(c,4,{playlist:{clips:[c]}});
 assert.equal(c.points.at(-1).value,.25);
 assert.equal(unitAt(right.points,4),.5);
 const [copy]=copyRun([right]);copy.points[0].value=.9;
 assert.equal(right.points[0].value,.25);
});
