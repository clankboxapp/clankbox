// The one place for colours, sizes, corners and fonts. build.mjs writes them
// into the page as CSS variables (stepOff becomes --step-off) and the canvases
// read them from here, so a check can refuse any other colour code.
// What all themes share.
const common={
 text:'#FFFFFF',black:'#000000',trim:'#FFB13D',on:'#58E052',wave:'#6FE9FF',warn:'#FFE14D',error:'#FF4B3E',danger:'#FF7A70',can:'#E3E6E8',canEdge:'#A9B0B5'
};
// The themes, in the order of the list. The first one is what a new user sees.
export const themes={
 'Black Cherry':{...common,
  panel:'#181315',night:'#080607',section:'#100C0D',button:'#2B2628',hover:'#423B3D',stepOff:'#211D1E',chosen:'#30292C',
  line:'#726F70',soft:'#403C3D',quiet:'#CAC6C7',ink:'#0C0809',main:'#FF5C8A',keyWhite:'#F0EBED',
  shade:'#080607B8',scaleRow:'#1D181A',otherRow:'#0E0A0B',beatLine:'#827F80',stepLine:'#332F30'},
 'Tonic':{...common,
  panel:'#101712',night:'#040705',section:'#090F0B',button:'#222A24',hover:'#364039',stepOff:'#19201B',chosen:'#232F27',
  line:'#6D716E',soft:'#393F3B',quiet:'#C3C9C5',ink:'#050B07',main:'#FF8A66',keyWhite:'#EAEEEB',
  shade:'#040705B8',scaleRow:'#141B17',otherRow:'#070D09',beatLine:'#7D827E',stepLine:'#2C322E'},
 'Lime Soda':{...common,
  panel:'#011E12',night:'#000D06',section:'#00150B',button:'#113224',hover:'#244A38',stepOff:'#09281B',chosen:'#013924',
  line:'#66786E',soft:'#30473B',quiet:'#BCCCC3',ink:'#030C07',main:'#FFE14D',keyWhite:'#E9EEEB',
  shade:'#000D06B8',scaleRow:'#052316',otherRow:'#001309',beatLine:'#73857B',stepLine:'#233A2E'},
 'Blue Raspberry':{...common,
  panel:'#0C1427',night:'#030611',section:'#060D1C',button:'#1D273D',hover:'#303D57',stepOff:'#141E31',chosen:'#1C2A49',
  line:'#687080',soft:'#353D4E',quiet:'#C1C8D5',ink:'#060911',main:'#7D9BFF',keyWhite:'#EBEDF1',
  shade:'#030611B8',scaleRow:'#10192C',otherRow:'#050B19',beatLine:'#788090',stepLine:'#283041'},
 'Grape Soda':{...common,
  panel:'#181025',night:'#080410',section:'#10091A',button:'#2B223B',hover:'#413754',stepOff:'#21192F',chosen:'#302346',
  line:'#726D7E',soft:'#40394C',quiet:'#C9C5D3',ink:'#0A0710',main:'#C79BFF',keyWhite:'#EDECF0',
  shade:'#080410B8',scaleRow:'#1C152A',otherRow:'#0E0718',beatLine:'#827D8F',stepLine:'#332D3F'},
 'Cola':{...common,
  panel:'#1F140A',night:'#0D0702',section:'#160D05',button:'#33271A',hover:'#4B3C2E',stepOff:'#291E13',chosen:'#3B2918',
  line:'#777069',soft:'#473D34',quiet:'#CFC6BD',ink:'#0F0803',main:'#FF9A4D',keyWhite:'#F0ECE9',
  shade:'#0D0702B8',scaleRow:'#24190E',otherRow:'#130B04',beatLine:'#867F77',stepLine:'#3A3027'},
 'Rave Cherry':{...common,
  panel:'#2B0F1A',night:'#0D0408',section:'#1D0A11',button:'#4A1D2E',hover:'#6B3047',stepOff:'#3B1825',chosen:'#43203A',
  line:'#96617A',soft:'#5A3041',quiet:'#D9BCC8',ink:'#190810',main:'#FF5C8A',keyWhite:'#F4E9EE',
  shade:'#0D0408B8',scaleRow:'#26101A',otherRow:'#160A10',beatLine:'#A8788B',stepLine:'#4A2536'},
 // The calmer colours of the first builds. `line` is lighter than it was then, so that every control has an edge.
 'Studio':{...common,on:'#63E1B6',text:'#ECF0F6',can:'#A7B0BF',canEdge:'#7C8597',
  panel:'#1B1F27',night:'#101217',section:'#161920',button:'#252A34',hover:'#363D4B',stepOff:'#262C37',chosen:'#2A313E',
  line:'#6F7889',soft:'#323843',quiet:'#A9B4C5',ink:'#0C0E12',main:'#FF944E',keyWhite:'#E6EAF0',
  shade:'#101217B8',scaleRow:'#1C2029',otherRow:'#13161C',beatLine:'#7C8597',stepLine:'#2C323D'}
};
export const themeNames=Object.keys(themes);
// The colours of the theme in use. Read them when drawing: a copy made earlier
// keeps the old theme after a switch.
export const colors={...themes[themeNames[0]]};
// Gives the name that is really in use. An unknown one gives the first theme.
export function useTheme(name){
 const known=Object.hasOwn(themes,name)?name:themeNames[0];Object.assign(colors,themes[known]);Object.assign(corners,lookOf(known).corners);return known;
}
// The twelve colours of new channels, strips, tracks and patterns.
export const channelColors={
 fizz:'#FF5C8A',coral:'#FF8A66',tangerine:'#FFB13D',lemon:'#FFE14D',lime:'#C3F04A',mint:'#4FDDA0',
 aqua:'#4FE0DC',sky:'#6FC3FF',blueberry:'#8AA2FF',grape:'#BC93FF',orchid:'#F08CF0',cloud:'#D9CDD3'
};
// Pixels.
export const sizes={
 textSmall:11.5,textSize:12.5,textMenu:13,textPlugin:13.5,textStrong:14,textLarge:17,textLetters:34,textDialog:18,title:15,titleWelcome:32,titleBig:20,number:21,
 control:28,controlSmall:24,controlPlugin:32,controlPlay:36,controlDialog:34,menuRow:30,
 gap:6,panelGap:9,topRow:30,playRow:40,statusRow:20,
 row:29,rowNotes:60,rowBoth:84,rowBack:26,step:23,preview:54,noteBox:54,nameBoth:42,knob:24,knobStrip:25,knobBar:30,ruler:18,
 rollKeys:54,rollKeysNamed:118,trackRow:50,trackRuler:32,loopBar:11,meterBar:11,stripMeter:7,meterBlock:14,
 titleSection:13,knobPlugin:34,knobBig:46,
 // Steps are evenly spaced in time. Inside a group of four they move together.
 // What a thumb needs, and the row with Play on a phone.
 // iPhones zoom in on a field with smaller text than phoneText.
 phoneTouch:40,phoneText:16,phoneBar:36,phonePlay:64,
 stepGap:6,stepPull:2,stepGapLong:5,stepPullLong:1,stepLeast:22,stepFit:18,rackWithGraph:436,moreSteps:12
};
// Width and height of each plugin window. 0 is as tall as its contents.
export const windows={
 hexa:[1180,624],tripleOsc:[1000,564],settings:[1000,0],fmDuo:[880,400],pads:[800,500],padsOpen:[1170,500],
 sampler:[860,576],samplerOpen:[1290,576],wave:[1180,680],acid:[860,0],open:[820,0],synth:[960,620],basic:[700,0]
};
export const corners={hair:2,small:3,step:5,strip:6,control:8,segment:9,menu:10,panel:12,dialog:14,window:16,card:18,round:999};
const roomy={...corners};
export const fonts={
 body:"Figtree,'Segoe UI','Noto Sans','DejaVu Sans',sans-serif",
 title:"'Clankbox Letters','Bowlby One','Arial Black',sans-serif"
};
// What a theme may change beside its colours. Places and sizes stay the same in all of them.
const plain=c=>({fontTitle:fonts.title,titleWeight:400,glowColor:fade(c.on,.5),stepFill:c.stepOff,stepFillOther:c.stepOff,stepOdd:c.hover,corners:roomy,
 // The knob: a body, what is around it, and in Studio a ring that shows the value.
 knobBody:c.can,knobBodyEnd:'82%',knobRim:c.canEdge,knobRimEnd:'100%',knobTrack:c.canEdge,knobRing:c.canEdge,knobGap:c.canEdge,knobTab:c.ink,knobLine:'transparent',capLine:'transparent'});
const looks={
 Studio:c=>({fontTitle:fonts.body,titleWeight:700,glowColor:fade(c.on,.16),stepFill:'#333C49',stepFillOther:'#434250',stepOdd:'#484757',
  knobBody:'#343C4B',knobBodyEnd:'64%',knobRim:c.night,knobRimEnd:'72%',knobTrack:'#4C5566',knobRing:c.main,knobGap:'transparent',knobTab:'transparent',knobHole:'transparent',knobLine:c.text,capLine:c.ink,
  corners:{hair:1,small:2,step:4,strip:4,control:5,segment:6,menu:6,panel:7,dialog:8,window:9,card:10,round:999}})
};
const lookOf=name=>({...plain(themes[name]),...(Object.hasOwn(looks,name)?looks[name](themes[name]):{})});
export const canvasFont=(size=sizes.textSmall,weight=500)=>weight+' '+size+'px '+fonts.body;
// A colour with an opacity from 0 to 1.
export const fade=(color,part)=>color+Math.round(part*255).toString(16).padStart(2,'0');
const channels=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
// `part` of a colour on top of another one, as a colour without opacity.
export const blend=(color,under,part)=>'#'+channels(color).map((v,i)=>Math.round(v*part+channels(under)[i]*(1-part)).toString(16).padStart(2,'0')).join('');
function luminance(color){
 const [r,g,b]=channels(color).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b;
}
export function contrast(a,b){
 const [low,high]=[luminance(a),luminance(b)].sort((x,y)=>x-y);
 return (high+.05)/(low+.05);
}
// Text on a colour that anyone may have picked. On a few middle tones neither the
// dark nor the light text reaches 4.5 to 1. Black or white does there.
export const textOn=color=>[colors.ink,colors.text,colors.black,common.text].find(c=>contrast(color,c)>=4.5)??colors.black;
const kebab=name=>name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
const drawing=(body,color,box='0 0 24 24')=>'url("data:image/svg+xml,'+encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='"+box+"' fill='none' stroke='"+color+"' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'>"+body+'</svg>')+'")';
// The variables that a theme decides.
const themeVars=(name,c=themes[name],{corners:round,...look}=lookOf(name))=>({
 ...c,...look,...Object.fromEntries(Object.entries(round).map(([k,v])=>['corner-'+k,v+'px'])),
 chevron:drawing("<path d='M5 9l7 7 7-7'/>",c.quiet),chevronOff:drawing("<path d='M5 9l7 7 7-7'/>",c.line),
 tick:drawing("<path d='M5 13l5 5 9-12'/>",c.ink),
 // Shapes only. They take the colour of the text next to them.
 shapeWarning:drawing("<path d='M12 3L22 20H2ZM12 10v4M12 17v.1'/>",c.ink)
});
const block=(selector,vars)=>selector+'{\n'+Object.entries(vars).map(([k,v])=>' --'+kebab(k)+':'+v+';\n').join('')+'}\n';
// All themes stand in the page, so the attribute on <html> is enough to switch.
export function themeCss(){
 const first=themeVars(themeNames[0]),vars={
  ...first,
  ...Object.fromEntries(Object.entries(sizes).map(([k,v])=>[k,v+'px'])),
  font:fonts.body
 };
 return block(':root',vars)+themeNames.slice(1).map(name=>block(':root[data-theme="'+name+'"]',
  Object.fromEntries(Object.entries(themeVars(name)).filter(([k,v])=>v!==first[k])))).join('');
}
