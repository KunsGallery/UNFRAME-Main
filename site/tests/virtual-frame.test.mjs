import test from 'node:test';
import assert from 'node:assert/strict';
import {paperGlareWindow} from '../js/virtual-frame.js';
import {artworkMount} from '../js/virtual-model.js';

test('paper frame reflections have a clear artwork aperture even off-axis',()=>{
 const w=.1324,h=.1832;
 for(const frame of ['paper-black','paper-oak']){
  const {mat,moulding,depth}=artworkMount(frame,3.5,'medium');
  const glassZ=depth-.004,sheetZ=depth-.0115;
  const window=paperGlareWindow(w+2*mat-2*moulding+.004,h+2*mat-2*moulding+.004,w,h,glassZ-sheetZ);
  assert.ok(window);
  const offset=(glassZ-sheetZ)*Math.tan(Math.PI/3);
  assert.ok(window.innerW>=w+2*offset&&window.innerH>=h+2*offset);
  assert.ok(window.innerW<window.width&&window.innerH<window.height);
 }
});

test('paper mounts without room for an oversized clear aperture omit the glare plane',()=>{
 assert.equal(paperGlareWindow(.1324,.1832,.1324,.1832,.004),null);
 assert.equal(paperGlareWindow(.15,.21,.1324,.1832,.02),null);
});
