import {subject,fillDistance,fitDistance} from './reel-styles.js';
import {wrapLines} from './virtual-reel.js';
// The Instagram post kit for a reel: a cover image and a caption, made from what the reel was made
// from (artist, exhibition, the chosen works). Staff-only, so the copy is Korean like the studio.
//
// Cover: 1080 × 1920, the reel's own size. The profile grid shows only the middle 3:4 (y 240–1680),
// so the words and the work stay inside that band. Two styles:
//   bleed – one work filling the frame, the words over a shade at the bottom
//   card  – the work under its light on black, as on the reel's end card, the words above and below
export const COVER={width:1080,height:1920,grid:{top:240,bottom:1680}};
export const COVER_STYLES={bleed:'작품 가득',card:'갤러리 카드'};
// The picture's place on the card cover: the work's own shape, at most 760 × 1040, centred between
// the name above and the exhibition below. The work nearly fills it, so only a thin edge of wall
// shows (and fades out), on light walls as on dark ones.
export const CARD_BOX={w:760,h:1040,cx:540,cy:970};
export function cardRect(work){
 const [width,height]=subject(work).size,aspect=width/height;let w=CARD_BOX.w,h=w/aspect;if(h>CARD_BOX.h){h=CARD_BOX.h;w=h*aspect;}
 return {x:Math.round(CARD_BOX.cx-w/2),y:Math.round(CARD_BOX.cy-h/2),w:Math.round(w),h:Math.round(h)};
}
const FOV=50;

// "2026.12.09 ~ 12.20" (the year once when both dates share it), or '' without dates.
export function postDates({startDate='',endDate=''}={}){
 if(!startDate||!endDate)return '';
 const a=startDate.replaceAll('-','.'),b=endDate.replaceAll('-','.');
 return `${a} ~ ${a.slice(0,4)===b.slice(0,4)?b.slice(5):b}`;
}
// "언프레임 - (UNFRAME)" reads as "언프레임 (UNFRAME)"; a bare name stays as it is.
export const venueName=(location='')=>String(location).replace(/\s*-\s*\(([^)]*)\)\s*$/,' ($1)').trim();
// A hashtag from free text: letters and numbers only, or '' when nothing usable (or too long to read).
export function hashtag(text=''){
 const tag=String(text).replace(/[^\p{L}\p{N}_]/gu,'');
 return tag&&tag.length<=30?`#${tag}`:'';
}
const COUNT=['','한','두','세','네','다섯','여섯','일곱','여덟','아홉','열'];
// The caption: one ask in the first line (the reel carries its own hook), then the artist's note and
// a line on the reel (`onBeat`: it is cut to music), the exhibition, and up to five hashtags as
// labels. The works' titles and details are not listed: the video shows them. No link: captions
// are not clickable, the gallery link lives in the profile.
export function reelCaption({artist='',exhibition={},works=[],note='',onBeat=false}){
 // Names already given with the honorific ("샘플 참여 작가") do not get it twice.
 const named=artist?(/작가$/.test(artist)?artist:`${artist} 작가`):'',title=exhibition.title||'',who=named?`${named}의`:title?`〈${title}〉`:'',count=COUNT[works.length]||String(works.length);
 const lines=[`${who?who+' ':''}버추얼 갤러리, 프로필 링크에서 바로 걸어 들어가 보세요.`,''];
 const intro=[note.trim(),works.length?`${named?named+'의 ':''}작품 ${count} 점을 언프레임 버추얼 갤러리 안에서 ${onBeat?'박자에 맞춰 ':''}따라가 봤습니다.`:''].filter(Boolean).join(' ');
 if(intro)lines.push(intro,'');
 const when=[postDates(exhibition),venueName(exhibition.location)].filter(Boolean).join(' · ');
 if(title)lines.push(`〈${title}〉`);if(when)lines.push(when);if(title||when)lines.push('');
 const tags=[...new Set([hashtag(artist),hashtag(title),'#버추얼갤러리','#언프레임'].filter(Boolean))].slice(0,5);
 lines.push(tags.join(' '));
 return lines.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}

// The camera for the cover picture. bleed: square on, close enough that the work covers the whole
// frame. card: the whole work with a margin, as in the reel's hero shot, at the card picture's shape.
export function coverView(work,style){
 const s=subject(work),rect=cardRect(work),aspect=style==='card'?rect.w/rect.h:COVER.width/COVER.height;
 const d=style==='card'?fitDistance(s,aspect,FOV,1.08):fillDistance(s,aspect,FOV)*.9;
 return {position:[s.centre[0]+s.normal[0]*d,s.centre[1],s.centre[2]+s.normal[1]*d],target:s.centre,fov:FOV};
}

// Draws a cover into `canvas` (1080 × 1920). `render(canvas,rect)` paints the 3D picture: the whole
// canvas for bleed, `rect` (cardRect of the work) for card. fonts: {sans,serif}.
export function drawCover(canvas,{style='bleed',artist='',title='',dates='',venue='',rect=null,render,fonts}){
 canvas.width=COVER.width;canvas.height=COVER.height;
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,{sans,serif}=fonts;
 const fit=(text,weight,size,family,maxWidth)=>{ctx.font=`${weight} ${size}px ${family}`;const width=ctx.measureText(text).width;return width>maxWidth?Math.floor(size*maxWidth/width):size;};
 const label=(text,x,y,align)=>{ctx.font=`500 26px ${sans}`;ctx.letterSpacing='8px';ctx.textAlign=align;ctx.globalAlpha=.82;ctx.fillText(text,x,y);ctx.globalAlpha=1;ctx.letterSpacing='0px';};
 const when=[dates,venue].filter(Boolean).join(' · ');
 ctx.fillStyle='#0b0b0b';ctx.fillRect(0,0,w,h);ctx.textBaseline='alphabetic';
 if(style==='card'){
  const r=rect||{x:170,y:450,w:740,h:1040};render(canvas,r);
  // Feather the picture's edges into the black, like the light falling off on a wall.
  const fade=(x0,y0,x1,y1,rx,ry,rw,rh)=>{const g=ctx.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,'rgba(11,11,11,1)');g.addColorStop(1,'rgba(11,11,11,0)');ctx.fillStyle=g;ctx.fillRect(rx,ry,rw,rh);};
  const e=Math.round(Math.min(r.w,r.h)*.06);fade(r.x,0,r.x+e,0,r.x,r.y,e,r.h);fade(r.x+r.w,0,r.x+r.w-e,0,r.x+r.w-e,r.y,e,r.h);fade(0,r.y,0,r.y+e,r.x,r.y,r.w,e);fade(0,r.y+r.h,0,r.y+r.h-e,r.x,r.y+r.h-e,r.w,e);
  ctx.fillStyle='#fff';label('VIRTUAL GALLERY · UNFRAME',w/2,300,'center');
  if(artist){const size=fit(artist,500,96,sans,w-200);ctx.font=`500 ${size}px ${sans}`;ctx.textAlign='center';ctx.fillText(artist,w/2,300+30+size*.9);}
  let y=1580;
  if(title){ctx.font=`600 44px ${serif}`;const lines=wrapLines(title,w-160,t=>ctx.measureText(t).width,2);ctx.textAlign='center';lines.forEach((line,i)=>ctx.fillText(line,w/2,y+i*54));y+=(lines.length-1)*54;}
  if(when){ctx.font=`400 26px ${sans}`;ctx.globalAlpha=.82;ctx.textAlign='center';ctx.fillText(when,w/2,y+48);ctx.globalAlpha=1;}
  return canvas;
 }
 render(canvas,null);
 const shade=ctx.createLinearGradient(0,0,0,h);[[0,.35],[.22,0],[.46,0],[.72,.78],[1,.92]].forEach(([at,a])=>shade.addColorStop(at,`rgba(0,0,0,${a})`));ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 // The words sit low in the grid's band: label, artist, title (up to two lines), dates.
 const left=84,maxWidth=w-left*2;ctx.fillStyle='#fff';
 const size=artist?fit(artist,500,168,sans,maxWidth):0;ctx.font=`600 56px ${serif}`;
 const lines=title?wrapLines(title,maxWidth,t=>ctx.measureText(t).width,2):[];
 const height=26+(artist?26+size+34:0)+lines.length*64+(when?22+30:0);
 let y=Math.min(1200,COVER.grid.bottom-50-height)+26;
 label('VIRTUAL GALLERY · UNFRAME',left,y,'left');
 if(artist){y+=26+size*.95;ctx.font=`500 ${size}px ${sans}`;ctx.textAlign='left';ctx.fillText(artist,left,y);y+=34;}
 ctx.font=`600 56px ${serif}`;ctx.textAlign='left';lines.forEach(line=>{y+=64;ctx.fillText(line,left,y);});
 if(when){y+=22+30;ctx.font=`400 30px ${sans}`;ctx.globalAlpha=.82;ctx.fillText(when,left,y);ctx.globalAlpha=1;}
 return canvas;
}
