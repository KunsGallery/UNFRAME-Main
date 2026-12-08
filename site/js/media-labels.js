import {listExhibitions,labelStoredMedia} from './store.js';
import {listVirtualGalleries,getVirtualGallery} from './virtual-store.js';
import {listSubmissions,getSubmission} from './submission-store.js';
import {GALLERY_DOCS} from './virtual-model.js';
// Name tags for files stored before uploads carried them: every exhibition photo, artist gallery
// file and pending upload gets its artist, work and exhibition, read from Firestore.
const pathOf=value=>typeof value==='string'?value:value?.path;
// The files one gallery (or submission) holds, each with the tag it should carry.
export function galleryTargets({settings={},artworks=[]},{artist='',exhibition=''}={}){
 const base={artist:artist||settings.artistName||'',exhibition:exhibition||settings.title||''},items=[];
 const add=(path,title,file)=>{if(path&&!path.startsWith('data:'))items.push({path,label:{...base,title,...(file?{file}:{})}});};
 add(pathOf(settings.previewImage),'gallery entrance');
 for(const key of Object.keys(GALLERY_DOCS))add(pathOf(settings[key]),GALLERY_DOCS[key],settings[key]?.name);
 for(const art of artworks){add(pathOf(art.image),art.title||'',undefined);add(pathOf(art.model),art.title||'',art.model?.name);}
 return items;
}
export function exhibitionTargets(exhibition){
 const label={exhibition:exhibition.title||''},items=[];
 for(const path of [pathOf(exhibition.cover),...(exhibition.gallery||[]).map(pathOf)])if(path&&!path.startsWith('data:'))items.push({path,label});
 return items;
}
export async function labelAllMedia(onProgress=()=>{}){
 const items=[];
 for(const exhibition of await listExhibitions(true)){
  items.push(...exhibitionTargets(exhibition));
  for(const {id} of await listVirtualGalleries(exhibition.id,{admin:true})){const gallery=await getVirtualGallery(id,{admin:true});if(gallery)items.push(...galleryTargets(gallery,{exhibition:exhibition.title}));}
  for(const {id} of await listSubmissions(exhibition.id)){const data=await getSubmission(id,{staff:true});if(data)items.push(...galleryTargets({settings:data.submission.settings,artworks:data.artworks},{artist:data.submission.artistName,exhibition:data.submission.exhibitionTitle}));}
  onProgress(0,items.length);
 }
 const unique=[...new Map(items.map(item=>[item.path,item])).values()];
 return {files:unique.length,...await labelStoredMedia(unique,onProgress)};
}
