// From the phone to the computer: the computer makes a pair of keys for each meeting, and only the one that locks leaves it.
// The website passes the locked song on (server/short-links/worker.js) and can never open it. docs/FORMAT.md has every byte.
const VERSION=1,POINT=65,NONCE=12,MARK=16,CURVE={name:'ECDH',namedCurve:'P-256'},WORDS=new TextEncoder().encode('clankbox meeting 1');
const toText=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const toBytes=text=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
export const isLock=text=>/^[\w-]{87}$/.test(text);

// The code as people type it. Letters that look like others are never in one: no l, o, 0 or 1.
export const readCode=text=>/^[a-km-np-z2-9]{6}$/.exec(String(text).toLowerCase().replace(/[\s-]/g,''))?.[0]??'';
export const showCode=code=>code.slice(0,3)+' '+code.slice(3);

// Both sides reach the same key, each with its own half. Both open halves go into it, so a changed one opens nothing.
async function shared(mine,other,computer,phone,use){
 const secret=await crypto.subtle.deriveBits({name:'ECDH',public:await crypto.subtle.importKey('raw',other,CURVE,false,[])},mine,256);
 const salt=new Uint8Array(2*POINT);salt.set(computer);salt.set(phone,POINT);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info:WORDS},await crypto.subtle.importKey('raw',secret,'HKDF',false,['deriveKey']),{name:'AES-GCM',length:128},false,[use]);
}
const pairOfKeys=async()=>{const pair=await crypto.subtle.generateKey(CURVE,false,['deriveBits']);return {secret:pair.privateKey,open:new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey))};};

// On the computer. `lock` may be seen by anybody. `open` gives null for whatever was not locked with it.
export async function makeMeeting(){
 const mine=await pairOfKeys();
 return {lock:toText(mine.open),async open(packet){
  if(packet.length<=1+POINT+NONCE+MARK||packet[0]!==VERSION)return null;
  const phone=packet.subarray(1,1+POINT),iv=packet.subarray(1+POINT,1+POINT+NONCE);
  try{return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv},await shared(mine.secret,phone,mine.open,phone,'decrypt'),packet.subarray(1+POINT+NONCE)));}catch{return null;}
 }};
}
// On the phone.
export async function lockFor(lock,bytes){
 const computer=toBytes(lock),mine=await pairOfKeys(),iv=crypto.getRandomValues(new Uint8Array(NONCE));
 const inside=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await shared(mine.secret,computer,computer,mine.open,'encrypt'),bytes));
 const packet=new Uint8Array(1+POINT+NONCE+inside.length);packet[0]=VERSION;packet.set(mine.open,1);packet.set(iv,1+POINT);packet.set(inside,1+POINT+NONCE);
 return packet;
}
// Stands in the QR code. With it the phone sees that the lock really is the one of that screen.
export const markOf=async lock=>toText(new Uint8Array(await crypto.subtle.digest('SHA-256',toBytes(lock))).subarray(0,16));
export const isMark=text=>/^[\w-]{22}$/.test(text);
