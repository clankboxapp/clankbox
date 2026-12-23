import {db,ms,number} from '../../core/describe.js';

const LOOKAHEAD=.002;
export default {
 kind:'effect',label:'Gate',group:'Essentials',after:'finisher',
 description:'Silence a sound when it drops below a level.',words:['noise gate','dynamics'],
 params:{threshold:db('Threshold',-80,0,-40),release:ms('Release',5,2000,120),closed:number('Closed level',0,1,.01,0,'%')},
 presets:{'Tight drums':{threshold:-28,release:45},'Clean up noise':{threshold:-55,release:250},
  'Gentle dip':{threshold:-34,release:180,closed:.3}},
 processor:'clankerstudio-gate',constants:{LOOKAHEAD},alignedDry:true,
 latency:(slot,rate)=>Math.round(LOOKAHEAD*rate),
 meters:true,lamp:{title:'Lights while the gate lets sound through',on:'● Open',off:'○ Closed',lit:stats=>stats.open},
 meterHint:({open},silent)=>silent?'Nothing is playing. Route a channel to this insert to hear the gate.':
  open?'The sound is above the Threshold and passes unchanged.':'The sound is below the Threshold. Lower it to let more through.',
 hint:'Opens 2 ms ahead of a sound so that its attack stays intact. The whole slot is delayed by those 2 ms.'
};
