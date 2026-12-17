import test from 'node:test';
import assert from 'node:assert/strict';
import {DEMO_EXHIBITIONS} from '../js/demo.js';
import {validateExhibition} from '../js/model.js';
import {mediaURL,exhibitionMedia,readMediaFields,mediaSaveError} from '../js/exhibition-media.js';
import {currentExhibitionsView} from '../js/home-exhibition-artworks.js';
import {exhibitionView} from '../js/exhibition-view.js';

const show={...DEMO_EXHIBITIONS[0],id:'7a93615e-98e5-4194-87ca-7ee5dab6126d',startDate:'2020-01-01',endDate:'2099-12-31'};
const media={
 magazineUrl:'https://magazine.unframe.kr/exhibition/christmas-2026',
 ostUrl:'https://up.unframe.kr/exhibitions/All%20I%20Want%20For%20Christmas%20Is%20Art'
};
const blank={magazineUrl:'',ostUrl:''};
const form=values=>new Map(Object.entries(values));

test('the Christmas defaults use only the existing ID and respect independent overrides',()=>{
 assert.deepEqual(exhibitionMedia(show),media);
 assert.deepEqual(exhibitionMedia({...show,id:'copy'}),blank);
 assert.deepEqual(exhibitionMedia({...show,magazineUrl:''}),{...media,magazineUrl:''});
 assert.deepEqual(exhibitionMedia({...show,ostUrl:'https://other.example/'}),{...media,ostUrl:''});
 const ostUrl='https://up.unframe.kr/playlist/show-123';
 assert.deepEqual(exhibitionMedia({...show,ostUrl}),{...media,ostUrl});
});

test('canonical official routes accept pasted Korean titles and discard tracking',()=>{
 assert.equal(mediaURL('magazineUrl','https://magazine.unframe.kr/exhibition/겨울-2026/?ref=social'),'https://magazine.unframe.kr/exhibition/'+encodeURIComponent('겨울-2026'));
 assert.equal(mediaURL('ostUrl','https://up.unframe.kr/exhibitions/All I Want For Christmas Is Art#tracks'),media.ostUrl);
 assert.equal(mediaURL('ostUrl','https://up.unframe.kr/playlist/b_1/?t=3'),'https://up.unframe.kr/playlist/b_1');
 assert.doesNotThrow(()=>validateExhibition({...show,...media}));
});

test('U# article links survive manual input, preview, home and detail without changing UP',()=>{
 const magazineUrl='https://magazine.unframe.kr/article/026';
 const fields=readMediaFields(form({...media,magazineUrl:magazineUrl+'/?utm_source=example#top'}),show);
 assert.deepEqual(fields,{magazineUrl});
 const item={...show,...fields};
 assert.doesNotThrow(()=>validateExhibition(item));
 assert.deepEqual(exhibitionMedia(item),{...media,magazineUrl});
 for(const html of [exhibitionView(item,{preview:true}),exhibitionView(item),currentExhibitionsView([item],[],x=>x)]){
  assert.ok(html.includes('href="'+magazineUrl+'"'));
  assert.ok(html.includes('href="'+media.ostUrl+'"'));
 }
 assert.deepEqual(readMediaFields(form({...media,magazineUrl:''}),item),{magazineUrl:''});
});

test('article links are restricted to U# issue numbers and the exact official origin',()=>{
 const prefix='https://magazine.unframe.kr/article/';
 for(const no of ['001','026','999','1000'])assert.equal(mediaURL('magazineUrl',prefix+no),prefix+no);
 for(const url of ['http://magazine.unframe.kr/article/026','https://me@magazine.unframe.kr/article/026',
  'https://magazine.unframe.kr.evil.example/article/026','https://up.unframe.kr/article/026',
  ...['','000','26','0026','+026','draft','../026','026/more','%2F026','%30026','026%00'].map(s=>prefix+s)]){
  assert.equal(mediaURL('magazineUrl',url),'');
  assert.throws(()=>readMediaFields(form({...media,magazineUrl:url}),show),/U#/);
 }
 assert.equal(mediaURL('ostUrl',prefix+'026'),'');
});

test('invalid values fail closed on read, in the editor, and before persistence',()=>{
 for(const [field,urls] of Object.entries({
  magazineUrl:['https://magazine.unframe.kr/','https://magazine.unframe.kr/exhibition/x/a','https://magazine.unframe.kr.evil.example/exhibition/x',media.ostUrl],
  ostUrl:['http://up.unframe.kr/exhibitions/test','https://me@up.unframe.kr/exhibitions/x','https://up.unframe.kr/admin/x',...['.','%2e%2e','%2F','%5c','%00','%20','%XX','x'.repeat(2000)].map(s=>'https://up.unframe.kr/exhibitions/'+s)]
 }))for(const url of urls){
  assert.equal(exhibitionMedia({...show,[field]:url})[field],'');
  assert.throws(()=>readMediaFields(form({...media,[field]:url}),show));
  assert.throws(()=>validateExhibition({...show,[field]:url}));
 }
});

test('legacy edits omit default fields; staff can save or explicitly clear a link',()=>{
 assert.deepEqual(readMediaFields(form(media),show),{});
 assert.deepEqual(readMediaFields(form(blank),DEMO_EXHIBITIONS[0]),{});
 assert.deepEqual(readMediaFields(form({...media,ostUrl:''}),show),{ostUrl:''});
 assert.deepEqual(readMediaFields(form(media),DEMO_EXHIBITIONS[0]),media);
 assert.deepEqual(readMediaFields(form(blank),{...show,...media}),blank);
 const error={code:'permission-denied',message:'permission denied'};
 assert.match(mediaSaveError(error,{...show,...media}),/Firestore/);
 assert.equal(mediaSaveError(error,show),error.message);
});

test('UP editorial share URLs use the exact root query and retain the existing U# link',()=>{
 const ostUrl='https://up.unframe.kr/?playlist=JWhDJW7furOExgoMma7W';
 const magazineUrl='https://magazine.unframe.kr/article/026';
 const original={...show,magazineUrl};
 const patch=readMediaFields(form({ostUrl:' '+ostUrl+' ',magazineUrl}),original);
 const item={...original,...patch};
 assert.deepEqual(patch,{ostUrl,magazineUrl});
 assert.doesNotThrow(()=>validateExhibition(item));
 assert.deepEqual(exhibitionMedia(item),{ostUrl,magazineUrl});
 for(const html of [exhibitionView(item,{preview:true}),exhibitionView(item),currentExhibitionsView([item],[],x=>x)]){
  assert.ok(html.includes('href="'+ostUrl+'"'));
  assert.ok(html.includes('href="'+magazineUrl+'"'));
 }
 assert.deepEqual(readMediaFields(form({ostUrl:'',magazineUrl}),item),{ostUrl:'',magazineUrl});
 for(const value of [ostUrl+'#x',ostUrl+'&playlist=other',ostUrl+'&ref=x',
  'https://up.unframe.kr:443/?playlist=abc','https://me@up.unframe.kr/?playlist=abc',
  'https://up.unframe.kr.example.org/?playlist=abc','https://up.unframe.kr/exhibitions/?playlist=abc',
  ...['','%2Fab','../ab','ab%0a','A'.repeat(101)].map(key=>'https://up.unframe.kr/?playlist='+key)]){
  assert.equal(mediaURL('ostUrl',value),'');
  assert.throws(()=>readMediaFields(form({ostUrl:value,magazineUrl}),item),/UP 공개 플레이리스트/);
 }
 assert.equal(mediaURL('magazineUrl',ostUrl),'');
});

test('home and detail keep online viewing distinct from external links in both languages',()=>{
 const gallery={id:'room',settings:{published:true,title:'Room'},artworks:[]};
 const home=(item,space)=>currentExhibitionsView([item],space?[{exhibition:item,gallery:space}]:[],x=>x);
 assert.doesNotMatch(home({...show,...blank},{...gallery,settings:{published:false}}),/home-exhibition-links/);
 assert.doesNotMatch(exhibitionView({...show,...blank}),/ex-media-link|#ex-online/);
 assert.doesNotMatch(home(show),/#ex-online/);
 const before=globalThis.location;
 try{
  for(const prefix of ['','/en']){
   globalThis.location={pathname:prefix+'/'};
   const card=home(show,gallery),detail=exhibitionView({...show,virtualGalleries:[gallery]});
   assert.ok(card.includes(prefix+'/exhibition/'+show.id+'#ex-online'));
   assert.ok(detail.includes('href="#ex-online"')&&detail.includes(prefix+'/virtual-gallery/room'));
   for(const html of [card,detail]){
    assert.ok(html.includes(prefix?'U# Exhibition stories':'U# 전시 기록'));
    assert.ok(html.includes(prefix?'UP Soundtrack':'UP 전시 OST'));
    for(const url of Object.values(media))assert.ok(html.includes('href="'+url+'" target="_blank" rel="noopener noreferrer"'));
   }
  }
 }finally{if(before===undefined)delete globalThis.location;else globalThis.location=before;}
});
