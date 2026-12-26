import {pattern} from './curves.js';
// Twelve patterns each. The first plays the sound as it is, so that an effect with automation has a place to rest. `pattern` is
// the one a preset begins with, and it has to be heard at once.
const set=(text,settings={})=>({...settings,patterns:text.trim().split('\n').map(row=>pattern(...row.trim().split(' + ').map(x=>x==='-'?undefined:x)))});
export const start=set(`-
 Repeat quarters
 Repeat eighths
 Repeat sixteenths
 Ends in a stutter
 Faster and faster
 Backwards on 2 and 4
 Half speed twice
 Tape stop
 Scratch
 - + Gate sixteenths
 - + Rave gate`);
export const presets={
 'Drum Mangler':set(`-
 Every beat its own
 Mixed up
 Ends in a stutter
 Broken record
 Backwards sixteenths
 Triplets
 Repeat eighths + Three against four
 Falling down the stairs
 Repeat sixteenths + Fade in
 Slower and slower
 Tape stop`,{pattern:3}),
 'Turntable':set(`-
 Scratch
 Scratch all over
 Scratch + Rave gate
 Scratch all over + Gate sixteenths
 Backwards
 Backwards on 2 and 4
 Broken record
 Tape start
 Tape stop
 Double time
 Slow tape stop + Fade out`,{pattern:3,smooth:9}),
 'Gates Only':set(`-
 - + Gate quarters
 - + Gate eighths
 - + Gate sixteenths
 - + Gate short
 - + Rave gate
 - + Off the beat
 - + Three against four
 - + Soft and loud
 - + Pump
 - + Pump eighths
 - + Plucks`,{pattern:6,smooth:3}),
 'Slow Motion':set(`-
 Half speed
 Half speed twice
 Catch up
 Slow tape stop
 Tape stop
 Tape start
 Backwards
 Half speed + Pump
 Catch up + Soft and loud
 Backwards on 2 and 4
 Falling down the stairs`,{pattern:3,smooth:16}),
 'Melted Robot':set(`-
 Repeat thirty-seconds + Rave gate
 Backwards sixteenths + Gate sixteenths
 Triplets + Three against four
 Falling down the stairs + Plucks
 Faster and faster + Pump
 Mixed up + Soft and loud
 Scratch all over + Pump eighths
 Double time + Gate short
 Every beat its own + Off the beat
 Broken record + Plucks
 Repeat thirty-seconds + Only the last beat`,{pattern:8,smooth:2}),
 'Two Bar Trip':set(`-
 Ends in a stutter
 Faster and faster
 Backwards
 Half speed
 Double time
 Mixed up
 Tape stop
 Every beat its own
 Scratch
 Catch up
 Slower and slower`,{pattern:9,length:'2 bars'})
};
