// Phone photos are often 12MP+ and several megabytes. Shrink them in the browser before upload
// (long edge 3000px, enough for close viewing in the room) so uploads are fast and stay under limits.
export const MAX_EDGE=3000,SHRINK_BYTES=8_000_000;
export function targetSize(width,height,max=MAX_EDGE){
 const scale=Math.min(1,max/Math.max(width,height));
 return [Math.round(width*scale),Math.round(height*scale)];
}
export const shouldShrink=(width,height,bytes)=>Math.max(width,height)>MAX_EDGE||bytes>SHRINK_BYTES;
export const outputType=type=>['image/png','image/webp'].includes(type)?type:'image/jpeg';
// The server refuses images over 10MB; aim a little under it.
export const UPLOAD_LIMIT=9_500_000;
// Encodings to try, best first, until one fits the limit: the long edge, the type, the quality.
// Transparent PNGs keep transparency (PNG or WebP); others fall back to JPEG, then smaller sizes.
export function shrinkSteps(type,transparent=false){
 const own=outputType(type);
 if(own==='image/png'&&transparent)return [[MAX_EDGE,own],[MAX_EDGE,'image/webp',.92],[2400,'image/webp',.9],[2400,own],[2000,own],[1600,own],[1200,own]];
 return [[MAX_EDGE,own,.9],[MAX_EDGE,'image/jpeg',.88],[2400,'image/jpeg',.86],[2000,'image/jpeg',.84],[1600,'image/jpeg',.8],[1200,'image/jpeg',.78]];
}
function transparentPixels(ctx,width,height){
 const step=Math.max(1,Math.floor(Math.max(width,height)/400)),data=ctx.getImageData(0,0,width,height).data;
 for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step)if(data[(y*width+x)*4+3]<250)return true;
 return false;
}
const extension=type=>type.split('/')[1].replace('jpeg','jpg');
export async function prepareImage(file){
 if(!file.type.startsWith('image/')||typeof createImageBitmap!=='function')return file;
 let bitmap;try{bitmap=await createImageBitmap(file);}catch{return file;}
 if(!shouldShrink(bitmap.width,bitmap.height,file.size)){bitmap.close?.();return file;}
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const draw=edge=>{const [width,height]=targetSize(bitmap.width,bitmap.height,edge);if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;ctx.clearRect(0,0,width,height);ctx.drawImage(bitmap,0,0,width,height);}};
 draw(MAX_EDGE);const transparent=file.type==='image/png'&&transparentPixels(ctx,canvas.width,canvas.height);
 // Run the steps that suit this image, now that transparency is known.
 let chosen=null;
 for(const [edge,type,quality] of shrinkSteps(file.type,transparent)){
  draw(edge);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,quality));
  if(!blob||blob.type!==type)continue; // e.g. a browser that cannot write WebP
  // A re-encode that comes out bigger than an original already under the limit is no gain.
  if(blob.size>=file.size&&file.size<=UPLOAD_LIMIT){chosen=file;break;}
  if(blob.size<=UPLOAD_LIMIT){chosen=new File([blob],file.name.replace(/\.[^.]+$/,'')+'.'+extension(type),{type});break;}
 }
 bitmap.close?.();
 return chosen||file;
}
