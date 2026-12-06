import {test} from 'node:test';
import assert from 'node:assert/strict';
import {REEL_STYLES,AUTO_STYLES,autoStyle,styleContext,styleFrame,captionWindow,splitPanels,SPLIT_LAYOUT,cutLength,fillDistance,subject,matchOpen,cameraBounds} from '../js/reel-styles.js';
import {reelShot,textLayout} from '../js/virtual-reel.js';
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
 for(const style of ['beat','match','split'])for(const seed of ['g1','g2','g3']){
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
 for(const style of ['beat','match','split'])for(const {frame} of frames(style,list,ctx))for(const {view} of frame.views)assert.ok(view.position.every(Number.isFinite));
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
test('match cut: works fill the frame at the cut and open up in between',()=>{
 assert.equal(matchOpen(0),0);assert.equal(matchOpen(1),0);assert.equal(matchOpen(.5),1);
 const ctx=styleContext('g',null,[]),boundary=reelShot(8,works).end;
 const before=styleFrame('match',boundary-1e-3,reelShot(boundary-1e-3,works),works,room,ctx).views[0].view,after=styleFrame('match',boundary+1e-3,reelShot(boundary+1e-3,works),works,room,ctx).views[0].view;
 const distance=(view,art)=>{const s=subject(art);return Math.hypot(view.position[0]-s.centre[0],view.position[2]-s.centre[2]);};
 assert.ok(Math.abs(distance(before,works[0])-fillDistance(subject(works[0])))<.05,'outgoing work fills the frame');
 assert.ok(Math.abs(distance(after,works[1])-fillDistance(subject(works[1])))<.05,'incoming work starts filled');
 const mid=reelShot(8,works);assert.ok(distance(styleFrame('match',(mid.start+mid.end)/2,mid,works,room,ctx).views[0].view,works[0])>fillDistance(subject(works[0]))*2);
 const caption=captionWindow('match',mid);assert.ok(caption.start>mid.start&&caption.end<mid.end);assert.equal(captionWindow('beat',mid),mid);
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
 assert.notDeepEqual(frame.views[0].view.position,frame.views[1].view.position,'two different angles');
 assert.equal(styleFrame('split',28,end,works,room,ctx).split,false,'the end card is full frame');
 assert.deepEqual(SPLIT_LAYOUT.plate,[.44,.58]);
});
