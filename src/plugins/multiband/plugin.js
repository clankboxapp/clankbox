import {choice,db,hz,ms,number,says} from '../../core/describe.js';

// The borders cannot be moved further than this, and the limiter hears this much ahead.
export const LOWEST=60,HIGHEST=800,LOOKAHEAD=.0015;
// 1/.5412+1/1.3066, the lateness of a Butterworth filter of the fourth order.
const SPLIT_LATE=2.613125929752753,late=(border,rate)=>Math.ceil(SPLIT_LATE/(2*Math.tan(Math.PI*border/rate)));
export const BANDS=[['low','Low'],['mid','Middle'],['high','High']];
const band=(key,label,part,threshold,attack,release)=>({
 [key+'Threshold']:says(db(label+' threshold',-60,0,threshold),'Set how loud '+part+' may get before the compressor turns them down'),
 [key+'Ratio']:says(number(label+' ratio',1,20,.1,2,':1','log'),'Set how strongly '+part+' are turned down above the threshold. 1:1 changes nothing'),
 [key+'Attack']:says(ms(label+' attack',.1,200,attack),'Set how quickly '+part+' are turned down. Slow lets the start of each hit through'),
 [key+'Release']:says(ms(label+' release',5,1000,release),'Set how quickly '+part+' come back up afterwards'),
 [key+'Gain']:says(db(label+' gain',-24,24,0),'Raise or lower '+part+' after their compressor'),
 [key+'Solo']:choice(label+' solo',['Off','On'],'Off'),[key+'Mute']:choice(label+' mute',['Off','On'],'Off')
});
const params={
 low:says(hz('Low border',LOWEST,HIGHEST,120),'Set where the lows end and the middle begins'),high:says(hz('High border',HIGHEST,12000,2500),'Set where the middle ends and the highs begin'),
 ...band('low','Low','the lows',-20,30,180),...band('mid','Middle','the mids',-20,15,140),...band('high','High','the highs',-26,5,90),
 // As loud as before with most sounds. All the way up the ceiling is off.
 loudness:says(db('Loudness',0,24,4),'Turn the whole sound up into the limiter'),ceiling:says(db('Ceiling',-12,0,-.3),'Nothing gets louder than this. All the way up the limiter is off')
};
const each=(name,values)=>Object.fromEntries(BANDS.map(([key],i)=>[key+name,values[i]]));
// Low, middle and high for each of them.
const preset=({threshold,ratio,attack,release,gain,...rest})=>({...each('Threshold',threshold),...each('Ratio',ratio),...each('Attack',attack),...each('Release',release),...each('Gain',gain),...rest});
export default {
 kind:'effect',label:'Multiband compressor',group:'Essentials',after:'compressor2',
 description:'Even out lows, middle and highs apart from each other, and make a mix louder.',words:['maximizer','maximiser','three bands','master','loud','dynamics'],
 params,
 presets:{
  'Louder master':preset({threshold:[-20,-20,-28],ratio:[2,1.8,1.6],attack:[30,20,8],release:[160,140,80],gain:[0,0,1],loudness:7,ceiling:-1}),
  'Tame the bass':preset({low:150,threshold:[-18,-24,-24],ratio:[4,1,1],attack:[10,15,5],release:[140,140,90],gain:[3,0,0],loudness:0}),
  'Glue the drums':preset({low:110,high:4000,threshold:[-22,-24,-30],ratio:[2.5,2.5,2],attack:[30,25,15],release:[120,110,70],gain:[1.5,2,2.5],loudness:3}),
  'Bring the voice forward':preset({low:160,high:5000,threshold:[-24,-26,-34],ratio:[1.5,3,2.5],attack:[15,10,2],release:[120,130,60],gain:[-3,7,4],loudness:3,ceiling:-1}),
  // Leaves the sound as it was, whatever the borders say.
  'Neutral':{...each('Ratio',[1,1,1]),loudness:0,ceiling:0}
 },
 // Moving a border changes how late the sound is, so a song cannot do that by itself.
 automated:Object.keys(params).filter(k=>!['low','high'].includes(k)&&!params[k].options),
 processor:'clankerstudio-multiband',constants:{LOWEST,HIGHEST,LOOKAHEAD,SPLIT_LATE},alignedDry:true,limits:values=>values.ceiling<0,
 latency:({values},rate)=>late(values.low,rate)+late(values.high,rate)+Math.round(LOOKAHEAD*rate)
};
