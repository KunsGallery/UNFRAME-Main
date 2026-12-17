// Picture frames: four mitred mouldings around the work with a rounded edge. Wood frames show growth
// rings and fibres running along each bar, painted frames a faint grain under the paint, metal frames a
// brushed finish. Floaters are slim L-mouldings with a dark shadow gap between the canvas and the frame.
// Colours are sRGB; `rings` and `fibres` set how strongly each pattern shows.
import {glassMaterial} from './virtual-details.js';
export const FRAME_FINISH={
 black:{base:[30,30,31],grain:[58,56,53],rings:.35,fibres:.5,roughness:.45,metalness:0},
 white:{base:[240,238,233],grain:[212,206,195],rings:.35,fibres:.45,roughness:.5,metalness:0},
 wood:{base:[176,124,78],grain:[108,64,32],rings:1,fibres:.8,roughness:.55,metalness:0},
 walnut:{base:[104,66,42],grain:[50,28,16],rings:1,fibres:.8,roughness:.5,metalness:0},
 gold:{base:[204,168,96],grain:[150,112,52],rings:0,fibres:1,roughness:.32,metalness:.6},
 silver:{base:[200,201,200],grain:[140,142,142],rings:0,fibres:1,roughness:.3,metalness:.6},
 'floater-black':{base:[26,26,27],grain:[52,50,48],rings:.3,fibres:.5,roughness:.45,metalness:0},
 'floater-wood':{base:[176,124,78],grain:[108,64,32],rings:1,fibres:.8,roughness:.55,metalness:0}
};
// How far the work's face sits behind the front of a frame.
export const FRAME_LIP=.008;

// Smooth value noise from a fixed hash, so every frame of a finish looks the same on every visit.
function hash(x,y){const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n);}
function noise(x,y){
 const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
 const a=hash(ix,iy),b=hash(ix+1,iy),c=hash(ix,iy+1),d=hash(ix+1,iy+1);
 return a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy;
}
const fbm=(x,y)=>noise(x,y)*.55+noise(x*2.1,y*2.1)*.3+noise(x*4.3,y*4.3)*.15;

// The pattern's darkness (0-1) at a pixel. One tile is 1024 x 256 px for 1 m along the bar by 25 cm
// across it, so 1 px is about 1 mm. Growth rings are 3-6 mm apart, wandering slowly along the bar;
// each ring darkens sharply at its end (latewood). Fibres are long thin streaks along the bar.
export function grainAt(finish,x,y){
 const rings=y/4.5+fbm(x/320,y/45)*7+Math.sin(x/380+y/90)*1.8,ring=rings-Math.floor(rings);
 const latewood=Math.pow(ring,4)*(.55+.45*noise(x/320,rings*.7));
 const fibres=noise(x/420,y*1.1)*.65+noise(x/150,y*2.9)*.35;
 const tone=fbm(x/500,y/70);
 return Math.min(1,finish.rings*(latewood*.7+tone*.3)+finish.fibres*Math.max(0,fibres-.5)*.7);
}

function grainCanvas(finish){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
 const context=canvas.getContext('2d'),image=context.createImageData(1024,256),data=image.data;
 for(let y=0;y<256;y++)for(let x=0;x<1024;x++){
  const amount=grainAt(finish,x,y),index=(y*1024+x)*4;
  for(let channel=0;channel<3;channel++)data[index+channel]=finish.base[channel]+(finish.grain[channel]-finish.base[channel])*amount;
  data[index+3]=255;
 }
 context.putImageData(image,0,0);
 return canvas;
}

// Oak and walnut use photographed veneer (Poly Haven, CC0) with the grain turned to run along u; one
// picture covers 80 x 80 cm. Walnut is tinted warmer than the photo.
const VENEER={wood:{file:'oak.webp',tint:0xffffff},'floater-wood':{file:'oak.webp',tint:0xffffff},walnut:{file:'walnut.webp',tint:0xc08d68}};
export const FRAME_ASSETS='/assets/virtual/frames/';
const materials=new Map();
// Reflections: the gallery's environment (virtual-details.js galleryEnvironment), given to every frame
// material at a strength for its finish: metal reflects fully, wood and paint a faint sheen.
let environment=null;const reflective=new Map();
export function reflect(material,intensity){
 reflective.set(material,intensity);
 if(environment){material.envMap=environment;material.envMapIntensity=intensity;material.needsUpdate=true;}
 return material;
}
export function setFrameEnvironment(texture){
 environment=texture;
 for(const [material,intensity] of reflective){material.envMap=texture;material.envMapIntensity=intensity;material.needsUpdate=true;}
}
export const frameEnvironment=()=>environment;
export function frameMaterial(THREE,style){
 if(materials.has(style))return materials.get(style);
 if(VENEER[style]){
  const {file,tint}=VENEER[style],map=new THREE.TextureLoader().load(FRAME_ASSETS+file);
  map.encoding=THREE.sRGBEncoding;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(1/.8,1/.8);map.anisotropy=8;
  const material=reflect(new THREE.MeshStandardMaterial({map,bumpMap:map,bumpScale:-.0004,color:tint,roughness:.55,metalness:0}),.35);
  materials.set(style,material);
  return material;
 }
 const finish=FRAME_FINISH[style]||FRAME_FINISH.black,canvas=grainCanvas(finish);
 const map=new THREE.CanvasTexture(canvas);map.encoding=THREE.sRGBEncoding;
 const bump=new THREE.CanvasTexture(canvas);
 for(const texture of [map,bump]){texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(1,4);texture.anisotropy=8;}
 const material=reflect(new THREE.MeshStandardMaterial({map,bumpMap:bump,bumpScale:-.0006,roughness:finish.roughness,metalness:finish.metalness}),finish.metalness>0?1:.35);
 materials.set(style,material);
 return material;
}

// A moulding's cross-section as [outward offset from the inner edge, height off the wall] points, from
// the inner edge at the back, over the front, down to the outer edge. The front edges are rounded with
// radius r (inner) and R (outer); a repeated point makes a sharp crease.
export function mouldingProfile(border,depth,{r=.0025,R=r,bevel=false}={}){
 if(bevel)return [[0,0],[0,0],[depth,depth],[depth,depth],[border,depth],[border,depth],[border,0]];
 const arc=(cx,cz,radius,from,to)=>Array.from({length:5},(_,i)=>{const a=from+(to-from)*i/4;return [cx+radius*Math.cos(a),cz+radius*Math.sin(a)];});
 return [[0,0],[0,0],...arc(r,depth-r,r,Math.PI,Math.PI/2),...arc(border-R,depth-R,R,Math.PI/2,0),[border,0]];
}

// The moulding swept once round a w x h opening. Every profile point traces its own rectangle, so the
// four sides meet in exact 45-degree mitres with nothing poking past the corners. u runs along each side
// and v across the profile, both in metres, so wood grain follows each side like real cut moulding.
export function sweptMoulding(THREE,w,h,profile){
 const positions=[],uvs=[],index=[],lengths=[0];
 for(let i=1;i<profile.length;i++)lengths.push(lengths[i-1]+Math.hypot(profile[i][0]-profile[i-1][0],profile[i][1]-profile[i-1][1]));
 // Corners clockwise from the top left, as seen from the front.
 const corners=d=>[[-w/2-d,h/2+d],[w/2+d,h/2+d],[w/2+d,-h/2-d],[-w/2-d,-h/2-d]];
 for(let side=0;side<4;side++){
  const base=positions.length/3,horizontal=side%2===0;
  profile.forEach(([d,z],i)=>{
   const c=corners(d),[ax,ay]=c[side],[bx,by]=c[(side+1)%4],half=(horizontal?w:h)/2+d;
   positions.push(ax,ay,z,bx,by,z);uvs.push(-half,lengths[i],half,lengths[i]);
  });
  for(let i=0;i<profile.length-1;i++){const a=base+2*i,b=a+1,c=a+3,d=a+2;index.push(a,b,c,a,c,d);}
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 geometry.setIndex(index);geometry.computeVertexNormals();
 return geometry;
}

// Profiles per frame: painted and metal frames have a crisp 2.5 mm round-over, wood a softer outer edge,
// floaters a fine 1.5 mm edge on their slim lip.
const PROFILE_SHAPE={wood:{r:.002,R:.005},walnut:{r:.002,R:.005},'floater-black':{r:.0015},'floater-wood':{r:.0015,R:.003}};

// The frame as a group whose back sits at z = 0, round a w x h opening, `border` wide and `depth` deep.
// With `tray`, a dark backing fills the opening (the shadow gap of a floater).
export function buildFrame(THREE,style,w,h,border,depth,{tray=false,material=frameMaterial(THREE,style),profile}={}){
 const group=new THREE.Group(),shape=PROFILE_SHAPE[style]||{};
 const r=Math.min(shape.r??.0025,border/3,depth/3),R=Math.min(shape.R??r,border/3,depth/3);
 const moulding=new THREE.Mesh(sweptMoulding(THREE,w,h,profile||mouldingProfile(border,depth,{r,R})),material);
 moulding.castShadow=true;moulding.receiveShadow=true;group.add(moulding);
 if(tray){
  const back=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({color:0x111112,roughness:.9}));
  back.position.z=.002;group.add(back);
 }
 return group;
}

// Works on paper, as a group whose back sits at z = 0, with the sheet itself drawn by `artMaterial`.
// mount comes from artworkMount: paper (the style), mat (board width round the sheet), moulding, depth.
// - paper-black / paper-oak: a slim frame round a white or ivory mat with a bevelled window; the sheet
//   sits behind the mat, 8 mm behind the frame front (where the glass would be).
// - paper-float: a black box frame on a pale board; the sheet floats 1 cm in front of the board on a
//   hidden spacer, with a soft shadow below and to the right.
// - acrylic: the sheet between two clear plates held off the wall by four metal pins.
const MAT_COLOR={'paper-black':0xf7f6f2,'paper-oak':0xf1ece0,'paper-float':0xf1eee7};

// A glazing reflection belongs at the frame's edge, not in the image. Leave extra clearance for
// the distance between glass and paper so the reflection also misses the image when seen obliquely.
export function paperGlareWindow(width,height,sheetW,sheetH,gap){
 const clearance=Math.max(0,gap)*2.5;
 const innerW=sheetW+2*clearance,innerH=sheetH+2*clearance;
 return innerW<width&&innerH<height?{width,height,innerW,innerH}:null;
}
function frameGlare(THREE,aperture,envMap){
 const {width,height,innerW,innerH}=aperture,edge=new THREE.Shape(),clear=new THREE.Path();
 edge.moveTo(-width/2,-height/2);edge.lineTo(width/2,-height/2);edge.lineTo(width/2,height/2);edge.lineTo(-width/2,height/2);edge.closePath();
 clear.moveTo(-innerW/2,-innerH/2);clear.lineTo(-innerW/2,innerH/2);clear.lineTo(innerW/2,innerH/2);clear.lineTo(innerW/2,-innerH/2);clear.closePath();
 edge.holes.push(clear);
 const material=glassMaterial(THREE,envMap);
 // At grazing angles any residual reflection stays faint instead of clipping the artwork.
 material.opacity=.08;
 return new THREE.Mesh(new THREE.ShapeGeometry(edge),material);
}

export function buildPaperMount(THREE,mount,w,h,artMaterial){
 const group=new THREE.Group(),{paper,mat,moulding,depth}=mount,outerW=w+2*mat,outerH=h+2*mat;
 const sheet=new THREE.Mesh(new THREE.PlaneGeometry(w,h),artMaterial);
 const board=color=>new THREE.MeshStandardMaterial({color,roughness:.95});
 if(paper==='acrylic'){
  const plate=new THREE.MeshStandardMaterial({color:0xe6f0f2,transparent:true,opacity:.18,roughness:.05,depthWrite:false});
  for(const z of [.012,.0165]){const sheetOfAcrylic=new THREE.Mesh(new THREE.BoxGeometry(outerW,outerH,.004),plate);sheetOfAcrylic.position.z=z;sheetOfAcrylic.renderOrder=2;group.add(sheetOfAcrylic);}
  sheet.position.z=.0142;group.add(sheet);
  if(environment){const shine=new THREE.Mesh(new THREE.PlaneGeometry(outerW,outerH),glassMaterial(THREE,environment,.035));shine.position.z=.0187;shine.renderOrder=3;group.add(shine);}
  const pin=reflect(new THREE.MeshStandardMaterial({color:0xbdbdb8,metalness:.7,roughness:.3}),1),inset=.022;
  for(const [sx,sy] of [[1,1],[-1,1],[1,-1],[-1,-1]]){
   const post=new THREE.Mesh(new THREE.CylinderGeometry(.011,.011,.024,24),pin);
   post.rotation.x=Math.PI/2;post.position.set(sx*(outerW/2-inset),sy*(outerH/2-inset),.012);post.castShadow=true;group.add(post);
  }
  return group;
 }
 const frame=buildFrame(THREE,paper==='paper-oak'?'wood':'black',outerW,outerH,moulding,depth);
 group.add(frame);
 const glassZ=depth-.004,sheetZ=paper==='paper-float'?.0102:mat>0?depth-.0115:depth-.008;
 const aperture=environment&&paperGlareWindow(outerW-2*moulding+.004,outerH-2*moulding+.004,w,h,glassZ-sheetZ);
 if(aperture){const glass=frameGlare(THREE,aperture,environment);glass.position.z=glassZ;glass.renderOrder=3;group.add(glass);}
 const back=new THREE.Mesh(new THREE.PlaneGeometry(outerW,outerH),board(MAT_COLOR[paper]));back.position.z=.002;group.add(back);
 if(paper==='paper-float'){
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(w+.006,h+.006),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.16,depthWrite:false}));
  shadow.position.set(.004,-.006,.0025);group.add(shadow);
  const spacer=new THREE.Mesh(new THREE.BoxGeometry(w,h,.008),board(0xfbfaf6));spacer.position.z=.006;group.add(spacer);
  sheet.position.z=sheetZ;group.add(sheet);
  return group;
 }
 if(mat>0){
  const matBoard=buildFrame(THREE,null,w,h,mat,.004,{material:board(MAT_COLOR[paper]),profile:mouldingProfile(mat,.004,{bevel:true})});
  matBoard.position.z=depth-.012;group.add(matBoard);
 }
 sheet.position.z=sheetZ;
 group.add(sheet);
 return group;
}

// The classic gold frame: Poly Haven's "Fancy Picture Frame 01" (CC0), cut by blender/slice_frame.py into
// a mirror-symmetric straight edge and a corner mitred from two lengths of it (see classic-gold.json). The
// corner is turned for each corner; the edge is repeated along each side, stretched slightly so a whole
// number of copies fills it. Depth is remapped so the canvas plane of
// the model lands on the face of a canvas `canvasDepth` deep: what lies behind it stretches, the carved
// front keeps its shape.
export const CLASSIC={moulding:.0396,edge:.5238,depth:.02,canvas:.0047};
let classicPieces=null;
function loadClassic(THREE){
 classicPieces??=new Promise((resolve,reject)=>new THREE.GLTFLoader().load(FRAME_ASSETS+'classic-gold.glb',gltf=>{
  const find=name=>{let mesh=null;gltf.scene.traverse(node=>{if(node.isMesh&&!mesh&&(node.name.startsWith(name)||node.parent?.name.startsWith(name)))mesh=node;});return mesh;};
  const corner=find('frame-corner'),edge=find('frame-edge');
  // The scan's gold reads pale under the gallery lights; warm it a little.
  for(const material of new Set([corner.material,edge.material])){material.color.setRGB(1,.9,.68);reflect(material,1);}
  resolve({corner,edge});
 },undefined,reject));
 return classicPieces;
}
// Where a run of `length` metres of side is covered by copies of an edge `edge` long: [centre, x scale].
// The edge is mirror-symmetric, so copies meet end to end without a seam.
export function edgeRun(length,edge){
 const count=Math.max(1,Math.round(length/edge)),size=length/count;
 return Array.from({length:count},(_,k)=>[-length/2+size*(k+.5),size/edge]);
}
function deepen(geometry,canvasDepth){
 const result=geometry.clone(),p=result.attributes.position,scale=canvasDepth/CLASSIC.canvas;
 for(let i=0;i<p.count;i++){const z=p.getZ(i);p.setZ(i,z<=CLASSIC.canvas?z*scale:canvasDepth+z-CLASSIC.canvas);}
 result.computeBoundingSphere();
 return result;
}
export function buildClassicFrame(THREE,w,h,canvasDepth){
 const group=new THREE.Group();
 loadClassic(THREE).then(({corner,edge})=>{
  const cornerGeometry=deepen(corner.geometry,canvasDepth),edgeGeometry=deepen(edge.geometry,canvasDepth);
  const add=(geometry,material,x,y,turn,stretch=1)=>{
   const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,0);mesh.rotation.z=turn;mesh.scale.x=stretch;
   mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData={...group.userData};group.add(mesh);
  };
  // Corners: top right as cut, then turned a quarter at a time.
  [[w/2,h/2,0],[-w/2,h/2,Math.PI/2],[-w/2,-h/2,Math.PI],[w/2,-h/2,-Math.PI/2]].forEach(([x,y,turn])=>add(cornerGeometry,corner.material,x,y,turn));
  for(const [centre,stretch] of edgeRun(w,CLASSIC.edge)){add(edgeGeometry,edge.material,centre,h/2,0,stretch);add(edgeGeometry,edge.material,-centre,-h/2,Math.PI,stretch);}
  for(const [centre,stretch] of edgeRun(h,CLASSIC.edge)){add(edgeGeometry,edge.material,w/2,-centre,-Math.PI/2,stretch);add(edgeGeometry,edge.material,-w/2,centre,Math.PI/2,stretch);}
 }).catch(()=>{
  // Without the model, fall back to a plain gold moulding of the same size.
  group.add(buildFrame(THREE,'gold',w,h,CLASSIC.moulding,canvasDepth+CLASSIC.depth-CLASSIC.canvas));
 });
 return group;
}
