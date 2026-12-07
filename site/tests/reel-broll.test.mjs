import {test} from 'node:test';
import assert from 'node:assert/strict';
import {brollGrid,brollSheet,brollShot,brollView,ramp,handheld,lightsLevel,shutterTimes,viewSpeed,BROLL_BPM} from '../js/reel-broll.js';
import {cameraBounds,REEL_STYLES,AUTO_STYLES} from '../js/reel-styles.js';
import {nameTokens} from '../js/virtual-reel.js';
import {ROOMS,emptyArtwork} from '../js/virtual-model.js';
import {placeObjects,objectObstacles} from '../js/object-placement.js';
const room=ROOMS.large;
const flat=(id,wall,position,size=[1.2,1])=>({id,title:id,artist:'a',wall,kind:'flat',position,size});
const pool=[flat('a','front',[-room.w/2+.003,1.6,-1]),flat('b','left',[2,1.6,room.d/2-.003],[2,1.4]),flat('c','right',[-3,1.6,-room.d/2+.003],[.6,.8]),flat('d','front',[-room.w/2+.003,1.6,2.5],[.4,.5]),flat('e','left',[-2,1.6,room.d/2-.003],[1.5,1.1])];
const TEMPOS=[null,64,77,100,128,150,174];
test('b-roll is a style of its own and one of the automatic choices',()=>{
 assert.equal(REEL_STYLES.broll,'B롤 쇼츠');assert.ok(AUTO_STYLES.includes('broll'));
});
test('the beat grid keeps one beat between 0.42 and 0.95 seconds',()=>{
 for(const bpm of [...TEMPOS,180,200,60]){const {beat,first}=brollGrid(bpm,.3);assert.ok(beat>=.42&&beat<=.95,`${bpm}: ${beat}`);assert.ok(first>=0&&first<beat);}
 assert.equal(brollGrid(null).beat,60/BROLL_BPM);
});
test('every cut lands on the beat and the reel fills exactly 30 seconds',()=>{
 for(let n=1;n<=5;n++)for(const bpm of TEMPOS)for(const phase of [0,.21]){
  const works=pool.slice(0,n),{sheet,beat,first}=brollSheet(works,{bpm,phase,seed:'g'});
  assert.equal(sheet[0].start,0);assert.ok(sheet.at(-1).end>=30);
  sheet.slice(1).forEach((shot,i)=>assert.ok(Math.abs(shot.start-sheet[i].end)<1e-9,'shots are contiguous'));
  for(const shot of sheet.slice(1)){const k=(shot.start-first)/beat;assert.ok(Math.abs(k-Math.round(k))<1e-6,`${n} works ${bpm} BPM: cut at ${shot.start} is off the beat`);}
  const end=sheet.at(-1);assert.equal(end.kind,'end');assert.ok(30-end.start>=2.4,`end card ${30-end.start}s`);
  assert.ok(30-end.start<=(n===1?12:6),`${n} works ${bpm} BPM: end card holds ${(30-end.start).toFixed(1)}s`);
  for(const work of works){const own=sheet.filter(shot=>shot.work===work&&shot.kind!=='flash');assert.ok(own.some(s=>s.kind==='card')&&own.some(s=>s.kind==='hero'),'each work gets its title card and a hero shot');}
  const kinds=sheet.map(shot=>shot.kind);assert.ok(kinds.indexOf('name')<kinds.indexOf('reveal')&&kinds.indexOf('reveal')<kinds.indexOf('card'),'name, then the room, then the works');
  const heroes=sheet.filter(shot=>shot.kind==='hero').map(shot=>shot.beats);assert.equal(new Set(heroes).size,1,'works get equal hero shots');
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
test('cards on black for the name, the titles and the end; pictures for the rest',()=>{
 const {sheet}=brollSheet(pool.slice(0,3),{bpm:100,seed:'g'});
 for(const shot of sheet){const view=brollView(shot,(shot.start+shot.end)/2,room,{seed:'g'});assert.equal(view===null,['name','card','end'].includes(shot.kind),shot.kind);}
 assert.deepEqual(nameTokens('강로사'),{tokens:['강','로','사'],joiner:''});
 assert.deepEqual(nameTokens('Kim Hwan'),{tokens:['Kim','Hwan'],joiner:' '});
});
test('hand-held motion is small, the speed ramp runs forward, the lights switch on in steps',()=>{
 for(let t=0;t<10;t+=.37){const h=handheld(t,'s',1.4);assert.ok(h.move.every(v=>Math.abs(v)<.015)&&h.aim.every(v=>Math.abs(v)<.012)&&Math.abs(h.roll)<.006);}
 let last=-1;for(let p=0;p<=1.0001;p+=.01){const v=ramp(p);assert.ok(v>=last-1e-12);last=v;}assert.equal(ramp(0),0);assert.ok(Math.abs(ramp(1)-1)<1e-12);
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
