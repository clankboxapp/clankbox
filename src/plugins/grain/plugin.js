import {channelColors} from '../../theme.js';
const named=text=>{const [label,full=label]=text.split('|');return {label,full};};
const param=(label,min,max,step,value,unit,help,scale='linear')=>({...named(label),min,max,step,default:value,unit,help,scale});
const level=(label,value,help)=>param(label,0,1,.001,value,'%',help);
const pick=(label,options,value,help)=>({...named(label),options,default:value,help});
const params={
 spot:level('Place|Place in the sound',.35,'Choose which part of the sound the cloud is made of. In the picture you can drag it.'),
 travel:param('Travel|Speed of the cloud',-2,2,.01,.15,'×','Set how fast the cloud moves through the sound. At 1 as fast as the sound itself, at 0 it stands still, and below 0 it goes back.'),
 scatter:level('Scatter|Scatter of the grains',.15,'Set how far around the place the grains are taken from. At 100% from anywhere in the sound.'),
 size:param('Size|Size of a grain',.008,.6,.001,.13,'s','Set how long each grain is. Long ones flow, very short ones buzz and crackle.','log'),
 density:param('Density|Density of the cloud',1,200,.1,38,'/s','Set how many grains begin in a second. At most 24 sound at once, so long grains come less often.','log'),
 tune:param('Pitch|Pitch of the grains',-24,24,.01,0,'st','Move all grains higher or lower. The speed stays.'),
 sparkle:level('Sparkle|Grains an octave higher',0,'Set how many of the grains sound an octave higher.'),
 back:level('Back|Grains that play backwards',0,'Set how many of the grains play backwards.'),
 width:level('Width|Width of the cloud',.7,'Spread the grains to the left and right.'),
 tone:param('Tone|Brightness of the cloud',150,18000,1,18000,'Hz','Take high tones away. All the way up nothing is taken.','log'),
 rise:param('Attack|Attack of the cloud',.003,6,.001,.12,'s','Set how slowly the cloud comes.','log'),
 fade:param('Release|Release of the cloud',.02,10,.001,.9,'s','Set how long the cloud stays after the key.','log'),
 root:{...param('Root|Key of the sound',0,127,1,64,'MIDI','Set the key at which the sound has its own pitch.'),integer:true},
 edge:pick('Grains|Shape of a grain',['Soft','Hard','Plucked'],'Soft','Choose how a grain begins and ends. Soft ones melt together, hard ones are rough, and plucked ones begin suddenly.'),
 freeze:pick('Freeze',['Off','On'],'Off','Hold the cloud where it is. The notes go on.')
};
export default {
 kind:'instrument',label:'Grain Cloud',group:'Synths',after:'pluck',openOnAdd:true,
 description:'Turn any sound, also your own voice, into a cloud you can play.',words:['granular','grains','cloud','texture','ambient','freeze','pad','voice','sample'],
 capabilities:{pitched:true,sustains:true,refs:['sampleId']},
 // What a channel gets when somebody opens a sound with it, from the menu of that sound.
 soundMenu:'Open in Grain Cloud',withSound:item=>({sampleId:item.id,root:Math.round(item.rootNote??60)}),defaults:{color:channelColors.aqua,volume:.7,route:3,sampleId:'factory:1:halo'},
 params,automated:['spot','travel','scatter','size','density','tune','tone'],
 presets:{
  'Slow Glass':{spot:.3,travel:.08,scatter:.2,size:.24,density:34,sparkle:.22,width:.9,rise:.5,fade:2.6},
  'Held Breath':{spot:.45,travel:.05,scatter:.12,size:.2,density:48,width:.8,rise:.35,fade:1.6,root:60},
  'Frozen Bow':{spot:.4,travel:0,scatter:.1,size:.16,density:56,tone:7000,width:.6,rise:.2,fade:1.1,freeze:'On',root:60},
  'Fireflies':{spot:.4,travel:.1,scatter:.6,size:.09,density:9,sparkle:.55,width:1,rise:.01,fade:1.8,edge:'Plucked',root:60},
  'Deep Fog':{spot:.5,travel:.06,scatter:.3,size:.42,density:20,tune:-12,tone:1400,width:.8,rise:1.1,fade:4,root:55},
  'Old Film':{spot:.3,travel:-.35,scatter:.14,size:.07,density:18,back:.7,tone:3200,width:.35,rise:.03,fade:.5,edge:'Hard',root:48},
  'Gravel Bass':{spot:.12,travel:.02,scatter:.08,size:.035,density:70,tone:2600,width:.3,rise:.005,fade:.16,edge:'Hard',root:33},
  'Rain on Tin':{spot:.1,travel:.1,scatter:.45,size:.03,density:26,sparkle:.3,width:1,rise:.05,fade:1.2,edge:'Plucked',root:60},
  'Swarm':{spot:.25,travel:.3,scatter:.05,size:.018,density:130,back:.3,width:.9,rise:.08,fade:.4,root:60}
 }
};
// A preset brings the sound it was made for, unless you have put in one of your own.
export const soundOf={'Default':'halo','Slow Glass':'halo','Held Breath':'veil','Frozen Bow':'bow60','Fireflies':'veil','Deep Fog':'tide','Old Film':'bow48','Gravel Bass':'ember','Rain on Tin':'tick','Swarm':'bow60'};
