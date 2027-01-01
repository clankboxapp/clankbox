// Which checks a phase may skip, and how --phase picks them. The page and the
// Node runner both read this file. A check whose name matches no group always
// runs, and so does a group whenever test/plan.mjs is not sure.
export const groups={
 osc:{label:'Triple Osc and FM Duo',names:[/^Phase 16(\.1)? · (?!scheduler lateness)/,/^Phase 19 · Custom shape/,
  /^Phase 19\.1 · (HQ off|cutoff envelope|envelope drag|raw generator|the mix always)/,
  /^Phase 19\.2 · (Channel settings|Volume envelope|negative Detune|the Triple Osc)/,/^Phase 22 · (R8|shape buttons)/]},
 hexa:{label:'Hexa Synth',names:[/^Phase 20 · (?!process time)/]},
 pads:{label:'Drum pads',names:[/^Phase 19 · (?!Custom shape)/]},
 effects:{label:'Effects',names:[/^Phase 12 · (Hall|Limiter|Shaper|Studio EQ)/,/^Phase 13B · (50%|auto makeup|hall size|static EQ)/,
  /^Phase 15 · Makeup/,/^Phase 1[78] · /]},
 // Real-time waiting. Runs when the engine or the core changed.
 timing:{label:'Playback timing',names:[/^Phase 12 · 16 active inserts/,/^Phase 16 · scheduler lateness .*(tripleOsc|fmDuo)$/]},
 // Measurements with no limit. They cannot fail, so only a milestone runs them.
 speed:{label:'Speed measurements',names:[/^Clankbox 1\.4 · what 16 notes/,/^Phase 20 · process time/,/^Phase 16 · scheduler lateness .*synth$/,
  /^Phase 28\.1 · W25 drawing time/]},
 // Colours are the same in every browser. At the end of a phase Firefox walks through
 // all themes at one size and leaves these two to Chrome. A milestone runs them everywhere.
 walks:{label:'Theme walks that Chrome does',names:[/^Phase 27\.9 · every screen, .* 1920/,/^Phase 27\.9 · a page that switched/]},
 // Ten whole songs. The end of a phase runs one of them.
 songs:{label:'Nine of the ten test songs',names:[/^Phase 27\.7 · test song “(?!High Score Soda)/]}
};
// Checks that never listen to live playback. At the end of a phase they run in
// pages of their own, side by side with the Node tests: 1 to 3 export sound, 4 and
// 5 look at screens. Two pages that export slow each other down a lot. Every other check is 'live' and has the machine to itself.
const quiet=[
 [/^400 overlapping clips/,/^PCM headers/,/^Phase 19\.1 · every visible number/,/^Phase 23 · R6 (a converted step sounds|enveloped pads)/,/^Phase 26\.1 · T11/,/^Phase 17 · (EQ (band|solo)|Compressor steady|Gate levels)/,/^Phase 23\.4 · (W13 no other channel|a new Blank)/,
  /^Phase 19 · (save, reload|Output sends|every factory kit)/],
 [/^Phase 27\.8 · (U1 |W33 .*(exported$|slides))/,/^Phase 27\.7 · (?!the song written|W29|U1 |U2 .*(live$|by hand))/,/^Phase 20 · the window/,/^500 reproducible/,/^Phase 26\.3 · W23/,/^Phase 25\.6 · W(19|20)/,/^Phase 23\.3 · N(2|4 no other)/,/^Phase 17 · k(ick ducks|ey and audio)/],
 [/^Phase 20 · every preset/,/^Phase 25 · (seeded random edits|converted steps render)/,/^Cancel ten-minute/,/^Phase 18 · Finisher levels/,/^Phase 28\.2 · W35 (?!.*speakers)/,/^Phase 26\.2 · (?!random phases)/,/^Phase 22 · R7/,/^Clankbox 1\.2 · (an echo|every sound of)/,/^Clankbox 1\.3 · every new sound/,/^Clankbox 1\.8 · (Multiband|every preset of the|the Vocoder gets)/],
 // Windows, saving and editing. None of these plays anything.
 [/^Phase 27 · /,/^(WAV cancellation|Wheel modifiers|Registry,|Legacy (files|bank)|Pattern shortening|Persistence denial)/,/^Phase 8 · (?!Blank)/,/^Phase 9 · /,/^Phase 10 · (Sound details|Phase 9 sample)/,/^Phase 11 · (Absent|Log cutoff|Create by)/,
  /^Phase 13[AB] · (dock pairs|FX jump|v6 migration)/,/^Phase 15 · (sixteen|browser save)/,/^Phase 16 · Essentials/,/^Phase 19 · (Custom shape in|Pitch, Volume|velocity layers)/,/^Phase 19\.1 · click a/,/^Phase 19\.2 · (Channel settings|the Triple Osc)/,
  /^Phase 20 · three/,/^Phase 21 · (R1 (?!.*from the)|R2 (only|older|a recovery record)|R3|R9)/,/^Phase 22 · (shape buttons|W1|W3|picker)/,/^Phase 23 · (R5|Repeat|W5|R6 (clipboard|steps are|Convert names))/,/^Phase 23\.1 · /,/^Phase 23\.2 · /,
  /^Phase 23\.3 · (N1|N3|N4 0)/,/^Phase 23\.4 · (S1 (every|an un|autosave)|S6|the first note|Timeline Snap)/,/^Phase 25 · (each reason|a note added|Convert notes|Drum pads show|a long pattern|an old song|W1[456]|the note box|hidden notes)/,/^Phase 25\.5 · (Q3|Q8|Q9|Q10)/,
  /^Phase 26 · (songs|the panels)/,/^Phase 26\.1 · T5 opening/,/^Phase 27\.9 · U16/,/^Phase 28\.1 · (?!W25 (a change|drawing))/,/^Phase 28\.2 · (?!W35)/,/^Phase 28\.3 · (?!Q5)/,/^Clankbox 1\.0 · /,/^Clankbox 1\.0\.\d · (?!live)/,/^Clankbox 1\.1 · (?!live)/,/^Clankbox 1\.2 · (a song that|one box|every time)/,/^Clankbox 1\.7 · (Song order|a new Song|Save to file|a copy)/,/^Clankbox 1\.8 · (the window|a song with|steps in the Beat Grid|Acid Bass slides|Undo after|Apply without|Sampler:|replacing an|Export warns) /,/^Clankbox 2\.0 · (?!live)/],
 [/^Phase 27\.5 · /,/^Phase 28\.3 · Q5/,/^Phase 27\.9 · (every screen|after a switch|the|a (theme|page)|U11|Export|a split)/,/^Clankbox 1\.2 · the phone reads/]
];
export const parts=['live',...quiet.map((_,i)=>String(i+1))];
export const partOf=name=>parts[quiet.findIndex(list=>list.some(pattern=>pattern.test(name)))+1];
export const quietPatterns=quiet.flat();
export const groupOf=name=>Object.keys(groups).find(id=>groups[id].names.some(pattern=>pattern.test(name)))??null;
// A phase-end run skips the speed measurements. Some checks then take fewer
// samples of the same thing, and a milestone takes them all.
export const fullRun=()=>!new URLSearchParams(location.search).get('skip')?.includes('speed');
// '19' picks 19 and 19.1, '19.1' only that one. Two phases share an older check.
export function phaseFilter(phase){
 if(!phase)return ()=>true;
 if(!/^\d+[A-Z]?(\.\d+)?$/i.test(phase))throw Error('Unknown phase '+phase);
 const start=new RegExp('^Phase '+phase.replace('.','\\.')+'(?!\\d)','i');
 return name=>start.test(name)||phase==='8'&&name.startsWith('500 reproducible')||phase==='16.1'&&name.includes('seeded unpitched noise');
}
