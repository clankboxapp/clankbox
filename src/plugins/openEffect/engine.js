import {OpenNode} from '../../engine/open-node.js';

export default function({slot,input,wet,dry,node,mixer,set}){
 if(!mixer.engine.workletsReady){input.connect(wet);this.configure=()=>{};this.fault='passes dry sound';return;}
 const part=this.open=new OpenNode(mixer.engine,this,slot.values,true);node(part.node);
 input.connect(part.node);part.node.connect(wet,0);part.node.connect(dry,1);
 this.configure=values=>{part.update(values);for(const [key,param] of part.places)set(param,values[key],key);};
}
