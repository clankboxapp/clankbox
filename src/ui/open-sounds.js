import {btn,el,options} from './dom.js';

// The list of sounds that a plugin file brings along: search, categories, one before and one after. `choose` gets an entry and says
// when it is done. Whoever goes through the list quickly hears where they stop, not every sound on the way.
export function soundList(choose){
 const box=el('section','openSounds'),bar=el('div','openSoundBar'),search=el('input'),kinds=el('select'),list=el('div','openSoundList'),now=el('output','openSoundNow');
 let all=[],shown=[],current='',at=-1,next=null,busy=false;
 const nameOf=([name,group])=>(group?group+' · ':'')+name;
 box.setAttribute('aria-label','Sounds');search.type='search';search.placeholder=search.title='Search the sounds';kinds.title='Kind of sound';kinds.setAttribute('aria-label','Kind of sound');
 list.setAttribute('role','listbox');list.setAttribute('aria-label','Sounds of this plugin');list.tabIndex=0;
 bar.append(btn('','Previous sound',()=>step(-1),'presetArrow','previous'),now,btn('','Next sound',()=>step(1),'presetArrow','next'),search,kinds);box.append(bar,list);
 function mark(see=true){
  at=shown.findIndex(s=>nameOf(s)===current);now.textContent=current||'Choose a sound';
  for(const row of list.querySelectorAll('[aria-selected=true]'))row.setAttribute('aria-selected','false');
  const row=at<0?null:list.children[at];if(row){row.setAttribute('aria-selected','true');if(see)row.scrollIntoView({block:'nearest'});list.setAttribute('aria-activedescendant',row.id);}else list.removeAttribute('aria-activedescendant');
 }
 function fill(){
  const words=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);shown=all.filter(s=>(!kinds.value||s[1]===kinds.value)&&words.every(w=>nameOf(s).toLowerCase().includes(w)));
  list.replaceChildren(...shown.map((s,i)=>{const row=el('div','openSound');row.id='openSound'+i;row.setAttribute('role','option');row.setAttribute('aria-selected','false');row.append(el('span','',s[0]),el('small','',s[1]));row.onclick=()=>take(s);return row;}),
   ...(shown.length?[]:[el('p','infoLine','No sound with that name. Try fewer letters.')]));mark();
 }
 async function take(sound){
  current=nameOf(sound);mark();next=sound;if(busy)return;busy=true;
  try{while(next){const one=next;next=null;await choose(one,nameOf(one),()=>!next);}}finally{busy=false;}
 }
 const step=by=>{if(shown.length)take(shown[at<0?by>0?0:shown.length-1:(at+by+shown.length)%shown.length]);};
 search.oninput=kinds.onchange=fill;
 search.onkeydown=e=>{if(e.key==='Enter'&&shown.length){e.preventDefault();take(shown[0]);list.focus();}};
 list.onkeydown=e=>{const go={ArrowDown:1,ArrowUp:-1,ArrowRight:1,ArrowLeft:-1}[e.key];if(go)step(go);else if(e.key==='Home'&&shown.length)take(shown[0]);else if(e.key==='End'&&shown.length)take(shown.at(-1));else return;e.preventDefault();e.stopPropagation();};
 return {box,show(sounds,name=''){
  if(sounds!==all){all=sounds;search.value='';const groups=[...new Set(all.map(s=>s[1]))];options(kinds,[['','All '+all.length+' sounds'],...groups.filter(Boolean).map(g=>[g,g+' ('+all.filter(s=>s[1]===g).length+')'])],'');kinds.hidden=groups.length<2;current=name;fill();}
  else if(!busy&&current!==name){current=name;mark();}
 }};
}
