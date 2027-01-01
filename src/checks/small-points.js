// Small points that a second pair of eyes found by hand in 1.7: nothing changed means nothing happens, and nothing goes away
// without a word.
import {Project,createProject,makeChannel,makeFx,makePattern,newId,newStep,samplerDefaults,toDocument} from '../core/project.js';
import {channelColors} from '../theme.js';
import {plugins} from '../core/registry.js';
import {channelTarget,effectTarget,targetInfo} from '../core/automation.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {calm,inSight} from './calm.js';
import {$} from '../ui/dom.js';
import {browse,installSample} from '../ui/browser.js';
import {displayed,showPane} from '../ui/dock.js';
import {mixView,renderMixer} from '../ui/mixer.js';
import {exportPanel} from '../ui/export.js';
import {travelHistory} from '../ui/history.js';
import {settings} from '../ui/instrument.js';
import {pickPattern} from '../ui/patterns.js';
import {arrangement,playlistVisible,songSeek,trackDialog} from '../ui/playlist.js';
import {createAutomation} from '../ui/automation.js';
import {addChannel} from '../ui/rack.js';

export async function smallPointChecks({test,assert,until,nap,loadDocument}){
 const close=()=>{if($('dialog').open)$('dialog').close();},button=(text,box=$('dialog'))=>[...box.querySelectorAll('button')].find(b=>b.textContent.startsWith(text)||b.title===text);
 const menu=text=>{$('patterns').click();button(text,$('menu')).click();},steps=()=>Project.history.past.length,ahead=()=>Project.history.future.length;
 async function song(change=()=>{}){
  const p=createProject(true),kick=makeChannel('kick');p.channels=[kick];p.patterns=['One','Two','Three'].map(name=>makePattern(name,p.channels,32));p.pattern=p.patterns[0].id;for(const q of p.patterns)q.tracks[kick.id][0]={...newStep(),on:true};
  p.playlist.clips=p.patterns.map((q,i)=>({id:newId(),type:'pattern',patternId:q.id,track:0,start:i*32,length:32,offset:0}));change(p);await loadDocument(toDocument(p,'Points',[]));close();
 }
 try{
  await test('Clankbox 1.8 · Undo after a new or a cloned pattern goes back to the pattern it came from',async()=>{
   for(const [act,name] of [['Clone pattern',null],['New pattern','Bridge']]){
    await song();const from=Project.patterns[1].id;pickPattern(from);menu(act);if(name){$('content').querySelector('input').value=name;button('Apply').click();}await calm(5);
    assert(Project.patterns.length===4&&Project.pattern===Project.patterns[3].id&&displayed===Project.pattern,act+' does not open it');
    for(let round=0;round<2;round++){travelHistory(false);await calm(5);assert(Project.patterns.length===3&&Project.pattern===from&&displayed===from,act+', Undo '+(round+1)+' shows '+Project.patterns.find(p=>p.id===Project.pattern)?.name);travelHistory(true);await calm(5);if(!round)pickPattern(Project.patterns[3].id);}
   }
  });
  await test('Clankbox 1.8 · Apply without a change leaves no undo step and keeps what Redo can bring back',async()=>{
   await song(p=>{for(const x of [...p.patterns,...p.channels,...p.playlist.tracks])x.color='#BC93FF';const c=makeChannel('fmDuo');c.color='#BC93FF';p.channels.push(c);for(const q of p.patterns){q.tracks[c.id]=Array.from({length:32},()=>newStep());q.notes[c.id]=[];}});
   const color=()=>$('content').querySelector('input[type=color]'),press=()=>{const b=button('Apply');if(!b)throw Error('no Apply in '+$('dialogTitle').textContent);b.click();};
   for(const [name,open] of [['Pattern color',()=>menu('Recolor pattern')],['Pattern name',()=>menu('Rename pattern')],['Channel color',()=>settings(Project.channels[1],true)],['Track',()=>trackDialog(0)],['Song order',()=>menu('Edit song order')]]){
    pickPattern(Project.patterns[0].id);menu('Rename pattern');$('content').querySelector('input').value='Other';press();travelHistory(false);await calm(5);const before=steps(),was=JSON.stringify([Project.patterns,Project.channels,Project.playlist]);assert(ahead()>=1,'nothing to redo');
    open();await calm(5);if(name.endsWith('color'))assert(color()?.value==='#bc93ff','the browser writes '+color()?.value);press();await calm(5);
    assert(steps()===before&&ahead()>=1,name+': '+(steps()-before)+' steps more, '+ahead()+' to redo');assert(JSON.stringify([Project.patterns,Project.channels,Project.playlist])===was,name+' wrote something');close();
   }
   // Another colour is a change, and only the way it is written is not.
   menu('Recolor pattern');color().value='#bc93fe';press();assert(steps()&&Project.patterns[0].color==='#bc93fe'&&!ahead(),'another colour is lost');
  });
  await test('Clankbox 1.8 · Sampler: Done keeps the zones that were changed, says what is wrong with them, and the same sound again loses nothing',async()=>{
   await song();const first=library.item('factory:1:thump'),other=library.item('factory:1:veil');await installSample(first);const c=Project.channels.at(-1);close();
   const open=async()=>{settings(c);await until(()=>$('dialog').querySelector('.zones'),'the Sampler');},rows=()=>$('dialog').querySelector('.zones tbody').rows,number=(row,i)=>rows()[row].querySelectorAll('input')[i];
   await open();let before=steps();button('Add zone').click();number(0,0).value=50;number(0,1).value=40;button('Done').click();await nap(60);
   assert($('dialog').open&&!c.zones.length&&/MIDI keys/.test($('toast').textContent),'a zone that cannot be: '+$('toast').textContent);
   number(0,1).value=70;button('Done').click();await until(()=>!$('dialog').open,'the end');assert(c.zones.length===1&&c.zones[0].low===50&&c.zones[0].high===70&&steps()===before+1,'Done dropped the zone '+JSON.stringify(c.zones));
   await open();before=steps();button('Done').click();await until(()=>!$('dialog').open,'the end');assert(steps()===before,'a step for nothing');
   // Closed another way, it says so.
   await open();$('toast').hidden=true;number(0,0).value=20;$('dialog').close();await nap(30);assert(c.zones[0].low===50&&!$('toast').hidden&&/not applied/.test($('toast').textContent),'closed without a word');
   c.start=.01;const was=JSON.stringify(c);await installSample(library.item(c.sampleId),c);assert(JSON.stringify(c)===was,'the same sound again changed '+JSON.stringify(c));
   library.cache.delete(c.sampleId);await installSample(library.item(c.sampleId),c);assert(library.cache.has(c.sampleId)&&JSON.stringify(c)===was,'a sound that was missing stays silent');
   await installSample(other,c);assert(c.sampleId===other.id&&!c.zones.some(z=>z.low===50),'another sound');close();
  });
  await test('Clankbox 1.8 · replacing an effect with the same one keeps its settings and its automation',async()=>{
   const fx=makeFx('delay');await song(p=>{fx.values.feedback=.61;fx.mix=.43;p.mixer[0].slots[0]=fx;p.playlist.clips.push({id:newId(),type:'automation',track:2,start:0,length:32,target:effectTarget(fx,'mix'),offset:0,name:'x',points:[{step:0,value:.2,curve:'linear'},{step:32,value:.8,curve:'linear'}]});});
   const slot=()=>Project.mixer[0].slots[0],was=JSON.stringify(slot()),before=steps();$('dialog').close?.();
   showPane('mixer');mixView.id=1;mixView.slot=0;renderMixer();await calm(10);
   const replace=async name=>{$('mixDetail').querySelector('[title="Effect options"]').click();button('Replace effect',$('menu')).click();await calm(5);[...$('dialog').querySelectorAll('button')].find(x=>x.textContent.startsWith(name)||x.querySelector('strong')?.textContent===name).click();await calm(5);close();};
   await replace('Delay');assert(JSON.stringify(slot())===was&&steps()===before,'the same effect again: '+JSON.stringify(slot()));await replace('Reverb');assert(slot().type!=='delay'&&steps()===before+1,'another effect');
  });
  await test('Clankbox 1.8 · live · after a new Song order one button plays the song, also when Play stands on Pattern',async()=>{
   await song(p=>{p.mode='pat';});menu('Edit song order');button('Move down').click();button('Apply').click();await calm(30);const play=button('Play the song',$('toast'));assert(play&&Project.mode==='pat','no button: '+$('toast').textContent);assert(!$('dialog').open&&inSight($('toast'))&&inSight(play),'the button is there and nobody can see it');
   play.click();await until(()=>engine.playing,'the song');assert(Project.mode==='song'&&$('song').getAttribute('aria-pressed')==='true','it plays '+Project.mode);await until(()=>engine.ctx.currentTime>engine.anchor+.2,'its start');assert(engine.at(engine.ctx.currentTime)<8,'not from the start');engine.halt();
   $('toast').hidden=true;menu('Edit song order');button('Apply').click();assert($('toast').hidden,'a button without a change');
  });
  await test('Clankbox 1.8 · every knob of the new effects says what it does there, not what a knob of that name does elsewhere',async()=>{
   const bad=[];
   for(const type of ['transient','multiband','vocoder']){
    await song(p=>{p.mixer[0].slots[0]=makeFx(type);});showPane('mixer');mixView.id=1;mixView.slot=0;renderMixer();await calm(10);const {params}=plugins.get(type),knobs=[...$('mixDetail').querySelectorAll('.fxPanel [role=slider]')];
    for(const p of Object.values(params).filter(p=>!p.options)){const k=knobs.find(k=>k.getAttribute('aria-label')===p.label);if(!k||!p.help||!k.title.includes(' • '+p.help+' • '))bad.push(type+' '+p.label+': '+k?.title);}
   }
   assert(!bad.length,bad.join(' | '));
  });
  await test('Clankbox 2.0 · a copied channel says that it has no automation, and only when the first one has some',async()=>{
   const clone=async()=>{$('toast').hidden=true;addChannel('kick',Project.channels[0]);await calm(5);return inSight($('toast'))?$('toast').textContent:'';};
   await song();assert(!await clone(),'without automation: '+$('toast').textContent);
   await song();createAutomation(channelTarget(Project.channels[0],'volume'));await calm(5);assert(/^The copy has no automation\. Right-click/.test(await clone()),'it says '+$('toast').textContent);
   const copy=Project.channels.at(-1);assert(Project.playlist.clips.filter(c=>c.type==='automation').length===1&&targetInfo(channelTarget(copy,'volume'),Project),'the knob it speaks of cannot be automated');
  });
  await test('Clankbox 2.0 · the menu of a sound puts it into the Timeline, at the playhead, on a track with room, in sight, as one step',async()=>{
   const put=async()=>{const before=steps();showPane('rack');$('library').querySelector('[title="Sample actions"]').click();button('Put in the Timeline',$('menu')).click();await until(()=>steps()===before+1,'the clip');await calm(10);return Project.playlist.clips.at(-1);};
   await song();browse('sounds');await calm(20);songSeek(48);const one=await put();assert(one.type==='audio'&&one.start===48&&one.track===1,'the first: '+JSON.stringify(one));assert(playlistVisible&&arrangement.visible&&inSight($('toast'))&&/at bar 4 on Track 2/.test($('toast').textContent),$('toast').textContent);
   // The place is taken now, and so is every place before the end of what lies there.
   songSeek(48);const two=await put();assert(two.start===48&&two.track===2,'the second: '+JSON.stringify(two));songSeek(16);const three=await put();assert(three.track===1,'over a pattern: '+JSON.stringify(three));
   Project.playlist.tracks[1].mute=Project.playlist.tracks[2].mute=true;songSeek(48);const four=await put();assert(four.track===3,'a silent track: '+four.track);Project.playlist.tracks[1].mute=Project.playlist.tracks[2].mute=false;
   travelHistory(false);await calm(10);assert(!Project.playlist.clips.some(c=>c.id===four.id),'Undo');
   songSeek(900);const far=await put(),x=(far.start*arrangement.px-$('plHorz').scrollLeft);assert(far.start===96&&x>-1&&x<$('plHorz').clientWidth,'out of sight at '+x+', begins at '+far.start);
  });
  await test('Clankbox 1.8 · Export warns when all stems together need a lot of memory, and not for a short song',async()=>{
   const said=()=>[...$('content').querySelectorAll('p')].find(p=>p.textContent.startsWith('Stems are')),many=p=>{while(p.channels.length<16){const c=makeChannel('kick');c.color=channelColors.lime;p.channels.push(c);for(const q of p.patterns){q.tracks[c.id]=Array.from({length:q.length},()=>newStep());q.tracks[c.id][0].on=true;q.notes[c.id]=[];}}};
   await song(many);exportPanel();assert(said().className==='infoLine'&&!/memory/.test(said().textContent),'a short song: '+said().textContent);close();
   await song(p=>{many(p);p.tempo=60;p.playlist.clips[2].start=600;});exportPanel();assert($('exportMemory').className==='infoLine','the mix alone is fine: '+$('exportMemory').textContent);assert(said().className==='warning'&&/All together they need about \d+ MB of memory/.test(said().textContent),said().textContent);close();
  });
 }finally{if(engine.playing)engine.halt();await loadDocument(toDocument(createProject(true),'Afterwards',[]));close();}
}
