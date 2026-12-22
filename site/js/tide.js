import {Program,Target,view,binary,texture,tex2,vaoBuffer,loc,drawScreen,clamp} from './gpu.js';
// One continuous surface. Negative Z shares its unit scale, horizontal origin,
// scene clock, colliders and neighbouring buildings with the upper bay.
const axes=[
 {F:[0,0,1],R:[1,0,0],U:[0,1,0]},
 {F:[0,1,0],R:[1,0,0],U:[0,0,1]},
 {F:[1,0,0],R:[0,-1,0],U:[0,0,1]},
 {F:[0,-1,0],R:[-1,0,0],U:[0,0,1]},
 {F:[-1,0,0],R:[0,1,0],U:[0,0,1]},
];
const gridMesh=(g,w,h)=>{
 const va=g.createVertexArray();g.bindVertexArray(va);
 const index=new Uint16Array(w*h*6);
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++){
  let j=y*(w+1)+x;
  index[k++]=j;index[k++]=j+1;index[k++]=j+w+1;
  index[k++]=j+w+1;index[k++]=j+1;index[k++]=j+w+2;
 }
 vaoBuffer(g,index,true);g.bindVertexArray(null);
 return {va,n:index.length,type:g.UNSIGNED_SHORT};
};
export class Waterway{
 constructor(a){
  const g=this.g=a.g;this.a=a;this.page=[];this.timer=0;
  this.sea=new Program(g,a.src,'bedVert','bedFrag',a.src.tideMaterial);
  this.dome=new Program(g,a.src,'fsTri','ceilingFrag',a.src.tideMaterial);
  this.drops=new Program(g,a.src,'dropletVert','dropletFrag',a.src.tideMaterial);
  this.plain=gridMesh(g,144,144);this.boulder=gridMesh(g,12,8);
  this.wrack=gridMesh(g,2,9);this.shoal=gridMesh(g,9,7);
  this.va=g.createVertexArray();
 }
 async setup(){
  const g=this.g,data=await binary('world/tide.bin',true);
  const count=1536*1728;
  this.cover=tex2(g,1536,1728,g.RGB8,g.RGB,g.UNSIGNED_BYTE,new Uint8Array(data,0,count*3),g.LINEAR);
  let at=count*3;
  this.hull=new Uint8Array(data,at,count/2).slice();at+=count/2;
  for(let j=0;j<4;j++){
   const [len,n]=new Uint32Array(data,at,2);
   const shift=new Float32Array(data,at+8,3).slice(),unit=new Float32Array(data,at+20,3).slice();
   at+=32;
   const va=g.createVertexArray();g.bindVertexArray(va);
   const pts=new Int16Array(data,at,len*4);at+=pts.byteLength;
   const tris=len<=65535?new Uint16Array(data,at,n):new Uint32Array(data,at,n);at+=tris.byteLength;
   vaoBuffer(g,pts);vaoBuffer(g,tris,true);loc(g,0,4,g.SHORT,8,0,true);
   g.bindVertexArray(null);this.page.push({va,n,type:tris instanceof Uint16Array?g.UNSIGNED_SHORT:g.UNSIGNED_INT,shift,unit});
  }
  if(at!==data.byteLength)throw Error('水道数据不完整');
  this.sea.finish();this.dome.finish();this.drops.finish();this.ready=true;
 }
 resize(){
  if(this.refracted)this.refracted.destroy();
  this.refracted=null;
 }
 auxiliary(s){
  const a=this.a,g=this.g;
  if(!this.refracted){
   let scale=a.capture?.67:a.quality>.78?.46:.34;
   this.refracted=new Target(g,Math.ceil(s.w*scale),Math.ceil(s.h*scale),a.fmt,true);
  }
  return this.refracted;
 }
 // Live upper hemisphere seen through Snell's window. Each face uses the
 // current horizontal position and real geometry, including the animated fish.
 overhead(s,t){
  const a=this.a,g=this.g;
  let edge=a.capture?1024:a.small?272:a.quality>.8?568:390;
  let all=this.rebuild||!this.upper||this.upper.w!==edge*3||a.capture&&a.acc===0;
  if(!this.upper||this.upper.w!==edge*3){
   if(this.upper)this.upper.destroy();
   this.upper=new Target(g,edge*3,edge*2,a.fmt,true);this.timer=0;
  }
  this.rebuild=false;
  let nadir=s.F[2]+s.invl[1]*Math.sqrt(1.-s.F[2]**2);
  const n=all?5:a.capture||nadir<.45?0:a.small?1:2;
  this.upper.bind();g.enable(g.SCISSOR_TEST);
  for(let i=0;i<n;i++){
   const slot=all?i:this.timer++%5;
   const x=slot%3*edge,y=(slot/3|0)*edge;
   g.viewport(x,y,edge,edge);g.scissor(x,y,edge,edge);
   let rel=view({p:[s.eye[0],s.eye[1],s.eye[2]*.66],basis:axes[slot],fov:90.5},edge,edge);
   rel.mirror=true;rel.upper=true;
   if(a.life)a.life.update(t,rel,null);
   a.color(rel,t);
  }
  g.disable(g.SCISSOR_TEST);
 }
 paint(s,t,submerged,mirroring=false){
  const a=this.a,g=this.g;
  g.enable(g.DEPTH_TEST);g.depthMask(true);g.depthFunc(g.LEQUAL);g.disable(g.BLEND);g.disable(g.CULL_FACE);
  g.clearColor(.003,.032,.06,1.);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  const q=a.quality;
  const d=Math.hypot(s.eye[0]-66.4,s.eye[1]+24.68);
  const p=this.sea.camera(s,t,q).tex('scans',0,a.scans,g.TEXTURE_2D_ARRAY).tex('occlusion',1,this.cover).int('inside',submerged?1:mirroring?2:0);
  const draw=(mesh,kind,copies=1)=>{
   g.bindVertexArray(mesh.va);p.int('model',kind);
   if(mesh.shift)p.set('shift',mesh.shift).set('stepS',mesh.unit);
   g.drawElementsInstanced(g.TRIANGLES,mesh.n,mesh.type,0,copies);
   a.stats.tris+=mesh.n*copies/3;a.stats.draws++;
  };
  draw(this.page[3],0);
  if(d<43){
   draw(this.page[0],0);draw(this.page[1],0);
   if(d<13&&submerged)draw(this.page[2],0);
  }
  g.vertexAttribI4i(0,0,0,0,0);
  draw(this.plain,1);
  if(submerged||s.eye[2]<5&&q>.74){
   draw(this.boulder,2,26*26);draw(this.wrack,3,28*28*(submerged?4:2));draw(this.shoal,4,220);
  }
  if(submerged){
   this.dome.camera(s,t,q).tex('occlusion',1,this.cover).tex('outside',2,this.upper.rgb).tex('lunar',3,a.skymap).tex('internal',4,a.reflection.rgb);
   drawScreen(g);
   this.drops.camera(s,t,q);
   g.bindVertexArray(this.va);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.depthMask(false);
   g.drawArrays(g.POINTS,0,q<.53?1850:3960);
   g.depthMask(true);
  }
  g.bindVertexArray(null);g.disable(g.DEPTH_TEST);g.disable(g.BLEND);
 }
 above(s,t){
  this.rebuild=true;
  let canSee=s.F[2]-s.invl[1]*Math.sqrt(Math.max(0,1.-s.F[2]**2))<.01;
  this.active=canSee&&s.eye[2]<8.25&&this.a.quality>.4;
  if(!this.active)return;
  this.auxiliary(s).bind();
  this.paint(s,t,false);
 }
 underneath(s,t,rm){
  this.a.reflection.bind();this.paint(rm,t,false,true);
  this.overhead(s,t);
  this.a.scene.bind();this.paint(s,t,true);
 }
}
