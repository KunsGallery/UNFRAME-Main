import {subject,fillDistance,fitDistance,cameraBounds,clear,at,facePoint,hashSeed,random} from './reel-styles.js';
// The B-roll reel: short-form editing on the music's beat grid, in the manner of the gallery's own
// shorts. Every cut lands on a beat; shots last one beat (flashes), two beats (details) or a bar
// (hero shots), with a burst of one-beat cuts near the end. Title cards on black carry the
// artist's name and the work titles, and the camera behaves like one held in the hand: it drifts
// and breathes, moves at a steady pace that matches from shot to shot, keeps one screen direction
// through a sequence, and is filmed with motion blur.
//
// The sheet:   hook      – flashes of surface detail, then the artist's name word by word
//              reveal    – the room, its lights switching on in step with the music
//              per work  – a title card (1 beat), detail shots (2 beats), a hero shot (a bar)
//              climax    – one-beat flashes across the works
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
 const endBeats=Math.ceil(2.45/beat),available=Math.floor((length-first)/beat)-endBeats;
 const fits=LEVELS.findIndex(item=>levelBeats(item,n)<=available),levelIndex=fits<0?LEVELS.length-1:fits,level=LEVELS[levelIndex];
 // Spare beats are spent in order of what matters most, a step at a time while every work can
 // take it: hero shots of at least a bar, a short climax, a second detail, longer heroes, a longer
 // reveal, more details; single beats left over lengthen the outro and the climax, so the end card
 // holds for about two and a half seconds instead of collecting the rest.
 const heroes=Array(n).fill(level.hero),extra=Array(n).fill(0),plan={...level};let spare=available-levelBeats(level,n);
 const detailCount=()=>level.details.length+extra[0]/2;
 const steps=[
  [()=>heroes[0]<4,()=>2*n,()=>heroes.fill(heroes[0]+2)],
  [()=>plan.climax<2,()=>2-plan.climax,()=>{plan.climax=2;}],
  // When nothing is left for it, a short burst matters more than the outro's pull back.
  [()=>plan.climax<2&&plan.outro>=2&&spare<2,()=>0,()=>{plan.outro-=2;plan.climax=2;}],
  [()=>detailCount()<2,()=>2*n,()=>extra.fill(extra[0]+2)],
  [()=>heroes[0]<8,()=>4*n,()=>heroes.fill(heroes[0]+4)],
  [()=>plan.reveal<8,()=>4,()=>{plan.reveal+=4;}],
  [()=>plan.climax<4,()=>4-plan.climax,()=>{plan.climax=4;}],
  [()=>detailCount()<3,()=>2*n,()=>extra.fill(extra[0]+2)],
  [()=>heroes[0]<12,()=>4*n,()=>heroes.fill(heroes[0]+4)],
  [()=>detailCount()<4,()=>2*n,()=>extra.fill(extra[0]+2)],
  [()=>heroes[0]<16,()=>4*n,()=>heroes.fill(heroes[0]+4)],
  [()=>detailCount()<6,()=>2*n,()=>extra.fill(extra[0]+2)],
  [()=>plan.outro<4,()=>2,()=>{plan.outro+=2;}],
  [()=>plan.reveal<8,()=>2,()=>{plan.reveal+=2;}],
  [()=>plan.outro<6,()=>1,()=>{plan.outro+=1;}],
  [()=>plan.climax<6,()=>1,()=>{plan.climax+=1;}]
 ];
 for(let again=true;again;){again=false;for(const [open,cost,take] of steps){const price=cost();if(open()&&price<=spare){take();spare-=price;again=true;break;}}}
 const details=shuffle(DETAILS,rnd),heroKinds=shuffle(HEROES,rnd),points=()=>[rnd()*1.4-.7,rnd()*1.2-.6];
 const items=[];
 for(let i=0;i<level.flashes;i++)items.push({kind:'flash',beats:1,work:works[i%n],index:i%n,point:points()});
 items.push({kind:'name',beats:level.name});
 items.push({kind:'reveal',beats:plan.reveal,focus:revealFocus(works)});
 works.forEach((work,index)=>{
  items.push({kind:'card',beats:1,work,index});
  [...level.details,...Array(extra[index]/2).fill(2)].forEach((beats,k)=>items.push({kind:'detail',beats,work,index,shot:details[(index*2+k)%details.length],point:points()}));
  items.push({kind:'hero',beats:heroes[index],work,index,shot:heroKinds[index%heroKinds.length]});
 });
 for(let i=0;i<plan.climax;i++){const index=(n-1-i+n*4)%n;items.push({kind:'flash',beats:1,work:works[index],index,point:points(),climax:true});}
 if(plan.outro)items.push({kind:'outro',beats:plan.outro,work:works.at(-1),index:n-1});
 // Boundaries sit on the beat grid; the first shot also takes the moment before the first beat.
 // Screen direction: every sideways move in a sequence slides the picture the same way (+1 right),
 // so cuts flow on instead of jerking back. It turns at each title card, where black resets the eye.
 const flow=rnd()<.5?-1:1,sideOf=item=>item.kind==='card'||item.kind==='detail'||item.kind==='hero'?(item.index%2?-flow:flow):flow;
 let t=first,cursor=0;const sheet=items.map(item=>{const start=cursor;t+=item.beats*beat;cursor=t;return {...item,start,end:t,side:sideOf(item)};});
 sheet.push({kind:'end',start:cursor,end:Math.max(length,cursor+.5),beats:Math.round((length-cursor)/beat)});
 return {sheet,beat,first,level:levelIndex};
}
// The reveal walks towards the wall with the most chosen works (the first one's on a tie), aimed
// at the middle of them: {point:[x,z],normal:[x,z]} with the normal pointing into the room.
export function revealFocus(works){
 const groups=new Map();
 for(const work of works){const s=subject(work),key=s.object?`object:${work.id}`:work.wall;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s);}
 const best=[...groups.values()].reduce((a,b)=>b.length>a.length?b:a);
 return {point:[best.reduce((a,s)=>a+s.centre[0],0)/best.length,best.reduce((a,s)=>a+s.centre[2],0)/best.length],normal:best[0].normal};
}
export const brollShot=(sheet,time)=>sheet.find(shot=>time<shot.end)||sheet.at(-1);
// Screen speeds, in frame widths per second: slow enough to read, the same from shot to shot, so a
// cut from one moving shot to the next feels like one continuous move.
export const PACE={flash:.3,detail:.18,edge:.24,drift:.12};
const smooth=p=>p*p*(3-2*p);
// Width of the picture at `distance` with the portrait frame and this lens.
const visible=(distance,fov=FOV)=>2*distance*Math.tan(fov*Math.PI/360)*PORTRAIT;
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
// `side` +1 slides the picture to the right (the camera moves along the wall's tangent, screen left).
function macro(s,p,point,side,duration,pace,span=.22){
 const fov=32,width=Math.max(s.size[0]*span,.09),near=Math.max(width/(2*Math.tan(fov*Math.PI/360)*PORTRAIT),.14),travel=pace*duration*width/(s.size[0]/2);
 const u=clamp(point[0]+side*travel*(p-.5),-.9,.9),v=clamp(point[1],-.85,.85),target=facePoint(s,u,v);
 return {position:[target[0]+s.normal[0]*near+s.tangent[0]*near*.28*side,target[1]+near*.06,target[2]+s.normal[1]*near+s.tangent[1]*near*.28*side],target,fov};
}
function shotView(shot,p,room){
 if(shot.kind==='reveal')return revealView(p,room,shot.focus,shot.side);
 const s=subject(shot.work),side=shot.side,fill=fillDistance(s,PORTRAIT),fit=fitDistance(s,PORTRAIT),duration=shot.end-shot.start;
 if(shot.kind==='flash')return macro(s,p,shot.point,side,duration,PACE.flash,.18);
 if(shot.kind==='detail'){
  if(shot.shot==='macro')return macro(s,p,shot.point,side,duration,PACE.detail);
  // Tilt up the work from its lower part to its middle, close enough that it fills the frame the
  // whole way (never the bare wall below it, which reads as black in a dark room).
  if(shot.shot==='tilt'){const d=Math.max(fill,.45),y=s.centre[1]+s.size[1]*(-.3+.32*p);return {position:at(s,d,0,y-.1),target:[s.centre[0],y,s.centre[2]],fov:FOV};}
  // A truck along the wall that brings the work to the middle; it is in the frame from the start.
  if(shot.shot==='edge'){const d=Math.max(fill*1.25,.7),from=-side*Math.min(PACE.edge*duration*visible(d),s.size[0]*.3),off=from*(1-p);return {position:at(s,d,off),target:at(s,0,off),fov:FOV};}
  // Raking light: from close along the wall, the surface seen at a slant.
  const d=Math.max(.5,fill*.6),along=side*Math.max(.6,s.size[0]*.7)*(1-.15*p);return {position:at(s,d,along,Math.max(.6,s.centre[1]-.15)),target:s.centre,fov:42};
 }
 if(shot.kind==='hero'){
  // Hero shots keep moving the whole bar: an arc, a drift with a slow push, or a push in.
  if(shot.shot==='arc'){const angle=-side*(.38-.3*p),d=fit*(1.14-.14*p);return {position:[s.centre[0]+(s.normal[0]*Math.cos(angle)+s.tangent[0]*Math.sin(angle))*d,s.centre[1]-.05,s.centre[2]+(s.normal[1]*Math.cos(angle)+s.tangent[1]*Math.sin(angle))*d],target:s.centre,fov:FOV};}
  if(shot.shot==='drift'){const d=fit*(1.04-.1*p),off=side*Math.min(s.size[0]*.25,PACE.drift*duration*visible(d)/2)*(p-.5)*2;return {position:at(s,d,off),target:at(s,0,off*.5),fov:FOV};}
  const d=fit*(1.2-.28*p);return {position:at(s,d,-side*.08*(1-p)),target:s.centre,fov:FOV};
 }
 // The outro eases back from the last work as the music lands, drifting the same way as the flashes.
 const k=smooth(p),d=fit+(Math.min(fit*1.4,s.distance*1.3,Math.min(room.w,room.d)-1.2)-fit)*k;
 return {position:at(s,d,side*.25*k,s.centre[1]+.35*k),target:[s.centre[0],s.centre[1]-.15*k,s.centre[2]],fov:FOV};
}
// The reveal: walking up to the wall with the most works as its lights switch on, from under four
// metres (less in a small room) to about two and a half, so the works are large enough to read.
function revealView(p,room,focus,side=1){
 const [nx,nz]=focus.normal,depth=(Math.abs(nx)>Math.abs(nz)?room.w:room.d)-1.4,far=clamp(depth,2.4,3.8),d=far-Math.min(1.3,far-2)*p,sway=side*.3*(p-.5);
 const position=[focus.point[0]+nx*d-nz*sway,1.6,focus.point[1]+nz*d+nx*sway];
 return {position,target:[focus.point[0]-nz*sway*.4,1.5,focus.point[1]+nx*sway*.4],fov:56};
}
// How much each kind of shot shakes: close details most, the hero shot least.
const SHAKE={flash:1.4,detail:1.1,hero:.55,reveal:.9,outro:.7};
// The camera for one moment, or null for a card on black (name, title card, end card).
export function brollView(shot,time,room,{seed='',obstacles=[]}={}){
 if(!(shot.kind in SHAKE))return null;
 const p=clamp((time-shot.start)/(shot.end-shot.start),0,1),view=shotView(shot,p,room);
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
