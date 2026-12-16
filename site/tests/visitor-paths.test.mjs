import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inquiryURL,visitMaps,needsVenueMaps} from '../js/visit.js';
import {footerHTML} from '../js/footer.js';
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

test('both map providers open the official venue query, never override custom events',()=>{
  const item={location:'언프레임 - (UNFRAME)',address:'서울 종로구 인사동4길 17, 건국관 1층 108호'};
  assert.equal(needsVenueMaps(item),true);
  assert.equal(needsVenueMaps({...item,mapUrl:'https://example.org/other'}),false);
  assert.equal(needsVenueMaps({...item,location:'Other venue'}),false);
  assert.equal(needsVenueMaps({...item,address:'인사동4길 172, 108호'}),false);
  assert.equal(needsVenueMaps({...item,address:'인사동4길 17, 109호'}),false);
  assert.equal(needsVenueMaps({}),false);
  for(const l of ['ko','en']){
    const links=Array.from(visitMaps(l).matchAll(/href="([^"]+)"/g),m=>new URL(m[1]));
    assert.deepEqual(links.map(url=>url.host),['map.naver.com','map.kakao.com']);
    for(const link of links)assert.equal(decodeURIComponent(link.pathname.split('/').pop()),'언프레임 인사동4길 17');
  }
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
