import {effectTarget} from '../../core/automation.js';
import {engine} from '../../engine/audio-engine.js';
import {openPluginBox} from '../../ui/open-plugin.js';

export default function(panel,fx){
 panel.append(openPluginBox({kind:'effect',values:()=>fx.values,change:fn=>{fn(fx.values);engine.mixer?.sync();},target:key=>effectTarget(fx,key)}).box);
}
