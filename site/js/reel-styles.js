import {entryView} from './virtual-links.js';
import {objectViewpoint} from './virtual-objects.js';
import {titleSpot} from './virtual-details.js';
// Directing styles for the 30 second reel, so several artists in one exhibition do not end up with
// the same film. Each style keeps the reel's shape (intro, the chosen works, end card, see reelShot)
// and only changes how the camera films it:
//  beat  – hard cuts on the beat between short angles: front, low, raking, macro, wide, dutch.
//  match – each work starts filling the frame, pulls back, then pushes in until it fills the frame
//          again and cuts to the next work, which starts filled: a match cut through the artworks.
//  split – two panels film the same work from different angles, with the caption on a plate between.
// Every choice that is not the staff's (lens, sides, which angles) comes from a seed, the gallery id,
// so each artist gets their own version and the same gallery always films the same way.
export const REEL_STYLES={tour:'공간 투어',detail:'작품 집중',beat:'비트 컷',match:'매치 컷 줌',split:'분할 화면'};
export const AUTO_STYLES=['beat','match','split','tour','detail'];
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const lerp=(a,b,k)=>a.map((value,i)=>value+(b[i]-value)*k);
const FOV=50,PORTRAIT=9/16;
export function hashSeed(text){let h=2166136261;for(const char of String(text||''))h=Math.imul(h^char.codePointAt(0),16777619);return h>>>0;}
// Small deterministic random generator (mulberry32).
export function random(seed){let a=seed>>>0;return ()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
// The style a gallery gets when the staff leave it on 자동.
export const autoStyle=seed=>AUTO_STYLES[hashSeed(`style:${seed}`)%AUTO_STYLES.length];
// The camera may come closer to the walls than visitors do (25 cm), but never through them.
export const cameraBounds=(room,margin=.25)=>({minX:-room.w/2+margin,maxX:room.w/2-margin,minZ:-room.d/2+margin,maxZ:room.d/2-margin});
const inside=(position,bounds)=>[clamp(position[0],bounds.minX,bounds.maxX),position[1],clamp(position[2],bounds.minZ,bounds.maxZ)];
// Pushes a point out of every floor work except the one being filmed.
function clear(position,obstacles,subject,bounds){
 let [x,y,z]=position;
 for(const {x:ox,z:oz,r} of obstacles){if(subject&&Math.hypot(ox-subject[0],oz-subject[2])<.05)continue;const dx=x-ox,dz=z-oz,d=Math.hypot(dx,dz);if(d>=r)continue;const k=d>1e-6?r/d:0;x=d>1e-6?ox+dx*k:ox+r;z=d>1e-6?oz+dz*k:oz;}
 return inside([x,y,z],bounds);
}
// Where a work is and which way it faces: centre, the wall normal pointing into the room, the
// direction along the wall, its size and the usual filming distance.
export function subject(art){
 if(art.kind==='object'){
  const view=objectViewpoint(art.placement),centre=view.lookAt,dx=view.position[0]-centre[0],dz=view.position[1]-centre[2],d=Math.hypot(dx,dz)||1;
  const height=(art.placement.art.heightCm||100)/100,width=Math.max(art.placement.span||0,(art.placement.art.widthCm||60)/100);
  return {centre,normal:[dx/d,dz/d],tangent:[-dz/d,dx/d],size:[width,height],distance:d,object:true};
 }
 const normal=art.wall==='front'?[1,0]:art.wall==='left'?[0,-1]:[0,1];
 return {centre:art.position,normal,tangent:[-normal[1],normal[0]],size:art.size,distance:clamp(Math.max(2.4,art.size[0]*2.6,art.size[1]*2.7),2.4,9)};
}
// Distance at which the work covers the whole frame of the given aspect (width / height).
export function fillDistance(s,aspect=PORTRAIT,fov=FOV){
 const tall=2*Math.tan(fov*Math.PI/360);
 return Math.max(.12,Math.min(s.size[0]/(tall*aspect),s.size[1]/tall)*.92);
}
// A camera point `distance` out from the work, `side` metres along it, at `height` (absolute).
const at=(s,distance,side=0,height=s.centre[1])=>[s.centre[0]+s.normal[0]*distance+s.tangent[0]*side,height,s.centre[2]+s.normal[1]*distance+s.tangent[1]*side];
const aimBelow=(s,distance)=>[s.centre[0],s.centre[1]-distance*.21,s.centre[2]];
const introView=(room,progress)=>{const entry=entryView(room),x=entry.position[0]+.8*progress;return {position:[x,1.75,entry.position[1]+.3],target:[x-Math.sin(entry.yaw)*5,1.8,entry.position[1]-Math.cos(entry.yaw)*5],fov:FOV};};
const endView=(room,progress)=>{const entry=entryView(room),x=entry.position[0]-.3*progress;return {position:[x,1.75,entry.position[1]+.3],target:[x-Math.sin(entry.yaw)*5,1.8,entry.position[1]-Math.cos(entry.yaw)*5],fov:FOV};};
const titleView=(room,progress,side=1)=>{const spot=titleSpot(room);if(!spot)return introView(room,progress);const x=spot.x+side*(.5-progress)*.6;return {position:[x,1.62,spot.z+2.2-progress*.3],target:[spot.x,1.62,spot.z],fov:FOV};};

// ---- C. beat ----
export const BEAT_ANGLES=['front','low','rake','macro','wide','dutch'];
// Cut length: two beats when they last at least 0.8s, otherwise four; 1.3s without music.
export const cutLength=bpm=>{if(!bpm)return 1.3;const beat=60/bpm;return beat*2>=.8?beat*2:beat*4;};
export function beatAngle(art,angle,progress,room,{flip=1,offset=[0,0]}={}){
 const s=subject(art),d=s.distance,push=1-.06*progress;
 switch(angle){
  case 'low':return {position:at(s,d*.85*push,0,.75),target:s.centre,fov:55};
  case 'rake':{const side=flip*Math.max(1.2,d*.85);return {position:at(s,Math.max(.55,d*.35),side*push),target:s.centre,fov:45};}
  case 'macro':{const near=Math.max(fillDistance(s)*.55,.25)*push,target=[s.centre[0]+s.tangent[0]*offset[0]*s.size[0]*.3,s.centre[1]+offset[1]*s.size[1]*.3,s.centre[2]+s.tangent[1]*offset[0]*s.size[0]*.3];return {position:[target[0]+s.normal[0]*near,target[1],target[2]+s.normal[1]*near],target,fov:35};}
  case 'wide':{const far=Math.min(d*2,Math.min(room.w,room.d)-1.5)*push;return {position:at(s,far,flip*progress*.4,1.65),target:aimBelow(s,far*.6),fov:60};}
  case 'dutch':return {position:at(s,d*.8*push),target:aimBelow(s,d*.8),fov:FOV,roll:flip*.11};
  default:return {position:at(s,d*.8*push),target:aimBelow(s,d*.8),fov:FOV};
 }
}
function beatCamera(time,shot,room,ctx){
 const cut=cutLength(ctx.bpm),length=shot.end-shot.start,count=Math.max(1,Math.round(length/cut)),index=Math.min(count-1,Math.floor((time-shot.start)/(length/count))),progress=(time-shot.start)/(length/count)-index;
 const rnd=random(hashSeed(`${ctx.seed}:${shot.type}:${shot.index??0}:${index}`)),flip=rnd()<.5?-1:1;
 if(shot.type==='intro'){const views=[introView(room,progress),titleView(room,progress,flip),{...introView(room,.5+progress*.5),position:[...introView(room,0).position.slice(0,1),.6,introView(room,0).position[2]],fov:60}];return {view:views[(index+ctx.order)%views.length],cut:index};}
 if(shot.type==='end')return {view:endView(room,(time-shot.start)/length),cut:0};
 // The first cut of each work is always a clear front view so the title reads against it.
 const pool=ctx.angles,angle=index===0?'front':pool[(index+ctx.order+(shot.index||0))%pool.length];
 return {view:beatAngle(shot.work,angle,progress,room,{flip,offset:[rnd()*2-1,rnd()*2-1]}),cut:index};
}

// ---- D. match ----
// 0 at the work's edges in time (frame filled), 1 in the middle (normal framing).
export const matchOpen=progress=>progress<.32?ease(progress/.32):progress>.74?1-ease((progress-.74)/.26):1;
function matchPose(art,open,ctx){
 const s=subject(art),fill=fillDistance(s),d=s.distance*.9,distance=fill+(d-fill)*open,side=ctx.flip*.35*open*Math.sin(open*Math.PI);
 return {position:at(s,distance,side),target:lerp(s.centre,aimBelow(s,distance),open),fov:FOV};
}
function matchCamera(time,shot,works,room,ctx){
 const length=shot.end-shot.start,progress=(time-shot.start)/length;
 if(shot.type==='intro'){const from=introView(room,progress*.3),to=matchPose(works[0],0,ctx),k=ease(clamp((progress-.25)/.75,0,1));return {view:{position:lerp(from.position,to.position,k),target:lerp(from.target,to.target,k),fov:FOV},subject:k>.5?works[0]:null};}
 if(shot.type==='end'){const from=matchPose(works.at(-1),0,ctx),to=endView(room,1),k=ease(clamp(progress/.8,0,1));return {view:{position:lerp(from.position,to.position,k),target:lerp(from.target,to.target,k),fov:FOV},subject:k<.5?works.at(-1):null};}
 return {view:matchPose(shot.work,matchOpen(progress),ctx),subject:shot.work};
}

// ---- F. split ----
// Two stacked panels with a caption plate between (fractions of the frame height).
export const SPLIT_LAYOUT={top:[0,.44],plate:[.44,.58],bottom:[.58,1]};
export function splitPanels(w,h){const g=Math.max(2,Math.round(h*.003));return {top:{x:0,y:0,w,h:Math.round(h*SPLIT_LAYOUT.top[1])-g},plate:{x:0,y:Math.round(h*SPLIT_LAYOUT.plate[0]),w,h:Math.round(h*(SPLIT_LAYOUT.plate[1]-SPLIT_LAYOUT.plate[0]))},bottom:{x:0,y:Math.round(h*SPLIT_LAYOUT.bottom[0])+g,w,h:h-Math.round(h*SPLIT_LAYOUT.bottom[0])-g}};}
function splitCamera(time,shot,room,ctx){
 const length=shot.end-shot.start,progress=(time-shot.start)/length,move=ease(progress);
 if(shot.type==='end')return {views:[{view:endView(room,progress)}]};
 if(shot.type==='intro')return {views:[{view:titleView(room,move,ctx.flip),panel:'top'},{view:introView(room,move),panel:'bottom'}],reveal:progress*length};
 const s=subject(shot.work),d=s.distance,close=Math.max(fillDistance(s,1.3)*1.15,.6),truck=(move-.5)*s.size[0]*.5*ctx.flip;
 const top={position:at(s,close,truck),target:[s.centre[0]+s.tangent[0]*truck*.6,s.centre[1],s.centre[2]+s.tangent[1]*truck*.6],fov:FOV};
 // The lower panel: a raking view along the wall, or a low medium shot, so the work stays large.
 const medium=Math.max(fillDistance(s,1.3)*1.9,.9);
 const bottom=ctx.order%2?{position:at(s,medium*.6,-ctx.flip*(1-move*.4)*medium*.9,s.centre[1]-.15),target:s.centre,fov:45}:{position:at(s,medium*(1.05-move*.15),ctx.flip*(move-.5)*.5,Math.max(.8,s.centre[1]-.7)),target:s.centre,fov:50};
 return {views:[{view:top,panel:'top'},{view:bottom,panel:'bottom'}],reveal:progress*length};
}

// Per-gallery choices for a style: the seed, the order angles come in, the side moves start from.
export function styleContext(seed,bpm=null,obstacles=[]){
 const rnd=random(hashSeed(`ctx:${seed}`)),angles=[...BEAT_ANGLES.slice(1)];
 for(let i=angles.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[angles[i],angles[j]]=[angles[j],angles[i]];}
 return {seed:String(seed||''),bpm,obstacles,angles,order:Math.floor(rnd()*6),flip:rnd()<.5?-1:1};
}
// Everything a frame of one of these styles needs: `views` (one full-frame view, or a top and a
// bottom panel), each kept inside the room and clear of the other floor works.
export function styleFrame(style,time,shot,works,room,ctx){
 const bounds=cameraBounds(room),fix=(view,art)=>({...view,position:clear(view.position,ctx.obstacles,art?subject(art).centre:null,bounds)});
 if(style==='beat'){const {view,cut}=beatCamera(time,shot,room,ctx);return {views:[{view:fix(view,shot.work)}],cut};}
 if(style==='match'){const {view,subject:art}=matchCamera(time,shot,works,room,ctx);return {views:[{view:fix(view,art)}]};}
 if(style==='split'){const {views,reveal}=splitCamera(time,shot,room,ctx);return {views:views.map(item=>({...item,view:fix(item.view,shot.work)})),reveal,split:views.length>1};}
 return null;
}
// When the caption shows within a shot: the match style keeps it to the open, middle part.
export function captionWindow(style,shot){
 if(style!=='match'||shot.type!=='art')return shot;
 const length=shot.end-shot.start;return {...shot,start:shot.start+length*.28,end:shot.start+length*.78};
}
