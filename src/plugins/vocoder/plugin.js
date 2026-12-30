import {choice,db,ms,number,says} from '../../core/describe.js';
import * as limits from '../../core/limits.js';

const inserts=Array.from({length:limits.INSERTS},(_,i)=>'Insert '+(i+1));
const params={
 sidechain:choice('Synth',['None',...inserts],'None'),
 notes:choice('Plays',['Chords','Roots','One note'],'Chords'),
 sound:choice('Sound',['Saw','Pulse','Breath'],'Saw'),
 note:says({...number('Pitch',24,84,1,55),integer:true},'Set how high or low the synth plays. With Chords and Roots the notes stay those of your song, with One note it is the note'),
 thick:says(number('Thick',0,1,.01,.35,'%'),'Lay more synths side by side for a wider, richer tone'),
 glide:says(number('Glide',0,1000,1,10,'ms','log'),'Set how long the synth takes to slide to the next note'),
 bands:says({...number('Bands',8,40,1,24),integer:true},'Few bands sound like an old robot, many follow the voice more closely'),
 formant:says(number('Formant',-12,12,.1,0,'st'),'Up sounds like a smaller mouth, down like a bigger one. The notes stay'),
 hiss:says(number('Hiss',0,1,.01,.6,'%'),'Let the real S and T through, so that words stay clear'),
 clarity:says(number('Clarity',0,1,.01,.7,'%'),'Even out the synth, so that every part of a word is heard'),
 attack:says(ms('Attack',.5,100,1.5),'Set how quickly the synth follows when the voice gets louder'),
 release:says(ms('Release',5,500,20),'Set how quickly the synth lets go. Short keeps words apart, long blurs them'),
 gate:says(db('Gate',-80,-10,-50),'Below this level the synth stays quiet, so the room between words is not heard'),
 width:says(number('Width',0,1,.01,.4,'%'),'Spread the bands to the left and right'),level:says(db('Level',-24,24,0),'Raise or lower the output level')
};
export default {
 kind:'effect',label:'Vocoder',group:'Essentials',after:'stutter',
 description:'Let a synth speak with your voice.',words:['robot','talk box','voice','speech','talking synth','choir'],
 params,
 presets:{
  'Every Word':{note:57,thick:.15,glide:0,bands:32,hiss:.9,clarity:.6,attack:1,release:8,gate:-46,width:0},
  'Talking Robot':{notes:'Roots',sound:'Pulse',note:50,thick:0,glide:0,bands:16,hiss:.6,clarity:.8,attack:1,release:15,width:0,level:-2},
  'Choir Machine':{note:60,thick:.8,glide:60,bands:32,hiss:.45,clarity:.6,attack:4,release:70,width:.9},
  'Whisper Synth':{sound:'Breath',bands:28,hiss:.5,clarity:.4,attack:1,release:25,width:.8,level:7},
  'Night Drive':{sound:'Pulse',note:52,thick:.5,glide:90,bands:20,formant:-2,hiss:.5,clarity:.7,attack:2,release:40,width:.6}
 },
 automated:Object.keys(params).filter(k=>!params[k].options&&!['bands'].includes(k)),
 processor:'clankerstudio-vocoder',alignedDry:true,keyed:true,place:'chords',internal:['mainDelay','keyDelay'],
 // A preset is a kind of voice. Which synth it speaks with stays as it is.
 keeps:['sidechain']
};
