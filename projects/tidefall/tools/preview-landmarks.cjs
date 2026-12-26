'use strict';
// Render the exported buffers with the editor's mesh and DDS readers, independent of CK3.
const fs=require('node:fs'), path=require('node:path');
const {parsePdxMeshBuffer}=require('../../../dist-electron/core/models/pdxMesh.js');
const {decodeDds,encodeRgbaToPng}=require('../../../dist-electron/core/dds/decoder.js');
const realms=require('./realms.json');
const resources=path.join(__dirname,'../work/resources/gfx');
const dir=path.join(resources,'models/buildings/tf_coasts');
const icons=path.join(resources,'interface/icons/building_types/tf_coasts');
fs.mkdirSync(icons,{recursive:true});
const colors=decodeDds(fs.readFileSync(path.join(dir,'tf_stone_diffuse.dds'))).rgba;
const w=288,h=244,scale=3,W=w*scale,H=h*scale;
const result=Buffer.alloc(w*4*h*2*4);
function model(id,index,tier){
  const key='tf_landmark_'+id+'_0'+tier+'.mesh';
  const {positions:p,indices:tri,normals:n,uvs:uv}=parsePdxMeshBuffer(fs.readFileSync(path.join(dir,key)),key,'mod').subMeshes[0];
  const zbuffer=new Float32Array(W*H).fill(-Infinity),rgb=new Uint8ClampedArray(W*H*3);
  const at=i=>{
    const [x,y,z]=p.slice(3*i,3*i+3),s=.89*z+.456*x;
    return [W*.5+scale*47*(x*.89-z*.456),H*.65+scale*47*(.48*s-.877*y),s*.877+.48*y];
  };
  for(let i=0;i<W*H;i++){
    const x=i%W/W-.5,y=Math.floor(i/W)/H;
    const r=1-1.8*(x*x+(y-.55)**2),shadow=Math.exp(-((x-.06)**2*13+(y-.75)**2*58));
    rgb.set([17+23*r-18*shadow,27+35*r-31*shadow,34+38*r-37*shadow],i*3);
  }
  for(let f=0;f<tri.length;f+=3){
    const [i,j,k]=tri.slice(f,f+3);
    const a=at(i),b=at(j),c=at(k);
    const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-ex*dy;
    if(det>=-1e-7)continue;
    const minX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),maxX=Math.min(W-1,Math.ceil(Math.max(a[0],b[0],c[0])));
    const minY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),maxY=Math.min(H-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    const light=.6+.62*Math.max(0,.76*n[i*3+1]-.44*n[i*3]+.49*n[i*3+2]);
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
      const u=((x-a[0])*ey-(y-a[1])*ex)/det,v=((y-a[1])*dx-(x-a[0])*dy)/det,t=1-u-v;
      if(u<0||v<0||t<0)continue;
      const z=t*a[2]+u*b[2]+v*c[2],q=x+W*y;
      if(z<=zbuffer[q])continue;
      zbuffer[q]=z;
      const tex=off=>Math.floor(128*(uv[2*i+off]*t+uv[2*j+off]*u+uv[2*k+off]*v));
      const offset=(tex(0)+128*tex(1))*4;
      for(let j=0;j<3;j++)rgb[3*q+j]=colors[offset+j]*light;
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const out=((Math.floor(index/4)*h+y)*w*4+(index%4)*w+x)*4;
    for(let j=0;j<3;j++){
      let total=0;
      for(let dx=0;dx<scale;dx++)for(let dy=0;dy<scale;dy++)
        total+=rgb[((y*scale+dy)*W+x*scale+dx)*3+j];
      result[out+j]=total/(scale**2);
    }
    result[out+3]=255;
  }
  // Reuse the geometry coverage buffer to render square menu icons.
  const size=128,dds=Buffer.alloc(128+size*size*4);
  [0x20534444,124,0x100f,size,size,size*4,0,0,...Array(11).fill(0),32,0x41,0,32,
    0xff0000,0xff00,0xff,0xff000000,0x1000].forEach((v,i)=>dds.writeUInt32LE(v,i*4));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const sum=[0,0,0];let count=0;
    for(let k=0;k<36;k++){
      const i=(x-64)*6+k%6+W/2,j=(y-64)*6+Math.floor(k/6)+H/2;
      const q=j*W+i;
      if(j<0||j>=H||!Number.isFinite(zbuffer[q]))continue;
      for(let c=0;c<3;c++)sum[c]+=rgb[3*q+c];
      count++;
    }
    if(count)dds.set([sum[2]/count,sum[1]/count,sum[0]/count,Math.round(255*count/36)],128+4*(x+y*size));
  }
  fs.writeFileSync(path.join(icons,'tf_landmark_'+id+'.dds'),dds);
}
for(const {id,index} of realms)model(id,index,3);
fs.writeFileSync(path.join(__dirname,'../Landmarks.png'),encodeRgbaToPng(4*w,2*h,result));
