import {MOVES,openParams} from '../../core/open-plugin.js';
import {channelColors} from '../../theme.js';

export default {
 kind:'instrument',label:'Open instrument',group:'Advanced',
 description:'Play a free plugin that you open from a file.',words:['plugin','clap','wclap'],
 capabilities:{pitched:true,sustains:true},openOnAdd:true,
 defaults:{color:channelColors.lime,volume:.7,route:3},
 params:openParams,opensFile:true,automated:MOVES,steady:true,place:true,constants:{OPEN_FINE:3}
};
