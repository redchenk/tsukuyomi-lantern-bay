import {texture,bitmap,clamp} from './gpu.js';
// The projection lives entirely in the 3D auditorium. It never controls the
// viewer's camera. Media decoding and the soundtrack cease on departure.
export class Cinema{
 constructor(g){
  this.g=g;this.image=texture(g);this.near=false;this.dirty=false;this.focus=0;
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([25,43,64,255]));
  this.poster();
  document.addEventListener('visibilitychange',()=>{if(document.hidden)this.hold()});
 }
 async poster(){
  try{
   let picture=await bitmap('media/arrival.webp');
   if(!this.framed)this.upload(picture);
   picture.close();
  }catch{}
 }
 upload(src){
  let g=this.g;
  g.bindTexture(g.TEXTURE_2D,this.image);
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,src);
  g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
 }
 load(){
  const v=this.video=document.createElement('video');
  v.muted=true;v.defaultMuted=true;v.playsInline=true;v.loop=true;v.preload='auto';
  v.src='media/reel.mp4';
  const ask=()=>{this.dirty=true;v.requestVideoFrameCallback?.(ask)};
  ask();
  v.addEventListener('error',()=>{this.failed=true;this.focus=0});
 }
 hold(){
  if(this.video&&!this.video.paused)this.video.pause();
  this.near=false;
 }
 tick(p,audio,paused){
  const [x,y,z]=p;
  let dist=Math.hypot(x-11.8,y-159.8,z-7.51);
  if(dist<12&&z<12.5&&!this.video)this.load();
  let v=this.video;
  if(!v||this.failed)return;
  let inside=clamp((x-7.45)*.87,0,1)*clamp((15.88-x)*2,0,1)*clamp((4.08-Math.abs(y-159.8))*1.22,0,1)*clamp((2.02-Math.abs(z-7.7))*2.25,0,1);
  const approach=x>5.65&&x<16.25&&Math.abs(y-159.8)<4.63&&z<10&&z>5.3;
  if(!approach||paused){this.hold();inside=0}
  else if(!this.near){
   this.near=true;
   if(!this.nextTry||performance.now()>this.nextTry){
    v.play().catch(()=>{
     this.near=false;
     if(!v.muted)v.muted=true;
     this.nextTry=performance.now()+720;
    });
   }else this.near=false;
  }
  this.focus=inside;
  if(!audio.on||!audio.data){v.muted=true;this.last=undefined;return}
  if(!this.audible&&inside>.0){
   this.source=audio.ctx.createMediaElementSource(v);
   this.audible=audio.gain(0,audio.master);this.source.connect(this.audible);
   v.muted=false;
  }
  if(this.audible){
   if(v.muted&&inside>0)v.muted=false;
   const level=inside*Number(v.readyState>=2&&!v.paused);
   if(level===this.last&&audio.volume===this.lastVolume)return;
   this.last=level;this.lastVolume=audio.volume;
   audio.score.gain.setTargetAtTime(audio.volume*(1.-level*.97),audio.ctx.currentTime,.33);
   this.audible.gain.setTargetAtTime(audio.volume*level*.943,audio.ctx.currentTime,.27);
  }
 }
 draw(){
  const v=this.video;if(!v||v.paused||this.failed||v.readyState<2)return;
  if(v.requestVideoFrameCallback?!this.dirty:this.prev===v.currentTime)return;
  this.dirty=false;this.prev=v.currentTime;
  try{this.upload(v);this.framed=true}catch{this.failed=true;this.hold()}
 }
}
