// What the app says and knows about plugins that do not have a folder in
// src/plugins yet. The registry adds each entry to its descriptor, so shared
// code reads descriptors only. When a plugin moves, its entry moves with it.
import {FINISHER_LOOKAHEAD} from './limits.js';
import {hexaAutomated} from './hexa.js';

// The browser's own compressor looks 6 ms ahead while it is in the path.
// Browsers drop the fraction of these 6 ms. They keep the number in single precision.
const browserLookahead=(slot,rate)=>slot.bypass||!slot.mix?0:Math.floor(Math.fround(.006)*rate);
export const pluginInfo={
 hexa:{group:'Synths',automated:hexaAutomated,words:['strings','fm','six operator','6 op','additive','ensemble','porta','portamento','svf','detune','morph'],
  description:'Six operators with FM, ring modulation, harmonics, unison, a filter and chorus. Start from a string ensemble.'},
 tripleOsc:{automated:['cutoff','q'],words:['three oscillator','3 osc','osc','subtractive','saw','lead'],
  description:'Blend three oscillators for bass, chords and leads.'},
 fmDuo:{automated:['wave'],words:['fm','two operator','2 op','bell'],
  description:'Play two-operator FM bells, electric piano and glassy plucks.'},
 drumPads:{words:['drum machine','drum kit','pads','sampler'],description:'Play a drum kit from 32 pads and drop your own sounds on them.'},
 kick:{words:['bass drum','bd'],description:'Build a solid low drum with a sharp attack.'},
 snare:{description:'Mix noise and body for the backbeat.'},
 clap:{description:'Add a burst of layered handclaps.'},
 closed:{words:['hi-hat','hihat','hh'],description:'Cut the open hat with a short tick.'},
 open:{words:['hi-hat','hihat','hh'],description:'Sustain a bright metallic rhythm.'},
 tom:{description:'Add a tuned drum accent.'},
 perc:{description:'Play a short percussive accent.'},
 bass:{words:['sub'],description:'Play long sliding sub notes.'},
 rim:{description:'Add a crisp rim accent.'},
 cowbell:{description:'Play a metallic two-tone hit.'},
 crash:{words:['cymbal'],description:'Mark transitions with a broad splash.'},
 ride:{description:'Keep time with a ringing cymbal.'},
 shaker:{description:'Add a light noise pulse.'},
 sampler:{automated:['cutoff','resonance'],words:['sample','wav','audio file'],description:'Play library sounds across the keyboard.'},
 synth:{group:'Advanced',automated:['cutoff','q'],words:['subtractive','polysynth'],
  description:'Shape three oscillators, envelopes, filters and modulation.'},
 layer:{group:'Advanced',words:['stack'],description:'Trigger several channels with the same notes.'},
 heldSine:{group:'Advanced',words:['test tone'],description:'Hold a pure tone with a variable release.'},
 highpass:{words:['low cut','hpf'],description:'Cut low rumble below a cutoff frequency.'},
 eq:{words:['3-band','three band','equalizer','tone'],description:'Shape lows, mids and highs with three bands.'},
 compressor:{group:'Legacy',latency:browserLookahead,description:'The earlier compressor, kept for older songs.'},
 limiter:{group:'Legacy',latency:browserLookahead,limits:true,description:'The earlier limiter, kept for older songs.'},
 // Rebuilding a convolution buffer is not automation.
 reverb:{group:'Legacy',automated:['predelay','damping'],words:['room'],description:'Place sound in a room using convolution.',
  hint:'A stereo impulse is generated locally. Use 100% wet for a send return.'},
 delay:{words:['echo'],description:'Repeat echoes in time or at a fixed interval.',
  hint:'Choose Free to use the Time knob. D means dotted and T means triplet.'},
 drive:{words:['distortion','overdrive'],description:'Add saturation and harmonics.'},
 crusher:{group:'Advanced',words:['lo-fi','bitcrush'],description:'Reduce bit depth and sample resolution.',
  hint:ready=>ready?'Hold sets how many samples share each value.':'AudioWorklet unavailable. Only bit depth reduction is active.'},
 filter:{words:['low pass','high pass','wah'],description:'Sweep a resonant filter with optional modulation.'},
 chorus:{description:'Thicken a part with modulated copies.'},
 flanger:{description:'Sweep a short feedback delay.'},
 phaser:{description:'Move notches with all-pass filters.'},
 width:{words:['stereo','mono'],description:'Change the spread of the stereo image.',
  hint:'100% preserves the original stereo width. 0% sums to mono.'},
 gain:{words:['volume','trim'],description:'Trim level, invert polarity or sum to mono.'},
 duck:{group:'Legacy',automated:[],words:['sidechain','pump'],description:'Lower the level on every kick step. The Compressor replaces it.',
  hint:'Kick hits trigger gain reduction before mixer mute and solo. Browser previews are excluded.'},
 compressor2:{words:['sidechain','duck','pump','dynamics'],description:'Even out loud and quiet parts, or duck a sound under the kick.',
  hint:'Ratios below 1:1 make loud parts louder. Gain raises the result.'},
 eq7:{group:'Advanced',words:['7-band','seven band','parametric','equalizer'],description:'Shape seven bands with a live response curve.'},
 finisher:{limits:true,latency:(slot,rate)=>15+Math.round(FINISHER_LOOKAHEAD*rate/1000),
  words:['master','loudness','maximizer'],description:'Make a finished mix louder and cleaner with one knob.',
  hint:'Put it last on the Master and turn Amount up until it sounds full. 0% leaves the sound unchanged.',
  meterHint:({reduction},silent)=>silent?'Nothing is playing. Press Play to hear the finished mix.':
   reduction>6?'Working hard. Lower Amount if the mix sounds flat or distorted.':'Peaks stay below -0.5 dB while the rest gets louder.'},
 limiter2:{limits:true,latency:(slot,rate)=>Math.round(slot.values.lookahead*rate/1000),
  words:['peak','ceiling','loudness','maximizer'],description:'Stop peaks from passing a level you choose.',
  hint:'The Ceiling applies to the processed sound. Auto makeup raises the Threshold level to the Ceiling. Lookahead delays the whole slot.',
  meterHint:({reduction},silent)=>silent?'Nothing is playing. Route a channel to this insert to hear the limiter.':
   reduction>.05?'Peaks above the limit are being turned down.':'The sound stays below the limit and passes unchanged.'},
 hall:{words:['reverb','plate','room'],description:'Place a sound in a room, plate or hall.'},
 shape:{group:'Advanced',latency:slot=>slot.values.oversample==='On'?15:0,words:['distortion','waveshaper','fold'],
  description:'Bend or fold the waveform with optional oversampling.'}
};
