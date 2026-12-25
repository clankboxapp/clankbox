// Two pages from one bundle. test.html is the app followed by the in-page
// checks. index.html is the same text without that block, so the app code in
// the two cannot differ.
import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as limits from './src/core/limits.js';
import {pluginModules} from './src/plugins/find.js';
import {folders} from './src/plugins/list.js';
import {checkSettings} from './src/core/describe.js';
import {colors,themeCss} from './src/theme.js';

const root=new URL('./',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
// 1.0.0 is shown as 1.0, 28.3.0 as 28.3. Never as 1.
export const shownVersion=version=>version.replace(/^(\d+\.\d+)\.0$/,'$1');
export const testFlag='<script>window.clankerTest={};</script>\n';
// esbuild names the source of each module in a comment before it.
const moduleLine=/^ {2}\/\/ ((?:src|test|node_modules)\/\S+)$/gm;
export const modulesIn=js=>[...js.matchAll(moduleLine)].map(m=>({path:m[1],at:m.index}));
export const isCheck=path=>/^(src\/checks|test)\//.test(path);
export function splitBundle(js){
 const modules=modulesIn(js),first=modules.findIndex(m=>isCheck(m.path)),close='})();\n';
 if(first<1||modules[first-1].path!=='src/main.js'||!modules.slice(first).every(m=>isCheck(m.path))||!js.endsWith(close))
  throw Error('The checks must be the last block of the bundle');
 return {app:js.slice(0,modules[first].at)+close,checks:js.slice(modules[first].at,-close.length)};
}
// Fonts and logo go into the page itself, so the app asks no network for anything.
const brand=new URL('src/brand/',root);
async function styleSheet(){
 const font=async(family,file,type,rest)=>"@font-face{font-family:'"+family+"';src:url(data:font/"+type+';base64,'+(await readFile(new URL(file,brand))).toString('base64')+');'+rest+'}\n';
 // The title font has no lowercase x and s of its own, so two own letters stand in.
 return await font('Bowlby One','BowlbyOne-latin.woff2','woff2','')+await font('Clankbox Letters','clankbox-letters.otf','otf','unicode-range:U+73,U+78')+
  await font('Figtree','Figtree-latin.woff2','woff2','font-weight:400 700')+themeCss()+await read('src/style.css');
}
// The page without its code, and where the code goes.
const marker='<!-- CLANKER_BUNDLE -->';
async function pageTemplate(version){
 const logo=(await read('src/brand/logo.svg')).trim(),own={VERSION:version,LOGO:logo.replace('<svg ','<svg class="logo" aria-hidden="true" '),PAGE_ICON:'data:image/svg+xml,'+encodeURIComponent(logo),NIGHT:colors.night};
 const template=(await read('src/index.html')).replace(/\{\{([A-Z_]+)\}\}/g,(_,key)=>{
  if(Object.hasOwn(own,key))return own[key];
  if(!Object.hasOwn(limits,key))throw Error('Unknown HTML limit '+key);
  return String(limits[key]);
 }).replace('/* CLANKBOX_STYLE */',await styleSheet().then(css=>()=>css));
 if(template.split(marker).length!==2)throw Error('Expected a single bundle marker');
 return template;
}
async function bundle(version,entry,options={}){
 const written=pluginModules();
 for(const [id,def] of Object.entries(folders))checkSettings(id,def);
 return build({
  absWorkingDir:fileURLToPath(root),entryPoints:[entry],
  bundle:true,write:false,format:'iife',platform:'browser',target:'es2022',
  loader:{'.worklet.js':'text','.json':'text','.txt':'text','.clankbox':'base64'},define:{CLANKER_VERSION:JSON.stringify(version)},
  // The two lists of plugin folders are written here, from what is on disk.
  plugins:[{name:'plugin-folders',setup(b){b.onLoad({filter:/[\\/]src[\\/]plugins[\\/](list|parts)\.js$/},({path})=>({contents:written[/(\w+)\.js$/.exec(path)[1]]}));}}],
  legalComments:'inline',charset:'utf8',supported:{'inline-script':false},...options
 });
}
const ownVersion=async()=>shownVersion(JSON.parse(await read('package.json')).version);
// For npm run dev: the code as a file of its own, with the way back to the lines it was made from.
export async function bundlePage(entry){
 const version=await ownVersion(),template=await pageTemplate(version);
 const {outputFiles}=await bundle(version,entry,{sourcemap:'external',outfile:'app.js',logLevel:'silent'}),file=end=>outputFiles.find(f=>f.path.endsWith(end)).text;
 return {html:template.replace(marker,'<!-- DEV -->'),js:file('app.js'),map:file('app.js.map')};
}
export async function buildPages(){
 const version=await ownVersion(),template=await pageTemplate(version),result=await bundle(version,'src/checks/main.js');
 if(result.outputFiles.length!==1)throw Error('Unexpected external assets');
 const js=result.outputFiles[0].text;
 if(/<\/script/i.test(js))throw Error('Unescaped script terminator');
 const page=(code,flag='')=>template.replace(marker,()=>flag+'<script>\n'+code+'</script>');
 return {'index.html':page(splitBundle(js).app),'test.html':page(js,testFlag)};
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)for(const [name,page] of Object.entries(await buildPages())){
 await writeFile(new URL(name,root),page);
 console.log('Built '+name+' ('+Buffer.byteLength(page)+' bytes)');
}
