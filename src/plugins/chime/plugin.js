import {channelColors} from '../../theme.js';
// The smallest instrument: a two-partial bell whose tone fades by itself.
export default {
 kind:'instrument',label:'Sine chime',group:'Advanced',after:'heldSine',
 description:'Play a clear tone with a fading tail.',words:['bell'],
 capabilities:{pitched:true},oneShot:true,
 defaults:{color:channelColors.sky,volume:.55,route:3},
 params:{ring:{label:'Ring',min:.04,max:3,step:.001,default:.8,unit:'s',scale:'log'}},
 presets:{Pin:{ring:.045},Tap:{ring:.085},Pluck:{ring:.19},Drop:{ring:.35},Bloom:{ring:.65},Trail:{ring:1.4},Mist:{ring:2.7}}
};
