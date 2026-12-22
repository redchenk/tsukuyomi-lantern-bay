// -- header
#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp sampler3D;
precision highp usampler3D;
uniform vec3 eye,R,U,F;
uniform mat4 VP;
uniform vec2 res,invLens,jitter;
uniform float time,quality;
uniform int mirror;
uniform sampler2D lunar,akane,asagi;
uniform vec2 lightBlend;
const float PI=3.14159265359;
const vec3 MOON=vec3(-.33667,-.87219,.35497);
float sat(float a){return clamp(a,0.,1.);}
// Thin triangles can cover one MSAA sample without covering its pixel
// centre. A single non-finite radiance must not enter the bloom pyramid.
vec3 finiteRGB(vec3 c){
 if(any(isnan(c))||any(isinf(c)))return vec3(0.);
 return clamp(c,vec3(0.),vec3(1024.));
}
float largest(vec3 v){return max(v.r,max(v.g,v.b));}
float luma(vec3 v){return dot(v,vec3(.2126,.7152,.0722));}
float hash21(vec2 p){
 vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 a=floor(p),k=fract(p);k=k*k*(3.-2.*k);
 return mix(mix(hash21(a),hash21(a+vec2(1,0)),k.x),mix(hash21(a+vec2(0,1)),hash21(a+1.),k.x),k.y);
}
const vec3 SUNSET=vec3(.47865,-.851385,.20985);
const vec3 SUNRISE=vec3(-.36718,-.87343,.321155);
float day(){return lightBlend.x+lightBlend.y;}
vec3 radiance(vec3 d,bool dawn){
 vec3 sun=normalize(dawn?SUNRISE:SUNSET);
 vec2 axis=normalize(sun.xy);
 float a=atan(d.x*axis.y-d.y*axis.x,dot(d.xy,axis));
 float elevation=asin(clamp(d.z,-.05,1.));
 float spread=dawn?.815:.761;
 float center=dawn?.387:.474;
 float u=a*spread/PI+center+.0035*sin(time*.117)*(elevation+.04);
 float v=(elevation*(dawn?1.28:1.)+.043)/(.375*PI);
 vec2 st=vec2(1.-abs(mod(u,2.)-1.),1.-v);
 vec3 cloud=dawn?textureLod(asagi,st,0.).rgb:textureLod(akane,st,0.).rgb;
 // Behind the sun the azimuth wraps at ±pi. Feather both valid projections
 // over their overlap so looking north never exposes a vertical texture seam.
 if(abs(a)>2.46){
  float other=u-2.*sign(a)*spread;
  vec2 st2=vec2(1.-abs(mod(other,2.)-1.),1.-v);
  vec3 twin=dawn?textureLod(asagi,st2,0.).rgb:textureLod(akane,st2,0.).rgb;
  cloud=mix(cloud,twin,.5*smoothstep(2.46,PI,abs(a)));
 }
 cloud=12.*pow(cloud,vec3(2.6));
 float summit=smoothstep(dawn?.583:.889,1.50,elevation);
 vec3 apex=dawn?vec3(.119,.372,.842):vec3(.106,.105,.294);
 vec3 back=dawn?vec3(.373,.538,.874):vec3(.275,.142,.315);
 cloud=mix(cloud,mix(back,cloud*(dawn?vec3(.587,.716,.84):vec3(.37,.52,.76)),.66),smoothstep(1.07,2.28,abs(a)));
 cloud=mix(cloud,apex,summit);
 float horizon=1.-smoothstep(-.055,.061,elevation);
 cloud=mix(cloud,back,horizon*.43);
 float dist=length(d-sun);
 float disk=1.-smoothstep(.012,.0142,dist);
 float corona=pow(max(0.,1.-dist*.32/.102),4.);
 cloud+=mix(vec3(1.,.53,.22),vec3(1.,.89,.77),float(dawn))*(disk*23.+2.16*corona+exp(-dist*37.)*.91);
 return cloud*(dawn?1.82:1.29);
}
vec3 openSky(vec3 d){
 vec3 c=vec3(0.);
 if(lightBlend.x>.0001)c+=radiance(d,false)*lightBlend.x;
 if(lightBlend.y>.0001)c+=radiance(d,true)*lightBlend.y;
 return c;
}
vec3 skyColor(vec3 d){
 vec2 pos=vec2(.5+atan(d.x,d.y)*.15915494,(.5-asin(clamp(d.z,-.06,1.))*.31830989)*(4096./2176.));
 vec3 sky=textureLod(lunar,pos,0.).rgb;
 return pow(max(sky,0.)*(255./174.),vec3(3.4))*(1.-day())+openSky(d);
}
vec3 haze(vec3 c,vec3 p,float d){
 float k=max(0.,d-7.);
 vec3 mist=mix(vec3(.088,.098,.187),vec3(.041,.071,.146),smoothstep(0.,74.,p.z));
 mist+=vec3(.241,.098,.114)*lightBlend.x+vec3(.257,.371,.552)*lightBlend.y;
 float t=1.-exp(-k*(.00161+.00097*lightBlend.x+.00111*lightBlend.y));
 return mix(c,mist,t);
}
vec3 rayDir(vec2 xy){return normalize(F+R*((xy.x*2.-1.-jitter.x)*invLens.x)+U*((xy.y*2.-1.-jitter.y)*invLens.y));}
vec2 octEncode(vec3 d){
 d/=dot(abs(d),vec3(1.));
 if(d.z<0.)d.xy=(1.-abs(d.yx))*mix(vec2(-1.),vec2(1.),greaterThanEqual(d.xy,vec2(0)));
 return d.xy*.5+.5;
}
vec3 octDecode(vec2 p){
 p=p*2.-1.;vec3 d=vec3(p,1.-abs(p.x)-abs(p.y));
 if(d.z<0.)d.xy=(1.-abs(d.yx))*mix(vec2(-1.),vec2(1.),greaterThanEqual(d.xy,vec2(0)));
 return normalize(d);
}
// -- fsTri
out vec2 uv;
void main(){
 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(uv*2.-1.,1.,1.);
}
// -- sky
in vec2 uv;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
void main(){
 vec3 d=rayDir(uv);
 vec3 col=skyColor(d);
 float z=max(0.,d.z);
 vec2 st=d.xy/(.12+z);
 float cloud=noise(st*3.2+time*.014)*.27+noise(st*1.4+time*.005)*.68;
 float mt=1.-smoothstep(.984,.996,dot(d,MOON));
 col*=1.+(cloud-.46)*.25*mt;
 // Small independent pinpoints between the rendered star clusters.
 vec2 cell=98.*d.xy/(.45+z);
 float seed=hash21(floor(cell));
 float spark=smoothstep(.961,1.,seed)*exp(-dot(fract(cell)-.5,fract(cell)-.5)*205.);
 col+=(1.-day())*vec3(.53,.72,1.)*(spark* (.50+.34*sin(time*1.03+seed*3147.)))*mt*smoothstep(.06,.43,z);
 image=vec4(col,1.);geom=vec4(0.);
}
// -- staticVert
layout(location=0)in uvec4 coords;
layout(location=1)in uvec2 irradiance;
layout(location=2)in vec2 normalCode;
centroid out vec4 curvature;
uniform vec3 origin,stepQ;
uniform float offsetX;
uniform vec3 ferryXYZ;
uniform vec3 ferryRot;
uniform int kind;
centroid out vec3 pos;
centroid out vec3 bake;
flat out int flags;
flat out vec3 dayPoint;
void main(){
 pos=vec3(coords.xyz)*stepQ+origin;
 if(kind==6||kind==7)pos.x+=offsetX;
 if(kind==8&&(int(coords.w)&1023)<763){
  if(pos.x>62.&&pos.y>26.&&pos.z<2.4){
   float tip=smoothstep(.84,1.094,pos.z);
   float wave=sin(time*1.45-pos.y*.59+pos.x*.636);
   pos.xy+=vec2(.017,.009)*tip*(wave+.48*cos(pos.x*1.73+time*3.29));
  }else{pos.x+=sin(pos.y*.64+time*1.46)*.025;pos.z+=.021*cos(time*1.1+pos.y*.45);}
 }
 if(kind==9)pos.z+=.12*sin(.64*time+pos.y*.01);
 if(kind==10){
   float a=pos.y*.71+time*.61;
   pos.x+=.229*sin(a+.91*pos.z)+.19*cos(time+.591*pos.y);
   pos.y+=.142*sin(.721*a+pos.x);
   pos.z+=.228*cos(.783*a+pos.x);
 }
 int id=int(coords.w)&1023;
 if(id>=763&&id<=768){
   // The spout fills, tips under its own weight, drains and knocks the stone.
   vec3 hinge=vec3(80.384,37.715,1.579);
   float stepTime=mod(time,10.6);
   float pouring=smoothstep(7.73,8.44,stepTime)*(1.-smoothstep(8.874,9.52,stepTime));
   float rebound=max(0.,stepTime-9.52);
   float angle=.492-.748*pouring-.116*exp(-9.55*rebound)*abs(sin(32.2*rebound));
   mat2 spin=mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
   if(id<=765){
     pos.xz=hinge.xz+spin*(pos.xz-hinge.xz);
   }else if(id!=766){
     float h=sat((2.197-pos.z)/.996);
     float wave=time*26.5-h*4.5;
     if(id==767){
       float force=smoothstep(8.023,8.309,stepTime)*(1.-smoothstep(8.72,8.996,stepTime));
       vec2 source=hinge.xz+spin*vec2(-.789,-.055);
       vec2 horizontal=(pos.xy-vec2(79.641,37.715))*force*(1.33-.53*h+.116*cos(wave));
       pos.xy=vec2(source.x-.068*h,37.715)+horizontal;
       pos.z=mix(source.y,1.192,h*(.76+.24*h));
       if(force<.002)pos=hinge;
     }else{
       float hit=hinge.z+tan(angle)*.625+.012;
       vec2 edge=pos.xy-vec2(79.791,37.71);
       pos.xy=vec2(79.791,37.707-.019*h)+edge*(1.1-.51*h+.097*sin(wave));
       pos.z=mix(2.228,hit,h*(.38+.62*h));
     }
   }
 }
 if(id>=667&&id<=677&&pos.y>231.98&&pos.y<235.47&&abs(pos.x)<13.81&&pos.z>7.18&&pos.z<9.693){
   float column=round(pos.x/.75),lane=round((pos.y-233.81)/1.22);
   vec3 anchor=vec3(.75*column,233.81+1.22*lane,9.651);
   vec3 delta=pos-anchor;
   float key=column*5.764+lane*4.831;
   float gust=.043+.116*pow(.5+.5*cos(1.628*time+column*.382+lane*.739),2.);
   float swing=sin((3.374+.151*sin(key))*time+key)*gust;
   float tilt=sin(time*2.531+key*.274)*.053;
   vec2 a=vec2(cos(swing),sin(swing)),b=vec2(cos(tilt),sin(tilt));
   delta.xz=mat2(a.x,a.y,-a.y,a.x)*delta.xz;
   delta.yz=mat2(b.x,b.y,-b.y,b.x)*delta.yz;
   if(id>=672&&id<677)delta.y+=sin(time*4.4+key+pos.z*6.24)*.014;
   pos=anchor+delta;
 }
 if(id>=709&&id<=714){
   // Paper pinwheels revolve on the 36 individual brass pins inside the stall.
   vec2 socket=round((pos.xz-vec2(56.2,7.197))/.355);
   vec2 anchor=socket*.355+vec2(56.2,7.197);
   float phase=dot(socket,vec2(1.781,3.132));
   float gust=2.013*sin(time*.861+socket.x*.31)+1.413*sin(time*1.113+.4*socket.y);
   float spin=time*(3.451+.621*cos(phase))+.918*gust+phase;
   vec2 c=vec2(cos(spin),sin(spin));
   pos.xz=anchor+mat2(c.x,c.y,-c.y,c.x)*(pos.xz-anchor);
 }
 if(id>=704&&id<=706){
   vec2 pivot=vec2(12.03,95.366);
   float az=(id==705?-.131:.178)*time;
   vec2 spin=vec2(cos(az),sin(az));
   pos.xy=pivot+mat2(spin.x,spin.y,-spin.y,spin.x)*(pos.xy-pivot);
 }
 if(id>=450&&id<470)pos.xy+=.025*sin(vec2(1.,2.)*time+pos.z*1.55+pos.y*.5);
 if(id>=281&&id<=284){
   pos.x+=.032*sin(pos.z*1.12+time*1.18+pos.y*.45);
   pos.y+=.018*cos(pos.x*1.27+time*1.42);
 }
 curvature=normalCode.x<.5?vec4(0.):vec4(octDecode((normalCode-1.)/254.),1.);
 flags=int(coords.w);
 if(kind>=11&&kind<=19){
  // Assemble the same components used for the deck's rigid collision field.
  if(kind==18)pos.z-=(1.-ferryRot.z)*1.363;
  else {
   if(kind==19)pos.z-=(1.-ferryRot.z)*1.356;
   vec3 r=pos-vec3(110.32,153.5,24.049);
   if(kind>=12&&kind<=17){
    int i=(kind-12)%3;
    float side=kind<15?1.:-1.;
    vec3 o=vec3(-side*2.247,-4.62+float(i)*4.379,-2.38);
    float phase=1.42*time-.344*float(i);
    vec2 w=vec2(-.241*sin(phase),side*.075*cos(phase))*(.131+.869*ferryRot.z);
    r-=o;
    r.yz=mat2(cos(w.x),sin(w.x),-sin(w.x),cos(w.x))*r.yz;
    r.xz=mat2(cos(w.y),sin(w.y),-sin(w.y),cos(w.y))*r.xz;
    r+=o;
   }
   mat2 tr=mat2(ferryRot.x,ferryRot.y,-ferryRot.y,ferryRot.x);
   pos=ferryXYZ+vec3(tr*r.xy,r.z);
   curvature.xy=tr*curvature.xy;
  }
 }
 if((flags&8192)!=0)bake=vec3(vec2(irradiance)+.5,0.);
 else bake=vec3(irradiance.x&255u,irradiance.x>>8u,irradiance.y&255u)*(1./255.);
 uint sd=(irradiance.y>>8u)|((coords.w>>14u)<<8u);
 dayPoint=vec3(sd&15u,(sd>>4u)&7u,(sd>>7u)&7u)/vec3(15.,7.,7.);
 gl_Position=VP*vec4(pos,1.);
}
// -- staticFrag
uniform vec3 ferryXYZ,ferryRot;
uniform int kind;
centroid in vec3 pos,bake;
centroid in vec4 curvature;
flat in int flags;
flat in vec3 dayPoint;
uniform sampler2D solar,reel,engrave;
vec3 impression(float cell,vec2 plate,float level){
 // 256^2 three-ink plates, inset one texel at full resolution.
 float mip=clamp(log2(max(1.,level)),.0,5.7);
 float inset=(.84+.68*exp2(mip))*(1./256.);
 vec2 sampleAt=vec2(mod(cell,8.),floor(cell*.125))+clamp(plate,inset,1.-inset);
 return textureLod(engrave,sampleAt*.125,mip).rgb;
}
vec3 dyed(float key){
 vec3 a=vec3(1.,.067,.132),b=vec3(.045,.491,.608),c=vec3(.992,.306,.059);
 return key<.22?a:key<.39?b:key<.53?c:key<.69?vec3(.342,.148,.991):key<.816?vec3(.067,.729,.348):vec3(.993,.121,.472);
}
float coil(float z,float density,float size,float dd){
 float t=abs(fract(z*density+.5)-.5);
 float k=clamp(dd*density*1.42,.005,.58);
 return mix(1.-smoothstep(size-k*.5,size+k*.5,t),size*2.,smoothstep(.36,.57,k));
}
uniform sampler2D palette,irr,sourceLights,joinery;
uniform vec3 festivalLight;
uniform sampler2DArray materials;
uniform usampler3D clusters;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
vec2 stone(vec2 p){
 vec2 a=floor(p),r=fract(p);
 float d=10.,d2=10.,tint=.5;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  vec2 o=vec2(i,j);float spin=hash21(o+a);
  vec2 b=o+.14+.72*vec2(spin,hash21(o+a+vec2(3.916,17.13)))-r;
  float l=dot(b,b);
  if(l<d){d2=d;d=l;tint=spin;}else d2=min(d2,l);
 }
 return vec2(sqrt(d2)-sqrt(d),tint);
}
// The radiance field is only sampled by the BRDF. Every visible surface
// is still rasterised from the moving eye. The fourth coordinate is spacing.
uniform usampler3D localGrid;
uniform sampler2D anchors;
uniform sampler2DArray glints,distances;
uniform float glossyLight;
vec2 polar(vec3 r){
 return vec2(atan(r.x,r.y)*.159154943+.5,.5-asin(clamp(r.z,-1.,1.))*.318309886);
}
vec3 localSpecular(vec3 P,vec3 N,vec3 D,float rough){
 ivec3 cell=ivec3(clamp(floor((P+N*.16+vec3(120.,112.,0.))*.5),vec3(0.),vec3(119.,179.,11.)));
 uvec4 ids=texelFetch(localGrid,cell,0);
 float blur=log2(1.+rough*rough*float(textureSize(glints,0).x)*.234);
 float mass=.0;vec3 sum=vec3(0.);
 vec2 polarD=polar(D);
 for(int i=0;i<4;i++){
  int index=int(ids[i]);
  vec4 src=texelFetch(anchors,ivec2(index,0),0);
  vec3 off=P-src.xyz;
  float dist=dot(off,off);
  float theta=sat(.55-dot(N,off)*inversesqrt(dist+.04));
  float w=(.12+.88*theta)/(dist+1.26);
  w*=w;
  float range=exp2(textureLod(distances,vec3(polarD,float(index)),0.).r*7.96875)-1.;
  float travel=max(range-dot(D,off),.9*sqrt(dist)+.1);
  vec3 projected=normalize(D*travel+off*.79);
  float layer=float(index/8+(index%8)*30);
  vec3 radiance=textureLod(glints,vec3(polar(projected),layer),blur).rgb;
  sum+=w*pow(radiance,vec3(2.46914));mass+=w;
 }
 return sum*(9.*(1.+rough*1.3)/max(mass,.000001));
}
vec3 specular(vec3 P,vec3 N,vec3 V,vec3 f0,float rough,vec3 gi,float d){
 vec3 reflectDir=reflect(-V,N);
 float ndv=sat(dot(N,V)),a=rough*rough;
 vec3 fres=f0+(1.-f0)*pow(1.-ndv,5.);
 vec3 env=mix(vec3(.065,.044,.042),vec3(.15,.23,.41),smoothstep(-.4,.72,reflectDir.z));
 vec3 spec=env*fres*(.13+.74*sat(luma(gi)*2.8))*(1.-.49*rough);
 if(mirror==0&&glossyLight>.0&&quality>.48&&rough<.73&&d<54.&&P.z<29.&&P.x<110.&&P.x> -110.&&P.y> -106.&&P.y<239.){
  float factor=(1.-smoothstep(29.,54.,d))*(1.-smoothstep(.47,.73,rough))*(1.-smoothstep(19.,29.,P.z));
  vec3 local=localSpecular(P,N,reflectDir,rough);
  vec3 reflectance=f0+(max(f0,vec3(1.-rough))-f0)*pow(1.-ndv,5.);
  float visibility=.40+.60*sat(sqrt(luma(gi)*2.05));
  spec=mix(spec,local*reflectance*(.96-.38*rough)*visibility,sat(factor*glossyLight)*.88);
 }
 vec3 key=normalize(vec3(.1978,-.3297,.9231));
 float ndh=sat(dot(normalize(V+key),N));
 spec+=vec3(.19,.31,.49)*fres*pow(ndh,1.4/(.01+a*a))*sat(dot(N,key))*sat(gi.b*2.2);
 if(d>(mirror!=0?19.:66.)||quality<.24||rough>.79)return spec;
 ivec3 cell=ivec3(clamp(floor((P+vec3(120,112,0))*.25),vec3(0),vec3(59,89,7)));
 cell.x*=3;
 int stop=quality>.74&&d<19.&&mirror==0?3:quality>.44&&d<37.?2:1;
 vec3 highlight=vec3(0);
 for(int block=0;block<3;block++){
  if(block>=stop)break;
  uvec4 ids=texelFetch(clusters,cell+ivec3(block,0,0),0);
  for(int k=0;k<4;k++){
    int ix=int(ids[k]);vec4 lamp=texelFetch(sourceLights,ivec2(0,ix),0);
    vec3 l=lamp.xyz-P;
    float d2=dot(l,l)+.015;vec3 L=l*inversesqrt(d2);
    float nl=dot(N,L);
    if(nl<=.01)continue;
    vec4 axis=texelFetch(sourceLights,ivec2(2,ix),0);
    float lambert=axis.w==1.?sat(-dot(L,axis.xyz)):.25;
    float r2=lamp.w*lamp.w*(axis.w==1.?.24:.66);
    float m=clamp(a*a+.31*r2/(r2+d2),.004,1.);
    float h=sat(dot(N,normalize(V+L)));
    float q=h*h*(m-1.)+1.;
    float ndf=m/(q*q*.318309886*9.8696044);
    float k1=(a+.13)*.48;
    float geomV=1./(4.*mix(ndv,1.,k1)*mix(nl,1.,k1));
    vec4 power=texelFetch(sourceLights,ivec2(1,ix),0);
    float light=nl*ndf*geomV*power.w*lambert/(PI*(d2+r2+.03));
    highlight+=power.rgb*min(light,12.);
  }
 }
 vec3 visible=sqrt(clamp(gi*1.23,vec3(.0002),vec3(1.)));
 return spec+min(vec3(3.),fres*highlight*visible)*(.97-.59*rough);
}
void main(){
 if(mirror!=0&&pos.z<-.014)discard;
 int id=flags&1023;
 vec4 base=texelFetch(palette,ivec2(0,id),0);
 vec4 glow=texelFetch(palette,ivec2(1,id),0);
 vec4 opt=texelFetch(palette,ivec2(2,id),0);
 vec3 V=eye-pos;float d=max(.001,length(V));V/=d;
 vec3 dp=dFdx(pos),dq=dFdy(pos);
 // The film's large triangular blossom silhouettes intercept the baked
 // light. At arm's reach the actual animated flowers take their place.
 if(id>=281&&id<=284&&d<34.){
   float threshold=fract(52.9827*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
   if(smoothstep(11.75,32.,d)<=threshold)discard;
 }
 vec3 N=normalize(cross(dp,dq));
 if(dot(N,V)<0.)N=-N;
 vec3 fw=abs(N);
 if(curvature.w>.001){
   vec3 guide=curvature.xyz*mix(-1.,1.,step(0.,dot(curvature.xyz,N)));
   N=normalize(N*(1.-.964*curvature.w)+.964*guide);
 }
 vec2 uv=fw.z>max(fw.x,fw.y)?pos.xy:fw.x>fw.y?pos.yz:pos.xz;
 // Keep texture grain, frame normals and the nearby lights in vessel space.
 bool afloat=kind>=11&&kind<=19&&kind!=18;
 vec3 moored=pos,localN=N,localV=V;
 if(afloat){
   mat2 im=mat2(ferryRot.x,-ferryRot.y,ferryRot.y,ferryRot.x);
   vec3 d0=pos-ferryXYZ;
   moored=vec3(110.32,153.5,24.049)+vec3(im*d0.xy,d0.z);
   localN.xy=im*N.xy;localV.xy=im*V.xy;
   vec3 w=abs(localN);
   uv=w.z>max(w.x,w.y)?moored.xy:w.x>w.y?moored.yz:moored.xz;
 }
 vec2 texAt=bake.xy/vec2(textureSize(irr,0));
 vec4 lights=(flags&8192)!=0?textureLod(irr,texAt,0.):vec4(bake,1.);
 vec3 gi=lights.rgb;
 gi=8.*pow(gi+((flags&8192)!=0?.00196:.00588),vec3(3.125));
 if((flags&2048)!=0)gi*=.81+.43*dot(N,vec3(.22,-.34,.74));
 vec3 daylight=vec3(0.);
 if(day()>.0){
   daylight=(flags&8192)!=0?vec3(lights.a,textureLod(solar,texAt,0.).rg)*vec3(255./63.,255./47.,255./47.):dayPoint;
   daylight*=daylight;
   if((flags&2048)!=0){
    float closeup=smoothstep(145.,225.,d);
    daylight.x=max(daylight.x,(.172+.328*closeup)*(.74+.53*N.z));
    daylight.y=max(daylight.y,sat(dot(N,SUNSET))*.176);
    daylight.z=max(daylight.z,sat(dot(N,SUNRISE))*.234);
   }
   gi*=1.-.28*lightBlend.x-.535*lightBlend.y;
   gi+=lightBlend.x*(vec3(.524,.344,.575)*daylight.r+vec3(1.74,.658,.205)*daylight.g);
   gi+=lightBlend.y*(vec3(.756,1.02,1.685)*daylight.r+vec3(2.52,1.89,1.416)*daylight.b);
 }
 if(pos.y<7.&&dot(festivalLight,festivalLight)>.0001){
   float south=1.-smoothstep(-73.,7.,pos.y);
   float wash=sat(dot(N,vec3(0.,-.91,.41)));
   gi+=festivalLight*south*(.073+.694*wash);
 }
 float rawR=base.a,metal=glow.a;
 int kind=int(opt.x+.5);
 vec3 pigment=base.rgb;
 vec3 emission=glow.rgb;
 float bump=.0,tone=1.,grain=.5;
 if(kind!=0&&d<85.&&(mirror==0||d<26.)){
  vec2 st=uv*(kind==1?vec2(.268,.423):kind==2?vec2(.39,.475):kind==5||kind==6?vec2(1.6,1.4):vec2(.422));
  int layer=clamp(kind-1,0,4);
  vec3 scan=texture(materials,vec3(st,float(layer))).xyz-.5;
  float fade=1.-smoothstep(33.,85.,d);
  grain=scan.y+.5;
  if(kind==1){
   float rings=sin(720.*st.y+noise(st*vec2(6.,39.))*7.1);
   tone=1.+(scan.y*1.45+rings*.057)*fade;
   bump=.0049;
  }else if(kind<=4){tone=1.+scan.y*(kind==4?.65:1.47)*fade;bump=kind==3?.035:kind==2?.009:.006;}
  else if(kind==5||kind==6){
   tone=1.+(.58*scan.y+.19*(noise(uv*4.)-.5))*fade;
   bump=.001;
   if(id>=271&&id<=275){float h=fract(pos.z*.23-.085);tone*=.73+.34*sin(PI*h);}
  }else if(kind==7){
   vec2 k=vec2(dot(pos.xy,vec2(6.31,8.57)),pos.z*8.64+dot(pos.xy,vec2(.671,-.282)));
   float mask=noise(k+noise(k.yx*2.15)*.132)*.55+noise(k.yx*vec2(2.45,1.07))*.257+noise(k*9.73)*.153+.04*noise(k*37.);
   pigment=id==663?pigment*(.61+mask*.82):mix(vec3(.014,.094,.078),vec3(.363,.636,.511),smoothstep(.183,.898,mask));
   float speck=smoothstep(.797,.931,noise(k*vec2(20.31,31.46)+.45*noise(k*68.)));
   pigment*=1.-.51*speck;
   rawR=.098+mask*.106+speck*.094;
   bump=.0004;
  }else if(kind==8){
   vec2 q=uv*22.;
   float arcs=1.-smoothstep(.055,.145,abs(fract(3.*length(fract(q)-.5))-.5));
   pigment=mix(pigment,id==301?vec3(.287,.132,.054):vec3(.731,.397,.117),arcs*.7*(1.-smoothstep(1.7,5.,d)));
   bump=.0012;
  }else if(kind==9){tone=1.+scan.y*.41; bump=.00036;}
  else if(kind==10){tone=1.+.08*sin(601.*uv.x)*sin(393.*uv.y)+scan.y*.47; bump=.0026;}
  else if(kind==11)tone=1.+scan.y*.19;
  else if(kind==12){
   vec2 k=vec2(dot(pos.xy,vec2(7.535,-9.054)),pos.z*14.21);
   float lo=noise(k*vec2(1.171,1.743)+.32*noise(k.yx*1.858));
   float ripple=.41*noise(k*6.53)+.39*noise(k*11.)+.20*noise(k*19.78);
   float islands=smoothstep(.042,.121,abs(lo-.53+.245*(ripple-.5)));
   float pits=smoothstep(.796,.963,noise(pos.xy*451.+pos.z*236.));
   tone=.76+.401*lo+.103*ripple+.062*(islands-.5)-pits*.38;
   if(id==683||id==686||id==685||id==689){
    pigment+=mix(vec3(.013,.047,.031),vec3(.294,.395,.354),smoothstep(.184,.889,lo*.789+.211*ripple))*(.341+.659*islands);
   }
   tone+=.036*sin(553.*pos.z+.531*lo);
   rawR=.105+.061*ripple+pits*.155;
   bump=.000195;
   emission+=pigment*.018;
  }else if(kind==13){
   float a=.41+.53*sat(dot(N,V));
   tone=.973+.157*scan.y+.078*noise(uv*357.751);
   emission+=pigment*(.065+.081*(1.-a));
   bump=.000266;
  }else if(kind==14){
   float v=sin(321.*pos.y+time)+cos(516.*pos.x-time);
   N=normalize(N+.0028*vec3(v,sin(224.*pos.x+.432*time),0.));
   tone=1.+.121*noise(uv*126.28+time*.083);
   rawR=.081;
  }
  rawR+=scan.z*(kind>=12?.036:.183)*fade;
  vec3 t=cross(dq,N),b=cross(N,dp);float det=dot(dp,t);
  vec3 grad=dFdx(scan.r)*t+dFdy(scan.r)*b;
  N=normalize(N-grad*(sign(det)*bump*fade/max(abs(det),.0000001)));
 }
 if(id==280&&d<36.){
   vec2 bark=vec2(uv.x+.067*pos.z,pos.z+.13*uv.x);
   float whorl=noise(3.2*bark);
   vec2 cut=bark*vec2(43.,6.72)+whorl*4.75;
   float g=noise(cut)*.64+noise(cut.yx*vec2(3.4,2.37))*.36;
   float lines=smoothstep(.55,.77,noise(bark*vec2(6.54,104.)+2.*whorl));
   float closeup=1.-smoothstep(8.,36.,d);
   float gain=.54+.97*g-.236*lines;
   pigment*=mix(1.,gain,closeup)*mix(vec3(1.),vec3(.47,.947,.51),.83*(1.-smoothstep(.3,.867,pos.z))*whorl);
   rawR=mix(.414,.703,g);
   vec3 t=cross(dq,N),b=cross(N,dp);float det=dot(dp,t);
   N=normalize(N-(dFdx(gain)*t+dFdy(gain)*b)*(sign(det)*.0034*closeup/max(abs(det),1.e-7)));
 }
 // Paper and etched brass in the port. The design is fixed in object space.
 float pixel=d*(2.*invLens.y)/res.y;
 if(id==348&&abs(pos.x)>2.37&&abs(pos.x)<2.74&&pos.z>2.44&&pos.y< -18.6&&pos.y> -58.){
   float sy=round((pos.y+57.4)/4.8);
   vec2 q=pos.xy-vec2(sign(pos.x)*2.5559,-57.4+sy*4.8);
   vec2 plate=vec2(.5+(fw.x>fw.y?q.y*sign(N.x)/.379:-q.x*sign(N.y)/.318),.5-(pos.z-2.77)/.581);
   vec3 stamp=impression(48.+mod(sy,4.),plate,pixel*459.);
   float paper=texture(materials,vec3(uv*2.6,4.)).g;
   vec2 oval=(plate-.5)*2.;
   float falloff=exp(-.77*dot(oval,oval));
   float backing=coil(pos.z,42.,.043,pixel);
   float blocked=max(stamp.r,stamp.g*.93);
   vec3 color=mix(vec3(1.09,.38,.111),vec3(.014,.0043,.0019),blocked);
   emission=color*vec3(.7+.16*falloff,.7+.38*falloff,.51+.53*falloff)*(1.03+2.87*falloff);
   tone*=(.54+paper*.91)*(.99-.36*backing)*(1.-.56*stamp.b);
 }else if(id==647||id==648){
   float sy=round((pos.y-95.5)/1.51),sx=sign(pos.x);
   float h=7.932+.076*cos(sx*1.687+sy);
   vec2 q=vec2((pos.x-sx*5.74)*-sx,pos.y-(95.5+sy*1.51));
   float a=atan(q.y*-sx,q.x)/PI;
   vec2 plate=vec2(fract(.5+a*2.),.5-(pos.z-h)*2.4);
   vec3 stamp=impression(48.+mod(4.+sy,12.),plate,pixel*603.);
   float shade=max(.13,mix(.03,1.,abs(dot(V,N))));
   tone*=(.39+.47*shade)*(1.-.54*coil(pos.z-h,59.,.091,pixel))*(1.-.48*stamp.b);
   emission*=mix(vec3(1.),vec3(.032,.018,.014),max(stamp.r,stamp.g));
   emission*=.53+.58*max(.0,1.-abs(pos.z-h)*4.79);
 }else if(id>=603&&id<=610){
   if(id<609){
    float diff=max(.0,abs(dot(V,N)));
    float rib=coil(pos.z,44.,.081,pixel);
    tone*=.36+.61*diff;
    tone*=1.-.67*rib;
    tone*=.928-.25*fw.z;
    if(id==603&&abs(pos.x+14.33)<.456&&abs(pos.y-123.83)<.46&&abs(pos.z-7.345)<.451){
      vec2 delta=pos.xy-vec2(-14.328,123.83);
      float a=atan(delta.y,delta.x)/PI;
      vec3 stamp=impression(49.,vec2(fract(a+.5),.5-(pos.z-7.345)*1.13),pixel*242.);
      emission*=mix(vec3(1.),vec3(.058,.0032,.0023),max(stamp.r,stamp.g*.72));
      tone*=1.-.56*stamp.b;
    }
   }else tone*=.963-.055*sin(pos.z*78.);
 }else if((id==361||id==360||id==340||id==571||id==362||id==363||id>=510&&id<=512)&&d<110.){
   float rib=coil(pos.z,45.,.07,pixel);
   float paper=texture(materials,vec3(uv*1.51,4.)).g;
   tone*=mix((.65+.63*paper)*(.41+.51*abs(dot(N,V)))*(1.-.58*rib),.93,smoothstep(56.,109.,d));
 }
 if(id==646&&fw.x>.74){
   float k=round((pos.y-92.69)/5.87),side=sign(pos.x);
   float z=11.775+2.611*sin(k*2.374+side)+2.677;
   vec2 q=vec2(.5+sign(N.x)*(pos.y-92.69-k*5.87)/3.495,.5-(pos.z-z)/5.246);
   float row=k+(side>0.?21.:0.);
   float key=hash21(vec2(k+.58,side*.76));
   vec3 stroke=impression(row,q,pixel*67.);
   vec3 ramp=dyed(key),litText=mix(vec3(1.,.633,.352),vec3(.902,.966,1.),step(.464,key));
   float speed=sin(2.*time+row*.5)*.025+.955;
   float border=.24+.72*pow(sat(length(q-.5)*1.34),2.);
   emission=ramp*(.028+.073*border+.205*stroke.b+.11*stroke.g);
   emission+=mix(litText,ramp,mod(k,2.)*.32)*stroke.r*2.427;
   emission+=mix(ramp,litText,.36)*stroke.g*1.98;
   emission*=speed*(1.-.032*sin(1900.*q.y)*(1.-smoothstep(.008,.018,pixel)));
   pigment=vec3(.031,.017,.023)+.162*ramp+.066*stroke.b;
   rawR=.329;
 }
 if((id==351||id>=543&&id<=548||id>=352&&id<=358)&&d<168.){
   // The two closest buildings have different footprints and heights.
   // Determine which structure owns a crossing hip by its roof and floor.
   vec2 ab=texelFetch(joinery,clamp(ivec2(floor(pos.xy))+ivec2(128,4),ivec2(0),ivec2(255,243)),0).xy;
   int key=int(ab.x+.5);
   if(key>0){
    vec4 basis=texelFetch(joinery,ivec2(key,244),0);
    vec4 shape=texelFetch(joinery,ivec2(key,245),0);
    vec4 wall=texelFetch(joinery,ivec2(key,246),0);
    if(ab.y>.5&&pos.z>wall.z+.065){
     key=int(ab.y+.5);
     basis=texelFetch(joinery,ivec2(key,244),0);
     shape=texelFetch(joinery,ivec2(key,245),0);
     wall=texelFetch(joinery,ivec2(key,246),0);
    }
    vec2 right=basis.zw,front=vec2(-right.y,right.x);
    vec2 offset=pos.xy-basis.xy;
    vec2 local=vec2(dot(offset,right),dot(offset,front));
    float fl=(pos.z-shape.x)/shape.y;
    vec2 q=abs(local)/shape.zw;
    bool along=q.x<q.y;
    vec2 panel=along?local:local.yx;
    float height=fract(fl);
    float floorNum=floor(fl);
    float hash=hash21(vec2(float(key)*.18,17.213+floorNum));
    float light=hash21(vec2(float(key)*.78,34.83));
    float depth=abs(panel.y);
    vec2 axis=along?right:front;
    if(id==351){
     // Lapped trough tiles with semicircular cover tiles, copper nails
     // and thin wet edges. Suppress unresolvable relief on the horizon.
     float coverage=1.-smoothstep(83.,168.,d);
     float spacing=mix(.244,.313,light);
     vec2 st=vec2(panel.x,depth)*vec2(1./spacing,3.24);
     vec2 tile=floor(st+.5);
     vec2 p=fract(st+.5)-.5;
     float shade=hash21(tile+float(key)*.83);
     float factor=1.-smoothstep(.032,.147,pixel);
     float raised=exp(-p.x*p.x*48.);
     float rib=coil(st.x,1.,.13,pixel/spacing);
     float join=coil(st.y+.5+.082*raised,1.,.029,pixel*3.24);
     float channel=coil(abs(p.x)-.19,1.,.019,pixel/spacing);
     float ridges=1.-.393*join-.284*channel;
     float body=mix(.814,1.177,shade);
     float low=.052+noise(vec2(panel.x*1.98,depth*.42));
     float varnish=.49+.43*light;
     float micro=texture(materials,vec3(panel*vec2(.943,.86),2.)).g;
     tone*=mix(1.,(.879+.217*low)*mix(1.,body,factor)*(1.+.15*rib)*ridges,coverage);
     pigment*=mix(vec3(.731,.924,1.05),vec3(1.116,.846,.788),light)*1.36;
     rawR=mix(rawR,.268+.084*shade+.122*join+.133*micro-.079*rib,coverage);
     vec3 tangent=normalize(vec3(axis,0.)-N*dot(vec3(axis,0.),N));
     vec3 crossFall=cross(tangent,N);
     float side=sign(dot(crossFall.xy,(along?front:right)*sign(panel.y)));
     float slope=(-4.08*raised*p.x-.029*sign(p.x));
     N=normalize(N-tangent*slope*factor-crossFall*side*(.043-.36*join)*factor);
     float sidelight=dot(N,normalize(vec3(.19,-.33,.92)));
     float soft=.25+.75*max(0.,sidelight);
     vec3 moonshine=vec3(.103,.194,.357);
     vec3 reflected=reflect(-V,N);
     float sunbow=pow(sat(dot(reflected,normalize(vec3(.19,-.33,.92)))),14.);
     float cap=pow(sat(1.-abs(dot(V,N))),3.);
     float stray=pow(sat(1.-abs(fract(fl-.224)-.5)*2.),3.);
     vec3 ambient=(.134+.22*max(0.,N.z))*moonshine*soft*varnish;
     ambient+=vec3(.071,.027,.008)*stray;
     emission+=ambient*(.25+.54*rib+.35*micro)*ridges+moonshine*(sunbow*.44+cap*.16)*varnish;
     emission*=coverage;
     metal=max(metal,.213+.171*rib);
    }else if(id>=543){
     vec2 pt=vec2(panel.x,(height-.336)*shape.y);
     vec2 proj=vec2(dot(V.xy,axis),V.z)/max(.31,abs(dot(V,N)));
     vec2 v=pt-proj*(.206+.213*hash);
     float halfSpan=along?wall.x:wall.y;
     float span=(halfSpan-.21)/max(1.,floor((halfSpan+.431)/1.55));
     float side=floor(pt.x/span);
     float room=hash21(vec2(side+float(key)*37.4,floorNum+sign(panel.y)*.415));
     float veil=noise(v*vec2(1.456,.438)+float(key)*.71);
     float cloth=texture(materials,vec3(pt*.963,4.)).y;
     float trans=.257+.487*smoothstep(.176,.821,veil)+.209*noise(v*vec2(11.,1.679));
     float ribs=coil(pt.y,4.537,.029,pixel);
     float frame=coil(pt.x,6./span,.034,pixel);
     float bar=coil(pt.x,1./span,.018,pixel);
     float paper=(.657+.648*cloth)*trans;
     float ht=sat((height-.333)/.438);
     float lamp=.91+.73*exp(-2.76*dot(vec2((fract(v.x/span)-.5)*1.71,(ht-.4)*1.68),vec2((fract(v.x/span)-.5)*1.71,(ht-.4)*1.68)));
     float inner=1.-.411*smoothstep(.47,.81,abs(ht-.46)+.18*noise(v*.95));
     // Occlusion of interior rails and tied bamboo blinds. Different
     // offsets against the outer layer produce parallax along each street.
     float blind=smoothstep(.291,.722,room)*smoothstep(.161,.19,ht-.374*room);
     blind*=.37+.16*coil(v.y,23.4,.217,pixel);
     float lattice=max(frame,ribs);
     float deep=max(bar,.813*coil(v.x-.128,1.688,.027,pixel+.024));
     float iris=1.-.317*lattice-.118*frame*ribs;
     float exposed=mix(.78,1.14,room)+.081*sin(float(key)+time*.741);
     float glow=paper*iris*(1.-blind)*inner*lamp*(1.-.74*deep)*exposed;
     tone*=mix(glow+.071,.817,smoothstep(81.,167.,d));
     emission*=mix(vec3(1.16,.867,.633),vec3(.957,.971,1.12),.28*hash+.49*room)*1.24;
    }else{
     float drip=pow(sat(1.-height),3.);
     float lime=.716+.623*noise(vec2(panel.x*4.,pos.z*.37));
     tone*=1.-.187*drip*lime;
    }
   }
 }
 if(id==706)emission*=.91+.31*cos(pos.y*4.71+time*2.13);
 if(id==708){
   vec3 k=texture(materials,vec3(uv*3.4,4.)).rgb;
   tone*=.639+.619*k.y+.152*noise(uv*18.4);
 }
 if(id>=667&&id<=671&&d<64.){
    vec3 h=reflect(-V,N);
    float glint=smoothstep(.977,1.,abs(h.x*.622+h.y*.216+h.z*.753));
    float edge=pow(1.-sat(dot(N,V)),2.);
    emission=emission*(.571+1.731*edge)+vec3(1.,.87,.766)*glint*3.77;
    rawR=.108;
 }
 if(id==359&&d<70.){
   vec2 st=pos.xy*1.37;
   vec2 cell=stone(st+noise(st*4.)*.022);
   float seam=smoothstep(.004,.037,cell.x);
   float coverage=1.-smoothstep(20.,64.,d);
   float f=(.12+.80*seam+.18*cell.y);
   tone*=mix(1.,f*1.15,coverage);
   float relief=seam*.0072;
   vec3 T=cross(dq,N),B=cross(N,dp);
   float det=dot(dp,T);
   N=normalize(N-(dFdx(relief)*T+dFdy(relief)*B)*(sign(det)*coverage/max(abs(det),.0000001)));
   rawR+=.026*cell.y-.085*seam;
 }
 if(id==268){
   float tatami=sin(uv.y*320.)*.13+sin(uv.y*130.)*.042+noise(uv*vec2(5.,99.))*.41;
   tone*=.48+.27*tatami;
   pigment*=vec3(1.03,.94,.88);
 }
 if(id==270||id==307||id==315||id==304){
   float wood=.43*noise(uv*vec2(155.,6.))+.57*noise(uv*vec2(59.,3.));
   tone*=.62+.55*wood;rawR*=.68;
 }
 if(id>=486&&id<=497)tone*=.76+.47*noise(pos.xy*vec2(8.9,12.2));
 float rough=clamp(rawR,.075,.95);
 vec3 albedo=pigment*max(.13,tone);
 if(id==6||id==32||id==7||id>=12&&id<=16){
  vec2 localUV;
  float ss=sign(pos.x);
  int layer=8;
  if(id==6){
    localUV=.5-vec2(ss*(mod(pos.y+2.89+.545,1.09)-.545)/.77,(mod(pos.z-1.111-.65+.505,1.01)-.505)/.736);
    layer=5;
  }else if(id==32){
    localUV=.5-vec2(ss*(mod(pos.y+2.34+1.09,2.18)-1.09)/1.887,(pos.z-1.111-8.606)/3.12);
    layer=7;
  }else if(id==7){
    float stepNum=round((pos.y-.156)/.36);
    localUV=vec2(atan(pos.y-stepNum*.36-.156,pos.x-ss*2.93)*(3./PI),1.-(pos.z-1.111-(stepNum+1.)*.18-.018)/.209);
    layer=6;
  }else localUV=pos.xy*.82;
  vec3 ink=pow(texture(materials,vec3(localUV,float(layer))).rgb,vec3(2.2));
  albedo*=ink;emission*=ink;
  if(id>=12&&id<=16){albedo*=.74;emission*=.78;}
 }
 vec3 col=emission*max(.16,tone)*(1.-.104*lightBlend.x-.29*lightBlend.y);
 if(opt.y>.5){
  vec3 f0=mix(vec3(.039),albedo,metal);
  col+=albedo*gi*(1.-metal*.68);
  if(afloat){
   localN=vec3(mat2(ferryRot.x,-ferryRot.y,ferryRot.y,ferryRot.x)*N.xy,N.z);
   col+=specular(moored,localN,localV,f0,rough,gi,d);
  }else col+=specular(pos,N,V,f0,rough,gi,d);
  if(day()>.0&&rough<.77){
   vec3 refl=reflect(-V,N);
   vec3 fres=f0+(1.-f0)*pow(1.-sat(dot(V,N)),5.);
   vec3 sky=vec3(.431,.273,.456)*lightBlend.x+vec3(.571,.842,1.43)*lightBlend.y;
   sky*=.77+.48*refl.z;
   float x=pow(sat(dot(refl,SUNSET)),2.7/(rough*rough*rough+.0017));
   float y=pow(sat(dot(refl,SUNRISE)),2.7/(rough*rough*rough+.0028));
   vec3 sparkle=vec3(1.,.49,.208)*(x*daylight.g*lightBlend.x)+vec3(1.,.91,.78)*(y*daylight.b*lightBlend.y);
   col+=fres*(sky*daylight.r+sparkle*1.89/(.009+rough*rough))*(1.-.73*rough);
  }
 }else{
  col*=.99+.016*sin(time*1.86+pos.x*.9+pos.y*1.7)+.010*sin(time*4.11+pos.z*2.);
 }
 if(pos.x>8.48&&pos.x<15.94&&pos.y>155.32&&pos.y<164.23&&pos.z<9.8&&pos.z>5.71){
   vec3 away=pos-vec3(15.518254,159.852813,7.663);
   vec2 frameCoord=vec2(.5+dot(away.xy,vec2(.01551415,-.99987965))/4.834,.5-away.z/2.719);
   if(id==644){
    vec3 display=textureLod(reel,clamp(frameCoord,vec2(.002),vec2(.998)),max(0.,log2(max(.5,d*invLens.y*507./res.y)))).rgb;
    col=pow(display,vec3(2.33))*2.59+vec3(.009,.008,.016);
   }else if(opt.y>.5){
    vec3 spill=pow(textureLod(reel,clamp(frameCoord*.47+.265,.08,.92),8.).rgb,vec3(2.1));
    float receive=sat(dot(normalize(-away),N));
    col+=spill*(.088+albedo)*(.4+1.72*receive)/(1.+.12*dot(away,away));
   }
 }
 if(id>=533&&id<=542&&fw.z<.55){
   vec2 win=uv*vec2(.58,.49);vec2 coordinate=fract(win);
   vec2 ind=floor(win);
   float a=hash21(ind+floor(pos.yy+pos.xx)*.001);
   float mask=step(.16,coordinate.x)*step(coordinate.x,.82)*step(.29,coordinate.y)*step(coordinate.y,.65);
   col+=mix(vec3(.077,.244,.48),vec3(.52,.295,.135),step(.87,a))*mask*step(.58,a)*.78;
 }
 if(id>=763&&id<=765){
  float t=clamp((pos.x-79.57)*.72,0.,1.);
  float grain=.67+.21*noise(pos.xz*vec2(16.,83.))+noise(pos.xy*77.126)*.16;
  float facing=sat(dot(N,normalize(vec3(-.76,-.34,.88))));
  vec3 albedo=id==763?vec3(.223,.323,.054):id==764?vec3(.411,.513,.122):vec3(.514,.414,.267);
  col+=albedo*grain*(.249+.237*facing+.043*t);
 }
 if(id==766){
  vec2 uv=pos.xy-vec2(79.59,37.715);
  float r=length(uv);
  float age=mod(time-8.171,10.6);
  float phase=age*22.71-r*49.68;
  float impulse=smoothstep(r*1.89,r*1.94+.21,age)*exp(-max(0.,age-r*1.73-.74)*2.38);
  float ripples=.076*sin(uv.x*28.+time*4.)*sin(uv.y*40.+time*3.)+cos(phase)*impulse;
  vec3 rn=normalize(vec3(ripples*uv/max(r,.003)*.28,1.));
  float reflection=pow(sat(dot(normalize(V+normalize(vec3(.16,-.32,.96))),rn)),68.);
  float glimmer=pow(sat(.5+.5*cos(phase)),14.)*impulse;
  col+=vec3(.259,.678,1.17)*(.142*glimmer+.626*reflection);
  col*=.93+sin(41.*r)*.094;
 }
 if(id==767||id==768){
  float drop=noise(pos.xy*37.64+pos.z*35.72+time*9.11);
  float fres=pow(1.-sat(dot(N,V)),2.);
  col=mix(col,vec3(.39,.721,.936)*(.171+.491*drop+.773*fres)+vec3(.892,.841,.781)*pow(drop,5.),.756);
 }
 if(id>=537&&id<=542)col*=1.87;
 if(id>=281&&id<=284){
   float roseSpot=noise(pos.xy*.512+pos.z*vec2(.359,.419));
   col*=mix(vec3(.447,.482,.729),vec3(.936,.877,.978),smoothstep(.15,.917,roseSpot));
 }
 if(id==757||id==759||id==761){
   float side=sat(dot(N,V));
   float ribs=coil(pos.z,60.,.069,pixel);
   float band=.824+.173*noise(pos.xy*51.+pos.z*38.1)+.074*noise(uv*8.);
   col*=mix(vec3(.454,.246,.161),vec3(1.12,1.114,.991),sqrt(side))*(1.-.227*ribs)*band;
 }
 if(kind==11)col+=pigment*vec3(.057,.033,.058);
 if(pos.z<3.){
  vec2 q=pos.xy*1.25+pos.z*.2;
  float rip=sin(q.x*3.+time*1.41)+sin(q.y*5.+time*.852)+sin((q.x+q.y)*5.2-time);
  col+=vec3(.017,.058,.094)*gi*max(0.,1.-abs(rip)*1.6)*(1.-smoothstep(0.,2.2,pos.z));
 }
 image=vec4(finiteRGB(haze(col,pos,d)),1.);
 geom=vec4(octEncode(N),rough,opt.y*clamp(.16+metal*.66+(1.-rough)*.29,0.,1.));
}
// -- oceanVert
out vec3 pos;
void main(){
 vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 pos=vec3(v*1750.,0.);
 gl_Position=VP*vec4(pos,1.);
}
// -- ocean
in vec3 pos;
uniform sampler2D reflected,transmit,shore;
uniform float waveAge;
uniform vec4 footprints[12],floaters[14];
uniform int footCount,lampCount;
uniform int transparentSea;
uniform vec4 cropGate;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
float pool(vec2 p,float r){
 return pow(sat(1.-length(p)/r),2.78);
}
vec2 waves(vec2 p,float d){
 float t=time*.67;
 vec2 aw=vec2(1.43,.87);
 vec2 q=p*vec2(2.98,4.71)+vec2(.28,.42)*time;
 vec2 r=noise(q*1.8+t)*vec2(1.1,.93)+q*1.22;
 float a=sin(q.x*1.74+q.y*1.58+t*1.6);
 float b=cos(r.x*1.12-r.y*1.33+t*1.96);
 float c=cos(q.x*.6+q.y*2.8-t*.6);
 float e=noise(r*.34-t)*2.-1.;
 float h=sin(p.x*3.2-p.y*4.11-t)*.08;
 vec2 grad=vec2(a*.36+b*.23+c*.14+e*.7+h,b*.38-a*.28-c*.45-e*.42);
 float f=1.-smoothstep(6.,36.,d);
 grad+=f*(vec2(noise(p*vec2(22.,41.)+time*.75),noise(p*vec2(11.5,29.3)-time*.5))-.5)*.59;
 return grad*(1.-.73*smoothstep(22.,165.,d));
}
void main(){
 vec3 V=eye-pos;float d=length(V);V/=max(.001,d);
 vec2 p=pos.xy,g=waves(p,d);
 float washLight=0.;
 vec3 glimmer=vec3(0.);
 if(d<19.){
  for(int i=0;i<12;++i){
   if(i>=footCount)break;
   vec4 f=footprints[i];
   vec2 rel=p-f.xy;
   float v=dot(rel,rel);
   if(v<9.){
    float rad=sqrt(v+.00001),age=time-f.z;
    float lead=age*(1.684-.234*age);
    float dif=rad-lead;
    if(dif>-.817&&dif<.136){
     float k=.94*exp(-age*1.64)*(1.-smoothstep(1.88,2.702,age));
     float guard=smoothstep(.0,.078,age)*smoothstep(.0,.083,rad);
     float a=dif/(.089+.03*age);
     float w=exp(-a*a*1.91)-.56*exp(-pow(abs(a+1.53),2.)*1.5)+.263*exp(-pow(abs(a+3.),2.)*1.82);
     float edge=guard*k*f.w;
     g+=rel/rad*w*edge*1.84;
     washLight+=max(.0,w)*edge*(.384+.716*noise(p*36.-time*.21));
    }
   }
  }
  for(int j=0;j<14;++j){
   if(j>=lampCount)break;
   vec4 l=floaters[j];
   vec2 rel=p-l.xy;
   float v=dot(rel,rel);
   if(v>3.67)continue;
   float scale=abs(l.z),distance=sqrt(.0001+v);
   float angle=distance*24.-time*4.926+l.x*.559;
   float w=scale*exp(-2.74*distance);
   float wave=sin(angle)*w;
   g+=rel/distance*wave*.503;
   vec3 tint=l.z<0.?vec3(.061,.593,1.):vec3(1.,.445,.097);
   glimmer+=tint*(.51*w+.088*abs(wave))*(1.17+g.x*.39+g.y*.11);
  }
 }
 vec3 n=normalize(vec3(g*.068,1.));
 float ndv=sat(dot(n,V)),fres=.037+.90*pow(1.-ndv,4.66);
 vec2 screen=gl_FragCoord.xy/res;
 vec2 planeGradient=vec2(dot(R.xy,g),dot(U.xy,g));
 vec2 offset=vec2(planeGradient.x*.72,planeGradient.y+dot(F.xy,g)*.73)*.013;
 offset*=(.35+.39*sat(d*.109))/cropGate.xy;
 vec2 coord=clamp(screen+offset,vec2(.001),vec2(.999));
 vec3 refl=texture(reflected,coord).rgb;
 float blur=mix(.012,.034,1.-ndv);
 float factor=mix(.42,.83,smoothstep(6.,45.,d));
 vec3 hazeBlur=vec3(0.);
 vec2 wet=vec2(.0003,blur)/cropGate.xy;
 for(int i=1;i<=5;i++){
  float w=float(i)/5.;
  hazeBlur+=.1*(texture(reflected,coord+wet*w*w).rgb+texture(reflected,coord-wet*w*w).rgb);
 }
 refl=mix(refl,hazeBlur,factor);
 vec3 r=reflect(-V,n);
 float edge=smoothstep(0.,.04,min(min(screen.x,1.-screen.x),min(screen.y,1.-screen.y)));
 refl=mix(skyColor(r)*.6,refl,edge*.97+.03);
 vec3 water=mix(vec3(.011,.033,.074),vec3(.084,.109,.229),.34*(1.-ndv));
 vec2 q=p-vec2(65,-16)+g*.42;
 float light=1.742*pool(q-vec2(-14.06,-10.01),3.27)+.98*pool(q+vec2(15,5),3.46)
 +1.18*pool(q-vec2(5,-7.5),4.93)+.93*pool(q-vec2(-3.75,3.),4.26)
 +pool(q-vec2(-6.,10.5),4.97)+.557*pool(q+vec2(6.,14.),4.47)
 +.732*pool(q+vec2(41.,2.),2.7)+.622*pool(q-vec2(-43.,7.),3.5)+.476*pool(q+vec2(31.,8.),2.37);
 vec3 aqua=vec3(.061,.396,.869)*.089*(1.-smoothstep(9.,47.,length(q+vec2(5.,3.))));
 aqua+=vec3(.151,.852,1.443)*light;
 float ripple=.74+.52*noise(p*vec2(3.8,7.6)+time*.2);
 float lunarSpec=pow(sat(dot(r,MOON)),235.)*(1.-day());
 vec3 bank=texture(shore,(p+vec2(192.,152.))/vec2(384.,432.)).rgb;
 float wash=(1.-smoothstep(.0,.031,bank.b))*(.5+.5*sin(time*3.-bank.b*178.+g.x*2.));
 water*=.98-.43*bank.g;
 water+=vec3(.023,.068,.117)*wash;
 if(transparentSea==1){
  vec2 off=vec2(dot(R.xy,g),dot(U.xy,g)+dot(F.xy,g)*.7);
  vec3 below=texture(transmit,clamp(screen+off*.018/cropGate.xy,vec2(.001),vec2(.999))).rgb;
  float approach=1.-smoothstep(.0,.62,eye.z);
  float clear=(.72+.22*approach)*smoothstep(.055,.84,ndv+.27*approach)*(1.-smoothstep(4.4,8.25,eye.z))*(1.-smoothstep(7.8,17.,d));
  water=mix(water,below,clear);
 }
 vec3 col=water+aqua*ripple+vec3(.29,.55,.91)*lunarSpec;
 col+=vec3(.223,.96,1.682)*washLight*(1.-.45*day());
 col+=glimmer*(1.-.33*day());
 // The contour is in the same metric coordinates as the low-water grid.
 vec2 q0=abs((p+vec2(1.75,57.9))/vec2(36.1,44.53));
 if(all(lessThan(q0,vec2(1.048)))){
   float levee=dot(q0*q0,q0),rim=abs(levee-.982)*13.;
   float turn=smoothstep(.04,.79,rim);
   float glow=.41+.17*cos(dot(p,vec2(2.3,2.1))-.91*time)+.73*noise(p*6.1+g*.24);
   col+=vec3(.038,.311,.431)*glow*(1.-turn);
   col+=vec3(.005,.027,.022)*(1.-smoothstep(.77,.97,levee))*(.71+.5*noise(p*vec2(.63,.58)+g*.191));
 }
 if(waveAge>0.){
    float deep=distance(p,vec2(.0,-72.));
    float k=smoothstep(0.,2.08,waveAge)*(1.-smoothstep(16.93,19.36,waveAge))*(1.-smoothstep(62.,85.,deep));
    float ring=.5+.5*sin(deep*.427-waveAge*3.89+noise(p*.23)*1.9);
    float current=.619*noise(p*vec2(.317,.453))+.381*noise(p*vec2(.55,1.53)+.18*waveAge);
    float throwLight=pow(smoothstep(.34,.968,current+.144*ring),2.01);
    col+=k*vec3(.034,.42,.971)*throwLight*(.683+3.68*pow(smoothstep(.67,.848,noise(p*5.21-waveAge*.16)),3.2));
 }
 col+=refl*(.172+.602*fres)*mix(vec3(.69,.79,.97),vec3(1.),fres);
 if(day()>.0){
  float sun1=pow(sat(dot(r,normalize(SUNSET))),198.);
  float sun2=pow(sat(dot(r,normalize(SUNRISE))),148.);
  col+=vec3(1.,.503,.21)*sun1*lightBlend.x*(1.3+.52*ripple);
  col+=vec3(1.,.77,.57)*sun2*lightBlend.y*1.67;
  col+=refl*(1.-fres)*.27*day();
  col+=lightBlend.x*vec3(.086,.026,.054)+lightBlend.y*vec3(.057,.135,.209);
 }
 image=vec4(finiteRGB(haze(col,pos,d)),1.);geom=vec4(0.);
}
// -- effects
in vec2 uv;
uniform sampler2D frame,normalDepth,zBuffer;
uniform float nearZ,farZ;
layout(location=0)out vec4 result;
float realZ(float z){return nearZ*farZ/(farZ-z*(farZ-nearZ));}
vec3 posAt(vec2 p,float depth){
 vec2 q=(p*2.-1.-jitter)*invLens;
 return (F+R*q.x+U*q.y)*depth;
}
// Single scattering through the ray-traced lamp and solar visibility field.
// Clip the ray to the actual occupied volume. The intervals expand gently in
// the distance, keeping the small shafts beneath the eaves stable in motion.
uniform sampler3D scattering;
uniform float volume,phaseSample;
uniform int highVolume;
vec3 aerosol(vec3 incoming,float depth){
 if(eye.z<0.||volume<=0.||quality<.535)return incoming;
 vec3 D=rayDir(uv);
 vec3 lo=vec3(-119.9,-104.9,.03),hi=vec3(119.9,246.9,36.72);
 vec3 inv=mix(vec3(1.),vec3(-1.),lessThan(D,vec3(0.)))/max(vec3(.000001),abs(D));
 vec3 a=(lo-eye)*inv,b=(hi-eye)*inv;
 vec3 pin=min(a,b),pout=max(a,b);
 float first=max(max(pin.x,pin.y),max(0.,pin.z));
 float last=min(min(pout.x,pout.y),min(depth/max(.01,dot(D,F)),pout.z));
 float len=min(last-first,92.);
 if(len<.01)return incoming;
 float key=fract(52.982*.999*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))+.618034*phaseSample);
 int taps=highVolume==1?34:quality>.79?12:8;
 taps=min(taps,int(len*1.24)+4);
 float extinction=0.;
 vec4 gathered=vec4(0.);
 for(int i=0;i<39;i++){
  if(i>=taps)break;
  float t=(float(i)+key)/float(taps);
  float offset=t*(.559+.441*t)*len;
  vec3 where=eye+D*(first+offset);
  vec3 loc=(where+vec3(120.,105.,0.))/vec3(240.,352.,36.75);
  vec4 v=textureLod(scattering,loc,0.);
  v.xy=(exp2(5.05952*v.xy)-1.)*.125;
  v.xy*=sqrt(.026+min(v.xy,vec2(1.1)));
  float edge=min(min(loc.z,1.-loc.z)*2.4,min(.5-abs(loc.x-.5),.5-abs(loc.y-.5))*7.1);
  float factor=smoothstep(0.,.314,edge);
  float local=.51+.49*exp2(-where.z*.117);
  float drift=.87+.13*sin(dot(where.xy,vec2(.174,.276))+.49*where.z+.326*time);
  float gain=(.559+.882*t)*factor*local*drift*exp2(-offset*.0186);
  gathered+=v*gain;extinction+=gain;
 }
 float scale=len*volume/float(taps);
 gathered*=scale;
 float transmittance=exp(-(.00147+.00271*day())*scale*extinction);
 vec3 lanterns=vec3(1.,.46,.211)*gathered.x+vec3(.256,.511,1.)*gathered.y;
 float dawn=sat(dot(D,SUNRISE)),dusk=sat(dot(D,SUNSET));
 float light=.00185+.00323*day();
 vec3 beams=vec3(1.,.443,.21)*lightBlend.x*gathered.z*(.24+.959*pow(dusk,6.));
 beams+=vec3(.775,.822,1.)*lightBlend.y*gathered.w*(.29+1.342*pow(dawn,5.));
 vec3 radiance=lanterns*mix(.00418,.00338,day())+beams*light;
 return incoming*transmittance+radiance*(.54+.46*transmittance);
}
vec3 glossy(vec3 P,vec3 V,vec3 N,float rough,float seed){
 vec3 dir=reflect(-V,N);
 vec3 reflectedColor=vec3(0.);
 float travelled=.025+seed*.09;
 float stepSize=.059;
 float prevDelta=0.;
 int n=quality>.78?20:13;
 for(int i=0;i<20;i++){
   if(i>=n)break;
   travelled+=stepSize;
   vec3 p=P+dir*travelled+N*.011;
   float z=dot(p,F);
   vec2 screen=(vec2(dot(p,R),dot(p,U))/(invLens*z)+jitter)*.5+.5;
   if(z<.04||any(greaterThan(abs(screen-.5),vec2(.5))))break;
   float gap=z-realZ(textureLod(zBuffer,screen,0.).r);
   if(gap>0.&&gap<stepSize*2.4+.053&&prevDelta<=0.&&travelled>.18){
    float fade=smoothstep(0.,.058,.5-max(abs(screen.x-.5),abs(screen.y-.5)));
    float r=stepSize;
    for(int j=0;j<3;j++){
     r*=.5;p+=dir*(gap>0.?-r:r);z=dot(p,F);
     screen=(vec2(dot(p,R),dot(p,U))/(invLens*z)+jitter)*.5+.5;
     gap=z-realZ(textureLod(zBuffer,screen,0.).r);
    }
    vec2 blur=vec2(.00091,.0022)*rough*min(6.,travelled);
    reflectedColor=.42*textureLod(frame,screen,0.).rgb;
    reflectedColor+=.29*(textureLod(frame,screen+blur,0.).rgb+textureLod(frame,screen-blur,0.).rgb);
    reflectedColor*=fade*(1.-smoothstep(8.,34.,travelled));
    break;
   }
   prevDelta=gap;stepSize*=1.28;
 }
 return min(reflectedColor,vec3(3.3));
}
void main(){
 vec3 col=texture(frame,uv).rgb;
 vec4 aux=texture(normalDepth,uv);
 float z=realZ(texture(zBuffer,uv).r);
 if(aux.w>.001&&z<45.){
  vec3 N=octDecode(aux.xy),P=posAt(uv,z),V=normalize(-P);
  float ao=0.,seed=hash21(floor(uv*res));
  if(quality>.52){
   float radius=.21+.12*smoothstep(2.,12.,z);
   float scale=.5*radius/z;
   float a=seed*6.28;
   vec2 mode=vec2(cos(a),sin(a));
   for(int i=0;i<8;i++){
    vec2 pt=uv+mode*(float(i)+.8)*.125*min(vec2(.081),scale/invLens);
    float h=realZ(textureLod(zBuffer,pt,0.).r);
    vec3 dp=posAt(pt,h)-P;
    float len=max(.0001,length(dp));
    ao+=sat(dot(dp,N)/len-.09-.004/len)*(1.-smoothstep(.008,radius*1.26,len));
    mode=mat2(-.737,.676,-.676,-.737)*mode;
   }
   col*=1.-min(.47,ao*.12);
  }
  if(quality>.61&&aux.z<.48&&z<26.&&abs(N.z)>.51&&aux.w>.22){
   float fres=mix(.105,.69,pow(1.-sat(dot(V,N)),4.3));
   col+=glossy(P,V,N,aux.z,seed)*fres*aux.w*1.45*(1.-smoothstep(.19,.49,aux.z));
  }
 }
 result=vec4(finiteRGB(aerosol(col,z)),1.);
}
// -- filter
in vec2 uv;
uniform sampler2D source;
uniform int start;
out vec4 result;
vec3 get(vec2 pt){
 vec3 v=texture(source,pt).rgb;
 if(start==1){
  v=finiteRGB(v);
  float b=largest(v);v*=smoothstep(.32,1.34,b);
  v*=min(1.,(9.+log2(max(b,1.))*1.35)/max(.001,b));
 }
 return v;
}
void main(){
 vec2 t=1./vec2(textureSize(source,0));
 vec3 c=get(uv)*.25;
 c+=(get(uv+t*vec2(.72,.72))+get(uv-t*vec2(.72,.72))+get(uv+t*vec2(.72,-.72))+get(uv-t*vec2(.72,-.72)))*.1875;
 result=vec4(c,1.);
}
// -- print
in vec2 uv;
uniform sampler2D picture,blur0,blur1,blur2,blur3,blur4,blur5;
uniform sampler3D grade;
uniform float exposure,bloom,edgeMode;
uniform vec4 cropGate;
out vec4 result;
vec3 soft(sampler2D b,vec2 pt){
 vec2 dp=.79/vec2(textureSize(b,0));
 return texture(b,pt).rgb*.43+.1425*(texture(b,pt+dp).rgb+texture(b,pt-dp).rgb+texture(b,pt+vec2(dp.x,-dp.y)).rgb+texture(b,pt+vec2(-dp.x,dp.y)).rgb);
}
vec3 film(vec3 c){
 vec3 z=clamp((log2(max(c,vec3(0.))+.000030517578125)+15.)/23.,0.,1.);
 return texture(grade,(z*48.+.5)/49.).rgb;
}
// Oriented spatial edge sampling. No changing sample sequence, and no
// cross-frame blending of still architecture and moving water.
float intensity(vec3 c){float y=luma(c);return sqrt(y/(.38+y));}
vec3 trimEdges(vec2 p,vec3 center){
 vec2 dx=1./vec2(textureSize(picture,0));
 vec3 nw=texture(picture,p+dx*vec2(-1,1)).rgb;
 vec3 ne=texture(picture,p+dx).rgb;
 vec3 sw=texture(picture,p-dx).rgb;
 vec3 se=texture(picture,p+dx*vec2(1,-1)).rgb;
 float a=intensity(nw),b=intensity(ne),d=intensity(sw),e=intensity(se),c=intensity(center);
 float mn=min(c,min(min(a,b),min(d,e))),mx=max(c,max(max(a,b),max(d,e)));
 if(mx-mn<max(.039,mx*.113))return center;
 vec2 tangent=vec2((d+e)-(a+b),(b+e)-(a+d));
 float r=max(abs(tangent.x),abs(tangent.y));
 if(r<.034)return center;
 float strength=smoothstep(.055,.26,mx-mn);
 vec2 field=tangent*dx*(.93/(r+.026));
 vec3 side=(texture(picture,p+field*.61).rgb+texture(picture,p-field*.61).rgb)*.5;
 vec3 along=(texture(picture,p+field*1.61).rgb+texture(picture,p-field*1.61).rgb)*.5;
 float within=1.-smoothstep(.048,.24,abs(intensity(along)-intensity(side)));
 vec3 candidate=mix(side,along,.31*within);
 float safe=1.-smoothstep(.094,.31,abs(intensity(candidate)-c));
 return mix(center,candidate,.73*strength*safe);
}
void main(){
 vec2 q=uv*cropGate.xy+cropGate.zw-.5;float radius=dot(q,q);
 vec3 c=texture(picture,uv).rgb;
 if(edgeMode>=0.)c=mix(trimEdges(uv,c),c,.72*edgeMode);
 vec3 h=soft(blur0,uv)*vec3(.019,.014,.014)+soft(blur1,uv)*.027+soft(blur2,uv)*.04+soft(blur3,uv)*.044+soft(blur4,uv)*.035+soft(blur5,uv)*.032;
 vec3 streak=vec3(0);
 for(int i=1;i<=6;i++){float a=float(i)/6.;vec2 delta=vec2(a*a*.054/cropGate.x,0.);
 streak+=(texture(blur1,uv-delta).rgb+texture(blur1,uv+delta).rgb)*.00155*(1.-a*.83);}
 c=(c+(h+streak*vec3(.93,.98,1.19))*bloom)*exp2(exposure);
 c*=1.-.216*smoothstep(.028,.51,radius);
 c=film(c);float l=luma(c);c=mix(vec3(l),c,1.072);
 c+=vec3(.0004,.0035,.011)*pow(1.-l,3.);
 c*=vec3(1.002,1.,.991);
 float grain=hash21(gl_FragCoord.xy);
 result=vec4(c+(grain-.5)*.0078,1.);
}
// -- measure
uniform sampler2D zBuffer;
uniform vec2 at;
uniform float nearZ,farZ;
out vec4 packedDepth;
void main(){
 float z=textureLod(zBuffer,at,0.).r;
 float d=nearZ*farZ/(farZ-z*(farZ-nearZ));
 float code=round(65535.*sat(log2(max(1.,d/nearZ))/log2(farZ/nearZ)));
 packedDepth=vec4(floor(code/256.),mod(code,256.),0.,255.)/255.;
}
// -- preview
in vec2 uv;
uniform sampler2D colorImage,zBuffer;
uniform float nearZ,farZ,focus,pupil;
out vec4 projected;
float distanceZ(vec2 at){
 float z=textureLod(zBuffer,at,0.).r;
 return nearZ*farZ/(farZ-z*(farZ-nearZ));
}
float coc(float depth){return pupil*(1./depth-1./focus)*res.y*.5/invLens.y;}
void main(){
 vec3 center=textureLod(colorImage,uv,.0).rgb;
 float z=distanceZ(uv),r=coc(z);
 float rad=min(29.,abs(r));
 if(rad<.63){projected=vec4(center,1.);return;}
 float angle=hash21(floor(floor(uv*res)*.5))*6.28318;
 vec2 dir=vec2(cos(angle),sin(angle));
 vec3 sum=center;float w=1.;
 // The preview uses a depth-gated disc, the saved exposure samples
 // the actual aperture by translating the lens and shifting its frustum.
 for(int i=0;i<25;i++){
   float k=sqrt((float(i)+.53)*.04);
   vec2 q=uv+dir*(rad*k)/res;
   float s=distanceZ(q);
   float a=smoothstep(k*rad-.98,k*rad+1.12,abs(coc(s)))+.008;
   if(s>z*1.017)a=max(a,r>0.?.54:.98);
   if(s<z*.973&&r<0.)a*=.011;
   sum+=textureLod(colorImage,q,0.).rgb*a;
   w+=a;dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
 }
 projected=vec4(sum/w,1.);
}
// -- resolve
in vec2 uv;
uniform sampler2D fresh,history,zBuffer;
uniform float nearZ,farZ,blendFrame;
uniform int still;
uniform mat4 prior;
out vec4 resolved;
vec3 compress(vec3 c){return c/(1.+.196*luma(c));}
vec3 expandC(vec3 c){return c/max(.005,1.-.196*luma(c));}
void main(){
 vec2 stepUV=1./res;
 vec3 c=texture(fresh,uv).rgb;
 float z=texture(zBuffer,uv).x;
 float depth=nearZ*farZ/(farZ-z*(farZ-nearZ));
 if(still==1){
  vec3 priorColor=texelFetch(history,ivec2(gl_FragCoord.xy),0).rgb;
  resolved=vec4(mix(c,priorColor,blendFrame),depth);
  return;
 }
 vec3 d=rayDir(uv+jitter*.5);
 vec4 pr=prior*vec4(eye+d*(depth/dot(d,F)),1.);
 vec2 u=.5+.5*pr.xy/max(pr.w,.0001);
 vec4 h=texture(history,clamp(u,vec2(0.),vec2(1.)));
 vec3 mid=compress(c),minC=mid,maxC=mid,total=vec3(0);
 for(int i=0;i<4;i++){
  vec2 off=i==0?vec2(-1,0):i==1?vec2(1,0):i==2?vec2(0,-1):vec2(0,1);
  vec3 v=compress(texture(fresh,uv+off*stepUV).rgb);
  minC=min(minC,v);maxC=max(maxC,v);total+=v;
 }
 float speed=length(u-uv)*res.y;
 float clip=(all(lessThan(abs(u-.5),vec2(.499)))&&pr.w>.001)?1.:0.;
 vec3 err=.045*(maxC-minC)+.0016;
 vec3 prev=clamp(compress(h.rgb),minC-err,maxC+err);
 float trust=blendFrame*clip*mix(.995,.71,smoothstep(.86,15.,speed));
 float factor=mix(.38,1.,1.-smoothstep(.015,.09,abs(h.a-pr.w)/max(.12,pr.w)));
 float w=factor*trust;
 // Subpixel reconstruction. Limit history to the local colour neighbourhood.
 vec3 finalC=mix(mid,prev,w);
 resolved=vec4(max(vec3(0.),expandC(finalC)),depth);
}
// -- actorVert
layout(location=4)in vec2 petal;
out vec2 calyx;
layout(location=0)in vec4 local;
layout(location=1)in vec4 transformX;
layout(location=2)in vec4 transformY;
layout(location=3)in vec4 transformZ;
uniform int kind;
uniform float zone;
out vec3 pos,model;
out float seed,fade;
flat out int id;
void main(){
 calyx=petal;
 vec3 origin=vec3(transformX.w,transformY.w,transformZ.w);
 vec3 q=local.xyz;id=int(local.w+.5);
 seed=fract(dot(transformZ.xyz+transformX.xyz,vec3(12.41,29.26,238.51)));
 fade=1.;
 if(kind<4){
  float k=min(1.55,.536-q.x);
  float a=kind==1?.66:kind==2?.98:1.65;
  float phase=kind==1?.0:fract(float(gl_InstanceID)*.618)*6.28;
  float swing=(.006+.111*k*k)*cos(k*6.54-time*a*2.8+phase);
  q.yz+=kind==1?swing*vec2(.21,.76):swing*vec2(1.,.227);
 }
 if(kind==4){
  float a=seed*125.1+time*1.4;
  float floorZ=zone==7.&&origin.x< -88.?.869:zone==3.?clamp(origin.y*.5+1.11,1.111,5.79):zone==7.?0.:5.79;
  if(zone==7.&&origin.x>62.&&origin.y>27.&&origin.y<55.)floorZ=.834;
  float fall=zone==6.?3.8:zone==7.?6.3:7.9;
  float v=fract((origin.z-floorZ-time*(.235+.19*seed))/fall);
  origin.z=floorZ+v*fall;
  fade=smoothstep(0.,.055,v)*(1.-smoothstep(.91,1.,v));
  origin.xy+=vec2(.64*sin(a*.75)+.52*cos(a*.34),.64*cos(a*.64));
  q.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xz;
  q.xy=mat2(cos(a*.67),sin(a*.67),-sin(a*.67),cos(a*.67))*q.xy;
  q*=fade*1.14;
 }
 if(kind==5){
  float a=dot(origin.xy,vec2(.5,.24));
  float wave=sin(a+time*1.32);
  origin+=vec3(.075*sin(a+time*.35),.12*cos(a*.47+time*.29),.018*wave+.007*cos(time*1.64-a));
  q.xy+=vec2(.045*wave,.062*cos(time+a))*q.z;
 }
 model=q;
 q=vec3(dot(transformX.xyz,q),dot(transformY.xyz,q),dot(transformZ.xyz,q));
 pos=q+origin;
 if(kind>=6&&kind<=8){
   pos.x+=.032*sin(pos.z*1.12+time*1.18+pos.y*.45);
   pos.y+=.018*cos(pos.x*1.27+time*1.42);
 }
 gl_Position=VP*vec4(pos,1.);
}
// -- actorFrag
uniform sampler3D gardenLight;
in vec2 calyx;
in vec3 pos,model;
in float seed,fade;
flat in int id;
uniform int kind;
uniform sampler2D palette;
uniform sampler2DArray materials;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
void main(){
 vec4 c=texelFetch(palette,ivec2(0,id),0),e=texelFetch(palette,ivec2(1,id),0);
 float lit=texelFetch(palette,ivec2(2,id),0).y;
 vec3 view=eye-pos;float d=length(view);
 vec3 N=normalize(cross(dFdx(pos),dFdy(pos)));
 if(dot(N,view)<0.)N=-N;
 float moon=dot(N,normalize(vec3(.19,-.33,.92)));
 vec3 color=e.rgb;
 if(kind<4){
  float rim=pow(1.-sat(dot(N,view/d)),2.);
  float pulse=sin(model.x*25.-time*2.9+model.z*31.);
  color*=.93+.13*moon+.12*pulse;
  if(largest(e.rgb)<1.08)color+=c.rgb*(.14+rim*.63+max(0.,N.z)*.14);
  else color*=mix(.86,1.31,rim);
 }else if(kind==4)color=vec3(.96,.45,.66)*(.71+.56*seed+.17*moon);
 else if(kind==5){
  if(id==334){
   float k=pow(sat((.54-length(model-vec3(.018,0,.278)))/.425),2.);
   color=mix(vec3(1.,.245,.035),vec3(1.,.734,.245),sat(k/.59));
   float paper=texture(materials,vec3(model.xz*2.+model.yz,4.)).r;
   color*=(1.24+7.32*k)*(.88+.24*paper)*(.97+.047*sin(seed*5.+time*3.1));
  }else color+=c.rgb*vec3(.81,.52,.32)*(.38+.59*abs(moon));
 }else if(kind<9){
  float elevated=step(33.,pos.y)*step(-88.,pos.x)+step(pos.x,-88.)*step(122.,pos.y);
  if(pos.x>61.&&pos.x<102.&&pos.y>24.&&pos.y<68.)elevated=0.;
  float top=pos.z-5.38*elevated;
  float sky=.21+.49*sat((top-3.76)*.242)+.178*abs(moon);
  float iris=pow(1.-sat(dot(N,view/d)),3.);
  vec3 light=mix(vec3(1.54,.618,.658),vec3(.837,.734,1.236),smoothstep(4.9,9.1,top));
  float occl=.3+.7*smoothstep(.048,.139,length(model));
  color+=c.rgb*light*(sky+.28*seed);
  color*=mix(vec3(.537,.312,.402),vec3(1.151,1.06,1.144),.188+.69*occl+.123*seed);
  color+=c.rgb*(.029+.243*iris)*(.25+.75*abs(moon));
  // Direct glow of the paper lamps, bounced light and occlusion at the actual
  // position of the swaying branches. This volume shares coordinates with fog.
  vec4 irradiance=textureLod(gardenLight,(pos+vec3(120.,105.,0.))/vec3(240.,352.,36.75),0.);
  vec2 lum=(exp2(5.05952*irradiance.xy)-1.)*.125;
  float space=dot(irradiance.zw,vec2(.5));
  float shade=dot(irradiance.zw,lightBlend);
  float roseSpot=noise(pos.xy*.512+pos.z*vec2(.359,.419));
  float edge=smoothstep(.2,.81,roseSpot*.67+.33*noise(pos.xz*1.945+pos.y*.613));
  float mixRose=smoothstep(.83,2.6,lum.x*6.4+lum.y*2.1);
  vec3 glow=vec3(1.21,.717,.641)*lum.x+vec3(.453,.793,1.37)*lum.y;
  vec3 roseTint=mix(vec3(.728,.722,.977),vec3(1.17,.98,.922),mixRose);
  float face=.52+.48*abs(dot(N,MOON));
  float forward=pow(sat(-dot(view/d,MOON)),5.);
  color*=roseTint*(.314+.331*edge+.227*space+.134*face);
  color+=c.rgb*glow*(.53+.243*edge)*(.681+.45*face);
  color+=vec3(.45,.58,1.16)*space*(.09+.408*forward)*(.31+.69*face);
  color+=vec3(.044,.029,.051)*edge;
  color*=.876+.163*seed;
  color*=1.+.16*shade;
 }else color+=c.rgb*lit*vec3(.17,.23,.39)*(.61+.51*abs(moon));
 if(kind>3&&lit>.5){
  color+=c.rgb*(lightBlend.x*vec3(1.24,.554,.49)*(.51+.86*sat(dot(N,SUNSET)))+lightBlend.y*vec3(1.36,1.22,1.194)*(.62+.9*sat(dot(N,SUNRISE))));
 }
 if(kind>=6&&kind<8&&id>=384&&id<=391&&d<14.){
   // Cherry petals have a deep red attachment and translucent pale sides.
   float petalR=sat(calyx.y+.041*abs(calyx.x));
   float close=1.-smoothstep(3.6,14.,d);
   float recess=smoothstep(.008,.679,petalR);
   vec3 style=mix(vec3(.72,.073,.122),vec3(1.034,1.122,1.067),sqrt(recess));
   float inward=1.-smoothstep(.0,.187,petalR);
   float edge=smoothstep(.742,.984,petalR)+.35*smoothstep(.823,.996,abs(calyx.x));
   color*=mix(vec3(1.),style,close);
   color+=vec3(.198,.026,.028)*inward*close;
   color+=vec3(.12,.093,.137)*close*edge*(.753+.23*abs(moon));
   if(kind==6){
    float fibers=calyx.x/(.562+petalR*.718)*6.24;
    float textureA=noise(calyx*vec2(14.15,4.52)+seed*47.);
    fibers+=.27*textureA+.513*sin(4.8*petalR+seed)*abs(calyx.x);
    float grad=fwidth(fibers);
    float lines=1.-smoothstep(.02,.096+min(.24,grad),abs(fract(fibers+.512)-.5));
    float grain=(noise(calyx*vec2(112.,66.)+seed*32.)-.5);
    float weight=smoothstep(.09,.25,petalR)*(1.-smoothstep(.51,1.,petalR));
    float light=pow(sat(dot(normalize(view/d+MOON),N)),12.);
    float height=(.39+.61*textureA);
    vec3 wax=vec3(1.,.843,.923)*light*(.274+.217*height);
    color+=(vec3(.091,.02,.061)-color*.189)*lines*weight*(1.-smoothstep(.098,.727,grad));
    color*=1.+.191*(textureA-.5)+.306*grain*(1.-smoothstep(.41,1.72,d));
    color+=wax*(.231+.769*edge);
   }
 }
 if(kind==6&&id==241)color+=vec3(.836,.514,.193)*(.46+.454*abs(moon));
 image=vec4(haze(color,pos,d),1.);geom=vec4(0.);
}
// -- moteVert
layout(location=0)in vec4 particle;
layout(location=1)in vec2 attr;
uniform sampler2D palette;
out vec4 tint;
out float steam;
void main(){
 vec3 pos=particle.xyz;float radius=particle.w;
 float seed=fract(float(gl_VertexID)*.6180339887);
 float phase=seed*95.;float z=attr.y;
 tint=vec4(texelFetch(palette,ivec2(1,int(attr.x)),0).rgb,1.);
 steam=0.;
 if(z==2.){
   pos+=vec3(4.3*sin(time*.168+phase*.052),2.7*cos(time*.18+phase*.13),1.26*sin(time*.51+phase*.084));
   pos.y+=.44*cos(pos.x*.15+time*.3);radius*=.56;
   tint.rgb*=.23+.29*pow(.5+.5*sin(time*1.74+phase),2.);
 }else if(z==3.||z==7.){
   pos+=vec3(.128*sin(time*.59+phase),.213*cos(time*.58+phase),.167*sin(time*.572+phase*2.13));
   tint.rgb*=.281+.22*pow(.5+.5*sin(time*1.617+phase),2.);
   radius*=.813;
 }else if(z==33.){
   pos+=vec3(.66*sin(time*.59+phase),.39*cos(time*.79+phase*2.5),.219*sin(time*1.831+phase));
   tint.rgb*=vec3(1.17,1.339,.681)*(.013+1.439*pow(.5+.5*sin(time*(2.57-seed)+phase),4.));
   tint.a*=1.-.87*lightBlend.y;
 }else if(z==31.||z==32.){
   steam=1.;
   float age=fract(seed*4.76+time*(.286+.084*seed));
   float breeze=sin(particle.x*4.1+particle.y+time*1.257);
   float angle=age*7.52-time*1.73+particle.x*3.71+particle.y;
   pos.xy+=age*vec2(.045*sin(angle)+.067*breeze+.026*sin(phase),.036*cos(angle*.941)+.028*cos(phase));
   pos.z+=age*(z==31.?.387:.285)+.016*seed;
   radius*=.463+age*1.471;
   tint=vec4(vec3(.92,.78,.649),pow(sin(PI*age),1.176)*(z==31.?.0157:.0278)*(1.-smoothstep(3.9,10.,distance(pos,eye))));
 }else{
  pos+=vec3(.116*sin(time*1.36+phase),.175*cos(time*1.19+phase),.185*sin(time*1.52+phase));
  tint.rgb*=.35+.65*pow(.5+.5*sin(time*2.91+phase),3.);
  if(z==5.){radius*=.415;tint.rgb*=.42;}
  if(particle.y>84.&&abs(particle.x)<10.){radius*=.724;tint.rgb*=.56;}
 }
 gl_Position=VP*vec4(pos,1.);
 float pixels=radius*res.y/(invLens.y*max(gl_Position.w,.08));
 gl_PointSize=clamp(pixels*2.4,1.35,steam>.5?128.:10.);
 tint.a*=smoothstep(.004,.56,pixels)*sat(1.-gl_Position.w/155.);
 tint.rgb=min(tint.rgb,vec3(12.));
}
// -- moteFrag
in vec4 tint;
in float steam;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
void main(){
 vec2 q=gl_PointCoord*2.-1.;
 float a=exp(-dot(q,q)*(steam>.5?4.6:6.3));
 image=vec4(tint.rgb*tint.a*a,0.);
 geom=vec4(0.);
}

// -- lightPetal
uniform vec3 place,inkA,inkB;
uniform vec4 cue;
uniform vec2 counts;
uniform int strand;
out vec3 ink;
out vec2 flame;
out float fibre;
out float glint;
float dice(float x){
 uint q=uint(x+7.)*747796405u+2891336453u;
 q=((q>>((q>>28u)+4u))^q)*277803737u;
 return float((q>>22u)^q)/4294967296.;
}
void main(){
 float t=cue.x,r=cue.y,di=cue.z;
 float i=float(gl_InstanceID),id=i+di*1171.;
 float fade=(1.-smoothstep(1.43,2.61,t))*(1.-.46*day());
 vec3 center=place+vec3(t*1.619,t*.035,-3.813*t*t);
 float ax=gl_VertexID%6==0||gl_VertexID%6==3||gl_VertexID%6==5?-1.:1.;
 float by=gl_VertexID%6<2||gl_VertexID%6==3?0.:1.;
 gl_PointSize=1.;glint=0.;fibre=0.;flame=vec2(0.);
 if(strand==2){
   flame=vec2(ax,by*2.-1.);
   float size=r*(.24+.756*(1.-exp(-2.42*t))+.071*t);
   gl_Position=VP*vec4(center+(R*flame.x+U*flame.y)*size,1.);
   ink=fade*mix(inkA,vec3(1.,.69,.414),.238);
   return;
 }
 bool inside=i>=counts.x;
 float index=inside?i-counts.x:i,n=inside?counts.y:counts.x;
 float angle=2.39996323*index+di+.112*(dice(id)-.5);
 float h=2.*(index+.27+.46*dice(id+651.))/n-1.;
 float er=sqrt(max(0.,1.-h*h));
 vec3 dir=vec3(er*cos(angle),er*sin(angle),h);
 if(inside&&cue.w>.5){
   angle=2.*PI*index/n;
   dir=vec3(cos(angle),sin(angle)*.21,sin(angle));
 }
 vec3 side=normalize(cross(dir,normalize(place-eye))+.000001);
 vec3 up=normalize(cross(side,dir));
 float k=(float(gl_VertexID/6)+by)/8.;
 float seed=dice(id+70.);
 float spark=dice(id+float(gl_VertexID)*307.);
 float tip=gl_VertexID==0?1.:0.;
 if(strand==1)k=tip>.5?0.:spark;
 float bend=.061*dice(id+11.)-.029;
 float reach=mix(.361,.889,dice(id+161.))*(inside?.74:1.);
 float radius=r*(1.-exp(-t*(inside?2.279:1.952)))*(inside?.567:1.);
 vec3 p=dir*mix(.858,1.1,dice(id+17.))*(1.-reach*k);
 p+=side*(k*bend+(.002+.0039*k)*sin(6.28*(seed+k)));
 p.z+=.121*k-.121*k*k;
 p+=sat((t-.271)/1.84)*k*vec3(.048+.017*sin(p.z*61.),0.,.27-.029*k);
 if(strand==1){
   float direction=dice(11.*id+float(gl_VertexID))*2.*PI;
   p+=.016*(.33+k)*(up*cos(direction)+side*sin(direction))*(1.-tip);
 }
 vec3 v=center+radius*p;
 float pix=max(.0001,2.*invLens.y*abs(dot(v-eye,F))/res.y);
 float d=distance(eye,v);
 float hot=(.531+.611*seed)*smoothstep(0.,.082,t)*fade*exp(-1.36*t);
 hot*=(1.-smoothstep(294.,595.,d))*.76+.24;
 vec3 col=inside?inkB:inkA;
 float scale=(.00193+.00203*dice(id+914.))*radius*(1.-k*.714);
 if(strand==0){
   float width=max(.73*pix,scale);
   v+=ax*side*width;
   flame=vec2(ax,k);
   fibre=seed;
   ink=hot*col*(62.*exp(-4.38*k)+2.08)*min(1.,scale/width);
 }else{
   gl_PointSize=clamp((.057+scale*3.94+.105*tip)/pix,1.36,8.);
   float s=.5+.5*cos(17.*t+seed*155.+spark*411.);
   glint=tip;
   ink=mix(col,vec3(1.,.828,.53),.496+spark*.424)*(11.+33.*tip)*hot*(.14+.99*s*s)*min(1.,(.123+.31*tip)/pix);
   ink*=.35+.65*(1.-smoothstep(.37,1.,k));
 }
 gl_Position=VP*vec4(v,1.);
}
// -- lightDust
uniform int strand;
uniform vec4 cue;
in vec3 ink;
in vec2 flame;
in float fibre;
in float glint;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
void main(){
 vec3 col;
 if(strand==0){
  float gaps=step(.59,hash21(vec2(fibre*113.,floor(flame.y*17.))));
  float stepdown=1.-.91*flame.y*gaps;
  col=ink*(1.-smoothstep(.12,1.,abs(flame.x)))*stepdown;
 }else if(strand==1){
  vec2 p=gl_PointCoord*2.-1.;
  col=ink*exp(-dot(p,p)*mix(5.,3.9,glint));
 }else{
  float d=length(flame),t=cue.x;
  float w=.43+.63*noise(6.1*flame+t*.33+cue.z*7.);
  float mist=(1.-smoothstep(.4,1.,d))*w;
  float pulse=smoothstep(0.,.081,t)*exp(-t*6.85);
  col=ink*(mist*(.363*exp(-t*2.317)+.042)+pulse*(103.*exp(-d*d*320.)+1.516*exp(-d*d*14.)));
 }
 image=vec4(col,0.);geom=vec4(0.);
}

// -- theatreLine
// 72 moving performer models, sampled at the luminous ends of the arms.
// A light projection is allowed to pass through the lake without moving it.
layout(location=0)in vec4 candle;
layout(location=1)in vec4 delta;
layout(location=2)in vec4 spoke;
uniform float age;
uniform int fixtures;
out vec2 coords;
out vec3 lightPower;
out float seed;
vec3 inkOf(int key){
 if(key==0)return vec3(.026,.708,1.)*5.28;
 if(key==1)return vec3(.089,.521,.979)*2.98;
 if(key==2)return vec3(.175,1.,.896)*6.715;
 if(key==3)return vec3(1.,.424,.147)*3.11;
 if(key==4)return vec3(.522,.188,1.)*3.58;
 if(key==5)return vec3(.158,.624,1.)*1.874;
 if(key==6)return vec3(1.,.217,.382)*4.117;
 return vec3(1.,.829,.544)*5.31;
}
vec3 rigInk(int id){
 if(id%4==0)return vec3(.059,.496,1.);
 if(id%4==1)return vec3(.641,.085,.917);
 if(id%4==2)return vec3(.985,.128,.374);
 return vec3(.238,.906,.59);
}
vec3 rig(float a){return vec3(cos(a),sin(a),0.);}
void main(){
 float ax=gl_VertexID==0||gl_VertexID==3||gl_VertexID==5?-1.:1.;
 float by=gl_VertexID<2||gl_VertexID==3?0.:1.;
 float t=age;
 vec3 p,q,dye;
 float bright=0.,width=.001;
 float id=float(gl_InstanceID);
 seed=fract(id*.61803399);
 if(fixtures==0){
   vec3 center=candle.xyz/vec3(256.,182.,1024.);
   float arc=spoke.w/8192.;
   float phase=delta.w*3.248+seed*.465;
   float beat=2.*PI*t+phase;
   center+=delta.xyz/12500.*(.848*sin(beat+.271*sin(.221*beat+phase)));
   center.z+=.065*sin(2.*beat)+.391*sin(arc*6.67+t*2.13);
   center.xy+=.086*vec2(cos(phase+PI*t),sin(phase+2.73*t));
   vec3 span=spoke.xyz/33000.;
   span.xy+=.059*sin(beat+.295)*vec2(sin(arc),-cos(arc));
   p=center-span*1.18;q=center+span*1.18;
   float open=smoothstep(.0,1.486,t-length(center.xy-vec2(0.,-72.))*.022-abs(arc+1.57)*.247);
   float close=1.-smoothstep(17.074,19.26,t+seed*.185);
   float glow=.789+.466*sin(8.*arc-2.53*t+candle.w*.786);
   float v=abs(center.x);
   bright=open*close*glow*(.676+.398*seed)*smoothstep(.82,6.238,distance(eye,center));
   width=.0376;
   dye=mix(inkOf(int(candle.w)),vec3(1.,.586,.271)*3.,.386*(1.-smoothstep(2.,6.,t)));
 }else if(fixtures==1){
   float a=2.*PI*id/18.+.057;
   p=vec3(0.,-72.,1.766)+55.*rig(a);
   float h=a+1.966+.427*cos(t*1.116+id);
   q=vec3(0.,-72.,22.74+16.417*sin(1.547*t+id))+59.*rig(h);
   dye=rigInk(gl_InstanceID);
   bright=(.34+.541*pow(.5+.5*sin(t*4.18+id),2.))*smoothstep(.87,2.33,t)*(1.-smoothstep(8.67,11.08,t));
   width=.0189;
 }else{
   vec3 center=vec3(0.,-82.7,0.);
   if(id<3.){
    float a=id*(2.*PI/3.);
    p=center+2.43*rig(a)+vec3(0.,0.,7.39);
    q=center+vec3(1.31*cos(a+1.456*t),1.291*sin(a+1.29*t),1.755);
   }else{
    float a=(id-3.)*PI*.5+PI*.25;
    p=center+rig(a)*vec3(6.641,6.92,0.)+vec3(0.,0.,2.153);
    q=center+vec3(-1.28*cos(a+1.173*t),1.72*sin(a+t*1.13),6.497);
   }
   dye=mix(rigInk(gl_InstanceID),vec3(.85,.937,1.),.265);
   bright=smoothstep(.0,1.6,t)*(1.-smoothstep(17.4,19.37,t))*(.224+.056*cos(t*3.84+id));
   width=mix(.122,1.17,by);
 }
 vec3 pos=mix(p,q,by);
 vec3 dir=normalize(q-p);
 vec3 side=cross(dir,pos-eye);
 float px=max(.0001,2.*invLens.y*abs(dot(pos-eye,F))/res.y);
 float edge=max(.81*px,width);
 pos+=ax*normalize(side+vec3(.00001))*edge;
 if(fixtures==0)pos+=dir*max(.0,px*.56-length(q-p)*.5)*(by*2.-1.);
 gl_Position=VP*vec4(pos,1.);
 lightPower=dye*min(1.,width/edge)*bright*(1.-smoothstep(188.,339.,distance(eye,pos)))*(1.-.574*day());
 coords=vec2(ax,by);
}
// -- theatreDust
in vec3 lightPower;
in vec2 coords;
in float seed;
uniform int fixtures;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
void main(){
 float x=abs(coords.x),y=coords.y;
 float a=(1.-smoothstep(.13,1.,x));
 if(fixtures==0)a*=1.-smoothstep(.86,1.,abs(y*2.-1.));
 if(fixtures==1)a*=mix(.88,.134,y)*1.53;
 if(fixtures==2)a=pow(1.-x*x,1.56)*pow(1.-y,.71)*(.513+.57*noise(vec2(x*4.+time,y*5.+seed*32.)));
 image=vec4(lightPower*a,0.);geom=vec4(0.);
}

// -- lampVert
layout(location=0)in vec4 lampPoint;
layout(location=1)in vec3 packedNormal;
layout(location=2)in vec4 pose;
layout(location=3)in vec4 state;
flat out int which;
flat out vec3 lampProperties;
out vec3 realPosition,modelPosition,lampNormal;
mat2 rot2(float a){
 float s=sin(a),c=cos(a);return mat2(c,s,-s,c);
}
void main(){
 float phase=state.x,t=time;
 which=int(lampPoint.w+.5);
 lampProperties=state.xyz;
 vec3 pt=lampPoint.xyz*(1./32768.);
 modelPosition=pt;
 if(which==3)pt.xy*=1.0043;
 vec3 n=packedNormal*(1./32767.);
 mat2 x=rot2(.0242*sin(t*1.527+phase)+.0087*cos(t*2.088+phase));
 mat2 y=rot2(.0267*cos(t*1.745+phase*.813));
 mat2 z=rot2(pose.w);
 pt.yz=x*pt.yz;pt.xz=y*pt.xz;pt.xy=z*pt.xy;
 n.yz=x*n.yz;n.xz=y*n.xz;n.xy=z*n.xy;
 float crest=.0091*cos(t*2.48+phase*.913)+.0038*sin(t*1.085+phase);
 lampNormal=n;
 realPosition=vec3(pose.xy,.0005+crest+state.w)+pt*pose.z;
 gl_Position=VP*vec4(realPosition,1.);
}
// -- lampFrag
in vec3 realPosition,modelPosition,lampNormal;
flat in int which;
flat in vec3 lampProperties;
layout(location=0)out vec4 image;
layout(location=1)out vec4 geom;
void main(){
 if(realPosition.z<-.001)discard;
 vec3 p=modelPosition;
 vec3 V=eye-realPosition;
 float d=max(.001,length(V));V/=d;
 vec3 N=lampNormal;
 if(dot(N,V)<0.)N=-N;
 vec3 l=normalize(vec3(.035,.293,.988));
 float seed=lampProperties.x,gift=lampProperties.y,life=lampProperties.z;
 float flame=.99+.039*sin(7.831*time+seed)+.024*sin(time*17.288+7.12*seed);
 vec3 col;
 float hot=.692+.071*cos(seed*.673);
 vec3 fire=mix(vec3(1.,.386,.074),vec3(1.,.748,.256),.477+.217*cos(seed)+.17*life);
 vec3 tint=mix(fire,vec3(.185,.767,1.),gift);
 if(which==2){
   float side=abs(p.y)>abs(p.x)?p.x:p.y;
   float facing=abs(dot(N,V));
   float across=abs(p.z-.348);
   float shade=.247+.461*facing+.082*day();
   float body=exp(-15.58*(side*side+across*across*.882));
   float intensity=flame*shade*(.51+2.14*body);
   if(d<20.){
    vec2 uv=vec2(side,p.z-.061);
    float weave=.53*noise(uv*vec2(261.,301.))+.33*noise(uv*vec2(69.,34.))+.14*noise(uv*vec2(35.,43.));
    float ribs=.78+.22*smoothstep(.051,.184,abs(fract(uv.y*36.185)-.5));
    float k=(.74+.46*weave)*ribs;
    intensity*=mix(k,1.,smoothstep(2.,20.,d));
   }
   intensity*=1.-.22*day();
   col=mix(tint,mix(vec3(1.,.784,.307),vec3(.44,.971,1.),gift),pow(body,3.8))*intensity*(.764+.22*life);
   if(abs(N.z)>.78)col*=.46;
 }else if(which==3){
   col=mix(vec3(.71,.115,.031),vec3(.009,.114,.214),gift)*flame*.64;
 }else{
   float sheen=.23+.77*pow(1.-abs(dot(N,V)),3.);
   vec3 r=reflect(-V,N);
   float h=sat(dot(N,l));
   if(which==1){
    col=vec3(.372,.118,.028)*(.27+.53*h+.31*day());
    col+=vec3(1.54,.651,.21)*pow(sat(dot(r,l)),21.);
    col+=vec3(.461,.273,.128)*sheen;
   }else{
    float grain=.52+.449*noise(p.xy*vec2(161.,64.)+p.z*12.);
    col=vec3(.048,.017,.022)*(.5+grain*.69)*(.56+1.1*day());
    col+=vec3(.076,.091,.158)*sheen*(.7+.3*h);
    col+=tint*pow(.4+.594*sat(r.z),5.)*.077;
   }
 }
 col*=1.-.27*smoothstep(97.,271.,d);
 image=vec4(haze(col,realPosition,d),1.);geom=vec4(0.);
}
