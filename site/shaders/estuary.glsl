// -- tideMaterial
uniform sampler2D occlusion;
const vec2 CHANNEL=vec2(66.4,-24.68);
const vec3 COLD=vec3(.081,.59,1.);
float grit(vec2 p){return fract(sin(dot(p,vec2(41.41,83.17)))*4348.42);}
float bedLevel(vec2 p){
 return -7.124+.193*sin(dot(p,vec2(.48,.32)))+.191*sin(dot(p,vec2(-.21,.39)))+.267*noise(p*.236);
}
vec3 coverAt(vec2 p){
 return textureLod(occlusion,(p+vec2(192.,152.))/vec2(384.,432.),0.).rgb;
}
float veins(vec2 q){
 float r=1.;
 q+=vec2(.365*sin(q.y*1.51+.714*time),.184*cos(q.x*2.573-time*.44));
 q+=vec2(cos(q.y*2.21-q.x*1.4+time*.5),sin(q.y*1.86+q.x*2.17+time*.81))*.132;
 for(int i=0;i<3;i++){
  float a=time*(.43-.083*float(i));
  q=mat2(-.83,1.08,-1.08,-.83)*q+vec2(.7,-.24);
  vec2 g=fract(q+.48+.129*sin(q.yx*1.65+a)+a*.21)-.5;
  r=min(r,dot(g,g));
 }
 return smoothstep(.07,.233,r)*(.4+2.1*smoothstep(.166,.285,r));
}
vec3 attenuate(vec3 c,vec3 from,vec3 to){
 vec3 V=to-from;float d=length(V);float depth=clamp(-.075*(to.z+from.z),0.,1.);
 vec3 transmission=exp(-d*vec3(.213,.147,.119));
 vec3 haze=mix(vec3(.012,.062,.139),vec3(.001,.014,.046),depth);
 haze*=.42+1.14*smoothstep(-.57,.61,V.z/max(.01,d));
 return c*transmission+haze*(1.-transmission);
}
float channelZone(vec2 p){
 return 1.-smoothstep(2.2,7.4,length((p-CHANNEL)*vec2(1.41,.66)));
}
// -- bedVert
layout(location=0)in ivec4 pt;
uniform int model;
uniform vec3 shift,stepS;
out vec3 pos;
out vec2 tex;
out float patina;
flat out int m;
void main(){
 int id=gl_VertexID,i=gl_InstanceID;
 m=0;patina=0.;tex=vec2(0.);
 if(model==0){
  pos=vec3(pt.xyz)*stepS+shift;
  m=pt.w;
 }else if(model==1){
  vec2 uv=vec2(id%145,id/145)-72.;
  pos.xy=uv*.421875+floor(eye.xy/.421875)*.421875;
  pos.z=bedLevel(pos.xy)+.032*(noise(pos.xy*2.2)-.5);
  m=17;
 }else if(model==2){
  vec2 seed=floor(eye.xy*.711)+vec2(i%26,i/26)-13.;
  float r=hash21(seed);
  vec2 xy=(seed+vec2(hash21(seed+13.),hash21(seed-47.)))/.711;
  float w=(.091+.736*r*r*r)*(.44+.83*noise(xy*.07));
  w*=1.-smoothstep(13.,16.,length(xy-eye.xy));
  float a=float(id%13)*(PI/6.),b=(float(id/13)-4.)*(PI/8.);
  vec3 q=vec3(cos(a)*cos(b),sin(a)*cos(b),sin(b));
  q*=.71+.5*hash21(floor(q.xy*5.+.5)+seed+q.z*1.18);
  pos=vec3(xy,bedLevel(xy))+(q*vec3(1.,.87,.80)-vec3(0.,0.,.04))*w;
  m=18;patina=r;
 }else if(model==3){
  int cell=i%784,stalk=i/784;
  vec2 seed=floor(eye.xy*1.33)+vec2(cell%28,cell/28)-14.;
  float r=hash21(seed),s=hash21(seed+vec2(19.,.98*float(stalk)));
  vec2 xy=(seed+vec2(hash21(seed+4.),hash21(seed-13.)))/1.33;
  float a=s*PI*2.;
  vec2 dir=vec2(cos(a),sin(a));
  float h=(.106+.87*s)*smoothstep(.26,.72,noise(xy*.31)+.16*r);
  h*=1.-smoothstep(7.5,9.5,length(xy-eye.xy));
  float k=float(id/3)/9.,edge=float(id%3)-1.;
  float turn=a+k*1.02;
  vec2 bend=dir*(.047+.39*k*k)*h;
  bend+=vec2(sin(.77*time+xy.y*2.21+k*3.1)*.096-.36,.061*cos(.83*time+xy.x))*k*k*h;
  bend+=vec2(-sin(turn),cos(turn))*edge*h*(.013+.046*sin(PI*k));
  pos=vec3(xy+bend,bedLevel(xy)-.073+h*k+abs(edge)*h*.012);
  m=19;patina=r;tex=vec2(edge,k);
 }else{
  // Small schools circulate in sloping eddies. The tail beats in local space.
  float k=float(id%10)/9.,a=float(id/10)*(.28571428*PI);
  float tag=float(i/22);
  vec2 seed=vec2(i,i/22);
  float r=hash21(seed+.137),s=hash21(seed+10.3);
  float spin=tag*2.39996+time*(.104+mod(tag,3.)*.019)+.25*(r-.5);
  vec2 dir=vec2(-sin(spin),cos(spin)),radial=vec2(dir.y,-dir.x);
  vec2 point=i<132?CHANNEL:vec2(0.,-33.);
  float radius=i<132?4.2+tag*2.41:9.1+(tag-6.)*3.1;
  vec2 xy=point+radial*(radius+(s-.5)*2.4);
  float z=-2.4-.41*mod(tag,5.)+1.2*(hash21(seed+4.1)-.5)+.25*cos(time+spin*7.);
  float sc=(.15+.195*r)*smoothstep(.1,.68,coverAt(xy).z)*(1.-channelZone(xy)*.84);
  float shell=sqrt(max(0.,sin(k*PI)))*(.5+.58*k);
  float tail=.133*sin(9.*time+r*32.+k*5.)*pow(1.-k,2.);
  float width=shell*.125;
  float height=.192*shell+(k<.12?.19:0.);
  pos=vec3(xy+sc*((k-.5)*dir+radial*(width*cos(a)+tail)),z+sc*height*sin(a));
  m=20;patina=r;tex=vec2(k,a);
 }
 gl_Position=VP*vec4(pos,1.);
}
// -- bedFrag
in vec3 pos;
in vec2 tex;
in float patina;
flat in int m;
uniform sampler2DArray scans;
uniform int inside;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
void main(){
 vec3 delta=pos-eye;
 float d=length(delta);
 if(d>34.)discard;
 float path=inside!=0?d:d*max(0.,-pos.z)/max(.0001,eye.z-pos.z);
 vec3 view=delta/max(.001,d);
 vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
 if(dot(view,normal)>0.)normal=-normal;
 vec3 weight=abs(normal);
 vec2 uv=weight.z>max(weight.x,weight.y)?pos.xy:(weight.x>weight.y?pos.yz:pos.xz);
 float z=pos.z;
 vec2 surface=pos.xy+vec2(.31,.52)*z;
 vec3 cover=coverAt(surface),vertical=coverAt(pos.xy);
 float open=1.-dot(vec3(cover.rg,vertical.g),vec3(.29,.31,.4));
 float basin=channelZone(pos.xy);
 float t=time*.43;
 float caustic=veins(surface*1.68+vec2(.05,.04)*time)+.35*veins(surface*3.28-vec2(.127,.095)*time);
 float mottled=.69+.58*noise(surface*.57+t*.214);
 vec3 scan=texture(scans,vec3(uv*.82,m==1||m==2?0.:m==17||m==7||m==8?1.:2.)).rgb;
 float fine=texture(scans,vec3(uv*4.1,1.)).y;
 float grain=.415+scan.y*.85+.41*fine;
 float base=.29+.71*open;
 float light=sat(dot(normal,normalize(vec3(-.41,-.38,1.))));
 float wet=sat(dot(normal,normalize(vec3(.42,.93,.6))));
 float rim=pow(sat(1.-abs(dot(normal,view))),3.);
 vec3 hue=mix(vec3(.039,.092,.115),vec3(.115,.36,.386),smoothstep(.2,.82,scan.y*.66+.67*noise(uv*.42)));
 if(m==0){
   vec2 q=uv*vec2(1.14,2.02);
   q.x+=floor(q.y)*.5;
   vec2 tile=min(fract(q),1.-fract(q));
   hue*=.7+.54*hash21(floor(q));
   hue*=.39+.61*smoothstep(.002,.036,min(tile.x,tile.y));
 }else if(m<=2){
   hue=mix(vec3(.181,.09,.047),vec3(.112,.19,.16),scan.x);
   hue*=.87+.19*noise(uv*vec2(117.,4.6));
 }else if(m<=6){
   hue*=.85+.21*sin(z*.94);
   hue+=vec3(.037,.061,.078)*smoothstep(-1.,0.,z);
 }else if(m<=10){
   hue*=.69+.19*float(m-7);
 }else if(m<=16)hue=vec3(.39,.32,.23)*(.41+.138*float(m-11));
 else if(m==17){
   float corr=sin(dot(uv,vec2(8.7,14.2))+6.42*noise(uv*.63));
   grain*=.84+.22*corr+.36*noise(uv*72.);
   hue=mix(vec3(.104,.141,.17),vec3(.205,.354,.33),noise(uv*.84));
 }else if(m==18){
   hue=mix(vec3(.091,.104,.121),vec3(.179,.278,.233),patina);
 }else if(m==19){
   hue=mix(vec3(.019,.077,.041),vec3(.064,.31,.16),tex.y);
   hue*=.57+.6*patina+.44*exp(-abs(tex.x)*12.);
   light=max(light,.25);
 }
 vec3 focus=vec3(.13,.372,.68)*(.26+light*1.18+.38*wet);
 vec3 color=hue*grain*focus*base*(.16+.69*exp(z*.19)+caustic*1.72*mottled*exp(z*.216));
 color+=COLD*grain*(.009+.056*rim)*base;
 float reflection=basin*exp(-length(pos.xy-(CHANNEL+vec2(-1.36,.73)))*1.08+z*.38);
 color+=vec3(.24,.768,1.67)*reflection*(.135+wet)+vec3(.74,.179,.169)*basin*rim*exp(z*.74);
 if(m==20){
  color=mix(vec3(.043,.38,.67),vec3(.42,.89,.82),patina)*(.27+.78*light+rim);
  color+=vec3(.14,.8,1.)*exp(-384.*pow(abs(tex.x-.83),2.))*.73;
 }
 // Spectral attenuation applies only along the submerged part of each ray.
 color*=vec3(1.)+lightBlend.x*vec3(1.3,.14,.19)+lightBlend.y*vec3(.93,.98,.93);
 color=attenuate(color,pos-view*path,pos);
 color=mix(color,vec3(.002,.019,.052),smoothstep(21.,32.,d));
 image=vec4(color,1.);
 geom=vec4(octEncode(normal),.84,.42);
}
// -- ceilingFrag
in vec2 uv;
uniform sampler2D outside,internal;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
vec3 upper(vec3 d){
 vec3 a=abs(d);
 float index=0.;vec2 q;
 if(d.z>max(a.x,a.y))q=d.xy/a.z;
 else if(a.x>a.y){
  bool east=d.x>0.;
  index=east?2.:4.;
  q=vec2(east?-d.y:d.y,d.z)/max(.00001,a.x);
 }else{
  bool north=d.y>0.;
  index=north?1.:3.;
  q=vec2(north?d.x:-d.x,d.z)/max(.00001,a.y);
 }
 vec2 tile=vec2(mod(index,3.),floor(index/3.));
 vec2 st=(clamp(q*.49783+.5,.003,.997)+tile)/vec2(3,2);
 return textureLod(outside,st,0.).rgb;
}
void main(){
 vec3 ray=rayDir(uv);float h=max(.001,-eye.z);
 float extent=min(60.,h/max(.001,ray.z));
 vec2 strike=eye.xy+ray.xy*extent;
 vec2 u=strike*vec2(3.1,4.9);
 vec2 tilt=vec2(sin(u.x*2.4+u.y*1.28+.86*time)+.69*sin(u.y*2.78+time),
  cos(u.y*1.94+u.x*.72-time*.74)+.54*sin(u.x*4.1-time*.37));
 tilt+=vec2(noise(u*2.2+time),noise(u*2.07-time))-.5;
 float approach=smoothstep(.012,.47,h);
 vec3 n=normalize(vec3(tilt*.026*approach,-1.));
 float ratio=1.+.331*approach;
 vec3 bent=refract(ray,n,ratio);
 bool valid=dot(bent,bent)>.1&&bent.z>-.012&&ray.z>.001;
 float fres=.018+.966*pow(1.-sat(bent.z),4.18);
 vec3 cover=coverAt(strike);
 vec3 below=mix(vec3(.002,.019,.048),textureLod(internal,uv+tilt*.0098,0.).rgb,.78*smoothstep(-.01,.29,ray.z));
 below+=COLD*(1.-cover.g)*.009*veins(.66*strike);
 vec3 color=below;
 if(valid){
  vec3 sky=upper(bent);
  float exposed=sat(.18+.9*(1.-cover.r));
  vec3 filterColor=mix(vec3(1.),vec3(.958,.92,1.07),approach);
  vec3 outsideLight=sky*filterColor;
  float moon=sat(dot(bent,normalize(MOON*(1.-day())+SUNSET*lightBlend.x+SUNRISE*lightBlend.y)));
  outsideLight+=(vec3(.51,.776,1.)*(1.15*pow(moon,88.)+16.1*pow(moon,378.)))*exposed;
  color=mix(outsideLight,below,fres*approach);
 }
 // Light shafts evaluated along the sightline, with the moving water surface
 // as projector and the real pier/awning footprint as an occluder.
 float volume=0.,scatter=0.;
 float lengthInWater=min(19.,extent);
 int samples=quality>.72?15:8;
 float stride=lengthInWater/float(samples);
 float phase=hash21(gl_FragCoord.xy);
 for(int i=0;i<15;i++){
  if(i>=samples)break;
  float along=(float(i)+phase)*stride;
  vec3 p=eye+ray*along;
  vec2 wave=p.xy+p.z*vec2(.293,.425);
  float sun=1.-coverAt(wave).g;
  float caustic=noise(wave*2.+time*.11)*.77+noise(wave*7.-time*.17)*.37;
  float scatterLight=pow(sat(caustic),3.)*sun;
  float dy=exp(.41*p.z-.167*along);
  float plume=exp(-1.4*length(wave-CHANNEL-vec2(-1.13,.762)));
  volume+=dy*scatterLight*stride*(.177+plume*2.48);
  scatter+=dy*plume*stride;
 }
 color=attenuate(color,eye,eye+ray*extent);
 color+=vec3(.131,.48,1.)*volume+vec3(.062,.174,.37)*scatter;
 image=vec4(color,1.);geom=vec4(0.);
}
// -- dropletVert
out vec4 shade;
flat out int mode;
void main(){
 int id=gl_VertexID;float i=float(id);
 vec2 seed=vec2(i*.284,41.8);
 float r=hash21(seed+2.),s=hash21(seed+.19),w=hash21(seed+1.117);
 vec3 p;
 float scale;
 if(id<354){
  mode=1;
  int sId=id%8;
  vec2 x=vec2(sId==0?-1.665:sId==1?-1.278:sId==2?.996:sId==3?.566:sId==4?-.53:sId==5?1.58:sId==6?-.38:2.28,.32+.4*sin(float(sId)*3.7));
  p.xy=CHANNEL+x+(vec2(s,w)-.5)*.39;
  float progress=fract(time*(.038+.05*s)+r);
  p.z=-5.81+5.79*progress;
  p.xy+=vec2(sin(i*3.+time*1.9),cos(i*.12+time*1.62))*.062;
  scale=.005+.047*pow(w,4.);
 }else{
  vec2 offset=vec2(.076*time+sin(time*.41+i)*.15,.09*time);
  p.xy=eye.xy+mod(vec2(r,s)*20.+offset-eye.xy+10.,20.)-10.;
  p.z=-6.91+6.886*fract(w+time*(.007+.018*r));
  mode=id%17==0?1:id%23==0?2:0;
  scale=mode==1?.039*r+.008:mode==2?.029:.003+.009*r*r;
 }
 vec3 delta=p-eye;float d=length(delta);
 gl_Position=VP*vec4(p,1.);
 float size=scale*res.y/(invLens.y*max(.021,gl_Position.w));
 gl_PointSize=clamp(size,1.,193.);
 float f=smoothstep(.1,.43,d)*(1.-smoothstep(5.7,10.,d))*min(1.,size*size)*(.45+.55*s);
 shade=vec4(mix(vec3(.33,.66,1.),vec3(.61,.95,.92),s),f);
}
// -- dropletFrag
in vec4 shade;
flat in int mode;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 if(mode==1)p.y*=1.102;
 if(mode==2)p.y+=.28*sin(p.x*3.+time);
 float k=dot(p,p);
 if(k>1.)discard;
 if(mode==1){
  float ring=pow(k,3.6)*(.72-.43*p.x+.46*p.y);
  float glint=2.66*exp(-168.*dot(p-vec2(.53,-.61),p-vec2(.53,-.61)))+1.15*exp(-74.*dot(p+vec2(.52,-.46),p+vec2(.52,-.46)));
  vec3 c=shade.rgb*ring+vec3(.62,.97,1.32)*glint;
  image=vec4(c*shade.a,shade.a*(.23+.39*ring));
 }else if(mode==2){
  float f=shade.a*(1.-smoothstep(.04,.94,k));
  image=vec4(vec3(.81,.369,.331)*f,f);
 }else{
  float f=shade.a*.68*exp(-3.8*k);
  image=vec4(shade.rgb*f,f*.31);
 }
 geom=vec4(0.);
}
