// From the name of a plugin to the name of its folder, and back from what somebody types.
export function folderName(label){
 const words=label.normalize('NFD').replace(/\p{M}+/gu,'').replace(/ß/g,'ss').split(/[^A-Za-z0-9]+/).filter(Boolean);
 const name=words.map((w,i)=>i?w[0].toUpperCase()+w.slice(1):w[0].toLowerCase()+w.slice(1)).join('').slice(0,40);
 return /^\d/.test(name)?'my'+name:name;
}
export const className=id=>id[0].toUpperCase()+id.slice(1)+'Sound';
const plain=text=>text.toLowerCase().replace(/[^a-z0-9]/g,'');
// my-synth, "My Synth", mySynth and src/plugins/mySynth all mean the same one.
export const findPlugin=(typed,ids)=>ids.find(id=>plain(id)===plain(typed.replace(/[\\/]+$/,'').split(/[\\/]/).at(-1)));
