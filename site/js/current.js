// Both paper-light meshes are from the Blender sunset shot. Instancing
// keeps the fine inkwork in reach of the viewer but cheap across the bay.
import {binary,Program,vaoBuffer,loc,clamp,radians} from './gpu.js';
const twopi=Math.PI*2;
const whole=(a,x,y,r)=>{
 for(let i=0;i<5;i++){
  let v=a.planes[i];if(v[0]*x+v[1]*y+v[2]*.379+v[3]<-r)return false;
 }
 return true;
};
function navigable(city,x,y){
 let q=city.cell(x,y);
 return (q&1023)===1&&(q>>10)>=20;
}
export class Current{
 constructor(a){
  this.a=a;this.g=a.g;this.models=[];
  this.program=new Program(a.g,a.src,'lampVert','lampFrag');
  this.waveData=new Float32Array(4*12);
  this.lightData=new Float32Array(4*14);
  this.clear();
 }
 async setup(){
  let raw=await binary('world/drift.bin',true);
  let [ver,count,n1,n2]=new Uint32Array(raw,0,4);
  if(ver!==0x324c5954)throw Error('浮灯模型不完整');
  this.dots=new Float32Array(raw,16,count*4);
  this.border=n1;this.nearCount=n2;
  let at=16+16*count,g=this.g;
  for(let i=0;i<3;i++){
   const n=new Uint32Array(raw,at,1)[0];at+=4;
   const data=new Int16Array(raw,at,n*8);at+=n*16;
   const vao=g.createVertexArray();g.bindVertexArray(vao);
   vaoBuffer(g,data);
   loc(g,0,4,g.SHORT,16,0);loc(g,1,3,g.SHORT,16,8);
   const buf=new Float32Array((count+28)*8);
   const live=vaoBuffer(g,buf,false,g.DYNAMIC_DRAW);
   loc(g,2,4,g.FLOAT,32,0,false,1);loc(g,3,4,g.FLOAT,32,16,false,1);
   g.bindVertexArray(null);
   this.models.push({vao,live,n,buf,total:0});
  }
  if(at!==raw.byteLength)throw Error('未能载入所有浮灯');
  this.program.finish();
 }
 clear(){
  this.personal=[];this.rings=[];this.dry=true;this.step=null;this.waveCount=0;this.lightCount=0;
  this.last=-1e4;this.serial=0;
 }
 ripple(x,y,t,power=1){
  if(this.rings.length>=12)this.rings.shift();
  this.rings.push([x,y,t,power]);
 }
 release(p,t){
  if(!p.wading||t-this.last<.47)return false;
  let x,y,h,ok=false;
  for(let r of [1.982,1.282,2.683]){
   for(let a of [0,24,-24,50,-50,81,-81,121,-121,156,180]){
    h=(p.yaw+a)*radians;x=p.p[0]+r*Math.sin(h);y=p.p[1]+r*Math.cos(h);
    if(navigable(p.city,x,y)&&p.city.line(p.p,[x,y])&&this.empty(x,y,t)){ok=true;break}
   }
   if(ok)break;
  }
  if(!ok)return false;
  if(this.personal.length>=21)this.personal.shift();
  const id=(++this.serial);
  this.personal.push({x,y,t,phase:id*2.39996,vx:Math.sin(h)*.69,vy:Math.cos(h)*.69,city:p.city,stamp:t});
  this.ripple(x,y,t,1.45);this.last=t;
  return true;
 }
 empty(x,y,t){
  for(let other of this.personal)if((other.x-x)**2+(other.y-y)**2<.76)return false;
  for(let j=0;j<this.nearCount*4;j+=4)if((this.dots[j]-x)**2+(this.dots[j+1]-y)**2<1.73)return false;
  return true;
 }
 foot(p,t){
  if(p.wading){
   if(this.dry||this.step===null||Math.abs(this.step-p.stride)>=.747){
    let side=(Math.floor(p.stride/.747)%2?-.129:.129),a=p.yaw*radians;
    this.ripple(p.p[0]+side*Math.cos(a),p.p[1]-side*Math.sin(a),t,this.dry?1.4:p.crouch>.32?.4:1.);
    this.step=p.stride;
   }
   this.dry=false;
  }else{
   this.dry=true;
   if((p.p[2]<0)!==this.submerged&&this.submerged!=null&&Math.abs(p.p[2])<.71)this.ripple(p.p[0],p.p[1],t,2.);
  }
  this.submerged=p.p[2]<0;
 }
 update(t,s,mirror){
  const g=this.g,q=this.a.quality,eye=s.eye,shot=this.a.capture;
  let lanterns=this.dots,models=this.models,lights=this.lightData;
  if(!lanterns)return;
  let scale=clamp(.6/s.invl[1],.785,3.);
  let high=(shot?8.5:q<.6?2.6:4.37)*scale,medium=(shot?39.:q<.6?11.:20.94)*scale;
  for(let o of models)o.total=0;
  this.waveCount=0;
  for(let v of this.rings){
   if(t-v[2]<2.732&&t>=v[2])this.waveData.set(v,4*this.waveCount++);
  }
  let limit=shot?14:q<.59?5:11;
  for(let i=3;i<limit*4;i+=4)lights[i]=1e6;
  let lightCount=0;
  const post=(x,y,r,a,phase,repeat,gift=0,warm=1,sink=0)=>{
   let dx=x-eye[0],dy=y-eye[1],dist=dx*dx+dy*dy;
   if(dist>148996)return;
   if(!whole(s,x,y,r+.79)&&!(mirror&&whole(mirror,x,y,r+.79)))return;
   let height=eye[2]-.346;
   let displace=dist<5.3&&height<2.114&&height>-1.1;
   let motion=.514*t+phase;
   let xx=x+(.173*Math.cos(motion)+.032*Math.sin(2.763*motion))*repeat;
   let yy=y+(.151*Math.sin(.692*t+1.416*phase)-.048*Math.cos(3.61*motion))*repeat;
   if(displace){
    let a=xx-eye[0],b=yy-eye[1],d=Math.sqrt(a*a+b*b+.00001);
    let force=Math.max(0,1.-d/1.2)*Math.min(1.,(2.114-height)*1.79);
    xx+=a/d*force*force*.643;yy+=b/d*force*force*.643;
   }
   let D=dist+height*height;
   let o=models[D<high*high?0:D<medium*medium?1:2];
   let i=o.total++*8,b=o.buf;
   b[i]=xx;b[i+1]=yy;b[i+2]=r;b[i+3]=a+.127*Math.cos(.467*t+1.83*phase);
   b[i+4]=phase;b[i+5]=gift;b[i+6]=warm;b[i+7]=sink;
   if(dist<139.&&height<14.){
    let k=lightCount<limit?lightCount++:limit-1;
    if(lights[k*4+3]>dist){
     while(k&&lights[(k-1)*4+3]>dist){
      let j=k*4;
      lights[j]=lights[j-4];lights[j+1]=lights[j-3];lights[j+2]=lights[j-2];lights[j+3]=lights[j-1];k--;
     }
     let j=k*4;
     lights[j]=xx;lights[j+1]=yy;lights[j+2]=r*(.81+.19*warm)*(gift>.5?-1.:1.);lights[j+3]=dist;
    }
   }
  };
  for(let i=0;i<lanterns.length;i+=4){
   let fac=i<this.border*4?.419:1.;
   post(lanterns[i],lanterns[i+1],lanterns[i+2],lanterns[i+3],(i*.5992408)%twopi,fac,0,.743+.253*Math.sin(2.38*i));
  }
  // Each hand-launch advects in lake coordinates. A drifting candle cannot
  // go through even the smallest bank or pier recorded in the walking grid.
  for(let j=this.personal.length-1;j>=0;j--){
   let l=this.personal[j],age=t-l.t;
   if(age>180||age<-.001){this.personal.splice(j,1);continue}
   let dt=clamp(t-l.stamp,0,.085);l.stamp=t;
   let ax=.073*Math.cos(l.phase+age*.36)+.014,ay=.044*Math.sin(l.phase*1.32+age*.46)-.046;
   let d=Math.exp(-1.13*dt),vx=l.vx=d*l.vx+(1.-d)*ax,vy=l.vy=d*l.vy+(1.-d)*ay;
   for(let k of this.personal){
    if(k===l)continue;
    let u=l.x-k.x,v=l.y-k.y,q=u*u+v*v;
    if(q<.974){let f=.632*(.974-q)/(q+.05);vx+=f*u;vy+=f*v}
   }
   for(let m=0;m<this.nearCount*4;m+=4){
    let u=l.x-lanterns[m],v=l.y-lanterns[m+1],q=u*u+v*v;
    if(q<1.292){let f=.895*(1.292-q)/(q+.08);vx+=f*u;vy+=f*v}
   }
   let x=l.x+vx*dt,y=l.y+vy*dt;
   if(navigable(l.city,x,l.y))l.x=x;else l.vx*=-.9;
   if(navigable(l.city,l.x,y))l.y=y;else l.vy*=-.9;
   let fade=clamp(180.-age,0.,1.),birth=clamp(age*2.5,0.,1.);
   let dip=(1.-birth)**2*.387+(1.-fade)*1.2;
   post(l.x,l.y,1.239,l.phase+.073*age,l.phase,.175,1,fade,-dip);
  }
  this.lightCount=lightCount;
  for(let o of models)if(o.total){
   g.bindBuffer(g.ARRAY_BUFFER,o.live);g.bufferSubData(g.ARRAY_BUFFER,0,o.buf,0,8*o.total);
  }
 }
 bind(program){
  let g=this.g;
  program.int('footCount',this.waveCount).int('lampCount',this.lightCount);
  if(this.waveCount)g.uniform4fv(program.u['footprints[0]'],this.waveData);
  if(this.lightCount)g.uniform4fv(program.u['floaters[0]'],this.lightData);
 }
 draw(view,t){
  const g=this.g;
  this.program.camera(view,t,this.a.quality);
  for(let o of this.models)if(o.total){
   g.bindVertexArray(o.vao);g.drawArraysInstanced(g.TRIANGLES,0,o.n,o.total);
   this.a.stats.tris+=o.total*(o.n/3);this.a.stats.draws++;
  }
  g.bindVertexArray(null);
 }
}
