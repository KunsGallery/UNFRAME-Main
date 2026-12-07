import {arrivalView} from './virtual-links.js';
import {subject,fillDistance,fitDistance,cameraBounds,clear,at,facePoint,hashSeed,random} from './reel-styles.js';
// The B-roll reel: short-form editing on the music's beat grid, in the manner of the gallery's own
// shorts. Every cut lands on a beat; shots last one beat (flashes), two beats (details) or a bar
// (hero shots), with a burst of one-beat cuts near the end. Title cards on black carry the
// artist's name and the work titles, and the camera behaves like one held in the hand: it drifts
// and breathes, speeds into and out of each cut, and is filmed with motion blur.
//
// The sheet:   hook      – flashes of surface detail, then the artist's name word by word
//              reveal    – the room, its lights switching on in step with the music
//              per work  – a title card (1 beat), detail shots (2 beats), a hero shot (a bar)
//              climax    – four one-beat flashes across the works
//              outro     – a pull back, then the end card with a QR code to the gallery
export const BROLL_BPM=100;
const FOV=50,PORTRAIT=9/16;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
// One beat between 0.42s and 0.95s (about 63 to 143 BPM): faster songs are edited on every
// other beat, slower ones on half beats, so the cutting rhythm stays readable.
export function brollGrid(bpm,phase=0){
 let beat=60/(bpm||BROLL_BPM);while(beat<.42)beat*=2;while(beat>.95)beat/=2;
 return {beat,first:((phase%beat)+beat)%beat};
}
// Sheet sizes from richest to leanest: hook flashes, name card, reveal, detail shots per work,
// hero, climax flashes, outro (all in beats). The richest one that fits the reel is used.
const LEVELS=[
 {flashes:4,name:4,reveal:4,details:[2,2],hero:4,climax:4,outro:2},
 {flashes:4,name:4,reveal:4,details:[2],hero:4,climax:4,outro:2},
 {flashes:2,name:4,reveal:4,details:[2],hero:4,climax:0,outro:2},
 {flashes:2,name:2,reveal:2,details:[2],hero:2,climax:0,outro:2},
 {flashes:2,name:2,reveal:2,details:[],hero:2,climax:0,outro:0},
 {flashes:0,name:2,reveal:2,details:[],hero:2,climax:0,outro:0}
];
const DETAILS=['macro','tilt','edge','rake'],HEROES=['push','arc','drift'];
const levelBeats=(level,n)=>level.flashes+level.name+level.reveal+n*(1+level.details.reduce((a,b)=>a+b,0)+level.hero)+level.climax+level.outro;
const shuffle=(list,rnd)=>{const out=[...list];for(let i=out.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;};
// The cut sheet for `works` over `length` seconds: [{kind,start,end,beats,work?,index?,...}].
export function brollSheet(works,{bpm=null,phase=0,length=30,seed=''}={}){
 const {beat,first}=brollGrid(bpm,phase),n=works.length,rnd=random(hashSeed(`broll:${seed}`));
 const endBeats=Math.ceil(2.6/beat),available=Math.floor((length-first)/beat)-endBeats;
 const fits=LEVELS.findIndex(item=>levelBeats(item,n)<=available),levelIndex=fits<0?LEVELS.length-1:fits,level=LEVELS[levelIndex];
 // Spare beats are spent in order of what matters most, a step at a time while every work can
 // take it: hero shots of at least a bar, a second detail, longer heroes, a longer reveal, more
 // details. What is left holds the end card.
 const heroes=Array(n).fill(level.hero),extra=Array(n).fill(0),plan={...level};let spare=available-levelBeats(level,n);
 const detailCount=()=>level.details.length+extra[0]/2;
 const steps=[
  [()=>heroes[0]<4,()=>2*n,()=>heroes.fill(heroes[0]+2)],
  [()=>detailCount()<2,()=>2*n,()=>extra.fill(extra[0]+2)],
  [()=>heroes[0]<8,()=>4*n,()=>heroes.fill(heroes[0]+4)],
  [()=>plan.reveal<8,()=>4,()=>{plan.reveal+=4;}],
  [()=>!plan.climax,()=>4,()=>{plan.climax=4;}],
  [()=>detailCount()<3,()=>2*n,()=>extra.fill(extra[0]+2)],
  [()=>heroes[0]<12,()=>4*n,()=>heroes.fill(heroes[0]+4)],
  [()=>detailCount()<4,()=>2*n,()=>extra.fill(extra[0]+2)],
  [()=>heroes[0]<16,()=>4*n,()=>heroes.fill(heroes[0]+4)],
  [()=>detailCount()<6,()=>2*n,()=>extra.fill(extra[0]+2)],
  [()=>plan.outro<4,()=>2,()=>{plan.outro+=2;}],
  [()=>plan.reveal<8,()=>2,()=>{plan.reveal+=2;}]
 ];
 for(let again=true;again;){again=false;for(const [open,cost,take] of steps)if(open()&&cost()<=spare){take();spare-=cost();again=true;break;}}
 const details=shuffle(DETAILS,rnd),heroKinds=shuffle(HEROES,rnd),points=()=>[rnd()*1.4-.7,rnd()*1.2-.6];
 const items=[];
 for(let i=0;i<level.flashes;i++)items.push({kind:'flash',beats:1,work:works[i%n],index:i%n,point:points()});
 items.push({kind:'name',beats:level.name});
 // The reveal heads for the middle of the hanging, so the walk shows as many works as it can.
 const focus=[works.reduce((a,w)=>a+w.position[0],0)/n,works.reduce((a,w)=>a+w.position[2],0)/n];
 items.push({kind:'reveal',beats:plan.reveal,focus});
 works.forEach((work,index)=>{
  items.push({kind:'card',beats:1,work,index});
  [...level.details,...Array(extra[index]/2).fill(2)].forEach((beats,k)=>items.push({kind:'detail',beats,work,index,shot:details[(index*2+k)%details.length],point:points()}));
  items.push({kind:'hero',beats:heroes[index],work,index,shot:heroKinds[index%heroKinds.length]});
 });
 for(let i=0;i<plan.climax;i++){const index=(n-1-i+n*4)%n;items.push({kind:'flash',beats:1,work:works[index],index,point:points(),climax:true});}
 if(plan.outro)items.push({kind:'outro',beats:plan.outro,work:works.at(-1),index:n-1});
 // Boundaries sit on the beat grid; the first shot also takes the moment before the first beat.
 let t=first,cursor=0;const sheet=items.map(item=>{const start=cursor;t+=item.beats*beat;cursor=t;return {...item,start,end:t,side:rnd()<.5?-1:1};});
 sheet.push({kind:'end',start:cursor,end:Math.max(length,cursor+.5),beats:Math.round((length-cursor)/beat)});
 return {sheet,beat,first,level:levelIndex};
}
export const brollShot=(sheet,time)=>sheet.find(shot=>time<shot.end)||sheet.at(-1);
// Fast into and out of the cut, slower in the middle where the eye settles: the speed ramp.
export const ramp=(p,k=.7)=>clamp(p,0,1)+k*Math.sin(2*Math.PI*clamp(p,0,1))/(2*Math.PI);
// A hand-held camera: slow drift and breathing with a little faster shake, as small offsets of the
// camera and its aim. `amount` 1 is a steady hand close up; the aim moves in proportion to the
// distance, so the frame shakes by an angle, not by centimetres.
export function handheld(time,seed,amount=1){
 const rnd=random(hashSeed(`hand:${seed}`)),wave=(f,a)=>a*Math.sin(2*Math.PI*f*time+rnd()*6.283);
 const axis=()=>wave(.23,1)+wave(.61,.55)+wave(1.7,.22)+wave(3.9,.08);
 return {move:[axis()*.006*amount,axis()*.004*amount,axis()*.006*amount],aim:[axis()*.0045*amount,axis()*.0035*amount,axis()*.0045*amount],roll:axis()*.0025*amount};
}
function shake(view,time,seed,amount){
 const h=handheld(time,seed,amount),d=Math.hypot(...view.target.map((v,i)=>v-view.position[i]));
 return {...view,position:view.position.map((v,i)=>v+h.move[i]),target:view.target.map((v,i)=>v+h.aim[i]*d),roll:(view.roll||0)+h.roll};
}
// A close detail of the surface sliding past, raked a little so brush marks and edges catch light.
function macro(s,p,point,side,span=.22){
 const fov=32,width=Math.max(s.size[0]*span,.09),near=Math.max(width/(2*Math.tan(fov*Math.PI/360)*PORTRAIT),.14);
 const u=clamp(point[0]+side*.3*(p-.5),-.85,.85),v=clamp(point[1]+.08*(p-.5),-.85,.85),target=facePoint(s,u,v);
 return {position:[target[0]+s.normal[0]*near+s.tangent[0]*near*.28*side,target[1]+near*.06,target[2]+s.normal[1]*near+s.tangent[1]*near*.28*side],target,fov};
}
function shotView(shot,p,room){
 if(shot.kind==='reveal')return revealView(p,room,shot.focus);
 const s=subject(shot.work),side=shot.side,fill=fillDistance(s,PORTRAIT),fit=fitDistance(s,PORTRAIT);
 if(shot.kind==='flash')return macro(s,p,shot.point,side,.18);
 if(shot.kind==='detail'){
  if(shot.shot==='macro')return macro(s,p,shot.point,side);
  if(shot.shot==='tilt'){const d=Math.max(fit*.85,1.2),y=.35+(s.centre[1]*.9-.35)*p,aim=[s.centre[0]+s.normal[0]*.6*(1-p),.05+(s.centre[1]-.05)*p,s.centre[2]+s.normal[1]*.6*(1-p)];return {position:at(s,d,side*.15,y),target:aim,fov:FOV};}
  if(shot.shot==='edge'){const d=Math.max(fill*1.5,.9),off=side*(s.size[0]/2+.8)*(1-p);return {position:at(s,d,off),target:at(s,0,off*.85),fov:FOV};}
  const d=Math.max(.5,s.distance*.3),along=side*Math.max(1,s.distance*.7)*(1-.3*p);return {position:at(s,d,along,Math.max(.6,s.centre[1]-.25)),target:s.centre,fov:42};
 }
 if(shot.kind==='hero'){
  if(shot.shot==='arc'){const angle=side*(.45-.4*p),d=fit*(1.15-.2*p);return {position:[s.centre[0]+(s.normal[0]*Math.cos(angle)+s.tangent[0]*Math.sin(angle))*d,s.centre[1]-.05,s.centre[2]+(s.normal[1]*Math.cos(angle)+s.tangent[1]*Math.sin(angle))*d],target:s.centre,fov:FOV};}
  if(shot.shot==='drift'){const d=fit*.98,off=side*s.size[0]*.22*(p-.5)*2;return {position:at(s,d,off),target:at(s,0,off*.4),fov:FOV};}
  const d=fit*1.2+(Math.max(fill*1.05,.5)-fit*1.2)*p;return {position:at(s,d,side*.08*(1-p)),target:s.centre,fov:FOV};
 }
 const d=fit+(Math.min(s.distance*1.7,Math.min(room.w,room.d)-1.2)-fit)*p;
 return {position:at(s,d,side*.3*p,s.centre[1]+.5*p),target:[s.centre[0],s.centre[1]-.2*p,s.centre[2]],fov:FOV+6*p};
}
// The reveal: from the window corner, walking into the room towards the works (their middle, or
// the far wall), so the hanging comes into view as its lights switch on.
function revealView(p,room,focus=null){
 const start=arrivalView(room,PORTRAIT,FOV).position,goal=focus&&Math.hypot(focus[0]-start[0],focus[1]-start[1])>2.5?focus:[-room.w/2,0],dx=goal[0]-start[0],dz=goal[1]-start[1],l=Math.hypot(dx,dz)||1,dir=[dx/l,dz/l],walk=1.8*p;
 const position=[start[0]+dir[0]*walk,1.6,start[1]+dir[1]*walk],turn=.12*(p-.5);
 return {position,target:[position[0]+(dir[0]*Math.cos(turn)-dir[1]*Math.sin(turn))*6,1.5,position[2]+(dir[1]*Math.cos(turn)+dir[0]*Math.sin(turn))*6],fov:62};
}
// How much each kind of shot shakes: close details most, the hero shot least.
const SHAKE={flash:1.4,detail:1.1,hero:.55,reveal:.9,outro:.7};
const RAMP={flash:.75,detail:.7,hero:.45,reveal:.35,outro:.3};
// The camera for one moment, or null for a card on black (name, title card, end card).
export function brollView(shot,time,room,{seed='',obstacles=[]}={}){
 if(!(shot.kind in SHAKE))return null;
 const p=ramp((time-shot.start)/(shot.end-shot.start),RAMP[shot.kind]),view=shotView(shot,p,room);
 const shaken=shake(view,time,`${seed}:${shot.kind}:${shot.start.toFixed(2)}`,SHAKE[shot.kind]);
 return {...shaken,position:clear(shaken.position,obstacles,shot.work?subject(shot.work).centre:null,cameraBounds(room))};
}
// The room's artwork lights during the reveal: dark for its first half beat, then switching on in
// half-beat steps until all are on after a beat and a half. null elsewhere (lights as they are).
export function lightsLevel(shot,time,beat){
 if(shot.kind!=='reveal')return null;
 const step=Math.floor((time-shot.start)/(beat/2));return clamp(step/3,0,1);
}
// Times to average for one video frame's motion blur (a 180° shutter), never across a cut.
export function shutterTimes(shot,time,frame=1/30,samples=5){
 if(samples<=1)return [time];
 const open=frame/2,from=Math.max(shot.start+1e-4,time-open/2),to=Math.min(shot.end-1e-4,time+open/2);
 return Array.from({length:samples},(_,i)=>from+(to-from)*(samples===1?.5:i/(samples-1)));
}
// How far the view turns over one frame, in radians: decides how many blur samples a frame needs.
export function viewSpeed(a,b){
 const dir=v=>{const d=v.target.map((x,i)=>x-v.position[i]),l=Math.hypot(...d)||1;return d.map(x=>x/l);};
 const da=dir(a),db=dir(b),dot=clamp(da[0]*db[0]+da[1]*db[1]+da[2]*db[2],-1,1),dist=Math.hypot(...a.target.map((x,i)=>x-a.position[i]))||1;
 return Math.acos(dot)+Math.hypot(...a.position.map((x,i)=>x-b.position[i]))/dist+Math.abs((a.roll||0)-(b.roll||0));
}
