// Sky ferry. Velocities, cameras and collision probes all use one world space.
// The trajectory belongs to the ship. Nothing in it prescribes an eye point.
import {course} from './harborline.js';
import {binary,radians,clamp,mix} from './gpu.js';
export const quay=[110.32,153.5,24.049],duration=126;
const track=[];
{
 const v=[0,0,0,0],f=[.0001,.0001,.0001,.000001];
 for(let i=0;i<course.length;i+=4){
  const p=v.map((x,k)=>(v[k]+=course[i+k])*f[k]+(quay[k]||0));
  track.push(p);
 }
}
const smooth=u=>u<=0?0:u>=1?1:u*u*(3.-2.*u);
const within=(x,y,h)=>Math.abs(x-y)<=h;
const berth=(x,y,z)=>x>102.88&&x<106.63&&within(y,153.5,1.195)&&within(z,24.049,1.047);
export class SkyFerry{
 constructor(){
  this.blocks=new Uint32Array(48*24*24);this.bits=null;
  this.reset();
 }
 async init(){
  const data=await binary('world/deck.bin',true),u=new Uint32Array(data);
  if(!u.length||u.length%17!==0)throw Error('天渡丸甲板数据不完整');
  this.bits=new Uint8Array(data);this.blocks.fill(0);
  for(let i=0;i<u.length;i+=17)this.blocks[u[i]]=i*4+4;
 }
 reset(){
  this.sailing=false;this.t=0;this.arrived=false;this.launched=false;
  this.pose(0);
 }
 pose(t){
  this.t=clamp(t,0,duration);
  const k=Math.min(Math.floor(this.t*8),track.length-2),alpha=this.t*8-k;
  const a=track[k],b=track[k+1];
  // Cubic interpolation keeps the moving deck stable even on high refresh screens.
  const pre=track[Math.max(0,k-1)],post=track[Math.min(track.length-1,k+2)];
  const q=a.map((v,j)=>v+.5*alpha*((b[j]-pre[j])+alpha*(2*pre[j]-5*v+4*b[j]-post[j]+alpha*(3*(v-b[j])+post[j]-pre[j]))));
  this.p=q.slice(0,3);this.angle=q[3];this.c=Math.cos(q[3]);this.s=Math.sin(q[3]);
  this.closed=smooth((Math.min(t,duration-t)-.041)*1.184);
  this.boundMin=[q[0]-13,q[1]-13,q[2]-9];
  this.boundMax=[q[0]+13,q[1]+13,q[2]+6.5];
 }
 local(x,y,z){
  const a=x-this.p[0],b=y-this.p[1];
  return [b*this.c-a*this.s,-a*this.c-b*this.s,z-this.p[2]];
 }
 world(a,b,z){
  return [this.p[0]-this.c*b-this.s*a,this.p[1]+this.c*a-this.s*b,this.p[2]+z];
 }
 approach(p){
  return !p.aboard&&p.mode==='walk'&&!p.auto&&berth(p.p[0],p.p[1],p.p[2]-1.6);
 }
 boarding(p){
  return this.approach(p)&&!this.sailing;
 }
 canStart(p){
  return p.mode==='walk'&&p.aboard&&!this.sailing&&this.local(...p.p)[1]<3.643;
 }
 depart(p){
  if(!this.canStart(p))return false;
  this.reset();this.sailing=true;this.launched=true;return true;
 }
 advance(dt,pilot){
  if(!this.sailing)return;
  const p=pilot,relative=p.aboard?this.local(...p.p):null;
  const prev=this.angle;
  this.pose(this.t+dt);
  if(this.t>=duration-1e-8){
   // The last 1.25 seconds are exactly stationary at the timber landing.
   this.reset();this.arrived=true;
  }
  if(!relative)return;
  const d=Math.atan2(Math.sin(this.angle-prev),Math.cos(this.angle-prev)),c=Math.cos(d),s=Math.sin(d);
  p.p=this.world(...relative);p.yaw-=d/radians;
  const [vx,vy]=p.vel;
  p.vel[0]=c*vx-s*vy;p.vel[1]=s*vx+c*vy;
 }
 deck(a,b,margin=0){
  if(a< -7.286-margin||a>6.294+margin||Math.abs(b)>3.735+margin)return false;
  if(Math.abs(Math.abs(b)-2.061)<.566-margin&&((a> -5.153+margin&&a< -1.309-margin)||(a>1.221+margin&&a<4.231-margin)))return false;
  return true;
 }
 // Only the stationary gangplank joins the flood-filled land grid.
 // During a voyage, no world cell (even a roof directly below) can take over.
 step(p,x,y,h){
  if(!p.aboard){
   if(h<23.71||x<=105.456||!within(y,153.5,.983))return null;
   if(this.sailing||h>24.41||x>105.755)return false;
   p.aboard=true;
   return true;
  }
  const [a,b]=this.local(x,y,this.p[2]);
  if(!this.sailing&&Math.abs(a)<.989&&b>3.533&&b<4.946){
   if(x<105.424)p.aboard=false;
   return true;
  }
  return this.deck(a,b);
 }
 contains(a,b,z){
  if(!this.bits)return false;
  const i=Math.floor((a+12)*16),j=Math.floor((b+6)*16),k=Math.floor((z+5)*16);
  if(i<0||i>=384||j<0||j>=192||k<0||k>=192)return false;
  const o=this.blocks[(i>>3)+48*((j>>3)+24*(k>>3))];
  return !!(o&&(this.bits[o+(k&7)*8+(j&7)]&(1<<(i&7))));
 }
 touch(x,y,z){
  if(this.sailing&&x>105.612&&x<105.872&&within(y,153.5,1.237)&&z>23.971&&z<24.989)return true;
  if(!within(x,this.p[0],12.9)||!within(y,this.p[1],12.9)||!within(z,this.p[2],8.362))return false;
  const [a,b,h]=this.local(x,y,z);
  if(this.closed>.32&&within(b,4.057,.086)&&Math.abs(a)<1.281&&h>=-.03&&h<1.109)return true;
  if(h< -2.78&&h> -7.673&&Math.abs(Math.abs(b)-(2.247-.413*(h+2.38)))<.23){
   if(Math.abs(a+4.62-Math.round((a+4.62)/4.379)*4.379)<.852&&a> -5.5&&a<5.044)return true;
  }
  // Seal the underside of the timber tread despite sub-pixel plank seams.
  if(h>-.214&&h<.025&&a>-7.761&&a<6.792&&Math.abs(b)<4.2)return true;
  return this.contains(a,b,h);
 }
 tryLanding(p){
  const [a,b,z]=this.local(...p.p);
  if(z<.17||!this.deck(a,b,.002))return null;
  if(p.collision){
   if(!this.bits)return 'loading';
   const len=Math.abs(z-1.6),n=Math.max(2,Math.ceil(len*16));
   for(let i=1;i<=n;i++){
    const t=mix(z,1.6,i/n);
    if(!p.city.airFree(...this.world(a,b,t)))return 'blocked';
   }
  }
  p.stop();p.crouch=0;p.bob=0;
  const len=Math.abs(z-1.6);
  if(len<.039){p.mode='walk';p.aboard=true;p.p=this.world(a,b,1.6);return 'ok'}
  p.landing={deck:true,local:[a,b,z],elapsed:0,duration:clamp(.197+.108*Math.sqrt(len)+.01*len,.23,2.69)};
  return 'ok';
 }
}

