import {beginTransfer,warm} from './stream.js';
import {Harbor} from './scene.js';
import {priority,firstSheets,selectPages,reclaim} from './paging.js';
import {City,Pilot,turn,sep,locationTitle} from './world.js';
import {Inputs} from './controls.js';
import {Life} from './life.js';
import {Atlas} from './map.js';
import {Soundscape} from './sound.js';
import {initialize,icon} from './icons.js';
import {clamp,radians,mix,axes} from './gpu.js';
const $=id=>document.getElementById(id);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const stops=[0,2.8,1.4,.8];
const formats=[[3840,2160,'16:9'],[3840,2880,'4:3'],[2880,3840,'3:4']];
const settings=['quality','speed','solid','bob','volume'];
const loadSettings=()=>{
 let state={};try{state=JSON.parse(localStorage.getItem('tsukuyomi:v1'))||{}}catch{}
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)$('bob').checked=false;
 for(let id of settings)if(state[id]!=null&&(id!=='bob'||state.explicitBob===true)){
  const el=$(id);if(el.type==='checkbox')el.checked=!!state[id];else if(el.type!=='select-one'||[...el.options].some(v=>v.value===state[id]))el.value=state[id];
 }
};
function saveSettings(){
 const out={explicitBob:true};for(let id of settings){const el=$(id);out[id]=el.type==='checkbox'?el.checked:el.value}
 try{localStorage.setItem('tsukuyomi:v1',JSON.stringify(out))}catch{}
}
class Experience{
 constructor(){
  initialize();loadSettings();
  this.city=new City();this.pilot=new Pilot(this.city);
  this.engine=new Harbor($('world'));this.engine.ferry=this.city.ferry;this.inputs=new Inputs(this);this.sound=new Soundscape();
  this.map=new Atlas(this.pilot,{hide:()=>this.ui('main'),route:(d,n)=>this.travel(d,n),toast:s=>this.toast(s)});
  this.mode='main';this.ready=false;this.busy=false;this.paused=true;this.ratio=0;this.clock=-.67;this.timer=0;
  this.aperture=0;
  this.door=false;this.lastDoor=-1e4;this.gardenOpen=false;this.lastGarden=-1e4;this.notes=true;this.boot=performance.now();this.frameTimes=[];this.govern=0;
  this.failed=new Map();this.ev=0;this.hal=1;this.liveFPS=0;this.backup=false;this.dynamic=this.engine.small?.81:1;this.lastMotion=0;this.recoverAfter=0;this.stillChanges=0;
  this.weather(0,true);this.initialLens();this.wire();this.configure();this.animate=this.animate.bind(this);
 }
 weather(id,instant=false){
  this.skyMode=id;
  for(const b of document.querySelectorAll('[data-sky]'))b.setAttribute('aria-pressed',String(id===Number(b.dataset.sky)));
  let a=this.engine;
  this.fromLight=a.daylight.slice();this.fadeTime=instant?1:0;
  if(id===3){
   this.solarTime=a.daylight[0]>.5?240:a.daylight[1]>.5?120:0;
  }
  this.tickSky(0);
  if(!instant&&this.mode!=='settings')this.toast(['月夜','茜空 · 黄昏','朝凪 · 清晨','天色轮转 · 6 分钟一周'][id],1400);
 }
 tickSky(dt){
  let a=this.engine,id=this.skyMode;
  let smooth=x=>x*x*(3.-2.*x);
  let x=Number(id===1),y=Number(id===2);
  if(id===3){
   if(this.mode!=='map'&&this.mode!=='settings'&&(this.mode!=='photo'||!this.paused))this.solarTime=(this.solarTime+dt)%360;
   const t=this.solarTime/120,k=Math.floor(t),blend=smooth(clamp((t-k-.29)/.71,0,1));
   x=k===1?blend:k===2?1.-blend:0;
   y=k===0?blend:k===1?1.-blend:0;
  }
  this.fadeTime=Math.min(1,this.fadeTime+dt*(this.mode==='settings'?1.8:.78));
  let blend=smooth(this.fadeTime);
  a.daylight[0]=mix(this.fromLight[0],x,blend);
  a.daylight[1]=mix(this.fromLight[1],y,blend);
 }
 initialLens(){
  const aspect=innerWidth/innerHeight;
  if(aspect<1){
   this.pilot.fov=clamp(52+(1-aspect)*43,53,77);
   this.pilot.yaw=185;this.pilot.pitch=10.3;
  }
 }
 toast(message,duration=2600){
  clearTimeout(this.timer);const node=$('toast');node.textContent=message;node.classList.toggle('visible',!!message);
  this.timer=setTimeout(()=>node.classList.remove('visible'),duration);
 }
 hints(show){
  $('tips').classList.toggle('faded',!show);
  $('tips').inert=!show;
 }
 festivalUI(on){
  $('hanabi').setAttribute('aria-pressed',String(on));$('hanabiTitle').textContent=on?'结束花火':'海上花火';
 }
 festival(){
  const show=this.engine.life?.festival;
  if(!show)return;
  this.seenFestival=true;
  if(show.running){show.stop();this.festivalUI(false);return}
  if(this.mode==='settings')this.ui('main');
  show.begin(this.clock+.25);this.festivalUI(true);
  if(this.mode==='main')this.toast('海上花火  ·  向南望向鸟居外的夜空',2240);
 }
 configure(){
  this.pilot.baseSpeed=Number($('speed').value);
  this.pilot.collision=$('solid').checked;
  this.pilot.noBob=!$('bob').checked;if(this.pilot.noBob)this.pilot.bob=0;
  $('stats').hidden=!$('fps').checked;
  this.sound.level(Number($('volume').value));
  this.sizing=true;
 }
 scale(){
  let q=$('quality').value,engine=this.engine;
  const d=devicePixelRatio||1;
  const w=innerWidth,h=innerHeight;
  let maxPixels=q==='high'?engine.small?2700000:6900000:q==='mid'?1970000:q==='low'?1080000:engine.small?1390000:3500000;
  let s=Math.min(Math.sqrt(maxPixels/Math.max(w*h,1)),d*(q==='high'?1.2:q==='low'?.82:1));
  if(q==='auto')s*=this.dynamic;
  const width=Math.max(2,Math.floor(Math.min(4096,w*s)*.5)*2);
  const height=Math.max(2,Math.floor(Math.min(4096,h*s)*.5)*2);
  const quality=q==='auto'?clamp(this.dynamic+.025,.27,1):q==='high'?1.1:q==='mid'?.73:.38;
  engine.quality=quality;engine.displayAspect=w/h;
  engine.size(width,height,quality>.99?.67:quality>.62?.49:.35);
  this.sizing=false;this.crop();
 }
 resetFps(){this.frameTimes.length=0;this.govern=performance.now();this.stepSeconds=null}
 motionStep(elapsed){
  // A single missed display refresh should not propel the visitor forward.
  // Preserve the long-run pace while spreading an irregular frame interval
  // over neighbouring steps. The festival and the ferry retain their clocks.
  const dt=clamp(elapsed,.001,1/18);
  this.stepSeconds=this.stepSeconds==null?dt:mix(this.stepSeconds,dt,.41);
  return this.stepSeconds;
 }
 adjust(t,dt){
  if(!this.engine.stationary){this.lastMotion=t;this.stillChanges=0;}
  this.frameTimes.push(dt);
  if(t-this.govern<1450)return;
  const times=this.frameTimes;let frames=times.length;
  const avg=times.reduce((s,x)=>s+x,0)/frames;
  let fps=1/Math.max(.001,avg);
  this.liveFPS=fps;
  if($('quality').value==='auto'&&frames>7&&this.mode==='main'&&t-this.boot>3600){
   // Keep the sampling grid fixed when looking at the same subject.
   // Severe overload is the only reason to downscale at rest. A quiet
   // period after a drop keeps the edge filter from cycling on and off.
   const active=t-this.lastMotion<380;
   const prev=this.dynamic,wasHeavy=!!this.engine.coverage;
   let delta=0;
   if(fps<25&&(active||this.stillChanges<2))delta=-.155;
   else if(active&&fps<42)delta=-.08;
   else if(active&&fps>56&&t>this.recoverAfter)delta=.041;
   if(delta<0)this.recoverAfter=t+(wasHeavy?15400:8000);
   this.dynamic=clamp(prev+delta,this.engine.small?.4:.49,this.engine.small?.97:1);
   if(Math.abs(prev-this.dynamic)>.019){this.sizing=true;if(!active)this.stillChanges++}
  }
  let r=this.engine;
  $('stats').textContent=Math.round(fps)+' FPS  ·  '+r.w+' × '+r.h+'\n'+r.pages.size+' / '+r.pageCount+'  ·  '+Math.round(r.memory/1e6)+' MB';
  this.resetFps();
 }
 wire(){
  const e=this.engine;
  $('world').addEventListener('webglcontextlost',event=>{
   event.preventDefault();this.lost=true;
   $('loading').hidden=false;$('loading').classList.remove('leaving');
   $('loadStatus').textContent='正在恢复图形设备';$('loadValue').hidden=true;$('retry').hidden=false;
  });
  $('world').addEventListener('webglcontextrestored',()=>{this.backup=true;this.remember();location.reload()});
  window.addEventListener('resize',()=>{this.sizing=true;this.map.resize()});
  document.addEventListener('visibilitychange',()=>{
   this.sound.pause(document.hidden);this.last=null;this.resetFps();this.inputs.clear();
  });
  const click=(id,fn)=>{$(id).onclick=()=>{if(this.ready&&!this.busy)fn()}};
  for(let b of document.querySelectorAll('[data-sky]'))b.onclick=()=>this.weather(Number(b.dataset.sky));
  click('hanabi',()=>this.festival());
  click('lightFloat',()=>this.launchLight());
  click('cast',()=>this.cast());click('fly',()=>this.fly());click('walk',()=>this.walk());
  click('sound',()=>this.toggleSound());click('fullscreen',()=>this.full());
  click('menu',()=>this.ui('settings'));click('scrim',()=>this.ui('main'));click('closeMenu',()=>this.ui('main'));
  click('clean',()=>this.ui('clean'));click('showUI',()=>this.ui('main'));
  click('openMap',()=>this.ui('map'));click('photo',()=>this.ui('photo'));click('closePhoto',()=>this.ui('main'));
  click('reverse',()=>this.inputs.reverse());click('home',()=>this.home());click('film',()=>this.film());click('pinLink',()=>this.share());click('endTrip',()=>this.manual());click('faceRoad',()=>this.inputs.faceRoad());
  click('aperture',()=>{
   if(!this.aperture)this.focusAt(innerWidth*.5,innerHeight*.5,1);
   else{this.aperture=(this.aperture+1)%stops.length;this.showStop();}
  });
  click('ratio',()=>{this.ratio=(this.ratio+1)%3;this.crop()});
  click('freeze',()=>{
   this.paused=!this.paused;$('freeze').setAttribute('aria-pressed',String(this.paused));
   icon($('freeze').firstElementChild,this.paused?'pause':'play');this.toast(this.paused?'时间已定格':'时间继续流动');
  });
  click('grid',()=>{
   const on=$('grid').getAttribute('aria-pressed')!=='true';
   $('grid').setAttribute('aria-pressed',String(on));$('thirds').style.display=on?'block':'none';
  });
  click('snap',()=>this.capture());
  $('lens').oninput=()=>{this.pilot.fov=Number($('lens').value);this.syncLens()};
  $('ev').oninput=()=>{this.ev=Number($('ev').value);$('evLabel').textContent=(this.ev>0?'+':'')+this.ev.toFixed(2)};
  $('hal').oninput=()=>{this.hal=Number($('hal').value);$('halLabel').textContent=Math.round(this.hal*100)+'%'};
  for(let id of [...settings,'fps'])$(id).onchange=()=>{this.configure();saveSettings()};
  $('volume').oninput=()=>this.sound.level(Number($('volume').value));
  document.addEventListener('fullscreenchange',()=>{
   icon($('fullscreen').firstElementChild,document.fullscreenElement?'exit':'full');
   $('fullscreen').dataset.tip=document.fullscreenElement?'退出全屏 · G':'全屏 · G';
  });
  if(!document.fullscreenEnabled)$('fullscreen').hidden=true;
 }
 async full(){
  try{if(document.fullscreenElement)await document.exitFullscreen();else await $('view').requestFullscreen({navigationUI:'hide'})}
  catch{this.toast('当前窗口不支持全屏，可按 H 隐藏界面')}
 }
 async toggleSound(){
  const on=!this.sound.on;let b=$('sound');
  try{
   await this.sound.enable(on);
   icon(b.firstElementChild,on?'sound':'mute');
   b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',b.dataset.tip=on?'关闭声音':'开启声音');
   if(on)this.toast('《川音》  ·  环境声已开启');
  }catch(e){this.sound.on=false;this.sound.preparing=null;this.toast('声音尚未载入，请重试');console.warn(e)}
 }
 ui(mode){
  if(this.busy||!this.ready)return;
  const prev=this.mode;
  this.inputs.clear();this.inputs.unlock();
  this.mode=mode;
  if(mode==='photo')this.showStop();
  else {this.engine.fStop=0;$('focusMark').hidden=true;}
  if(mode==='map')this.engine.cinema.tick(this.pilot.p,this.sound,true);
  let view=$('view');
  view.classList.toggle('photo',mode==='photo');view.classList.toggle('clean',mode==='clean');
  view.classList.toggle('panel',mode==='settings'||mode==='map');
  $('showUI').hidden=mode!=='clean'||!this.engine.small;
  $('drawer').hidden=$('scrim').hidden=mode!=='settings';
  $('atlas').hidden=mode!=='map';this.map.live=mode==='map';
  $('photoMode').hidden=mode!=='photo';
  $('hud').inert=mode!=='main';
  if(mode==='map'){
   if(this.pilot.auto)this.manual();
   this.map.show();$('closeMap').focus({preventScroll:true});
  }else if(mode==='settings')$('closeMenu').focus({preventScroll:true});
  else{
   $('world').focus({preventScroll:true});
   if(mode==='photo'){this.manual();this.syncLens();this.crop();}
  }
  if(prev==='map'||prev==='settings')this.resetFps();
  this.toast('');this.refresh();
 }
 showStop(){
  const e=this.engine,d=e.focus;
  e.fStop=stops[this.aperture];
  $('stopValue').textContent=e.fStop?'ƒ / '+e.fStop.toFixed(1):'全景深';
  $('focusRead').textContent=e.fStop?(d>440?'焦点 ∞':'焦点 '+d.toFixed(d<10?2:1)+' m'):'轻点画面对焦';
 }
 walkAt(x,y){
  const p=this.pilot,a=this.engine;
  if(this.mode!=='main'||this.busy||p.mode!=='walk'||this.inputs.joyId!==null&&this.inputs.joyId!==undefined)return;
  const cam=p.camera,{R,U,F}=axes(cam);
  if(p.aboard){this.toast(this.engine.small?'用摇杆在甲板上走动，点飞行可离船':'在甲板上用 WASD 走动，按 F 可离船',1650);return}
  const u=x/innerWidth,v=y/innerHeight;
  // The current framebuffer contains axial camera distance (not ray length).
  // Reconstruct the visible surface. A navigable shoal can be selected, deep water cannot.
  const depth=a.distanceAt(u,v);
  let f=Math.tan(cam.fov*radians*.5);
  let hit=cam.p.map((s,j)=>s+depth*(F[j]+(2*u-1)*(a.w/a.h)*f*R[j]+(1-2*v)*f*U[j]));
  const goal=depth<180?this.city.nearest(hit[0],hit[1],.349):null;
  if(!goal||Math.abs(this.city.floor(...goal)-hit[2])>.32){
    this.toast('请双击路面、台阶、地板或浅湖',1450);return;
  }
  if(sep(goal,p.p)<.396)return;
  const route=this.city.route(p.p,goal);
  if(!route||route.length<2||sep(route.at(-1),goal)>.33||sep(route[0],p.p)>.17){
    this.toast('这里无法步行到达',1200);return;
  }
  this.manual();this.inputs.clear();this.map.clear();
  this.map.stops=[{loc:goal,label:'自选位置',segment:route,start:p.p.slice(0,2)}];
  this.map.plan();
  if(!this.map.guide||!p.startRoute(this.map.guide,this.map.label)){this.map.clear();return;}
  this.travel(this.map.len,this.map.label);
 }
 focusAt(x,y,which){
  this.engine.focus=this.engine.distanceAt(x/innerWidth,y/innerHeight);
  this.aperture=which||this.aperture||2;
  this.showStop();
  const box=$('focusMark');box.hidden=false;
  box.style.left=x+'px';box.style.top=y+'px';clearTimeout(this.fadeFocus);
  box.animate([{opacity:0,scale:1.3},{opacity:1,scale:1,offset:.16},{opacity:.96,offset:.66},{opacity:0}],{duration:1280,fill:'forwards'});
  this.fadeFocus=setTimeout(()=>{box.hidden=true;box.getAnimations().forEach(a=>a.cancel())},1320);
 }
 syncLens(){$('lens').value=this.pilot.fov;$('lensLabel').textContent=Math.round(this.pilot.fov)+'°'}
 crop(){
  let [W,H,label]=formats[this.ratio],w=Math.min(innerWidth,innerHeight*W/H),h=w*H/W;
  Object.assign($('crop').style,{width:w+'px',height:h+'px',left:(innerWidth-w)*.5+'px',top:(innerHeight-h)*.5+'px'});
  $('ratio').textContent=label;$('pictureSize').textContent=W+' × '+H;
 }
 refresh(){
  const f=this.pilot.mode==='fly';
  $('fly').setAttribute('aria-pressed',String(f));$('walk').setAttribute('aria-pressed',String(!f));
  $('vertical').hidden=!f;
  $('hintFly').innerHTML=f?'<kbd>E</kbd> <kbd>Q</kbd> 升降':'<kbd>F</kbd> 起飞';
  $('activeTrip').hidden=!this.pilot.auto;
  $('faceRoad').hidden=!this.pilot.auto?.free;
  if(this.pilot.auto)this.hints(false);
 }
 manual(){
  this.inputs.twist=null;
  if(!this.pilot.auto)return;
  this.map.remaining();this.pilot.stop();this.refresh();this.toast('已切回自由探索',1300);
 }
 fly(){
  this.manual();this.pilot.takeOff();this.refresh();this.toast(this.engine.small?'用右侧按钮升降':'飞行  ·  E 上升，Q 下降或潜水，Shift 加速');
 }
 walk(){
  this.manual();if(this.pilot.mode==='walk')return;
  const [x,y,z]=this.pilot.p;
  if(z<0){this.toast(this.engine.small?'按住上升键浮出水面后再落地':'按住 E 浮出水面后再落地');return}
  if(this.pilot.landing){this.pilot.stop();this.toast('已取消降落');return}
  const result=this.pilot.land();
  if(result!=='ok'){
   this.toast(({under:'还在桥面下方，先飞到上面再降落',off:'请飞到道路或回廊上方',blocked:'降落路线被挡住了，请先飞到开阔处',loading:'正在加载建筑轮廓，请稍候'})[result]);return;
  }
  this.refresh();this.toast(this.pilot.landing?'正在降落，移动可取消':'已切换为步行');
 }
 cast(){
  const ship=this.city.ferry,p=this.pilot;
  if(!ship.depart(p)){
   if(!ship.sailing)this.toast(p.aboard?'再往甲板中央走两步':'从望月楼东边的天渡栈桥登船',1900);
   return;
  }
  this.map.clear();this.sound.play(5,.176,0,.757);
  this.hints(false);$('cast').hidden=true;$('world').focus({preventScroll:true});
  this.toast(this.engine.small?'天渡丸离港  ·  回头看城，点飞行可离船':'天渡丸离港  ·  回头看城，按 F 随时飞离',3200);
 }
 launchLight(){
  const p=this.pilot,stream=this.engine.life.current;
  if(!p.wading){this.toast('从长桥两侧的台阶走进浅湖，就可以放灯了',2370);return}
  this.manual();
  if(stream.release(p,this.clock)){
   this.sound.play(5,.084,.18,1.076);
   this.sound.splash(.159,-.16,1.);
   if(stream.serial===1)this.toast(this.engine.small?'向下看，浅蓝色纸灯正顺水漂去':'向下看，浅蓝色纸灯正顺水漂去  ·  按 C 俯身',2650);
  }else if(this.clock-stream.last>.5)this.toast('往开阔的水面走几步再放灯',1860);
 }
 shallowUI(){
  const p=this.pilot,lake=p.wading;
  let on=lake&&!p.auto;
  if(on)this.hints(false);
  if($('lightFloat').hidden===on)$('lightFloat').hidden=!on;
  if(!lake){this.shore=false;return}
  if(!this.shore&&!p.auto&&!p.arrived&&this.mode==='main'){
   this.toast(this.engine.small?'青色水纹以内都能步行，点下方放灯':'青色水纹以内都能步行  ·  按 J 放灯',2400);
  }
  this.shore=true;
  if(!p.auto&&this.mode==='main'&&!this.rimTip){
   let [x,y]=p.p;
   if(Math.pow(Math.abs((x+1.75)/36.1),3)+Math.pow(Math.abs((y+57.9)/44.53),3)>.94){
    this.rimTip=true;
    this.toast(this.engine.small?'前面是深水，点飞行后可以潜水':'前面是深水  ·  按 F 飞行，Q 潜水',2550);
   }
  }
 }
 shipUI(){
  const p=this.pilot,ship=this.city.ferry,quay=ship.approach(p);
  if(quay&&!this.onPier&&!this.leftBoat){
   this.toast(ship.sailing?'天渡丸正在环湾，约 '+Math.ceil(126-ship.t)+' 秒后返航':'沿短桥走上天渡丸，在甲板上就能启航',3160);
  }
  if(ship.arrived){
   ship.arrived=false;
   if(p.aboard||quay){
    this.sound.play(4,.158,0,.887);
    this.toast(p.aboard?'已靠岸  ·  向西穿过牌楼即可下船':'天渡丸已靠岸，可以登船',3100);
   }
  }
  this.onPier=quay;this.leftBoat=p.aboard;
  const ready=ship.canStart(p);
  if(ready)this.hints(false);
  if($('cast').hidden===ready)$('cast').hidden=!ready;
 }
 home(){
  this.engine.life?.current.clear();this.shore=false;this.city.ferry.reset();  this.engine.life?.festival?.stop();this.festivalUI(false);
  this.pilot.stop();Object.assign(this.pilot,new Pilot(this.city));this.initialLens();this.clock=-.68;this.map.clear();this.map.trailLast=null;this.engine.acc=0;
  this.ui('main');this.configure();this.hints(true);this.toast('回到长桥  ·  转身向北可前往花街');
 }
 film(){
  this.engine.life?.current.clear();this.shore=false;this.city.ferry.reset();this.ui('main');this.map.clear();this.engine.life?.festival?.stop();this.festivalUI(false);this.pilot.startFilm();this.clock=-55/24;this.engine.acc=0;
  $('tripLabel').textContent='随镜漫游';this.refresh();this.toast('移动或拖动画面即可接管视角');
 }
 travel(len,label){
  this.routeLength=len;this.tourLabel=label;
  this.refresh();this.toast(this.engine.small?'拖动环顾，推动摇杆自行走动':'拖动环顾，按 W A S D 自行走动',2200);
 }
 progress(){
  const p=this.pilot,run=p.auto;if(!run)return;
  if(run.type==='film'){
   $('tripProgress').value=run.elapsed/60;
   $('tripLabel').textContent='随镜漫游 · '+Math.ceil(60-run.elapsed)+' 秒';
  }else{
   const {route,i}=run;
   let distance=i<route.length?sep(p.p,route[i]):0;for(let j=i+1;j<route.length;j++)distance+=sep(route[j-1],route[j]);
   $('tripProgress').value=1-distance/this.routeLength;
   let m=this.map;
   const name=m.stops.length>1?(m.passed+1)+' / '+m.stops.length+'  '+m.stops[m.passed].label:this.tourLabel;
   $('tripLabel').textContent=name+' · '+Math.ceil(distance)+' 米';
  }
 }
 state(){
  const p=this.pilot;
  return [...p.p,turn(p.yaw),p.pitch,p.fov,p.mode==='fly'?1:0,this.skyMode,this.solarTime||0,...(p.aboard||this.city.ferry.sailing?[this.city.ferry.t,p.aboard?1:0]:[])].map(v=>Number(v.toFixed(3))).join(',');
 }
 remember(){try{sessionStorage.setItem('restore',this.state())}catch{}}
 restore(){
  let p=this.pilot,hash=location.hash.slice(1),s=hash.startsWith('here=')?hash.slice(5):'';
  try{
   const q=sessionStorage.getItem('restore');if(q){s=q;sessionStorage.removeItem('restore');this.dynamic=.48}
  }catch{}
  if(!s)return;
  const a=s.split(',').map(Number);if(![7,9,11].includes(a.length)||!a.every(Number.isFinite))return;
  const [x,y,z,yaw,pitch,fov,fly]=a;
  if(Math.abs(x)>169||y<-132||y>258||z< -6.14||z>174)return;
  this.hints(false);
  if(a.length>=9&&Number.isInteger(a[7])&&a[7]>=0&&a[7]<4){
   this.weather(a[7],true);if(a[7]===3)this.solarTime=clamp(a[8],0,359.999);
   this.tickSky(0);
  }
  p.p=[x,y,z];p.yaw=turn(yaw);p.pitch=clamp(pitch,-88,88);p.fov=clamp(fov,16,91);
  p.mode=fly||z<0||(this.city.cell(x,y)>>10)<9||Math.abs(z-this.city.floor(x,y)-1.6)>.88?'fly':'walk';
  if(a.length===11){
   const ship=this.city.ferry,t=a[9];
   if(t>0&&t<126){ship.pose(t);ship.sailing=true}
   const [u,v,h]=ship.local(x,y,z);
   if(a[10]===1&&h>.87&&h<1.82&&(ship.deck(u,v,.002)||!ship.sailing&&Math.abs(u)<1&&v>=3.5&&v<4.94)){
    p.aboard=true;p.mode='walk';
   }
  }
 }
 async share(){
  let link=location.href.split('#')[0]+'#here='+this.state();
  try{await navigator.clipboard.writeText(link);this.toast('已复制当前位置和视角') }
  catch{prompt('复制当前位置链接',link)}
 }
 async capture(){
  if(this.busy)return;
  this.busy=true;this.inputs.clear();$('snap').disabled=true;
  let engine=this.engine,[W,H]=formats[this.ratio],q=engine.quality;
  let oldTime=this.clock;
  try{
   this.toast('正在渲染照片…',1700);
   const shutter=$('shutter');
   shutter.width=engine.w;shutter.height=engine.h;
   engine.draw(this.pilot.camera,oldTime);
   shutter.getContext('2d',{alpha:false}).drawImage(engine.canvas,0,0);
   shutter.hidden=false;$('photoProgress').value=0;$('photoProgress').hidden=false;
   $('strip').inert=true;
   await nextFrame();
   const cam=this.pilot.camera;
   cam.fov=2*Math.atan(Math.tan(cam.fov*radians*.5)*Math.min(1,innerWidth/innerHeight*H/W))/radians;
   const key=priority(cam.p,[0,0],cam.yaw);
   const resident=selectPages(key,engine.small,true);
   const lensPages=engine.small?resident:key.filter((v,i)=>i<10||v[2]<73.);
   reclaim(engine,key,resident,241e6);
   await Promise.all(lensPages.map(([id])=>engine.page(id)));
   engine.capture=true;engine.quality=1.12;engine.fullLens=this.pilot.camera.fov;
   // The portable camera uses guarded sub-frusta to stay within the mobile
   // framebuffer budget. Exposure and the entrance pupil stay constant.
   const tiles=engine.small||engine.g.getParameter(engine.g.MAX_TEXTURE_SIZE)<3840?2:1;
   const n=engine.shotCount=engine.ext?(engine.fStop?(tiles>1?26:77):(tiles>1?10:16)):1;
   const w=W/tiles,h=H/tiles,guard=tiles>1?126:0,tw=w+2*guard,th=h+2*guard;
   let output=engine.canvas;
   if(tiles>1){output=document.createElement('canvas');output.width=W;output.height=H;}
   const tileLens=2*Math.atan(Math.tan(cam.fov*radians*.5)*th/H)/radians;
   engine.size(tw,th,tiles>1?.57:.72);
   for(let row=0;row<tiles;row++)for(let col=0;col<tiles;col++){
    let x=col*w-guard,y=row*h-guard;
    engine.gate=[tw/W,th/H,x/W,1-(y+th)/H];
    engine.shift=[(W-2*x-tw)/tw,(2*y+th-H)/th];
    engine.acc=0;
    const tile={...cam,fov:tileLens};
    for(let i=0;i<n;i++){
     if(i%4===0){
      const f=((row*tiles+col)*n+i+1)/(tiles*tiles*n);
      $('photoProgress').value=f;$('pictureSize').textContent='曝光中  '+Math.round(f*100)+'%';
      await nextFrame();
      if(this.lost)throw Error('图形设备正在恢复');
     }
     engine.shotIndex=i;engine.draw(tile,oldTime);
     // Limit transient allocations on tile-based GPUs. Let the compositor
     // and other applications run while two samples complete.
     if(i+1<n&&(i&1)===1){
      const g=engine.g,sync=g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE,0);
      if(sync){
       g.flush();
       try{
        while(!g.isContextLost()&&g.clientWaitSync(sync,0,0)===g.TIMEOUT_EXPIRED)await nextFrame();
       }finally{g.deleteSync(sync)}
      }
     }
    }
    if(output!==engine.canvas)output.getContext('2d',{alpha:false}).drawImage(engine.canvas,guard,guard,w,h,col*w,row*h,w,h);
   }
   $('photoProgress').value=1;
   let blob=await new Promise(resolve=>output.toBlob(resolve,'image/jpeg',.982));
   if(output!==engine.canvas)output.width=output.height=1;
   if(!blob||blob.size<3000)throw Error('照片生成失败');
   let href=URL.createObjectURL(blob);let link=document.createElement('a');
   link.href=href;link.download='月读_'+(this.pilot.aboard?'天渡丸':locationTitle(cam.p))+'_'+W+'x'+H+'_'+Date.now()+'.jpg';
   document.body.appendChild(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(href),120000);this.toast('照片已生成  ·  '+W+' × '+H);
  }catch(e){this.toast('当前图形设备无法输出大图，请降低画质重试');console.warn(e)}
  finally{
   engine.capture=false;engine.acc=0;engine.fullLens=null;engine.gate=null;engine.shift=null;engine.quality=q;
   this.busy=false;$('snap').disabled=false;$('strip').inert=false;
   this.scale();this.resetFps();this.last=null;
   if(!this.lost)engine.draw(this.pilot.camera,oldTime);
   $('shutter').hidden=true;$('shutter').width=$('shutter').height=1;$('photoProgress').hidden=true;
  }
 }
 async load(){
  const a=this.engine;
  let step=0,received=0,total=1,again=0;
  const sheets=()=>firstSheets(this.pilot.p);
  const show=()=>{
   const bar=$('loadBar');
   const fraction=step===1?1:Math.min(.98,received/total*.89+step*.11);
   bar.value=Math.max(fraction,bar.value);
   $('loadValue').textContent=(again?'正在重连 · ':'')+Math.floor(bar.value*100)+'%　·　'+(received/1e6).toFixed(1)+' MB';
   $('loadStatus').textContent=step===1?'长夜已至':bar.value>.912?'正在唤醒鲸群':bar.value>.625?'正在点亮街巷':bar.value>.26?'正在铺开月读湾':'正在点亮海上鸟居';
  };
  const meter=beginTransfer(a,sheets(),(n,size,retries)=>{received=n;total=size;again=retries;show()});
  try{
   const ground=this.city.ground().then(()=>{
    this.restore();
    const parts=sheets();meter.plan(parts);
    return Promise.all(parts.map(([id])=>a.page(id)));
   });
   const pipe=a.setup(v=>{step=v*.67;show()});
   warm(['world/life.bin','world/chorus.bin','world/drift.bin','world/tide.bin']);
   const life=pipe.then(async()=>{
    this.city.hull=a.tide.hull;
    const beings=new Life(a);
    await beings.setup();a.life=beings;step=.89;show();
   });
   await Promise.all([ground,life,this.city.air()]);
   this.scale();this.refresh();
   const [px,py,pz]=this.pilot.p;
   a.gardenDoor=Math.hypot(px-81.28,py-13.19)<3.88&&pz>0&&pz<4.34?0:1;
   a.draw(this.pilot.camera,this.clock);
   if(a.g.getError()!==a.g.NO_ERROR)throw Error('浏览器无法完成图形初始化');
   step=1;show();
  }finally{meter.stop()}
  await nextFrame();
  this.ready=true;this.resetFps();requestAnimationFrame(this.animate);
  this.stream();
  await delay(270);$('loading').classList.add('leaving');
  await delay(710);$('loading').hidden=true;
  if(this.mode==='main')$('world').focus({preventScroll:true});
 }
 async stream(){
  const a=this.engine;
  for(;;){
   if(this.lost)return;
   if(document.hidden||this.busy){await delay(650);continue;}
   const order=priority(this.pilot.p,this.pilot.vel,this.pilot.yaw,a.pages);
   const wanted=selectPages(order,a.small);
   reclaim(a,order,wanted);
   const now=performance.now();
   const target=wanted.filter(([id])=>!a.pages.has(id)&&(this.failed.get(id)||0)<now);
   if(!target.length){
    if(!a.small&&a.pages.size===a.pageCount)return;
    await delay(300);continue;
   }
   await Promise.all(target.slice(0,a.small?1:2).map(async([id])=>{
    try{await a.page(id);this.failed.delete(id)}
    catch(e){this.failed.set(id,performance.now()+5600);console.warn(e)}
   }));
   await nextFrame();
  }
 }
 animate(now){
  if(this.lost)return;
  requestAnimationFrame(this.animate);
  if(this.busy||document.hidden)return;
  let elapsed=this.last==null?1/60:(now-this.last)*.001;
  this.last=now;
  if(this.mode==='map'){this.map.draw();return;}
  if(this.mode==='settings'&&this.lastDraw&&now-this.lastDraw<90)return;
  if(this.sizing)this.scale();
  this.lastDraw=now;
  let dt=clamp(elapsed,.0001,.068);
  let p=this.pilot,a=this.engine;
  this.tickSky(dt);
  if(this.mode!=='settings'){
   const film=p.auto?.type==='film',auto=p.auto;
   if(this.mode!=='photo'||!this.paused)this.city.ferry.advance(dt,p);
   const walkTime=film?dt:this.motionStep(dt);
   p.tick(walkTime,this.inputs.tick(walkTime));this.map.advance();this.map.record();
   if(p.setdown){
    this.refresh();this.toast(p.setdown==='done'?'已切换为步行':'已取消降落',1100);p.setdown=null;
   }
   if(auto&&!p.auto){
    this.refresh();
    if(film)this.toast('巡游结束，可以从这里继续探索');
    else {this.toast('已抵达 '+this.tourLabel);this.map.clear();p.arrived=false;}
   }
   this.progress();this.shipUI();this.shallowUI();
   if(this.mode!=='photo'||!this.paused){this.clock+=dt;a.life?.current.foot(p,this.clock)}
   const [x,y,z]=p.p;
   let open=Math.hypot(x-69.8,y+16.296)<3.65&&z<5.2||x>64&&x<75.7&&y>-17.2&&y<-4.1&&z<5.3;
   if(open)this.lastDoor=now;
   this.door=open||now-this.lastDoor<1800;
   a.door=mix(a.door,this.door?0:1,1-Math.exp(-dt*5.7));
   const gardenDist=Math.hypot(x-81.28,y-13.19);
   if(gardenDist<3.88&&z<4.34&&z>0)this.lastGarden=now;
   const opening=now-this.lastGarden<2070;
   if(opening!==this.gardenOpen&&gardenDist<7.92&&z<6.24)this.sound.play(0,.156,.25,opening?.958:.893);
   this.gardenOpen=opening;
   a.gardenDoor=mix(a.gardenDoor,opening?0:1,1-Math.exp(-dt*6.2));
   if(gardenDist<1.62&&opening)a.gardenDoor=Math.min(a.gardenDoor,(gardenDist/1.62)**3);

   if(z<-.32&&this.mode==='main'&&!this.diveTip){
    this.diveTip=true;this.toast(this.engine.small?'水下  ·  按住上升键浮出水面':'水下  ·  按住 E 浮出水面');
   }
   const show=a.life?.festival;
   if(show){
    if(!this.seenFestival&&this.mode==='main'&&!p.auto&&this.clock>7.4&&a.daylight[0]+a.daylight[1]<.08&&y<-15&&Math.abs(x)<36&&z>0&&z<37&&Math.abs(turn(p.yaw-180))<32&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     this.seenFestival=true;show.begin(this.clock);this.festivalUI(true);
    }
    if(show.running){
     show.stage(this.clock,p,this.sound);
     if(!show.running)this.festivalUI(false);
    }
   }
   this.sound.tick(p,dt,this.door,this.clock);
  }
  a.exposure=-.29+this.ev+.12*clamp((p.p[2]-16)/35,0,1)-.095*a.daylight[0]-.255*a.daylight[1];
  a.bloom=(.92-.14*a.daylight[0]-.26*a.daylight[1])*this.hal;
  a.cinema.tick(p.p,this.sound,this.mode==='photo'&&this.paused);
  a.draw(p.camera,this.clock);
  this.map.drawHUD(now,this.mode);
  if(this.mode==='main')this.adjust(now,elapsed);
 }
}
function fail(e){
 console.error(e);$('loading').hidden=false;$('loading').classList.remove('leaving');
 $('loadBar').hidden=true;$('loadValue').hidden=true;$('retry').hidden=false;
 $('loadStatus').textContent=String(e.message||e).includes('WebGL')?'请开启浏览器的图形加速，再载入月读。':'场景暂未载入完整，请检查连接后重试。';
}
$('retry').onclick=()=>location.reload();
try{const app=new Experience();app.load().catch(fail)}catch(e){fail(e)}
