import {channelTarget} from '../../core/automation.js';
import {engine} from '../../engine/audio-engine.js';
import {$,el,tint} from '../../ui/dom.js';
import {openWindow,windowFoot} from '../../ui/oscillators.js';
import {openPluginBox} from '../../ui/open-plugin.js';
import {frameWindow} from '../../ui/window.js';

export default function(c){
 const box=openWindow(c,'Open instrument','openWindow','open'),body=el('div','windowBody openBody');let last=null;
 // Long enough for a sound that rises slowly, and never two at once.
 const play=()=>{
  if(!engine.buses.get(c.id)?.audible)return;if(last&&engine.voices.has(last))last.stop(engine.ctx.currentTime);
  last=engine.instruments.get(c.id).trigger(60,.8,engine.soon(),1);
 };
 const view=openPluginBox({kind:'instrument',values:()=>c,change:fn=>engine.change(()=>fn(c)),target:key=>channelTarget(c,key),play,grown:()=>{if(body.isConnected&&$('dialog').open)frameWindow($('dialog'),'open');}});
 body.append(view.box);tint(body,c.color,'accent');box.append(body);$('dialog').addEventListener('close',view.end,{once:true});
 $('dialog').editor={channel:c,refresh:view.refresh};windowFoot(c);
}
