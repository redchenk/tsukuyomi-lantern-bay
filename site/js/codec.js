// Invert src/squeeze.py after gzip. No rounding of coordinates, floating
// point values or voxel occupancy. Old packets remain readable for comparison.
export function restoreBytes(raw){
 const b=new Uint8Array(raw);
 if(b.length<16||b[0]!==77||b[1]!==84||b[2]!==68||b[3]!==76)return raw;
 const v=new DataView(raw);
 const u32=i=>v.getUint32(i,true);
 const size=u32(8),count=u32(12);
 const bad=()=>{throw Error('地图分块格式错误')};
 if(u32(4)!==1||size>100663296||!size||!count||count>80000)bad();
 const out=new Uint8Array(size);
 const rec=new DataView(out.buffer);
 let at=16,off=0;
 for(let i=0;i<count;i++){
  const n=u32(at),kind=u32(at+4),stride=kind&255,mode=kind>>>8;
  at+=8;
  if(off+n>size||!n||mode>3)bad();
  if(mode===3){
   if(n%68||stride)bad();
   let id=0;
   const marks=at+(n/68)*4;
   let cursor=marks+(n/68)*8;
   for(let j=0;j<n/68;j++){
    id+=u32(at+j*4);
    const q=off+j*68;
    rec.setUint32(q,id,true);
    for(let z=0;z<8;z++){
     let prev=0,mask=b[marks+j*8+z];
     const offset=q+4+8*z;
     for(let y=0;y<8;y++){
      if(mask&1)prev^=b[cursor++];
      out[offset+y]=prev;mask>>>=1;
     }
    }
   }
   at=cursor;
  }else if(stride){
   if(n%stride||at+n>b.length)bad();
   for(let col=0;col<stride;col++){
    const end=off+n;let j=off+col,x=0;
    if(mode===1){
     for(;j<end;j+=stride){x+=b[at++];out[j]=x}
    }else if(mode===2){
     for(;j<end;j+=stride){x^=b[at++];out[j]=x}
    }else{
     for(;j<end;j+=stride)out[j]=b[at++];
    }
   }
  }else{
   if(at+n>b.length)bad();
   out.set(b.subarray(at,at+n),off);at+=n;
  }
  off+=n;
 }
 if(at!==b.length||off!==size)bad();
 return out.buffer;
}
