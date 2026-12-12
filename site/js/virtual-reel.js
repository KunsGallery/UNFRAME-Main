import {entryView,playerBounds} from './virtual-links.js';
import {objectViewpoint} from './virtual-objects.js';
import {escapeHTML as e} from './model.js';
import {tourScenes,tourTimeline,tourCamera,tourOverlay,qrFor,TOUR_MAX_WORKS} from './tour-video.js';
import {DEFAULT_TIMELINE,beatTimeline,waveformPeaks,loudestWindow,detectBeat,normalizeGain,upTracks,decodeMusic,monoSamples} from './reel-music.js';
import {objectObstacles} from './object-placement.js';
import {encoderPlan,encodeReel} from './reel-encoder.js';
import {REEL_STYLES,autoStyle,styleContext,styleFrame,splitPanels} from './reel-styles.js';
import {reelCaption,postDates,venueName,coverView,cardRect,drawCover,COVER_STYLES} from './reel-post.js';
import {brollSheet,brollShot,brollView,brollDissolve,lightsLevel,shutterTimes,viewSpeed} from './reel-broll.js';

// A 30 second 9:16 promotional reel recorded from the saved gallery. Staff-only, so the copy is
// Korean like the admin. Shots: 0–5s intro, 5–26s the chosen works (up to five) in order, 26–30s end card.
// The soundtrack as the frame-by-frame encoder takes it: 48 kHz stereo.
const MIX={sampleRate:48000,numberOfChannels:2};
export const REEL_DURATION=30,REEL_TRANSITION=1.4,REEL_MAX_WORKS=5;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const lerp=(a,b,k)=>a.map((value,i)=>value+(b[i]-value)*k);
// `timeline` sets where the intro ends, where each work ends and where the end card starts;
// the default splits 5–26s evenly. A music beat timeline (reel-music.js) snaps them to bars.
export function reelShot(time,works,timeline=DEFAULT_TIMELINE){
 const {introEnd,endStart}=timeline;
 if(time<introEnd)return {type:'intro',progress:time/introEnd,start:0,end:introEnd};
 if(time>=endStart)return {type:'end',progress:(time-endStart)/(REEL_DURATION-endStart),start:endStart,end:REEL_DURATION};
 const ends=timeline.artEnds||works.map((_,i)=>introEnd+(endStart-introEnd)*(i+1)/works.length);
 let index=ends.findIndex(end=>time<end);if(index<0)index=works.length-1;
 const start=index?ends[index-1]:introEnd,end=ends[index];
 return {type:'art',work:works[index],index,progress:(time-start)/(end-start),start,end};
}
export function reelView(shot,room,style){
 const entry=entryView(room),bounds=playerBounds(room);
 if(shot.type!=='art'){
  const x=entry.position[0]+(shot.type==='intro'?.8:-.3)*shot.progress;
  return {position:[x,1.75,entry.position[1]+.3],target:[x-Math.sin(entry.yaw)*5,1.8,entry.position[1]-Math.cos(entry.yaw)*5]};
 }
 const art=shot.work,swing=(shot.progress-.5)*(style==='detail'?.18:.48);
 if(art.kind==='object'){
  // Floor works turn slowly in front of the camera (about ±15°) so their depth reads.
  const view=objectViewpoint(art.placement),centre=view.lookAt,angle=swing*.55,dx=view.position[0]-centre[0],dz=view.position[1]-centre[2];
  const pos=[centre[0]+dx*Math.cos(angle)-dz*Math.sin(angle),1.6,centre[2]+dx*Math.sin(angle)+dz*Math.cos(angle)];
  pos[0]=clamp(pos[0],bounds.minX,bounds.maxX);pos[2]=clamp(pos[2],bounds.minZ,bounds.maxZ);
  return {position:pos,target:aimBelow(centre,Math.hypot(pos[0]-centre[0],pos[2]-centre[2]))};
 }
 const centre=art.position;
 // Portrait framing: the work fits about 40% of the frame height and 75% of its width,
 // leaving the lower part for the caption.
 const distance=clamp(Math.max(2.4,art.size[0]*2.6,art.size[1]*2.7),2.4,Math.min(room.w,room.d)-2),target=aimBelow(centre,distance);
 const pos=[centre[0]+(art.wall==='front'?distance:0),centre[1],centre[2]+(art.wall==='right'?distance:art.wall==='left'?-distance:0)];
 pos[0]=clamp(pos[0],bounds.minX,bounds.maxX);pos[2]=clamp(pos[2],bounds.minZ,bounds.maxZ);
 if(art.wall==='front')pos[2]=clamp(pos[2]+swing,bounds.minZ,bounds.maxZ);else pos[0]=clamp(pos[0]+swing,bounds.minX,bounds.maxX);
 return {position:pos,target};
}
// Aiming a little below the work lifts it into the upper part of a portrait frame, above the
// caption: 0.21 × distance centres the work about 27% from the top with the 50° lens.
const aimBelow=(centre,distance)=>[centre[0],centre[1]-distance*.21,centre[2]];
// The camera walks from where the last shot ended instead of cutting to the next work.
// `obstacles` ({x,z,r}, from objectObstacles) are floor works the walk between shots must go
// around: a straight line from one wall to another can pass through a sculpture.
export function reelCamera(time,works,room,style,timeline=DEFAULT_TIMELINE,obstacles=[]){
 const shot=reelShot(time,works,timeline),view=reelView(shot,room,style),into=time-shot.start,transition=timeline.transition??REEL_TRANSITION;
 if(shot.type==='intro'||into>=transition)return {shot,view};
 const previous=reelShot(Math.max(0,shot.start-1e-6),works,timeline),from=reelView({...previous,progress:1},room,style),k=ease(into/transition);
 return {shot,view:{position:avoid(lerp(from.position,view.position,k),obstacles,playerBounds(room)),target:lerp(from.target,view.target,k)}};
}
// Pushes a camera point out of every obstacle circle, sideways from the obstacle's centre.
export function avoid(position,obstacles,bounds){
 let [x,y,z]=position;
 for(const {x:ox,z:oz,r} of obstacles){const dx=x-ox,dz=z-oz,d=Math.hypot(dx,dz);if(d>=r)continue;const ux=d>1e-6?dx/d:1,uz=d>1e-6?dz/d:0;x=ox+ux*r;z=oz+uz*r;}
 return [clamp(x,bounds.minX,bounds.maxX),y,clamp(z,bounds.minZ,bounds.maxZ)];
}
// Instagram covers the bottom ~20% (caption, account, audio) and the right edge (buttons), so
// all text sits between 14% and 72% of the height and inside the left 85% of the width.
export function textLayout(w,h){return {left:w*.07,maxWidth:w*.74,top:h*.47,bottom:h*.72};}
export const textAlpha=(time,start,end)=>clamp(Math.min((time-start-.15)/.5,(end-time)/.4),0,1);
export const formatInfo=mime=>({ext:mime.startsWith('video/mp4')?'mp4':'webm',instagram:mime.startsWith('video/mp4')});
function mimeType(audio=false){return (audio?['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']:['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm']).find(type=>MediaRecorder.isTypeSupported(type))||'';}
const SERIF='"Noto Serif KR","EB Garamond",Georgia,serif',SANS='"Noto Sans KR",system-ui,sans-serif';
// Breaks at spaces, and inside a word only when the word alone is wider than the line (long
// Korean titles often have no spaces). Text past the last line ends in an ellipsis.
export function wrapLines(text,maxWidth,measure,maxLines=3){
 const lines=[];let line='';
 const push=value=>{lines.push(value);return lines.length<maxLines;};
 for(const word of String(text||'').split(/\s+/).filter(Boolean)){
  const next=line?line+' '+word:word;
  if(measure(next)<=maxWidth){line=next;continue;}
  if(line){if(!push(line))return ellipsis(lines,word,maxWidth,measure);line='';}
  let rest=word;
  while(measure(rest)>maxWidth){let cut=1;while(cut<rest.length&&measure(rest.slice(0,cut+1))<=maxWidth)cut++;if(!push(rest.slice(0,cut)))return ellipsis(lines,rest.slice(cut),maxWidth,measure);rest=rest.slice(cut);}
  line=rest;
 }
 if(line)lines.push(line);
 return lines;
}
function ellipsis(lines,more,maxWidth,measure){
 if(!more)return lines;let last=lines.at(-1);
 while(last&&measure(last+'…')>maxWidth)last=last.slice(0,-1).trimEnd();
 lines[lines.length-1]=last+'…';return lines;
}
function textLines(ctx,text,x,y,maxWidth,lineHeight,maxLines=3){
 const lines=wrapLines(text,maxWidth,value=>ctx.measureText(value).width,maxLines);
 lines.forEach((line,i)=>ctx.fillText(line,x,y+i*lineHeight));
 return lines.length;
}
// Year and medium under the artist, when the staff ask for them.
export const workDetail=work=>[work.year,work.medium].map(value=>String(value||'').trim()).filter(Boolean).join(' · ');
// A dark-museum finish: a soft vignette and fine film grain. The grain is one tile drawn at a
// new offset each frame, cheap enough for 1080p.
let grainTile=null;
function grain(){
 if(grainTile)return grainTile;grainTile=document.createElement('canvas');grainTile.width=grainTile.height=256;
 const ctx=grainTile.getContext('2d'),image=ctx.createImageData(256,256);
 for(let i=0;i<image.data.length;i+=4){const v=Math.random()*255;image.data[i]=image.data[i+1]=image.data[i+2]=v;image.data[i+3]=255;}
 ctx.putImageData(image,0,0);return grainTile;
}
export function filmLook(canvas){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const v=ctx.createRadialGradient(w/2,h*.45,Math.min(w,h)*.35,w/2,h*.45,Math.hypot(w,h)*.6);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.42)');
 ctx.fillStyle=v;ctx.fillRect(0,0,w,h);
 ctx.save();ctx.globalAlpha=.05;ctx.globalCompositeOperation='overlay';const tile=grain(),scale=Math.max(1,w/720);
 ctx.translate(-Math.random()*256*scale,-Math.random()*256*scale);ctx.scale(scale,scale);ctx.fillStyle=ctx.createPattern(tile,'repeat');ctx.fillRect(0,0,w/scale+256,h/scale+256);ctx.restore();
}
export function overlay(canvas,shot,time,total,{title,subtitle,dates,details=false}){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,s=w/720,box=textLayout(w,h);
 const shade=ctx.createLinearGradient(0,h*.36,0,h*.84);shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(.45,'rgba(0,0,0,.5)');shade.addColorStop(1,'rgba(0,0,0,.28)');ctx.fillStyle=shade;ctx.fillRect(0,h*.36,w,h*.48);
 ctx.save();ctx.globalAlpha=textAlpha(time,shot.start,shot.end);ctx.fillStyle='#fff';ctx.textBaseline='top';
 let y=box.top;
 ctx.font=`500 ${Math.round(17*s)}px ${SANS}`;ctx.letterSpacing=`${Math.round(3*s)}px`;
 ctx.fillText(shot.type==='art'?`UNFRAME · ${shot.index+1} / ${total}`:'UNFRAME · VIRTUAL GALLERY',box.left,y);ctx.letterSpacing='0px';y+=38*s;
 ctx.font=`600 ${Math.round(44*s)}px ${SERIF}`;
 y+=textLines(ctx,shot.type==='art'?shot.work.title:title,box.left,y,box.maxWidth,54*s,2)*54*s+10*s;
 ctx.font=`400 ${Math.round(23*s)}px ${SANS}`;ctx.fillStyle='rgba(255,255,255,.88)';
 const detail=shot.type==='art'?shot.work.artist:shot.type==='end'?dates:subtitle;
 y+=textLines(ctx,detail,box.left,y,box.maxWidth,32*s,2)*32*s;
 if(shot.type==='art'&&details&&workDetail(shot.work)){y+=6*s;ctx.font=`400 ${Math.round(19*s)}px ${SANS}`;ctx.fillStyle='rgba(255,255,255,.72)';y+=textLines(ctx,workDetail(shot.work),box.left,y,box.maxWidth,27*s,2)*27*s;}
 if(shot.type==='end'){y+=22*s;ctx.font=`500 ${Math.round(22*s)}px ${SANS}`;ctx.fillStyle='#fff';ctx.fillText('@unframe.kr',box.left,y);y+=32*s;ctx.font=`400 ${Math.round(19*s)}px ${SANS}`;ctx.fillStyle='rgba(255,255,255,.8)';ctx.fillText('버추얼 갤러리는 프로필 링크에서',box.left,y);}
 ctx.restore();
}
// The beat style's captions: a short line at the top (count and artist) and the title at the
// bottom, both inside Instagram's safe area, so the middle of the frame stays on the work.
export const BAND_LAYOUT={top:.115,bottom:.8};
export function bandOverlay(canvas,shot,time,total,{title,subtitle,dates,details=false}){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,s=w/720,box=textLayout(w,h);
 const top=ctx.createLinearGradient(0,0,0,h*.3);top.addColorStop(0,'rgba(0,0,0,.55)');top.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=top;ctx.fillRect(0,0,w,h*.3);
 const low=ctx.createLinearGradient(0,h*.56,0,h);low.addColorStop(0,'rgba(0,0,0,0)');low.addColorStop(.45,'rgba(0,0,0,.5)');low.addColorStop(1,'rgba(0,0,0,.62)');ctx.fillStyle=low;ctx.fillRect(0,h*.56,w,h*.44);
 ctx.save();ctx.globalAlpha=textAlpha(time,shot.start,shot.end);ctx.fillStyle='#fff';ctx.textBaseline='top';
 let y=h*BAND_LAYOUT.top;
 ctx.font=`500 ${Math.round(17*s)}px ${SANS}`;ctx.letterSpacing=`${Math.round(3*s)}px`;
 ctx.fillText(shot.type==='art'?`UNFRAME · ${shot.index+1} / ${total}`:'UNFRAME · VIRTUAL GALLERY',box.left,y);ctx.letterSpacing='0px';y+=34*s;
 const upper=shot.type==='art'?shot.work.artist:shot.type==='intro'?subtitle:'';
 if(upper){ctx.font=`400 ${Math.round(24*s)}px ${SANS}`;ctx.fillStyle='rgba(255,255,255,.9)';textLines(ctx,upper,box.left,y,box.maxWidth,32*s,1);}
 // The bottom block is measured first so it ends at the band's bottom edge whatever its length.
 const heading=shot.type==='art'?shot.work.title:title,note=shot.type==='art'?(details?workDetail(shot.work):''):shot.type==='end'?dates:'';
 ctx.font=`600 ${Math.round(44*s)}px ${SERIF}`;const lines=wrapLines(heading,box.maxWidth,value=>ctx.measureText(value).width,2);
 ctx.font=`400 ${Math.round(20*s)}px ${SANS}`;const noteLines=note?wrapLines(note,box.maxWidth,value=>ctx.measureText(value).width,2):[];
 const extra=shot.type==='end'?68*s:0;
 y=h*BAND_LAYOUT.bottom-(lines.length*54*s+(noteLines.length?10*s+noteLines.length*28*s:0)+extra);
 ctx.font=`600 ${Math.round(44*s)}px ${SERIF}`;ctx.fillStyle='#fff';lines.forEach((line,i)=>ctx.fillText(line,box.left,y+i*54*s));y+=lines.length*54*s;
 if(noteLines.length){y+=10*s;ctx.font=`400 ${Math.round(20*s)}px ${SANS}`;ctx.fillStyle='rgba(255,255,255,.78)';noteLines.forEach((line,i)=>ctx.fillText(line,box.left,y+i*28*s));y+=noteLines.length*28*s;}
 if(shot.type==='end'){y+=14*s;ctx.font=`500 ${Math.round(22*s)}px ${SANS}`;ctx.fillStyle='#fff';ctx.fillText('@unframe.kr',box.left,y);y+=30*s;ctx.font=`400 ${Math.round(18*s)}px ${SANS}`;ctx.fillStyle='rgba(255,255,255,.8)';ctx.fillText('버추얼 갤러리는 프로필 링크에서',box.left,y);}
 ctx.restore();
}
// The B-roll style's cards on black: the artist's name revealed beat by beat, a work's title, and
// the end card with a QR code to the gallery. `beat` sets the pace of the reveal.
export function nameTokens(name){
 const words=String(name||'').trim().split(/\s+/).filter(Boolean);
 // A one-word name (most Korean names) is revealed a character at a time.
 return words.length===1&&[...words[0]].length<=8?{tokens:[...words[0]],joiner:''}:{tokens:words,joiner:' '};
}
const punch=(ctx,w,h,age)=>{const k=1+.07*Math.max(0,1-age/.16);ctx.translate(w/2,h/2);ctx.scale(k,k);ctx.translate(-w/2,-h/2);};
export function brollCard(canvas,shot,time,{artist,total,beat,qr}){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,s=w/720,box=textLayout(w,h),age=time-shot.start;
 ctx.fillStyle='#0b0b0b';ctx.fillRect(0,0,w,h);ctx.save();ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
 if(shot.kind==='name'){
  const {tokens,joiner}=nameTokens(artist),unit=Math.min(beat,(shot.end-shot.start)/(tokens.length+1)),shown=Math.min(tokens.length,1+Math.floor(age/unit)),text=tokens.slice(0,shown).join(joiner);
  ctx.font=`500 100px ${SANS}`;const size=Math.min(108*s,100*w*.84/Math.max(1,ctx.measureText(tokens.join(joiner)).width));
  punch(ctx,w,h,age-(shown-1)*unit);ctx.font=`500 ${Math.round(size)}px ${SANS}`;ctx.fillText(text,w/2,h*.47);
  if(shown===tokens.length){ctx.globalAlpha=clamp((age-(shown-1)*unit-.1)/.25,0,1);ctx.font=`500 ${Math.round(17*s)}px ${SANS}`;ctx.letterSpacing=`${Math.round(5*s)}px`;ctx.fillText('VIRTUAL GALLERY · UNFRAME',w/2,h*.47+size*.75);ctx.letterSpacing='0px';}
 }else if(shot.kind==='card'){
  punch(ctx,w,h,age);
  ctx.font=`500 ${Math.round(19*s)}px ${SANS}`;ctx.letterSpacing=`${Math.round(4*s)}px`;ctx.globalAlpha=.75;ctx.fillText(`${String(shot.index+1).padStart(2,'0')} / ${String(total).padStart(2,'0')}`,w/2,h*.38);ctx.letterSpacing='0px';ctx.globalAlpha=1;
  ctx.font=`600 ${Math.round(66*s)}px ${SERIF}`;const lines=wrapLines(shot.work.title||'',box.maxWidth*1.08,value=>ctx.measureText(value).width,3);
  lines.forEach((line,i)=>ctx.fillText(line,w/2,h*.47+(i-(lines.length-1)/2)*78*s));
 }else{
  ctx.globalAlpha=clamp(age/.35,0,1);
  ctx.font=`500 ${Math.round(17*s)}px ${SANS}`;ctx.letterSpacing=`${Math.round(5*s)}px`;ctx.fillText('VIRTUAL GALLERY · UNFRAME',w/2,h*.25);ctx.letterSpacing='0px';
  ctx.font=`500 ${Math.round(60*s)}px ${SANS}`;textLines(ctx,artist,w/2,h*.31,box.maxWidth*1.1,70*s,2);
  if(qr){const size=Math.round(250*s),cell=size/qr.count,x0=Math.round(w/2-size/2),y0=Math.round(h*.46),pad=Math.round(16*s);ctx.fillStyle='#fff';ctx.fillRect(x0-pad,y0-pad,size+pad*2,size+pad*2);ctx.fillStyle='#0b0b0b';for(let r=0;r<qr.count;r++)for(let c=0;c<qr.count;c++)if(qr.dark(r,c))ctx.fillRect(Math.floor(x0+c*cell),Math.floor(y0+r*cell),Math.ceil(cell),Math.ceil(cell));ctx.fillStyle='#fff';}
  ctx.font=`500 ${Math.round(24*s)}px ${SANS}`;ctx.fillText('@unframe.kr',w/2,h*.46+(qr?290:40)*s);
  ctx.font=`400 ${Math.round(19*s)}px ${SANS}`;ctx.globalAlpha*=.8;ctx.fillText('버추얼 갤러리는 프로필 링크에서',w/2,h*.46+(qr?326:76)*s);
 }
 ctx.restore();
}
// The split style's caption sits on a dark plate between the two panels.
export function splitOverlay(canvas,shot,time,total,{title,subtitle,details=false},plate){
 const ctx=canvas.getContext('2d'),w=canvas.width,s=w/720,box=textLayout(w,canvas.height);
 ctx.fillStyle='#0e0e0e';ctx.fillRect(plate.x,plate.y,plate.w,plate.h);
 ctx.save();ctx.globalAlpha=textAlpha(time,shot.start,shot.end);ctx.fillStyle='#fff';ctx.textBaseline='top';
 let y=plate.y+plate.h*.14;
 ctx.font=`500 ${Math.round(15*s)}px ${SANS}`;ctx.letterSpacing=`${Math.round(3*s)}px`;ctx.fillText(shot.type==='art'?`UNFRAME · ${shot.index+1} / ${total}`:'UNFRAME · VIRTUAL GALLERY',box.left,y);ctx.letterSpacing='0px';y+=28*s;
 ctx.font=`600 ${Math.round(34*s)}px ${SERIF}`;y+=textLines(ctx,shot.type==='art'?shot.work.title:title,box.left,y,box.maxWidth,42*s,1)*42*s+6*s;
 ctx.font=`400 ${Math.round(19*s)}px ${SANS}`;ctx.fillStyle='rgba(255,255,255,.85)';
 const line=shot.type==='art'?[shot.work.artist,details?workDetail(shot.work):''].filter(Boolean).join(' · '):subtitle;
 textLines(ctx,line,box.left,y,box.maxWidth,26*s,1);
 ctx.restore();
}
export function openReelStudio({room,artworks,exhibition,settings,galleryId=''}){
 if(!document.querySelector('link[data-reel-fonts]')){const link=document.createElement('link');link.rel='stylesheet';link.href='https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500&family=Noto+Serif+KR:wght@600&display=swap';link.dataset.reelFonts='';document.head.append(link);}
 const dialog=document.createElement('dialog');dialog.className='reel-dialog';dialog.setAttribute('aria-labelledby','reel-heading');
 const date=exhibition.startDate&&exhibition.endDate?`${exhibition.startDate.replaceAll('-','.')} — ${exhibition.endDate.replaceAll('-','.')}`:'';
 const supported=window.MediaRecorder?mimeType():'',format=supported?formatInfo(supported):null;
 const formatNote=!supported?'이 브라우저는 영상 저장을 지원하지 않습니다. 최신 크롬, 파이어폭스나 사파리에서 만들어주세요.':format.instagram?'MP4로 저장되어 인스타그램에 바로 올릴 수 있습니다.':'이 브라우저는 WebM으로만 저장합니다. 인스타그램에 올리려면 최신 크롬이나 사파리에서 만들거나 MP4로 변환해주세요.';
 const LIVE_NOTE=' 이 브라우저는 화면을 재생하며 촬영하므로 촬영 중에는 이 화면을 열어두세요.';
 dialog.innerHTML=`<div class="reel-shell"><header class="reel-head"><div><span>UNFRAME / VIRTUAL GALLERY</span><h2 id="reel-heading">전시 릴스 만들기</h2><p data-lead>저장된 갤러리로 30초 영상을 만듭니다.</p></div><button type="button" data-close aria-label="릴스 제작 닫기">닫기 ×</button></header><div class="reel-body"><div class="reel-preview"><canvas width="360" height="640" aria-label="릴스 미리보기"></canvas><p data-preview-label>작품을 선택하고 미리보기를 시작하세요.</p></div><div class="reel-settings"><label>영상 종류<select data-mode><option value="reel">릴스 · 30초 · 세로 (인스타그램)</option><option value="tour">투어 영상 · 약 50초 · 가로 (유튜브 · 홈페이지)</option></select></label><label class="reel-check" data-vertical-wrap hidden><input type="checkbox" data-vertical> 세로로 만들기</label><label>전시 제목<input data-title maxlength="100" value="${e(exhibition.title||settings.title||'')}"></label><label>소개 문구 <small>선택</small><input data-subtitle maxlength="100" value="${e(settings.artistName||'')}"></label><label>전시 기간 <small>선택</small><input data-dates maxlength="100" value="${e(date)}"></label><label data-style-wrap>촬영 스타일<select data-style><option value="auto">자동 · 작가마다 다르게</option>${Object.entries(REEL_STYLES).map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select><small data-style-note></small></label><label class="reel-check" data-others-wrap hidden><input type="checkbox" data-others checked> 엔딩에 갤러리의 다른 작품도 보여주기 (최대 6점, 영상이 조금 길어집니다)</label><label class="reel-check"><input type="checkbox" data-details> 작품 연도·재료 표시</label><label class="reel-check"><input type="checkbox" data-film checked> 필름 톤 (비네팅 · 그레인)</label><fieldset class="reel-music"><legend>음악 <small>선택</small></legend><select data-music aria-label="음악"><option value="">음악 없음</option><optgroup label="UP 곡 · 언프레임 발행" data-up></optgroup><option value="file">내 음악 파일 올리기…</option></select><input type="file" data-music-file accept="audio/*" hidden><canvas data-wave width="640" height="72" hidden aria-label="음악 파형 · 눌러서 시작점 바꾸기"></canvas><label class="reel-check"><input type="checkbox" data-beat checked> 박자에 맞춰 장면 바꾸기</label><p data-music-info>시중 음원은 인스타그램에서 음소거될 수 있습니다. UP 곡이나 사용 허락을 받은 곡을 쓰세요.</p></fieldset><fieldset><legend>영상에 담을 작품</legend><p data-max>최대 ${REEL_MAX_WORKS}점 · 선택 순서대로 촬영합니다.</p><div data-works>${artworks.map((art,i)=>`<label class="reel-work"><input type="checkbox" value="${e(art.id)}" ${i<3?'checked':''}><span>${e(art.title||'제목 없음')}<small>${e(art.artist||'')}</small></span></label>`).join('')}</div><ol class="reel-order" data-order aria-label="촬영 순서"></ol></fieldset><label>영상 크기<select data-size><option value="720">720 × 1280 · 권장</option><option value="1080">1080 × 1920 · 고화질</option></select></label><label>프레임<select data-rate><option value="30">30fps · 기본</option><option value="60">60fps · 더 부드럽게 (만드는 데 약 2배 걸림)</option></select></label><p class="reel-note"><span data-format-note>${formatNote}${supported?LIVE_NOTE:''}</span> 음악을 고르지 않으면 소리 없이 저장됩니다(인스타그램에서 추가할 수 있습니다). 다크 뮤지엄 조명 갤러리에서 찍으면 더 고급스럽게 나옵니다.</p><div class="reel-actions"><button type="button" data-preview>미리보기</button><button type="button" data-record ${supported||window.VideoEncoder?'':'disabled'}>영상 만들기</button><button type="button" data-cancel hidden>취소</button><a data-download hidden>영상 다운로드</a></div><progress data-progress max="30" value="0" aria-label="촬영 진행률"></progress><p class="reel-status" role="status" aria-live="polite" data-status></p><video data-video controls playsinline hidden></video><fieldset class="reel-post" data-post><legend>인스타그램 게시용</legend><p>커버 이미지와 본문을 만듭니다. 프로필 그리드에서는 커버의 가운데 3:4만 보이므로 글자와 작품을 그 안에 둡니다. 업로드할 때 커버 편집 → 카메라 롤에서 추가로 고르세요.</p><div class="reel-post-row"><label>커버<select data-cover-style>${Object.entries(COVER_STYLES).map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select></label><label>작품<select data-cover-work></select></label></div><div class="reel-actions"><button type="button" data-cover>커버 만들기</button><a data-cover-download hidden>커버 다운로드 (PNG)</a></div><img class="reel-cover" data-cover-image alt="" hidden><label class="reel-caption">본문 <small>고쳐서 쓸 수 있습니다</small><textarea data-caption rows="14" spellcheck="false"></textarea></label><div class="reel-actions"><button type="button" data-caption-copy>본문 복사</button><button type="button" data-caption-save>본문 파일로 저장</button><button type="button" data-caption-reset>본문 다시 만들기</button></div></fieldset></div></div></div>`;
 document.body.append(dialog);const $=q=>dialog.querySelector(q),canvas=$('canvas'),status=$('[data-status]'),progress=$('progress'),boxes=[...dialog.querySelectorAll('[data-works] input')];
 let selected=boxes.filter(x=>x.checked).map(x=>x.value),busy=false,abort=null,url='';
 const titleOf=id=>artworks.find(art=>art.id===id)?.title||'제목 없음';
 let captionEdited=false,coverUrl='';
 const showOrder=()=>{
  fillCoverWorks();writeCaption();
  const list=$('[data-order]');
  list.innerHTML=selected.length?selected.map((id,i)=>`<li><span>${i+1}. ${e(titleOf(id))}</span><button type="button" data-move="-1" data-index="${i}" aria-label="${e(titleOf(id))} 앞으로" ${i?'':'disabled'}>↑</button><button type="button" data-move="1" data-index="${i}" aria-label="${e(titleOf(id))} 뒤로" ${i<selected.length-1?'':'disabled'}>↓</button></li>`).join(''):'<li class="reel-order-empty">선택한 작품이 없습니다.</li>';
 };
 $('[data-order]').onclick=event=>{
  const button=event.target.closest('[data-move]');if(!button||busy)return;
  const i=Number(button.dataset.index),j=i+Number(button.dataset.move);if(j<0||j>=selected.length)return;
  [selected[i],selected[j]]=[selected[j],selected[i]];showOrder();save();
  const again=$(`[data-order] [data-index="${j}"][data-move="${button.dataset.move}"]`)||$(`[data-order] [data-index="${j}"]`);again?.focus();
  status.textContent=`촬영 순서: ${selected.map(titleOf).join(' → ')}`;
 };
 boxes.forEach(box=>box.addEventListener('change',()=>{if(box.checked){if(selected.length>=maxWorks()){box.checked=false;status.textContent=`작품은 최대 ${maxWorks()}점까지 선택할 수 있습니다.`;return;}selected.push(box.value);}else selected=selected.filter(id=>id!==box.value);showOrder();save();status.textContent=selected.length?`선택한 작품 ${selected.length}점`: '작품을 한 점 이상 선택해주세요.';}));
 // Runs once, from the close button directly or from the dialog's close event (Esc).
 let cleaned=false;const cleanup=()=>{if(cleaned)return;cleaned=true;if(abort)abort();room.endReel?.();audio?.close?.();if(url)URL.revokeObjectURL(url);if(coverUrl)URL.revokeObjectURL(coverUrl);dialog.remove();};
 $('[data-close]').onclick=()=>{if(busy)return;dialog.close();cleanup();};dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});dialog.addEventListener('close',cleanup);
 // Frame-by-frame MP4 (reel-encoder.js) when this browser has an H.264 encoder; otherwise MediaRecorder.
 let canEncode=false;
 encoderPlan(720,1280,null).then(async plan=>{canEncode=!!plan;if(plan){const sound=await encoderPlan(720,1280,MIX).catch(()=>null);$('[data-format-note]').textContent=!sound?'한 프레임씩 그려 MP4로 저장합니다. 이 브라우저는 음악을 넣으면 화면을 재생하며 촬영하므로, 음악과 함께라면 최신 크롬에서 만드는 것이 가장 부드럽습니다.':sound.audioMux==='opus'?'한 프레임씩 그려 MP4로 저장합니다. 컴퓨터가 느려도 끊기지 않습니다. 이 브라우저는 소리를 Opus로 넣습니다(크롬은 AAC).':'한 프레임씩 그려 MP4로 저장합니다. 컴퓨터가 느려도 끊기지 않고, 인스타그램에 바로 올릴 수 있습니다.';}if(!busy)$('[data-record]').disabled=!(supported||canEncode);});
 function setBusy(value){busy=value;dialog.querySelectorAll('input, select, [data-preview], [data-record], [data-close], [data-order] button').forEach(el=>el.disabled=value||(el.matches('[data-record]')&&!(supported||canEncode)));$('[data-cancel]').hidden=!value;if(!value)showOrder();}
 const fields=()=>({title:$('[data-title]').value,subtitle:$('[data-subtitle]').value,dates:$('[data-dates]').value,details:$('[data-details]').checked});
 // ---- 영상 종류: 릴스(30초 세로) / 투어 영상(약 50초 가로) ----
 const tourMode=()=>$('[data-mode]').value==='tour',landscape=()=>tourMode()&&!$('[data-vertical]').checked;
 function maxWorks(){return tourMode()?TOUR_MAX_WORKS:REEL_MAX_WORKS;}
 const seed=galleryId||exhibition.id||exhibition.title||'';
 const chosenStyle=()=>{const value=$('[data-style]').value;return value==='auto'?autoStyle(seed):value;};
 // The B-roll cut sheet: the chosen works on the music's beat grid, with the gallery's other works
 // (those that have loaded) for its close when that is ticked. Its length runs a little past 30s.
 function brollCuts(info,works){
  const onBeat=!!music&&$('[data-beat]').checked,others=$('[data-others]').checked?info.works.filter(work=>!selected.includes(work.id)&&info.assets[work.id]==='ready'&&(work.kind!=='object'||work.placement)):[];
  return brollSheet(works,{bpm:onBeat?music.bpm:null,phase:onBeat?music.phase:0,seed,others});
 }
 function videoLength(){
  if(tourMode())return tourTimeline(tourScenes(selected.map(id=>{const art=artworks.find(work=>work.id===id)||{};return {id,kind:art.kind||'flat',wall:art.wall};}))).total;
  if(chosenStyle()==='broll')try{const info=room.reelInfo(),works=selected.map(id=>info.works.find(work=>work.id===id)).filter(Boolean);if(works.length)return brollCuts(info,works).total;}catch{}
  return REEL_DURATION;
 }
 const STYLE_NOTES={tour:'입구에서 작품 앞으로 걸어가며 촬영합니다.',detail:'작품 가까이에서 천천히 촬영합니다.',beat:'박자마다 앵글이 바뀌는 짧은 컷으로 이어집니다. 글자는 위아래에 들어갑니다.',split:'위아래 두 화면이 한 작품을 함께 보여줍니다. 전체와 디테일, 두 곳의 디테일, 줌과 다른 앵글을 작품마다 바꿔 씁니다.',broll:'음악 박자에 맞춘 빠른 편집. 작가명·작품명 카드, 흔들림 없이 흐르는 카메라, 조명이 켜지는 오프닝, 작품별 디테일과 공간 전체로 빠지는 장면 위로 디졸브되는 QR 엔딩. 음악을 넣으면 가장 잘 어울립니다.'};
 const showStyle=()=>{const style=chosenStyle();$('[data-style-note]').textContent=($('[data-style]').value==='auto'?`이 갤러리: ${REEL_STYLES[style]} · `:'')+STYLE_NOTES[style];$('[data-others-wrap]').hidden=tourMode()||style!=='broll';if(!busy){$('[data-progress]').max=videoLength();$('[data-preview-label]').textContent=shapeLabel();}writeCaption();};
 $('[data-style]').addEventListener('change',showStyle);$('[data-others]').addEventListener('change',showStyle);$('[data-beat]').addEventListener('change',()=>writeCaption());
 function syncMode(){
  const tour=tourMode();$('[data-vertical-wrap]').hidden=!tour;$('[data-post]').hidden=tour;$('[data-style-wrap]').hidden=tour;$('[data-lead]').textContent=tour?'저장된 갤러리를 걸으며 안내하는 투어 영상을 만듭니다.':'저장된 갤러리로 30초 영상을 만듭니다.';
  $('[data-max]').textContent=tour?`최대 ${maxWorks()}점 · 벽별로 묶어 선택 순서대로 촬영합니다.`:`최대 ${maxWorks()}점 · 선택 순서대로 촬영합니다.`;
  const size=$('[data-size]');size.options[0].textContent=landscape()?'1280 × 720 · 권장':'720 × 1280 · 권장';size.options[1].textContent=landscape()?'1920 × 1080 · 고화질':'1080 × 1920 · 고화질';
  if(selected.length>maxWorks()){for(const id of selected.slice(maxWorks())){const box=boxes.find(b=>b.value===id);if(box)box.checked=false;}selected=selected.slice(0,maxWorks());showOrder();}
  canvas.style.aspectRatio=landscape()?'16/9':'9/16';canvas.style.width=landscape()?'100%':'';
  $('[data-progress]').max=videoLength();if(music)analyse(music.start);
  $('[data-preview-label]').textContent=shapeLabel();showStyle();
 }
 const shapeLabel=()=>`${Math.round(videoLength())}초 · ${landscape()?'16:9':'9:16'}`;
 // ---- 설정 기억: 전시별로 이 브라우저에 저장 (음악은 파일이라 저장하지 않음) ----
 const storeKey=`unframe-reel:${exhibition.id||exhibition.title||settings.title||'gallery'}`;
 const SAVED={mode:'value',vertical:'checked',title:'value',subtitle:'value',dates:'value',style:'value',size:'value',rate:'value',beat:'checked',details:'checked',film:'checked',others:'checked'};
 function save(){try{const data={selected};for(const [key,prop] of Object.entries(SAVED))data[key]=$(`[data-${key}]`)[prop];localStorage.setItem(storeKey,JSON.stringify(data));}catch{}}
 function restore(){
  let data;try{data=JSON.parse(localStorage.getItem(storeKey)||'null');}catch{}if(!data)return;
  for(const [key,prop] of Object.entries(SAVED)){const el=$(`[data-${key}]`);if(el&&key in data&&(prop!=='value'||el.tagName!=='SELECT'||[...el.options].some(o=>o.value===data[key])))el[prop]=data[key];}
  if(Array.isArray(data.selected)){selected=data.selected.filter(id=>boxes.some(box=>box.value===id));boxes.forEach(box=>box.checked=selected.includes(box.value));}
 }
 $('[data-mode]').onchange=()=>{syncMode();save();};$('[data-vertical]').onchange=()=>{syncMode();save();};
 dialog.querySelectorAll('[data-title], [data-subtitle], [data-dates], [data-style], [data-size], [data-rate], [data-beat], [data-details], [data-film], [data-others]').forEach(el=>el.addEventListener('change',save));
 // ---- 음악: UP 곡 또는 올린 파일, 30초 구간, 박자 ----
 let audio=null,music=null,musicChoice='';
 const audioContext=()=>audio??=new (window.AudioContext||window.webkitAudioContext)();
 const clock=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
 function drawWave(){
  const wave=$('[data-wave]'),ctx=wave.getContext('2d'),w=wave.width,h=wave.height;wave.hidden=!music;if(!music)return;
  ctx.clearRect(0,0,w,h);const scale=w/music.duration,x0=music.start*scale,x1=Math.min(w,(music.start+videoLength())*scale);
  ctx.fillStyle='rgba(0,74,173,.12)';ctx.fillRect(x0,0,x1-x0,h);
  music.peaks.forEach((peak,i)=>{const x=i*w/music.peaks.length;ctx.fillStyle=x>=x0&&x<=x1?'#004aad':'#b9b5ab';const bar=Math.max(1,peak*h*.9);ctx.fillRect(x,(h-bar)/2,Math.max(1,w/music.peaks.length-1),bar);});
 }
 function analyse(start){
  music.start=clamp(start,0,Math.max(0,music.duration-videoLength()));
  const beat=detectBeat(music.samples,music.rate,music.start,Math.min(videoLength(),music.duration-music.start));
  music.bpm=beat.bpm;music.phase=beat.phase-music.start;music.gain=normalizeGain(music.samples,music.rate,music.start,Math.min(videoLength(),music.duration-music.start));
  $('[data-music-info]').textContent=`${music.name} · ${Math.round(music.bpm)} BPM · ${clock(music.start)}부터 ${Math.round(videoLength())}초 · 파형을 눌러 시작점을 바꿀 수 있습니다.`;drawWave();if(!busy){$('[data-progress]').max=videoLength();$('[data-preview-label]').textContent=shapeLabel();}
 }
 async function loadMusic(source,name,fallback){
  const select=$('[data-music]'),info=$('[data-music-info]');select.disabled=true;info.textContent='음악을 불러오고 있습니다…';
  try{
   const buffer=await decodeMusic(audioContext(),source,fallback),samples=monoSamples(buffer);
   music={buffer,name,samples,rate:buffer.sampleRate,duration:buffer.duration,peaks:waveformPeaks(samples,160),start:0};
   analyse(loudestWindow(samples,buffer.sampleRate,Math.round(videoLength())));musicChoice=select.value;
  }catch(error){music=null;musicChoice='';select.value='';info.textContent=error.message;drawWave();}
  finally{select.disabled=busy;}
 }
 let tracks=[];
 upTracks().then(list=>{tracks=list;$('[data-up]').innerHTML=list.map((track,i)=>`<option value="up:${i}">${e(track.title)}${track.artist?` · ${e(track.artist)}`:''}</option>`).join('');}).catch(()=>{$('[data-up]').remove();});
 $('[data-music]').onchange=event=>{
  const value=event.target.value;
  if(!value){music=null;musicChoice='';drawWave();$('[data-music-info]').textContent='음악 없이 저장됩니다.';return;}
  if(value==='file'){$('[data-music-file]').click();return;}
  const track=tracks[Number(value.slice(3))];if(track)loadMusic(track.url,track.title,track.original);
 };
 $('[data-music-file]').onchange=event=>{const file=event.target.files[0];if(file)loadMusic(file,file.name.replace(/\.[^.]+$/,''));else $('[data-music]').value=musicChoice;event.target.value='';};
 $('[data-wave]').onclick=event=>{if(!music||busy)return;const box=event.currentTarget.getBoundingClientRect();analyse((event.clientX-box.left)/box.width*music.duration-2);};
 // Plays the chosen window with a short fade in and a 2 second fade out; also feeds the recording.
 // The level is evened out (normalizeGain) and a limiter catches any peak the gain lifts too far.
 function musicGraph(context,outputs,length,at){
  const source=context.createBufferSource(),gain=context.createGain(),limiter=context.createDynamicsCompressor(),level=music.gain??1;
  limiter.threshold.value=-2;limiter.knee.value=0;limiter.ratio.value=20;limiter.attack.value=.003;limiter.release.value=.1;
  source.buffer=music.buffer;source.loop=music.duration<length;source.connect(gain);gain.connect(limiter);for(const output of outputs)limiter.connect(output);
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(level,at+.3);gain.gain.setValueAtTime(level,at+length-2);gain.gain.linearRampToValueAtTime(0,at+length);
  source.start(at,music.start);return {at,stop:()=>{try{source.stop();}catch{}source.disconnect();gain.disconnect();limiter.disconnect();}};
 }
 function playMusic(destination,length){const context=audioContext();return musicGraph(context,destination?[context.destination,destination]:[context.destination],length,context.currentTime+.08);}
 // The same mix rendered ahead of time for the frame-by-frame encoder (MIX).
 function renderMusic(length){const context=new OfflineAudioContext(MIX.numberOfChannels,Math.ceil(length*MIX.sampleRate),MIX.sampleRate);musicGraph(context,[context.destination],length,0);return context.startRendering();}
 async function run(record){
  if(busy)return;const info=room.reelInfo(),works=selected.map(id=>info.works.find(work=>work.id===id)).filter(Boolean);
  if(!works.length){status.textContent='작품을 한 점 이상 선택해주세요.';return;}
  const unavailable=works.filter(work=>info.assets[work.id]!=='ready');if(unavailable.length){status.textContent=`작품을 불러오지 못했거나 아직 로딩 중입니다: ${unavailable.map(work=>work.title).join(', ')}. 잠시 후 다시 시도하거나 작품을 확인해주세요.`;return;}
  const short=record?Number($('[data-size]').value):360,long=Math.round(short*16/9),wide=landscape(),width=short;
  setBusy(true);const plan=record?await encoderPlan(wide?long:short,wide?short:long,music?MIX:null,Number($('[data-rate]').value)||30):null,fps=plan?.fps||(record?Number($('[data-rate]').value)||30:30);
  if(record&&!plan&&(!supported||!canvas.captureStream)){setBusy(false);status.textContent='이 브라우저는 영상 저장을 지원하지 않습니다. 최신 크롬이나 파이어폭스에서 시도해주세요.';return;}
  canvas.width=wide?long:short;canvas.height=wide?short:long;
  save();const text=fields(),film=$('[data-film]').checked,obstacles=objectObstacles(info.works.filter(work=>work.placement).map(work=>work.placement)),style=chosenStyle(),withMusic=!!music,onBeat=withMusic&&$('[data-beat]').checked,tour=tourMode();
  const timeline=!tour&&onBeat?beatTimeline(music.bpm,music.phase,works.length):DEFAULT_TIMELINE,line=tour?tourTimeline(tourScenes(works),onBeat?{bpm:music.bpm,phase:music.phase}:null):null,broll=!tour&&style==='broll',cuts=broll?brollCuts(info,works):null,length=tour?line.total:broll?cuts.total:REEL_DURATION;
  const mime=record&&!plan?(withMusic?mimeType(true):supported):'',kind=plan?formatInfo('video/mp4'):mime?formatInfo(mime):format;
  let recorder,stream,chunks=[],started=0,frame=0,cancelled=false,player=null;progress.value=0;$('[data-preview-label]').textContent=record?'영상 촬영 중':'미리보기 재생 중';
  status.textContent='글꼴을 준비하고 있습니다…';
  await Promise.all([document.fonts.load(`600 44px ${SERIF}`),document.fonts.load(`400 23px ${SANS}`),document.fonts.load(`500 17px ${SANS}`)]).catch(()=>{});
  let qr=null;if(tour||broll){status.textContent='QR 코드를 만들고 있습니다…';qr=await qrFor(location.origin+location.pathname).catch(()=>null);}
  const tourInfo={title:text.title,artist:settings.artistName||exhibition.artists||'',dates:text.dates,qr};progress.max=length;
  status.textContent=plan?'영상을 만들고 있습니다. 다른 탭을 봐도 계속 진행됩니다.':record?'영상 촬영 중입니다. 화면을 열어두세요.':`${Math.round(length)}초 미리보기 중입니다.`;
  // Paints the frame for `time` (seconds) into the canvas: camera, film look, captions.
  const styled=!tour&&['beat','split'].includes(style),panels=splitPanels(canvas.width,canvas.height),styleCtx={...styleContext(seed,withMusic?music.bpm:null,obstacles),aspects:{top:panels.top.w/panels.top.h,bottom:panels.bottom.w/panels.bottom.h}};
  // B-roll: the cut sheet on the music's beat grid (or 100 BPM without music); the offline encoder
  // adds motion blur by averaging several renders across each frame's shutter when the camera moves.
  const brollInfo={artist:settings.artistName||exhibition.artists||works[0]?.artist||'',total:works.length,beat:cuts?.beat||.6,qr},blur=!!plan,sub=blur&&broll?Object.assign(document.createElement('canvas'),{width:canvas.width,height:canvas.height}):null;
  const card=broll?Object.assign(document.createElement('canvas'),{width:canvas.width,height:canvas.height}):null;
  // Renders a filmed shot at `time`, with motion blur when making the file (`span` bounds the shutter).
  const filmShot=(shot,time,span=shot)=>{
   const camera=t=>brollView(shot,t,info.room,{obstacles}),view=camera(time);
   let times=[time];
   if(sub){const half=1/(4*fps),a=camera(Math.max(span.start,time-half)),b=camera(Math.min(span.end-1e-4,time+half)),samples=Math.max(1,Math.min(6,Math.ceil(viewSpeed(a,b)/.0035)));times=shutterTimes(span,time,1/fps,samples);}
   if(times.length===1)room.renderReelFrame(canvas,view);
   else{const ctx=canvas.getContext('2d');times.forEach((t,i)=>{room.renderReelFrame(sub,camera(t));ctx.globalAlpha=1/(i+1);ctx.drawImage(sub,0,0);});ctx.globalAlpha=1;}
   if(film)filmLook(canvas);
  };
  const drawBroll=time=>{
   const shot=brollShot(cuts.sheet,time);room.reelLights(lightsLevel(shot,time,cuts.beat));
   // The end card dissolves in over the room, which keeps pulling back underneath.
   const dissolve=brollDissolve(cuts.sheet,time);
   if(dissolve){
    filmShot(dissolve.shot,time,{start:dissolve.shot.start,end:dissolve.shot.end+dissolve.shot.tail});
    brollCard(card,shot,time,brollInfo);const ctx=canvas.getContext('2d');ctx.globalAlpha=dissolve.alpha;ctx.drawImage(card,0,0);ctx.globalAlpha=1;return;
   }
   if(!brollView(shot,time,info.room,{obstacles}))return brollCard(canvas,shot,time,brollInfo);
   filmShot(shot,time);
   if(shot.kind==='hero')bandOverlay(canvas,{type:'art',work:shot.work,index:shot.index,start:shot.start,end:shot.end},time,works.length,text);
  };
  const draw=time=>{
   if(broll)drawBroll(time);
   else if(tour){const {shot,view}=tourCamera(time,line,info.room,canvas.width/canvas.height);if(view){room.renderReelFrame(canvas,view);if(film)filmLook(canvas);}else{const ctx=canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);}tourOverlay(canvas,shot,tourInfo);}
   else if(styled){
    const shot=reelShot(time,works,timeline),frame=styleFrame(style,time,shot,works,info.room,styleCtx);
    if(frame.split){
     const ctx=canvas.getContext('2d');ctx.fillStyle='#0e0e0e';ctx.fillRect(0,0,canvas.width,canvas.height);
     for(const {view,panel} of frame.views)room.renderReelFrame(canvas,view,panels[panel]);
     // Each shot opens with the panels wiping in from opposite sides.
     const k=Math.min(1,(frame.reveal||0)/.45),open=1-Math.pow(1-k,3),{top,bottom}=panels;
     if(open<1){ctx.fillRect(top.x+top.w*open,top.y,top.w*(1-open)+1,top.h);ctx.fillRect(bottom.x,bottom.y,bottom.w*(1-open),bottom.h);}
     if(film)filmLook(canvas);splitOverlay(canvas,shot,time,works.length,text,panels.plate);
    }else{room.renderReelFrame(canvas,frame.views[0].view);if(film)filmLook(canvas);bandOverlay(canvas,shot,time,works.length,text);}
   }
   else{const {shot,view}=reelCamera(time,works,info.room,style,timeline,obstacles);room.renderReelFrame(canvas,view);if(film)filmLook(canvas);overlay(canvas,shot,time,works.length,text);}
  };
  try{
   room.beginReel(canvas.width,canvas.height);
   if(plan){
    abort=()=>{cancelled=true;};
    let soundtrack=null;if(withMusic){status.textContent='음악을 영상 길이에 맞춰 섞고 있습니다…';soundtrack=await renderMusic(length);}
    status.textContent='영상을 만들고 있습니다. 다른 탭을 봐도 계속 진행됩니다.';
    const blob=await encodeReel({plan,canvas,length,draw,audioBuffer:soundtrack,isCancelled:()=>cancelled,onProgress:time=>{progress.value=time;}});
    finish(blob);return;
   }
   const destination=withMusic&&record?audioContext().createMediaStreamDestination():null;
   if(withMusic)await audioContext().resume();
   if(record){stream=new MediaStream([...canvas.captureStream(fps).getVideoTracks(),...(destination?destination.stream.getAudioTracks():[])]);recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:width===1080?8000000:4500000,...(withMusic?{audioBitsPerSecond:192000}:{})});recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};recorder.start();}
   // With music, the audio clock drives the pictures so the cuts stay on the beat.
   if(withMusic)player=playMusic(destination,length);
   await new Promise((resolve,reject)=>{
    abort=()=>{cancelled=true;cancelAnimationFrame(frame);reject(new Error('취소했습니다.'));};
    const tick=now=>{try{if(document.hidden)throw new Error('화면이 숨겨져 촬영을 중단했습니다. 이 화면을 열어둔 채 다시 시도해주세요.');if(!started)started=now;const time=Math.min(length,player?Math.max(0,audio.currentTime-player.at):(now-started)/1000);
     draw(time);
     progress.value=time;if(time>=length)resolve();else frame=requestAnimationFrame(tick);}catch(error){reject(error);}};frame=requestAnimationFrame(tick);
   });
   if(record){
    finish(await new Promise((resolve,reject)=>{recorder.onstop=()=>resolve(new Blob(chunks,{type:mime}));recorder.onerror=()=>reject(new Error('영상 저장에 실패했습니다.'));recorder.stop();}));
   }else status.textContent='미리보기가 끝났습니다. 설정을 바꾸거나 영상을 만들어보세요.';
   function finish(blob){
    if(!blob.size)throw new Error('영상이 비어 있습니다. 다시 시도해주세요.');
    if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(blob);const video=$('[data-video]'),download=$('[data-download]'),name=(artistName()||text.title||'reel').replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,60)+(tour?'_tour':'');
    video.src=url;video.hidden=false;download.href=url;download.download=`UNFRAME_${name}.${kind.ext}`;download.textContent=kind.instagram?'영상 다운로드 (MP4)':'영상 다운로드 (WebM · 인스타그램용은 MP4 변환 필요)';download.hidden=false;
    status.textContent=kind.instagram?'영상이 완성되었습니다. 재생해 확인한 뒤 다운로드하세요.':'영상이 완성되었습니다. 이 브라우저는 WebM으로 저장하므로 인스타그램에 올리기 전에 MP4로 변환해주세요.';
   }
  }catch(error){if(recorder&&recorder.state!=='inactive')recorder.stop();status.textContent=error.message||'촬영을 완료하지 못했습니다.';}
  finally{abort=null;player?.stop();room.reelLights?.(null);room.endReel();if(stream)stream.getTracks().forEach(track=>track.stop());setBusy(false);$('[data-preview-label]').textContent=cancelled?'촬영이 취소되었습니다.':shapeLabel();}
 }
 // ---- 인스타그램 게시용: 커버 이미지와 본문 ----
 function artistName(){return settings.artistName||exhibition.artists||'';}
 function postWorks(){try{const info=room.reelInfo();return selected.map(id=>info.works.find(work=>work.id===id)).filter(Boolean);}catch{return [];}}
 function fillCoverWorks(){const select=$('[data-cover-work]'),keep=select.value;select.innerHTML=selected.map(id=>`<option value="${e(id)}">${e(titleOf(id))}</option>`).join('');if(selected.includes(keep))select.value=keep;}
 // The caption follows the chosen works and their order until it is edited by hand.
 function writeCaption(force=false){
  if(captionEdited&&!force)return;
  const onBeat=!tourMode()&&!!music&&$('[data-beat]').checked&&['broll','beat','split'].includes(chosenStyle());
  $('[data-caption]').value=reelCaption({artist:artistName(),exhibition,works:postWorks(),note:settings.artistNote||'',onBeat});captionEdited=false;
 }
 $('[data-caption]').addEventListener('input',()=>{captionEdited=true;});
 $('[data-caption-reset]').onclick=()=>writeCaption(true);
 // The caption as a .txt beside the video and cover (same name), for posting several reels later.
 $('[data-caption-save]').onclick=()=>{
  const name=(artistName()||exhibition.title||'reel').replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,60),url=URL.createObjectURL(new Blob([$('[data-caption]').value],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');
  link.href=url;link.download=`UNFRAME_${name}_caption.txt`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  status.textContent=`본문을 ${link.download} 파일로 저장했습니다.`;
 };
 $('[data-caption-copy]').onclick=async()=>{try{await navigator.clipboard.writeText($('[data-caption]').value);status.textContent='본문을 복사했습니다. 인스타그램 캡션에 붙여 넣으세요.';}catch{$('[data-caption]').select();status.textContent='본문을 선택했습니다. 복사(⌘C 또는 Ctrl+C)해 붙여 넣으세요.';}};
 $('[data-cover]').onclick=async()=>{
  if(busy)return;const info=room.reelInfo(),work=info.works.find(item=>item.id===$('[data-cover-work]').value);
  if(!work){status.textContent='커버에 쓸 작품을 선택해주세요.';return;}
  if(info.assets[work.id]!=='ready'){status.textContent=`작품을 아직 불러오는 중입니다: ${work.title}. 잠시 후 다시 시도해주세요.`;return;}
  const style=$('[data-cover-style]').value,button=$('[data-cover]');button.disabled=true;status.textContent='커버를 만들고 있습니다…';
  try{
   await Promise.all([document.fonts.load(`600 56px ${SERIF}`),document.fonts.load(`500 96px ${SANS}`),document.fonts.load(`400 26px ${SANS}`)]).catch(()=>{});
   const cover=drawCover(document.createElement('canvas'),{style,artist:artistName(),title:exhibition.title||settings.title||'',dates:postDates(exhibition),venue:venueName(exhibition.location),rect:cardRect(work),fonts:{sans:SANS,serif:SERIF},render:(target,rect)=>room.renderReelFrame(target,coverView(work,style),rect)});
   const blob=await new Promise(resolve=>cover.toBlob(resolve,'image/png'));if(!blob)throw new Error('empty');
   if(coverUrl)URL.revokeObjectURL(coverUrl);coverUrl=URL.createObjectURL(blob);
   const image=$('[data-cover-image]'),link=$('[data-cover-download]'),name=(artistName()||exhibition.title||'reel').replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,60);
   image.src=coverUrl;image.alt=`${work.title} 커버 미리보기`;image.hidden=false;link.href=coverUrl;link.download=`UNFRAME_${name}_cover_${style}.png`;link.hidden=false;
   status.textContent='커버가 완성되었습니다. 다운로드해 릴스 커버로 쓰세요.';
  }catch{status.textContent='커버를 만들지 못했습니다. 다시 시도해주세요.';}
  finally{button.disabled=false;}
 };
 restore();syncMode();showOrder();showStyle();$('[data-preview-label]').textContent='작품을 선택하고 미리보기를 시작하세요.';
 $('[data-preview]').onclick=()=>run(false);$('[data-record]').onclick=()=>run(true);$('[data-cancel]').onclick=()=>abort?.();dialog.showModal();
 try{const info=room.reelInfo(),shot=reelShot(2,[]);room.renderReelFrame(canvas,reelView(shot,info.room,'tour'));if($('[data-film]').checked)filmLook(canvas);overlay(canvas,shot,2,0,fields());}catch{}
}
