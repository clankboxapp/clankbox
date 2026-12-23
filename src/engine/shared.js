import {Project} from '../core/project.js';

const db = x => 20*Math.log10(Math.max(1e-6,x));
function hasMacros(){return Project.channels.some(c=>c.macros?.some(m=>m.mappings.length));}
// A channel owns one bus, plus one for each other insert its pads send to. Each
// has a path for mono sounds and one for stereo sounds, see Voice.
const busPaths=bus=>[bus,...bus.outs.values()].flatMap(b=>[b,b.wide]);

export {busPaths,db,hasMacros};
