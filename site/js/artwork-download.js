import {resolveImage} from './store.js';
import {escapeHTML as e} from './model.js';
// Staff download the stored image of chosen works under readable names ("강로사_01_Off Beat.png").
// One work saves as the image itself; several as one ZIP (stored, not recompressed: images are
// already compressed), so the browser asks once.
const EXT={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
export const safeName=text=>String(text||'').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,80);
export function downloadName({artist='',title='',index=0,type='image/jpeg'}){
 return [safeName(artist),String(index+1).padStart(2,'0'),safeName(title)||'untitled'].filter(Boolean).join('_')+'.'+(EXT[type]||'jpg');
}
// Unique names inside one archive: a second "무제" becomes "무제 (2)".
export function uniqueNames(names){
 const seen=new Map();return names.map(name=>{const count=(seen.get(name)||0)+1;seen.set(name,count);return count===1?name:name.replace(/(\.[^.]+)$/,` (${count})$1`);});
}
const CRC=new Uint32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=CRC[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
// A ZIP of stored entries with UTF-8 names (flag bit 11), readable by macOS, Windows and unzip.
export function zipFiles(files){
 const encoder=new TextEncoder(),parts=[],central=[];let offset=0;
 const now=new Date(),time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1),date=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
 for(const {name,bytes} of files){
  const nameBytes=encoder.encode(name),crc=crc32(bytes),size=bytes.length;
  const local=new DataView(new ArrayBuffer(30));
  [[0,0x04034b50,4],[4,20,2],[6,0x0800,2],[8,0,2],[10,time,2],[12,date,2],[14,crc,4],[18,size,4],[22,size,4],[26,nameBytes.length,2],[28,0,2]].forEach(([at,value,width])=>width===4?local.setUint32(at,value,true):local.setUint16(at,value,true));
  const entry=new DataView(new ArrayBuffer(46));
  [[0,0x02014b50,4],[4,20,2],[6,20,2],[8,0x0800,2],[10,0,2],[12,time,2],[14,date,2],[16,crc,4],[20,size,4],[24,size,4],[28,nameBytes.length,2],[30,0,2],[32,0,2],[34,0,2],[36,0,2],[38,0,4],[42,offset,4]].forEach(([at,value,width])=>width===4?entry.setUint32(at,value,true):entry.setUint16(at,value,true));
  parts.push(new Uint8Array(local.buffer),nameBytes,bytes);central.push(new Uint8Array(entry.buffer),nameBytes);offset+=30+nameBytes.length+size;
 }
 const centralSize=central.reduce((sum,part)=>sum+part.length,0),end=new DataView(new ArrayBuffer(22));
 [[0,0x06054b50,4],[4,0,2],[6,0,2],[8,files.length,2],[10,files.length,2],[12,centralSize,4],[16,offset,4],[20,0,2]].forEach(([at,value,width])=>width===4?end.setUint32(at,value,true):end.setUint16(at,value,true));
 const all=[...parts,...central,new Uint8Array(end.buffer)],out=new Uint8Array(all.reduce((sum,part)=>sum+part.length,0));let at=0;for(const part of all){out.set(part,at);at+=part.length;}
 return out;
}
function save(blob,name){const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function imageBlob(image){const url=image.url||(await resolveImage(image)).url;if(!url)throw new Error('이미지가 없는 작품입니다.');const response=await fetch(url);if(!response.ok)throw new Error('원본 이미지를 받지 못했습니다.');return response.blob();}
export async function downloadArtworks(artworks,{artist='',numberOf=(art,index)=>index,onProgress=()=>{}}={}){
 const files=[];
 for(const [index,art] of artworks.entries()){onProgress(index,artworks.length);const blob=await imageBlob(art.image);files.push({blob,name:downloadName({artist:art.artist||artist,title:art.title,index:numberOf(art,index),type:blob.type})});}
 const names=uniqueNames(files.map(file=>file.name));
 if(files.length===1)return save(files[0].blob,names[0]);
 const zip=zipFiles(await Promise.all(files.map(async(file,i)=>({name:names[i],bytes:new Uint8Array(await file.blob.arrayBuffer())}))));
 save(new Blob([zip],{type:'application/zip'}),`${safeName(artist)||'UNFRAME'}_작품원본.zip`);
}
// The bar above a list of works: select all, and download the checked ones.
export const downloadBarHTML=()=>`<div class="art-download-bar"><label><input type="checkbox" data-pick-all> 전체 선택</label><button type="button" class="button secondary" data-pick-download disabled>원본 받기</button><span data-pick-status role="status"></span></div>`;
export const pickHTML=id=>`<label class="art-pick"><input type="checkbox" data-pick="${e(id)}"> 원본 받을 작품</label>`;
export function bindDownload(root,artworks,{artist=''}={}){
 const boxes=[...root.querySelectorAll('[data-pick]')],all=root.querySelector('[data-pick-all]'),button=root.querySelector('[data-pick-download]'),status=root.querySelector('[data-pick-status]');
 if(!button)return;
 const chosen=()=>boxes.filter(box=>box.checked).map(box=>artworks.find(art=>art.id===box.dataset.pick)).filter(art=>art?.image&&(art.image.path||art.image.url));
 const sync=()=>{const n=chosen().length;button.disabled=!n;button.textContent=n?`선택한 ${n}점 원본 받기`:'원본 받기';all.checked=!!boxes.length&&boxes.every(box=>box.checked);};
 boxes.forEach(box=>box.onchange=sync);all.onchange=()=>{boxes.forEach(box=>{box.checked=all.checked;});sync();};
 button.onclick=async()=>{const works=chosen();button.disabled=true;
  try{await downloadArtworks(works,{artist,numberOf:art=>artworks.indexOf(art),onProgress:(done,total)=>{status.textContent=`이미지 받는 중 ${done+1}/${total}`;}});status.textContent=works.length>1?`${works.length}점을 ZIP으로 저장했습니다.`:'저장했습니다.';}
  catch(error){status.textContent=error.message;}finally{sync();}};
 sync();
}
