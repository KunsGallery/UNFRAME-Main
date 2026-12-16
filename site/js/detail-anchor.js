const sections=new Set(['#ex-online','#ex-artists','#ex-views','#ex-story','#ex-visit']);

// The browser has already tried to find the fragment before the article existed.
// A second layout shift can occur when the artwork rail above the galleries loads.
// Stop following as soon as the visitor starts navigating on their own.
export function restoreDetailAnchor(root,railReady,view=window){
  const {hash}=view.location;
  if(!sections.has(hash))return;
  const target=root.querySelector(hash);
  if(!target)return;
  const controller=new AbortController();
  const {signal}=controller;
  const align=()=>{
    if(!signal.aborted && target.isConnected && view.location.hash===hash){
      target.scrollIntoView({behavior:'instant',block:'start'});
    }
  };
  for(const type of ['wheel','keydown','touchstart','pointerdown','hashchange','pagehide']){
    view.addEventListener(type,()=>controller.abort(),{once:true,passive:true,signal});
  }
  target.setAttribute('tabindex','-1');
  target.focus({preventScroll:true});
  align();
  const observer=view.ResizeObserver?new view.ResizeObserver(align):null;
  observer?.observe(root);
  signal.addEventListener('abort',()=>observer?.disconnect(),{once:true});
  return Promise.allSettled([railReady,view.document.fonts?.ready]).then(()=>{
    align();
    controller.abort();
  });
}

// Scope the cache to one public article. Artist tiles and the artwork rail use
// the same room documents and preview images; no viewer or admin cache is shared.
export function detailReads(getGallery,getImage){
  const rooms=new Map(),previews=new Map();
  const once=(store,key,read)=>{
    if(!store.has(key))store.set(key,read(key));
    return store.get(key);
  };
  return {
    gallery:id=>once(rooms,id,getGallery),
    image:image=>once(previews,image,getImage)
  };
}
