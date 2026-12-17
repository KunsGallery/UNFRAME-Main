import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inquiryURL,visitMaps,needsVenueMaps} from '../js/visit.js';
import {footerHTML} from '../js/footer.js';
import {exhibitionView} from '../js/exhibition-view.js';
import {DEMO_EXHIBITIONS} from '../js/demo.js';
import {restoreDetailAnchor,detailReads} from '../js/detail-anchor.js';
import {redirectLines,translateHTML} from '../scripts/i18n-html.mjs';

test('rental and collaboration open distinct user-composed drafts in either language',()=>{
  for(const l of ['ko','en']){
    const draft=kind=>new URL(inquiryURL(kind,l));
    const rental=draft('rental'),collab=draft('collaboration');
    for(const mail of [rental,collab]){
      assert.equal(mail.protocol,'mailto:');
      assert.equal(mail.pathname,'support@unframe.kr');
      assert.deepEqual([...mail.searchParams.keys()],['subject','body']);
      assert.match(mail.searchParams.get('body'),/\r\n/);
      assert.equal(/[가-힣]/.test(mail.searchParams.get('body')),l==='ko');
    }
    assert.notEqual(rental.searchParams.get('subject'),collab.searchParams.get('subject'));
    assert.notEqual(rental.searchParams.get('body'),collab.searchParams.get('body'));
    assert.match(footerHTML(l),/href="tel:050255536671"/);
    assert.match(footerHTML(l),/10:00–18:00/);
  }
  assert.equal(inquiryURL('unknown'),'mailto:support@unframe.kr');
});

const kakao='https://map.kakao.com/place/1854787193';
const naver='https://naver.me/Gwfiryrr';
const hrefs=html=>Array.from(html.matchAll(/href="([^"]+)"/g),match=>match[1]);
const unframe={...DEMO_EXHIBITIONS[0],location:'언프레임 - (UNFRAME)',address:'서울 종로구 인사동4길 17, 건국관 1층 108호'};

test('both locales and the shared footer link to the two exact venue places',()=>{
 for(const l of ['ko','en']){
  assert.deepEqual(hrefs(visitMaps(l)),[kakao,naver]);
  assert.match(visitMaps(l),l==='ko'?/카카오맵.*네이버 지도/:/Kakao Map.*Naver Map/);
  assert.deepEqual(hrefs(footerHTML(l)).filter(url=>url===kakao||url===naver),[kakao,naver]);
 }
});

test('only the UNFRAME venue uses defaults and upgrades known saved maps',()=>{
  const item=unframe;
  assert.equal(needsVenueMaps(item),true);
  assert.equal(needsVenueMaps({...item,address:''}),true);
  assert.equal(needsVenueMaps({...item,address:'Room 108, 1F, 17 Insadong 4-gil'}),true);
  for(const mapUrl of [kakao,naver,'https://kko.to/ox6fb76Bsd','https://place.map.kakao.com/1854787193',
   'https://map.naver.com/p/entry/place/2022906803','https://map.naver.com/p/search/'+encodeURIComponent('언프레임 인사동4길 17'),
   'https://map.kakao.com/link/search/'+encodeURIComponent('언프레임 인사동4길 17')]){
   assert.equal(needsVenueMaps({...item,mapUrl}),true,mapUrl);
  }
  assert.equal(needsVenueMaps({...item,mapUrl:'https://example.org/other'}),false);
  assert.equal(needsVenueMaps({...item,mapUrl:'https://map.kakao.com/place/1854787194'}),false);
  assert.equal(needsVenueMaps({...item,location:'Other venue'}),false);
  assert.equal(needsVenueMaps({...item,address:'인사동4길 172, 108호'}),false);
  assert.equal(needsVenueMaps({...item,address:'인사동4길 17-2, 108호'}),false);
  assert.equal(needsVenueMaps({...item,address:'인사동4길 17, 109호'}),false);
  assert.equal(needsVenueMaps({...item,location:"Kün's Gallery",address:'삼일대로 439, 1층'}),false);
  assert.equal(needsVenueMaps({...item,location:'UNFRAME 특별 전시관'}),false);
  assert.equal(needsVenueMaps({}),false);
});

test('exhibition detail and editor preview preserve other venues and existing Google or custom maps',()=>{
 const before=globalThis.location;
 const google='https://maps.google.com/?q=Insadong';
 const outside='https://map.kakao.com/place/1854787194';
 const block=(item,preview)=>exhibitionView(item,{preview}).split('<aside class="ex-visit"')[1].split('</aside>')[0];
 try{
  for(const pathname of ['/exhibition/show','/en/exhibition/show']){
   globalThis.location={pathname};
   for(const preview of [false,true]){
    const ours={...unframe,locationEn:'Exhibition Space in Seoul',address:'',mapUrl:'https://kko.to/ox6fb76Bsd'};
    assert.deepEqual(hrefs(block(ours,preview)),[kakao,naver]);
    assert.match(block(ours,preview),pathname.startsWith('/en')?/Room 108/:/108호/);
    assert.deepEqual(hrefs(block({...unframe,mapUrl:google},preview)),[google]);
    assert.deepEqual(hrefs(block({...unframe,location:"Kün's Gallery",address:'삼일대로 439',mapUrl:outside},preview)),[outside]);
    assert.deepEqual(hrefs(block({...unframe,address:'인사동4길 17, 109호',mapUrl:outside},preview)),[outside]);
    assert.deepEqual(hrefs(block({...unframe,address:'Offsite address'},preview)),[]);
   }
  }
 }finally{if(before===undefined)delete globalThis.location;else globalThis.location=before;}
});

test('English and Korean visit and inquiry anchors stay separate; legacy routes are preserved',async()=>{
  const source=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const ui=await readFile(new URL('../js/ui.js',import.meta.url),'utf8');
  for(const l of ['ko','en']){
    const page=translateHTML(source,l);
    for(const id of ['visit','contact']){
      assert.ok(ui.includes('href="#'+id+'"'));
      assert.ok(page.includes('id="'+id+'"'));
    }
    assert.doesNotMatch(page,/home-contact-dialog|문의 페이지 연결을 준비/);
    for(const path of ['1','2'])assert.ok(footerHTML(l).includes('https://unframe.kr/'+path+'"'));
    const prefix=l==='en'?'/en':'';
    assert.ok(redirectLines().includes(prefix+'/exhibitions/:id '+prefix+'/exhibition/:id 301'));
  }
});

function fragment(hash='#ex-online'){
  const view=new EventTarget(),calls=[];
  view.document={};view.location={hash};
  const target={isConnected:true,focus:opts=>calls.push(opts.preventScroll),setAttribute(){},scrollIntoView:opts=>calls.push(opts.block)};
  const root={querySelector:selector=>selector==='#ex-online'?target:null};
  return {root,calls,view};
}
test('restores a dynamic destination and corrects its position after the rail renders',async()=>{
  const {root,calls,view}=fragment();
  let release;
  const done=restoreDetailAnchor(root,new Promise(resolve=>{release=resolve;}),view);
  assert.deepEqual(calls,[true,'start']);
  release();await done;
  assert.deepEqual(calls,[true,'start','start']);
});
test('never yanks the visitor back after scrolling, navigating away, or opening an unrelated fragment',async()=>{
  for(const event of ['wheel','touchstart','pointerdown','keydown','hashchange','pagehide']){
    const {root,calls,view}=fragment();
    const done=restoreDetailAnchor(root,Promise.resolve(),view);
    view.dispatchEvent(new Event(event));
    await done;
    assert.deepEqual(calls,[true,'start']);
  }
  for(const hash of ['#main','#ex-story','#invalid[]','']){
    const {root,calls,view}=fragment(hash);
    await restoreDetailAnchor(root,Promise.resolve(),view);
    assert.deepEqual(calls,[]);
  }
});
test('artist cards and viewing rail reuse reads only within the current page',async()=>{
  let rooms=0,images=0;
  const create=()=>detailReads(async()=>++rooms,async()=>++images);
  const page=create(),image={};
  assert.deepEqual(await Promise.all([page.gallery('a'),page.gallery('a'),page.gallery('b')]),[1,1,2]);
  assert.deepEqual(await Promise.all([page.image(image),page.image(image)]),[1,1]);
  assert.equal(await create().gallery('a'),3);
});
