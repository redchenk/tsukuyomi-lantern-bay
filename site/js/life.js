import {Program,binary,vaoBuffer,loc} from './gpu.js';
import {Current} from './current.js';
import {Festival} from './festival.js';
const tau=Math.PI*2,frac=a=>a-Math.floor(a);
function sampleTrack(f,v,ptr,t){
 let {start,span,scale,n,closed,track}=f;
 let phase=frac((t*24+56-start)/span*(closed?1:.5));
 let h=closed?phase:1-Math.abs(phase*2-1);
 const x=Math.min(n-1.00001,h*(n-1));
 let i=Math.floor(x),s=x-i;
 i*=6;
 let X=track[i]+s*(track[i+6]-track[i]),Y=track[i+1]+s*(track[i+7]-track[i+1]),Z=track[i+2]+s*(track[i+8]-track[i+2]);
 let a=track[i+3]+s*(track[i+9]-track[i+3]);
 let b=track[i+4]+s*(track[i+10]-track[i+4]);
 let c=track[i+5]+s*(track[i+11]-track[i+5]);
 if(!closed){
  const z=phase<.25?phase+1:phase;
  let turn=Math.min(1,Math.max(0,(z-.46)*12.5))+Math.min(1,Math.max(0,(z-.96)*12.5));
  X+=Math.sin(tau*phase)*.33;Y+=Math.sin(tau*phase)*.74;
  c+=Math.PI*turn;b*=Math.cos(Math.PI*turn);
 }
 const ca=Math.cos(a),cb=Math.cos(b),cc=Math.cos(c),sa=Math.sin(a),sb=Math.sin(b),sc=Math.sin(c);
 v[ptr]=cc*cb*scale;v[ptr+1]=(cc*sb*sa-sc*ca)*scale;v[ptr+2]=(cc*sb*ca+sc*sa)*scale;v[ptr+3]=X;
 v[ptr+4]=sc*cb*scale;v[ptr+5]=(sc*sb*sa+cc*ca)*scale;v[ptr+6]=(sc*sb*ca-cc*sa)*scale;v[ptr+7]=Y;
 v[ptr+8]=-sb*scale;v[ptr+9]=cb*sa*scale;v[ptr+10]=cb*ca*scale;v[ptr+11]=Z;
}
function tracks(raw,offset,count,info){
 const n=info&1023,closed=!(info&1024),tracks=[];
 for(let i=0;i<count;i++){
  const [start,span,scale,phase]=new Float32Array(raw,offset,4);offset+=16;
  const packed=new Int16Array(raw,offset,n*6);offset+=n*12;
  const track=new Float32Array(n*6);
  for(let k=0;k<6;k++){
   let acc=0;
   for(let j=k;j<track.length;j+=6)track[j]=(acc+=packed[j])/(k<3?145:2400);
  }
  tracks.push({start,span,scale,phase,n,closed,track});
 }
 return {path:tracks,offset};
}
// The 12 control points of a single cherry petal. Coordinates follow its
// veins from the calyx to the cleft at the end, in the Blender mesh order.
function flowerUV(vertex,index,kind){
 const out=new Float32Array(vertex.length/2);
 if(kind===7){
   for(let i=0;i<vertex.length/4;i++){
    const k=i%21;
    if(k)out.set([[-.9,.72],[-.33,.998],[.33,.998],[.9,.72]][(k-1)%4],i*2);
   }
 }else{
   const points=[0,0,-.65,.354,-1.,.736,-.662,.964,-.29,1.,0,.904,.29,1.,.662,.964,1.,.736,.65,.354,0,.441,0,.773];
   for(let t=0;t<index.length;){
     const start=index[t],id=vertex[start*4+3];
     if(id>=384&&id<392&&t+35<index.length&&index[t+1]===start+1&&index[t+2]===start+10){
       out.set(points,2*start);t+=36;
     }else t+=3;
   }
 }
 return out;
}
export class Life{
 constructor(a){this.a=a;this.g=a.g;this.models=[]}
 async setup(){
  const {g,a}=this;
  this.festival=new Festival(a);
  this.current=new Current(a);
  const lanterns=this.current.setup();
  this.solid=new Program(g,a.src,'actorVert','actorFrag');this.points=new Program(g,a.src,'moteVert','moteFrag');
  let raw=await binary('world/life.bin',true);
  const shared=new Uint32Array(raw,0,1)[0]===0x3254464c;
  const [count,numPoints]=new Uint32Array(raw,shared?4:0,2);let offset=shared?12:8;
  for(let i=0;i<count;i++){
   const [kind,info,n,nf,instances]=new Uint32Array(raw,offset,5);offset+=20;
   const vertex=new Float32Array(raw,offset,n*4);offset+=16*n;
   const index=new Uint16Array(raw,offset,nf*3);offset=(offset+6*nf+3)&~3;
   const vao=g.createVertexArray();g.bindVertexArray(vao);
   vaoBuffer(g,vertex);vaoBuffer(g,index,true);loc(g,0,4,g.FLOAT,16,0);
   if(kind===6||kind===7){
    vaoBuffer(g,flowerUV(vertex,index,kind));loc(g,4,2,g.FLOAT,8,0);
   }
   const data=new Float32Array(instances*12);
   const dynamic=vaoBuffer(g,data,false,g.DYNAMIC_DRAW);
   for(let j=0;j<3;j++)loc(g,j+1,4,g.FLOAT,48,16*j,false,1);
   g.bindVertexArray(null);
   let path,original;
   if(kind<=3){
     const set=tracks(raw,offset,instances,info);path=set.path;offset=set.offset;
   }else if(shared&&(kind===7||kind===8||kind===10)){
     // The lower-detail meshes reuse the high-resolution trees' transforms.
     // Defer linking until all the source clusters have arrived.
   }else{
     original=new Float32Array(raw,offset,instances*12);offset+=instances*48;
   }
   this.models.push({kind,info,size:nf*3,vao,dynamic,instances,path,original,data,used:0});
  }
  if(shared)for(const a of this.models){
    if(a.kind===7)a.original=this.models.find(o=>o.kind===6&&o.info===a.info).original;
    if(a.kind===8||a.kind===10){
     a.original=new Float32Array(a.instances*12);let begin=0;
     for(const o of this.models)if(o.kind===(a.kind===8?6:9)){
      a.original.set(o.original,begin);begin+=o.original.length;
     }
     if(begin!==a.original.length)throw new Error('植物实例数量有误');
    }
  }
  if(offset+numPoints*24!==raw.byteLength)throw new Error('动态景物未完整加载');
  const points=new Float32Array((numPoints+132)*6);points.set(new Float32Array(raw,offset,numPoints*6));
  for(let i=0;i<132;i++){
   const center=[[70.407,-10.34,1.127],[69.193,-10.34,1.127],[69.,-11.103,1.478]][i%3];
   points.set([...center,.046,0,31],(numPoints+i)*6);
  }
  this.pointCount=points.length/6;this.pointVao=g.createVertexArray();g.bindVertexArray(this.pointVao);
  vaoBuffer(g,points);loc(g,0,4,g.FLOAT,24,0);loc(g,1,2,g.FLOAT,24,16);g.bindVertexArray(null);
  this.solid.finish();this.points.finish();await lanterns;this.ready=true;
 }
 update(t,s,mirror){
  if(!this.ready)return;
  const g=this.g,q=this.a.quality,ex=s.eye[0],ey=s.eye[1],ez=s.eye[2];
  this.current.update(t,s,mirror);
  const near=this.a.capture?4.16:2.54*q,med=this.a.capture?38:19*q;
  // Conservative sphere/frustum test. It includes the reflected field of view.
  const see=(p,x,y,z,r)=>{
    for(let i=0;i<5;i++){
     const a=p[i];if(a[0]*x+a[1]*y+a[2]*z+a[3]<-r)return false;
    }
    return true;
  };
  const visible=(x,y,z,r)=>see(s.planes,x,y,z,r)||mirror&&see(mirror.planes,x,y,z,r);
  for(let b of this.models){
   const {kind:k,instances,path,original:src,data,dynamic}=b;
   let n=0;
   if(path){
    for(let i=0;i<instances;i++){
     let pt=n*12;sampleTrack(path[i],data,pt,t);
     let x=data[pt+3]-ex,y=data[pt+7]-ey,z=data[pt+11]-ez;
     if(x*x+y*y+z*z>(k===3?23500:130000))continue;
     if(!visible(data[pt+3],data[pt+7],data[pt+11],path[i].scale*5.2))continue;
     n++;
    }
   }else for(let i=0;i<instances;i++){
    const a=i*12;
    let x=src[a+3]-ex,y=src[a+7]-ey,z=src[a+11]-ez,dd=x*x+y*y+z*z;
    if(k===4&&dd>2500||k===5&&dd>185*185)continue;
    if(k>=6&&k<=8){
     if(dd>19000)continue;
     let level=dd<near*near?6:dd<med*med?7:8;
     if(level!==k)continue;
    }
    if(k>=9&&((dd<(this.a.capture?280:190*q)**2)!==(k===9)))continue;
    if(!visible(src[a+3],src[a+7],src[a+11],k===4?16:k===5?3:k<9?.94:30))continue;
    const pt=n*12;
    for(let j=0;j<12;j++)data[pt+j]=src[a+j];n++;
   }
   b.used=n;
   if(n){g.bindBuffer(g.ARRAY_BUFFER,dynamic);g.bufferSubData(g.ARRAY_BUFFER,0,data,0,n*12);}
  }
 }
 draw(s,t,a){
  if(!this.ready)return;
  const g=this.g;
  const p=this.solid.camera(s,t,a.quality).tex('palette',0,a.palette).tex('materials',1,a.scans,g.TEXTURE_2D_ARRAY)
     .tex('gardenLight',2,a.fogGrid,g.TEXTURE_3D);
  for(let b of this.models){
   if(!b.used)continue;
   if(s.mirror&&(b.kind===4||b.kind===6))continue;
   p.int('kind',b.kind).set('zone',b.info);
   g.bindVertexArray(b.vao);
   g.drawElementsInstanced(g.TRIANGLES,b.size,g.UNSIGNED_SHORT,0,b.used);
   a.stats.tris+=b.size*b.used/3;a.stats.draws++;
  }
  const pt=this.points.camera(s,t,a.quality).tex('palette',0,a.palette);
  g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE);g.depthMask(false);
  g.bindVertexArray(this.pointVao);g.drawArrays(g.POINTS,0,this.pointCount);
  g.bindVertexArray(null);
  if(this.festival.running)this.festival.draw(s,t,a);
  g.depthMask(true);g.disable(g.BLEND);
 }
}
