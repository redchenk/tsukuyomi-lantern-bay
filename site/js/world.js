import {SkyFerry} from './ferry.js';
import {binary,mix,clamp,radians} from './gpu.js';
export const RATE=14,NX=3108,NY=4970,EDGE=9;
export const xy=(x,y)=>[(x+.5)/RATE-110,(y+.5)/RATE-105];
export const where=(x,y)=>[Math.floor((x+110)*RATE),Math.floor((y+105)*RATE)];
export const d2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
export const sep=(a,b)=>Math.sqrt(d2(a,b));
export const turn=a=>((a+540)%360+360)%360-180;
export const toAngle=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])/radians;
// name, entrance, inward unit vector, frontage, depth, walking distance, view height
const shops=[
 ['月灯堂',-9.712,123.955,-.99964,-.0268,7.99,6.83,2.38,7.57],
 ['花和伞铺',9.231,123.14,1,.001,7.83,7.77,2.35,7.32],
 ['樱茶寮',-8.465,147.804,-.99899,-.045,8.39,7.54,2.4,7.26],
 ['星图书房',9.447,146.666,.9988,.0488,7.75,6.89,1.46,7.44],
 ['宵音阁',-8.985,158.733,-.99987,.016,7.02,8.04,2.35,7.49],
 ['月影座',8.594,159.745,.99988,.0155,8.49,7.245,1.94,7.66]
];
const pavilions=[
 ['听雨间',42.95,-11.2,0],['镜水间',42.95,7.58,0],['花汀',57.79,8.35,0],['风月间',81.28,8.68,0],
 ['水月阁',84.14,-14.4,0],['樱雪间',79.37,-34.95,0],['观池间',42.95,-28.23,0],['月舟间',43.54,-45.1,0]
];
export const areas=[
 ['海上鸟居',0,-68.1],['海上舞殿',0,-83.3],['表参道',0,-19],['和伞参道',0,4.6],['花灯街',-.95,31],['月夜见中门',0,51.3],['八千代之间',-54.42,30.18],['太鼓桥',46.3,29.82],['月读川床',57.77,-11.2],['两人席',69.67,-8.45],['不夜京',0,105],['灯市北街',0,171.5],['东岸石阶',57.8,19.5],['御殿外廊',-34,24.74],['渡船夜市',-37,57.8],['花见茶屋',-3.51,37.22],['灯影长廊',25,-11.2],
 ...shops.map(([name,x,y,a,b,w,l,t])=>[name,x+a*t,y+b*t]),
 ['登云南阶',87.99,87.97],['望月楼',92.14,153.54],['登云北阶',87.99,218.95],
 ...pavilions.map(([n,x,y])=>[n,x,y]),
 ['风铃长廊',0,233.81],['樱渡南阶',-82.11,94.914],['汐见亭',-105.78,106.872],['樱渡北阶',-82.11,118.775],['花筏池',-96.985,106.872],
 ['星见鼓楼',11.882,94.591],['花灯楼',10.76,130.81],['雪灯楼',-10.76,130.81],
 ['月白庭',-47.82,159.293],['锦灯市',43.11,159.394],['天渡栈桥',104.87,153.5],
 ['流灯浅湖',-12.43,-36.64],['西汀',-30.28,-64.83],['舞殿南汀',.02,-98.119],['东汀',23.4,-37.511],
 ['樱汀桥',81.28,21.78],['霞樱汀',76.04,37.28],['绯伞席',70.69,41.44],['登云南廊',87.99,60.73]
];
// On the last few walking steps, let the guide look toward the local focus.
// Manual travel never uses these targets. The world position remains untouched.
const focalPoints=new Map([
 ['流灯浅湖',[-15.18,-39.2,.783]],['西汀',[.6,-72.56,10.127]],['舞殿南汀',[0.,-70.12,8.6]],['东汀',[.723,-69.99,8.78]],
 ['天渡栈桥',[110.32,153.5,25.827]],['月白庭',[-55.97,159.391,7.932]],['锦灯市',[51.18,159.391,7.95]],
 ['两人席',[69.82,-11.13,1.33]],['八千代之间',[-54.21,19.8,7.58]],['海上鸟居',[0,-85,6.43]],
 ['海上舞殿',[0,-45,13.65]],['花灯街',[-2.4,46.1,10.16]],['和伞参道',[0,12.68,9.15]],
 ['太鼓桥',[26,28.34,9.6]],['月读川床',[72.2,-11.22,2.57]],['不夜京',[0,131,12.77]],
 ['星见鼓楼',[12.29,97.662,7.74]],['花灯楼',[4.311,130.81,7.87]],['雪灯楼',[-4.337,130.81,7.876]],
 ['灯市北街',[2.2,112,19]],['表参道',[0,35,13]],['月夜见中门',[0,66,9.04]],
 ['樱汀桥',[80.608,32.326,3.987]],['霞樱汀',[78.916,41.453,3.172]],['绯伞席',[65.318,44.211,2.731]],['登云南廊',[87.99,79.491,7.11]],
 ['花见茶屋',[-12.8,36.71,11.3]],['御殿外廊',[-49,24,7.48]],['灯影长廊',[67,-11.2,2.07]],
 ...shops.map(([name,x,y,a,b,w,l,t,h])=>[name,[x+a*(l-.45),y+b*(l-.45),h]]),
 ['登云南阶',[87.99,101.1,13.518]],['望月楼',[96.91,153.5,26.13]],['登云北阶',[87.99,207,13.06]],
 ['听雨间',[46.103,-13.81,1.857]],['镜水间',[45.31,5.73,1.32]],['花汀',[57.79,-11,2.87]],['风月间',[79.45,6.4,1.49]],
 ['水月阁',[87.571,-11.87,1.864]],['樱雪间',[68.17,-34.934,3.29]],['观池间',[72.13,-28.23,3.94]],['月舟间',[43.54,-48.78,2.342]],
 ['风铃长廊',[8.21,232.756,9.25]],['樱渡南阶',[-105.18,94.914,3.344]],['汐见亭',[-100.97,106.872,2.94]],['樱渡北阶',[-102.18,118.775,3.28]],['花筏池',[-105.78,106.872,2.59]]
]);
export function locationTitle(p){
 const [x,y,z]=p;
 if(z<-.015)return Math.hypot(x-66.4,y+24.68)<9.8?'五柱水道':'月下水脉';
 if(x>101.41&&x<106.05&&Math.abs(y-153.5)<2.05&&Math.abs(z-25.5)<3.)return '天渡栈桥';
 if(z>56)return '月读上空';
 if(y< -13.3&&y> -102.7&&z<2.351&&Math.hypot(x,y+72)>20.12&&Math.abs(x)>2.71||y< -92.12&&z<2.351){
  if(Math.pow(Math.abs((x+1.75)/36.1),3)+Math.pow(Math.abs((y+57.9)/44.53),3)<1.03)
   return y< -92.12?'舞殿南汀':x< -22?'西汀':x>17?'东汀':'流灯浅湖';
 }
 if(y<-94)return '万灯之海';
 if(x>62.12&&x<99.34&&y>=15.085&&y<85.993&&z<17.){
  if(y<29.17&&Math.abs(x-81.28)<6.41)return '樱汀桥';
  if(y>52.04&&Math.abs(x-87.99)<6.27)return '登云南廊';
  if(y>27.71&&y<55.16){
   if(x<72.93&&y>35.45&&y<48.16)return '绯伞席';
   return '霞樱汀';
  }
 }
 if(x>82.88&&x<105&&y>85&&y<222){
  if(y>144.49&&y<=162.51&&z>19.28)return '望月楼';
  if(x<90.61)return y<153.5?'登云南阶':'登云北阶';
 }
 if(x< -81.61&&x> -111.36&&y>89.12&&y<124.25&&z<19.24){
  if(x> -94.731)return y<107.?'樱渡南阶':'樱渡北阶';
  if(x< -102.516&&Math.abs(y-106.87)<6.34)return '汐见亭';
  return Math.abs(y-106.872)<7.9?'花筏池':'樱渡';
 }
 if(y>236.49)return '北湾';
 if(y>230.88&&Math.abs(x)<84.1)return Math.abs(x)<15.12?'风铃长廊':'北海堤';
 if(y>211)return '北城尽头';
 if(y>119&&y<165&&z>5.68&&z<9.81){
  for(let [name,ex,ey,ax,ay,width,depth]of shops){
   const dx=x-ex,dy=y-ey,t=dx*ax+dy*ay;
   if(t>=-.18&&t<depth&&Math.abs(dx*ay-dy*ax)<width*.5)return name;
  }
 }
 if(Math.abs(x-12.03)<5.2&&Math.abs(y-95.37)<4.97&&z<26)return '星见鼓楼';
 if(Math.abs(Math.abs(x)-10.76)<2.56&&Math.abs(y-130.81)<2.56&&z<32.87)return x<0?'雪灯楼':'花灯楼';
 if(y>152.85&&y<166.74&&z<18.9){
  if(x<-39.38&&x>-61.12)return '月白庭';
  if(x>39.76&&x<66.47)return '锦灯市';
 }
 if(y>147)return '灯市北街';
 if(y>74)return x>25?'东市':x<-25?'西市':'不夜京';
 if(y>58&&Math.abs(x)<17)return '不夜京南门';
 if(y>42&&x<-17)return '渡船夜市';
 if(x<-23&&y>9&&y<43)return x<-43&&z<12?'八千代之间':'御殿外廊';
 if(x>35&&y>24&&y<36)return '太鼓桥';
 if(x>45&&y>=12&&y<26)return '东岸石阶';
 if(x>35&&x<92&&z<5.29&&y>-52&&y<15){
  for(let [name,cx,cy]of pavilions)if(Math.abs(x-cx)<5.61&&Math.abs(y-cy)<5.52)return name;
 }
 if(x>35&&x<100&&y<12&&y>-53)return x>64&&x<76&&y>-16.43&&y<-5&&z<5?'两人席':'月读川床';
 if(x>8&&x<38&&y>-16&&y<-6)return '灯影长廊';
 if(Math.abs(x)<23&&y<-52)return y<-78?'海上舞殿':'海上鸟居';
 if(Math.abs(x)<9&&y<-1)return y<-27?'海上鸟居':'表参道';
 if(Math.abs(x)<9&&y<14)return '和伞参道';
 if(y>14&&y<44&&Math.abs(x)<17)return '花灯街';
 if(y>=44&&y<59&&Math.abs(x)<17)return '月夜见中门';
 if(x>16&&y>14)return '东岸樱堤';
 return '月读湾';
}
export class City{
 constructor(){this.ferry=new SkyFerry()}
 async ground(){
  const [grid,path]=await Promise.all([binary('world/nav.bin',true),binary('world/path.bin'),this.ferry.init()]);
  this.g=new Uint16Array(grid);this.path=new Float32Array(path);
  if(this.g.length!==NX*NY||this.path.length!==1440*7)throw Error('地形数据不完整');
 }
 async air(){
  let data=await binary('world/hull.bin',true);
  const u=new Uint32Array(data);
  this.block=new Uint32Array(224*360*88);this.bits=new Uint8Array(data);
  for(let i=0;i<u.length;i+=17)this.block[u[i]]=i*4+4;
 }
 solid(x,y,z){
  if(z>10.9&&this.ferry&&this.ferry.touch(x,y,z))return true;
  if(z<0){
   if(!this.hull)return true;
   let i=Math.floor((x+192)*8),j=Math.floor((y+152)*8);
   if(this.hull[(i>>3)+j*384]&(1<<(i&7)))return true;
   let u=x-66.4,v=y+24.68;
   if(z<-.25&&Math.abs(u)<3.84&&Math.abs(v)<11.21){
    if(Math.abs(u)>2.516)return true;
    let k=clamp(Math.round(u/.914),-2,2);
    if((u-k*.914)**2+(v+.379-.0518*k*k)**2<(.308-.009*z)**2)return true;
   }
   return false;
  }
  if(!this.block)return false;
  let i=Math.floor((x+112)*8),j=Math.floor((y+108)*8),k=Math.floor(z*8);
  if(i<0||j<0||k<0||i>=1792||j>=2880||k>=704)return false;
  let start=this.block[(i>>3)+224*((j>>3)+360*(k>>3))];
  return !!(start&&this.bits[start+((k&7)<<3)+(j&7)]&(1<<(i&7)));
 }
 airFree(x,y,z){
  let e=.123;
  return !(this.solid(x,y,z)||this.solid(x+e,y,z)||this.solid(x-e,y,z)||this.solid(x,y+e,z)||this.solid(x,y-e,z)||this.solid(x,y,z+e)||this.solid(x,y,z-e));
 }
 cell(x,y){
  let i=Math.floor((x+110)*RATE),j=Math.floor((y+105)*RATE);
  if(i<0||j<0||i>=NX||j>=NY)return 0;
  return this.g[i+j*NX];
 }
 floor(x,y){return (this.cell(x,y)&1023)*.04}
 height(x,y){
  let total=0,n=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const h=this.floor(x+i*.108,y+j*.108);
   if(h>0){total+=h;n++}
  }
  return total/Math.max(1,n);
 }
 line(a,b,rad=EDGE){
  // Conservative integer-grid traversal. Even a sliver of a blocked cell
  // invalidates a shortcut, independent of frame rate and walking speed.
  const fx=(a[0]+110)*RATE,fy=(a[1]+105)*RATE;
  const gx=(b[0]+110)*RATE,gy=(b[1]+105)*RATE;
  let x=Math.floor(fx),y=Math.floor(fy),ex=Math.floor(gx),ey=Math.floor(gy);
  const dx=Math.sign(ex-x),dy=Math.sign(ey-y),m=Math.abs(gx-fx),n=Math.abs(gy-fy);
  let tx=dx?(dx>0?(x+1-fx):(fx-x))/m:Infinity;
  let ty=dy?(dy>0?(y+1-fy):(fy-y))/n:Infinity;
  let h=this.g[y*NX+x],z=h&1023;
  if((h>>10)<rad)return false;
  while(x!==ex||y!==ey){
   if(x!==ex&&y!==ey&&Math.abs(tx-ty)<1e-8){
    let p=this.g[y*NX+x+dx],q=this.g[(y+dy)*NX+x];
    if((p>>10)<rad||(q>>10)<rad||Math.abs((p&1023)-z)>9||Math.abs((q&1023)-z)>9)return false;
    x+=dx;y+=dy;tx+=1/m;ty+=1/n;
   }else if(y===ey||x!==ex&&tx<ty){x+=dx;tx+=1/m}
   else{y+=dy;ty+=1/n}
   h=this.g[y*NX+x];if((h>>10)<rad||Math.abs((h&1023)-z)>9)return false;
   z=h&1023;
  }
  return true;
 }
 nearest(x,y,max=5,step=1,radius=EDGE){
  const [i,j]=where(x,y);
  let a=Math.round(i/step)*step,b=Math.round(j/step)*step;
  let best=null,dmin=max*max;
  for(let r=0;r<=max*RATE+step&&r*r<=dmin*RATE*RATE+2*r*step+1;r+=step){
   for(let dy=-r;dy<=r;dy+=step)for(let dx=-r;dx<=r;dx+=(Math.abs(dy)===r?step:2*r)){
    let k=a+dx,l=b+dy;
    if(k<0||l<0||k>=NX||l>=NY)continue;
    if((this.g[k+NX*l]>>10)<radius)continue;
    let u=xy(k,l),dist=(u[0]-x)**2+(u[1]-y)**2;
    if(dist<dmin){dmin=dist;best=u;}
   }
  }
  return best;
 }
 route(from,to){
  // Keep a user-specified point exact even in a narrow landing. A coarse
  // route ending across a partition must never be treated as arrival.
  const onStart=(this.cell(...from)>>10)>=EDGE,onEnd=(this.cell(...to)>>10)>=EDGE;
  for(let step of [4,2]){
   const path=plan(this,from,to,step);
   if(path&&(!onStart||sep(path[0],from)<.032)&&(!onEnd||sep(path.at(-1),to)<.032))return path;
  }
  return traceTight(this,from,to);
 }
 cinema(t){
  const z=clamp(t*24,0,1438.999999),i=Math.floor(z),u=z-i;
  const v=k=>mix(this.path[i*7+k],this.path[(i+1)*7+k],u);
  return {p:[v(0),v(1),v(2)],yaw:v(3),pitch:v(4),fov:v(5),roll:v(6)};
 }
}
function traceTight(city,from,to){
 const grid=city.g;
 const cell=p=>{let [x,y]=where(...p);return x+y*NX};
 const safe=p=>(city.cell(...p)>>10)>=EDGE;
 if(!safe(from))return;
 if(!safe(to)){to=city.nearest(...to,1.12);if(!to)return}
 const start=cell(from),end=cell(to);
 if(city.line(from,to))return [from.slice(0,2),to.slice(0,2)];
 // One byte per cell for the uncommon full-resolution pass. Only hold
 // the advancing boundary in memory; no float scores or coordinate arrays.
 const parent=new Uint8Array(grid.length),queue=new Int32Array(65536);
 const deltas=[0,1,-1,NX,-NX];
 parent[start]=5;
 let read=0,write=1;queue[0]=start;
 while(read<write&&!parent[end]){
  let s=queue[read++&65535],h=grid[s]&1023;
  for(let k=1;k<=4;k++){
   let t=s+deltas[k],u=grid[t];
   if(parent[t]||(u>>10)<EDGE||Math.abs((u&1023)-h)>9)continue;
   parent[t]=k;
   if(write-read>=65536)return;
   queue[write++&65535]=t;
  }
 }
 if(!parent[end])return;
 let points=[to.slice(0,2)];
 for(let p=end;p!==start;p-=deltas[parent[p]])points.push(xy(p%NX,Math.floor(p/NX)));
 points.push(xy(start%NX,Math.floor(start/NX)),from.slice(0,2));points.reverse();
 const out=[points[0]];
 for(let i=0;i+1<points.length;){
  let j=Math.min(i+136,points.length-1);
  while(j>i+1&&!city.line(points[i],points[j]))j--;
  out.push(points[j]);i=j;
 }
 return out;
}
function plan(city,from,to,step){
 const a=city.nearest(...from.slice(0,2),.88,step,EDGE+1);
 const b=city.nearest(...to.slice(0,2),5,step,EDGE+1);
 if(!a||!b)return;
 const ground=city.g;
 const w=Math.ceil(NX/step),h=Math.ceil(NY/step);
 const point=i=>xy((i%w)*step,Math.floor(i/w)*step);
 const index=v=>{let [x,y]=where(...v);return Math.round(x/step)+Math.round(y/step)*w;};
 const start=index(a),goal=index(b),gx=goal%w,gy=Math.floor(goal/w);
 const seen=new Uint8Array(w*h),score=new Float32Array(w*h),parent=new Int32Array(w*h);
 const queue=[],cost=[];
 function push(id,f){
  let x=queue.length;queue.push(id);cost.push(f);
  while(x){let prev=(x-1)>>1;if(f>=cost[prev])break;queue[x]=queue[prev];cost[x]=cost[prev];x=prev;}
  queue[x]=id;cost[x]=f;
 }
 function pop(){
  const id=queue[0],u=queue.pop(),v=cost.pop();if(!cost.length)return id;
  let x=0;
  for(;;){let a=x*2+1,b=a+1;if(a>=cost.length)break;let y=b<cost.length&&cost[b]<cost[a]?b:a;if(cost[y]>=v)break;queue[x]=queue[y];cost[x]=cost[y];x=y;}
  queue[x]=u;cost[x]=v;return id;
 }
 push(start,0);score[start]=1;
 const steps=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
 while(queue.length){
  let id=pop();if(seen[id])continue;seen[id]=1;
  if(id===goal){
   let way=[point(goal)],p=goal;while(p!==start){p=parent[p];way.push(point(p));}
   way.reverse();if(city.line(from,a))way.unshift(from.slice(0,2));
   if(city.line(b,to))way.push(to.slice(0,2));
   const out=[way[0]];let i=0;
   while(i<way.length-1){
    let j=i+1;while(j+1<way.length&&j<i+120&&city.line(way[i],way[j+1],EDGE+1))j++;
    if(!city.line(way[i],way[j],EDGE))return;
    if(sep(out[out.length-1],way[j])>.016)out.push(way[j]);i=j;
   }
   return out;
  }
  let x=id%w,y=(id/w)|0,s=x*step+NX*y*step,z=ground[s]&1023;
  for(let offset of steps){
   const dx=offset[0],dy=offset[1],next=id+dx+dy*w;
   if(seen[next])continue;
   let inc=dx+dy*NX,c=ground[s+inc*step],r=c>>10;
   if(r<EDGE+1||Math.abs((c&1023)-z)>16)continue;
   const n=score[id]+(dx&&dy?1.4142:1)*(1+Math.max(0,24-r)*.026);
   if(score[next]&&score[next]<=n)continue;
   let clear=true,prev=z;
   for(let k=1;k<=step;k++){
    const cell=ground[s+k*inc],alt=cell&1023;
    if((cell>>10)<EDGE||Math.abs(alt-prev)>9){clear=false;break}
    if(dx&&dy){
     let edge=s+(k-1)*inc;
     const xN=ground[edge+dx],yN=ground[edge+NX*dy];
     if((xN>>10)<EDGE||(yN>>10)<EDGE||Math.abs((xN&1023)-prev)>9||Math.abs((yN&1023)-prev)>9){clear=false;break}
    }
    prev=alt;
   }
   if(!clear)continue;
   let l=Math.abs(gx-x-dx),m=Math.abs(gy-y-dy);
   score[next]=n;parent[next]=id;
   push(next,n+1.07*(Math.max(l,m)+.4142*Math.min(l,m)));
  }
 }
}
export class Pilot{
 constructor(city){
  this.city=city;this.p=[.181,-36.464,2.72];this.yaw=180;this.pitch=11.9;this.fov=52;
  this.roll=0;this.mode='walk';this.collision=true;this.vel=[0,0,0];
  this.aboard=false;this.auto=null;this.stride=0;this.bob=0;this.noBob=true;this.crouch=0;this.baseSpeed=1;
 }
 get wading(){return this.mode==='walk'&&!this.aboard&&this.p[1]<-13&&this.city.floor(...this.p)===.04}
 get camera(){return {p:[this.p[0],this.p[1],this.p[2]+this.bob],yaw:this.yaw,pitch:this.pitch,roll:this.roll,fov:this.fov}}
 guideView(yaw,pitch,dt,end=false){
  const a=this.auto;
  if(a.free)return;
  const x=turn(yaw-this.yaw),y=pitch-this.pitch;
  const dx=x*(1-Math.exp(-dt*(end?7:4.7))),dy=y*(1-Math.exp(-dt*(end?7:4.1)));
  // Rejoin the forward view with a bounded pan, even after a full turn.
  const s=a.returning?Math.min(1,dt*128/Math.max(1e-6,Math.hypot(dx,dy))):1;
  this.yaw+=dx*s;this.pitch+=dy*s;
  if(a.returning&&Math.abs(x)+Math.abs(y)<7)a.returning=false;
 }
 stop(){this.auto=null;this.landing=null;this.vel.fill(0)}
 takeOff(){this.stop();this.aboard=false;this.mode='fly'}
 land(maxDistance=.65){
  const a=this.p.slice(),city=this.city;
  const deck=city.ferry?.tryLanding(this);
  if(deck)return deck;
  const edge=(city.cell(...a)>>10)>=EDGE;
  let b=edge?a.slice(0,2):city.nearest(a[0],a[1],maxDistance);
  if(!b||a[2]<0)return 'off';
  let floor=city.height(...b);
  if(a[2]<floor+.17)return 'under';
  b.push(floor+1.6);
  const len=Math.hypot(...b.map((v,i)=>v-a[i]));
  // Check the entire flight line to the walking surface, including a tiny
  // lateral adjustment when the traveller is directly above a kerb.
  if(this.collision){
   if(!city.block)return 'loading';
   let n=Math.max(1,Math.ceil(len*13));
   for(let j=1;j<=n;j++){
    let t=j/n;
    if(!city.airFree(mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)))return 'blocked';
   }
  }
  this.stop();this.crouch=0;this.bob=0;
  if(len<.026){this.mode='walk';this.p=b}
  else this.landing={a,b,elapsed:0,duration:clamp(.22+.116*Math.sqrt(len)+.0176*len,.24,5.12)};
  return 'ok';
 }
 startRoute(route,label){
  if(this.aboard||!route||route.length<2)return false;
  let focusAt=route.length-1,l=0;
  while(focusAt>1&&l<5.8){l+=sep(route[focusAt],route[focusAt-1]);focusAt--}
  this.stop();this.auto={type:'walk',route,i:1,look:focalPoints.get(label),focusAt};this.mode='walk';return true;
 }
 startFilm(){this.takeOff();this.auto={type:'film',elapsed:0};this.film(0)}
 film(t){Object.assign(this,this.city.cinema(t))}
 tick(dt,input){
  if(this.landing){
   if(input.forward||input.side||input.vertical){this.landing=null;this.setdown='cancel'}
   else{
    let s=this.landing,t=clamp((s.elapsed+=dt)/s.duration,0,1);
    let ease=t*t*(3-2*t);
    if(s.deck){
     const [x,y,z]=s.local;
     this.p=this.city.ferry.world(x,y,mix(z,1.6,ease));
     if(t>=1)this.aboard=true;
    }else this.p=s.a.map((v,j)=>mix(v,s.b[j],ease));
    if(t>=1){this.landing=null;this.mode='walk';this.setdown='done'}
    return;
   }
  }
  if(this.auto?.type==='film'){
   this.auto.elapsed+=dt;this.film(this.auto.elapsed);
   if(this.auto.elapsed>=60)this.stop();return;
  }
  const v=this.vel,p=this.p,fly=this.mode==='fly',height=this.city;
  this.roll*=Math.exp(-7*dt);
  let {forward,side,vertical,sprint,duck}=input;
  const walking=this.auto?.type==='walk';
  if(walking){
    const {route}=this.auto;
    while(this.auto.i<route.length){
     const i=this.auto.i,len=sep(p,route[i]);
     if(len>.13||len>.002&&i+1<route.length&&!height.line(p,route[i+1]))break;
     this.auto.i++;
    }
    if(this.auto.i>=route.length){
     const look=this.auto.look;this.vel.fill(0);this.bob*=Math.exp(-13*dt);
     if(look&&!this.auto.free){
      const goal=toAngle(p,look),pitch=clamp(Math.atan2(look[2]-p[2],sep(p,look))/radians,-32,38);
      if(Math.abs(turn(goal-this.yaw))+Math.abs(this.pitch-pitch)>.61){
       this.guideView(goal,pitch,dt,true);return;
      }
     }
     this.stop();this.arrived=true;return;
    }
    let target=route[this.auto.i];
    const theta=toAngle(p,target);
    let goal=theta,pitch=3.8,look=this.auto.look;
    // Ease the sightline along the surface rather than staring at the floor
    // on the descent. Manual motion never influences the lens or the yaw.
    let ahead=4.4,from=p,destination=target;
    for(let j=this.auto.i;j<route.length;j++){
     let next=route[j],d=sep(from,next);
     if(d>=ahead){const k=ahead/d;destination=[mix(from[0],next[0],k),mix(from[1],next[1],k)];break;}
     destination=next;from=next;ahead-=d;
    }
    const rise=height.floor(...destination)-height.floor(p[0],p[1]);
    pitch+=clamp(Math.atan2(rise,4.4)/radians,-29,24)*.91;
    goal=theta+.74*turn(toAngle(p,destination)-theta);
    const dist=sep(p,route[route.length-1]);
    if(look&&dist<5.8&&this.auto.i>=this.auto.focusAt){
     let w=clamp((5.8-dist)/3.94,0,1);
     w=w*w*(3-2*w);
     goal=goal+turn(toAngle(p,look)-goal)*w;
     pitch=mix(pitch,clamp(Math.atan2(look[2]-p[2],sep(p,look))/radians,-32,38),w);
    }
    this.guideView(goal,pitch,dt);
    const da=turn(theta-this.yaw)*radians;
    side=Math.sin(da);forward=Math.cos(da);sprint=false;
  }
  const len=Math.max(1,Math.hypot(forward,side,vertical));
  const f=forward/len,r=side/len;
  const swimming=clamp((1.16-p[2])/.94,0,1);
  const speed=(fly?mix(sprint?24:7.35,sprint?8.35:3.08,swimming):walking?3.55:sprint?5.38:duck?1.37:2.87)*this.baseSpeed;
  if(walking)dt=Math.min(dt,sep(p,this.auto.route[this.auto.i])/Math.max(.001,speed));
  const theta=this.yaw*radians,el=fly?this.pitch*radians:0;
  const a=Math.cos(theta),b=Math.sin(theta),k=Math.cos(el);
  const u=walking?1:1-Math.exp(-dt*(fly?10:17));
  v[0]=mix(v[0],(f*k*b+r*a)*speed,u);v[1]=mix(v[1],(f*k*a-r*b)*speed,u);
  v[2]=mix(v[2],(vertical/len+f*Math.sin(el))*speed,u);
  let h=this.aboard?height.ferry.p[2]:this.city.floor(p[0],p[1]),old=p.slice(0,2);
  const n=Math.max(1,Math.ceil(dt*Math.hypot(...v)/.043));
  let canFly=fly&&this.collision&&height.airFree(...p);
  for(let i=0;i<n;i++){
   const ax=v[0]*dt/n,ay=v[1]*dt/n,az=v[2]*dt/n;
   const x=clamp(p[0]+ax,-169,169),y=clamp(p[1]+ay,-132,258);
   if(fly){
    const z=clamp(p[2]+az,height.hull?-6.13:.23,173);
    if(!canFly||height.airFree(x,y,z)){
     p[0]=x;p[1]=y;p[2]=z;
     if(this.collision&&!canFly)canFly=height.airFree(x,y,z);
    }
    else{
     if(height.airFree(x,p[1],p[2]))p[0]=x;
     if(height.airFree(p[0],y,p[2]))p[1]=y;
     if(height.airFree(p[0],p[1],z))p[2]=z;
    }
   }else{
    const attempt=(x,y)=>{
     if(!walking&&(this.aboard||h>=23.7&&x>105.36)&&height.ferry){
      const ok=height.ferry.step(this,x,y,h);
      if(ok!==null){
       if(ok){p[0]=x;p[1]=y;h=this.aboard?height.ferry.p[2]:height.height(x,y)}
       return ok;
      }
     }
     const cell=height.cell(x,y),next=(cell&1023)*.04;
     // One 43 mm step may cross two cell boundaries on a diagonal.
     // Use the same grid traversal as the planner for an intervening
     // stair tread. Side-sliding would move the guide off its safe line.
     if((cell>>10)>=EDGE&&(Math.abs(next-h)<.367||walking&&height.line(p,[x,y]))){p[0]=x;p[1]=y;h=next;return true;}
     return false;
    };
    if(!attempt(x,y)){
     const goX=Math.abs(ax)>Math.abs(ay);
     if(goX){attempt(x,p[1]);attempt(p[0],y);}
     else {attempt(p[0],y);attempt(x,p[1]);}
    }
   }
  }
  const dist=sep(old,p);
  if(!fly){
   this.crouch=mix(this.crouch,duck?.59:0,1-Math.exp(-dt*8));
   let desired=(this.aboard?height.ferry.p[2]:height.height(p[0],p[1]))+1.6-this.crouch;
   let lift=Math.abs(desired-p[2]);
   if(lift>2)p[2]+=Math.sign(desired-p[2])*dt*Math.min(lift*2.6,46);
   else p[2]=mix(p[2],desired,1-Math.exp(-dt*15));
   this.stride+=dist;
   let bob=this.noBob?0:Math.min(1,dist*1.7/Math.max(dt,.001))*.011*Math.sin(this.stride*4.8);
   this.bob=mix(this.bob,bob,1-Math.exp(-dt*14));
  }else this.bob=0;
 }
}
