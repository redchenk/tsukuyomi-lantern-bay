// 漫游版《灯海花火》 · keep the film's six inks, two-layer blooms and last
// sixteen cue positions in metre coordinates, offset by the stage origin.
// The show never manipulates the eye or the player. It is drawn a second
// time through the reflected frustum, with the same clock and occluders.
import {Program,clamp,radians,vaoBuffer,loc,binary} from './gpu.js';
const pearl=[1,.744,.37],warm=[1,.361,.067],pink=[1,.061,.272],iris=[.596,.127,1],blue=[.069,.737,1],ice=[.424,.861,1];
const sequence=[
 [.28,-64,-124,46,22,pearl,blue],[1.75,77,-112,49,21,pink,warm],
 [2.59,114,-166,78,32,blue,pink],[3.78,-94,-172,66,29,iris,pearl],
 [4.4,-52,-143,44,23,blue,pearl],[4.73,49,-138,47,19,pearl,pink],
 [6.06,-162,-153,97,33,pink,pearl],[6.34,162,-153,97,33,pink,pearl],
 [7.47,-84,-135,60,26,warm,ice],[7.74,95,-142,57,25,ice,warm],
 [8.84,-39,-114,37,21,iris,pearl],[9.42,45,-127,44,23,blue,pink],
 [10.41,-125,-152,68,35,pearl,pink],[10.59,132,-143,73,34,pearl,blue],
 [11.67,-51,-159,66,19,pink,pearl],[11.76,51,-159,66,19,pink,pearl],
 [1258,-72,-142,57,24.56,pearl,pink],[1263,91,-167,76,28.78,blue,pearl],
 [1273,47,-147,51,17.23,pink,warm],[1286,-117,-188,87,29.12,iris,ice],
 [1297,-49,-143,47,21.44,blue,pearl],[1300,91,-151,54,28.67,pearl,iris],
 [1309,125,-193,94,26.142,pink,pearl],[1319,-96,-168,46,15.22,pink,warm],
 [1321,49,-108,39,21.973,blue,iris],[1332,-54,-174,86,29.451,pearl,pink],
 [1335,64,-182,86,27.27,pearl,blue],[1343,-107,-147,68,28.486,blue,iris],
 [1345,124,-176,63,27.546,pink,pearl],[1350,-44,-97,31,17.16,warm,pearl],
 [1355,39,-88,35,17.22,warm,pearl],[1357,-109,-218,111,32.36,pink,pearl]
].map(([cue,x,y,z,r,outer,inner],i)=>({i,at:i>=16?(cue-1258)/24+12.68:cue,center:[x,y-72,z],r,outer,inner,ring:[4,8,10,15].includes(i%16)}));
const duration=19.4;
export class Festival{
 constructor(a){
  this.g=a.g;this.program=new Program(a.g,a.src,'lightPetal','lightDust');
  this.at=-Infinity;this.heard=0;this.lit=[0,0,0];this.running=false;
  this.lights=new Program(a.g,a.src,'theatreLine','theatreDust');
  this.program.finish();this.lights.finish();
  this.load().catch(()=>{});
 }
 async load(){
  const g=this.g;
  const table=new Int16Array(await binary('world/chorus.bin',true));
  if(table.length!==17122*12)return;
  this.seats=g.createVertexArray();g.bindVertexArray(this.seats);
  vaoBuffer(g,table);
  for(let j=0;j<3;j++)loc(g,j,4,g.SHORT,24,8*j,false,1);
  g.bindVertexArray(null);this.count=table.length/12;
 }
 begin(t){
  this.at=t;this.heard=0;this.running=true;
 }
 stop(){
  this.running=false;this.at=-Infinity;this.lit.fill(0);
 }
 stage(t,ear,sound){
  const age=t-this.at;
  if(age>duration){this.stop();return}
  this.lit.fill(0);
  const [x,y,z]=ear.p,angle=ear.yaw*radians;
  for(const k of sequence){
   const life=age-k.at;
   if(life<0||life>3)continue;
   const [sx,sy,sz]=k.center;
   const dist=Math.hypot(x-sx,y-sy,z-sz);
   const wave=life-dist/343;
   if(wave>=0&&!(this.heard&(1<<k.i))){
    this.heard|=1<<k.i;
    if(sound&&sound.on&&wave<.115&&dist<372){
     const pan=((sx-x)*Math.cos(angle)-(sy-y)*Math.sin(angle))/Math.max(1,dist);
     const gain=clamp(.091*(k.r/24)*235/Math.max(135,dist),0,.148);
     sound.farChime(gain,pan,k.i);
    }
   }
   const f=(1-Math.exp(-life*19))*Math.exp(-life*3.86)*k.r/23;
   for(let j=0;j<3;j++)this.lit[j]+=k.outer[j]*f;
  }
 }
 draw(s,t,a){
  const age=t-this.at;
  if(age<0||age>=duration)return;
  const g=this.g;
  if(s.eye[1]<246.){
   let q=this.lights.camera(s,t,a.quality).set('age',age);
   if(this.count&&age>1.04&&age<19.35){
    g.bindVertexArray(this.seats);q.int('fixtures',0);g.drawArraysInstanced(g.TRIANGLES,0,6,this.count);
   }
   // The water pass uses an integer constant at slot zero. These fixtures
   // use a floating-point input at that same location on an empty VAO.
   g.bindVertexArray(null);g.vertexAttrib4f(0,0,0,0,1);
   if(age>.87&&age<11.08){q.int('fixtures',1);g.drawArraysInstanced(g.TRIANGLES,0,6,18)}
   q.int('fixtures',2);g.drawArraysInstanced(g.TRIANGLES,0,6,7);
  }
  const p=this.program.camera(s,t,a.quality);
  const small=s.mirror||a.quality<.58;
  g.bindVertexArray(null);
  for(const k of sequence){
   const life=age-k.at;
   if(life<0||life>2.62)continue;
   let [x,y,z]=k.center;
   if(s.planes.some(v=>v[0]*x+v[1]*y+v[2]*z+v[3]<-k.r*1.54))continue;
   const n=small?124:172+(k.i%4)*12,inside=small?40:68;
   p.set('place',k.center).set('inkA',k.outer).set('inkB',k.inner)
    .set('cue',[life,k.r,k.i,k.ring?1:0]).set('counts',[n,inside]);
   p.int('strand',0);g.drawArraysInstanced(g.TRIANGLES,0,48,n+inside);
   p.int('strand',1);g.drawArraysInstanced(g.POINTS,0,small?6:14,n+inside);
   p.int('strand',2);g.drawArrays(g.TRIANGLES,0,6);
   a.stats.draws+=3;
  }
 }
}
