// Transfers for the renderer. Compress geometry on disk, keep the input
// on the main thread only until it is transferred to a decoder.
import {inventory} from './inventory.js';
const network=(url,options)=>fetch(url,options);
const advance=new Map();
let loading=null;
const wait=t=>new Promise(done=>setTimeout(done,t));
export function beginTransfer(engine,parts,report){
 const loads=new Map(),retry=new Set(),g=engine.g;
 const skip=engine.small?'media/lunar.webp':'media/evening.webp';
 let total=0,timer=0;
 for(const [name,[size]] of Object.entries(inventory)){
  if(name.startsWith('audio/')||name.endsWith('.tky')||name===skip)continue;
  if(name==='world/vapor.bin'&&g.getParameter(g.MAX_3D_TEXTURE_SIZE)<352)continue;
  loads.set(name,0);total+=size;
 }
 const tick=()=>{
  timer=0;
  let bytes=0;for(const n of loads.values())bytes+=n;
  report(bytes,total,retry.size);
 };
 const meter=loading={
  plan(list){
   const hits=new Map();
   for(const name of loads.keys())if(name.endsWith('.tky')){hits.set(name,loads.get(name));total-=inventory[name][0];loads.delete(name)}
   for(const [p]of list){
    const key='world/'+p+'.tky';
    total+=inventory[key][0];loads.set(key,hits.get(key)||0);
   }
   tick();
  },
  tally(name,n,retrying){
   if(!loads.has(name))return;
   if(retrying)retry.add(name);else retry.delete(name);
   const received=n<0?inventory[name][0]:Math.min(n,inventory[name][0]);
   loads.set(name,Math.max(loads.get(name),received));
   if(!timer)timer=setTimeout(tick,80);
  },
  stop(){if(loading===meter)loading=null;clearTimeout(timer);advance.clear()}
 };
 meter.plan(parts);
 return meter;
}
function toHex(buf){
 return Array.from(new Uint8Array(buf),v=>v.toString(16).padStart(2,'0')).join('');
}
async function receive(url,attempt){
 const ctrl=new AbortController();
 let last=performance.now();
 // Limit the time without any data, never cut off a slow working transfer.
 const watch=setInterval(()=>{if(!document.hidden&&performance.now()-last>32000)ctrl.abort()},4000);
 const info=inventory[url];
 try{
  const res=await network(url,{cache:attempt?'reload':'default',signal:ctrl.signal});
  if(!res.ok)throw Error(url+' · '+res.status);
  const reader=res.body.getReader();
  let buf=new Uint8Array(info?.[0]||8192),n=0;
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   last=performance.now();
   if(n+value.length>buf.length){
    const next=new Uint8Array(Math.max(n+value.length,buf.length+262144));
    next.set(buf);buf=next;
   }
   buf.set(value,n);n+=value.length;loading?.tally(url,n,false);
  }
  const raw=buf.length===n?buf.buffer:buf.buffer.slice(0,n);
  if(info?.[1]){
   if(info[0]!==n)throw Error('地图数据不完整 · '+url);
   if(globalThis.crypto?.subtle&&toHex(await crypto.subtle.digest('SHA-256',raw))!==info[1])throw Error('地图校验失败 · '+url);
  }
  loading?.tally(url,-1,false);return raw;
 } finally{clearInterval(watch)}
}
async function download(url){
 for(let i=0;;i++){
  try{return await receive(url,i)}
  catch(e){
   if(i>=2){loading?.tally(url,0,false);throw e}
   loading?.tally(url,0,true);
   await wait(i===0?540:1580);
  }
 }
}
// Start the large animated meshes while the renderer is compiling. A
// preload is consumed exactly once so evicted pages can be reclaimed.
export function warm(files){
 for(const file of files){
  if(advance.has(file))continue;
  const promise=download(file);
  promise.catch(()=>{});advance.set(file,promise);
 }
}
export function readAsset(url){
 const p=advance.get(url);
 if(!p)return download(url);
 advance.delete(url);return p;
}
