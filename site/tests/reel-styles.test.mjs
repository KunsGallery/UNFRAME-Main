import {test} from 'node:test';
import assert from 'node:assert/strict';
import {REEL_STYLES,AUTO_STYLES,autoStyle,styleContext,styleFrame,splitPanels,splitPair,SPLIT_LAYOUT,SPLIT_PAIRS,cutLength,fillDistance,fitDistance,subject,cameraBounds} from '../js/reel-styles.js';
import {reelShot,textLayout,BAND_LAYOUT} from '../js/virtual-reel.js';
import {beatTimeline} from '../js/reel-music.js';
import {ROOMS,emptyArtwork} from '../js/virtual-model.js';
import {placeObjects,objectObstacles} from '../js/object-placement.js';
const room=ROOMS.large;
const flat=(id,wall,position,size=[1.2,1])=>({id,title:id,artist:'a',wall,kind:'flat',position,size});
const works=[flat('a','front',[-room.w/2+.05,2,-1]),flat('b','left',[2,2,room.d/2-.05],[2,1.4]),flat('c','right',[-3,2,-room.d/2+.05],[.6,.8])];
const [placement]=placeObjects([{...emptyArtwork(),id:'o',title:'o',kind:'object',widthCm:60,heightCm:120,depthCm:40,spot:'corner-front-left',yaw:0,plinth:'low',copies:1,model:{path:'x.glb',name:'x'}}],'large');
const sculpture={id:'o',title:'o',artist:'a',kind:'object',placement};
const obstacles=objectObstacles([placement]);
const frames=(style,list,ctx,timeline)=>{const out=[];for(let t=0;t<30;t+=1/15){const shot=reelShot(t,list,timeline);out.push({t,shot,frame:styleFrame(style,t,shot,list,room,ctx)});}return out;};
test('every style keeps the camera inside the room and out of the floor works',()=>{
 const b=cameraBounds(room),other=[...works];
 for(const style of ['beat','split'])for(const seed of ['g1','g2','g3']){
  const ctx=styleContext(seed,120,obstacles);
  for(const {t,frame} of frames(style,other,ctx))for(const {view} of frame.views){
   const [x,y,z]=view.position;assert.ok(x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ&&y>0,`${style} ${seed} ${t}: ${view.position}`);
   for(const o of obstacles)assert.ok(Math.hypot(x-o.x,z-o.z)>=o.r-1e-9,`${style} ${t} inside the sculpture's space`);
   assert.ok(view.position.every(Number.isFinite)&&view.target.every(Number.isFinite));
  }
 }
});
test('floor works themselves can still be filmed up close',()=>{
 const ctx=styleContext('g',null,obstacles),list=[works[0],sculpture];
 for(const style of ['beat','split'])for(const {frame} of frames(style,list,ctx))for(const {view} of frame.views)assert.ok(view.position.every(Number.isFinite));
});
test('the same gallery always films the same way; galleries differ',()=>{
 const a=frames('beat',works,styleContext('gallery-1',120,[])),b=frames('beat',works,styleContext('gallery-1',120,[])),c=frames('beat',works,styleContext('gallery-2',120,[]));
 assert.deepEqual(a.map(f=>f.frame.views[0].view),b.map(f=>f.frame.views[0].view));
 assert.notDeepEqual(a.map(f=>f.frame.views[0].view),c.map(f=>f.frame.views[0].view));
 assert.equal(autoStyle('x'),autoStyle('x'));assert.ok(AUTO_STYLES.every(style=>style in REEL_STYLES));
 const seven=new Set(['kim','lee','park','choi','jung','kang','yoon'].map(id=>autoStyle(`artist-${id}`)));assert.ok(seven.size>=3,`7 galleries share ${seven.size} styles`);
});
test('beat cuts land on two-beat boundaries and change the angle',()=>{
 assert.equal(cutLength(120),1);assert.equal(cutLength(60),2);assert.equal(cutLength(200),1.2);assert.equal(cutLength(null),1.3);
 const line=beatTimeline(120,0,3),ctx=styleContext('g',120,[]),shot=reelShot(line.introEnd+.01,works,line),length=shot.end-shot.start,count=Math.round(length/cutLength(120));
 const at=t=>styleFrame('beat',t,reelShot(t,works,line),works,room,ctx);
 assert.ok(count>=2);assert.equal(at(shot.start+.01).cut,0);assert.equal(at(shot.start+length/count+.01).cut,1);
 assert.notDeepEqual(at(shot.start+length/count-.01).views[0].view.position,at(shot.start+length/count+.01).views[0].view.position,'hard cut');
 assert.deepEqual(at(shot.start+.01).views[0].view.roll,undefined,'each work opens on a level front view');
});
test('beat cut: the work sits between the top and bottom caption bands',()=>{
 const ctx=styleContext('g',120,[]),line=beatTimeline(120,0,3);
 assert.ok(BAND_LAYOUT.top>=.1&&BAND_LAYOUT.bottom<=.82,'captions stay inside the Reels safe area');
 const opening=new Map();for(let t=0;t<30;t+=.05){const shot=reelShot(t,works,line);if(shot.type==='art'&&!opening.has(shot.work.id))opening.set(shot.work.id,{shot,t:shot.start+.01});}
 assert.equal(opening.size,works.length);
 for(const {shot,t} of opening.values()){
  const {view}=styleFrame('beat',t,shot,works,room,ctx).views[0],art=shot.work;
  const dir=view.target.map((v,k)=>v-view.position[k]),to=art.position.map((v,k)=>v-view.position[k]);
  const pitch=v=>Math.atan2(v[1],Math.hypot(v[0],v[2])),y=.5-Math.tan(pitch(to)-pitch(dir))/(2*Math.tan(view.fov*Math.PI/360));
  assert.ok(y>.3&&y<.6,`${art.id} centre at ${y.toFixed(2)} of the frame height`);
 }
});
test('split screen: each work gets a pairing, and they vary within a reel and between galleries',()=>{
 const ctx={...styleContext('g',null,[]),aspects:{top:1.3,bottom:1.35}},pairs=works.map((_,index)=>splitPair({index},ctx).pair);
 assert.equal(new Set(pairs).size,3,'three works, three pairings');
 assert.ok(['a','b','c','d','e','f','g'].some(seed=>splitPair({index:0},styleContext(seed)).pair!==pairs[0]));
 assert.ok(SPLIT_PAIRS.every(pair=>['whole-detail','two-details','zoom-angle'].includes(pair)));
 const distance=(view,art)=>{const s=subject(art);return Math.hypot(view.position[0]-s.centre[0],view.position[2]-s.centre[2]);};
 for(let t=3;t<26;t+=.25){
  const shot=reelShot(t,works);if(shot.type!=='art')continue;
  const frame=styleFrame('split',t,shot,works,room,ctx),s=subject(shot.work),by=Object.fromEntries(frame.views.map(v=>[v.role,v.view]));
  if(by.whole&&by.detail)assert.ok(distance(by.detail,shot.work)<distance(by.whole,shot.work)*.6,'the detail is far closer than the whole work');
  if(by.whole)assert.ok(distance(by.whole,shot.work)>=fitDistance(s,1.35)*.9,'the whole work fits its panel');
  if(by.detail&&by.detail2)assert.notDeepEqual(by.detail.target,by.detail2.target,'two different points');
 }
 // The zoom runs one way across the shot: in to the work, or out to the room.
 const zoomShot=[...Array(40).keys()].map(i=>reelShot(3+i*.5,works)).find(shot=>shot.type==='art'&&splitPair(shot,ctx).pair==='zoom-angle');
 const zoomAt=t=>distance(styleFrame('split',t,zoomShot,works,room,ctx).views.find(v=>v.role==='zoom').view,zoomShot.work);
 const [a,b]=[zoomAt(zoomShot.start+.05),zoomAt(zoomShot.end-.05)];assert.ok(Math.abs(a-b)>.8,`zoom travels ${Math.abs(a-b)}`);
});
test('split screen: two panels around a caption plate that sits in the Reels safe zone',()=>{
 for(const [w,h] of [[720,1280],[1080,1920]]){
  const p=splitPanels(w,h),box=textLayout(w,h);
  assert.ok(p.top.y===0&&p.top.y+p.top.h<p.plate.y&&p.plate.y+p.plate.h<p.bottom.y&&p.bottom.y+p.bottom.h===h);
  assert.ok(p.plate.y>=h*.14&&p.plate.y+p.plate.h<=h*.72,'plate text clear of the Instagram caption bar');
  assert.equal(box.left>0,true);
 }
 const ctx=styleContext('g',null,[]),art=reelShot(10,works),end=reelShot(28,works);
 const frame=styleFrame('split',10,art,works,room,ctx);assert.equal(frame.split,true);assert.deepEqual(frame.views.map(v=>v.panel),['top','bottom']);
 assert.notDeepEqual(frame.views[0].view,frame.views[1].view,'two different views');
 assert.equal(styleFrame('split',28,end,works,room,ctx).split,false,'the end card is full frame');
 assert.deepEqual(SPLIT_LAYOUT.plate,[.44,.58]);
});
