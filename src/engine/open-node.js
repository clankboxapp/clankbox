import {MOVES,fromState} from '../core/open-plugin.js';
import {beginTrial,endTrial,look,ready,whyNot} from '../storage/open-plugins.js';
import {processorStopped,statusChanged} from './status.js';
import {Project} from '../core/project.js';
import {onStart,tellPlace} from './place.js';
import {engine as live} from './audio-engine.js';

let count=0;const nodes=new Set();
// What a pitch of the song has beyond whole keys, as a factor. The whole ones go to the plugin with the note.
const beyond=c=>{const p=c.pitch+Project.master.pitch;return 2**(Math.round((p-Math.round(p))*1000)/12000);};
// After a file has come in, or may be tried again.
export function renewOpen(){for(const n of nodes)n.update(n.values);statusChanged();}
// The song starts at this frame.
onStart((engine,frame)=>{for(const n of nodes)if(n.engine===engine)n.send({starts:frame});});
// The node of one open plugin, for an instrument or an effect. `owner` carries what is wrong with it. Without the plugin's file it
// is silent, or passes the sound of an effect.
export class OpenNode{
 constructor(engine,owner,values,effect=false){
  this.engine=engine;this.owner=owner;this.key=++count;this.effect=effect;this.values=values;nodes.add(this);
  this.node=new AudioWorkletNode(engine.ctx,'clankerstudio-open',{numberOfInputs:1,numberOfOutputs:effect?2:1,outputChannelCount:effect?[2,2]:[2],channelCount:2,channelCountMode:'explicit',
   processorOptions:{key:this.key,...this.whole(values)}});tellPlace(engine);
  this.places=MOVES.map(key=>[key,this.node.parameters.get(key)]);
  this.node.onprocessorerror=()=>this.stopped();
  this.node.port.onmessage=({data})=>{if(data.error)this.stopped(data.error);else if(data.fine&&this.sent.sha)endTrial(this.sent.sha);};
 }
 stopped(why=''){processorStopped(this.owner,(this.sent.name??'The plugin')+' stopped'+(why?': '+why:'.'));}
 whole({plugin,knobs,state,moves}){
  const there=ready(plugin);this.sent={sha:there?plugin.sha:null,id:plugin?.id,name:plugin?.name,late:plugin?.late??0,state,knobs:new Map(knobs),tempo:Project.tempo,higher:this.higher(),moves:JSON.stringify(moves)};this.tell(true);
  if(!there){if(whyNot(plugin)==='loading')look(plugin).then(renewOpen);}
  else if(this.engine===live)beginTrial(plugin.sha,this.engine.ctx);
  return {module:there?.module,want:there?.want,sha:plugin?.sha,which:plugin?.id,state:there&&state?fromState(state):null,knobs,moves,late:plugin?.late??0,tempo:Project.tempo,higher:this.higher()};
 }
 higher(){return this.effect?1:beyond(this.values);}
 // A turned Pitch knob is no change that comes here by itself. Every note asks for it, as in our own instruments.
 tone(){const now=this.higher();if(now!==this.sent.higher)this.send({higher:this.sent.higher=now});}
 // An instrument says for itself why it is silent, see its limits().
 tell(fresh=false){const why=this.effect&&whyNot(this.values.plugin);if(why)this.owner.fault=why+' · passes dry sound';else if(fresh)this.owner.fault=undefined;}
 update(values){
  this.values=values;const {plugin,knobs,state,moves}=values,s=this.sent;if(s.tempo!==Project.tempo)this.send({tempo:s.tempo=Project.tempo});this.tone();
  if((ready(plugin)?plugin.sha:null)!==s.sha||plugin?.id!==s.id||(plugin?.late??0)!==s.late){this.send({begin:this.whole(values)});return;}
  const now=JSON.stringify(moves);if(now!==s.moves){s.moves=now;this.send({moves});}
  if(state!==s.state){s.state=state;s.knobs=new Map(knobs);if(s.sha)this.send({sound:{state:state?fromState(state):null,knobs}});this.tell();return;}
  this.tell();const turns=knobs.filter(([id,v])=>s.knobs.get(id)!==v);if(!turns.length)return;
  for(const [id,v] of turns)s.knobs.set(id,v);this.send({turns});
 }
 // Everything comes with a small node of its own. In an export a message could arrive after the music went on, and in a page that was
 // opened as a file, Chrome refuses a compiled plugin in a message.
 send(...events){new AudioWorkletNode(this.engine.ctx,'clankerstudio-openNotes',{numberOfInputs:0,processorOptions:{key:this.key,events}});}
 close(){nodes.delete(this);this.node.onprocessorerror=this.node.port.onmessage=null;this.node.port.postMessage('close');this.node.disconnect();}
}
