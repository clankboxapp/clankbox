import {existsSync,readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';

// Links between documents. Code is not text: links and headings in it do not count.
const prose=s=>s.replace(/^( *)```[^]*?^\1```$/gm,'');
const slug=h=>h.toLowerCase().replace(/<[^>]*>|[^\p{L}\p{N}\s_-]/gu,'').trim().replace(/\s/g,'-');
const anchors=s=>new Set([...[...prose(s).matchAll(/^#{1,6} (.+)$/gm)].map(m=>slug(m[1])),...[...s.matchAll(/<a id="([^"]+)"/g)].map(m=>m[1])]);
export const readAll=(files,root='.')=>new Map(files.map(f=>[f,readFileSync(join(root,f),'utf8').replaceAll('\r\n','\n')]));
export function brokenLinks(all,root='.'){
 const wrong=[];
 for(const [file,s] of all)for(const [,to] of prose(s).replace(/`[^`\n]*`/g,'').matchAll(/\]\(([^)\s]+)\)/g)){
  if(/^[a-z]+:/i.test(to))continue;
  const [path,part]=to.split('#'),target=path?join(dirname(file),decodeURIComponent(path)).replaceAll('\\','/'):file;
  if(!existsSync(join(root,target))&&!all.has(target)){wrong.push(file+' → '+to);continue;}
  if(part&&!anchors(all.get(target)??readFileSync(join(root,target),'utf8')).has(part))wrong.push(file+' → '+to);
 }
 return wrong;
}
// Files of the project that a document names in code letters.
export function missingFiles(all,root='.'){
 const wrong=new Set();
 for(const [file,s] of all)for(const [,name] of s.matchAll(/`((?:src|test|docs)\/[\w./-]*\.\w+)`/g))if(!existsSync(join(root,name)))wrong.add(file+': '+name);
 return [...wrong];
}
