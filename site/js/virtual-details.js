import {WALL_GAP} from './virtual-model.js';
// Gallery details drawn on top of either room (the procedural one or the room baked in Blender):
// the soft shadow each work casts on its wall, an environment for reflective frames and glass,
// the ceiling track and its light fixtures, the exhibition title on the wall by the entrance and a
// blurred reflection in the polished floor.

// Track lights hang 2.4 m out from the hanging walls (as in blender/build_gallery.py).
export const TRACK_OUT=2.4;
const CEILING=4.2;

// How a work's shadow falls on the wall. The work hangs 5 cm off the wall and is `depth` deep; the track
// light is above and in front, so the shadow drops below the work and softens with the distance.
export function shadowShape(depth,museum=false){
 const off=WALL_GAP+depth;
 return {offset:off*.55,blur:.018+off*.45,ao:.012,strength:museum?.5:.34};
}

// A soft shadow behind a work of outer size w x h, as a plane just in front of the wall (the work's group
// sits WALL_GAP off the wall). `round` draws an ellipse for round works.
export function contactShadow(THREE,w,h,depth,{museum=false,round=false}={}){
 const {offset,blur,ao,strength}=shadowShape(depth,museum),pad=offset+blur*1.6;
 const material=new THREE.ShaderMaterial({
  uniforms:{extent:{value:new THREE.Vector2(w/2,h/2)},offset:{value:offset},blur:{value:blur},ao:{value:ao},strength:{value:strength},oval:{value:round?1:0}},
  vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform vec2 extent;uniform float offset,blur,ao,strength,oval;varying vec2 p;
float box(vec2 q){vec2 d=abs(q)-extent;return length(max(d,0.))+min(max(d.x,d.y),0.);}
float ell(vec2 q){return (length(q/extent)-1.)*min(extent.x,extent.y);}
float sd(vec2 q){return oval>.5?ell(q):box(q);}
void main(){
 float drop=1.-smoothstep(-blur*.5,blur,sd(p-vec2(0.,-offset)));
 float near=1.-smoothstep(0.,ao,sd(p));
 gl_FragColor=vec4(0.,0.,0.,strength*max(drop,near*.85));
}`,
  transparent:true,depthWrite:false
 });
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w+2*pad,h+2*pad),material);
 mesh.position.z=-WALL_GAP+.001;mesh.renderOrder=2;mesh.name='contact-shadow';
 return mesh;
}

// A small stand-in gallery to reflect: pale walls, a darker floor, two bright ceiling strips and the window
// on +x; in the dark museum, a dark room with warm spots. Prefiltered for metal frames and glass.
export function galleryEnvironment(THREE,renderer,museum=false){
 const scene=new THREE.Scene(),basic=color=>new THREE.MeshBasicMaterial({color,side:THREE.BackSide});
 const wall=museum?new THREE.Color(.035,.035,.034):new THREE.Color(.72,.71,.68);
 const room=new THREE.Mesh(new THREE.BoxGeometry(14,4.2,12),[
  basic(museum?new THREE.Color(.06,.07,.08):new THREE.Color(2,2.15,2.3)),basic(wall),
  basic(museum?new THREE.Color(.02,.02,.02):new THREE.Color(.85,.85,.82)),basic(museum?new THREE.Color(.02,.02,.02):new THREE.Color(.3,.3,.29)),
  basic(wall),basic(wall)]);
 scene.add(room);
 const glow=new THREE.MeshBasicMaterial({color:museum?new THREE.Color(9,6.5,4):new THREE.Color(7,6.8,6.3)});
 if(museum)for(const [x,z] of [[-4,-3],[-4,3],[0,-4.5],[0,4.5],[3,-4.5]]){const spot=new THREE.Mesh(new THREE.SphereGeometry(.12,12,8),glow);spot.position.set(x,1.9,z);scene.add(spot);}
 else for(const x of [-3.5,3.5]){const strip=new THREE.Mesh(new THREE.BoxGeometry(.1,.02,9),glow);strip.position.set(x,2.05,0);scene.add(strip);}
 const generator=new THREE.PMREMGenerator(renderer),target=generator.fromScene(scene,.03);
 generator.dispose();
 scene.traverse(node=>{if(node.isMesh){node.geometry.dispose();for(const material of [node.material].flat())material.dispose();}});
 return target.texture;
}

// Faint reflections on glass and clear acrylic: added light, never a darkening.
export function glassMaterial(THREE,envMap,strength=.025){
 return new THREE.MeshBasicMaterial({color:0x000000,envMap,combine:THREE.AddOperation,reflectivity:strength,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
}

// Where a fixture hangs from: the ceiling, or the underside of a beam it runs into.
export function mountHeight(x,z,beams=[]){
 const beam=beams.find(b=>Math.abs(x-b.x)<=b.w/2+.02&&Math.abs(z-b.z)<=b.d/2);
 return beam?beam.bottom:CEILING;
}

// Rails 2.4 m out from the three hanging walls (left out in the baked room, which has them baked) and a
// fixture for each light: an adapter on the rail, a stem, and a head aimed at its work with a glowing lens.
export function trackLights(THREE,room,spots,{rails=true,beams=[],museum=false}={}){
 const group=new THREE.Group();group.name='track-lights';
 const dark=new THREE.MeshStandardMaterial({color:0x1b1b1c,metalness:.45,roughness:.45});
 const lens=new THREE.MeshBasicMaterial({color:museum?0xffd9a8:0xfff4e0,toneMapped:false});
 if(rails){
  const W=room.w,D=room.d,rail=(w,d,x,z)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,.03,d),dark);mesh.position.set(x,CEILING-.015,z);group.add(mesh);};
  rail(.04,D*.9,-W/2+TRACK_OUT,0);rail(W*.85,.04,0,-D/2+TRACK_OUT);rail(W*.85,.04,0,D/2-TRACK_OUT);
 }
 const adapter=new THREE.BoxGeometry(.05,.04,.11),stem=new THREE.CylinderGeometry(.007,.007,1,8),head=new THREE.CylinderGeometry(.042,.036,.17,20),glass=new THREE.CircleGeometry(.033,20);
 const down=new THREE.Vector3(0,1,0);
 for(const {position:[x,,z],target} of spots){
  const top=mountHeight(x,z,beams),drop=.13,pivot=new THREE.Vector3(x,top-drop,z);
  const a=new THREE.Mesh(adapter,dark);a.position.set(x,top-.02,z);group.add(a);
  const s=new THREE.Mesh(stem,dark);s.scale.y=drop-.03;s.position.set(x,top-.04-(drop-.03)/2,z);group.add(s);
  const aim=new THREE.Vector3(...target).sub(pivot).normalize();
  const h=new THREE.Mesh(head,dark);h.quaternion.setFromUnitVectors(down,aim.clone().negate());h.position.copy(pivot).addScaledVector(aim,.04);group.add(h);
  const l=new THREE.Mesh(glass,lens);l.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),aim);l.position.copy(pivot).addScaledVector(aim,.126);group.add(l);
 }
 return group;
}

// The free wall by the entrance: the window end of the right-hand wall, which visitors face as they come
// in along the glass. Works never hang there (they stay within the middle `room.wall` metres).
export function titleSpot(room){
 const from=room.wall/2+.35,to=room.w/2-.45,width=Math.min(2.4,to-from);
 if(width<1)return null;
 return {x:(from+to)/2,z:-room.d/2+.003,width};
}

// Splits text into lines no wider than `max`, breaking at spaces (Korean keeps words whole), and inside a
// word only when it alone is too long.
export function wrapText(measure,text,max){
 const lines=[];let line='';
 for(const word of String(text).split(/\s+/).filter(Boolean)){
  const next=line?`${line} ${word}`:word;
  if(measure(next)<=max){line=next;continue;}
  if(line)lines.push(line);
  if(measure(word)<=max){line=word;continue;}
  line='';for(const char of word){if(measure(line+char)>max&&line){lines.push(line);line='';}line+=char;}
 }
 if(line)lines.push(line);
 return lines;
}

// What the wall says: the artist's name (with the English name in brackets) on its own line, then the
// exhibition title. Artist galleries are titled "name · exhibition" by default, so the name is taken off.
export function titleLines({title,artistName='',artistNameEn=''}){
 const name=artistName?(artistNameEn?`${artistName} (${artistNameEn})`:artistName):'';
 let rest=String(title||'').trim();
 if(artistName&&rest.startsWith(artistName))rest=rest.slice(artistName.length).replace(/^\s*[·\-–—|:]\s*/,'').trim();
 return {name,title:rest||(name?'':String(title||''))};
}

// Which of the wall's buttons (rects in texture uv, v up) a hit at `uv` lands on.
export function buttonAt(buttons,uv){
 if(!uv||!buttons)return null;
 return buttons.find(b=>uv.x>=b.u0&&uv.x<=b.u1&&uv.y>=b.v0&&uv.y<=b.v1)||null;
}

// Vinyl lettering: a small label, the artist's name, the title in up to three lines, dark on light walls
// and light on dark ones, then outlined buttons (CV, Checklist) whose rects go in mesh.userData.buttons.
// Returns null when the room has no free wall for it.
export function titleWall(THREE,room,{title,name='',kicker='UNFRAME VIRTUAL GALLERY',wallColor='#f6f4ee',buttons=[]}){
 const spot=titleSpot(room);if(!spot||!(title||name))return null;
 const light=new THREE.Color(wallColor).getHSL({}).l<.4;
 const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=1024;
 const texture=new THREE.CanvasTexture(canvas);texture.encoding=THREE.sRGBEncoding;texture.anisotropy=8;
 const material=new THREE.MeshStandardMaterial({map:texture,transparent:true,roughness:.85,depthWrite:false});
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(spot.width,spot.width/2),material);
 mesh.position.set(spot.x,1.62,spot.z);mesh.name='title-wall';mesh.renderOrder=1;
 const draw=()=>{
  const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height,ink=light?'#ecebe6':'#1d1f1e',sans='"Noto Sans KR",system-ui,sans-serif';
  ctx.clearRect(0,0,W,H);ctx.fillStyle=ink;ctx.textBaseline='alphabetic';
  const measure=text=>ctx.measureText(text).width;
  let size=170,lines=[];
  if(title)for(;size>80;size-=10){ctx.font=`500 ${size}px ${sans}`;lines=wrapText(measure,title,W*.94);if(lines.length<=3)break;}
  lines=lines.slice(0,3);
  let nameSize=Math.min(120,Math.round(size*.72));
  if(name){for(;nameSize>50;nameSize-=6){ctx.font=`500 ${nameSize}px ${sans}`;if(measure(name)<=W*.94)break;}}
  const lead=size*1.18,nameLead=name?nameSize*1.5:0,pills=buttons.length?200:0,block=70+nameLead+lines.length*lead+pills;let y=(H-block)/2+40;
  ctx.font=`600 40px ${sans}`;if('letterSpacing' in ctx)ctx.letterSpacing='10px';ctx.fillText(kicker,W*.03,y);if('letterSpacing' in ctx)ctx.letterSpacing='0px';
  y+=30;
  if(name){y+=nameSize*1.25;ctx.font=`500 ${nameSize}px ${sans}`;ctx.fillText(name,W*.03,y);y+=nameSize*.25;}
  ctx.font=`500 ${size}px ${sans}`;
  for(const line of lines){y+=lead;ctx.fillText(line,W*.03-size*.04,y);}
  const rects=[];
  if(buttons.length){
   const h=118,top=y+size*.32+34;let x=W*.03;
   ctx.font=`600 52px ${sans}`;if('letterSpacing' in ctx)ctx.letterSpacing='8px';
   ctx.lineWidth=4;ctx.strokeStyle=ink;ctx.textBaseline='middle';
   for(const {id,label} of buttons){
    const w=measure(label)+104;
    ctx.beginPath();ctx.roundRect?ctx.roundRect(x,top,w,h,h/2):ctx.rect(x,top,w,h);ctx.stroke();
    ctx.fillText(label,x+52+4,top+h/2+3);
    rects.push({id,label,u0:x/W,u1:(x+w)/W,v0:1-(top+h)/H,v1:1-top/H});
    x+=w+36;
   }
   if('letterSpacing' in ctx)ctx.letterSpacing='0px';ctx.textBaseline='alphabetic';
  }
  mesh.userData.buttons=rects;
  texture.needsUpdate=true;
 };
 draw();
 document.fonts?.load('500 100px "Noto Sans KR"',`${name}${title}`).then(draw,()=>{});
 return mesh;
}

// A blurred reflection of the room in the floor, laid over it: the scene seen from below the floor, at a
// fraction of the screen's resolution, mixed in more at grazing angles. Works like three.js' Reflector:
// the mirrored view renders just before the plane itself is drawn, for whichever camera draws it.
export function floorReflection(THREE,width,depth,{strength=.16,scale=.5}={}){
 const target=new THREE.WebGLRenderTarget(16,16,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat});
 const textureMatrix=new THREE.Matrix4(),virtualCamera=new THREE.PerspectiveCamera();
 const material=new THREE.ShaderMaterial({
  uniforms:{map:{value:target.texture},textureMatrix:{value:textureMatrix},strength:{value:strength},texel:{value:new THREE.Vector2(1/16,1/16)}},
  vertexShader:'uniform mat4 textureMatrix;varying vec4 vUv;varying vec3 vWorld;void main(){vUv=textureMatrix*vec4(position,1.);vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:`uniform sampler2D map;uniform float strength;uniform vec2 texel;varying vec4 vUv;varying vec3 vWorld;
void main(){
 vec2 uv=vUv.xy/vUv.w;vec3 c=texture2D(map,uv).rgb*.28;
 for(int i=0;i<6;i++){float a=float(i)*1.0472;c+=texture2D(map,uv+vec2(cos(a),sin(a))*texel*2.5).rgb*.12;}
 vec3 view=normalize(cameraPosition-vWorld);
 float fresnel=.3+.7*pow(1.-clamp(view.y,0.,1.),3.);
 gl_FragColor=linearToOutputTexel(vec4(c,strength*fresnel));
}`,
  transparent:true,depthWrite:false
 });
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),material);
 mesh.rotation.x=-Math.PI/2;mesh.position.y=.002;mesh.name='floor-reflection';mesh.renderOrder=-1;
 const plane=new THREE.Plane(),normal=new THREE.Vector3(),at=new THREE.Vector3(),eye=new THREE.Vector3(),look=new THREE.Vector3(),aim=new THREE.Vector3(),rotation=new THREE.Matrix4(),clip=new THREE.Vector4(),q=new THREE.Vector4(),size=new THREE.Vector2();
 let busy=false;
 mesh.onBeforeRender=(renderer,scene,camera)=>{
  if(busy||!mesh.userData.enabled)return;
  at.setFromMatrixPosition(mesh.matrixWorld);eye.setFromMatrixPosition(camera.matrixWorld);
  rotation.extractRotation(mesh.matrixWorld);normal.set(0,0,1).applyMatrix4(rotation);
  look.subVectors(at,eye);if(look.dot(normal)>0)return;
  look.reflect(normal).negate().add(at);
  rotation.extractRotation(camera.matrixWorld);aim.set(0,0,-1).applyMatrix4(rotation).add(eye);
  aim.subVectors(at,aim).reflect(normal).negate().add(at);
  virtualCamera.position.copy(look);virtualCamera.up.set(0,1,0).applyMatrix4(rotation).reflect(normal);
  virtualCamera.lookAt(aim);virtualCamera.far=camera.far;virtualCamera.updateMatrixWorld();
  virtualCamera.projectionMatrix.copy(camera.projectionMatrix);
  textureMatrix.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(virtualCamera.projectionMatrix).multiply(virtualCamera.matrixWorldInverse).multiply(mesh.matrixWorld);
  // Clip everything below the floor (oblique near plane).
  plane.setFromNormalAndCoplanarPoint(normal,at).applyMatrix4(virtualCamera.matrixWorldInverse);
  clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
  const p=virtualCamera.projectionMatrix.elements;
  q.set((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
  clip.multiplyScalar(2/clip.dot(q));p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1;p[14]=clip.w;
  renderer.getDrawingBufferSize(size);
  const w=Math.max(16,Math.round(size.x*scale)),h=Math.max(16,Math.round(size.y*scale));
  if(target.width!==w||target.height!==h){target.setSize(w,h);material.uniforms.texel.value.set(1/w,1/h);}
  const previous=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
  busy=true;mesh.visible=false;renderer.shadowMap.autoUpdate=false;
  renderer.setRenderTarget(target);renderer.state.buffers.depth.setMask(true);if(renderer.autoClear===false)renderer.clear();
  renderer.render(scene,virtualCamera);
  renderer.shadowMap.autoUpdate=shadows;renderer.setRenderTarget(previous);
  mesh.visible=true;busy=false;
 };
 mesh.userData.enabled=true;
 mesh.userData.dispose=()=>{target.dispose();material.dispose();mesh.geometry.dispose();};
 return mesh;
}
