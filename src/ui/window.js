import {windows} from '../theme.js';
import {clamp} from '../core/math.js';
import {$,el} from './dom.js';

// Plugin windows are drawn at one size. A page with less room shows the whole
// window evenly smaller, so nothing is cut off or moves to another place.
const MARGIN=8,LEAST=.5,frames=new Map();
function fit(node){
 const [width,height]=frames.get(node);
 node.style.setProperty('--fit',1);
 // Without a drawn height the window is as tall as what it holds.
 const tall=height||node.scrollHeight+2;
 const fit=clamp(Math.min((innerWidth-2*MARGIN)/width,(innerHeight-2*MARGIN)/tall),LEAST,1);
 node.style.setProperty('--fit',fit);node.style.setProperty('--room',Math.max(0,innerHeight-tall*fit-MARGIN)+'px');
}
// Call again when a section opens or closes. `size` replaces the drawn size.
export function frameWindow(node,kind,size=windows[kind]){
 const [width,height]=size;
 frames.set(node,size);node.dataset.window=kind;node.classList.add('plugin');
 node.style.setProperty('--w',width+'px');node.style.setProperty('--h',height?height+'px':'auto');
 node.classList.toggle('free',!height);fit(node);
}
export function unframe(node){
 if(!frames.delete(node))return;
 node.classList.remove('plugin','free');delete node.dataset.window;
}
// The plugin in the title and the name of its channel beside it, when it has one.
export function nameWindow(title,plugin,own=''){
 title.replaceChildren(plugin);if(own&&own!==plugin)title.append(el('small','',own));
}
export const windowLogo=()=>$('dialog').querySelector('.logo').cloneNode(true);
export function installWindows(){
 addEventListener('resize',()=>{for(const node of frames.keys())if(node.isConnected)fit(node);else frames.delete(node);});
 // The close event arrives late, when another window may already be open.
 $('dialog').addEventListener('close',()=>{if(!$('dialog').open)unframe($('dialog'));});
}
