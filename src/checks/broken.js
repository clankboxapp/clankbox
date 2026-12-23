// Stop a real processor: nodes made inside fn use the twin that throws.
export async function withBroken(name,fn){
 const make=window.AudioWorkletNode;
 window.AudioWorkletNode=class extends make{constructor(ctx,type,options){super(ctx,type===name?type+'-broken':type,options);}};
 try{return await fn();}finally{window.AudioWorkletNode=make;}
}
// Every processor gets a twin that throws in its first block,
// so a check can stop a real processor.
export const brokenTwins=`const registerProcessor=(name,type)=>{
 globalThis.registerProcessor(name,type);
 globalThis.registerProcessor(name+'-broken',class extends type{process(){throw new Error('Test fault');}});
};\n`;
