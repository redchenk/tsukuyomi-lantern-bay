import {sectors,tileBytes} from './sectors.js';
export const tileCount=Object.keys(tileBytes).length;
// Lower bounds taken from the geometry itself, including overhanging roofs,
// transverse footbridges and the eastern approach to the garden.
const bands=Object.entries(sectors);
function reach(x,y,r){
 let d=Infinity;
 for(let i=0;i<r.length;i+=4){
  const a=Math.max(r[i]-x,0,x-r[i+2]),b=Math.max(r[i+1]-y,0,y-r[i+3]);
  d=Math.min(d,a*a+b*b);
 }
 return Math.sqrt(d);
}
export function priority(pos,vel,yaw=0,resident){
 const [x,y]=pos,u=vel?vel[0]:0,v=vel?vel[1]:0;
 const lead=Math.min(2.12,38/Math.max(.001,Math.hypot(u,v)));
 const heading=yaw*Math.PI/180;
 const lookX=x+Math.sin(heading)*15,lookY=y+Math.cos(heading)*15;
 const list=[['bay',-1e4,0]];
 for(const [id,r]of bands){
  const full=id.startsWith('main-'),d=reach(x,y,r);
  // Predict the next stretch of the road while retaining a margin behind
  // the camera. The closest walls and paving always outrank prediction.
  const ahead=reach(x+lead*u,y+lead*v,r)+14;
  const look=reach(lookX,lookY,r)+7;
  const near=vel?Math.min(d,look,ahead):d;
  const price=full?near-11:near*1.94+1.5;
  list.push([id,price-(d>6&&resident?.has(id)?7:0),d]);
 }
 return list.sort((a,b)=>a[1]-b[1]);
}
export function firstSheets(pos){
 const list=priority(pos);
 if(Math.abs(pos[0])<4.3&&pos[1]<-24&&pos[1]>-48){
  // Both directions along the entry bridge are available on first input.
  return list.filter(([i])=>['bay','main-steps','main-gate','fine-gate'].includes(i));
 }
 return list.filter((a,i)=>i<4||a[2]<2.24);
}
export function selectPages(list,compact,photo=false){
 if(!compact)return list;
 const max=photo?245e6:258e6;
 // Reserve every wall, floor and detail within the walking envelope before
 // considering more distant blocks. This also handles crowded crossings.
 const chosen=new Set();
 let used=0;
 for(const [key,score,d]of list)if(d<16.35||key.startsWith('main-')&&d<25.1){
  chosen.add(key);used+=tileBytes[key];
 }
 for(const [key,score,d]of list){
  const bytes=tileBytes[key];
  if(chosen.has(key)||used+bytes>max||score>(photo?109:82))continue;
  chosen.add(key);used+=bytes;
 }
 const needed=list.filter(([id])=>chosen.has(id));
 return needed;
}
export function reclaim(a,order,keep,threshold=279e6){
 if(!a.small)return;
 const pinned=new Set(keep.map(k=>k[0]));
 // Leave room for the next upload, with hysteresis to avoid churn at the
 // boundary between two wards. 'bay' holds all continuous silhouettes.
 const upcoming=keep.filter(([id])=>!a.pages.has(id)).reduce((v,[id])=>v+tileBytes[id],0);
 if(a.memory+upcoming<threshold)return;
 for(let j=order.length-1;j>=0&&a.memory+upcoming>threshold-14e6;j--){
  const id=order[j][0];
  if(id==='bay'||pinned.has(id)||!a.pages.has(id))continue;
  const p=a.pages.get(id);a.pages.delete(id);p.release();a.memory-=p.cost;
 }
}
