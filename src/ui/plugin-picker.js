import {btn,el} from './dom.js';
import {modal} from './controls.js';

// Each descriptor names its group and brings its description and the words
// people search for, which are matched and never shown.
function pluginPicker(title,registry,choose){
 const box=modal(title),search=el('input','fxSearch'),list=el('div','fxResults');
 search.type='search';search.placeholder=search.title='Search by name or description';
 box.append(search,list);
 search.oninput=()=>{
  list.replaceChildren();
  const query=search.value.trim().toLowerCase();
  for(const group of ['Essentials','Synths','Advanced','Legacy']){
   let added=false;
   for(const [key,{label,description,words,group:own}] of Object.entries(registry)){
    if(group!==own)continue;
    if(![label+' '+description+' '+group,...words].some(text=>text.toLowerCase().includes(query)))continue;
    if(!added){list.append(el('h3','caps',group));added=true;}
    const item=btn(label,description,()=>choose(key));
    item.dataset.plugin=key;item.dataset.group=group;
    item.append(el('small','',description));list.append(item);
   }
  }
  if(!list.childElementCount)list.append(el('p','infoLine','No matches. Try a shorter name or clear the search.'));
 };
 search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();list.querySelector('button')?.click();}};
 search.oninput();search.focus();
}
export {pluginPicker};
