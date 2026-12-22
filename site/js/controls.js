import {clamp,mix} from './gpu.js';
const $=id=>document.getElementById(id);
const moveKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyE','KeyQ','KeyC','ControlLeft','ShiftLeft','ShiftRight']);
export class Inputs{
 constructor(app){
  this.app=app;this.p=app.pilot;this.c=$('world');this.keys=new Set();this.pointers=new Map();
  this.axis=[0,0];this.vert=0;this.rot=[0,0];this.relative=false;
  this.bind();
 }
 enabled(){return this.app.ready&&!this.app.busy&&['main','photo','clean'].includes(this.app.mode)}
 clear(){
  this.twist=null;this.tap=null;this.keys.clear();this.rot=[0,0];this.resetStick();this.pointers.clear();this.vert=0;
 }
 resetStick(){this.axis=[0,0];this.joyId=null;$('joy').firstElementChild.style.transform='';}
 move(){
  this.app.manual();this.app.hints(false);
 }
 look(){
  const trip=this.p.auto;
  if(trip?.type!=='walk'){this.move();return}
  this.twist=null;
  if(!trip.free){
   trip.free=true;
   this.app.refresh();
  }
 }
 faceRoad(){
  const trip=this.p.auto;
  if(trip?.type!=='walk'||!trip.free)return;
  this.twist=null;this.rot=[0,0];trip.free=false;trip.returning=true;
  this.app.refresh();this.c.focus({preventScroll:true});
 }
 reverse(){
  if(!this.enabled()||this.app.mode==='photo')return;
  const p=this.p,fromPier=Math.hypot(p.p[0]-.181,p.p[1]+36.464)<.41;
  const h=((p.yaw%360)+360)%360;
  const towardTown=fromPier&&p.mode==='walk'&&h>161&&h<199;
  this.look();this.clear();
  const delta=towardTown?-h:-180;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
   p.yaw+=delta;if(towardTown)p.pitch=5.75;
  }else{
   this.twist={t:0,angle:0,delta,tilt:towardTown?5.75-p.pitch:0};
  }
  if(towardTown)this.app.toast(this.app.engine.small?'推摇杆向前，沿桥走进花灯街':'按 W 向前，穿过和伞参道就到花灯街',2900);
  this.c.focus({preventScroll:true});
 }
 press(e){
  let a=this.app,p=this.p,key=e.code;
  if(!a.ready||a.busy||e.altKey||e.metaKey||e.ctrlKey&&key!=='ControlLeft')return;
  if(key==='Escape'){
   if(document.pointerLockElement){this.unlock();return}
   if(a.mode!=='main'){a.ui('main');return}
   if(p.auto||this.twist){a.manual();return;}
   if(a.map.destination){a.map.clear();return;}
   a.ui('settings');return;
  }
  if(key==='KeyM'&&a.mode==='map'){a.ui('main');return}
  if(e.target?.matches('select,input')&&a.mode==='settings')return;
  if(a.mode==='settings'||a.mode==='map')return;
  if(e.target?.matches('button')&&(key==='Enter'||key==='Space')&&e.target.matches(':focus-visible'))return;
  if(moveKeys.has(key)){
   e.preventDefault();
   if(e.repeat)return;
   if(key==='ArrowLeft'||key==='ArrowRight')this.look();
   else if(this.p.auto||!this.twist||!['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ArrowUp','ArrowDown'].includes(key))this.move();
   if(key==='Space'&&p.mode==='walk')a.fly();
   this.keys.add(key);return;
  }
  if(e.repeat)return;
  const handlers={
   KeyM:()=>a.ui('map'),KeyP:()=>a.ui(a.mode==='photo'?'main':'photo'),KeyH:()=>a.ui(a.mode==='main'?'clean':'main'),
   KeyF:()=>{if(p.mode==='fly')a.walk();else a.fly()},KeyG:()=>a.full(),KeyL:()=>this.lock(),
   KeyX:()=>this.reverse(),KeyU:()=>this.faceRoad(),
   KeyJ:()=>{if(a.mode==='main'||a.mode==='clean')a.launchLight()},
   KeyV:()=>{if(a.mode==='main'||a.mode==='clean')a.cast()},KeyK:()=>{if(a.mode!=='photo')a.festival()},KeyR:()=>a.home(),KeyB:()=>a.toggleSound(),KeyT:()=>a.film(),KeyZ:()=>a.weather((a.skyMode+1)%4),
   Enter:()=>{if(a.mode==='photo')a.capture()}
  };
  if(handlers[key]){e.preventDefault();handlers[key]();}
 }
 unlock(){if(document.pointerLockElement)document.exitPointerLock()}
 lock(){
  if(document.pointerLockElement){this.unlock();return}
  if(this.c.requestPointerLock){
   try{const v=this.c.requestPointerLock();v?.catch(()=>this.app.toast('当前浏览器可用按住拖动环顾'))}
   catch{this.app.toast('按住画面拖动即可环顾')}
  }else this.app.toast('按住画面拖动即可环顾');
 }
 addAngle(dx,dy,touch=false){
  if(!dx&&!dy)return;
  const f=(touch?.235:.151)*this.p.fov/52;
  this.rot[0]+=dx*f;this.rot[1]-=dy*f;this.look();
 }
 pinch(v){
  if(!this.enabled())return;
  if(this.p.auto?.type!=='walk')this.move();
  this.p.fov=clamp(this.p.fov*v,16,91);this.app.syncLens();
 }
 bind(){
  const c=this.c,a=this.app;
  window.addEventListener('keydown',e=>this.press(e));
  window.addEventListener('keyup',e=>this.keys.delete(e.code));
  window.addEventListener('blur',()=>this.clear());
  c.addEventListener('contextmenu',e=>e.preventDefault());
  c.addEventListener('wheel',e=>{e.preventDefault();this.pinch(Math.exp(clamp(e.deltaY,-100,100)*.0016))},{passive:false});
  document.addEventListener('pointerlockchange',()=>{
   this.relative=document.pointerLockElement===c;this.rot=[0,0];
   if(this.relative)a.toast('移动鼠标环顾，Esc 释放鼠标');
  });
  document.addEventListener('mousemove',e=>{
   if(!this.relative||!this.enabled())return;
   if(Math.abs(e.movementX)<400&&Math.abs(e.movementY)<400)this.addAngle(e.movementX,e.movementY);
  });
  const stick=$('joy');
  function point(e){return [e.clientX,e.clientY]}
  c.addEventListener('pointerdown',e=>{
   if(!this.enabled()||this.relative)return;
   c.focus({preventScroll:true});c.setPointerCapture(e.pointerId);
   if(this.pointers.size)for(const item of this.pointers.values())item.drag=true;
   this.pointers.set(e.pointerId,{xy:point(e),down:point(e),began:e.timeStamp,drag:this.pointers.size>0});
  });
  c.addEventListener('pointermove',e=>{
   let item=this.pointers.get(e.pointerId);if(!item||!this.enabled()||this.relative)return;
   let [x,y]=point(e),[px,py]=item.xy;
   if(this.pointers.size>=2){
    let [u,v]=[...this.pointers.values()].find(t=>t!==item).xy;
    let prev=Math.hypot(px-u,py-v),dist=Math.hypot(x-u,y-v);
    if(dist>15&&prev>15)this.pinch(prev/dist);
   }else this.addAngle(x-px,y-py,e.pointerType!=='mouse');
   if(Math.hypot(x-item.down[0],y-item.down[1])>6)item.drag=true;
   item.xy=[x,y];
  });
  c.addEventListener('pointerup',e=>{
   const p=this.pointers.get(e.pointerId);
   if(p&&!p.drag&&a.mode==='main'&&!a.busy&&e.button===0&&e.timeStamp-p.began<366&&Math.hypot(e.clientX-p.down[0],e.clientY-p.down[1])<7){
    const last=this.tap;
    if(last&&e.timeStamp-last.t<366&&last.type===e.pointerType&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<(e.pointerType==='touch'?30:12)){
     this.tap=null;a.walkAt(e.clientX,e.clientY);
    }else this.tap={x:e.clientX,y:e.clientY,t:e.timeStamp,type:e.pointerType};
   }else this.tap=null;
   if(p&&!p.drag&&a.mode==='photo'&&!a.busy&&e.button===0&&Math.hypot(e.clientX-p.down[0],e.clientY-p.down[1])<6)a.focusAt(...point(e));
   if(p&&e.pointerType==='touch'&&a.mode==='clean'&&Math.hypot(e.clientX-p.down[0],e.clientY-p.down[1])<6)a.ui('main');
   this.pointers.delete(e.pointerId);
  });
  for(let event of ['lostpointercapture','pointercancel'])c.addEventListener(event,e=>this.pointers.delete(e.pointerId));
  const joystick=e=>{
   if(e.pointerId!==this.joyId)return;
   let d=stick.getBoundingClientRect(),r=d.width*.328;
   let x=(e.clientX-d.left-d.width/2)/r,y=(e.clientY-d.top-d.height/2)/r;
   let n=Math.max(1,Math.hypot(x,y));x/=n;y/=n;
   this.axis=[x,-y];
   stick.firstElementChild.style.transform='translate('+x*r+'px,'+y*r+'px)';
  };
  stick.onpointerdown=e=>{if(!this.enabled())return;if(!this.twist)this.move();this.joyId=e.pointerId;stick.setPointerCapture(e.pointerId);joystick(e)};
  stick.onpointermove=joystick;
  stick.onlostpointercapture=()=>this.resetStick();
  for(let [id,k]of [['ascend',1],['descend',-1]]){
   const b=$(id);
   b.onpointerdown=e=>{this.move();this.vert=k;b.setPointerCapture(e.pointerId);e.preventDefault()};
   b.onlostpointercapture=()=>{this.vert=0};
   b.oncontextmenu=e=>e.preventDefault();
  }
 }
 tick(dt){
  const p=this.p,has=k=>this.keys.has(k)?1:0,k=this.keys;
  const r=this.twist;
  if(r){
   r.t=Math.min(1,r.t+dt/1.09);
   const a=r.t*r.t*(3-2*r.t);
   p.yaw+=(a-r.angle)*r.delta;p.pitch+=(a-r.angle)*r.tilt;
   r.angle=a;
   if(r.t>=1)this.twist=null;
  }
  let f=1-Math.exp(-dt*37);
  p.yaw+=this.rot[0]*f+(has('ArrowRight')-has('ArrowLeft'))*dt*80;
  p.pitch=clamp(p.pitch+this.rot[1]*f,-88.4,88.4);
  this.rot[0]*=1-f;this.rot[1]*=1-f;
  let forward=has('KeyW')+has('ArrowUp')-has('KeyS')-has('ArrowDown')+this.axis[1];
  let side=has('KeyD')-has('KeyA')+this.axis[0];
  let vertical=p.mode==='fly'?clamp(has('KeyE')+has('Space')-has('KeyQ')-has('KeyC')-has('ControlLeft')+this.vert,-1,1):0;
  let sprint=k.has('ShiftLeft')||k.has('ShiftRight');
  const duck=k.has('KeyC')||k.has('ControlLeft');
  // Holding forward during the first turn should start walking up the
  // bridge as soon as it comes into view, without drifting toward a rail.
  if(this.twist)forward=side=0;
  return {forward,side,vertical,sprint,duck};
 }
}
