import {test} from 'node:test';
import assert from 'node:assert/strict';
import {brollGrid,brollSheet,brollShot,brollView,brollDissolve,revealFocus,OUTRO,END,BODY,MAX_OTHERS,lightsLevel,shutterTimes,viewSpeed,BROLL_BPM} from '../js/reel-broll.js';
import {cameraBounds,subject,REEL_STYLES,AUTO_STYLES} from '../js/reel-styles.js';
import {nameTokens} from '../js/virtual-reel.js';
import {ROOMS,emptyArtwork} from '../js/virtual-model.js';
import {placeObjects,objectObstacles} from '../js/object-placement.js';
const room=ROOMS.large;
const flat=(id,wall,position,size=[1.2,1])=>({id,title:id,artist:'a',wall,kind:'flat',position,size});
const pool=[flat('a','front',[-room.w/2+.003,1.6,-1]),flat('b','left',[2,1.6,room.d/2-.003],[2,1.4]),flat('c','right',[-3,1.6,-room.d/2+.003],[.6,.8]),flat('d','front',[-room.w/2+.003,1.6,2.5],[.4,.5]),flat('e','left',[-2,1.6,room.d/2-.003],[1.5,1.1])];
const TEMPOS=[null,64,77,100,128,150,174];
const beatOf=bpm=>brollGrid(bpm).beat;
test('b-roll is a style of its own and one of the automatic choices',()=>{
 assert.equal(REEL_STYLES.broll,'B롤 쇼츠');assert.ok(AUTO_STYLES.includes('broll'));
});
test('the beat grid keeps one beat between 0.42 and 0.95 seconds',()=>{
 for(const bpm of [...TEMPOS,180,200,60]){const {beat,first}=brollGrid(bpm,.3);assert.ok(beat>=.42&&beat<=.95,`${bpm}: ${beat}`);assert.ok(first>=0&&first<beat);}
 assert.equal(brollGrid(null).beat,60/BROLL_BPM);
});
test('every cut lands on the beat; the body fills about 24 seconds and the close follows it',()=>{
 for(let n=1;n<=5;n++)for(const bpm of TEMPOS)for(const phase of [0,.21])for(const others of [[],pool.slice(n)]){
  const works=pool.slice(0,n),{sheet,beat,first,total}=brollSheet(works,{bpm,phase,seed:'g',others});
  assert.equal(sheet[0].start,0);assert.equal(sheet.at(-1).end,total);
  sheet.slice(1).forEach((shot,i)=>assert.ok(Math.abs(shot.start-sheet[i].end)<1e-9,'shots are contiguous'));
  for(const shot of sheet.slice(1)){const k=(shot.start-first)/beat;assert.ok(Math.abs(k-Math.round(k))<1e-6,`${n} works ${bpm} BPM: cut at ${shot.start} is off the beat`);}
  const heroes=sheet.filter(shot=>shot.kind==='hero').map(shot=>shot.beats);assert.equal(new Set(heroes).size,1,'works get equal hero shots');
  if(n>1)assert.ok(heroes[0]>=4||n*beatOf(bpm)*4>8,`${n} works ${bpm} BPM: hero shots of a bar`);
  // The close: each chosen work again in the order shown (once, or twice round for one or two
  // works), then the other works, then the room pulling back, then the end card dissolving in.
  const close=sheet.filter(shot=>shot.climax),own=close.filter(shot=>!shot.other),rest=close.filter(shot=>shot.other),outro=sheet.at(-2),end=sheet.at(-1);
  assert.ok(close[0].start<=BODY+1e-9,`${n} works ${bpm} BPM: the body runs past ${BODY}s`);assert.equal(sheet[sheet.indexOf(close[0])-1].kind,'hero');
  assert.equal(own.length,n<=2?2*n:n);own.forEach((shot,i)=>assert.equal(shot.work,works[i%n]));
  assert.equal(rest.length,Math.min(others.length,MAX_OTHERS));assert.equal(new Set(rest.map(shot=>shot.work)).size,rest.length);assert.ok(rest.every(shot=>others.includes(shot.work)));
  assert.deepEqual(close,sheet.slice(sheet.indexOf(close[0]),sheet.length-2),'the close is one run of details');
  assert.equal(outro.kind,'outro');assert.ok(outro.end-outro.start>=OUTRO-1e-9);
  assert.equal(end.kind,'end');assert.ok(end.end-end.start-end.fade>=END-1e-9,'the card is fully shown for at least END seconds');assert.ok(end.end-end.start<END+end.fade+beat);
  assert.ok(total>20&&total<46,`${n} works ${bpm} BPM: ${total.toFixed(1)}s`);
  for(const work of works){const own=sheet.filter(shot=>shot.work===work&&shot.kind!=='flash');assert.ok(own.some(s=>s.kind==='card')&&own.some(s=>s.kind==='hero'),'each work gets its title card and a hero shot');}
  const kinds=sheet.map(shot=>shot.kind);assert.ok(kinds.indexOf('name')<kinds.indexOf('reveal')&&kinds.indexOf('reveal')<kinds.indexOf('card'),'name, then the room, then the works');
  for(const shot of sheet)if(shot.kind==='flash')assert.equal(shot.beats,1);
 }
});
test('the camera stays in the room, clear of floor works, and differs between galleries',()=>{
 const [placement]=placeObjects([{...emptyArtwork(),id:'o',title:'o',kind:'object',widthCm:60,heightCm:120,depthCm:40,spot:'corner-front-left',yaw:0,plinth:'low',copies:1,model:{path:'x.glb',name:'x'}}],'large');
 const obstacles=objectObstacles([placement]),b=cameraBounds(room),works=pool.slice(0,4);
 for(const seed of ['g1','g2']){const {sheet}=brollSheet(works,{bpm:100,seed});
  for(let t=0;t<30;t+=1/15){const shot=brollShot(sheet,t),view=brollView(shot,t,room,{seed,obstacles});if(!view)continue;
   const [x,y,z]=view.position;assert.ok(x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ&&y>0,`${shot.kind} at ${t}`);
   for(const o of obstacles)assert.ok(Math.hypot(x-o.x,z-o.z)>=o.r-1e-9);assert.ok([...view.position,...view.target].every(Number.isFinite));}
 }
 const views=seed=>{const {sheet}=brollSheet(works,{bpm:100,seed});return [8,12,16].map(t=>brollView(brollShot(sheet,t),t,room,{seed}));};
 assert.deepEqual(views('same'),views('same'));assert.notDeepEqual(views('one'),views('two'));
});
test('detail shots stay on the work and the reveal walks up to the busiest wall',()=>{
 for(const seed of ['g1','g2','g3','g4']){const {sheet}=brollSheet(pool.slice(0,4),{bpm:100,seed});
  for(const shot of sheet.filter(item=>item.kind==='detail'&&item.shot!=='rake'))for(const k of [.02,.5,.98]){
   const t=shot.start+(shot.end-shot.start)*k,view=brollView(shot,t,room,{seed}),s=subject(shot.work);
   // Where the aim meets the wall, measured across and up the work from its centre.
   const d=view.target.map((x,i)=>x-view.position[i]),n=[s.normal[0],0,s.normal[1]],dn=d[0]*n[0]+d[2]*n[2];
   const back=((view.position[0]-s.centre[0])*n[0]+(view.position[2]-s.centre[2])*n[2])/-dn,hit=view.position.map((x,i)=>x+d[i]*back);
   const across=(hit[0]-s.centre[0])*s.tangent[0]+(hit[2]-s.centre[2])*s.tangent[1],up=hit[1]-s.centre[1];
   assert.ok(Math.abs(across)<=s.size[0]/2+.04&&Math.abs(up)<=s.size[1]/2+.04,`${seed} ${shot.shot} at ${k}: aims ${across.toFixed(2)}, ${up.toFixed(2)} off the work's centre`);
  }
  const reveal=sheet.find(item=>item.kind==='reveal'),start=brollView(reveal,reveal.start,room,{seed}),{point}=reveal.focus;
  assert.ok(Math.hypot(start.position[0]-point[0],start.position[2]-point[1])<=4,'the reveal starts within four metres of the works');
 }
 assert.equal(revealFocus([pool[1],pool[0],pool[3]]).normal.join(),subject(pool[0]).normal.join(),'two works on the front wall outweigh one on the left');
});
test('cards on black for the name, the titles and the end; pictures for the rest',()=>{
 const {sheet}=brollSheet(pool.slice(0,3),{bpm:100,seed:'g'});
 for(const shot of sheet){const view=brollView(shot,(shot.start+shot.end)/2,room,{seed:'g'});assert.equal(view===null,['name','card','end'].includes(shot.kind),shot.kind);}
 assert.deepEqual(nameTokens('강로사'),{tokens:['강','로','사'],joiner:''});
 assert.deepEqual(nameTokens('Kim Hwan'),{tokens:['Kim','Hwan'],joiner:' '});
});
// How the picture moves at a moment, in frame widths per second: sideways (+ right) and zooming.
function motion(shot,t,seed){
 const v=x=>brollView(shot,x,room,{seed}),dt=1/60,a=v(t-dt),b=v(t+dt);if(!a)return null;
 const dir=w=>{const d=w.target.map((x,i)=>x-w.position[i]),l=Math.hypot(...d);return d.map(x=>x/l);};
 const da=dir(a),db=dir(b),right=[-da[2],0,da[0]],rl=Math.hypot(right[0],right[2]);right[0]/=rl;right[2]/=rl;
 const dist=Math.hypot(...a.target.map((x,i)=>x-a.position[i])),move=b.position.map((x,i)=>x-a.position[i]),width=2*Math.tan(a.fov*Math.PI/360)*9/16;
 const yaw=(db[0]-da[0])*right[0]+(db[2]-da[2])*right[2],lateral=(move[0]*right[0]+move[2]*right[2])/dist;
 return {x:-(yaw+lateral)/width/(2*dt),zoom:(move[0]*da[0]+move[1]*da[1]+move[2]*da[2])/dist/(2*dt)};
}
test('cuts flow: the picture keeps a steady pace and one direction from shot to shot',()=>{
 for(const seed of ['g1','g2','g3'])for(const bpm of [77,100,128]){
  const {sheet}=brollSheet(pool.slice(0,4),{bpm,seed});
  for(let i=0;i<sheet.length-1;i++){
   const a=sheet[i],b=sheet[i+1],out=motion(a,a.end-.02,seed),into=motion(b,b.start+.02,seed);
   for(const m of [out,into].filter(Boolean))assert.ok(Math.abs(m.x)<.5&&Math.abs(m.zoom)<.5,`${seed} ${bpm}: ${a.kind}→${b.kind} at ${a.end.toFixed(2)} moves ${m.x.toFixed(2)} / ${m.zoom.toFixed(2)}`);
   if(out&&into&&Math.abs(out.x)>.12&&Math.abs(into.x)>.12)assert.equal(Math.sign(out.x),Math.sign(into.x),`${seed} ${bpm}: direction flips at ${a.end.toFixed(2)} (${a.kind}→${b.kind})`);
  }
 }
});
test('the camera glides without shake and the lights switch on in steps',()=>{
 for(const seed of ['g1','g2','g3']){const {sheet}=brollSheet(pool.slice(0,4),{bpm:100,seed});
  for(const shot of sheet){
   // Level moves (a truck along the wall, a push or drift) keep the camera exactly at the work's height.
   const level=(shot.kind==='detail'&&shot.shot==='edge')||(shot.kind==='hero'&&shot.shot!=='arc');
   for(let t=shot.start+.01;t<shot.end;t+=.13){const view=brollView(shot,t,room);if(!view)continue;
    assert.ok(!view.roll,`${shot.kind} rolls`);
    if(level)assert.ok(Math.abs(view.position[1]-subject(shot.work).centre[1])<1e-9&&Math.abs(view.target[1]-subject(shot.work).centre[1])<1e-9,`${seed} ${shot.shot} wobbles at ${t.toFixed(2)}`);}
  }
 }
 const reveal={kind:'reveal',start:4,end:6.4};
 assert.equal(lightsLevel(reveal,4.1,.6),0,'dark as the room appears');assert.equal(lightsLevel(reveal,5.0,.6),1);assert.equal(lightsLevel({kind:'hero',start:0,end:2},1,.6),null);
 const levels=[4.1,4.4,4.7,5.0].map(t=>lightsLevel(reveal,t,.6));assert.deepEqual(levels.map(v=>+v.toFixed(3)),[0,.333,.667,1]);
});
test('motion blur samples stay inside the shot and measure the camera turning',()=>{
 const shot={start:2,end:3};
 for(const t of [2,2.001,2.5,2.999]){const times=shutterTimes(shot,t,1/30,5);assert.equal(times.length,5);assert.ok(times.every(x=>x>shot.start&&x<shot.end));}
 assert.deepEqual(shutterTimes(shot,2.5,1/30,1),[2.5]);
 const a={position:[0,1.6,0],target:[0,1.6,-5]},b={position:[0,1.6,0],target:[.5,1.6,-5]};
 assert.equal(viewSpeed(a,a),0);assert.ok(Math.abs(viewSpeed(a,b)-Math.atan(.1))<1e-9);
});
