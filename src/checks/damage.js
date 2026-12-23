// Damaged song files. The same seed makes the same files, in Node and in a page.
export function damagedFiles(texts,each,seed=2602){
 const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/2**32*n);};
 const odd=[null,-1,0,1e9,.5,'','x',true,[],{},[null],'9'.repeat(400),NaN,{id:1}],files=[];
 const nodes=root=>{const list=[];(function walk(x){for(const key of Object.keys(x)){list.push([x,key]);if(x[key]&&typeof x[key]==='object')walk(x[key]);}})(root);return list;};
 for(const text of texts)for(let i=0;i<each;i++){
  const kind=['cut off','one value','removed','swapped','bytes','random'][i%6];let out;
  if(kind==='cut off')out=text.slice(0,random(text.length));
  else if(kind==='bytes'){const a=[...text.slice(0)];for(let n=1+random(8);n--;)a[random(a.length)]=String.fromCharCode(random(256));out=a.join('');}
  else if(kind==='random')out=i%4<2?Array.from({length:random(4000)},()=>String.fromCharCode(random(256))).join(''):JSON.stringify({format:'Clankbox',version:random(12),madeBy:'1',savedBy:'1',needs:[],name:'x',samples:[],project:odd[random(odd.length)]});
  else{
   const doc=JSON.parse(text);
   // The deeper parts are far more numerous, so half the edits stay near the top.
   const all=nodes(doc),near=nodes({a:doc}).filter(([o])=>o===doc||o===doc.project||doc.project.channels.includes(o)||doc.project.patterns.includes(o)||doc.project.playlist===o);
   const from=random(2)?all:near,[object,key]=from[random(from.length)];
   if(kind==='removed'){if(Array.isArray(object))object.splice(Number(key),1);else delete object[key];}
   else if(kind==='one value')object[key]=odd[random(odd.length)];
   else{const [other,name]=all[random(all.length)],value=object[key];object[key]=structuredClone(other[name]);if(!JSON.stringify(value)?.includes('{'))other[name]=value;}
   out=JSON.stringify(doc);
  }
  files.push({kind,text:out});
 }
 return files;
}
// A field no build knows, on every record of a song.
export function strangeEverywhere(doc){
 const p=doc.project,places=['file','project'],mark=(place,record)=>{if(!record)return;record.strange={later:[1]};if(!places.includes(place))places.push(place);};
 doc.strange={later:[1]};p.strange={later:[1]};
 mark('keyboard',p.performance);mark('Timeline',p.playlist);mark('master',p.master);mark('mixer',p.mixer[2]);mark('track',p.playlist.tracks[3]);
 const fx=[p.master,...p.mixer].flatMap(s=>s.slots).find(Boolean);mark('effect',fx);mark('effect setting',fx.values);
 for(const c of p.channels){
  mark('channel',c);mark('channel app',c.app);
  if(c.macros[0]){mark('macro',c.macros[0]);if(c.macros[0].mappings[0]){mark('mapping',c.macros[0].mappings[0]);mark('target',c.macros[0].mappings[0].target);}}
  if(c.kit){mark('kit',c.kit);mark('pad',c.kit.pads[0]);mark('pad layer',c.kit.pads.flatMap(x=>x.layers)[0]);}
  if(c.op1ArtPitch){mark('hexa op1ArtPitch',c.op1ArtPitch);c.op1ArtPitch.lfo.strange=1;}
  if(c.synth){mark('synth setting',c.synth);mark('synth oscillators',c.synth.oscillators[0]);mark('synth lfos',c.synth.lfos[0]);}
 }
 mark('pattern',p.patterns[0]);mark('step',Object.values(p.patterns[0].tracks)[0][0]);mark('note',p.patterns.flatMap(q=>Object.values(q.notes).flat())[0]);
 for(const type of ['pattern','audio','automation']){const clip=p.playlist.clips.find(c=>c.type===type);mark(type+' clip',clip);if(clip?.points)mark('point',clip.points[0]);}
 mark('sound',doc.samples[0]);
 return {doc,places};
}
