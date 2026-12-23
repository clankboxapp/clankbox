import {db} from '../engine/shared.js';
import {clamp} from '../core/math.js';
import {Project,feeds,stripById} from '../core/project.js';
import {canSidechain,sidechainName,sidechainSource,sidechainSources} from '../core/routing.js';
import {effectFor} from '../core/registry.js';
import {$,el,toast} from './dom.js';

// Live meters and sidechain choices for effects that react to level.
let heard=0;
const levelText=x=>x>1e-5?db(x).toFixed(1)+' dB':'silent';
function meterRow(box,id,label,max){
 const row=el('div','dynMeter'),meter=el('meter'),value=el('output');
 meter.id=id;meter.min=0;meter.max=max;meter.value=0;meter.setAttribute('aria-label',label);
 value.id=id+'Text';row.append(el('span','caps',label),meter,value);box.append(row);
}
function dynamicsPanel(panel,fx){
 const box=el('div','dynamics');box.id='dynamics';
 meterRow(box,'dynIn','Input',60);
 meterRow(box,'reduction','Reduction',36);
 meterRow(box,'dynOut','Output',60);
 const light=effectFor(fx).lamp;
 if(light){const lamp=el('output','',light.off);lamp.id='dynLamp';lamp.title=light.title;box.prepend(lamp);}
 const hint=el('p','infoLine');hint.id='dynHint';panel.append(box,hint);
}
function sidechainOptions(id){
 return sidechainSources(Project,id).map(i=>[sidechainName(i),i?i+' · '+stripById(i).name:'None']);
}
function showLevel(id,x){$(id).value=clamp(db(x)+60,0,60);$(id+'Text').textContent=levelText(x);}
function drawDynamics(stats,fx){
 if(!$('dynamics')||!stats||stats.input===undefined)return;
 showLevel('dynIn',stats.input);showLevel('dynOut',stats.output);
 const cut=stats.reduction,source=sidechainSource(fx);
 $('reduction').value=Math.max(0,cut);
 $('reductionText').textContent=cut<-.05?'+'+(-cut).toFixed(1)+' dB':cut>=99?'muted':cut.toFixed(1)+' dB';
 const {lamp,meterHint}=effectFor(fx);
 if(lamp){const on=!!lamp.lit(stats);$('dynLamp').classList.toggle('on',on);$('dynLamp').textContent=on?lamp.on:lamp.off;}
 if(meterHint){$('dynHint').textContent=meterHint(stats,stats.input<1e-5);return;}
 const name=source&&stripById(source).name,now=performance.now();
 if(stats.key>=1e-5)heard=now;
 $('dynHint').textContent=!source?'Turns down whatever passes the Threshold. Choose a Sidechain insert to duck this sound under another.':
  now-heard>1500?name+' is silent. Play a sound on Insert '+source+' to duck this one.':
  name+' (Insert '+source+') controls the level here. Its fader and mute do not matter.';
}
// A factory sidechain preset follows the Kick, wherever it is routed. A saved
// preset keeps its own insert. Neither may listen to itself or close a loop.
function fitSidechain(values,id,factory){
 const saved=Number(values.sidechain.slice(7))||0;
 if(!saved)return values;
 const kick=Project.channels.find(c=>c.type==='kick')?.route||0;
 const source=[...(factory?[kick]:[]),saved].find(i=>i&&canSidechain(Project,id,i))||0;
 if(!source)toast('Insert '+saved+' cannot control this insert. Put the Compressor on the sound to duck, then choose a Sidechain insert.');
 return {...values,sidechain:sidechainName(source)};
}
function sidechainChannel(fx){
 const source=sidechainSource(fx),routed=source?Project.channels.filter(c=>feeds(c,source)):[];
 return routed.find(c=>c.type==='kick')??routed[0];
}
// Any insert counts as the same preset. Only on or off is part of the sound.
const samePreset=(key,a,b)=>a===b||(key==='sidechain'&&a!=='None'&&b!=='None');
export {drawDynamics,dynamicsPanel,fitSidechain,samePreset,sidechainChannel,sidechainOptions};
