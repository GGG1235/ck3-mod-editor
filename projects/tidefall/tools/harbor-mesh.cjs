'use strict';
// Procedural miniatures for the map. The exporter writes only static geometry
// made here. Engine units are Y up, exterior triangles counterclockwise.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {parsePdxMeshBuffer}=require('../../../dist-electron/core/models/pdxMesh.js');
const TAU=Math.PI*2;
const swatches=['776755','b79467','dac49c','593623','9e5d2d','313840','4a7992','1c3136',
  'b13e23','f89b3d','ebc460','e5ddbe','39645b','2a8081','4481a7','673958',
  '704b36','b67742','746659','8d9899','c58245','5f3330','274954','d49b64'];
function palette(mode){
  const dim=128, buf=Buffer.alloc(128+dim*dim*4);
  [0x20534444,124,0x100f,dim,dim,dim*4,0,0,...Array(11).fill(0),32,0x41,0,32,
    0xff0000,0xff00,0xff,0xff000000,0x1000].forEach((v,i)=>buf.writeUInt32LE(v,4*i));
  for(let z=0;z<dim;z++)for(let x=0;x<dim;x++){
    const idx=(z>>4)*8+(x>>4), c=parseInt(swatches[idx]||'48484b',16);
    const grain=((x*83+z*163+x*z*41)%23)-11;
    const d=grain-(z%4===0?13:0);
    const rgba=mode==='diffuse'?[c>>16,(c>>8)&255,c&255,255].map((v,i)=>i===3?v:Math.max(0,Math.min(255,v+d))):
      mode==='normal'?[128,128,255,128]:[100,90,idx===10?160:0,120];
    const k=128+4*(z*dim+x);
    buf.set([rgba[2],rgba[1],rgba[0],rgba[3]],k);
  }
  return buf;
}
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
function unit(a){const len=Math.hypot(...a);assert(len>1e-7);return a.map(x=>x/len)}
function architecture(id,tier){
  const m={p:[],n:[],ta:[],u0:[],tri:[]};
  function face(color,...vs){
    const start=m.p.length/3;
    const u=unit(sub(vs[1],vs[0])),n=unit(cross(u,sub(vs[2],vs[0])));
    for(const [i,p] of vs.entries()){
      m.p.push(...p);m.n.push(...n);m.ta.push(...u,1);
      m.u0.push(((color%8)+(i===1||i===2?.79:.21))/8,((color>>3)+(i>=2?.79:.21))/8);
    }
    m.tri.push(start,start+1,start+2);
    if(vs.length===4)m.tri.push(start,start+2,start+3);
  }
  function loft(c,x,y,z,w,h,d,tw=w,td=d,sides=4,a=Math.PI/4){
    const ring=(y,w,d)=>Array.from({length:sides},(_,i)=>{
      const t=i*TAU/sides+a,k=sides===4?Math.SQRT1_2:.5;
      return [x+w*k*Math.cos(t),y,z+d*k*Math.sin(t)];
    });
    const low=ring(y,w,d),hi=ring(y+h,tw,td);
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides;
      face(c,low[i],hi[i],hi[j],low[j]);
      if(i>0&&j!==0){face(c,low[0],low[i],low[j]);face(c,hi[0],hi[j],hi[i])}
    }
  }
  const box=(c,x,y,z,w,h,d)=>loft(c,x,y,z,w,h,d);
  const drum=(c,x,y,z,w,h,tw=w,s=10)=>loft(c,x,y,z,w,h,w,tw,tw,s,0);
  function house(x,z,w,d,h,roof,wall=2,b=.12){
    box(wall,x,b,z,w,h,d);
    box(3,x,b+h-.13,z,w+.05,.13,d+.06);
    loft(roof,x,b+h,z,w+.28,.45*d,d+.25,w*.8,.04);
    box(10,x,b+h+.45*d-.01,z,w*.88,.065,.095);
    for(const side of [-1,1]){
      box(3,x,b,z+side*d/2,.21,h*.67,.04);
      for(const sign of [-1,1])box(7,x+sign*w*.31,b+h*.42,z+side*d/2,.12,.2,.05);
    }
  }
  function watch(x,z,h,c,lit=false){
    loft(18,x,.08,z,.81,h,.81,.58,.58);
    for(let n=1;n<h;n+=.64)box(5,x,n,z,.72,.07,.72);
    box(3,x,h,z,.94,.14,.94);
    for(const dx of [-.31,.31])for(const dz of [-.31,.31])box(4,x+dx,h+.1,z+dz,.09,.51,.09);
    if(lit)drum(9,x,h+.14,z,.37,.42,.23);
    loft(c,x,h+.57,z,1.05,.54,1.05,.1,.1);
    drum(10,x,h+1.08,z,.1,.23,.035,6);
  }
  function flag(x,z,h,c){
    drum(3,x,0,z,.076,h,.06,6);
    box(c,x+.26,h-.45,z,.53,.37,.05);
    box(10,x+.28,h-.31,z,.53,.055,.063);
  }
  const accent={mist:13,pine:12,frost:6,dawn:10,reed:12,glass:14,salt:8,dusk:15}[id];
  // Plinth extends into the ground so the terrain shader can seat it on slopes.
  loft(0,0,-.39,0,3.85,.49,3.42,3.55,3.26);
  box(1,0,.07,0,3.56,.085,3.26);
  const two=tier>=2,three=tier===3;
  switch(id){
    case 'mist': // two jetties, bollards and suspended guide cables
      house(-.55,-.8,1.83,.86,.72,13,4);
      for(const x of [-1.13,.53]){
        for(let i=0;i<10;i++)box(i%2?17:4,x,.17,-.16+.2*i,.74,.12,.18);
        for(const z of [.07,1.51])for(const v of [-.31,.31])drum(3,x+v,.08,z,.12,.53);
        if(two){
          box(3,x,.28,.22,.11,1.25,.13);box(3,x,.28,1.54,.11,1.13,.13);
          box(10,x,1.36,.89,.072,.064,1.59);
        }
      }
      if(three)watch(1.15,-.8,1.78,13,true);
      break;
    case 'pine':
      house(-.68,-.45,1.47,1.46,.83,12,17);
      for(let j=0;j<3;j++)for(let k=0;k<4-j;k++)
        box(j%2?3:4,-.73,.16+j*.2,.65+(k+j*.5)*.22,1.71,.19,.2);
      if(two)house(.94,-.86,1.09,.83,.86,8,4);
      if(three)house(1.04,.64,1.14,1.43,1.52,12,1);
      break;
    case 'frost':
      house(-.38,.32,1.87,1.45,.97,5,19);
      for(const x of [-1.05,-.33,.39]){
        loft(18,x,.14,-.83,.55,1.83,.57,.39,.41);
        box(5,x,1.91,-.83,.55,.18,.55);
        box(9,x,2.06,-.83,.41,.02,.41);
      }
      if(two){box(19,1.1,.14,.44,.84,.38,1.58);box(6,1.1,.5,.44,.71,.05,1.35)}
      if(three)watch(1.12,-.84,1.73,6);
      break;
    case 'dawn': // stepped sluice, eight watercourses
      box(6,0,.15,0,3.28,.06,3.26);
      for(let i=-4;i<=4;i++)box(18,i*.4,.16,.12,.115,.46,2.74);
      for(const z of [-.58,.72])box(4,0,.57,z,3.45,.16,.21);
      if(two)house(-.83,-.57,1.59,.77,.66,8,2,.72);
      if(three)house(.7,.68,1.77,1.05,.95,10,2,.72);
      break;
    case 'reed': // stilt ward and landing
      for(let j=0;j<tier;j++){
        const x=(j-1)*1.17;
        for(const dx of [-.42,.42])for(const z of [-.93,.06])box(3,x+dx,.13,z,.13,.62,.13);
        house(x,-.46,.94,1.48,.76,12,11,.7);
        box(4,x,.55,.62,.91,.14,.94);
        box(11,x,.83,.32,.36,.25,.05);
        box(8,x,.91,.35,.24,.065,.05);
      }
      box(17,0,.55,1.15,3.5,.15,.31);
      break;
    case 'glass':
      for(let i=0;i<tier;i++){
        let x=-1.12+i*1.1,h=.63+.22*i;
        drum(8,x,.14,-.71,1.06,h,1);
        drum(20,x,h+.14,-.71,1.03,.54,.48);
        drum(5,x,h+.66,-.71,.49,.28);
        box(9,x,.19,-.22,.31,.32,.11);
      }
      house(-.48,.87,2.12,.85,.74,14,11);
      if(three)watch(1.18,.76,1.45,14);
      break;
    case 'salt':
      for(let i=0;i<3;i++){
        const x=1.12*(i-1);
        drum(1,x,.15,.8,.78,.3,.88);
        drum(10,x,.43,.8,.92,.1);
        loft(i===1?8:11,x,.84,.84,1.12,.42,1.13,.13,.14);
        for(let s of [-.39,.39])box(3,x+s,.14,.83,.065,.75,.065);
      }
      if(two)house(-.52,-.76,1.99,1.1,.95,8);
      if(three){
        drum(2,1.06,.12,-.76,1.09,1.45);
        drum(13,1.06,1.56,-.76,1.2,.34,1.04);
        drum(13,1.06,1.89,-.76,1.04,.4,.18);
        drum(10,1.06,2.26,-.76,.14,.37,.035);
      }
      break;
    case 'dusk':
      watch(-.88,-.53,1.9,15,true);
      if(two)watch(.9,-.53,1.52,15,true);
      if(three){
        box(5,0,.13,-.47,1.34,.84,.6);
        for(let j=-2;j<=2;j++)box(19,j*.26,.94,-.45,.16,.22,.62);
        house(.41,.88,1.89,.82,.77,15,19);
      }
      break;
    default: throw Error(id);
  }
  flag(1.47,1.37,1.29+.26*tier,accent);
  return m;
}
function encode(m,name){
  const parts=[Buffer.from('@@b@')];
  function node(n,key){parts.push(Buffer.from('['.repeat(n)+key+'\0'))}
  function prop(key,kind,values){
    const text=kind==='s';
    const head=Buffer.from('!'+String.fromCharCode(key.length)+key+kind,'ascii');
    const buf=Buffer.alloc(text?9+values.length:4+4*values.length);
    buf.writeUInt32LE(text?1:values.length,0);
    if(text){
      buf.writeUInt32LE(values.length+1,4);buf.write(values,8,'ascii');
    }else values.forEach((v,i)=>{
      assert(Number.isFinite(v));if(kind==='i')buf.writeInt32LE(v,i*4+4);else buf.writeFloatLE(v,i*4+4);
    });
    parts.push(head,buf);
  }
  prop('pdxasset','i',[1,0]);node(1,'object');node(2,name);node(3,'mesh');
  for(const k of ['p','n','ta','u0','tri'])prop(k,k==='tri'?'i':'f',m[k]);
  const axes=[0,1,2].map(i=>m.p.filter((_,n)=>n%3===i));
  const lo=axes.map(a=>Math.min(...a)),hi=axes.map(a=>Math.max(...a));
  const center=lo.map((v,i)=>(v+hi[i])/2);
  prop('boundingsphere','f',[...center,Math.hypot(...sub(hi,center))]);
  node(4,'aabb');prop('min','f',lo);prop('max','f',hi);
  node(4,'material');prop('shader','s','snap_to_terrain');
  for(const [k,file] of [['diff','diffuse'],['n','normal'],['spec','properties']])prop(k,'s','tf_stone_'+file+'.dds');
  node(1,'locator');
  return Buffer.concat(parts);
}
module.exports=function generate({realms,put}){
  const dir='gfx/models/buildings/tf_coasts';
  const assets=[],dest=path.join(__dirname,'../work/resources',dir);
  fs.mkdirSync(dest,{recursive:true});
  for(const t of ['diffuse','normal','properties'])fs.writeFileSync(path.join(dest,'tf_stone_'+t+'.dds'),palette(t));
  for(const {id} of realms)for(let n=1;n<=3;n++){
    const key='tf_landmark_'+id+'_0'+n,shape=key+'Shape';
    const bytes=encode(architecture(id,n),shape);
    const model=parsePdxMeshBuffer(bytes,key+'.mesh','mod');
    assert(!model.warnings?.length && model.subMeshes.length===1 && model.triangleCount>=100);
    const m=model.subMeshes[0];
    assert(m.shapeName===shape && m.indices.every(i=>i>=0 && i<model.vertexCount));
    assert(m.normals.length===m.positions.length && m.uvs.length===2*model.vertexCount);
    fs.writeFileSync(path.join(dest,key+'.mesh'),bytes);
    assets.push('pdxmesh = {\n  name = "'+key+'_mesh"\n  file = "'+key+'.mesh"\n  meshsettings = {\n    name = "'+shape+'"\n    index = 0\n    texture_diffuse = "tf_stone_diffuse.dds"\n    texture_normal = "tf_stone_normal.dds"\n    texture_specular = "tf_stone_properties.dds"\n    shader = "snap_to_terrain"\n    shader_file = "gfx/FX/pdxmesh.shader"\n  }\n}');
  }
  put(dir+'/tf_coasts.asset',assets.join('\n\n'));
};
module.exports.architecture=architecture;
