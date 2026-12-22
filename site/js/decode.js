// The harbor is streamed only once. Decoding runs off the render thread.
const width=2048;
const unzig=n=>(n>>>1)^-(n&1);
const u32=(u,i)=>u.getUint32(i,true),f32=(u,i)=>u.getFloat32(i,true);

// Build per-corner normals before dropping Blender's shared vertex indices.
// A real join between surfaces and an almost-flat fan are necessary. Corners
// on beams, screens, boxes and pattern inserts keep their face normals.
function smoothFans(blend,head,links,owner,face,verts,shade,base,n){
 for(let q=0;q<n;q++){
  const first=head[q];
  if(first===-1||links[first]===-1)continue;
  for(let k=first;k>=0;k=links[k]){
   const off=owner[k]*3,id=base+k,u=id*6;
   let nx=face[off],ny=face[off+1],nz=face[off+2];
   let ax=nx,ay=ny,az=nz,curved=false;
   blend[k]=-1;
   let tag=verts[u+3],a=verts[u+4],b=verts[u+5];
   let weight=1,red=a&255,green=a>>8,blue=b&255;
   for(let j=first;j>=0;j=links[j]){
    if(j===k)continue;
    let other=owner[j]*3,p=(base+j)*6;
    let x=face[other],y=face[other+1],z=face[other+2];
    let cosine=x*nx+y*ny+z*nz;
    if(cosine<((tag&1023)===280?.437:.741)||((verts[p+3]^tag)&1023)!==0)continue;
    ax+=x;ay+=y;az+=z;curved=curved||cosine<.99987;
    if((tag&12288)===4096&&(verts[p+3]&12288)===4096){
     let s=verts[p+4],t=verts[p+5];
     weight++;red+=s&255;green+=s>>8;blue+=t&255;
    }
   }
   if(!curved)continue;
   let r=1/(Math.abs(ax)+Math.abs(ay)+Math.abs(az));
   let x=ax*r,y=ay*r;
   if(az<0){let w=(1-Math.abs(y))*(x<0?-1:1);y=(1-Math.abs(x))*(y<0?-1:1);x=w;}
   shade[id*2]=Math.round(x*127)+128;shade[id*2+1]=Math.round(y*127)+128;
   if(weight>1)blend[k]=Math.round(red/weight)|(Math.round(green/weight)<<8)|(Math.round(blue/weight)<<16);
  }
  for(let k=first;k>=0;k=links[k]){
   const rgb=blend[k];if(rgb<0)continue;
   const u=(base+k)*6;verts[u+4]=rgb&65535;verts[u+5]=(verts[u+5]&65280)|(rgb>>16);
  }
 }
}
// Many triangles carry identical attributes across a shared edge. Intern
// these after lighting, leaving every light-map seam and crease independent.
function compact(verts,normals,from,end,indices,at,limit,head,links,remap,n,emit){
 for(let q=0;q<n;q++){
  const first=head[q];if(first===-1)continue;
  for(let j=first;j>=0;j=links[j]){
   let u=(from+j)*6,guide=normals[from+j];
   remap[j]=j;
   for(let k=links[j];k>=0;k=links[k]){
    let t=(from+k)*6;
    if(normals[from+k]===guide&&verts[u+3]===verts[t+3]&&verts[u+4]===verts[t+4]&&verts[u+5]===verts[t+5])remap[j]=k;
   }
  }
 }
 for(let p=from;p<end;p++){
  let t=p-from;
  if(remap[t]!==t){remap[t]=remap[remap[t]];continue;}
  remap[t]=emit;let a=p*6,b=emit*6;
  verts[b]=verts[a];verts[b+1]=verts[a+1];verts[b+2]=verts[a+2];verts[b+3]=verts[a+3];
  verts[b+4]=verts[a+4];verts[b+5]=verts[a+5];normals[emit]=normals[p];
  emit++;
 }
 for(let i=at;i<limit;i++)indices[i]=remap[indices[i]-from];
 return emit;
}
function unpack(buffer){
  const raw=new Uint8Array(buffer),dv=new DataView(buffer);
  if(u32(dv,0)!==0x33554b54)throw Error('场景数据格式错误');
  let blocks=[],offset=8,nv=0,nt=0,maxV=0,count=u32(dv,4),tallies=new Uint32Array(161),npx=0,topCorners=0,topFaces=0;
  // Measure the irradiance atlas before allocating memory.
  for(let bi=0;bi<count;bi++){
    let p=offset;
    const n=u32(dv,p),nf=u32(dv,p+4),v=u32(dv,p+8),tri=u32(dv,p+12);
    const nb=u32(dv,p+72),ni=u32(dv,p+76),charts=u32(dv,p+80),baker=u32(dv,p+84);
    const pos=p+88,tags=pos+6*n,idx=tags+nb,wh=idx+ni,light=wh+2*charts;
    const min=[],max=[],ori=[],step=[];
    for(let i=0;i<3;i++){
      min.push(f32(dv,p+24+i*4));max.push(f32(dv,p+36+i*4));ori.push(f32(dv,p+48+i*8));step.push(f32(dv,p+52+i*8));
    }
    const entry={min,max,ori,step,lod:u32(dv,p+16),kind:u32(dv,p+20),start:nt*12,count:tri*3};
    blocks.push({n,nf,pos,tags,idx,wh,light,baker,charts,entry});
    for(let i=0;i<charts;i++){let h=raw[wh+charts+i];tallies[h]+=raw[wh+i];npx+=h*raw[wh+i];}
    topCorners=Math.max(topCorners,v);topFaces=Math.max(topFaces,nf);
    maxV=Math.max(maxV,n);nv+=v;nt+=tri;offset=light+6*baker;
  }
  if(offset!==raw.byteLength||nv>8000000||!nt)throw Error('分块长度不完整');
  // Shelf packing in descending height order keeps the bay page within
  // WebGL's texture limits even on small devices.
  let nc=0;
  for(const b of blocks){b.chartBase=nc;nc+=b.charts;}
  const atlasWh=new Uint32Array(nc),next=new Int32Array(nc),chartBins=new Int32Array(161).fill(-1);
  const widths=new Uint8Array(nc);
  for(const {charts,wh,chartBase} of blocks)for(let i=0;i<charts;i++){
    const k=chartBase+i,y=raw[wh+i+charts];
    widths[k]=raw[wh+i];next[k]=chartBins[y];chartBins[y]=k;
  }
  let at=0,x=0,row=0;
  for(let y=160;y>0;y--)for(let i=chartBins[y];i!==-1;i=next[i]){
    if(x+widths[i]>width){x=0;at+=row;row=0;}
    if(!row)row=y;
    atlasWh[i]=(at<<16)|x;x+=widths[i];
  }
  at+=row;
  const height=Math.max(1,at);
  if(height>8192)throw Error('光照图超出显存纹理限制');
  const atlas=new Uint8Array(width*height*4),day=new Uint8Array(width*height*2),verts=new Uint16Array(nv*6),indices=new Uint32Array(nt*3),coord=new Uint16Array(maxV*3);
  const head=new Int32Array(maxV),links=new Int32Array(topCorners),owner=new Int32Array(topCorners);
  const face=new Float32Array(topFaces*3),shade=new Uint8Array(nv*2),normals=new Uint16Array(shade.buffer);
  const remap=new Int32Array(topCorners);
  let vertex=0,out=0,vi=0,emit=0;
  for(let {n,nf,pos,tags,idx,wh,light,baker,charts,chartBase,entry} of blocks){
    const begin=vertex,istart=out;
    const X=entry.step[0],Y=entry.step[1],Z=entry.step[2];
    head.fill(-1,0,n);
    for(let k=0;k<3;k++){
      let a=0;
      const lo=pos+k*n,hi=lo+3*n;
      for(let i=0;i<n;i++){a=(a+raw[lo+i]+(raw[hi+i]<<8))&65535;coord[3*i+k]=a;}
    }
    let q=0,tag=0,li=0,ct=0,red=0,green=0,blue=0,sky=0,west=0,east=0;
    for(let i=0;i<nf;i++){
      let x=raw[tags++];if(x&128){x=(x&127)|(raw[tags++]<<7);if(x&16384)x=(x&16383)|(raw[tags++]<<14);}
      tag+=unzig(x);
      let corners=tag&1024?4:3,prop=tag&~1024,ua=0,va=0,ub=0,vb=0;
      if(tag&4096){
        if(tag&8192){
          let chart=atlasWh[chartBase+ct];ua=chart&65535;va=chart>>>16;
          let w=raw[wh+ct],h=raw[wh+charts+ct++];ub=ua+w-1;vb=va+h-1;
          for(let j=0;j<h;j++){
            let ptr=((va+j)*width+ua)*4;
            for(let k=0;k<w;k++){
              sky=(sky+raw[light+3*baker+li])&255;west=(west+raw[light+4*baker+li])&255;east=(east+raw[light+5*baker+li])&255;
              day[ptr>>1]=west;day[(ptr>>1)+1]=east;
              red+=raw[light+li];green+=raw[light+baker+li];blue+=raw[light+2*baker+li++];
              atlas[ptr++]=red+green;atlas[ptr++]=green;atlas[ptr++]=blue+green;atlas[ptr++]=sky;
            }
          }
        }else{
          sky=(sky+raw[light+3*baker+li])&255;west=(west+raw[light+4*baker+li])&255;east=(east+raw[light+5*baker+li])&255;
          const rgb=sky|(west<<4)|(east<<7);prop|=(rgb>>8)<<14;
          red+=raw[light+li];green+=raw[light+baker+li];blue+=raw[light+2*baker+li++];
          ua=ub=((red+green)&255)|((green&255)<<8);va=vb=((blue+green)&255)|((rgb&255)<<8);
        }
      }
      for(let j=0;j<corners;j++){
        let code=raw[idx++];
        if(code&128){code=(code&127)|(raw[idx++]<<7);if(code&16384){code=(code&16383)|(raw[idx++]<<14);if(code&2097152)code=(code&2097151)|(raw[idx++]<<21);}}
        q+=unzig(code);
        const item=vertex-begin+j;
        links[item]=head[q];head[q]=item;owner[item]=i;
        verts[vi++]=coord[q*3];verts[vi++]=coord[q*3+1];verts[vi++]=coord[q*3+2];verts[vi++]=prop;
        verts[vi++]=j===1||j===2?ub:ua;verts[vi++]=j>=2?vb:va;
      }
      let p=vertex*6,t=corners===4?p+18:p;
      let ax=(verts[p+12]-verts[p])*X,ay=(verts[p+13]-verts[p+1])*Y,az=(verts[p+14]-verts[p+2])*Z;
      let bx=(verts[t]-verts[p+6])*X,by=(verts[t+1]-verts[p+7])*Y,bz=(verts[t+2]-verts[p+8])*Z;
      let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
      let scale=1/Math.sqrt(Math.max(1e-27,nx*nx+ny*ny+nz*nz));
      face[i*3]=nx*scale;face[i*3+1]=ny*scale;face[i*3+2]=nz*scale;
      indices[out++]=vertex;indices[out++]=vertex+1;indices[out++]=vertex+2;
      if(corners===4){indices[out++]=vertex;indices[out++]=vertex+2;indices[out++]=vertex+3;}
      vertex+=corners;
    }
    smoothFans(remap,head,links,owner,face,verts,shade,begin,n);
    emit=compact(verts,normals,begin,vertex,indices,istart,out,head,links,remap,n,emit);
    if(li!==baker||ct!==charts||idx!==wh)throw Error('光照索引不完整');
  }
  if(vi!==verts.length||out!==indices.length)throw Error('模型解码长度不符');
  return {chunks:blocks.map(a=>a.entry),verts:verts.subarray(0,emit*6),shade:shade.subarray(0,emit*2),indices,atlas,day,width,height,pixels:npx};
}
self.onmessage=async({data:{name,packed}})=>{
 try{
  const t=performance.now(),res=new Response(packed);
  const input=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const obj=unpack(input);self.postMessage({name,...obj,ms:performance.now()-t},[obj.verts.buffer,obj.shade.buffer,obj.indices.buffer,obj.atlas.buffer,obj.day.buffer]);
 }catch(e){self.postMessage({name,error:String(e)})}
};
