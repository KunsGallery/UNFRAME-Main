import test from 'node:test';
import assert from 'node:assert/strict';
import endpoint,{publishedArticles} from '../netlify/edge-functions/magazine-articles.js';
import {matchingArticles} from '../js/magazine-picker.js';

const article={editionNo:'026',title:'우리가 사랑한 시간의 조각들 : All I Want For Christmas Is Art'};
const other={editionNo:'1000',title:'전시 이야기'};
test('U# index is read anonymously from a fixed public URL, exposing only number and title',async()=>{
 const result=await publishedArticles(async(url,options)=>{
  assert.equal(url,'https://magazine.unframe.kr/api/article-index');
  assert.equal(options.redirect,'error');
  assert.equal(options.headers,undefined);
  return Response.json({articles:[
   {...article,body:'not returned',cover:'not returned'},article,
   {...other,status:'published'},
   null,{editionNo:'025',title:'draft',status:'draft'},{editionNo:'024',title:'hidden',published:false},
   {editionNo:'023',title:'  '},{editionNo:'../../022',title:'invalid'}
  ]});
 });
 assert.deepEqual(result,[other,article]);
 assert.equal((await endpoint({method:'POST'})).status,405);
});
test('unavailable or malformed indexes are distinct from an empty public index',async()=>{
 await assert.rejects(publishedArticles(async()=>new Response(null,{status:500})));
 await assert.rejects(publishedArticles(async()=>Response.json({})));
 assert.deepEqual(await publishedArticles(async()=>Response.json({articles:[]})),[]);
});
test('search matches an issue number, Korean or English title without mutating order',()=>{
 const all=[other,article];
 for(const query of ['#026','26','우리가사랑한','christmas','시간의 조각들'.normalize('NFD')]){
  assert.deepEqual(matchingArticles(all,query),[article]);
 }
 assert.deepEqual(matchingArticles(all,'없는 글'),[]);
 assert.deepEqual(matchingArticles(all,''),[other,article]);
});
