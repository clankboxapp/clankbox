import {kitNames,kitSound} from './kits.js';
// Variations override only the listed settings. Existing defaults remain the first patch.
const variations={
 sampler:{'Slow swell':{attack:.38},'Quick fade':{decay:.15,sustain:.05},'Half speed':{rate:.5},
  'Double speed':{rate:2},'Tape lift':{fine:12},'Low octave':{root:72},'Feather in':{attack:.045}},
 highpass:{'Remove rumble':{cutoff:38},'Thin texture':{cutoff:630}},
 eq:{'Warm lows':{low:3,high:-2},'Bright edge':{low:-2,high:4}},
 compressor:{'Light touch':{ratio:2,threshold:-12},'Tight drums':{ratio:6,threshold:-22}},
 limiter:{'Gentle peaks':{threshold:-3},'Long recovery':{release:380}},
 reverb:{'Short room':{size:.55},'Long chamber':{size:3.2}},
 delay:{'Fading echoes':{feedback:.52},'Short trail':{feedback:.16}},
 drive:{'Light warmth':{drive:4},'Burnished':{drive:20}},
 crusher:{'Grain':{bits:5,hold:3},'Fine texture':{bits:12,hold:2}},
 filter:{'Soft focus':{cutoff:580},'Open air':{cutoff:7800}},
 chorus:{'Slow spread':{rate:.21},'Ripples':{rate:2.1}},
 flanger:{'Slow orbit':{rate:.12},'Rapid tide':{rate:1.8}},
 phaser:{'Low sweep':{center:240},'Bright sweep':{center:2100}},
 width:{'Narrow stage':{width:.55},'Wide stage':{width:1.75}},
 gain:{'Unity':{level:0},'Quiet':{level:-12}},
 duck:{'Light dip':{depth:4},'Deep dip':{depth:18}}
};
export function factoryBank(def,defaults){
 let edits=variations[def.id];
 if(def.kit)edits={
  'Short hit':{decay:.075},'Open tail':{decay:.68},'Velvet':{tone:.16,drive:.03},
  'Clear edge':{tone:.9,drive:.1},'Heat':{drive:.78},'Dark tap':{tone:.26,decay:.09},
  'Bright tail':{tone:.88,decay:.54,drive:.24}
 };
 if(def.id==='heldSine'){
  edits=Object.fromEntries(Object.entries({'Pin':.045,'Tap':.085,'Pluck':.19,'Drop':.35,'Bloom':.65,'Trail':1.4,'Mist':2.7})
   .map(([name,time])=>[name,{release:time}]));
 }
 const bank={Default:defaults};
 for(const [name,patch] of Object.entries(edits||{}))bank[name]={...defaults,...patch};
 if(def.kit)for(const name of kitNames)bank[name]={...defaults,...kitSound(name,def.id)};
 return bank;
}
