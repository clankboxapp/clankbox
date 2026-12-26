// Complete kits, made only from decay, tone and drive of our own drum synths. A kit
// changes how the drums of a song sound and nothing else: no steps, names, routes,
// volumes or pads. "Clankbox 1.3 · every new sound" measures them, see docs/TEST-PLAN.md.
export const drumKits={
 // Short, hard and bright.
 Concrete:{kick:[.24,.85,.5],snare:[.16,.75,.3],clap:[.14,.62,.24],closed:[.05,.8,.16],open:[.3,.72,.16],tom:[.2,.5,.38],perc:[.1,.72,.3],
  bass:[.6,.6,.45],rim:[.07,.75,.34],cowbell:[.24,.45,.24],crash:[1.2,.78,.08],ride:[.7,.7,.08],shaker:[.09,.75,.14]},
 // Long, round and soft.
 Moss:{kick:[.46,.74,.36],snare:[.3,.3,.14],clap:[.34,.28,.1],closed:[.09,.36,.06],open:[.62,.36,.05],tom:[.4,.35,.22],perc:[.2,.35,.14],
  bass:[1.2,.35,.26],rim:[.13,.35,.16],cowbell:[.42,.34,.06],crash:[2,.4,.03],ride:[1.3,.4,.04],shaker:[.17,.4,.04]}
};
export const kitNames=Object.keys(drumKits);
export function kitSound(name,type){
 const [decay,tone,drive]=drumKits[name][type];return {decay,tone,drive};
}
export const kitDrums=project=>project.channels.filter(c=>Object.hasOwn(drumKits.Concrete,c.type));
export function useKit(project,name){
 const drums=kitDrums(project);
 for(const c of drums)Object.assign(c,kitSound(name,c.type));
 return drums.length;
}
