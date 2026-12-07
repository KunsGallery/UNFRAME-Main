import {test} from 'node:test';import assert from 'node:assert/strict';
import {environmentOptions} from '../js/virtual-environment.js';
import {defaultGallery,emptyArtwork,validateArtwork,validateGallery,layoutArtworks,artworkMount} from '../js/virtual-model.js';
test('gallery publication requires real saved works, valid settings and bounded editorial data',()=>{
 const gallery=defaultGallery({title:'전시',summary:''});assert.doesNotThrow(()=>validateGallery(gallery));
 assert.throws(()=>validateGallery({...gallery,published:true}),/한 점/);
 assert.throws(()=>validateGallery({...gallery,speed:99}),/설정/);
 assert.throws(()=>validateGallery({...gallery,wallColor:'url(javascript:)' }),/설정/);
});
test('artwork requires title, artist, image and sensible physical dimensions',()=>{
 const artwork={...emptyArtwork(),title:'작품',artist:'작가',image:{path:'virtualGalleries/ex/art/image.webp',url:'',alt:''}};
 assert.doesNotThrow(()=>validateArtwork(artwork));
 assert.throws(()=>validateArtwork({...artwork,widthCm:0}),/크기/);
 assert.throws(()=>validateArtwork({...artwork,image:{url:'',path:'',alt:''}}),/이미지/);
 assert.throws(()=>validateArtwork({...artwork,description:'a'.repeat(5001)}),/글자/);
});
test('real dimensions remain unchanged when works are reflowed onto two rows',()=>{
 const artwork={...emptyArtwork(),title:'작품',artist:'작가',widthCm:110,heightCm:110,order:0};
 const works=Array.from({length:8},(_,index)=>({...artwork,id:`art-${index}`,order:index}));
 const laid=layoutArtworks(works);
 assert.equal(laid.length,8);assert.equal(new Set(laid.map(art=>art.position[1])).size,2);
 for(const art of laid){assert.deepEqual(art.size,[1.1,1.1]);assert.ok(art.position[2]-art.size[0]/2>=-5);assert.ok(art.position[2]+art.size[0]/2<=5);}
 assert.deepEqual(layoutArtworks(works.reverse()).map(art=>art.id),laid.map(art=>art.id));
 const portrait=layoutArtworks([{...artwork,id:'portrait',widthCm:90,heightCm:160}])[0];
 assert.deepEqual(portrait.size,[.9,1.6]);
 assert.ok(Math.abs(layoutArtworks([artwork])[0].position[1]-1.55)<1e-9,'a single row hangs centred at 1.55 m');
 assert.ok(Math.abs(portrait.position[1]-1.55)<1e-9);
 const tall=layoutArtworks([{...artwork,id:'tall',widthCm:100,heightCm:300}])[0];
 assert.ok(tall.position[1]-1.5>=.3-1e-9,'tall works keep 30 cm off the floor');
 for(const art of laid)assert.ok(art.position[1]-art.size[1]/2>=.3-1e-9&&art.position[1]+art.size[1]/2<=3.9+1e-9,'stacked rows stay on the wall');
});
test('large works are rejected rather than silently shrunk; physical frame borders also consume wall space',()=>{
 const artwork={...emptyArtwork(),id:'art',title:'대형 작품',artist:'작가',widthCm:500,heightCm:300};
 assert.deepEqual(layoutArtworks([artwork])[0].size,[5,3]);
 assert.throws(()=>layoutArtworks([{...artwork,heightCm:500}]),/실제 크기/);
 assert.throws(()=>layoutArtworks([{...artwork,id:'one'},{...artwork,id:'two'}]),/모두 들어가지/);
 assert.doesNotThrow(()=>layoutArtworks([{...artwork,heightCm:360,frame:'canvas'}]));
 assert.throws(()=>layoutArtworks([{...artwork,heightCm:360,frame:'black'}]),/실제 크기/);
});
test('canvas adds thickness with no border, paper stays thin, and framed works retain their original surface dimensions',()=>{
 assert.equal(emptyArtwork().frame,'canvas');
 assert.deepEqual(artworkMount('canvas'),{framed:false,floater:false,gap:0,border:0,depth:.035});
 assert.deepEqual(artworkMount('none'),{framed:false,floater:false,gap:0,border:0,depth:.004});
 assert.deepEqual(artworkMount('black'),{framed:true,floater:false,gap:0,border:.05,depth:.035+.012});assert.deepEqual(artworkMount('floater-wood',2),{framed:true,floater:true,gap:.008,border:.04,depth:.02+.008});
});

test('optional finishes preserve legacy defaults and physical canvas dimensions',()=>{
 const base=defaultGallery({title:'전시',summary:''});
 for(const lighting of ['general','focused'])for(const ceiling of ['plain','luminous'])assert.doesNotThrow(()=>validateGallery({...base,lighting,ceiling,theme:'urethane'}));
 const legacy={...base};delete legacy.lighting;delete legacy.ceiling;assert.doesNotThrow(()=>validateGallery(legacy));
 for(const extra of [{lighting:'spot'},{ceiling:'glass'},{theme:'unknown'}])assert.throws(()=>validateGallery({...base,...extra}));
 const art={...emptyArtwork(),title:'작품',artist:'작가',image:{path:'virtualGalleries/ex/art/image.webp',url:'',alt:''},canvasThickness:5,canvasEdge:'image'};
 assert.doesNotThrow(()=>validateArtwork(art));assert.equal(artworkMount('canvas',5).depth,.05);assert.equal(artworkMount('black',5).depth,.062);assert.equal(artworkMount('wood',2).depth,.032);assert.deepEqual(layoutArtworks([art])[0].size,[.8,1]);
 for(const extra of [{canvasThickness:0},{canvasThickness:11},{canvasThickness:'5'},{canvasEdge:'unknown'}])assert.throws(()=>validateArtwork({...art,...extra}));
});

test('legacy environment uses general lighting and plain ceiling without replacing outdoor visibility',()=>{assert.deepEqual(environmentOptions({outdoor:true}),{lighting:'general',ceiling:'plain',outdoor:true});assert.equal(environmentOptions({outdoor:false}).outdoor,false);});
import {artworkFraming,createTour} from '../js/virtual-tour.js';

test('wall artwork fits both axes in a narrow tour viewport',()=>{
 const viewport={aspect:390/844,fov:60,verticalSpace:.56,preferredDistance:2};
 const portrait=artworkFraming({...viewport,width:1.22,height:1.22,depth:.08});
 assert.ok(portrait.distance>2);
 assert.equal(portrait.fov,60);
 const wide=artworkFraming({...viewport,width:5,height:1.5,depth:.08,maxDistance:6});
 assert.equal(wide.distance,6);
 const tangent=Math.tan(wide.fov*Math.PI/360);
 assert.ok(2*(wide.distance-.08)*tangent*viewport.aspect*.86>=5-1e-9);
 assert.ok(2*(wide.distance-.08)*tangent*viewport.verticalSpace>=1.5);
});
import {inputHint} from '../js/virtual-hud.js';
test('guided tour walks forward and back and ends after the last artwork',()=>{
 const tour=createTour(['a','b','c']);
 assert.equal(tour.current(),null);
 assert.deepEqual(tour.start(),{id:'a',index:1,total:3});
 assert.deepEqual(tour.prev(),{id:'a',index:1,total:3});
 assert.deepEqual(tour.next(),{id:'b',index:2,total:3});
 assert.deepEqual(tour.next(),{id:'c',index:3,total:3});
 assert.equal(tour.next(),null);assert.equal(tour.current(),null);
 tour.start();tour.stop();assert.equal(tour.current(),null);
 assert.equal(createTour([]).start(),null);
});
test('input hints match the device',()=>{
 assert.doesNotMatch(inputHint(true),/WASD/);assert.match(inputHint(true),/드래그|손가락/);
 assert.match(inputHint(false),/WASD/);
});
import {artFromHash,hashFor,wallViewpoint,WALL_VIEWS} from '../js/virtual-links.js';
test('artwork deep links resolve only known ids',()=>{
 assert.equal(hashFor('sample-1'),'#art-sample-1');
 assert.equal(artFromHash('#art-sample-1',['sample-0','sample-1']),'sample-1');
 assert.equal(artFromHash('#art-unknown',['sample-1']),null);
 assert.equal(artFromHash('',['sample-1']),null);
 assert.equal(artFromHash('#art-'+encodeURIComponent('작품 1'),['작품 1']),'작품 1');
});
test('wall shortcuts stand inside the room facing their wall',()=>{
 for(const room of Object.values(ROOMS))for(const wall of ['front','left','right']){
  const bounds=playerBounds(room),view=wallViewpoint(wall,room);
  assert.ok(view.position[0]>=bounds.minX&&view.position[0]<=bounds.maxX&&view.position[1]>=bounds.minZ&&view.position[1]<=bounds.maxZ,wall);
 }
 assert.equal(wallViewpoint('front',ROOMS.large).yaw,Math.PI/2);assert.equal(wallViewpoint('right',ROOMS.small).yaw,0);assert.equal(wallViewpoint('left').yaw,Math.PI);
 assert.deepEqual(Object.keys(WALL_VIEWS),['front','left','right']);
 assert.equal(wallViewpoint('ceiling'),null);
});
import {pickQuality,QUALITY,downgrade} from '../js/virtual-quality.js';
test('render quality follows device capacity and steps down once at a time',()=>{
 assert.equal(pickQuality({memory:2,cores:8,width:1440}),'low');
 assert.equal(pickQuality({memory:8,cores:8,width:1440}),'high');
 assert.equal(pickQuality({memory:4,cores:4,width:390}),'medium');
 assert.equal(pickQuality({memory:undefined,cores:undefined,width:1280}),'medium');
 assert.equal(pickQuality({memory:8,cores:2,width:1440}),'low');
 assert.equal(downgrade('high'),'medium');assert.equal(downgrade('medium'),'low');assert.equal(downgrade('low'),'low');
 assert.deepEqual(QUALITY.low,{pixelRatio:1,shadows:false,shadowSize:512,leaves:400});
 assert.equal(QUALITY.high.leaves,2600);assert.equal(QUALITY.medium.shadowSize,1024);
});
import {WALL_COLORS,wallColorOptions} from '../js/virtual-model.js';
test('wall colours come from a curated gallery palette, keeping legacy custom colours',()=>{
 assert.equal(Object.keys(WALL_COLORS).length,7);
 for(const hex of Object.keys(WALL_COLORS))assert.match(hex,/^#[0-9a-f]{6}$/);
 assert.equal(WALL_COLORS['#f6f4ee'],'웜 화이트');
 assert.deepEqual(Object.keys(wallColorOptions('#f6f4ee')),Object.keys(WALL_COLORS));
 const legacy=wallColorOptions('#123456');
 assert.equal(Object.keys(legacy).length,8);assert.match(legacy['#123456'],/기존 색상/);
});
test('artist intro is optional and limited to 600 characters',()=>{
 const gallery=defaultGallery({title:'전시',summary:''});
 assert.doesNotThrow(()=>validateGallery({...gallery,artistNote:'회화와 소리를 함께 다룹니다.'}));
 assert.throws(()=>validateGallery({...gallery,artistNote:'가'.repeat(601)}),/600/);
 assert.throws(()=>validateGallery({...gallery,artistNote:5}),/600/);
});
import {entryView,playerBounds} from '../js/virtual-links.js';
test('visitors enter about four metres from the front wall of any room size',()=>{
 for(const room of Object.values(ROOMS)){
  const view=entryView(room),bounds=playerBounds(room);
  assert.equal(view.yaw,Math.PI/2);
  assert.ok(Math.abs((view.position[0]-(-room.w/2))-4.2)<1e-9,room.id);
  assert.ok(view.position[0]>=bounds.minX&&view.position[0]<=bounds.maxX,room.id);
  assert.ok(bounds.maxX<room.w/2&&bounds.minZ>-room.d/2,room.id);
 }
 assert.deepEqual(playerBounds(ROOMS.large),{minX:-7,maxX:6.8,minZ:-6,maxZ:6});
});
import {introHTML} from '../js/virtual-intro.js';
test('entry info shows shared exhibition details and the artist intro, escaped',()=>{
 const exhibition={title:'Resonance',startDate:'2026-10-01',endDate:'2026-11-15',location:'UNFRAME 성수',summary:'빛과 소리의 공명.'};
 const html=introHTML({exhibition,settings:{artistName:'김하늘',artistNote:'<b>회화</b>와 소리를 다룹니다.'}});
 for(const part of ['Resonance','2026.10.01','UNFRAME 성수','빛과 소리의 공명.','김하늘','&lt;b&gt;회화'])assert.ok(html.includes(part),part);
 assert.doesNotMatch(html,/<b>회화/);
 const whole=introHTML({exhibition,settings:{}});
 assert.doesNotMatch(whole,/작가 소개/);
 assert.doesNotMatch(introHTML({exhibition:{title:'미리보기 전시'},settings:{artistName:'작가'}}),/undefined/);
});
import {previewOverrides,lookFromMessage,previewURL} from '../js/virtual-embed.js';
test('embedded preview accepts only valid unsaved space settings',()=>{
 assert.deepEqual(previewOverrides('?embed=1&theme=wood&wallColor=%232f3d35&lighting=focused&ceiling=plain'),{embed:true,settings:{theme:'wood',wallColor:'#2f3d35',lighting:'focused',ceiling:'plain'}});
 assert.deepEqual(previewOverrides('?embed=1&theme=neon&wallColor=red&lighting=x'),{embed:true,settings:{}});
 assert.deepEqual(previewOverrides(''),{embed:false,settings:{}});
 assert.equal(previewURL('AbCdEfGhIjKlMnOpQrStUv',{theme:'wood',wallColor:'#2f3d35',lighting:'general',ceiling:'luminous',artistNote:'x'}),'/virtual-gallery/submission/AbCdEfGhIjKlMnOpQrStUv?embed=1&theme=wood&wallColor=%232f3d35&lighting=general&ceiling=luminous');
});
test('live look messages carry only floor and wall colour',()=>{
 assert.deepEqual(lookFromMessage({type:'unframe-look',theme:'black',wallColor:'#3a3c3b',lighting:'focused'}),{theme:'black',wallColor:'#3a3c3b'});
 assert.equal(lookFromMessage({type:'other',theme:'black',wallColor:'#3a3c3b'}),null);
 assert.equal(lookFromMessage({type:'unframe-look',theme:'black',wallColor:'javascript:alert(1)'}),null);
 assert.equal(lookFromMessage(null),null);
});
import {readFileSync} from 'node:fs';
test('embedded preview hides the entry window before any module runs',()=>{
 const html=readFileSync(new URL('../virtual-gallery.html',import.meta.url),'utf8');
 const head=html.slice(0,html.indexOf('</head>'));
 assert.match(head,/<script>[^<]*embed=1[^<]*classList\.add\('embed-preview'\)[^<]*<\/script>/);
 const css=readFileSync(new URL('../assets/virtual-gallery.css',import.meta.url),'utf8');
 assert.match(css,/\.embed-preview #start-overlay/);
});
import {ROOMS,roomOf,SHAPES,SALE_STATUS} from '../js/virtual-model.js';
test('room sizes: large keeps today\'s geometry, smaller rooms shrink walls and placement',()=>{
 assert.deepEqual(Object.keys(ROOMS),['small','medium','large']);
 assert.equal(roomOf({}).id,'large');assert.equal(roomOf({roomSize:'small'}).id,'small');
 const large=ROOMS.large,small=ROOMS.small;
 assert.deepEqual([large.w,large.d,large.wall],[16,14,10]);
 assert.deepEqual([small.w,small.d,small.wall],[10,8,6]);
 const art={...emptyArtwork(),id:'a',title:'작품',artist:'작가',widthCm:100,heightCm:100,order:0,image:{url:'x',path:'',alt:''}};
 assert.equal(layoutArtworks([art])[0].position[0],-7.997);
 assert.equal(layoutArtworks([art],'small')[0].position[0],-4.997);
 assert.equal(layoutArtworks([{...art,wall:'right'}],'medium')[0].position[2],-5.497);
 assert.throws(()=>layoutArtworks([{...art,widthCm:700}],'small'),/600cm/);
 assert.doesNotThrow(()=>layoutArtworks([{...art,widthCm:700}],'large'));
 assert.throws(()=>validateGallery({...defaultGallery({title:'t',summary:''}),published:true,roomSize:'small'},[{...art,widthCm:700}]),/600cm/);
 assert.throws(()=>validateGallery({...defaultGallery({title:'t',summary:''}),roomSize:'huge'}),/설정/);
 assert.equal(defaultGallery({title:'t',summary:''}).roomSize,'medium');
});
test('artwork shapes and sale status validate their combinations',()=>{
 assert.deepEqual(Object.keys(SHAPES),['rect','circle','free']);
 assert.deepEqual(Object.keys(SALE_STATUS),['available','reserved','sold','nfs']);
 assert.match(SALE_STATUS.nfs,/Not for Sale/);
 const art={...emptyArtwork(),title:'작품',artist:'작가',image:{path:'virtualGalleries/ex/art/image.webp',url:'',alt:''}};
 assert.equal(emptyArtwork().shape,'rect');assert.equal(emptyArtwork().saleStatus,'available');
 assert.doesNotThrow(()=>validateArtwork({...art,shape:'circle',widthCm:60,heightCm:60,frame:'canvas'}));
 assert.throws(()=>validateArtwork({...art,shape:'circle',widthCm:60,heightCm:80}),/지름/);
 assert.throws(()=>validateArtwork({...art,shape:'circle',widthCm:60,heightCm:60,frame:'black'}),/원형/);
 assert.doesNotThrow(()=>validateArtwork({...art,shape:'free',frame:'none'}));
 assert.throws(()=>validateArtwork({...art,shape:'free',frame:'canvas'}),/자유형/);
 assert.throws(()=>validateArtwork({...art,shape:'star'}),/형태/);
 assert.throws(()=>validateArtwork({...art,saleStatus:'gone'}),/판매/);
 const legacy={...art};delete legacy.shape;delete legacy.saleStatus;assert.doesNotThrow(()=>validateArtwork(legacy));
});
test('embedded preview carries the room size',()=>{
 assert.equal(previewOverrides('?embed=1&roomSize=small').settings.roomSize,'small');
 assert.equal(previewOverrides('?embed=1&roomSize=huge').settings.roomSize,undefined);
 assert.match(previewURL('AbCdEfGhIjKlMnOpQrStUv',{roomSize:'medium'}),/roomSize=medium/);
});
import {saleBadge} from '../js/virtual-model.js';
test('sale badges: red dot for sold, blue for reserved, text for not for sale',()=>{
 assert.deepEqual(saleBadge('sold'),{label:'판매 완료',color:'#c8202a',dot:true});
 assert.deepEqual(saleBadge('reserved'),{label:'예약 중',color:'#004aad',dot:true});
 assert.deepEqual(saleBadge('nfs'),{label:'Not for Sale',color:'#5a625f',dot:false});
 assert.equal(saleBadge('available'),null);assert.equal(saleBadge(undefined),null);
});
import {normalizeShape} from '../js/artwork-form.js';
test('shape choice normalises size and mount before saving',()=>{
 assert.deepEqual(normalizeShape({shape:'circle',widthCm:60,heightCm:90,frame:'black'}),{shape:'circle',widthCm:60,heightCm:60,frame:'canvas'});
 assert.deepEqual(normalizeShape({shape:'circle',widthCm:60,heightCm:90,frame:'none'}),{shape:'circle',widthCm:60,heightCm:60,frame:'none'});
 assert.deepEqual(normalizeShape({shape:'free',widthCm:60,heightCm:90,frame:'canvas'}),{shape:'free',widthCm:60,heightCm:90,frame:'none'});
 assert.deepEqual(normalizeShape({shape:'rect',widthCm:60,heightCm:90,frame:'wood'}),{shape:'rect',widthCm:60,heightCm:90,frame:'wood'});
});
import {normalizeKind,spotOptions} from '../js/artwork-form.js';
test('object entries keep wall fields valid and use whole-number settings',()=>{
 const out=normalizeKind({kind:'object',wall:'left',frame:'black',shape:'circle',depthCm:'50',copies:'3',yaw:'45.6',plinth:'low',widthCm:60,heightCm:120});
 assert.deepEqual([out.wall,out.frame,out.shape,out.depthCm,out.copies,out.yaw],['front','none','rect',50,3,46]);
 const flat=normalizeKind({kind:'flat',wall:'left',frame:'black',depthCm:50,spot:'center',model:{path:'x'}});
 assert.equal(flat.wall,'left');assert.equal('spot' in flat,false);assert.equal('model' in flat,false);assert.equal('depthCm' in flat,false);
});
test('spot choices follow the room size',()=>{
 assert.deepEqual(Object.keys(spotOptions('small')),['corner-front-left','corner-front-right','center']);
 assert.equal(Object.keys(spotOptions('large')).length,6);
 assert.match(spotOptions('medium').center,/중앙/);
});

test('optional English gallery and artwork fields are bounded',async()=>{
 const {validateGallery,validateArtwork,defaultGallery,emptyArtwork}=await import('../js/virtual-model.js');
 const gallery={...defaultGallery({title:'t',summary:''}),titleEn:'Room',subtitleEn:'',artistNoteEn:'Note'};
 assert.doesNotThrow(()=>validateGallery(gallery));
 for(const [field,max] of Object.entries({titleEn:200,subtitleEn:1000,artistNoteEn:600}))assert.throws(()=>validateGallery({...gallery,[field]:'x'.repeat(max+1)}),/영문/,field);
 const art={...emptyArtwork(),title:'a',artist:'b',image:{url:'x',path:'',alt:''},descriptionEn:'About',mediumEn:'Oil'};
 assert.doesNotThrow(()=>validateArtwork(art));
 assert.throws(()=>validateArtwork({...art,descriptionEn:'x'.repeat(5001)}),/영문/);
 assert.throws(()=>validateArtwork({...art,mediumEn:'x'.repeat(501)}),/영문/);
});
test('dark museum lighting is a valid choice with charcoal and black floor defaults',async()=>{
 const {LIGHTING,MUSEUM_DEFAULTS}=await import('../js/virtual-model.js');
 const base=defaultGallery({title:'전시',summary:''});
 assert.equal(LIGHTING.museum,'다크 뮤지엄');
 assert.doesNotThrow(()=>validateGallery({...base,lighting:'museum'}));
 assert.throws(()=>validateGallery({...base,lighting:'dim'}),/조명/);
 assert.deepEqual(MUSEUM_DEFAULTS,{wallColor:'#3a3c3b',theme:'black',ceiling:'plain'});
 assert.equal(environmentOptions({lighting:'museum',ceiling:'luminous'}).ceiling,'plain');
});
test('dark museum preset: dim room, warm narrow spots and floor light pools; other presets unchanged',async()=>{
 const {lightingPreset}=await import('../js/virtual-environment.js');
 const museum=lightingPreset('museum',true),general=lightingPreset('general',true),focused=lightingPreset('focused',false);
 assert.ok(museum.ambient<=.06&&museum.hemisphere<=.05&&museum.sun<=.1,'room is dark');
 assert.equal(museum.wallSpot.color,0xffd9a8);assert.ok(museum.wallSpot.angle<general.wallSpot.angle);assert.ok(museum.objectSpot.intensity>general.objectSpot.intensity);
 assert.equal(museum.pool,true);assert.equal(general.pool,false);
 assert.deepEqual([general.ambient,general.sun,general.wallSpot.intensity,general.objectSpot.intensity],[.6,1.2,.75,.8]);
 assert.deepEqual([focused.ambient,focused.sun,focused.wallSpot.intensity,focused.objectSpot.intensity],[.24,.2,1.5,1.6]);
});

test('a swept moulding meets in exact mitres and never reaches past its outer edge',async()=>{
 const {mouldingProfile,sweptMoulding}=await import('../js/virtual-frame.js');
 const THREE=await fakeThree();
 const border=.025,depth=.047,profile=mouldingProfile(border,depth,{r:.0025,R:.005});
 assert.deepEqual(profile[0],[0,0]);assert.deepEqual(profile.at(-1),[border,0]);
 for(const [d,z] of profile){assert.ok(d>=-1e-9&&d<=border+1e-9);assert.ok(z>=-1e-9&&z<=depth+1e-9);}
 const geometry=sweptMoulding(THREE,.8,1,profile),p=geometry.attributes.position.array;
 let maxX=0,maxY=0;for(let i=0;i<p.length;i+=3){maxX=Math.max(maxX,Math.abs(p[i]));maxY=Math.max(maxY,Math.abs(p[i+1]));}
 assert.ok(Math.abs(maxX-(.4+border))<1e-6&&Math.abs(maxY-(.5+border))<1e-6);
 // Every vertex lies on a mitre line or along a side: at a corner, |x|-w/2 equals |y|-h/2.
 for(let i=0;i<p.length;i+=6){const dx=Math.abs(p[i])-.4,dy=Math.abs(p[i+1])-.5;assert.ok(Math.abs(dx-dy)<1e-6);}
});

test('every frame has a finish, a preview and a note',async()=>{
 const {FRAME_FINISH,grainAt}=await import('../js/virtual-frame.js');
 const {frameSwatch,FRAME_NOTES}=await import('../js/frame-picker.js');
 const {FRAMES,FRAMED}=await import('../js/virtual-model.js');
 for(const frame of FRAMED.filter(frame=>frame!=='classic-gold'))assert.ok(FRAME_FINISH[frame],frame);
 for(const frame of Object.keys(FRAMES)){assert.match(frameSwatch(frame),/^<svg/);assert.ok(FRAME_NOTES[frame],frame);}
 for(const [x,y] of [[0,0],[300,17],[1023,255]]){const value=grainAt(FRAME_FINISH.wood,x,y);assert.ok(value>=0&&value<=1);}
});

test('paper mounts size the mat and frame round the sheet',()=>{
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
 near(artworkMount('paper-black',3.5,'wide').border,2*(.1+.018));
 near(artworkMount('paper-oak',3.5,'none').border,.036);
 near(artworkMount('paper-float',3.5,'none').mat,.03);
 near(artworkMount('acrylic',3.5,'narrow').mat,.04);
 near(artworkMount('acrylic',3.5,'narrow').border,.08);
 assert.equal(artworkMount('paper-black',3.5).mat,.07);
 const art={...emptyArtwork(),title:'종이',artist:'작가',frame:'paper-float',mat:'wide',image:{url:'/assets/a.webp',path:'',alt:''}};
 assert.doesNotThrow(()=>validateArtwork(art));
 assert.throws(()=>validateArtwork({...art,mat:'huge'}));
 const [placed]=layoutArtworks([{...art,widthCm:40,heightCm:50}]);
 assert.ok(placed.position);
});

// A stand-in for the bits of three.js the frame geometry uses, so it can be checked without WebGL.
async function fakeThree(){
 class Attribute{constructor(array,size){this.array=Float32Array.from(array);this.itemSize=size;}}
 class BufferGeometry{constructor(){this.attributes={};}setAttribute(name,value){this.attributes[name]=value;}setIndex(index){this.index=index;}computeVertexNormals(){}}
 return {BufferGeometry,Float32BufferAttribute:Attribute};
}

test('classic frame edges fill each side with whole copies',async()=>{
 const {edgeRun}=await import('../js/virtual-frame.js');
 const run=edgeRun(1.2,.5238);
 assert.equal(run.length,2);
 assert.ok(Math.abs(run[0][0]+.3)<1e-9&&Math.abs(run[1][0]-.3)<1e-9);
 assert.ok(run.every(([,stretch])=>Math.abs(stretch-.6/.5238)<1e-9));
 assert.equal(edgeRun(.2,.5238).length,1);
 assert.equal(artworkMount('classic-gold',3.5).border,.0792);
});

import {shadowShape,titleSpot,wrapText,mountHeight,TRACK_OUT} from '../js/virtual-details.js';
test('works cast a soft shadow that drops further and softens the deeper they stand off the wall',()=>{
 const slim=shadowShape(.004),deep=shadowShape(.06);
 assert.ok(deep.offset>slim.offset&&deep.blur>slim.blur);
 assert.ok(shadowShape(.04,true).strength>shadowShape(.04).strength,'the dark museum keeps shadows visible inside the light pools');
});
test('the title goes on the free wall by the entrance, clear of the hanging area',()=>{
 for(const room of Object.values(ROOMS)){
  const spot=titleSpot(room);
  assert.ok(spot,room.id);
  assert.ok(spot.x-spot.width/2>=room.wall/2,'clear of the works');
  assert.ok(spot.x+spot.width/2<=room.w/2-.3,'clear of the window corner');
  assert.ok(spot.z<0&&Math.abs(spot.z+room.d/2)<.01,'on the right-hand wall');
 }
 assert.equal(titleSpot({w:6,d:6,wall:5}),null,'no lettering when the works fill the wall');
});
test('title lines break between words and only split a word that is too long alone',()=>{
 const measure=text=>text.length;
 assert.deepEqual(wrapText(measure,'빛과 소리의 공간을 걷다',8),['빛과 소리의','공간을 걷다']);
 assert.deepEqual(wrapText(measure,'Resonance',4),['Reso','nanc','e']);
});
test('track fixtures hang from the ceiling, or from a beam where the track runs into one',()=>{
 const beams=[{x:-2.5,z:0,w:.35,d:8,bottom:3.75}];
 assert.equal(mountHeight(-5+TRACK_OUT,1,beams),3.75);
 assert.equal(mountHeight(0,1,beams),4.2);
});
import {titleLines} from '../js/virtual-details.js';
import {arrivalView} from '../js/virtual-links.js';
test('the title wall puts the artist (with the English name) on its own line above the exhibition title',()=>{
 assert.deepEqual(titleLines({title:'강로사 · All I Want For Christmas Is Art',artistName:'강로사',artistNameEn:'Kang Rosa'}),{name:'강로사 (Kang Rosa)',title:'All I Want For Christmas Is Art'});
 assert.deepEqual(titleLines({title:'All I Want For Christmas Is Art',artistName:'강로사'}),{name:'강로사',title:'All I Want For Christmas Is Art'});
 assert.deepEqual(titleLines({title:'Resonance'}),{name:'',title:'Resonance'},'whole-exhibition galleries show the title alone');
});
test('visitors arrive in the window corner with the title wall at the right edge of the screen',()=>{
 for(const room of Object.values(ROOMS))for(const aspect of [16/9,4/3,9/19.5]){
  const {position:[x,z],yaw}=arrivalView(room,aspect,50),b=playerBounds(room),spot=titleSpot(room);
  assert.ok(x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ,room.id);
  assert.ok(x>room.w/2-2.5&&z>room.d/2-2.5,'by the window line, against the left wall');
  // Screen x (−1 left … 1 right) of the title wall's two ends, seen from the arrival point.
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw),rx=-fz,rz=fx,tan=Math.tan(Math.atan(Math.tan(25*Math.PI/180)*aspect));
  const screen=px=>{const dx=px-x,dz=spot.z-z,ahead=dx*fx+dz*fz,side=dx*rx+dz*rz;assert.ok(ahead>0,'in front');return side/ahead/tan;};
  const left=screen(spot.x-spot.width/2),right=screen(spot.x+spot.width/2);
  assert.ok(Math.abs(right-.82)<1e-9,`${room.id} ${aspect}: right end at ${right}`);assert.ok(left<right&&(aspect<1||left>0),`${room.id} ${aspect}: left end at ${left}`);
  assert.ok(fx<0&&fz<0,'looking diagonally into the room, away from the window');
 }
});
import {buttonAt} from '../js/virtual-details.js';
import {spreads,spreadOf} from '../js/pdf-flipbook.js';
test('title wall buttons are found by the uv of a hit',()=>{
 const buttons=[{id:'cv',u0:.03,u1:.1,v0:.2,v1:.28},{id:'checklist',u0:.12,u1:.25,v0:.2,v1:.28}];
 assert.equal(buttonAt(buttons,{x:.05,y:.24})?.id,'cv');
 assert.equal(buttonAt(buttons,{x:.2,y:.21})?.id,'checklist');
 assert.equal(buttonAt(buttons,{x:.11,y:.24}),null);
 assert.equal(buttonAt(buttons,{x:.05,y:.5}),null);
 assert.equal(buttonAt(undefined,{x:.05,y:.24}),null);
 assert.equal(buttonAt(buttons,undefined),null);
});
test('flipbook pairs pages on wide screens and keeps the page when switching',()=>{
 assert.deepEqual(spreads(5,true),[[1,2],[3,4],[5]]);
 assert.deepEqual(spreads(3,false),[[1],[2],[3]]);
 assert.deepEqual(spreads(1,true),[[1]]);
 assert.equal(spreadOf(spreads(5,true),4),1);
 assert.equal(spreadOf(spreads(5,false),4),3);
 assert.equal(spreadOf(spreads(5,true),99),0);
});
test('gallery CV and checklist must be PDFs stored under the gallery or demo data URLs',()=>{
 const gallery=defaultGallery({title:'전시',summary:''}),id='0b6f3a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
 assert.doesNotThrow(()=>validateGallery({...gallery,cv:{path:`virtualGalleries/ex1/docs/${id}.pdf`,name:'cv.pdf'}}));
 assert.doesNotThrow(()=>validateGallery({...gallery,checklist:{url:'data:application/pdf;base64,JVBERi0=',name:'list.pdf'}}));
 assert.throws(()=>validateGallery({...gallery,cv:{path:`virtualGalleries/ex1/docs/${id}.png`,name:'cv.png'}}),/PDF/);
 assert.throws(()=>validateGallery({...gallery,cv:{url:'https://example.com/cv.pdf',name:'cv.pdf'}}),/PDF/);
 assert.throws(()=>validateGallery({...gallery,checklist:'cv.pdf'}),/PDF/);
});
