import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {channelFields,checkSettings} from '../src/core/describe.js';
import {makeChannel} from '../src/core/project.js';
import {plugins} from '../src/core/registry.js';
import {examples,withCopy} from './guide.mjs';
import {buildPages,isCheck,modulesIn,shownVersion,splitBundle,testFlag} from '../build.mjs';

const script=page=>page.slice(page.lastIndexOf('<script>\n')+9,page.lastIndexOf('</script>'));
test('the shipped page and the test page hold the same app code, and no check ships',async()=>{
 const pages=await buildPages(),ship=pages['index.html'],full=pages['test.html'];
 // Take the flag and the block of checks out of the test page. What is left
 // must be the shipped page, byte for byte.
 const {checks}=splitBundle(script(full));
 assert.equal(full.split(testFlag).length,2);assert.equal(full.split(checks).length,2);
 assert.ok(full.replace(testFlag,()=>'').replace(checks,()=>'')===ship,'the app code differs');
 assert.ok(checks.length>300000);
 assert.deepEqual(modulesIn(script(ship)).filter(m=>isCheck(m.path)),[]);
 assert.ok(modulesIn(checks).every(m=>isCheck(m.path)));
 for(const word of ['__testResults','test-capture','Test fault','runTestMode','seedTestStorage'])assert.ok(!ship.includes(word)&&full.includes(word),word);
});
test('both pages build to the same bytes every time, and the files on disk are current',async()=>{
 const one=await buildPages(),two=await buildPages();
 for(const name of ['index.html','test.html']){
  assert.ok(one[name]===two[name],name+' differs between builds');
  assert.ok(one[name]===readFileSync(new URL('../'+name,import.meta.url),'utf8'),name+' is out of date. Run npm run build');
 }
 const {version}=JSON.parse(readFileSync(new URL('../package.json',import.meta.url)));
 assert.ok(one['index.html'].includes('"Clankbox version": "'+shownVersion(version)+'"'),'version in the report');
});
test('a check that is not last in the bundle stops the build',()=>{
 const line=path=>'  // '+path+'\n  x();\n',app=line('src/startup.js')+line('src/main.js'),end='})();\n';
 assert.equal(splitBundle(app+line('src/checks/a.js')+end).app,app+end);
 assert.throws(()=>splitBundle(line('src/checks/a.js')+app+end),/last block/);
 assert.throws(()=>splitBundle(app+line('src/checks/a.js')+line('src/ui/late.js')+end),/last block/);
 assert.throws(()=>splitBundle(app+end),/last block/);
});
test('Phase 26.1 · T11 the build refuses a setting named like a field of the channel, and names it',()=>{
 for(const def of plugins.values())if(def.kind==='instrument'&&!def.valueKey){
  checkSettings(def.id,def);
  const own=Object.keys(makeChannel(def.id)).filter(key=>!(key in def.params)&&key!=='glide'&&!def.capabilities.refs.includes(key));
  assert.deepEqual(own.filter(key=>!channelFields.includes(key)),[],def.id+' has a field that the list does not name');
 }
 withCopy((put,node)=>{
  const [[file,text]]=examples().filter(([file])=>file.endsWith('reed/plugin.js'));
  put(file,text.replaceAll('tone:','pan:'));put(file.replace('plugin.js','engine.js'),'export default class{}');
  const {code,said}=node('build.mjs');assert.notEqual(code,0);assert.match(said,/Plugin reed: give the setting “pan” another name/);
 });
});
