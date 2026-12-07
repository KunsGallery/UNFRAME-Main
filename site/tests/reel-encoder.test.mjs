import {test} from 'node:test';
import assert from 'node:assert/strict';
import {frameCount,frameTime,audioBlocks,videoBitrate,videoCodecs,keyframeEvery,REEL_FPS,REEL_RATES} from '../js/reel-encoder.js';
test('a 30 second reel is exactly 900 frames at evenly spaced times',()=>{
 assert.equal(REEL_FPS,30);assert.equal(frameCount(30),900);assert.equal(frameCount(45.2),1356);assert.equal(frameCount(0),1);
 assert.equal(frameTime(0),0);assert.equal(frameTime(899),899/30);assert.ok(frameTime(899)<30);
});
test('audio is split into encoder blocks that cover every sample once',()=>{
 const blocks=audioBlocks(48000*30+500);
 assert.equal(blocks[0].offset,0);assert.equal(blocks.at(-1).size,(48000*30+500)%1024||1024);
 let next=0;for(const {offset,size} of blocks){assert.equal(offset,next);assert.ok(size>0&&size<=1024);next+=size;}
 assert.equal(next,48000*30+500);assert.deepEqual(audioBlocks(0),[]);
});
test('1080p gets a higher bitrate than 720p',()=>{
 assert.ok(videoBitrate(1080,1920)>videoBitrate(720,1280));assert.equal(videoBitrate(1920,1080),videoBitrate(1080,1920));
});
test('60 frames a second: twice the frames, an H.264 level that covers 1080p60 and more bits',()=>{
 assert.deepEqual(REEL_RATES,[30,60]);assert.equal(frameCount(30,60),1800);assert.equal(frameTime(1799,60),1799/60);
 assert.ok(videoCodecs(30).every(codec=>codec.endsWith('28')));assert.ok(videoCodecs(60).every(codec=>codec.endsWith('2a')));
 assert.equal(videoCodecs(60)[0],'avc1.64002a');assert.equal(keyframeEvery(30),60);assert.equal(keyframeEvery(60),120);
 assert.ok(videoBitrate(1080,1920,60)>videoBitrate(1080,1920,30));
});
