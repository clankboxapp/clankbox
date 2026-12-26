import processorSource from './processors.worklet.js';
import {testHost,testMode} from '../environment.js';
import {parts} from '../plugins/parts.js';
import {workletCode} from './worklet-source.js';
export {writePCM} from './worklet-source.js';

// Read when it is needed: the engine of a plugin may use anything here, and is loaded before this list is there.
const pluginAudio=()=>Object.entries(parts).filter(([,own])=>own.audio).map(([id,own])=>[id,own.audio]);
// An export may begin before the song, see `lead`. Until the song starts, no
// processor runs, so each one is where it would be without that extra time.
const waiting=({lead,ctx},source)=>lead?`(register=>{const registerProcessor=(name,Type)=>register(name,class extends Type{
 process(inputs,outputs,params){return currentFrame<${Math.round(lead*ctx.sampleRate)}||super.process(inputs,outputs,params);}
});
${source}
})(registerProcessor);`:source;
async function loadCrusher(engine){
 if(!engine.ctx.audioWorklet||typeof AudioWorkletNode==='undefined'){
  engine.workletError=new Error('AudioWorklet is not available on this page');return;
 }
 // A file URL can have an opaque origin. Chromium rejects blob module URLs
 // in that case, but accepts the same self-contained source as a data URL.
 const local=location.protocol==='file:';
 const source=waiting(engine,workletCode(processorSource,pluginAudio())),code=testMode?testHost.worklet(source):source;
 const url=local?'data:text/javascript;charset=utf-8,'+encodeURIComponent(code):URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
 try{await engine.ctx.audioWorklet.addModule(url);engine.workletsReady=true;}
 catch(error){engine.workletsReady=false;engine.workletError=error;}
 finally{if(!local)URL.revokeObjectURL(url);}
}

export {loadCrusher};
