// The examples of docs/ADDING-A-PLUGIN.md, copied out of the text into a scratch
// copy of the project, built there and asked everything a plugin is asked.
// node test/guide.mjs [--build-only]
import {cpSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';

const root=fileURLToPath(new URL('../',import.meta.url));
export const examples=()=>[...readFileSync(join(root,'docs/ADDING-A-PLUGIN.md'),'utf8').replaceAll('\r\n','\n').matchAll(/^`(src\/plugins\/[^`]+)`\n\n```js\n([^]*?)^```$/gm)].map(m=>[m[1],m[2]]);
export function withCopy(run){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'clankbox-guide-')));
 try{
  for(const name of ['src','test','build.mjs','package.json','docs/FORMAT-EXAMPLE.json'])cpSync(join(root,name),join(dir,name),{recursive:true});
  symlinkSync(join(root,'node_modules'),join(dir,'node_modules'),'junction');
  const put=(file,text)=>{mkdirSync(dirname(join(dir,file)),{recursive:true});writeFileSync(join(dir,file),text);};
  const node=(...args)=>{const r=spawnSync(process.execPath,args,{cwd:dir,encoding:'utf8'});return {code:r.status,said:r.stdout+r.stderr};};
  return run(put,node);
 }finally{rmSync(join(dir,'node_modules'),{force:true});rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200});}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)withCopy((put,node)=>{
 const files=examples();assert.equal(files.length,4,'examples in the guide');
 for(const [file,text] of files)put(file,text);
 const built=node('build.mjs');assert.equal(built.code,0,built.said);
 const ran=node('test/browser.mjs','--browser=chrome','--only=every plugin');assert.equal(ran.code,0,ran.said.slice(0,3000));
 console.log('Guide: its two example plugins build and pass every plugin check');
});
