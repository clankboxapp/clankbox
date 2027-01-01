import bowlbyLicence from '../brand/Bowlby-One-OFL.txt';
import figtreeLicence from '../brand/Figtree-OFL.txt';
import {build} from '../core/format.js';
import {$,btn,el,keyNames} from './dom.js';
import {openGuide} from './guide.js';
import {modal} from './controls.js';
import {showReport} from './problems.js';

// Help holds the basics, in at most 600 words. Everything deeper is in docs/GUIDE.md,
// from which the guide on the website is made.
const shortcuts=[
 ['Start audio from the welcome screen','Enter · Space also plays'],
 ['Save in this browser','Ctrl / Cmd + S'],
 ['Undo','Ctrl / Cmd + Z'],['Redo','Ctrl / Cmd + Y or Ctrl / Cmd + Shift + Z'],
 ['Play or pause','Space'],['Stop and rewind','Enter'],['Press the button you moved to','Tab, then Enter'],['Arm recording','R'],
 ['Toggle loop','L'],['Metronome','M'],['Play channels','1–8'],
 ['Keyboard and MIDI','F4'],['Timeline','F5'],['Beat Grid','F6'],
 ['Piano Roll','F7'],['Browser','F8'],['Mixer','F9'],
 ['Step graph','Shift + G'],['Channel settings','I'],['Delete channel','Delete'],
 ['Play selected instrument','A W S E D F T G Y H U J K'],
 ['Lower or raise keyboard octave','Z / X'],['Play focused on-screen key','Enter'],
 ['Zoom horizontally','+ or = / −'],
 ['Select all, copy, paste notes or clips','Ctrl / Cmd + A, C, V'],
 ['Duplicate notes or clips, paint a row of clips','Ctrl / Cmd + drag'],
 ['Move the view of the Timeline or Piano Roll','Middle button, or V and drag'],['Duplicate clips','Ctrl / Cmd + D'],
 ['Repeat notes or clips to the right','Ctrl / Cmd + B'],
 ['Toggle selection','Shift + click'],['Delete notes, clips or mixer effect','Delete / Backspace'],
 ['Transpose notes by semitone','↑ / ↓'],['Transpose by octave','Shift + ↑ / ↓'],
 ['Quantize notes','Q'],['Set loop region','Shift + drag ruler'],
 ['Type control value','Click its number, or Enter'],['Apply / cancel typed value','Enter / Escape'],
 ['Bypass Piano Roll snap','Hold Alt'],['Note properties','Double-click note'],
 ['Whole song: next note, open pattern','← / →, Enter'],
 ['Erase steps, notes or clips','Right-click / drag'],['Reset graph value','Right-click'],
 ['Adjust value','Wheel ↑ / ↓'],['Fine / coarse wheel','Shift / Ctrl or Alt + wheel'],
 ['Fine drag / reset','Shift + drag / double-click'],
 ['Adjust focused knob or fader','Arrow keys · Home / End for limits'],
 ['Linear arrows, ten steps','Shift + arrow'],
 ['Log arrows, fine / coarse','Shift / Ctrl or Alt + arrow'],
 ['Scroll across canvas','Shift + wheel'],['Zoom canvas','Ctrl + wheel'],
 ['Apply or revert BPM','Enter / Esc'],['Close menu or dialog','Esc'],
 ['Show export cancellation choices','Esc during export'],['Return to export','Esc again'],
 ['Help and shortcuts','?']
];

// Steps for someone who has never made a beat. ship.mjs follows them on the shipped page.
const firstBeat=[
 'Click {New Project} (+) at the top left, then {Blank Project}. The {Beat Grid} shows one row for each drum, with 16 boxes. If you don’t see it, press F6.',
 'In the row {Kick}, click the boxes 1, 5, 9 and 13. That is the pulse.',
 'In the row {Clap}, click the boxes 5 and 13.',
 'In the row {Closed Hat}, click every second box: 1, 3, 5 and so on.',
 'Press Space. Your beat plays round and round. Click more boxes while it plays, and right-click a box to clear it.',
 'Click the big number beside {BPM}, type 100 and press Enter. Now it is slower. Try 140.',
 'Click {Add Channel}, then {FM Duo}. Close its window and click a few boxes in the new row: a melody sound joins in.',
 'Click {Save in browser}, type a name, press Enter. For a sound file to send to a friend, click {Export}, then {Export WAV}.'
];
// It goes on with that beat. ship.mjs follows it too.
const firstSong=[
 'In the {Beat Grid}, click the three dots beside the pattern’s name, then {Clone pattern}.',
 'This copy is your second part. Click some boxes in its row {Snare}.',
 'Press F5 for the {Timeline}. In its list choose Pattern 1, then click the first track under 1, 2 and 3.',
 'Choose Pattern 1 copy there and click under 4.',
 'Click {Song} and press Space. The parts play one after another.',
 'Press F6. In the row {FM Duo}, click {FX}. The {Mixer} opens.',
 'Click the first + under {Effects}, then {Delay}. Your melody echoes.',
 'Click {Export}, then {Export WAV}.'
];
// {Name} marks what is written on the screen. test/help.test.js looks for each of them there.
function say(text,tag='p',css='infoLine'){
 const line=el(tag,css);line.append(...text.split(/\{([^}]+)\}/).map((part,i)=>i%2?el('b','',part):part));return line;
}
const screens=[
 '{Browser} holds all sounds, also yours.',
 '{Beat Grid} makes a pattern, one row per sound.',
 '{Piano Roll} is for melodies, {Song} shows the whole song, {Arp} plays chords note by note.',
 '{Timeline} joins patterns into a song. {Voice} records you while it plays. {Chop} slices a loop, {Stretch} fits it.',
 '{Mixer} sets levels and adds effects: {Stutter} repeats sound, {Multiband compressor} makes songs louder, {Vocoder} makes a synth speak.',
 '{Open instrument} and {Open effect} play plugins from a file. Lists can’t be automated, Safari is untested.',
 'In {Wave Synth}, drag a source onto a knob. {Acid Bass} rolls lines, {Plucked Strings} strum, {Grain Cloud} plays any sound.'
];
const saving=[
 'Every half minute Clankbox keeps a copy for a crash. Only {Save in browser} saves your song.',
 'Saved songs stay in this browser. Deleting its site data deletes them. For songs you care about, click {Save to file}. The chain beside it makes a link and stores the song locked on clankbox.app.',
 'With sounds of your own, choose {Song with sounds}, so it plays elsewhere.'
];
const silent=[
 'Is something playing? Press Space. {Pattern} plays only the pattern you see, {Song} plays the {Timeline}.',
 'Turned down? Check {Master} at the top, your computer’s volume and the browser tab.',
 'Channel muted? {M} silences its row, {S} all others.',
 'Do the bars in the {Master} panel move? Then check your computer’s output.'
];
function list(lines,tag='ul'){
 const box=el(tag,'helpList');for(const line of lines)box.append(say(line,'li',''));return box;
}
function fold(title,...parts){
 const box=el('details');box.append(el('summary','',title),...parts);return box;
}
const licence=(title,text)=>fold(title,el('div','licence',text));
function installHelp(){
 $('help').onclick=()=>{
  const box=modal('Clankbox help'),more=el('div','helpMore');
  more.append(btn('Full guide','Open the full guide in a new tab',()=>openGuide()),el('span','grow','The full guide needs the internet.'),
   btn('Report a problem','Save a report about what went wrong',showReport));
  box.append(more,el('h3','','Your first beat'),list(firstBeat,'ol'),
   el('h3','','Turn your beat into a song'),list(firstSong,'ol'),
   el('h3','','What each screen is for'),list(screens),
   el('h3','','Save and export'),list(saving),
   el('h3','','No sound?'),list(silent),
   fold('Keyboard shortcuts',...shortcuts.map(([name,key])=>{const row=el('div','line');row.append(el('span','grow',name),el('kbd','',keyNames(key)));return row;})),
   fold('Sounds and licences',
    say('The built-in sounds are our own and free to use (CC0). Music you make with them is yours. If you add a sound you did not make, keep its author and licence with it. Royalty-free does not mean that you may pass the sound itself on.'),
    say('The text is set in Figtree and the titles in Bowlby One, both under the SIL Open Font License 1.1. The letters x and s in the titles and the logo are our own, under the MIT licence of Clankbox.'),
    licence('Licence of Figtree',figtreeLicence),licence('Licence of Bowlby One',bowlbyLicence)),
   el('p','infoLine','This is Clankbox '+build+'.'));
 };
}

export {installHelp};
