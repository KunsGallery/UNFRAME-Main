import {test} from 'node:test';
import assert from 'node:assert/strict';
import {galleryTargets,exhibitionTargets} from '../js/media-labels.js';
test('a gallery tags its entrance, documents, images and models with the artist and work',()=>{
 const items=galleryTargets({settings:{artistName:'강로사',title:'All I Want',previewImage:{path:'virtualGalleries/g/preview/p.jpeg'},cv:{path:'virtualGalleries/g/docs/c.pdf',name:'cv.pdf'}},artworks:[{title:'Off Beat',image:{path:'virtualGalleries/g/a/i.png'},model:{path:'virtualGalleries/g/a/m.glb',name:'off.glb'}},{title:'Demo',image:{path:'',url:'data:image/png;base64,'}}]},{exhibition:'All I Want For Christmas Is Art'});
 const base={artist:'강로사',exhibition:'All I Want For Christmas Is Art'};
 assert.deepEqual(items,[
  {path:'virtualGalleries/g/preview/p.jpeg',label:{...base,title:'gallery entrance'}},
  {path:'virtualGalleries/g/docs/c.pdf',label:{...base,title:'CV',file:'cv.pdf'}},
  {path:'virtualGalleries/g/a/i.png',label:{...base,title:'Off Beat'}},
  {path:'virtualGalleries/g/a/m.glb',label:{...base,title:'Off Beat',file:'off.glb'}},
 ]);
 assert.equal(galleryTargets({settings:{},artworks:[]},{artist:'김하늘'}).length,0);
});
test('an exhibition tags its cover and photos with its title',()=>{
 assert.deepEqual(exhibitionTargets({title:'겨울',cover:{path:'exhibitions/e/c.png'},gallery:[{path:'exhibitions/e/1.png'},{path:''}]}),[{path:'exhibitions/e/c.png',label:{exhibition:'겨울'}},{path:'exhibitions/e/1.png',label:{exhibition:'겨울'}}]);
});
