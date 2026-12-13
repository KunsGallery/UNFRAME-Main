import {refreshRate} from './price.js';
import {openShareCard} from './share-card.js';
import {openReelStudio} from './virtual-reel.js';
import {demo,listExhibitions,getExhibition,resolveImage,session,isStaff,uploadImage,removeImage} from './store.js';
import {getVirtualGallery,listVirtualGalleries,saveGalleryPreview} from './virtual-store.js';
import {submissionPreview,saveSubmissionPreview} from './submission-store.js';
import {artFromHash,hashFor} from './virtual-links.js';
import {introHTML} from './virtual-intro.js';
import {previewOverrides,lookFromMessage} from './virtual-embed.js';
import {galleryExhibitionId,GALLERY_DOCS} from './virtual-model.js';

// The artist's CV or checklist as a flipbook. Stored PDFs come through the media worker like images
// (a blob URL); demo galleries keep them as data URLs.
let openingDocument=false;
async function openGalleryDocument(settings,id){
 const doc=settings[id];if(!doc||openingDocument)return;
 openingDocument=true;
 try{
  const [{openFlipbook},file]=await Promise.all([import('./pdf-flipbook.js'),resolveImage(doc)]);
  const who=settings.artistName||settings.title||'UNFRAME';
  const dialog=await openFlipbook({url:file.url,title:`${who} · ${GALLERY_DOCS[id]}`,fileName:doc.name||`${who}-${id}.pdf`});
  if(file.url!==doc.url&&file.url?.startsWith('blob:'))dialog.addEventListener('close',()=>URL.revokeObjectURL(file.url));
 }catch(error){alert(error.message||t('vg.docFailed'));}
 finally{openingDocument=false;}
}
import {escapeHTML as e,dateRange,sortExhibitions} from './model.js';
import {t,localized,localHref} from './i18n.js';
import {localizedExhibition} from './exhibition-view.js';
import {mountLanguageSwitch} from './language-switch.js';
// English pages show the optional …En copies of gallery and artwork text.
const localizedSettings=settings=>({...settings,title:localized(settings,'title'),subtitle:localized(settings,'subtitle'),artistNote:localized(settings,'artistNote')});
import {localizedWork,openArtworkDetails,closeArtworkDetails,workShareCard,galleryShareCard,wallShareScenes,worksListHTML,showModalImage,loadArtworkImage} from './virtual-gallery-view.js';
const $=selector=>document.querySelector(selector);
let room;
async function index(){
 document.body.className='virtual-index-body';document.body.innerHTML=`<main class="virtual-index"><div class="virtual-index-top"><a href="${localHref('/')}">UNFRAME</a><div data-lang-switch></div></div><h1>Virtual Galleries.</h1><p>${t('vg.indexIntro')}</p><div class="virtual-index-list" id="gallery-index">${t('vg.loading')}</div><p><a href="${localHref('/exhibition')}">${t('list.showAll')}</a></p></main>`;mountLanguageSwitch();
 const exhibits=sortExhibitions(await listExhibitions()).map(localizedExhibition);
 const results=await Promise.allSettled(exhibits.map(async exhibition=>({exhibition,galleries:await listVirtualGalleries(exhibition.id)})));
 const publicItems=results.filter(result=>result.status==='fulfilled').flatMap(result=>result.value.galleries.map(gallery=>({exhibition:result.value.exhibition,gallery})));
 const failed=results.some(result=>result.status==='rejected');
 $('#gallery-index').innerHTML=publicItems.length?publicItems.map(({exhibition,gallery})=>`<a href="${localHref(`/virtual-gallery/${encodeURIComponent(gallery.id)}`)}"><h2>${e(gallery.settings.artistName||localized(gallery.settings,'title'))}</h2><p>${gallery.settings.artistName?t('vg.artistGallery'):t('ex.wholeGallery')} · ${e(exhibition.title)}</p><p>${e(dateRange(exhibition))}</p><p>${e(localized(gallery.settings,'subtitle'))}</p></a>`).join(''):failed?`<p>${t('ex.galleriesFailed')}</p>`:`<p>${t('vg.none')}</p>`;
 if(failed&&publicItems.length)$('#gallery-index').insertAdjacentHTML('beforeend',`<p>${t('vg.someFailed')}</p>`);
 const cards=$('#gallery-index').querySelectorAll('a'),covers=new Map();
 const thumbnail=source=>source?resolveImage(source).catch(()=>null):null;
 await Promise.allSettled(publicItems.map(async ({exhibition,gallery},index)=>{
  let image=await thumbnail(gallery.settings.previewImage);
  if(!image?.url&&gallery.settings.artistName){
   const room=await getVirtualGallery(gallery.id,{artworkLimit:1}).catch(()=>null);
   image=await thumbnail(room?.artworks[0]?.image);
  }
  if(!image?.url){
   if(!covers.has(exhibition.id))covers.set(exhibition.id,thumbnail(exhibition.cover));
   image=await covers.get(exhibition.id);
  }
  if(!image?.url)return;
  const img=document.createElement('img');img.src=image.url;img.alt=image.alt||'';img.loading='lazy';
  cards[index].prepend(img);
 }));
}
// Let the room's base textures settle before entering. Artwork images load independently.
function watchLoading(){
 const manager=window.THREE?.DefaultLoadingManager,progress=$('#start-progress'),button=$('#enter-gallery-btn');
 let ready=false;const finish=()=>{if(ready)return;ready=true;progress.textContent='';button.disabled=false;const capture=$('#capture-entry');if(capture)capture.disabled=false;};
 if(!manager)return finish();
 manager.onProgress=(url,loaded,total)=>{if(!ready)progress.textContent=t('vg.progress',{loaded:Math.min(loaded,total),total});};
 manager.onLoad=finish;setTimeout(finish,10000);
}
// #art-{id} opens in front of that work; the detail dialog joins history so Back closes it.
function bindArtworkLinks(close){
 const dialog=$('#art-modal');let fromHistory=false;
 document.addEventListener('unframe-artwork-open',event=>{const hash=hashFor(event.detail.id);if(location.hash!==hash)history.pushState({virtualArt:event.detail.id},'',hash);});
 // The room announces closes synchronously; dialog 'close' events can be deferred in background tabs.
 document.addEventListener('unframe-artwork-close',()=>{
  if(fromHistory){fromHistory=false;return;}
  if(history.state?.virtualArt)history.back();
  else if(location.hash.startsWith('#art-'))history.replaceState(history.state,'',location.pathname+location.search);
 });
 addEventListener('popstate',()=>{if(dialog.open){fromHistory=true;close();}});
}
// Tap or click toggles a 2x view of the detail image; moving the pointer pans it.
function bindImageZoom(){
 const image=$('#modal-img'),wrap=image.parentElement;let zoomed=false;
 const pan=event=>{if(!zoomed)return;const box=wrap.getBoundingClientRect();image.style.transformOrigin=`${((event.clientX-box.left)/box.width*100).toFixed(1)}% ${((event.clientY-box.top)/box.height*100).toFixed(1)}%`;};
 const set=value=>{zoomed=value;image.classList.toggle('is-zoomed',value);image.setAttribute('aria-label',value?t('vg.zoomOut'):t('vg.zoomIn'));};
 image.tabIndex=0;image.setAttribute('role','button');set(false);
 image.addEventListener('click',event=>{set(!zoomed);pan(event);});
 image.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();set(!zoomed);}});
 wrap.addEventListener('pointermove',pan);
 document.addEventListener('unframe-artwork-open',()=>set(false));
}
// Wall captures are temporary: the share card uses local data URLs and never uploads them.
async function shareWallScenes(room){
 if(!room?.captureWall)return [];
 return wallShareScenes(wall=>room.captureWall(wall),blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);}));
}
function bindWorkViewing(artworks,settings,onImageChange){
 const works=$('#works-dialog'),detail=$('#art-modal'),image=$('#modal-img'),retry=$('#retry-art-image');
 const feedback=$('#modal-image-feedback'),status=$('#modal-image-status'),back=$('#modal-back-btn');
 const byId=new Map(artworks.map(art=>[art.id,art]));
 let returnWork,worksOpener,currentArt;
 $('#works-list').innerHTML=artworks.length?worksListHTML(artworks):`<p>${t('vg.noWorks')}</p>`;
 const buttons=new Map([...works.querySelectorAll('[data-art]')].map(button=>[button.dataset.art,button]));
 const openWorks=opener=>{worksOpener=opener;works.showModal();};
 $('#start-works-btn').onclick=()=>openWorks($('#start-works-btn'));
 $('#btn-list').onclick=()=>openWorks($('#btn-menu'));
 $('#works-close').onclick=()=>works.close();
 works.addEventListener('close',()=>{if(!returnWork)worksOpener?.focus();});
 for(const [id,button] of buttons){
  button.onclick=()=>{
   returnWork=button;
   works.close();
   openArtworkDetails(byId.get(id),settings);
  };
 }
 detail.addEventListener('close',()=>{
  currentArt=null;
  if(!returnWork)return;
  const button=returnWork;
  returnWork=null;
  works.showModal();
  button.focus();
 });
 function renderDetailImage(art){
  const {url,state}=art.image;
  image.hidden=!url;
  feedback.hidden=!!url;
  if(state==='error')retry.hidden=false;
  retry.disabled=state==='loading';
  if(url){
   image.alt=art.image.alt||art.title;
   showModalImage(image,url);
   retry.hidden=true;
  }else status.textContent=t(state==='error'?'vg.imageUnavailable':'vg.loadingImage');
 }
 document.addEventListener('unframe-artwork-open',event=>{
  currentArt=byId.get(event.detail.id);
  retry.hidden=true;
  back.textContent=t(returnWork?'vg.backToWorks':room?'vg.t20':'vg.backToEntry');
  renderDetailImage(currentArt);
 });
 function update(art){
  const button=buttons.get(art.id),preview=button.querySelector('img'),message=button.querySelector('[data-preview-status]');
  preview.hidden=!art.image.url;
  message.hidden=!!art.image.url;
  if(art.image.url)preview.src=art.image.url;
  else message.textContent=t(art.image.state==='error'?'vg.imageUnavailable':'vg.loadingImage');
  if(currentArt===art)renderDetailImage(art);
 }
 async function load(art){
  if(art.image.state==='loading')return;
  art.image.state='loading';
  update(art);
  try{Object.assign(art.image,await loadArtworkImage(art.image.source,resolveImage),{state:'ready'});}
  catch{art.image.state='error';}
  update(art);
  room?.updateArtworkImage(art);
  onImageChange();
 }
 retry.onclick=async()=>{
  const art=currentArt;
  if(!art)return;
  status.tabIndex=-1;
  status.focus();
  await load(art);
  if(currentArt===art&&(document.activeElement===status||document.activeElement===document.body)){
   (art.image.url?image:retry).focus();
  }
 };
 for(const art of artworks)load(art);
}
async function show(id){
 bindImageZoom();
 // Artist uploads preview under /virtual-gallery/submission/{id}; Firestore rules limit it to the owner and staff.
 const submissionId=id.startsWith('submission/')?id.slice(11):'';
 const preview=!!submissionId||new URLSearchParams(location.search).get('preview')==='1';
 const authorized=!submissionId&&preview&&await isStaff(await session());
 if(preview&&!submissionId&&!authorized&&!demo)throw new Error(t('vg.staffOnly'));
 const data=submissionId?await submissionPreview(submissionId):await getVirtualGallery(id,{admin:authorized||preview&&demo});
 if(submissionId&&!data)throw new Error(t('vg.submissionUnavailable'));
 // The artist studio frames this page with unsaved space settings and streams look changes.
 const embedded=submissionId?previewOverrides(location.search):{embed:false,settings:{}};
 if(embedded.embed){Object.assign(data.settings,embedded.settings);document.body.classList.add('embed-preview');}
 const parentId=data?galleryExhibitionId(id,data.settings):id;
 const exhibition=submissionId?{id:parentId,title:data.settings.exhibitionTitle,published:false}:data?await getExhibition(parentId):null;
 if(!exhibition||!data||(!submissionId&&!authorized&&!demo&&(!exhibition.published||!data.settings.published)))throw new Error(t('vg.notFound'));
 const settings=localizedSettings(data.settings),shownExhibition=localizedExhibition(exhibition);
 for(const notice of [$('#preview-mode'),$('#entry-preview-mode')]){
  notice.hidden=!(preview||demo);
  notice.textContent=submissionId?t('vg.submissionPreview'):demo?t('vg.demo'):t('vg.staffPreview');
 }
 $('#gallery-title').textContent=settings.title;$('#gallery-subtitle').textContent=settings.subtitle;$('#start-title').textContent=settings.title;$('#start-subtitle').textContent=settings.subtitle||t('vg.defaultSubtitle',{title:shownExhibition.title});
 document.title=`${settings.title} — UNFRAME Virtual Gallery`;
 $('#start-info').innerHTML=introHTML({exhibition:shownExhibition,settings});
 $('#gallery-subtitle').textContent=[settings.artistName?settings.artistName+' · '+shownExhibition.title:'',settings.subtitle].filter(Boolean).join(' / ');
 if(submissionId)document.querySelectorAll('[data-return]').forEach(link=>{link.href=`/artist-studio/${encodeURIComponent(submissionId)}`;link.textContent=t('vg.backToStudio');});
 else{const chooser=document.createElement('a');chooser.href=localHref(`/exhibition/${encodeURIComponent(parentId)}`)+'#ex-online';chooser.className='glass-btn virtual-gallery-choice';chooser.textContent=t('vg.chooseGallery');$('.top-actions').append(chooser);
 document.querySelectorAll('[data-return]').forEach(link=>link.href=localHref(`/exhibition/${encodeURIComponent(parentId)}`));}
 const artworks=data.artworks.map(art=>({
  ...localizedWork(art),image:{source:art.image,alt:art.image.alt,url:''},
  ...(art.model?.path?{model:{...art.model,load:()=>resolveImage(art.model).then(model=>model.url)}}:{})
 }));
 let refreshShare=()=>{};
 if(!preview&&exhibition.published&&settings.published){
  const share=document.createElement('button'),whole=document.createElement('button');
  share.className='action-btn-primary';share.textContent=t('room.shareCard');share.type='button';$('.modal-btn-row').append(share);
  whole.className='glass-btn virtual-gallery-share';whole.textContent=t('vg.share');whole.type='button';$('.top-actions').append(whole);
  let selected;
  refreshShare=()=>{share.hidden=!selected?.image.url;whole.hidden=!settings.previewImage?.url&&!artworks.some(art=>art.image.url);};
  document.addEventListener('unframe-artwork-open',event=>{selected=artworks.find(art=>art.id===event.detail.id);refreshShare();});
  share.onclick=()=>{if(selected?.image.url)openShareCard(workShareCard(selected,shownExhibition,id));};
  whole.onclick=async()=>{whole.disabled=true;whole.textContent=t('vg.preparingShare');try{const scenes=await shareWallScenes(room);await openShareCard(galleryShareCard(settings,shownExhibition,artworks,id,scenes));}finally{whole.disabled=false;whole.textContent=t('vg.share');}};
  refreshShare();
 }
 const savedPreview=settings.previewImage;
 if(savedPreview)resolveImage(savedPreview).catch(()=>null).then(image=>{
  if(settings.previewImage===savedPreview){settings.previewImage=image;refreshShare();}
 });
 bindWorkViewing(artworks,settings,refreshShare);
 const entry=$('#start-overlay'),free=$('#enter-gallery-btn'),tour=$('#start-tour-btn');
 $('#start-works-btn').disabled=false;
 const close=()=>room?room.close():closeArtworkDetails();
 bindArtworkLinks(close);
 $('#btn-help').onclick=()=>{entry.classList.remove('hidden');$('#start-title').tabIndex=-1;$('#start-title').focus();};
 try{
  watchLoading();
  const openDocument=id=>openGalleryDocument(settings,id);
  for(const button of document.querySelectorAll('[data-doc]')){button.hidden=!settings[button.dataset.doc];button.onclick=()=>openDocument(button.dataset.doc);}
  const {mountRoom}=await import('./virtual-room.js');room=mountRoom(settings,artworks,{onDocument:openDocument});
  const enter=guided=>{
   entry.classList.add('hidden');
   room.enter(guided);
   if(guided)return;
   $('#btn-menu').focus();
   const target=artFromHash(location.hash,artworks.map(art=>art.id));
   if(target)room.inspect(target);
  };
  free.onclick=()=>enter(false);
  tour.onclick=()=>enter(true);
  tour.disabled=$('#btn-tour').disabled=!artworks.length;
  if((submissionId||authorized||preview&&demo)&&!embedded.embed){
   const button=document.createElement('button');button.id='capture-entry';button.type='button';button.className='glass-btn';button.disabled=$('#enter-gallery-btn').disabled;button.textContent=t('vg.captureEntry');$('#start-info').after(button);
   button.onclick=async()=>{button.disabled=true;const old=data.settings.previewImage?.path;let image;
    try{const blob=await room.captureEntry();image=await uploadImage(new File([blob],'gallery-entry.jpeg',{type:'image/jpeg'}),submissionId||id,()=>{},submissionId?'virtualSubmissions':'virtualGalleries','preview',{artist:data.settings.artistName,exhibition:data.settings.title,title:'gallery entrance'});
     if(submissionId)await saveSubmissionPreview(submissionId,image,{asStaff:await isStaff(await session())});else await saveGalleryPreview(id,image);
     data.settings.previewImage=image;if(old&&old!==image.path)await removeImage(old).catch(()=>{});alert(t('vg.captureSaved'));
    }catch(error){if(image?.path)await removeImage(image.path).catch(()=>{});alert(error.message||t('vg.captureFailed'));}finally{button.disabled=false;}
   };
  }
  if(!submissionId&&!embedded.embed&&(authorized||preview&&demo)){
   const reel=document.createElement('button');reel.type='button';reel.className='glass-btn';reel.textContent=t('vg.makeReel');reel.disabled=!artworks.length;reel.onclick=()=>openReelStudio({room,artworks,exhibition:shownExhibition,settings,galleryId:id});$('#start-info').after(reel);
  }
  if(embedded.embed){$('#start-overlay').classList.add('hidden');addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==parent)return;const look=lookFromMessage(event.data);if(look)room.applyLook(look);});}
 }catch(error){
  $('#start-subtitle').textContent=t('vg.no3d');
  $('#start-help').hidden=true;
  $('#start-progress').hidden=free.hidden=tour.hidden=true;
  $('#modal-close-btn').onclick=close;$('#modal-back-btn').onclick=close;$('#tour-stop').onclick=close;
  $('#art-modal').addEventListener('cancel',event=>{event.preventDefault();close();});
  const target=artFromHash(location.hash,artworks.map(art=>art.id));
  if(target)openArtworkDetails(artworks.find(art=>art.id===target),settings);
 }
}
mountLanguageSwitch();
const match=location.pathname.match(/^(?:\/en)?\/virtual-gallery\/((?:submission\/)?[^/]+)\/?$/);
try{if(match)await show(decodeURIComponent(match[1]));else await index();}catch(error){if($('#start-title')){document.documentElement.classList.remove('embed-preview');$('#start-title').textContent=t('vg.cannotOpen');$('#start-subtitle').textContent=error.message;$('#start-help').hidden=true;$('.start-actions').hidden=true;$('.top-right-panel').hidden=true;$('.nav-controls-container').hidden=true;}else if($('#gallery-index'))$('#gallery-index').textContent=t('vg.indexFailed');}
// Dollar estimates under prices use the day's rate, cached for 12 hours.
refreshRate();
