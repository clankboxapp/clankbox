import * as limits from './limits.js';
// “Rain” becomes “Rain 2” when there is one already, and “Rain 2” becomes “Rain 3”. So two songs never look like one.
export function freeName(name,used){
 if(!used.has(name))return name;
 const [,start,number]=/^(.*?)(?: (\d{1,4}))?$/s.exec(name);
 for(let n=number?Number(number)+1:2;;n++){const next=start.slice(0,limits.PROJECT_NAME-String(n).length-1)+' '+n;if(!used.has(next))return next;}
}
