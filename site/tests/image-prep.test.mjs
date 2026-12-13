import {test} from 'node:test';import assert from 'node:assert/strict';
import {targetSize,shouldShrink,outputType,shrinkSteps,UPLOAD_LIMIT,MAX_EDGE} from '../js/image-prep.js';
test('phone photos shrink so the long edge is at most 3000px, keeping the ratio',()=>{
 assert.deepEqual(targetSize(4032,3024),[3000,2250]);
 assert.deepEqual(targetSize(3024,4032),[2250,3000]);
 assert.deepEqual(targetSize(1200,800),[1200,800]);
});
test('only large images are re-encoded',()=>{
 assert.equal(shouldShrink(4032,3024,3_000_000),true);
 assert.equal(shouldShrink(1600,1200,12_000_000),true);
 assert.equal(shouldShrink(1600,1200,900_000),false);
});
test('transparent PNGs stay PNG so free-form works keep their shape',()=>{
 assert.equal(outputType('image/png'),'image/png');
 assert.equal(outputType('image/webp'),'image/webp');
 assert.equal(outputType('image/jpeg'),'image/jpeg');
});
test('images over the upload limit step down until they fit, keeping transparency',()=>{
 assert.ok(UPLOAD_LIMIT<10*1024*1024);
 const jpeg=shrinkSteps('image/jpeg');assert.deepEqual(jpeg[0],[MAX_EDGE,'image/jpeg',.9]);assert.ok(jpeg.every(([,type])=>type==='image/jpeg'));
 const edges=jpeg.map(([edge])=>edge);assert.deepEqual(edges,[...edges].sort((a,b)=>b-a),'sizes only go down');
 assert.ok(shrinkSteps('image/png',true).every(([,type])=>type!=='image/jpeg'),'transparent works never turn into JPEG');
 assert.equal(shrinkSteps('image/png',false)[1][1],'image/jpeg','an opaque PNG scan may become a JPEG');
 assert.ok(shrinkSteps('image/png',true).some(([,type])=>type==='image/webp'));
});
