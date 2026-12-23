// Convert displayed units to the control's real value, before snapping.
export function parseEntry(text,unit,min,max){
 const input=text.trim().toLowerCase().replaceAll('−','-');
 if(unit==='gain'&&/^(-∞|-inf)\s*(db)?$/.test(input))return {value:0};
 if(unit==='pan'&&input==='center')return {value:0};
 if(unit==='level'&&/^(-∞|-inf)\s*(db)?$/.test(input))return {value:0};
 const match=input.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*([^\d\s].*|)$/);
 if(!match)return null;
 let value=Number(match[1]),suffix=match[2].replace(/\s+/g,'');
 if(!Number.isFinite(value))return null;
 if(unit==='gain'){
  if(suffix&&suffix!=='db')return null;
  value=10**(value/20);
 }else if(unit==='pan'){
  if(!/^%?[lr]?$/.test(suffix))return null;
  value=(suffix.endsWith('l')?-Math.abs(value):suffix.endsWith('r')?Math.abs(value):value)/100;
 }else if(unit==='level'){
  // A share of full level. A bare number is a percentage, and dB counts from full level.
  if(suffix==='db')value=10**(value/20);
  else if(!suffix||suffix==='%')value/=100;
  else return null;
 }else if(unit==='hz'&&['k','khz'].includes(suffix))value*=1000;
 else if(unit==='s'||unit==='ms'){
  if(suffix&&suffix!==unit){
   if(suffix==='s')value*=1000;
   else if(suffix==='ms')value/=1000;
   else return null;
  }
 }else{
  if(suffix&&suffix!==unit)return null;
  if(unit==='%')value/=100;
 }
 return {value:Math.max(min,Math.min(max,value)),clamped:value<min||value>max};
}
