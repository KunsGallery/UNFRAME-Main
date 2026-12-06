// Picture frames: four mitred mouldings around the work with a rounded edge. Wood frames show growth
// rings and fibres running along each bar, painted frames a faint grain under the paint, metal frames a
// brushed finish. Floaters are slim L-mouldings with a dark shadow gap between the canvas and the frame.
// Colours are sRGB; `rings` and `fibres` set how strongly each pattern shows.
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

// The four bars as [length of the inner edge, rotation, x, y] for a w x h opening.
export function frameBars(w,h){
 return [[w,0,0,h/2],[w,Math.PI,0,-h/2],[h,-Math.PI/2,w/2,0],[h,Math.PI/2,-w/2,0]];
}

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

const materials=new Map();
export function frameMaterial(THREE,style){
 if(materials.has(style))return materials.get(style);
 const finish=FRAME_FINISH[style]||FRAME_FINISH.black,canvas=grainCanvas(finish);
 const map=new THREE.CanvasTexture(canvas);map.encoding=THREE.sRGBEncoding;
 const bump=new THREE.CanvasTexture(canvas);
 for(const texture of [map,bump]){texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(1,4);texture.anisotropy=8;}
 const material=new THREE.MeshStandardMaterial({map,bumpMap:bump,bumpScale:-.0006,roughness:finish.roughness,metalness:finish.metalness});
 materials.set(style,material);
 return material;
}

// The frame as a group whose back sits at z = 0, around a w x h opening. Each bar is a mitred trapezoid
// `border` wide, extruded to `depth` with a 3 mm rounded edge so it catches the light like a moulding.
// With `tray`, a dark backing fills the opening (the shadow gap of a floater).
export function buildFrame(THREE,style,w,h,border,depth,{tray=false,material=frameMaterial(THREE,style)}={}){
 const group=new THREE.Group(),edge=Math.min(.003,border/4,depth/4);
 for(const [length,turn,x,y] of frameBars(w,h)){
  const shape=new THREE.Shape();
  shape.moveTo(-length/2+edge,edge);shape.lineTo(length/2-edge,edge);
  shape.lineTo(length/2+border-edge,border-edge);shape.lineTo(-length/2-border+edge,border-edge);shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:depth-2*edge,bevelEnabled:true,bevelThickness:edge,bevelSize:edge,bevelSegments:2,curveSegments:1});
  const bar=new THREE.Mesh(geometry,material);
  bar.rotation.z=turn;bar.position.set(x,y,edge);bar.castShadow=true;bar.receiveShadow=true;
  group.add(bar);
 }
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
export function buildPaperMount(THREE,mount,w,h,artMaterial){
 const group=new THREE.Group(),{paper,mat,moulding,depth}=mount,outerW=w+2*mat,outerH=h+2*mat;
 const sheet=new THREE.Mesh(new THREE.PlaneGeometry(w,h),artMaterial);
 const board=color=>new THREE.MeshStandardMaterial({color,roughness:.95});
 if(paper==='acrylic'){
  const plate=new THREE.MeshStandardMaterial({color:0xe6f0f2,transparent:true,opacity:.18,roughness:.05,depthWrite:false});
  for(const z of [.012,.0165]){const sheetOfAcrylic=new THREE.Mesh(new THREE.BoxGeometry(outerW,outerH,.004),plate);sheetOfAcrylic.position.z=z;sheetOfAcrylic.renderOrder=2;group.add(sheetOfAcrylic);}
  sheet.position.z=.0142;group.add(sheet);
  const pin=new THREE.MeshStandardMaterial({color:0xbdbdb8,metalness:.7,roughness:.3}),inset=.022;
  for(const [sx,sy] of [[1,1],[-1,1],[1,-1],[-1,-1]]){
   const post=new THREE.Mesh(new THREE.CylinderGeometry(.011,.011,.024,24),pin);
   post.rotation.x=Math.PI/2;post.position.set(sx*(outerW/2-inset),sy*(outerH/2-inset),.012);post.castShadow=true;group.add(post);
  }
  return group;
 }
 const frame=buildFrame(THREE,paper==='paper-oak'?'wood':'black',outerW,outerH,moulding,depth);
 group.add(frame);
 const back=new THREE.Mesh(new THREE.PlaneGeometry(outerW,outerH),board(MAT_COLOR[paper]));back.position.z=.002;group.add(back);
 if(paper==='paper-float'){
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(w+.006,h+.006),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.16,depthWrite:false}));
  shadow.position.set(.004,-.006,.0025);group.add(shadow);
  const spacer=new THREE.Mesh(new THREE.BoxGeometry(w,h,.008),board(0xfbfaf6));spacer.position.z=.006;group.add(spacer);
  sheet.position.z=.0102;group.add(sheet);
  return group;
 }
 if(mat>0){
  const matBoard=buildFrame(THREE,null,w,h,mat,.004,{material:board(MAT_COLOR[paper])});
  matBoard.position.z=depth-.012;group.add(matBoard);
  sheet.position.z=depth-.0115;
 }else sheet.position.z=depth-.008;
 group.add(sheet);
 return group;
}
