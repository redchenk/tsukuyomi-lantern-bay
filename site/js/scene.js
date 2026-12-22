import {Program,Target,view,axes,NEAR,FAR,visible,sources,binary,getText,tex2,dataTex,texture,bitmap,drawScreen,loc,vaoBuffer,distance2,clamp} from './gpu.js';
import {readAsset} from './stream.js';
import {Cinema} from './cinema.js';
import {Waterway} from './tide.js';
const materialNames=['japanese_cedar_planks','rock_3','mossy_rock','rough_plaster_broken','washi','doorPaper','candlePaper','reedPaper','washiPaper'];
import {priority,tileCount} from './paging.js';
export const districts=priority([0,0]).map(x=>x[0]).filter(x=>x.startsWith('main-')).map(k=>k.slice(5));
export {priority};
class Page{
 constructor(g,packet){
  this.g=g;Object.assign(this,{name:packet.name,chunks:packet.chunks});
  this.vao=g.createVertexArray();g.bindVertexArray(this.vao);
  this.vb=vaoBuffer(g,packet.verts);this.ib=vaoBuffer(g,packet.indices,true);
  loc(g,0,4,g.UNSIGNED_SHORT,12,0,true);loc(g,1,2,g.UNSIGNED_SHORT,12,8,true);
  this.nb=vaoBuffer(g,packet.shade);loc(g,2,2,g.UNSIGNED_BYTE,2,0);
  g.bindVertexArray(null);
  this.irr=tex2(g,packet.width,packet.height,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,packet.atlas);
  this.solar=tex2(g,packet.width,packet.height,g.RG8,g.RG,g.UNSIGNED_BYTE,packet.day);
  this.cost=packet.verts.byteLength+packet.shade.byteLength+packet.indices.byteLength+packet.atlas.byteLength+packet.day.byteLength;
  for(let c of this.chunks){
   c.page=this;
   if(c.kind===6||c.kind===7){
    c.garden=c.min[1]>0;
    if(c.kind===6)c.min[0]-=1.51;else c.max[0]+=1.51;
   }
  }
 }
 release(){
  const g=this.g;g.deleteVertexArray(this.vao);g.deleteTexture(this.irr);g.deleteTexture(this.solar);
  g.deleteBuffer(this.vb);g.deleteBuffer(this.ib);g.deleteBuffer(this.nb);
 }
}
const halton=(i,b)=>{let a=0,d=1;while(i>0){d/=b;a+=d*(i%b);i=Math.floor(i/b)}return a;};
// Resolve four simultaneous coverage samples, with a single shading
// evaluation. Every frame uses the same subpixel pattern, including while
// orbiting a rail, looking into a room or watching the sea.
class Coverage {
 static samples(g,format){
  const counts=[format,g.RGBA8,g.DEPTH_COMPONENT24].map(f=>g.getInternalformatParameter(g.RENDERBUFFER,f,g.SAMPLES));
  return [4,2].find(n=>counts.every(c=>c&&c.includes(n)))||0;
 }
 constructor(g,w,h,format,samples){
  this.g=g;this.w=w;this.h=h;this.samples=samples;this.slots=[];
  this.fbo=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);
  for(let [slot,fmt]of [[g.COLOR_ATTACHMENT0,format],[g.COLOR_ATTACHMENT1,g.RGBA8],[g.DEPTH_ATTACHMENT,g.DEPTH_COMPONENT24]]){
   let r=g.createRenderbuffer();this.slots.push(r);g.bindRenderbuffer(g.RENDERBUFFER,r);
   g.renderbufferStorageMultisample(g.RENDERBUFFER,samples,fmt,w,h);
   g.framebufferRenderbuffer(g.FRAMEBUFFER,slot,g.RENDERBUFFER,r);
  }
  g.drawBuffers([g.COLOR_ATTACHMENT0,g.COLOR_ATTACHMENT1]);
  this.complete=g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE;
  g.bindRenderbuffer(g.RENDERBUFFER,null);g.bindFramebuffer(g.FRAMEBUFFER,null);
 }
 bind(){const g=this.g;g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);g.viewport(0,0,this.w,this.h)}
 resolve(to){
  let {g,w,h}=this;
  g.bindFramebuffer(g.READ_FRAMEBUFFER,this.fbo);g.bindFramebuffer(g.DRAW_FRAMEBUFFER,to.fbo);
  g.readBuffer(g.COLOR_ATTACHMENT0);g.drawBuffers([g.COLOR_ATTACHMENT0,g.NONE]);
  g.blitFramebuffer(0,0,w,h,0,0,w,h,g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT,g.NEAREST);
  g.readBuffer(g.COLOR_ATTACHMENT1);g.drawBuffers([g.NONE,g.COLOR_ATTACHMENT1]);
  g.blitFramebuffer(0,0,w,h,0,0,w,h,g.COLOR_BUFFER_BIT,g.NEAREST);
  g.drawBuffers([g.COLOR_ATTACHMENT0,g.COLOR_ATTACHMENT1]);
  // Leave resolve outputs live until the hardware has completed the copies.
  g.bindFramebuffer(g.FRAMEBUFFER,to.fbo);
 }
 destroy(){
  const g=this.g;
  for(let v of this.slots)g.deleteRenderbuffer(v);g.deleteFramebuffer(this.fbo);
 }
}
export class Harbor{
 constructor(canvas){
  this.canvas=canvas;
  const g=this.g=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
  if(!g)throw Error('浏览器没有开启 WebGL 2 图形加速。');
  this.ext=g.getExtension('EXT_color_buffer_float')||g.getExtension('EXT_color_buffer_half_float');
  this.fmt=this.ext?g.RGBA16F:g.RGBA8;
  this.recent=new Map();this.recentBytes=0;this.pageCount=tileCount;this.pages=new Map();this.loading=new Map();this.queue=[];
  this.frame=0;this.quality=.9;this.exposure=-.32;this.bloom=.96;this.door=0;this.gardenDoor=1;this.fog=1;this.memory=0;
  this.targets=[];this.small=matchMedia('(pointer: coarse)').matches||g.getParameter(g.MAX_TEXTURE_SIZE)<8192;
  this.samples=(this.small||!this.ext||(navigator.deviceMemory||8)<=4)?0:Coverage.samples(g,this.fmt);
  this.stats={};this.acc=0;this.daylight=[0,0];this.fStop=0;this.focus=9.2;
  for(let i=0;i<(this.small?1:2);i++){
   const slot={job:null,failures:0};
   this.queue.push(slot);this.decoder(slot);
  }
 }
 decoder(q){
  const worker=q.worker=new Worker(new URL('./decode.js',import.meta.url));
  worker.onmessage=({data})=>{
   const job=q.job;
   if(!job||q.worker!==worker)return;
   q.job=null;
   this.loading.delete(job.name);
   try{
    if(data.error)throw Error(data.name+' '+data.error);
    if(data.name!==job.name)throw Error('地形编号不符');
    const page=new Page(this.g,data);
    this.pages.set(page.name,page);this.memory+=page.cost;
    this.cacheTile(job);
    job.resolve();
   }catch(e){job.reject(e)}
   this.pump();
  };
  worker.onmessageerror=worker.onerror=e=>{
   if(q.worker!==worker)return;
   e.preventDefault();
   const job=q.job;
   if(job){q.job=null;job.started=false}
   worker.terminate();q.worker=null;
   if(++q.failures<3){
    q.reboot=true;
    setTimeout(()=>{q.reboot=false;this.decoder(q);this.pump()},q.failures*650);
   }
   this.pump();
  };
 }
 pump(){
  const jobs=[...this.loading.values()];
  if(!this.queue.some(q=>q.worker||q.reboot)){
   for(const j of jobs)j.reject(Error('未能启动地形处理线程'));
   this.loading.clear();return;
  }
  for(let q of this.queue){
   if(q.job||!q.worker)continue;
   const job=jobs.find(v=>!v.started&&v.packed);if(!job)break;
   job.started=true;q.job=job;
   // Keep the original only until the worker answers. It can be passed
   // back to a replacement worker without a second network request.
   const packed=job.packed.slice(0);
   q.worker.postMessage({name:job.name,packed},[packed]);
  }
  let room=(this.small?3:5)-jobs.filter(j=>j.fetching).length;
  for(const job of jobs){
   if(room<=0)break;
   if(job.fetching||job.packed)continue;
   job.fetching=true;room--;
   readAsset('world/'+job.name+'.tky').then(data=>{
    job.fetching=false;job.packed=data;this.pump();
   },error=>{
    this.loading.delete(job.name);job.reject(error);this.pump();
   });
  }
 }
 // Keep a small compressed trail, enough to reverse a walk on a train
 // or unreliable connection without holding the original GPU buffers.
 cacheTile({name,packed}){
  if(!this.small||name==='bay'||location.protocol==='file:')return;
  if(this.recent.has(name)){
    this.recentBytes-=this.recent.get(name).byteLength;this.recent.delete(name);
  }
  this.recent.set(name,packed);this.recentBytes+=packed.byteLength;
  while(this.recentBytes>23e6){
   const key=this.recent.keys().next().value;
   this.recentBytes-=this.recent.get(key).byteLength;this.recent.delete(key);
  }
 }
 page(name){
  if(this.pages.has(name))return Promise.resolve();
  if(this.loading.has(name))return this.loading.get(name).promise;
  const job={name,packed:this.recent.get(name)};job.promise=new Promise((res,rej)=>{job.resolve=res;job.reject=rej;});
  this.loading.set(name,job);this.pump();return job.promise;
 }
 async reflections(){
  const [image,buffer]=await Promise.all([bitmap('media/glints.webp'),binary('world/probe.bin',true)]);
  const g=this.g,arr=g.TEXTURE_2D_ARRAY,vol=g.TEXTURE_3D;
  if(image.width!==2048||image.height!==3840||buffer.byteLength!==1163520){image.close();return}
  const field=texture(g,vol,g.NEAREST);
  g.texImage3D(vol,0,g.RGBA8UI,120,180,12,0,g.RGBA_INTEGER,g.UNSIGNED_BYTE,new Uint8Array(buffer,3840,1036800));
  const info=tex2(g,240,1,g.RGBA32F,g.RGBA,g.FLOAT,new Float32Array(buffer,0,960),g.NEAREST);
  const range=texture(g,arr);
  g.texParameteri(arr,g.TEXTURE_WRAP_S,g.REPEAT);
  g.texImage3D(arr,0,g.R8,32,16,240,0,g.RED,g.UNSIGNED_BYTE,new Uint8Array(buffer,1040640));
  const rgb=texture(g,arr);
  g.texParameteri(arr,g.TEXTURE_WRAP_S,g.REPEAT);
  const w=this.small?128:256,h=w>>1;
  const c=document.createElement('canvas');c.width=w*8;c.height=h*30;
  const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true});
  ctx.drawImage(image,0,0,c.width,c.height);image.close();
  g.texStorage3D(arr,Math.log2(w)+1,g.RGBA8,w,h,240);
  for(let x=0;x<8;x++){
   const line=ctx.getImageData(x*w,0,w,h*30).data;
   g.texSubImage3D(arr,0,0,0,x*30,w,h,30,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(line.buffer));
  }
  c.width=c.height=1;g.generateMipmap(arr);g.texParameteri(arr,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  this.bounce={rgb,info,range,field};this.glints=1;
 }
 async setup(step=()=>{}){
  const g=this.g;
  const start=this.page('bay');
  const reflection=this.reflections().catch(e=>console.warn('材质反射暂不可用',e));
  const fetchLights=Promise.all([binary('world/palette.bin'),binary('world/lights.bin'),binary('world/clusters.bin',true),binary('world/grade.bin'),g.getParameter(g.MAX_3D_TEXTURE_SIZE)>=352?binary('world/vapor.bin',true).catch(()=>null):null,binary('world/eaves.bin',true)]);
  const prints=bitmap('media/print.webp');
  const cloudMaps=Promise.all(['akane','asagi'].map(name=>bitmap('media/'+name+'.webp')));
  const sky=bitmap('media/'+(this.small?'evening':'lunar')+'.webp');
  const textures=Promise.all(materialNames.map(n=>bitmap('media/'+n+'.webp')));
  const src=this.src=sources((await Promise.all(['harbor','estuary'].map(n=>getText('shaders/'+n+'.glsl')))).join('\n'));
  this.cinema=new Cinema(g);
  this.tide=new Waterway(this);
  const loadingTide=this.tide.setup();
  const shaders=this.shaders={};
  for(const [name,v] of Object.entries({staticFrag:'staticVert',sky:'fsTri',ocean:'oceanVert',effects:'fsTri',measure:'fsTri',preview:'fsTri',resolve:'fsTri',filter:'fsTri',print:'fsTri'}))shaders[name]=new Program(g,src,v,name);
  const [mat,lights,cells,grade,vapor,houses]=await fetchLights;step(.25);
  this.houses=tex2(g,256,256,g.RGBA32F,g.RGBA,g.FLOAT,new Float32Array(houses),g.NEAREST);
  this.fogGrid=texture(g,g.TEXTURE_3D);
  if(vapor){
   g.texImage3D(g.TEXTURE_3D,0,g.RGBA8,240,352,42,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(vapor));
  }else{this.fog=0;g.texImage3D(g.TEXTURE_3D,0,g.RGBA8,1,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4))}
  this.palette=dataTex(g,mat);this.lights=dataTex(g,lights);
  this.clusters=texture(g,g.TEXTURE_3D,g.NEAREST);g.texImage3D(g.TEXTURE_3D,0,g.RGBA16UI,180,90,8,0,g.RGBA_INTEGER,g.UNSIGNED_SHORT,new Uint16Array(cells));
  this.grade=texture(g,g.TEXTURE_3D);g.texImage3D(g.TEXTURE_3D,0,g.RGBA8,49,49,49,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(grade));
  const img=await sky;
  this.skymap=texture(g);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.REPEAT);
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,img);img.close();step(.48);
  g.skyMaps=(await cloudMaps).map(im=>{
   let source=im;
   if(this.small||im.width>g.getParameter(g.MAX_TEXTURE_SIZE)){
    let c=document.createElement('canvas');c.width=2560;c.height=960;
    c.getContext('2d').drawImage(im,0,0,2560,960);source=c;
   }
   let out=texture(g);g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,source);
   im.close();return out;
  });
  const engrave=await prints;
  this.ink=texture(g);g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,engrave);
  engrave.close();g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  const items=await textures;
  const arr=g.TEXTURE_2D_ARRAY;
  this.scans=texture(g,arr,g.LINEAR,g.REPEAT);
  g.texStorage3D(arr,11,g.RGBA8,1024,1024,items.length);
  for(let j=0;j<items.length;j++){g.texSubImage3D(arr,0,0,0,j,1024,1024,1,g.RGBA,g.UNSIGNED_BYTE,items[j]);items[j].close()}
  g.generateMipmap(arr);g.texParameteri(arr,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  let aniso=g.getExtension('EXT_texture_filter_anisotropic');
  if(aniso&&!this.small)g.texParameterf(arr,aniso.TEXTURE_MAX_ANISOTROPY_EXT,4);
  for(let p of Object.values(shaders))p.finish();
  step(.73);await start;await reflection;await loadingTide;step(1);
 }
 size(w,h,reflect=.5){
  const samples=!this.capture&&this.quality>=.88&&w*h<=4350000?this.samples:0;
  if(this.w===w&&this.h===h&&this.reflectScale===reflect&&this.multisampled===samples)return;
  this.targets.forEach(t=>t.destroy());this.targets=[];
  this.defocused=null;this.emptySea=null;
  if(this.waiting){this.g.deleteQuery(this.waiting.handle);this.waiting=null;}
  this.tide?.resize();this.w=this.canvas.width=w;this.h=this.canvas.height=h;this.reflectScale=reflect;
  const g=this.g;
  const make=(tw,th,depth=false,meta=false)=>{let a=new Target(g,Math.max(1,Math.floor(tw)),Math.max(1,Math.floor(th)),this.fmt,depth,meta);this.targets.push(a);return a;};
  this.scene=make(w,h,true,true);this.reflection=make(w*reflect,h*reflect,true);
  this.effects=make(w,h);this.temporal=null;
  this.coverage=null;this.multisampled=samples;
  if(samples){
   const ms=new Coverage(g,w,h,this.fmt,samples);
   if(ms.complete){
    ms.bind();g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);ms.resolve(this.scene);
   }
   const issue=g.getError();
   if(ms.complete&&issue===g.NO_ERROR){this.coverage=ms;this.targets.push(ms)}
   else{ms.destroy();this.samples=0;this.multisampled=0;}
  }
  // On the fixed-coverage path there are no full-resolution history buffers.
  if(this.ext&&!this.coverage)this.temporal=[make(w,h),make(w,h)];
  this.bloomChain=Array.from({length:6},(_,i)=>make(w/(2<<i),h/(2<<i)));
  this.acc=0;
 }
 collect(s){
  let batches=[],lens=clamp(.475/s.invl[1],.7,2.28);
  const q=this.quality;
  const lod=s.mirror?[1300,75,31,12,6,3]:[1300,159,83,45,26,14];
  const f=(.46+.71*q)*lens;
  if(this.capture)lod.forEach((v,i)=>{if(i>0)lod[i]*=1.45;});
  for(const page of this.pages.values())for(let c of page.chunks){
   let ship=c.kind>=11&&c.kind<=19&&c.kind!==18?this.ferry:null;
   const low=ship?ship.boundMin:c.min,high=ship?ship.boundMax:c.max;
   let dd=distance2(s.eye,low,high);
   const dist=lod[c.lod]*f;
   if(dd>dist*dist||!visible(s,low,high))continue;
   c.dd=dd;batches.push(c);
  }
  batches.sort((a,b)=>a.dd-b.dd);
  return batches;
 }
 geometry(s,t){
  let g=this.g;
  let p=this.shaders.staticFrag.camera(s,t,this.quality).tex('palette',0,this.palette).tex('sourceLights',1,this.lights).tex('clusters',2,this.clusters,g.TEXTURE_3D).tex('materials',3,this.scans,g.TEXTURE_2D_ARRAY);
  const boat=this.ferry;
  p.set('ferryXYZ',boat?.p||[110.32,153.5,24.049]).set('ferryRot',boat?[boat.c,boat.s,boat.closed]:[1,0,0]);
  p.set('festivalLight',this.life?.festival?.lit||[0,0,0]);
  p.tex('reel',10,this.cinema.image).tex('engrave',11,this.ink).tex('joinery',12,this.houses);
  const m=this.bounce;
  p.tex('glints',5,m?.rgb||this.scans,g.TEXTURE_2D_ARRAY).tex('distances',6,m?.range||this.scans,g.TEXTURE_2D_ARRAY)
   .tex('anchors',7,m?.info||this.palette).tex('localGrid',8,m?.field||this.clusters,g.TEXTURE_3D)
   .set('glossyLight',m?this.glints:0);
  let cur=null,kind=-1;
  let chunks=this.collect(s);
  for(let c of chunks){
   if(cur!==c.page){cur=c.page;g.bindVertexArray(cur.vao);p.tex('irr',4,cur.irr).tex('solar',9,cur.solar);}
   const group=c.kind+(c.garden?32:0);
   if(group!==kind){
    kind=group;const shift=c.garden?this.gardenDoor*1.487:this.door*1.487;
    p.int('kind',c.kind).set('offsetX',(c.kind===6?-1:1)*shift);
   }
   p.set('origin',c.ori).set('stepQ',c.step);
   g.drawElements(g.TRIANGLES,c.count,g.UNSIGNED_INT,c.start);
   this.stats.tris+=c.count/3;this.stats.draws++;
  }
  g.bindVertexArray(null);
 }
 // Non-blocking visibility feedback for the ocean. Opaque geometry has already
 // filled the depth buffer at this point. No scene cuts or room volumes.
 waterVisible(s){
  let g=this.g,r=this.waiting;
  if(this.capture||s.eye[2]<.7||!g.createQuery)return true;
  if(r&&g.getQueryParameter(r.handle,g.QUERY_RESULT_AVAILABLE)){
   this.emptySea=g.getQueryParameter(r.handle,g.QUERY_RESULT)?null:r;
   g.deleteQuery(r.handle);this.waiting=null;
  }
  const a=this.emptySea;if(!a)return true;
  const dot=s.F[0]*a.F[0]+s.F[1]*a.F[1]+s.F[2]*a.F[2];
  return dot<.991||Math.hypot(...s.eye.map((n,i)=>n-a.eye[i]))>.57||Math.abs(s.invl[1]-a.invl[1])>.013;
 }
 color(s,t){
  const g=this.g;
  g.enable(g.DEPTH_TEST);g.depthMask(true);g.depthFunc(g.LEQUAL);g.disable(g.BLEND);g.disable(g.CULL_FACE);
  g.clearColor(.015,.021,.042,1.);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  this.geometry(s,t);
  if(this.life?.ready)this.life.current.draw(s,t);
  if(!s.mirror){
   this.shaders.ocean.camera(s,t,this.quality).tex('reflected',0,this.reflection.rgb).tex('lunar',1,this.skymap)
    .tex('transmit',2,this.tide.refracted?.rgb||this.reflection.rgb).tex('shore',3,this.tide.cover).set('waveAge',this.life?.festival?.running?t-this.life.festival.at:-1).int('transparentSea',Number(this.tide.active)).set('cropGate',this.crop||[1,1,0,0]);
   if(this.life?.ready)this.life.current.bind(this.shaders.ocean);
   let query=!this.capture&&!this.waiting&&g.createQuery&&(this.emptySea||this.frame%4===0)?g.createQuery():null;
   if(query)g.beginQuery(g.ANY_SAMPLES_PASSED,query);
   drawScreen(g);
   if(query){g.endQuery(g.ANY_SAMPLES_PASSED);this.waiting={handle:query,eye:s.eye,F:s.F,invl:s.invl}}
  }
  this.shaders.sky.camera(s,t,this.quality).tex('lunar',0,this.skymap);drawScreen(g);
  if(this.life)this.life.draw(s,t,this);
  g.disable(g.DEPTH_TEST);g.disable(g.BLEND);
 }
 distanceAt(x,y){
  if(!this.scene)return this.focus;
  const g=this.g;
  const target=this.meter??=new Target(g,1,1,g.RGBA8);
  target.bind();g.disable(g.BLEND);g.disable(g.DEPTH_TEST);
  this.shaders.measure.use().tex('zBuffer',0,this.scene.z).set('at',[clamp(x,0,1),clamp(1-y,0,1)]).set('nearZ',NEAR).set('farZ',FAR);
  drawScreen(g);
  const b=new Uint8Array(4);g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,b);
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,this.w,this.h);
  return clamp(NEAR*Math.pow(FAR/NEAR,(256*b[0]+b[1])/65535),.082,FAR);
 }
 draw(cam,t){
  const g=this.g,w=this.w,h=this.h,q=this.quality;
  if(!this.capture)this.cinema.draw();
  g.skyBlend=this.daylight;
  let stats=this.stats={tris:0,draws:0,reflection:0};
  // The live camera is locked to the centres of the display pixels. Only
  // multi-sample stills and offline frame integration offset the projection.
  let si=this.capture?(this.shotIndex||0)+1:0;
  let jitter=this.capture&&q>.25?[(halton(si,2)*2-1)/w,(halton(si,3)*2-1)/h]:[0,0];
  // 36mm-tall large-format virtual sensor. The aperture is integrated in
  // linear radiance before the halation, tone curve and grain passes.
  const stop=this.fStop,inv=Math.tan((this.fullLens||cam.fov)*Math.PI/360);
  const pupil=stop>0?Math.min(.045,.009/(inv*stop)):0;
  if(this.capture&&pupil&&this.ext){
   const angle=(si-.5)*2.39996323;
   const r=pupil*Math.sqrt((si-.5)/this.shotCount);
   const dx=Math.cos(angle)*r,dy=Math.sin(angle)*r,{R,U}=axes(cam);
   cam={...cam,p:cam.p.map((v,j)=>v+R[j]*dx+U[j]*dy)};
   const lens=Math.tan(cam.fov*Math.PI/360);
   jitter[0]+=dx*h/(w*lens*this.focus);jitter[1]+=dy/(lens*this.focus);
  }
  const gate=this.gate||[1,1,0,0];
  if(this.gate){jitter[0]+=this.shift[0];jitter[1]+=this.shift[1]}
  this.crop=gate;
  if(!this.capture&&this.displayAspect)cam={...cam,aspect:this.displayAspect};
  const s=view(cam,w,h,false,jitter);
  const rm=view(cam,this.reflection.w,this.reflection.h,true,jitter);
  let underwater=cam.p[2]<0;
  if(underwater!==this.wet){this.acc=0;this.wet=underwater}
  if(underwater){
   this.tide.underneath(s,t,rm);
  }else{
   const wet=this.waterVisible(s);
   if(this.life)this.life.update(t,s,wet?rm:null);
   if(wet){
    this.reflection.bind();this.color(rm,t);stats.reflection=stats.tris;
    this.tide.above(s,t);
   }else this.tide.active=false;
   const ms=this.capture?null:this.coverage;
   (ms||this.scene).bind();this.color(s,t);if(ms)ms.resolve(this.scene);
  }
  let color=this.scene.rgb;
  if(q>.51){
   this.effects.bind();
   this.shaders.effects.camera(s,t,q).tex('frame',0,color).tex('zBuffer',1,this.scene.z).tex('normalDepth',2,this.scene.meta)
    .tex('scattering',3,this.fogGrid,g.TEXTURE_3D).set('volume',this.fog).set('phaseSample',si%32)
    .int('highVolume',Number(!!this.capture));
   drawScreen(g);color=this.effects.rgb;
  }
  // A stopped camera needs no history reconstruction or subpixel drift.
  const stationary=!this.capture&&this.prior&&s.VP.every((x,k)=>x===this.prior[k]);
  this.stationary=stationary;
  if(this.ext&&q>.25&&!stationary&&(this.capture||!this.coverage)){
   if(!this.temporal){
    this.temporal=[new Target(g,w,h,this.fmt),new Target(g,w,h,this.fmt)];
    this.targets.push(...this.temporal);
   }
   let dst=this.temporal[this.frame&1];dst.bind();
   this.shaders.resolve.camera(s,t,q).tex('fresh',0,color).tex('history',1,this.temporal[1-(this.frame&1)].rgb).tex('zBuffer',2,this.scene.z).set('prior',this.prior||s.VP).int('still',+!!this.capture).set('blendFrame',this.capture?this.acc/(this.acc+1):Math.min(.882,this.acc/(this.acc+1)));
   drawScreen(g);this.acc++;color=dst.rgb;
  }else this.acc=0;
  this.prior=s.VP;
  if(this.capture&&this.ext&&this.shotIndex+1<this.shotCount){this.frame++;return stats;}
  if(pupil&&(!this.capture||!this.ext)){
   if(!this.defocused){this.defocused=new Target(g,w,h,this.fmt);this.targets.push(this.defocused)}
   this.defocused.bind();
   this.shaders.preview.camera(s,t,q).tex('colorImage',0,color).tex('zBuffer',1,this.scene.z).set('focus',this.focus).set('pupil',pupil);
   drawScreen(g);color=this.defocused.rgb;
  }
  let src=color;
  for(let i=0;i<6;i++){
   let blur=this.bloomChain[i];blur.bind();
   this.shaders.filter.use().tex('source',0,src).int('start',i===0?1:0);drawScreen(g);src=blur.rgb;
  }
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,w,h);
  let print=this.shaders.print.use().tex('picture',0,color).tex('grade',1,this.grade,g.TEXTURE_3D);
  for(let i=0;i<6;i++)print.tex('blur'+i,i+2,this.bloomChain[i].rgb);
  print.set('cropGate',gate).set('exposure',this.exposure).set('bloom',this.bloom).set('edgeMode',this.capture?-1:this.coverage&&!underwater?1:0);
  drawScreen(g);this.frame++;
  return stats;
 }
 dispose(){
  for(let p of this.queue)p.worker?.terminate();
  this.meter?.destroy();
  if(this.waiting)this.g.deleteQuery(this.waiting.handle);
  this.recent.clear();this.recentBytes=0;
  this.targets.forEach(t=>t.destroy());for(let p of this.pages.values())p.release();
 }
}
