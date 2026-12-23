// The theme is looks only, so it is kept in this browser and never in a song. A small
// script in the head of the page sets it before anything is drawn.
import {testMode} from '../environment.js';
import {colors,useTheme} from '../theme.js';
import {tintAgain} from './dom.js';

const key='clankerstudio.dock'+(testMode?'.test':'')+'.theme';
let theme='';
const currentTheme=()=>theme;
// Every canvas that is not drawn all the time has a `repaint`.
function setTheme(name,keep=true){
 theme=useTheme(name);document.documentElement.dataset.theme=theme;
 document.querySelector('meta[name=theme-color]').content=colors.night;
 if(keep)try{localStorage.setItem(key,theme);}catch{}
 tintAgain();for(const canvas of document.querySelectorAll('canvas'))canvas.repaint?.();
}
function readTheme(){let kept=null;try{kept=localStorage.getItem(key);}catch{}setTheme(kept,false);}
export {currentTheme,readTheme,setTheme};
