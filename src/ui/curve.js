import {colors,fade} from '../theme.js';
import {clamp} from '../core/math.js';
import {$,canvas2d,el,pointIn,toast} from './dom.js';
import {drag,popup,tip} from './controls.js';

// A line that is drawn by hand: points [x, y, bend], x from 0 to 1. Drag a point, or the line between two to bend it. A double-click
// adds or removes a point. `points` gives them, `put(points,action)` takes them: without an action it is one move of a drag.
//  low, high    the lowest and highest y
//  round        the last point leads back to the first. Otherwise a point stands at both ends and stays there
//  most         how many points there may be
//  at(points,x) the height of the line
//  tall(x)      the highest y at a place, if that is not the same everywhere
//  grid, rise   the raster across, in parts of the whole, and upwards
//  name, say    for a screen reader: what it is, and a height in words
//  under(g,X,Y,w,h)  draws behind the line. extra: more entries for the menu. host: the dialog it stands in, if it does
export function curveView({className,color,points,put,commit,low,high,round=false,most,at,tall=()=>high,grid=()=>16,rise=20,name,say=v=>Math.round(v*100)+'%',under,extra=[],host,zero=low}){
 const canvas=el('canvas',className),pad=8;let chosen=0;canvas.tabIndex=0;canvas.setAttribute('role','application');
 const X=x=>pad+x*(canvas.clientWidth-2*pad),Y=y=>pad+(high-y)/(high-low)*(canvas.clientHeight-2*pad),snap=v=>Math.round(v*grid())/grid(),fine=v=>Math.round(v*1000)/1000,exact=v=>Math.round(v*(round?1e3:1e6))/(round?1e3:1e6);
 const placeX=e=>clamp((e.x-pad)/(canvas.clientWidth-2*pad),0,1),placeY=e=>high-(e.y-pad)/(canvas.clientHeight-2*pad)*(high-low),limit=(x,y)=>Math.min(fine(clamp(y,low,tall(x))),tall(x)),ends=(i,s=points())=>!i||!round&&i===s.length-1;
 const speak=()=>{const s=points();chosen=Math.min(chosen,s.length-1);const [x,y]=s[chosen];canvas.setAttribute('aria-label',name+', point '+(chosen+1)+' of '+s.length+' at '+say(x)+', height '+say(y)+'. Left and Right choose a point, Up and Down move it, with Shift they move it in time. Insert adds one, Delete removes it.');};
 const change=(s,action)=>{put(s,action);speak();};
 const add=(x,y)=>{const s=points();if(s.length>=most){toast('A shape can have '+most+' points.');return false;}const i=Math.min(s.filter(p=>p[0]<=x).length,round?s.length:s.length-1);x=exact(x);change([...s.slice(0,i),[x,limit(x,y),0],...s.slice(i)]);chosen=i;speak();return true;};
 const remove=i=>{const s=points();if(ends(i)){toast(i?'The last point stays. Move it up or down.':'The first point stays. Move it up or down.');return;}chosen=i-1;change(s.filter((_,k)=>k!==i),'Remove a point of '+name);};
 const moveTo=(i,x,y)=>{const s=structuredClone(points());if(!ends(i,s))s[i][0]=exact(clamp(x,s[i-1][0],s[i+1]?.[0]??1));s[i][1]=limit(s[i][0],y);change(s);};
 const nearest=e=>{let best=-1,near=13;points().forEach(([x,y],i)=>{const d=Math.hypot(X(x)-e.x,Y(y)-e.y)-i*.01;if(d<near){near=d;best=i;}});return best;};
 const top=()=>{if(host)host.append($('tip'));};
 canvas.repaint=()=>{
  const w=canvas.clientWidth,h=canvas.clientHeight,s=points(),lines=grid();if(w<20)return;const g=canvas2d(canvas);chosen=Math.min(chosen,s.length-1);
  g.lineWidth=1;for(let i=0;i<=lines;i++){g.strokeStyle=i%4?fade(colors.line,.45):colors.line;const x=Math.round(X(i/lines))+.5;g.beginPath();g.moveTo(x,pad);g.lineTo(x,h-pad);g.stroke();}
  if(zero>low){g.strokeStyle=colors.line;g.beginPath();g.moveTo(X(0),Y(zero));g.lineTo(X(1),Y(zero));g.stroke();}
  under?.(g,X,Y,w,h);
  g.beginPath();s.forEach((p,i)=>{const [x1,y1]=s[i+1]??[1,round?s[0][1]:p[1]];g.lineTo(X(p[0]),Y(p[1]));if(p[2])for(let k=1;k<20;k++){const x=p[0]+(x1-p[0])*k/20;g.lineTo(X(x),Y(at(s.slice(0,i+2),x)));}if(i===s.length-1&&x1>p[0])g.lineTo(X(x1),Y(y1));});
  g.strokeStyle=color;g.lineWidth=2.4;g.stroke();g.lineTo(X(1),Y(zero));g.lineTo(X(0),Y(zero));g.fillStyle=fade(color,.14);g.fill();
  const own=canvas.matches(':focus-visible');s.forEach(([x,y],i)=>{g.beginPath();g.arc(X(x),Y(y),i===chosen&&own?6:s.length>40?2:s.length>24?3:4,0,7);g.fillStyle=i===chosen&&own?colors.text:color;g.fill();});
 };
 canvas.onfocus=canvas.onblur=canvas.repaint;canvas.speak=speak;canvas.begin=()=>{chosen=0;speak();};
 canvas.title='Drag a point, or the line between two points to bend it • Double-click adds or removes a point • Shift leaves the grid';
 canvas.onpointerdown=e=>{
  if(e.button!==0)return;const from=pointIn(canvas,e),i=nearest(from),start=structuredClone(points());
  if(i>=0){
   chosen=i;canvas.repaint();speak();
   drag(e,ev=>{const to=pointIn(canvas,ev),x=(to.x-pad)/(canvas.clientWidth-2*pad),y=placeY(to);moveTo(i,ev.shiftKey?x:snap(x),ev.shiftKey?y:Math.round(y*rise)/rise);top();tip(ev,say(points()[i][0])+' · '+say(points()[i][1]));},undefined,'Shape '+name);return;
  }
  const x=placeX(from),part=start.filter(p=>p[0]<=x).length-1,rising=(start[part+1]?.[1]??start[0][1])>=start[part][1]?1:-1;
  drag(e,ev=>{const by=from.y-pointIn(canvas,ev).y,s=structuredClone(points());if(Math.abs(by)<3||!s[part])return;s[part][2]=fine(clamp(start[part][2]+rising*by/(canvas.clientHeight/2),-1,1));change(s);},undefined,'Bend '+name);
 };
 canvas.ondblclick=e=>{const p=pointIn(canvas,e),i=nearest(p);if(i>=0)remove(i);else if(add(placeX(p),placeY(p)))commit('Add a point to '+name);};
 canvas.oncontextmenu=e=>{
  e.preventDefault();const p=pointIn(canvas,e),i=nearest(p);
  if(host){host.append($('menu'));host.addEventListener('close',()=>{document.body.append($('menu'));$('menu').hidden=true;},{once:true});}
  popup(e,[i>=0?['Remove this point',()=>remove(i)]:['Add a point here',()=>{if(add(placeX(p),placeY(p)))commit('Add a point to '+name);}],...extra]);
 };
 canvas.onkeydown=e=>{
  const s=points(),[x,y]=s[chosen]??s[0],across={ArrowLeft:-1,ArrowRight:1}[e.key],up={ArrowUp:1,ArrowDown:-1}[e.key],unit=(high-low)/20;
  if(across&&e.shiftKey){moveTo(chosen,x+across/grid(),y);commit('Shape '+name);}
  else if(across){chosen=clamp(chosen+across,0,s.length-1);speak();canvas.repaint();}
  else if(up){moveTo(chosen,x,y+up*(e.shiftKey?unit/10:unit));commit('Shape '+name);}
  else if(e.key==='Insert'||e.key==='+'){const to=s[chosen+1]?.[0]??1;if(add((x+to)/2,at(s,(x+to)/2)))commit('Add a point to '+name);}
  else if(e.key==='Delete'||e.key==='Backspace')remove(chosen);else return;
  e.preventDefault();e.stopPropagation();
 };
 return canvas;
}
