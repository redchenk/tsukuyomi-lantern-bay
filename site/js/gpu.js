// WebGL 2 · Linear light renderer. The only sky texture is the unoccupied sky
// from the Blender file. Everything below it is drawn from world geometry.
export const radians=Math.PI/180;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const unit=v=>{let n=Math.hypot(...v)||1;return v.map(x=>x/n)};
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const mix=(a,b,t)=>a+(b-a)*t;
export const NEAR=.052,FAR=1190;
import {readAsset} from './stream.js';
import {restoreBytes} from './codec.js';
export async function binary(url,gz=false){
 const raw=await readAsset(url);
 if(!gz)return raw;
 const inflated=await new Response(new Response(raw).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 return restoreBytes(inflated);
}
export const getText=async u=>new TextDecoder().decode(await readAsset(u));
export async function bitmap(u){
 const blob=new Blob([await readAsset(u)],{type:'image/webp'});
 return createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
}
export function axes(cam){
 if(cam.basis)return cam.basis;
 const y=cam.yaw*radians,p=cam.pitch*radians,roll=(cam.roll||0)*radians;
 const c=Math.cos(y),s=Math.sin(y),cp=Math.cos(p);
 const F=[s*cp,c*cp,Math.sin(p)];
 let R=[c,-s,0],U=cross(R,F);
 if(roll){R=R.map((v,i)=>Math.cos(roll)*v+Math.sin(roll)*U[i]);U=cross(R,F)}
 return {R,U,F};
}
export function view(cam,w,h,mirror=false,jitter=[0,0]){
 let {R,U,F}=axes(cam);
 let eye=[...cam.p];
 if(mirror){eye[2]*=-1;R=[R[0],R[1],-R[2]];U=[U[0],U[1],-U[2]];F=[F[0],F[1],-F[2]];}
 const t=Math.tan(cam.fov*radians*.5),invLens=[t*(cam.aspect||w/h),t];
 const a=(FAR+NEAR)/(FAR-NEAR),b=2*NEAR*FAR/(FAR-NEAR);
 const cols=[R.map((v,i)=>v/invLens[0]+F[i]*jitter[0]),U.map((v,i)=>v/t+F[i]*jitter[1]),F.map(v=>v*a),F];
 const VP=new Float32Array(16);
 for(let r=0;r<4;r++){
  for(let i=0;i<3;i++)VP[i*4+r]=cols[r][i];
  VP[12+r]=-dot(cols[r],eye)-(r===2?b:0);
 }
 let planes=[];
 for(let i=0;i<3;i++)for(let sign of [-1,1]){
  let n=[0,1,2].map(j=>VP[j*4+3]+sign*VP[j*4+i]);
  planes.push([...n,VP[15]+sign*VP[12+i],n[0]>0,n[1]>0,n[2]>0]);
 }
 return {VP,eye,R,U,F,invl:invLens,planes,w,h,jitter,mirror};
}
export function visible(view,min,max){
 for(let [a,b,c,d,x,y,z] of view.planes){
  if(a*(x?max:min)[0]+b*(y?max:min)[1]+c*(z?max:min)[2]+d<-.11)return false;
 }
 return true;
}
export function distance2(p,a,b){
 const x=Math.max(0,a[0]-p[0],p[0]-b[0]),y=Math.max(0,a[1]-p[1],p[1]-b[1]),z=Math.max(0,a[2]-p[2],p[2]-b[2]);
 return x*x+y*y+z*z;
}
export function sources(text){
 let parts=text.replaceAll('\r','').split(/\/\/ -- (\w+)\n/);
 let groups={};for(let i=1;i<parts.length;i+=2)groups[parts[i]]=parts[i+1];
 return groups;
}
export class Program{
 constructor(g,src,v,f,defs=''){
  this.g=g;let p=this.p=g.createProgram();this.name=f;
  const make=(id,kind)=>{
   if(!src[id])throw Error('未找到着色器 '+id);
   let s=g.createShader(kind);g.shaderSource(s,src.header+defs+'\n'+src[id]);g.compileShader(s);
   g.attachShader(p,s);return s;
  };
  const a=make(v,g.VERTEX_SHADER),b=make(f,g.FRAGMENT_SHADER);g.linkProgram(p);
  this.finish=()=>{
   if(!g.getProgramParameter(p,g.LINK_STATUS)){
    throw Error(v+' · '+f+'\n'+g.getShaderInfoLog(a)+'\n'+g.getShaderInfoLog(b)+'\n'+g.getProgramInfoLog(p));
   }
   g.deleteShader(a);g.deleteShader(b);
   let n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);
   this.u={};
   for(let i=0;i<n;i++){
    const info=g.getActiveUniform(p,i);this.u[info.name]=g.getUniformLocation(p,info.name);
   }
  };
 }
 use(){this.g.useProgram(this.p);return this}
 set(k,v){
  let l=this.u[k];if(l==null)return this;let g=this.g;
  if(typeof v==='number')g.uniform1f(l,v);
  else if(v.length===2)g.uniform2fv(l,v);
  else if(v.length===3)g.uniform3fv(l,v);
  else if(v.length===4)g.uniform4fv(l,v);
  else if(v.length===16)g.uniformMatrix4fv(l,false,v);
  return this;
 }
 int(k,v){if(this.u[k]!=null)this.g.uniform1i(this.u[k],v);return this}
 tex(k,i,t,target=this.g.TEXTURE_2D){
  if(this.u[k]!=null){let g=this.g;g.activeTexture(g.TEXTURE0+i);g.bindTexture(target,t);g.uniform1i(this.u[k],i);}
  return this;
 }
 camera(s,t,q){
  return this.use().set('lightBlend',this.g.skyBlend).tex('akane',12,this.g.skyMaps[0]).tex('asagi',13,this.g.skyMaps[1]).set('VP',s.VP).set('eye',s.eye).set('R',s.R).set('U',s.U).set('F',s.F).set('res',[s.w,s.h]).set('jitter',s.jitter).set('invLens',s.invl)
   .set('time',t).set('quality',q).int('mirror',Number(s.mirror)).set('nearZ',NEAR).set('farZ',FAR);
 }
}
export function texture(g,type=g.TEXTURE_2D,filter=g.LINEAR,wrap=g.CLAMP_TO_EDGE){
 const o=g.createTexture();g.bindTexture(type,o);
 g.texParameteri(type,g.TEXTURE_MAG_FILTER,filter);
 g.texParameteri(type,g.TEXTURE_MIN_FILTER,filter);
 for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T,g.TEXTURE_WRAP_R])g.texParameteri(type,k,wrap);
 return o;
}
export function tex2(g,w,h,fmt,external,dataType,data,filter=g.LINEAR){
 const t=texture(g,g.TEXTURE_2D,filter);
 g.texImage2D(g.TEXTURE_2D,0,fmt,w,h,0,external,dataType,data);return t;
}
export function dataTex(g,src){return tex2(g,3,src.byteLength/48,g.RGBA32F,g.RGBA,g.FLOAT,new Float32Array(src),g.NEAREST)}
export class Target{
 constructor(g,w,h,format,depth=false,mrt=false){
  this.w=w;this.h=h;this.g=g;
  this.fbo=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);
  const attach=(slot,fmt,base=g.RGBA,type=g.UNSIGNED_BYTE,filter=g.LINEAR)=>{
   const t=tex2(g,w,h,fmt,base,type,null,filter);
   g.framebufferTexture2D(g.FRAMEBUFFER,slot,g.TEXTURE_2D,t,0);return t;
  };
  this.rgb=attach(g.COLOR_ATTACHMENT0,format,g.RGBA,format===g.RGBA16F?g.HALF_FLOAT:g.UNSIGNED_BYTE);
  if(mrt){
   this.meta=attach(g.COLOR_ATTACHMENT1,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,g.NEAREST);
   g.drawBuffers([g.COLOR_ATTACHMENT0,g.COLOR_ATTACHMENT1]);
  }
  if(depth)this.z=attach(g.DEPTH_ATTACHMENT,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,g.NEAREST);
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('显存不足，无法建立渲染缓冲。');
  g.bindFramebuffer(g.FRAMEBUFFER,null);
 }
 bind(){const g=this.g;g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);g.viewport(0,0,this.w,this.h)}
 destroy(){const g=this.g;for(let k of [this.rgb,this.meta,this.z])if(k)g.deleteTexture(k);g.deleteFramebuffer(this.fbo);}
}
export const drawScreen=g=>{g.bindVertexArray(null);g.drawArrays(g.TRIANGLES,0,3)};
export function vaoBuffer(g,b,idx=false,usage=g.STATIC_DRAW){
 let o=g.createBuffer(),target=idx?g.ELEMENT_ARRAY_BUFFER:g.ARRAY_BUFFER;
 g.bindBuffer(target,o);g.bufferData(target,b,usage);return o;
}
export function loc(g,n,size,type,stride,offset,integer=false,divisor=0){
 g.enableVertexAttribArray(n);
 if(integer)g.vertexAttribIPointer(n,size,type,stride,offset);
 else g.vertexAttribPointer(n,size,type,false,stride,offset);
 if(divisor)g.vertexAttribDivisor(n,divisor);
}
