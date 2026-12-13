import {priceText} from './price.js';
import {escapeHTML as e,imageURL} from './model.js';
import {t,localized,localHref} from './i18n.js';
import {hashFor} from './virtual-links.js';
import {saleBadge} from './virtual-model.js';
// English pages show the optional …En copies of artwork text. The title keeps titleEn/title
// separate because the detail dialog shows both.
export const localizedWork=art=>({...art,medium:localized(art,'medium'),description:localized(art,'description')});
export const dimensionText=art=>art.kind==='object'?t('art.objectSize',{w:art.widthCm,d:art.depthCm,h:art.heightCm}):`${art.heightCm} × ${art.widthCm} cm`;
export function viewingDimensions(art){
 if(art.shape==='circle')return t('art.diameter',{w:art.widthCm});
 const dimensions=dimensionText(art);
 return art.kind==='object'&&art.copies>1?dimensions+' · '+t('art.copies',{count:art.copies}):dimensions;
}
// Share cards caption only what the artist entered; the exhibition goes on the card's footer line.
export const artworkCaption=art=>{const work=localizedWork(art);return [work.year,work.medium,art.widthCm&&art.heightCm?dimensionText(art):''].filter(Boolean).join(' · ');};
// "2026.10.23 — 11.01": the end date drops a repeated year.
export const shortRange=item=>!item?.startDate?'':!item.endDate||item.endDate===item.startDate?item.startDate.replaceAll('-','.'):`${item.startDate.replaceAll('-','.')} — ${(item.endDate.slice(0,4)===item.startDate.slice(0,4)?item.endDate.slice(5):item.endDate).replaceAll('-','.')}`;
export const artworkCard=(art,exhibition,url)=>({title:localized(art,'title'),artist:art.artist,meta:artworkCaption(art),exhibition:{title:exhibition?.title||'',dates:shortRange(exhibition)},image:art.image?.url,url});
// The detail image stays hidden until the new picture has loaded, so neither an old work nor
// an empty frame flashes while it opens.
export function showModalImage(image,src){
 if(image.getAttribute('src')===src&&image.complete){image.classList.remove('is-loading');return;}
 image.classList.add('is-loading');image.onload=image.onerror=()=>image.classList.remove('is-loading');image.src=src;
}
export function openArtworkDetails(art,settings,{inTour=false}={}){
 const node=id=>document.getElementById(id);
 const englishTitle=art.titleEn;
 const fields={
  'modal-title-en':englishTitle||art.title,
  'modal-title-ko':englishTitle?art.title:'',
  'modal-artist':[art.artist,art.year].filter(Boolean).join(', '),
  'modal-spec-title':englishTitle?`${englishTitle} (${art.title})`:art.title,
  'modal-spec-year':art.year,'modal-spec-medium':art.medium,'modal-spec-dimensions':viewingDimensions(art),
  'modal-spec-price':priceText(art.price,{art}),'modal-desc':art.description
 };
 for(const [id,value] of Object.entries(fields))node(id).textContent=value||'';
 node('modal-spec-dimensions').previousElementSibling.textContent=t(art.kind==='object'?'art.size':'art.sizeFlat');
 node('modal-spec-year').closest('.art-spec-row').hidden=!art.year;
 node('modal-spec-medium').closest('.art-spec-row').hidden=!art.medium;
 node('modal-spec-price').closest('.art-spec-row').hidden=!settings.showPrices||!art.price;
 const sale=node('modal-spec-sale'),badge=saleBadge(art.saleStatus);
 sale.closest('.art-spec-row').hidden=!badge;
 if(badge){
  sale.textContent=badge.label;
  if(badge.dot){
   const dot=document.createElement('span');dot.className='sale-dot';dot.style.background=badge.color;
   dot.setAttribute('aria-hidden','true');sale.prepend(dot);
  }
 }
 node('tour-next').hidden=node('tour-stop').hidden=!inTour;
 document.dispatchEvent(new CustomEvent('unframe-artwork-open',{detail:{id:art.id}}));
 const dialog=node('art-modal');
 dialog.classList.add('active');
 if(!dialog.open)dialog.showModal();
}
export function closeArtworkDetails(){
 const dialog=document.getElementById('art-modal');
 dialog.classList.remove('active');
 if(dialog.open){
  dialog.close();
  document.dispatchEvent(new CustomEvent('unframe-artwork-close'));
 }
}
export async function loadArtworkImage(source,resolveImage,decode=decodeArtworkImage){
 const url=imageURL((await resolveImage(source))?.url);
 if(!url)throw new Error('Artwork image URL unavailable');
 try{return {url,element:await decode(url)};}
 catch(error){if(url.startsWith('blob:'))URL.revokeObjectURL(url);throw error;}
}
function decodeArtworkImage(url){
 const element=new Image();
 element.crossOrigin='anonymous';
 element.src=url;
 return element.decode().then(()=>element);
}
export async function wallShareScenes(capture,toImage){
 const results=await Promise.allSettled(['left','right'].map(async wall=>({label:t(wall==='left'?'vg.leftScene':'vg.rightScene'),image:await toImage(await capture(wall))})));
 return results.filter(result=>result.status==='fulfilled'&&result.value.image).map(result=>result.value);
}
// The whole gallery: its title, the artist (or the exhibition's artists), a work as the image.
// `works` lets the share dialog swap which work stands for the gallery.
export function galleryShareCard(settings,exhibition,artworks,galleryId,scenes=[]){
 const works=artworks.filter(art=>art.image?.url).map(art=>({label:[localized(art,'title'),art.artist].filter(Boolean).join(' · '),image:art.image.url}));
 works.unshift(...scenes.filter(scene=>scene.image));
 if(settings.previewImage?.url)works.unshift({label:t('vg.entryScene'),image:settings.previewImage.url});
 return {title:settings.title,artist:settings.artistName||exhibition?.artists||'',meta:t('vg.shareMeta'),exhibition:{title:exhibition?.title||'',dates:shortRange(exhibition)},image:works[0]?.image,works,imageLabel:t('card.galleryImage'),url:(globalThis.location?.origin||'')+localHref('/virtual-gallery/'+encodeURIComponent(galleryId))};
}
export function workShareCard(art,exhibition,galleryId){
 return artworkCard(art,exhibition,(globalThis.location?.origin||'')+localHref('/virtual-gallery/'+encodeURIComponent(galleryId))+hashFor(art.id));
}
export const worksListHTML=artworks=>artworks.map(art=>{
 const title=localized(art,'title');
 return `<button type="button" class="virtual-work" data-art="${e(art.id)}"><span class="virtual-work-preview"><img alt="" hidden><span data-preview-status></span></span><strong>${e(title)}</strong><span>${e(art.artist)}</span></button>`;
}).join('');
