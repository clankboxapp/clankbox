import {MOVES,openParams} from '../../core/open-plugin.js';

export default {
 kind:'effect',label:'Open effect',group:'Advanced',
 description:'Use a free effect plugin that you open from a file.',words:['plugin','clap','wclap'],
 params:openParams,opensFile:true,automated:MOVES,tempoDependent:true,place:true,alignedDry:true,latency:slot=>slot.values.plugin?.late??0
};
