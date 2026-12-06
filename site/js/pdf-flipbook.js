// A PDF shown as a book in a full-screen dialog: two pages side by side on wide screens, one page on
// phones, with pages that turn when you click, swipe or press the arrow keys. pdf.js (Apache-2.0,
// vendored in /assets/vendor) is loaded only when a book is opened.
import {t} from './i18n.js';
const PDFJS='/assets/vendor/pdfjs-6.5.438/';
let library=null;
async function pdfjs(){
 if(!library){library=import(PDFJS+'pdf.min.js').then(lib=>{lib.GlobalWorkerOptions.workerSrc=PDFJS+'pdf.worker.min.js';return lib;});}
 return library;
}

// Which pages show together: pairs on a wide screen ([1,2], [3,4], …), single pages otherwise.
export function spreads(count,double){
 const list=[];
 for(let page=1;page<=count;page+=double?2:1)list.push(double&&page+1<=count?[page,page+1]:[page]);
 return list;
}
// The spread that holds `page` after switching between one and two pages.
export const spreadOf=(list,page)=>Math.max(0,list.findIndex(spread=>spread.includes(page)));

const LABELS=()=>Object.fromEntries(['close','prev','next','download','loading','failed'].map(key=>[key,t(`flip.${key}`)]));

function ensureStyles(){
 if(document.getElementById('flipbook-css'))return;
 const link=document.createElement('link');link.id='flipbook-css';link.rel='stylesheet';link.href='/assets/pdf-flipbook.css';document.head.append(link);
}

export async function openFlipbook({url,title='',fileName='document.pdf',labels={}}){
 ensureStyles();
 const text={...LABELS(),...labels},reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const dialog=document.createElement('dialog');dialog.className='flipbook';dialog.setAttribute('aria-label',title);
 dialog.innerHTML=`<header class="flipbook-bar"><strong class="flipbook-title"></strong><span class="flipbook-count" aria-live="polite"></span><a class="flipbook-download" download>${text.download}</a><button type="button" class="flipbook-close">${text.close}</button></header>
<div class="flipbook-stage"><button type="button" class="flipbook-nav prev" aria-label="${text.prev}">‹</button><div class="flipbook-book"><div class="flipbook-page left"></div><div class="flipbook-page right"></div></div><button type="button" class="flipbook-nav next" aria-label="${text.next}">›</button><p class="flipbook-status">${text.loading}</p></div>`;
 const $=selector=>dialog.querySelector(selector);
 $('.flipbook-title').textContent=title;
 const download=$('.flipbook-download');download.href=url;download.setAttribute('download',fileName);
 document.body.append(dialog);dialog.showModal();document.body.classList.add('flipbook-open');
 document.exitPointerLock?.();
 let pdf=null,task=null,closed=false,list=[],index=0,double=false,busy=false,size={w:0,h:0},cache=new Map(),resizeTimer,onResize=null;
 const close=()=>dialog.close();
 $('.flipbook-close').onclick=close;
 dialog.addEventListener('close',()=>{closed=true;document.body.classList.remove('flipbook-open');clearTimeout(resizeTimer);if(onResize)removeEventListener('resize',onResize);for(const src of cache.values())src.then(url=>URL.revokeObjectURL(url),()=>{});task?.destroy?.();dialog.remove();});
 dialog.addEventListener('click',event=>{if(event.target===dialog)close();});

 try{const lib=await pdfjs();task=lib.getDocument({url});pdf=await task.promise;}
 catch{$('.flipbook-status').textContent=text.failed;return dialog;}
 if(closed)return dialog;
 const first=await pdf.getPage(1),ratio=(({width,height})=>width/height)(first.getViewport({scale:1}));

 // Page size from the stage: as tall as fits, two pages wide where there is room.
 function layout(){
  const stage=$('.flipbook-stage'),maxW=stage.clientWidth-(innerWidth<700?24:150),maxH=stage.clientHeight-32;
  double=pdf.numPages>1&&maxW>=maxH*ratio*1.6&&innerWidth>=760;
  let h=maxH,w=h*ratio;if(w*(double?2:1)>maxW){w=maxW/(double?2:1);h=w/ratio;}
  size={w:Math.floor(w),h:Math.floor(h)};
  const book=$('.flipbook-book');book.style.width=`${size.w*(double?2:1)}px`;book.style.height=`${size.h}px`;
  book.classList.toggle('single',!double);
 }
 async function render(page){
  const key=`${page}@${size.h}`;if(cache.has(key))return cache.get(key);
  const target=pdf.getPage(page).then(async source=>{
   const base=source.getViewport({scale:1}),scale=size.h/base.height*Math.min(2,devicePixelRatio||1),viewport=source.getViewport({scale});
   const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   await source.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));
   return URL.createObjectURL(blob);
  });
  cache.set(key,target);
  return target;
 }
 // Puts the page in the element, keeping what is there when it already shows that page at this size.
 const fill=async(element,page)=>{
  const key=page?`${page}@${size.h}`:'';if(element.dataset.shows===key&&(element.firstChild||!page))return;
  const src=page?await render(page):null;element.innerHTML='';element.dataset.shows=key;if(!page)return;
  const img=new Image();img.alt=`${page} / ${pdf.numPages}`;img.src=src;await img.decode().catch(()=>{});element.append(img);
 };
 const pagesOf=i=>double?{left:list[i]?.[0],right:list[i]?.[1]}:{left:null,right:list[i]?.[0]};
 async function show(){
  const {left,right}=pagesOf(index);
  await Promise.all([fill($('.flipbook-page.left'),left),fill($('.flipbook-page.right'),right)]);
  $('.flipbook-status').textContent='';
  const shown=list[index]||[];
  $('.flipbook-count').textContent=`${shown.join('–')} / ${pdf.numPages}`;
  $('.flipbook-nav.prev').disabled=index===0;$('.flipbook-nav.next').disabled=index>=list.length-1;
  // Warm the neighbours so turning is instant.
  for(const page of [...(list[index+1]||[]),...(list[index-1]||[])])render(page).catch(()=>{});
 }
 // Turning: a leaf with the page being turned on its front and the page it reveals on its back swings
 // over the spine while the pages underneath already show the destination.
 async function turn(step){
  const to=index+step;if(busy||to<0||to>=list.length)return;
  busy=true;
  try{
   const from=pagesOf(index),dest=pagesOf(to),book=$('.flipbook-book');
   if(reduced){index=to;await show();return;}
   const forward=step>0,leaf=document.createElement('div');leaf.className=`flipbook-leaf ${double?(forward?'on-right':'on-left'):'on-right'}`;
   const front=document.createElement('div'),back=document.createElement('div');front.className='face front';back.className='face back';leaf.append(front,back);
   if(double){
    await Promise.all([fill(front,forward?from.right:from.left),fill(back,forward?dest.left:dest.right)]);
    await Promise.all(forward?[fill($('.flipbook-page.right'),dest.right)]:[fill($('.flipbook-page.left'),dest.left)]);
   }else{
    await fill(front,from.right);await fill($('.flipbook-page.right'),dest.right);
   }
   book.append(leaf);
   const angle=double?(forward?-180:180):(forward?-100:100);
   const frames=double?[{transform:'rotateY(0deg)'},{transform:`rotateY(${angle}deg)`}]:[{transform:'rotateY(0deg)',opacity:1},{transform:`rotateY(${angle}deg)`,opacity:0}];
   if(!double&&!forward){
    // Going back on one page: the previous page swings in over the current one.
    await fill(front,dest.right);frames.reverse();await fill($('.flipbook-page.right'),from.right);
   }
   await leaf.animate(frames,{duration:double?650:480,easing:'cubic-bezier(.45,.05,.25,1)',fill:'forwards'}).finished;
   index=to;await show();leaf.remove();
  }finally{busy=false;}
 }
 $('.flipbook-nav.prev').onclick=()=>turn(-1);
 $('.flipbook-nav.next').onclick=()=>turn(1);
 $('.flipbook-page.left').onclick=()=>turn(-1);
 $('.flipbook-page.right').onclick=()=>turn(double||index<list.length-1?1:0);
 dialog.addEventListener('keydown',event=>{if(event.key==='ArrowRight'){event.preventDefault();turn(1);}if(event.key==='ArrowLeft'){event.preventDefault();turn(-1);}});
 let startX=null;
 $('.flipbook-stage').addEventListener('pointerdown',event=>{startX=event.clientX;});
 $('.flipbook-stage').addEventListener('pointerup',event=>{if(startX===null)return;const dx=event.clientX-startX;startX=null;if(Math.abs(dx)>45)turn(dx<0?1:-1);});
 const rebuild=async()=>{const page=list[index]?.[0]||1;layout();list=spreads(pdf.numPages,double);index=spreadOf(list,page);await show();};
 onResize=()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(!busy&&!closed)rebuild();},200);};
 addEventListener('resize',onResize);
 await rebuild();
 $('.flipbook-nav.next').focus();
 return dialog;
}
