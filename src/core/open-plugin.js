// What a song says about a plugin that a person opened from a file. The file itself never goes into a song, and no address either.
export const STATE_MOST=1024*1024,KNOBS_MOST=4096;
const short=(s,most=200)=>typeof s==='string'&&s.length<=most;
// `sound` is the name of the sound that was chosen last, or nothing.
const FIELDS=['sha','file','size','id','name','author','licence','late','whole','sound'];
export const validPlugin=p=>p===null||!!p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===FIELDS.length&&FIELDS.every(k=>Object.hasOwn(p,k))&&
 /^[0-9a-f]{64}$/.test(p.sha)&&['file','id','name','author','licence','sound'].every(k=>short(p[k]))&&!!p.id&&!!p.name&&
 Number.isSafeInteger(p.size)&&p.size>0&&Number.isSafeInteger(p.late)&&p.late>=0&&p.late<=96000&&typeof p.whole==='boolean';
const validKnobs=list=>Array.isArray(list)&&list.length<=KNOBS_MOST&&list.every(k=>Array.isArray(k)&&k.length===2&&Number.isSafeInteger(k[0])&&k[0]>=0&&k[0]<2**32&&Number.isFinite(k[1]));
const validState=s=>typeof s==='string'&&s.length<=Math.ceil(STATE_MOST/3)*4&&s.length%4===0&&!/[^A-Za-z0-9+/=]/.test(s);
// Eight knobs at a time can be automated. `moves` says which: ID, name, lowest, highest, and whether it goes in whole steps. Their
// places from 0 to 1 are ordinary numbers of the song, so clips and macros treat them like any other knob.
export const MOVES=Array.from({length:8},(_,i)=>'move'+(i+1));
const validMoves=list=>Array.isArray(list)&&list.length<=MOVES.length&&list.every(m=>m===null||Array.isArray(m)&&m.length===5&&Number.isSafeInteger(m[0])&&m[0]>=0&&m[0]<2**32&&short(m[1])&&!!m[1]&&Number.isFinite(m[2])&&Number.isFinite(m[3])&&m[3]>m[2]&&typeof m[4]==='boolean');
export const openParams={
 plugin:{label:'Plugin',data:validPlugin,anyLength:true,default:null,hidden:true,unit:'',scale:'linear'},
 knobs:{label:'Knobs',data:validKnobs,anyLength:true,default:[],hidden:true,unit:'',scale:'linear'},
 state:{label:'State',data:validState,default:'',hidden:true,unit:'',scale:'linear'},
 moves:{label:'Automated knobs',data:validMoves,anyLength:true,default:[],hidden:true,unit:'',scale:'linear'},
 ...Object.fromEntries(MOVES.map((key,i)=>[key,{label:'Automated knob '+(i+1),min:0,max:1,step:.0001,default:0,hidden:true,jumps:true,unit:'',scale:'linear',named:v=>v.moves?.[i]?.[1]}]))
};
// A plugin that plays or changes notes brings no sound out. Its kind says so, or that it has nothing that sounds (`outs`).
export const ONLY_NOTES='This plugin plays or changes notes. Clankbox can’t use that kind yet.';
export const onlyNotes=({features,outs})=>outs===0||features.includes('note-effect')&&!features.some(f=>f==='instrument'||f==='audio-effect');
// Text of any length, in pieces, because a function takes only so many arguments.
export function toState(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
export const fromState=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
