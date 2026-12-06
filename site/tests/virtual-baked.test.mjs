import {test} from 'node:test';import assert from 'node:assert/strict';
import {bakedRequest,LIGHT_STYLES,BAKED_WALL} from '../js/virtual-baked.js';
test('a baked room is only used when asked for, per room size and lighting mode',()=>{
 assert.equal(bakedRequest('',`large`,'general'),null);
 assert.equal(bakedRequest('?room=procedural','large','general'),null);
 assert.equal(bakedRequest('?room=baked','huge','general'),null,'only sizes that have a bake');
 assert.deepEqual(bakedRequest('?room=baked','medium','general'),{base:'/assets/virtual/baked/medium-general/',mode:'general',light:'frame',small:false});
 assert.equal(bakedRequest('?room=baked','small','focused').mode,'general','focused lighting uses the general bake');
 assert.deepEqual(bakedRequest('?preview=1&room=baked&light=frame','large','museum'),{base:'/assets/virtual/baked/large-museum/',mode:'museum',light:'frame',small:false});
 assert.equal(bakedRequest('?room=baked&light=disco','large','general').light,'frame','unknown styles fall back to frame');
 assert.equal(bakedRequest('?room=baked&light=tight','large','general').light,'frame','the retired tight style falls back to frame');
 assert.deepEqual(LIGHT_STYLES,['frame','wide']);
});
test('galleries turn the baked room on in their settings; the address can force either room',()=>{
 assert.equal(bakedRequest('','medium','general',{enabled:true}).base,'/assets/virtual/baked/medium-general/');
 assert.equal(bakedRequest('?room=live','medium','general',{enabled:true}),null,'?room=live shows the procedural room');
 assert.equal(bakedRequest('','medium','general',{enabled:false}),null);
 assert.equal(bakedRequest('','medium','general',{enabled:true,small:true}).small,true,'phones load the half-size bake');
 assert.deepEqual(BAKED_WALL,{general:'#f6f4ee',museum:'#3a3c3b'},'the colours blender/build_gallery.py bakes the walls in');
});
