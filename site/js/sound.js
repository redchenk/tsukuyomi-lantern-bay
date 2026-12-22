import {binary,clamp,radians} from './gpu.js';
const records=[[0,1.06],[1.09,.51],[1.61,.58],[2.25,2.99],[5.26,2.86],[8.14,3.83],[12,1.54],[13.6,2.39]];
const bells=[[-51.25,159.29,8.86],[50.876,162.35,7.71],[56.221,163.,7.69],[103.42,153.5,26.149],[4,-33],[3,4],[-4,38],[4,61],[-51,21],[46,29],[68,-16],[49,-12],[-42,58],[3,102],[-4,164],[0,-76],[88,95,10],[88,212,10],[95.6,153.5,26.6],[-11,233.81,8.7],[-5,233.81,8.7],[0,233.81,8.7],[5,233.81,8.7],[11,233.81,8.7],[-106.,106.872,3.32],[-82.74,94.19,8.42],[-82.74,119.,8.42]];
export class Soundscape{
 constructor(){
  this.on=false;this.volume=.65;this.data=null;this.door=false;this.step=0;this.chime=1;this.drop=3;this.foot=0;
 }
 gain(v,target){
  const n=this.ctx.createGain();n.gain.value=v;n.connect(target||this.ctx.destination);return n;
 }
 async prepare(){
  const c=this.ctx;
  const load=async file=>c.decodeAudioData(await binary('audio/'+file+'.m4a'));
  const [music,water,wood]=await Promise.all([load('river'),load('water'),load('wood')]);
  this.data=wood;
  // A quiet band of pink wind rises with the hull. Two differently
  // coloured bands share a seamless noise bed, leaving the score clear.
  const gust=c.createBuffer(2,c.sampleRate*5,c.sampleRate);
  let seed=489333;
  for(let j=0;j<2;j++){
    const s=gust.getChannelData(j);let pink=0;
    for(let k=0;k<s.length;k++){
     seed=(Math.imul(1664525,seed)+1013904223)>>>0;
     pink=.965*pink+.11*(seed/2147483648-1);s[k]=pink;
    }
  }
  this.spray=gust;
  const wind=c.createBufferSource();wind.buffer=gust;wind.loop=true;
  this.air=this.gain(0,this.master);
  this.breeze=c.createBiquadFilter();this.breeze.type='bandpass';this.breeze.frequency.value=251;this.breeze.Q.value=.777;
  wind.connect(this.breeze);this.breeze.connect(this.air);wind.start();this.oar=-1;
  this.score=this.gain(this.volume,this.master);this.sea=this.gain(0,this.master);
  for(const [buffer,n]of [[music,this.score],[water,this.sea]]){
   const track=c.createBufferSource();track.buffer=buffer;track.loop=true;track.connect(n);track.start();
  }
 }
 async enable(on){
  if(!this.ctx){this.ctx=new (window.AudioContext||window.webkitAudioContext)();this.muffle=this.ctx.createBiquadFilter();this.muffle.type='lowpass';this.muffle.frequency.value=21600;this.muffle.Q.value=-.5;
   this.muffle.connect(this.ctx.destination);this.master=this.gain(0,this.muffle);this.under=false;}
  this.on=on;
  if(on){
   const resuming=this.ctx.resume();
   if(!this.data){this.preparing=this.preparing||this.prepare();await this.preparing;}
   await resuming;
  }
  this.master.gain.setTargetAtTime(this.on?.88:0,this.ctx.currentTime,.14);
  if(!on)setTimeout(()=>{if(!this.on)this.ctx.suspend()},650);
 }
 level(v){this.volume=v;if(this.score)this.score.gain.setTargetAtTime(v,this.ctx.currentTime,.2)}
 pause(s){if(this.ctx&&this.on){if(s)this.ctx.suspend();else this.ctx.resume().catch(()=>{})}}
 play(i,gain,pan=0,rate=1){
  if(!this.on||!this.data||gain<.0005)return;
  const c=this.ctx,a=c.createBufferSource(),n=this.gain(gain,this.master);
  const p=c.createStereoPanner();p.pan.value=clamp(pan,-1,1);a.buffer=this.data;a.playbackRate.value=rate;
  a.connect(p);p.connect(n);a.start(0,records[i][0],records[i][1]);
  a.onended=()=>{a.disconnect();p.disconnect();n.disconnect()};
 }
 splash(gain,pan=0,rate=1){
  if(!this.on||!this.spray)return;
  let c=this.ctx,t=c.currentTime;
  let s=c.createBufferSource(),f=c.createBiquadFilter(),p=c.createStereoPanner(),g=this.gain(.00001,this.master);
  p.pan.value=pan;s.buffer=this.spray;s.playbackRate.value=rate;
  f.type='bandpass';f.frequency.setValueAtTime(376.*rate,t);f.Q.value=.639;
  f.frequency.exponentialRampToValueAtTime(2274.*rate,t+.041);f.frequency.exponentialRampToValueAtTime(680.*rate,t+.196);
  g.gain.linearRampToValueAtTime(gain,t+.016);g.gain.exponentialRampToValueAtTime(.00001,t+.412);
  s.connect(f);f.connect(p);p.connect(g);s.start(t,Math.random()*3.34);s.stop(t+.451);
  s.onended=()=>{s.disconnect();p.disconnect();g.disconnect();f.disconnect()};
  for(let j=0;j<3;j++){
   const o=c.createOscillator(),vol=this.gain(.000001,p);

   let z=t+.043*j+.054*Math.random(),freq=rate*(380+221*j+Math.random()*240);
   o.frequency.setValueAtTime(freq,z);
   o.frequency.exponentialRampToValueAtTime(freq*1.414,z+.058);
   vol.gain.setValueAtTime(.000001,z);vol.gain.linearRampToValueAtTime(gain*.026,z+.0023);
   vol.gain.exponentialRampToValueAtTime(.000001,z+.078);
   o.connect(vol);o.start(z);o.stop(z+.09);
   o.onended=()=>{o.disconnect();vol.disconnect()};
  }
 }
 strike(gain,pan,rate=1,offset=0){
  const c=this.ctx,t=c.currentTime+offset,p=c.createStereoPanner();
  p.pan.value=clamp(pan,-1,1);p.connect(this.master);
  // Radial membrane modes, a short stick transient and body resonance.
  const modes=[[64.7,1.5,.73],[101.8,1.17,.481],[137.9,.793,.233],[196.,.486,.25],[373.,.179,.189],[701.,.087,.132]];
  let active=modes.length;
  for(let [hz,decay,energy]of modes){
   const osc=c.createOscillator(),out=c.createGain(),f=hz*rate;
   osc.frequency.setValueAtTime(f*1.18,t);
   osc.frequency.exponentialRampToValueAtTime(f,t+.076);
   out.gain.setValueAtTime(.00001,t);
   out.gain.exponentialRampToValueAtTime(Math.max(.00001,gain*energy),t+.005);
   out.gain.exponentialRampToValueAtTime(.00001,t+decay);
   osc.connect(out);out.connect(p);osc.start(t);osc.stop(t+decay+.017);
   osc.onended=()=>{osc.disconnect();out.disconnect();if(--active===0)p.disconnect()};
  }
 }
 farChime(level,pan,index){
  if(!this.on||!this.data)return;
  const c=this.ctx;
  if(!this.afterglow){
   // A diffuse stereo field is heard after the light, at listener distance.
   let n=Math.floor(c.sampleRate*2.38);
   this.afterglow=c.createBuffer(2,n,c.sampleRate);
   for(let ch=0;ch<2;ch++){
    let row=this.afterglow.getChannelData(ch),low=0,mid=0,roll=0,grain=0;
    for(let i=0;i<n;i++){
     let t=i/c.sampleRate,white=Math.random()*2-1;
     low+=Math.min(.48,659/c.sampleRate)*(white-low);
     mid+=Math.min(.7,3893/c.sampleRate)*(white-mid);roll+=.013*(low-roll);
     if(Math.random()<.0019)grain=Math.random();
     grain*=.972;
     let body=(low*3.11+roll*5.75)*(.47+Math.exp(-t*9.4))+mid*.419*Math.exp(-t*4);
     let echo=Math.sin(6.283*t*(41+13*Math.exp(-t*7)))+.33*Math.sin(6.283*t*93);
     row[i]=Math.tanh(body+echo*.227+grain*white*.663)*Math.min(1,t/.011)*Math.exp(-2.206*t)*Math.min(1,(2.38-t)*8);
    }
   }
  }
  let voice=c.createBufferSource(),p=c.createStereoPanner(),env=this.gain(level,this.master);
  p.pan.value=clamp(pan,-1,1);
  voice.buffer=this.afterglow;voice.playbackRate.value=.81+.047*(index%8);voice.connect(p);p.connect(env);
  voice.onended=()=>{voice.disconnect();p.disconnect();env.disconnect()};
  voice.start();
 }
 knock(strength,pan){
  const c=this.ctx,start=c.currentTime,sp=c.createStereoPanner();
  sp.pan.value=clamp(pan,-1,1);sp.connect(this.master);
  const bands=[[686,.94,.13],[1123,.56,.097],[1634,.29,.082],[3095,.247,.068],[4247,.089,.034]];
  let busy=bands.length;
  for(let [freq,amp,width]of bands){
   const ring=c.createOscillator(),g=this.gain(.00001,sp);
   ring.frequency.setValueAtTime(freq*1.122,start);ring.frequency.exponentialRampToValueAtTime(freq,start+.027);
   g.gain.linearRampToValueAtTime(strength*amp,start+.0016);
   g.gain.exponentialRampToValueAtTime(.00001,start+width*3.31);
   ring.connect(g);ring.start(start);ring.stop(start+width*4);
   ring.onended=()=>{g.disconnect();ring.disconnect();if(!--busy)sp.disconnect()};
  }
 }
 tick(pilot,dt,door,seconds=0){
  if(!this.on||!this.data)return;
  const [x,y,z]=pilot.p,yaw=pilot.yaw*radians;
  const turn=Math.floor((seconds-9.52)/10.6),empty=Math.floor((seconds-8.347)/10.6);
  const reach=Math.hypot(x-80.38,y-37.715,z-1.52);
  if(reach<19&&this.lap!==undefined){
   const s=Math.exp(-reach*.209),pan=((80.38-x)*Math.cos(yaw)-(37.715-y)*Math.sin(yaw))/Math.max(.071,reach);
   if(turn>this.lap)this.knock(.171*s,pan);
   if(empty>this.empty)this.splash(.088*s,pan,.919);
   if(seconds>(this.leak||0)){this.leak=seconds+.38+Math.random()*.31;this.play(7,.017*s,pan,1.13+Math.random()*.64)}
  }
  this.lap=turn;this.empty=empty;
  const f=pilot.city.ferry;
  const home=f.sailing?Math.hypot(x-f.p[0],y-f.p[1],z-f.p[2]):1e3;
  const gust=f.sailing&&home<37?Math.exp(-Math.max(0,home-5)*.138)*f.closed:0;
  this.air.gain.setTargetAtTime((.023+.011*Math.cos(f.t*1.21))*gust+clamp((z-18)/105,0,1)*.013,this.ctx.currentTime,.28);
  this.breeze.frequency.setTargetAtTime(177+71*Math.cos(f.t*.816)+169*gust,this.ctx.currentTime,.47);
  const stroke=Math.floor(f.t*1.42/Math.PI);
  if(stroke!==this.oar&&gust>.14){
   const r=stroke%2?1:-1;
   this.play(0,gust*.014,.34*r,.53);
   this.play(7,gust*.031,-.67*r,.53+.073*Math.sin(f.t));
  }
  this.oar=stroke;
  if((z<-.06)!==this.under){
   this.under=z<-.06;
   this.muffle.frequency.setTargetAtTime(this.under?742:21600,this.ctx.currentTime,this.under?.061:.15);
   this.play(7,.18,0,this.under?.74:1.18);this.drop=.67;
  }
  const near=Math.exp(-Math.max(0,z-1.8)*.205)*clamp((22-y)/17,.25,1);
  this.sea.gain.setTargetAtTime(this.under?.36:.044+near*.164,this.ctx.currentTime,.43);
  if(door!==this.door&&Math.hypot(x-69.8,y+16.3,z-2)<8)this.play(0,.192,Math.sin(yaw)*.42,door?1:.93);
  this.door=door;
  if(pilot.stride<this.step)this.step=pilot.stride;
  if(!pilot.noSteps&&pilot.mode==='walk'&&pilot.stride-this.step>.87){
   this.step=pilot.stride;this.foot++;
   let turf=x<10&&y>14&&y<60||x>73&&x<95&&y>28.75&&y<52.13,room=Math.hypot(x-69.8,y+10)<6||Math.hypot(x-81.28,y-8.68)<5;
   if(pilot.wading)this.splash(pilot.crouch>.4?.055:.145,this.foot%2?.23:-.23,.787+Math.random()*.31);
   else this.play(this.foot%2+1,room?.019:.045,this.foot%2?.21:-.21,(turf?1.32:.88)+Math.random()*.185);
  }
  const radius=Math.hypot(12.312-x,98.113-y,7.634-z);
  if(radius<18.7){
   this.nextDrum=(this.nextDrum??.46)-dt;
   if(this.nextDrum<0){
    let pan=((12.312-x)*Math.cos(yaw)-(98.113-y)*Math.sin(yaw))/Math.max(.43,radius);
    let vol=.183*Math.exp(-radius*.125)*Math.min(1,this.volume*1.61);
    if(vol>.001){
     this.strike(vol,pan);this.play(2,vol*.283,pan,.811);
     this.strike(vol*.38,pan*.81,1.217,1.063);
    }
    this.nextDrum=8.4;
   }
  }else this.nextDrum=.46;
  const inArcade=y>228.4&&Math.abs(x)<16.2&&Math.abs(z-8.7)<5.;
  if(!!this.arcade!==inArcade){this.arcade=inArcade;if(inArcade)this.chime=Math.min(.327,this.chime)}
  this.chime-=dt;this.drop-=dt;
  if(this.chime<0){
   let best=Infinity,pan=0;
   for(let [a,b,h=3]of bells){
    const d=Math.hypot(x-a,y-b,z-h);
    if(d<best){best=d;pan=((a-x)*Math.cos(yaw)-(b-y)*Math.sin(yaw))/Math.max(1,d);}
   }
   this.chime=inArcade?.91+Math.random()*2.42:4.1+Math.random()*9;
   this.play(3+Math.floor(Math.random()*3),(inArcade?.149:.126)*Math.exp(-best*.071),pan*.92,inArcade?[.89,1,1.125,1.333,1.5][Math.floor(Math.random()*5)]:1);
  }
  if(this.drop<0){this.play(7,(this.under?.13:.072)*near,Math.random()*1.8-.9,(this.under?.64:.89)+.22*Math.random());this.drop=this.under?1.7+Math.random()*3:3+8*Math.random();}
 }
}
