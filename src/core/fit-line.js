// Settings that are lists of numbers, for core/fit.js. Apart, so that a plugin can use it without the rest.
export const HAIR=.001;
// A drawn line of [place, height, bend]. It begins at 0 and never goes back. A closed one ends at 1, and `under` keeps the
// height below the place, where the format allows a billionth.
export function fitLine(line,put,low,high,{closed=false,under=false}={}){
 if(!Array.isArray(line))return;
 for(const [i,p] of line.entries()){
  put(p,0,!i?0:closed&&i===line.length-1?1:line[i-1]?.[0],i?1:0,false,HAIR);
  const top=under?p?.[0]:high;if(!(under&&p?.[1]>=low&&p[1]<=top+1e-9))put(p,1,low,top,false,HAIR);
  put(p,2,-1,1);
 }
}
export const fitList=(list,put,low,high)=>{if(Array.isArray(list))for(const i of list.keys())put(list,i,low,high);};
