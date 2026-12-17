// Existing Christmas exhibition: only this exact ID has editorial defaults.
// A missing field inherits its default. An explicit empty string opts out.
const CHRISTMAS_ID='7a93615e-98e5-4194-87ca-7ee5dab6126d';
const christmas={
 magazineUrl:'https://magazine.unframe.kr/exhibition/christmas-2026',
 ostUrl:'https://up.unframe.kr/exhibitions/All%20I%20Want%20For%20Christmas%20Is%20Art'
};
const fields=Object.keys(christmas);
const messages={
 magazineUrl:'U# 발행 글을 선택하거나 magazine.unframe.kr의 글(/article/026) 또는 글 모음(/exhibition/…) 주소를 입력해주세요.',
 ostUrl:'UP 공개 플레이리스트를 선택하거나 up.unframe.kr의 공유 주소(/?playlist=…), 전시(/exhibitions/…) 또는 플레이리스트(/playlist/…) 주소를 입력해주세요.'
};
function defaultLink(item,field){return item.id===CHRISTMAS_ID?christmas[field]:'';}

// U# assigns sequential issues with at least three digits: 001, 026, …, 1000.
// A published issue is never zero; do not silently rewrite 26 to another slug.
export function validEdition(value){
 return typeof value==='string'&&/^(?:00[1-9]|0[1-9][0-9]|[1-9][0-9]{2,18})$/.test(value);
}

const upVolume='https://up.unframe.kr/?playlist=';
const upVolumePath=/^https:\/\/up\.unframe\.kr\/\?playlist=([A-Za-z0-9_-]{1,100})$/;
export const validUpPlaylistID=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
export const upPlaylistID=url=>upVolumePath.exec(url)?.[1]||'';
export const upPlaylistURL=id=>validUpPlaylistID(id)?upVolume+id:'';

// Keep the exact UP editorial share route; /playlist/ points to listener lists.
// For legacy one-segment routes, preserve multilingual names and drop trackers.
// Match the original path before URL normalization so a pasted relative path,
// encoded slash, credentials or a different host cannot change the destination.
export function mediaURL(field,value){
 if(typeof value!=='string'||value.length>2000)return '';
 const input=value.trim();
 if(field==='ostUrl'&&upPlaylistID(input))return input;
 const allowed=field==='magazineUrl'?/^https:\/\/magazine\.unframe\.kr\/(exhibition|article)\/([^/?#]+)\/?(?:[?#].*)?$/
  :field==='ostUrl'?/^https:\/\/up\.unframe\.kr\/(exhibitions|playlist)\/([^/?#]+)\/?(?:[?#].*)?$/:null;
 const match=allowed?.exec(input);
 if(!match)return '';
 const [,route,raw]=match;
 if(route==='article')return validEdition(raw)?'https://magazine.unframe.kr/article/'+raw:'';
 try{
  const key=decodeURIComponent(raw);
  if(!key.trim()||key==='.'||key==='..'||/[\/\\\x00-\x1f\x7f]/.test(key))return '';
  if(route==='exhibition'&&!/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(key))return '';
  if(route==='playlist'&&!/^[A-Za-z0-9_-]+$/.test(key))return '';
  const name=encodeURIComponent(key).replace(/[!'()*]/g,ch=>'%'+ch.charCodeAt(0).toString(16).toUpperCase());
  const result='https://'+(route==='exhibition'?'magazine':'up')+'.unframe.kr/'+route+'/'+name;
  return result.length<=2000?result:'';
 }catch{return '';}
}

export function exhibitionMedia(item){
 return Object.fromEntries(fields.map(field=>[field,mediaURL(field,Object.hasOwn(item,field)?item[field]:defaultLink(item,field))]));
}
export function validateExhibitionMedia(item){
 for(const field of fields){
  if(!Object.hasOwn(item,field)||item[field]==='')continue;
  if(mediaURL(field,item[field])!==item[field])throw new Error(messages[field]);
 }
}
export function readMediaFields(form,item){
 const result={};
 for(const field of fields){
  const raw=String(form.get(field)||'').trim();
  const url=mediaURL(field,raw);
  if(raw&&!url)throw new Error(messages[field]);
  // Do not introduce new Firestore fields on unrelated legacy edits.
  if(Object.hasOwn(item,field)||url!==defaultLink(item,field))result[field]=url;
 }
 return result;
}
export function mediaSaveError(error,item){
 if(error.code==='permission-denied'&&fields.some(field=>Object.hasOwn(item,field))){
  return '저장하지 못했습니다. 입력 내용은 이 화면에 남아 있습니다. 직원 권한과 전시 링크용 Firestore 규칙 적용 여부를 확인한 뒤 다시 저장해주세요.';
 }
 return error.message||'저장하지 못했습니다. 연결과 권한을 확인해주세요.';
}
