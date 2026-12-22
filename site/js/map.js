import {areas,locationTitle,sep,toAngle,turn} from './world.js';
import {clamp,radians,axes,dot} from './gpu.js';
const soundings=[...areas,['五柱水道',66.4,-23.48]];
const $=id=>document.getElementById(id);
const gold='#ffdf99',font='-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
function surface(canvas){
 const ratio=Math.min(3,window.devicePixelRatio||1);
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(w<1||h<1)return;
 const width=Math.round(w*ratio),height=Math.round(h*ratio);
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
 const ctx=canvas.getContext('2d');ctx.setTransform(width/w,0,0,height/h,0,0);ctx.clearRect(0,0,w,h);ctx.save();
 return {ctx,w,h};
}
function ring(ctx,x,y,r,color,stroke){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
 if(color){ctx.fillStyle=color;ctx.fill()}
 if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}
}
function pin(ctx,x,y,r,fill='#ffd282'){
 ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r*.77,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r*.77,y);ctx.closePath();
 ctx.fillStyle=fill;ctx.fill();ctx.lineWidth=1.6;ctx.strokeStyle='#3b2c1f';ctx.stroke();
}
function user(ctx,x,y,yaw,scale=1){
 ctx.save();ctx.translate(x,y);ctx.rotate(yaw*radians);ctx.scale(scale,scale);
 const arc=ctx.createLinearGradient(0,-3,0,-48);
 arc.addColorStop(0,'rgba(124,221,255,.67)');arc.addColorStop(1,'rgba(83,183,244,0)');
 ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-39,-46);ctx.lineTo(39,-46);ctx.closePath();ctx.fillStyle=arc;ctx.fill();
 ctx.shadowBlur=10;ctx.shadowColor='#6acff9';ctx.fillStyle='#eefeff';ctx.strokeStyle='#135775';ctx.lineWidth=1.55;ctx.lineJoin='round';
 ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(7.67,8);ctx.lineTo(0,4);ctx.lineTo(-7.67,8);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.restore();
}
function baseMap(ctx,im,w,h,cx,cy,zoom){
 ctx.fillStyle='#0a1a2b';ctx.fillRect(0,0,w,h);
 if(im.naturalWidth){
  const x=w*.5+(-180-cx)*zoom,y=h*.5-(264-cy)*zoom;
  ctx.imageSmoothingQuality='high';ctx.drawImage(im,x,y,360*zoom,400*zoom);
  const u=360*zoom,v=400*zoom,edge=Math.min(24*zoom,122);
  const fade=(x1,y1,x2,y2)=>{
    const f=ctx.createLinearGradient(x1,y1,x2,y2);
    f.addColorStop(0,'#0a1a2b');f.addColorStop(1,'#0a1a2b00');
    ctx.fillStyle=f;ctx.fillRect(x-2,y-2,u+4,v+4);
  };
  fade(x,y,x+edge,y);fade(x+u,y,x+u-edge,y);fade(x,y,x,y+edge);fade(x,y+v,x,y+v-edge);
 }
}
const cards=['北','东北','东','东南','南','西南','西','西北'];
export class Atlas{
 constructor(pilot,{hide,route,toast}){
  this.pilot=pilot;this.city=pilot.city;
  this.image=new Image();this.image.src='media/bay.webp';this.image.onload=()=>{this.dirty=true;};
  this.cb={hide,route,toast};this.destination=null;this.guide=null;this.live=false;
  this.paper=$('paper');this.pointers=new Map();this.touched=false;
  this.stops=[];this.trail=[];this.meters=0;this.footsteps=true;this.passed=0;
  this.createControls();this.last=0;
 }
 drawHUD(clock,channel){
  let p=this.pilot;
  if(channel!=='main')return;
  const district=(p.aboard?'天渡丸':locationTitle(p.p))+(p.p[2]<-.06?'  ·  '+Math.abs(p.p[2]).toFixed(1)+' m':'');
  if($('district').textContent!==district)$('district').textContent=district;
  let marker=$('target');marker.hidden=!this.destination;
  if(this.destination){
   const next=this.stops[this.passed];
   let dest=next?.loc||this.destination,label=next?.label||this.label;
   let dist=sep(p.p,dest);
   const diving=label==='五柱水道';
   if(dist<1.36&&!p.auto&&this.passed===this.stops.length-1&&(diving?p.p[2]<-.28:!this.city.floor(...dest)||Math.abs(p.p[2]-this.city.floor(...dest)-1.6)<1.58)){this.cb.toast('已抵达标记附近');this.clear();return}
   const x=dest[0],y=dest[1],z=diving?-3.5:(this.city.floor(x,y)||0)+1.8;
   const cam=p.camera,{R,U,F}=axes(cam),u=[x-cam.p[0],y-cam.p[1],z-cam.p[2]];
   const d=dot(F,u),aw=innerWidth,ah=innerHeight,k=ah*.5/Math.tan(.5*cam.fov*radians);
   const xx=d>0?dot(R,u)*k/d:Math.sign(dot(R,u))*aw;
   const yy=d>0?-dot(U,u)*k/d:0;
   marker.style.left=clamp(.5*aw+xx,Math.min(95,aw*.24),aw-Math.min(95,aw*.24))+'px';
   marker.style.top=clamp(.5*ah+yy,127,ah-91)+'px';
   $('targetText').textContent=(this.stops.length>1?(this.passed+1)+' · ':'')+(label||'标记')+'  '+(diving&&dist<3&&p.p[2]>-.28?'向下潜':Math.round(dist)+' m');
  }
  if(clock-this.last<45)return;
  this.last=clock;
  const r=surface($('radar'));
  if(r){
   let {ctx,w,h}=r;
   const zoom=w/(p.mode==='fly'?109+p.p[2]*.97:76);
   baseMap(ctx,this.image,w,h,p.p[0],p.p[1],zoom);
   const xy=([x,y])=>[(x-p.p[0])*zoom+w*.5,(p.p[1]-y)*zoom+h*.5];
   this.drawTrail(ctx,xy,162);
   if(this.guide)this.trace(ctx,xy,1.65);
   for(let [title,x,y]of soundings){
    const [a,b]=xy([x,y]);if(Math.hypot(a-w*.5,b-h*.5)<w*.46)pin(ctx,a,b,3.7);
   }
   if(this.destination)pin(ctx,...xy(this.stops[this.passed]?.loc||this.destination),5);
   user(ctx,w*.5,h*.5,p.yaw,.82);
   ctx.lineWidth=1;ring(ctx,w*.5,h*.5,w*.49,null,'#e2c78a77');
   ctx.restore();
  }
  this.compass();
 }
 compass(){
  const e=surface($('bearing'));if(!e)return;
  const {ctx,w,h}=e,a=this.pilot.yaw,unit=w*.0097;
  ctx.textAlign='center';
  for(let k=Math.floor(a/5)-11;k<=Math.ceil(a/5)+11;k++){
   const x=w*.5+turn(k*5-a)*unit;
   if(x<1||x>w-1)continue;
   let major=(k%9)===0,mid=(k%3)===0;
   ctx.globalAlpha=clamp(1.45-Math.abs(x/w-.5)*2.98,0,1);
   ctx.fillStyle=major?gold:'#fff4dccc';
   ctx.fillRect(Math.floor(x),24,major?1.4:1,major?7:mid?5:2.5);
   if(major){
    ctx.font='500 13px '+font;
    ctx.fillText(cards[((k/9)%8+8)%8],x,17);
   }
  }
  ctx.globalAlpha=1;pin(ctx,w*.5,36,4.1,gold);ctx.restore();
 }
 show(){
  this.live=true;this.dirty=true;this.fit();this.remaining();
  $('trailToggle').hidden=this.meters<2;
  $('trailMeters').textContent=this.meters>999?(this.meters/1000).toFixed(2)+' km':Math.round(this.meters)+' m';
  if(this.destination)this.plan();
  this.draw();this.caption();
 }
 fit(){
  const w=innerWidth,h=innerHeight;
  this.cx=0;this.cy=70;
  this.minZoom=Math.min((w-56)/230,(h*.87)/347);
  this.maxZoom=Math.max(24,this.minZoom*12);this.zoom=this.minZoom;this.dirty=true;
 }
 frameRoute(){
  if(!this.guide||!this.live||this.stops.length<2)return;
  let low=[Infinity,Infinity],high=[-Infinity,-Infinity];
  for(const pt of this.guide)for(let k=0;k<2;k++){
   low[k]=Math.min(low[k],pt[k]);high[k]=Math.max(high[k],pt[k]);
  }
  let w=innerWidth,h=innerHeight,tall=w<720&&w<h;
  let x0=tall?58:Math.min(w*.4,343),x1=w-(tall?58:124);
  let y0=tall?158:58,y1=h-(tall?207:65);
  if(x1-x0<96||y1-y0<90)return;
  let z=clamp(Math.min((x1-x0)/(high[0]-low[0]+1),(y1-y0)/(high[1]-low[1]+1)),this.minZoom,Math.min(14,this.maxZoom));
  this.zoom=z;
  this.cx=.5*(low[0]+high[0]+(w-x0-x1)/z);
  this.cy=.5*(low[1]+high[1]-(h-y0-y1)/z);
  this.clamp();
 }
 resize(){if(this.live){this.fit();if(!this.arming)this.frameRoute()}}
 setZoom(f,x=innerWidth/2,y=innerHeight/2){
  let next=clamp(this.zoom*f,this.minZoom*.82,this.maxZoom);
  this.cx+=(x-innerWidth*.5)*(1/this.zoom-1/next);
  this.cy-=(y-innerHeight*.5)*(1/this.zoom-1/next);
  this.zoom=next;this.clamp();
 }
 clamp(){
  this.cx=clamp(this.cx,-153,153);this.cy=clamp(this.cy,-126,258);this.dirty=true;
 }
 createControls(){
  const list=$('places');
  for(const [title,numbers]of [['海上参道',[1,0,2,3,16]],['湖面放灯',[45,46,47,48]],['花灯街与御殿',[4,15,6,13,5,14]],['东岸与川床',[7,12,8,9,areas.length]],['东岸樱庭',[49,50,51,52]],['北街与灯市',[39,10,17,18,40,41,19,20,21,22,42,43,11]],['沿海栈道',[23,24,44,25,34,37,36,38,35]],['水榭回廊',[26,27,28,29,30,31,32,33]]]){
   const group=document.createElement('optgroup');group.label=title;
   for(let i of numbers)group.appendChild(new Option(soundings[i][0],i));
   list.appendChild(group);
  }
  list.onchange=()=>{
   if(list.value===''){this.clear();this.fit();this.caption();return}
   const [label,x,y]=soundings[+list.value];
   if(!this.place(label,[x,y]))return;
   if(this.stops.length>1){this.frameRoute();return;}
   this.zoom=Math.min(this.maxZoom,Math.max(5.8,this.minZoom*2.6));this.cx=x;this.cy=y;this.clamp();
  };
  $('closeMap').onclick=()=>this.cb.hide();
  $('zoomIn').onclick=()=>this.setZoom(1.47);
  $('zoomOut').onclick=()=>this.setZoom(1/1.47);
  $('centerMap').onclick=()=>{
   this.cx=this.pilot.p[0];this.cy=this.pilot.p[1];this.zoom=Math.min(this.maxZoom,Math.max(this.minZoom*2.2,6));this.clamp();
  };
  $('beacon').onclick=()=>{this.guide=null;this.arming=false;this.cb.hide()};
  $('trailToggle').onclick=()=>{
    this.footsteps=!this.footsteps;$('trailToggle').setAttribute('aria-pressed',String(this.footsteps));this.dirty=true;
  };
  $('undoPin').onclick=()=>{this.stops.pop();this.arming=false;this.plan();this.fit();this.frameRoute()};
  $('appendPin').onclick=()=>{
    this.arming=!this.arming;this.caption();if(this.arming)this.fit();else this.frameRoute();
  };
  $('clearPin').onclick=()=>{this.clear();this.caption()};
  $('trace').onclick=()=>{
   if(!this.guide||!this.pilot.startRoute(this.guide,this.label))return;
   this.arming=false;
   this.cb.hide();this.cb.route(this.len,this.label);
  };
  let a=this.paper;
  a.onwheel=e=>{e.preventDefault();this.setZoom(Math.exp(-clamp(e.deltaY,-250,250)*.0026),e.clientX,e.clientY)};
  a.onpointerdown=e=>{
   if(e.button!==0)return;
   a.setPointerCapture(e.pointerId);this.pointers.set(e.pointerId,[e.clientX,e.clientY]);
   this.touched=this.pointers.size>1;this.origin=[e.clientX,e.clientY];
  };
  a.onpointermove=e=>{
   let p=this.pointers.get(e.pointerId);if(!p)return;
   let now=[e.clientX,e.clientY];
   if(this.pointers.size>1){
    const other=[...this.pointers.values()].find(u=>u!==p);
    this.setZoom(sep(now,other)/Math.max(1,sep(p,other)),(now[0]+other[0])*.5,(now[1]+other[1])*.5);
   }else if(this.touched||sep(now,this.origin)>5){
    this.touched=true;this.cx-=(now[0]-p[0])/this.zoom;this.cy+=(now[1]-p[1])/this.zoom;this.clamp();
   }
   this.pointers.set(e.pointerId,now);
  };
  a.onpointerup=e=>{
   if(!this.pointers.has(e.pointerId))return;
   this.pointers.delete(e.pointerId);
   if(!this.touched)this.select(e.clientX,e.clientY);
  };
  a.onpointercancel=e=>this.pointers.delete(e.pointerId);
 }
 clear(){
  $('places').value='';this.destination=this.label=this.guide=null;this.stops=[];this.arming=false;
  this.passed=0;this.dirty=true;$('target').hidden=true;
 }
 place(label,loc){
  let old=this.stops.slice(),armed=this.arming;
  if(armed&&old.length&&sep(old.at(-1).loc,loc)<.39){this.caption();return false;}
  if(!armed)this.stops.pop();
  this.stops.push({label,loc});
  this.arming=false;this.plan();
  if(!this.guide&&this.stops.length>1&&this.pilot.mode==='walk'){
   this.stops=old;this.arming=armed;this.plan();
   this.caption('这里没有步道，请选一处街道或回廊。');
   return false;
  }
  return true;
 }
 record(){
  let p=this.pilot,a=p.p;
  // Only the current tab's path is kept. Separate new starts, don't draw
  // across the island on a manual reset or entering the optional film.
  if(p.auto?.type==='film'){this.trailLast=null;return;}
  let here=this.trailLast,prev=this.trackAt;
  if(here&&prev){
    let d=Math.hypot(a[0]-prev[0],a[1]-prev[1],a[2]-prev[2]);
    if(d<5.1)this.meters+=d;
    else here=null;
  }
  if(!prev)this.trackAt=a.slice(0,3);
  else {prev[0]=a[0];prev[1]=a[1];prev[2]=a[2];}
  if(here&&Math.hypot(a[0]-here[0],a[1]-here[1],a[2]-here[2])<.45)return;
  if(!here&&this.trail.length&&this.trail.at(-1)!==null)this.trail.push(null);
  this.trail.push(this.trailLast=a.slice(0,3));
  if(this.trail.length>12288)this.trail.splice(0,2048);
 }
 drawTrail(ctx,xy,n=0){
  if(!this.footsteps||this.trail.length<2)return;
  const start=n?Math.max(0,this.trail.length-n):0;
  let begin=true;ctx.save();ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();
  for(let i=start;i<this.trail.length;i++){
    let z=this.trail[i];if(!z){begin=true;continue;}
    ctx[begin?'moveTo':'lineTo'](...xy(z));begin=false;
  }
  if(!begin&&this.trailLast)ctx.lineTo(...xy(this.pilot.p));
  ctx.strokeStyle='#061828a1';ctx.lineWidth=n?2.53:4.45;ctx.stroke();
  ctx.setLineDash(n?[1,3]:[2.3,4.4]);ctx.lineWidth=n?1.48:2.53;ctx.strokeStyle='#88e1ff';ctx.stroke();ctx.restore();
 }
 select(x,y){
  let loc=[(x-innerWidth*.5)/this.zoom+this.cx,(innerHeight*.5-y)/this.zoom+this.cy];
  let hot=this.hot.find(v=>x>=v.x&&x<=v.x+v.w&&y>=v.y&&y<=v.y+v.h);
  if(!hot){
   let best=11;
   for(let value of soundings){
    const d=sep(loc,value.slice(1))*this.zoom;
    if(d<best){best=d;hot={value}}
   }
  }
  if(hot)loc=hot.value.slice(1,3);
  if(Math.abs(loc[0])>169||loc[1]<-132||loc[1]>258){this.caption('请在月读湾范围内落标。');return;}
  this.place(hot?hot.value[0]:'自选位置',loc);
 }
 plan(){
  this.guide=null;this.len=0;
  let last=this.stops.at(-1);
  if(!last){this.clear();this.caption();return;}
  this.label=last.label;this.destination=last.loc;
  if(this.pilot.mode==='walk'&&!this.pilot.aboard){
   let path=[],from=this.pilot.p,ok=true;
   for(const item of this.stops){
    const loc=item.loc;
    if((this.city.cell(...loc)>>10)===0){ok=false;break;}
    let seg=item.segment;
    if(!seg||sep(from,item.start)>.001)seg=this.city.route(from,loc);
    if(!seg||seg.length<2||sep(seg[0],from)>.17||sep(seg.at(-1),loc)>1.15){ok=false;break;}
    item.segment=seg;item.start=from.slice(0,2);
    if(!path.length)path.push(seg[0]);
    for(let i=1;i<seg.length;i++)path.push(seg[i]);
    from=path.at(-1);item.last=path.length-1;
   }
   if(ok){
    this.guide=path;
    this.len=path.reduce((sum,p,i,a)=>sum+(i?sep(p,a[i-1]):0),0);
   }
  }
  this.dirty=true;this.caption();
 }
 advance(){
  let auto=this.pilot.auto;
  if(this.stops.length<2||auto&&auto.type!=='walk')return;
  while(this.passed+1<this.stops.length){
   let here=this.stops[this.passed];
   if(auto?auto.i<=here.last:sep(this.pilot.p,here.loc)>1.22||Math.abs(this.pilot.p[2]-(this.city.floor(...here.loc)+1.6))>1.37)break;
   this.passed++;
  }
 }
 remaining(){
  if(this.passed){
    this.stops=this.stops.slice(this.passed);this.passed=0;
  }
  this.guide=null;this.arming=false;
 }
 caption(hint=''){
  let mark=this.destination,route=this.guide,n=this.stops.length;
  const found=soundings.findIndex(v=>v[0]===this.label);
  $('places').value=found===-1?'':found;
  $('routeButtons').hidden=!mark;
  $('trace').hidden=!route;
  $('appendPin').hidden=!route||n>=12;
  $('appendPin').textContent=this.arming?'取消添加':'＋ 途经点';
  $('appendPin').setAttribute('aria-pressed',String(this.arming));
  $('undoPin').hidden=n<2;
  $('beacon').textContent=n>1?'自己走':'标记方位';
  $('where').textContent=mark?this.label:this.pilot.aboard?'天渡丸':locationTitle(this.pilot.p);
  $('walkText').textContent=hint||(this.arming?'再点地图或查找一处步行地点。':!mark?this.pilot.aboard?'天渡丸甲板可自由走动，飞离或下船后可沿路前往。':'点选位置规划路线，拖动或缩放地图。':this.label==='五柱水道'?'沿方位飞到茶室南面，下降穿过水面。':route?n>1?n+' 站 · 步行约 '+Math.ceil(this.len)+' 米 · 移动可接管':'步行约 '+Math.ceil(this.len)+' 米，移动可中断领路。':'直线距离 '+Math.round(sep(mark,this.pilot.p))+' 米，可按方位飞行。');
 }
 trace(ctx,xy,width){
  if(!this.guide)return;
  const a=this.pilot.auto?.type==='walk'?[this.pilot.p,...this.guide.slice(this.pilot.auto.i)]:this.guide;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
  a.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...xy(p)));
  ctx.strokeStyle='#122c42';ctx.lineWidth=width*2;ctx.stroke();ctx.strokeStyle=gold;ctx.lineWidth=width;ctx.stroke();ctx.restore();
 }
 draw(){
  if(!this.live||!this.dirty)return;
  const r=surface(this.paper);if(!r)return;
  this.dirty=false;
  const {ctx,w,h}=r,zoom=this.zoom;
  const xy=([x,y])=>[(x-this.cx)*zoom+w*.5,(this.cy-y)*zoom+h*.5];
  baseMap(ctx,this.image,w,h,this.cx,this.cy,zoom);
  ctx.lineWidth=.55;ctx.strokeStyle='rgba(207,230,246,.054)';ctx.beginPath();
  let pitch=zoom<5?25:zoom<13?10:5;
  for(let i=-260;i<=260;i+=pitch){
   let [x,y]=xy([i,i]);ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.moveTo(0,y);ctx.lineTo(w,y);
  }
  ctx.stroke();
  this.drawTrail(ctx,xy);
  this.trace(ctx,xy,2.5);
  const ferry=this.city.ferry;
  if(ferry){
   const [x,y]=xy(ferry.p);
   ctx.save();ctx.translate(x,y);ctx.rotate(-ferry.angle);
   const z=Math.max(.78,zoom);
   ctx.scale(z,z);ctx.fillStyle='#bee8f2';ctx.lineWidth=1.25/z;ctx.strokeStyle='#184965';
   ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(4,-5);ctx.lineTo(4,7);ctx.lineTo(2,9);ctx.lineTo(-2,9);ctx.lineTo(-4,7);ctx.lineTo(-4,-5);ctx.closePath();ctx.fill();ctx.stroke();
   ctx.fillStyle='#2e5570';ctx.fillRect(-2.48,-4.19,4.96,9.54);ctx.restore();
  }
  const order=[0,4,10,6,7,9,areas.length,45,50,44,24,34,36,42,43,22,11,3,8,14,1,47,46,48,5,2,12,13,15,16,35,37,38,17,18,19,20,21,23,25,26,27,28,29,30,31,32,33,39,40,41,49,51,52];
  this.hot=[];
  const priority=new Set(this.stops.map(v=>v.label));
  const reserved=[...document.querySelectorAll('.mapFoot,.atlasTitle,#closeMap,.zoom')].map(el=>{
   const r=el.getBoundingClientRect();return {x:r.left-4,y:r.top-4,w:r.width+8,h:r.height+8};
  });
  const avoid=(x,y,w,h)=>reserved.some(t=>x<t.x+t.w+2&&x+w+2>t.x&&y<t.y+t.h+1&&y+h+1>t.y);
  const markers=[];
  for(let i of order){
    const value=soundings[i];const [label,px,py]=value;
    let [x,y]=xy([px,py]);
    if(x<0||x>w||y<0||y>h)continue;
    const selected=this.label===label,major=i===0||i===4||i===10,number=priority.has(label)&&this.stops.length>1;
    pin(ctx,x,y,selected?8:major?5.3:4.2,selected?'#fff7e1':i>=49&&i<areas.length?'#ffbace':i>=45?'#92e9db':i>=17&&i<=22?'#ff9e86':gold);
    if(!selected&&!number&&(i===15&&zoom<7||i>=17&&i<22&&zoom<3.1||i>=39&&i<=41&&zoom<3.65||i>=26&&i<34&&zoom<5.2))continue;
    markers.push({i,value,label,px,x,y,selected,major,number,rank:selected?0:number?1:2});
    if(number)reserved.push({x:x-11,y:y-11,w:22,h:22});
  }
  let [ux,uy]=xy(this.pilot.p);
  reserved.push({x:ux-10,y:uy-12,w:20,h:24});
  for(let {i,value,label,px,x,y,selected,major,number} of markers.sort((a,b)=>a.rank-b.rank)){
    ctx.font=major?'600 16px '+font:'500 14px '+font;
    const bw=Math.ceil(ctx.measureText(label).width)+18,bh=major?30:26;
    let right=px>0||[0,10,5].includes(i),k=number?15:10;
    let candidates=[[x+k,y-bh/2],[x-bw-k,y-bh/2]];
    if(!right)candidates.reverse();
    if(number||selected||zoom>4.5)candidates.push([clamp(x-bw/2,6,w-bw-6),y-k-bh],[clamp(x-bw/2,6,w-bw-6),y+k]);
    let best=candidates.find(([xx,yy])=>xx>=5&&xx+bw<w-5&&yy>=5&&yy+bh<h-6&&!avoid(xx,yy,bw,bh));
    if(!best)continue;
    const [bx,by]=best;
    reserved.push({x:bx,y:by,w:bw,h:bh});
    this.hot.push({x:bx,y:by,w:bw,h:bh,value});
    ctx.beginPath();ctx.roundRect(bx,by,bw,bh,6);
    ctx.fillStyle=selected?gold:'#061629df';ctx.fill();
    if((major||number)&&!selected){ctx.lineWidth=1;ctx.strokeStyle=number?'#ffe093ad':'#f5d39a6b';ctx.stroke()}
    ctx.fillStyle=selected?'#151d2a':major||number?gold:'#fffaee';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,bx+bw*.5,by+bh*.5+1);
  }
  if(this.destination){
   let [x,y]=xy(this.destination);ctx.lineWidth=1.5;ring(ctx,x,y,13,'#ffee9940',gold);pin(ctx,x,y,8);
  }
  if(this.stops.length>1){
   ctx.save();ctx.font='bold 12px '+font;ctx.textAlign='center';ctx.textBaseline='middle';
   for(let i=0;i<this.stops.length;i++){
    let [x,y]=xy(this.stops[i].loc);
    ctx.lineWidth=1.7;ring(ctx,x,y,10.5,gold,'#543421');ctx.fillStyle='#0d1b25';ctx.fillText(String(i+1),x,y+.5);
   }
   ctx.restore();
  }
  user(ctx,...xy(this.pilot.p),this.pilot.yaw,1.24);
  ctx.restore();
 }
}
