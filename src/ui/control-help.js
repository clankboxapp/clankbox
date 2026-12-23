const hints={
 Pan:'Place the sound left or right',Width:'Narrow or widen the stereo image',
 Swing:'Delay alternate steps',Velocity:'Set how hard the next note plays',
 Pitch:'Transpose in semitones',Fine:'Tune in cents',Octave:'Shift in whole octaves',Semi:'Transpose in semitones',
 Tone:'Adjust the brightness',Drive:'Push the sound into saturation',Bias:'Offset the waveform before shaping',
 Level:'Set the oscillator level',Unison:'Stack detuned voices',Spread:'Detune the stacked voices',
 Glide:'Set how long pitch takes to slide',Sub:'Blend in a lower oscillator',Noise:'Blend in noise',
 Voices:'Limit simultaneous notes',Envelope:'Set how far the envelope moves the filter',
 Rate:'Set modulation speed',Depth:'Set the strength of the effect',
 Attack:'Set how quickly the envelope engages',Decay:'Set how long the sound takes to fade',
 Sustain:'Set the held level',Release:'Set how quickly the envelope recovers',Ring:'Set the ringing time',
 Speed:'Faster also sounds higher, slower also sounds lower, like a record',Cutoff:'Move the filter edge',
 Resonance:'Emphasize frequencies near cutoff',Q:'Adjust the width of the resonance',
 Threshold:'Set the level where gain reduction starts',Ratio:'Set compression strength',
 Knee:'Soften the transition into compression','Knee type':'How gently the compression starts around the threshold',
 Sidechain:'Which insert controls the level. Only inserts that cannot cause feedback are listed',
 Gain:'Raise or lower the output level','Closed level':'How much sound passes while closed. 100% means no gating',Makeup:'Raise the compressed level',
 Ceiling:'Set the processed peak limit',Lookahead:'Delay audio to anticipate peaks',
 Size:'Change the apparent room size',Damping:'Control high frequencies in the tail',
 'Pre-delay':'Delay the start of the reflections',Modulation:'Add motion to the reverb tail',
 Amount:'Turn up for a louder, fuller mix. 0% changes nothing',
 'Low-cut':'Remove low frequencies','High-cut':'Darken the sound going in. The top setting leaves it open',
 Diffusion:'Low gives separate echoes. High gives a smooth, dense wash','Low-pass':'Reduce high frequencies',
 Feedback:'Feed more of the effect back into itself',Time:'Set the free delay time',
 Delay:'Set the time before the delayed copy',Center:'Move the center of the sweep',
 Hold:'Set how long the current value is held',Reduction:'Set the amount of ducking',
 'Wet mix':'Blend in the processed sound','LFO rate':'Set modulation speed','LFO depth':'Set modulation range'
};
export function controlHelp(label){
 if(Object.hasOwn(hints,label))return hints[label];
 if(label.startsWith('Send '))return 'Set how much signal reaches the return';
 if(/volume$|^(Output|Gain)$/i.test(label))return 'Adjust the output level';
 if(/ Q$/.test(label))return 'Narrow or widen this band';
 if(/ (frequency|Hz)$/.test(label))return 'Move the band along the frequency range';
 if(/^Band \d width$/.test(label))return 'Widen or narrow this band. On pass types a narrow width adds a peak at the edge';
 if(/^Band \d level$/.test(label))return 'Boost or cut this frequency band';
 if(/ gain$|^(Low|Mid|High)$/.test(label))return 'Boost or cut this frequency band';
 return 'Adjust the mapped controls together';
}
