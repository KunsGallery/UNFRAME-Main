import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wallCounts,openWall,wallLabels,WALL_LIMIT} from '../js/virtual-model.js';
// 정보람's gallery on 2026-12-09: eight flat works on the front wall, one on the right.
const gallery=[...Array.from({length:8},(_,i)=>({id:`f${i}`,wall:'front',kind:'flat'})),{id:'r0',wall:'right',kind:'flat'},{id:'o0',wall:'front',kind:'object'}];
test('a full front wall sends a new work to the next wall with room',()=>{
 assert.deepEqual(wallCounts(gallery),{front:8,right:1,left:0});
 assert.equal(openWall(gallery),'right');
 assert.equal(openWall(gallery.slice(0,7)),'front');
 assert.equal(openWall(gallery,'f0'),'front','a work already on the wall keeps its place');
 const full=['front','right','left'].flatMap(wall=>Array.from({length:WALL_LIMIT},(_,i)=>({id:wall+i,wall,kind:'flat'})));
 assert.equal(openWall(full),'front');
});
test('wall choices show how full each wall is',()=>{
 assert.deepEqual(wallLabels(gallery),{front:'전면 벽 · 8/8 가득 참',right:'우측 벽 · 1/8',left:'좌측 벽 · 0/8'});
 assert.equal(wallLabels(gallery,'f3').front,'전면 벽 · 7/8');
});
