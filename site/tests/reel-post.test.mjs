import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reelCaption,postDates,venueName,hashtag,coverView,cardRect,COVER} from '../js/reel-post.js';
import {subject} from '../js/reel-styles.js';
import {ROOMS} from '../js/virtual-model.js';
const room=ROOMS.large;
const exhibition={title:'All I Want For Christmas Is Art',startDate:'2026-12-09',endDate:'2026-12-20',location:'언프레임 - (UNFRAME)'};
const works=['A Slice of Peace','key','사소한 이상 현상','Plastic Gravity','Off Beat'].map(title=>({title,medium:'Color on Korean paper'}));
test('dates, venue and hashtags read cleanly',()=>{
 assert.equal(postDates(exhibition),'2026.12.09 ~ 12.20');
 assert.equal(postDates({startDate:'2026-12-28',endDate:'2027-01-10'}),'2026.12.28 ~ 2027.01.10');
 assert.equal(postDates({}),'');
 assert.equal(venueName('언프레임 - (UNFRAME)'),'언프레임 (UNFRAME)');assert.equal(venueName('언프레임'),'언프레임');
 assert.equal(hashtag('강로사'),'#강로사');assert.equal(hashtag('All I Want For Christmas Is Art'),'#AllIWantForChristmasIsArt');
 assert.equal(hashtag('!!!'),'');assert.equal(hashtag('x'.repeat(31)),'');
});
test('the caption: one ask up front, the note, the show, at most five hashtags, no works list, no link',()=>{
 const text=reelCaption({artist:'강로사',exhibition,works,note:'익숙함과 낯섦, 시각적 즐거움과 긴장감이 공존하는 장면을 그립니다.'}),lines=text.split('\n');
 assert.equal(lines[0],'강로사 작가의 버추얼 갤러리, 프로필 링크에서 바로 걸어 들어가 보세요.');
 assert.ok(lines[0].length<=60,'the first line shows whole before "more"');
 assert.ok(text.includes('공존하는 장면을 그립니다. 강로사 작가의 작품 다섯 점을'));
 assert.ok(!works.some(work=>text.includes(work.title))&&!text.includes('Color on Korean paper'),'the works are in the video, not the caption');
 assert.ok(lines.includes('〈All I Want For Christmas Is Art〉')&&lines.includes('2026.12.09 ~ 12.20 · 언프레임 (UNFRAME)'));
 const tags=lines.at(-1).split(' ');assert.ok(tags.length<=5&&tags.every(tag=>tag.startsWith('#')));assert.deepEqual(tags,['#강로사','#AllIWantForChristmasIsArt','#버추얼갤러리','#언프레임']);
 assert.ok(!/https?:|www\./.test(text),'no link');assert.ok(!/\n\n\n/.test(text));assert.ok(text.length<2200);
});
test('the caption copes with no artist and no dates',()=>{
 const text=reelCaption({exhibition:{title:'겨울 소품전'},works:[{title:'눈',year:'2025',medium:'Oil on canvas'},{title:'',medium:'Ink'}]});
 assert.ok(text.startsWith('〈겨울 소품전〉 버추얼 갤러리, 프로필 링크에서'));
 assert.ok(text.includes('작품 두 점을'));assert.ok(!text.includes(' ~ '));
 assert.ok(reelCaption({artist:'샘플 참여 작가',works}).startsWith('샘플 참여 작가의 버추얼 갤러리'));
 assert.equal(reelCaption({works:[]}).split('\n')[0],'버추얼 갤러리, 프로필 링크에서 바로 걸어 들어가 보세요.');
});
test('cover views: bleed fills the frame with the work, card shows all of it',()=>{
 const work={id:'a',title:'a',wall:'front',kind:'flat',position:[-room.w/2+.003,1.6,-1],size:[.45,.65]},s=subject(work);
 const tall=v=>2*Math.tan(v.fov*Math.PI/360);
 const bleed=coverView(work,'bleed'),d=Math.hypot(...bleed.position.map((x,i)=>x-bleed.target[i]));
 assert.ok(tall(bleed)*d*COVER.width/COVER.height<s.size[0]&&tall(bleed)*d<s.size[1],'no wall shows around the work');
 for(const size of [[.45,.65],[2,1],[1,1],[.3,1.5]]){
  const shaped={...work,size},r=cardRect(shaped),view=coverView(shaped,'card'),dist=Math.hypot(...view.position.map((x,i)=>x-view.target[i]));
  const across=tall(view)*dist*r.w/r.h,up=tall(view)*dist;
  assert.ok(Math.abs(r.w/r.h-size[0]/size[1])<.01,'the picture has the work\'s shape');
  assert.ok(across>size[0]&&up>size[1]&&across<size[0]*1.15&&up<size[1]*1.15,`${size}: the work nearly fills its picture, all of it in view`);
  assert.ok(r.y>=430&&r.y+r.h<=1510&&r.w<=760,'the picture sits between the name and the exhibition, inside the grid crop');
 }
});
