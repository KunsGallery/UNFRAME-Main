import {bindPriceField} from './price-field.js';
import {copyPickerHTML,withCopiedDetails} from './artwork-form.js';
import {storedPrice} from './price.js';
import {demo,uploadImage,uploadModel,resolveImage,session,isStaff} from './store.js';
import {artistSession,artistLogin,artistLogout,getInvite,getSubmission,claimInvite,saveSubmissionSettings,saveSubmissionArtwork,deleteSubmissionArtwork,setSubmissionStatus,myGalleries,createRevision} from './submission-store.js';
import {STATUS,OWNERSHIP_NOTICE,EXPIRY_DAYS,daysLeft,artistCanEdit} from './submission-model.js';
import {studioState,studioError} from './artist-studio-model.js';
import {previewURL} from './virtual-embed.js';
import {prepareImage} from './image-prep.js';
import {framePickerHTML,bindFramePicker} from './frame-picker.js';
import {PAPER_FRAMES,MATS} from './virtual-model.js';
import {wallLabels,openWall} from './virtual-model.js';
import {THEMES,WALLS,FRAMES,LIGHTING,CEILINGS,SHAPES,SALE_STATUS,ROOMS,PLINTHS,emptyArtwork,wallColorOptions} from './virtual-model.js';
import {normalizeShape,bindShapeControls,normalizeKind,bindKindControls,spotOptions,syncPhotoSpots,reliefControlHTML,makePhotoRelief,storedModel,bindMuseumDefaults} from './artwork-form.js';
import {escapeHTML as e,imageURL} from './model.js';
import {$,toast,confirmDelete} from './ui.js';
// Invited artists upload here; nothing becomes public until UNFRAME staff approve it.
const id=decodeURIComponent(location.pathname.match(/^\/artist-studio\/([A-Za-z0-9]{22})\/?$/)?.[1]||'');
let user,submission,artworks=[],selected=null,busy=false,dirty=false,staffMode=false,welcome=false;
// ?as=staff opens the same editor for UNFRAME staff to pre-fill an upload before sending the link.
const wantsStaff=new URLSearchParams(location.search).get('as')==='staff';
const load_=id=>getSubmission(id,{staff:staffMode});
// Phones get the artwork form as a full-screen sheet and space settings folded away.
const phone=matchMedia('(max-width:820px)');
const canEdit=()=>staffMode?submission.status!=='submitted':artistCanEdit(submission.status);
const dateText=value=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric'}).format(new Date(value));
const badge=required=>`<small class="field-badge${required?'':' is-optional'}">${required?'필수':'선택'}</small>`;
const options=(map,value)=>Object.entries(map).map(([key,text])=>`<option value="${key}" ${key===value?'selected':''}>${e(text)}</option>`).join('');
const demoNote=()=>demo?'<div class="notice">샘플 체험 · 실제 Google 로그인과 저장은 수행하지 않습니다. 이 브라우저에만 저장됩니다.</div>':'';
// A popup for what the artist must not miss: save failures, a review request, the review result.
// Toasts vanish in seconds on a phone; this stays until it is closed.
function popup(title,body,{tone='info',action=''}={}){
 document.querySelector('.studio-popup')?.remove();
 const dialog=document.createElement('dialog');dialog.className=`studio-popup is-${tone}`;dialog.setAttribute('aria-labelledby','studio-popup-title');
 dialog.innerHTML=`<form method="dialog"><h2 id="studio-popup-title">${e(title)}</h2>${body.split('\n').map(line=>`<p>${e(line)}</p>`).join('')}<div class="actions">${action}<button class="button" value="close" autofocus>확인</button></div></form>`;
 document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();return dialog;
}
const shown=new Set();
addEventListener('beforeunload',event=>{if(dirty||busy){event.preventDefault();event.returnValue='';}});
async function load(){
 if(wantsStaff){
  staffMode=demo||await isStaff(await session());
  if(!staffMode){$('#main').innerHTML='<section class="studio-card"><h1>관리자 계정이 필요합니다</h1><p class="studio-lead">관리자 화면에서 Google 계정으로 로그인한 뒤 다시 열어주세요.</p><a class="button" href="/admin">관리자 화면으로</a></section>';return;}
  const data=await load_(id);if(!data)return unavailable();({submission,artworks}=data);return editor();
 }
 user=await artistSession();
 const invite=await getInvite(id);
 const state=studioState({invite,user});
 if(state==='editor'||state==='locked'){const data=await getSubmission(id);if(!data)return unavailable();({submission,artworks}=data);return editor();}
 if(state==='landing')return landing(invite);
 if(state==='signin')return signin();
 return unavailable();
}
function landing(invite){
 $('#main').innerHTML=`<section class="studio-card">${demoNote()}<p class="studio-kicker">UNFRAME · 버추얼 갤러리</p><h1>${e(invite.artistName)} 작가님, 초대합니다</h1><p class="studio-lead">「${e(invite.exhibitionTitle)}」 버추얼 갤러리에 작품을 직접 올려주세요.</p><div class="studio-ownership" role="note"><strong>처음 로그인한 Google 계정에 권한이 연결됩니다</strong><p>${e(OWNERSHIP_NOTICE.split('. ').slice(1).join('. '))}</p>${invite.invitedEmail?`<p>이 초대는 <b>${e(invite.invitedEmail)}</b> 계정으로만 사용할 수 있습니다.</p>`:''}</div><ul class="studio-steps"><li>작품 이미지와 정보를 올리고 3D 공간을 미리 볼 수 있습니다.</li><li>심사 요청 후 언프레임이 승인하면 공개됩니다.</li><li>마지막 수정 후 ${EXPIRY_DAYS}일 안에 승인되지 않으면 업로드 내용이 자동으로 삭제됩니다.</li><li>현재 기한: ${e(dateText(invite.expiresAt))}</li></ul><button class="button studio-primary" id="start-upload">업로드하기</button><p class="studio-hint">${user?`${e(user.email)} 계정으로 시작합니다.`:'버튼을 누르면 Google 로그인 창이 열립니다.'}</p><p id="studio-status" role="status"></p></section>`;
 $('#start-upload').onclick=async()=>{
  $('#start-upload').disabled=true;$('#studio-status').textContent='';
  try{if(!user)user=await artistLogin();await claimInvite(id);welcome=true;await load();}
  catch(error){$('#studio-status').textContent=studioError(error);$('#start-upload').disabled=false;}
 };
}
function signin(){
 $('#main').innerHTML=`<section class="studio-card">${demoNote()}<h1>업로드를 계속하려면 로그인해주세요</h1><p class="studio-lead">이미 이 링크로 업로드를 시작했다면, 처음 사용한 Google 계정으로 로그인하면 이어서 작업할 수 있습니다.</p><button class="button studio-primary" id="studio-signin">Google로 로그인</button><p id="studio-status" role="status"></p></section>`;
 $('#studio-signin').onclick=async()=>{try{user=await artistLogin();await load();}catch(error){$('#studio-status').textContent=studioError(error);}};
}
const approvedText=item=>`${dateText(item.settings.lastApproval.at)}에 올려주신 작품이 승인되어 버추얼 갤러리에 반영되었습니다. ${item.settings.published?'지금 공개 중입니다.':'공개는 언프레임이 전시 일정에 맞춰 엽니다.'}\n이 업로드 링크는 승인과 함께 닫혔습니다. 작품을 더 올리거나 고치려면 아래 '수정본 만들기'를 눌러주세요.`;
async function unavailable(){
 let galleries=[];try{if(user)galleries=await myGalleries();}catch{}
 // An approved upload is gone; the gallery it went into remembers it, so say so plainly.
 const approved=galleries.find(item=>item.settings.lastApproval?.submission===id);
 $('#main').innerHTML=`<section class="studio-card">${demoNote()}${approved?`<h1>심사가 승인되었습니다</h1><p class="studio-lead">${approvedText(approved)}</p>`:`<h1>이 링크를 열 수 없습니다</h1><p class="studio-lead">기한(마지막 수정 후 ${EXPIRY_DAYS}일)이 지났거나, 이미 승인되어 처리되었거나, 다른 Google 계정에 연결된 초대입니다. 계속 진행이 필요하면 언프레임에 문의해주세요.</p>`}${user?`<p class="studio-hint">현재 로그인: ${e(user.email)} · <button class="text-link" id="studio-switch">다른 계정으로 로그인</button></p>`:''}${galleries.length?`<h2>내 버추얼 갤러리</h2><div class="studio-galleries">${galleries.map(item=>`<article><div><strong>${e(item.settings.title)}</strong><span>${item.settings.published?'공개 중':'비공개'}</span></div><div class="actions"><a class="button secondary" href="/virtual-gallery/${encodeURIComponent(item.id)}${item.settings.published?'':'?preview=1'}">갤러리 보기</a><button class="button" data-revision="${e(item.id)}">수정본 만들기</button></div></article>`).join('')}</div><p class="studio-hint">수정본을 승인받기 전까지 공개 갤러리는 그대로 유지됩니다.</p>`:''}</section>`;
 if($('#studio-switch'))$('#studio-switch').onclick=async()=>{await artistLogout();user=null;await load();};
 if(approved&&!shown.has('approved')){shown.add('approved');popup('심사가 승인되었습니다',approvedText(approved),{tone:'success',action:`<a class="button secondary" href="/virtual-gallery/${encodeURIComponent(approved.id)}${approved.settings.published?'':'?preview=1'}">갤러리 보기</a>`});}
 document.querySelectorAll('[data-revision]').forEach(button=>button.onclick=async()=>{button.disabled=true;try{const next=await createRevision(button.dataset.revision);location.href=`/artist-studio/${next}`;}catch(error){toast(studioError(error));button.disabled=false;}});
}
function editor(){
 const editable=canEdit(),left=daysLeft(submission.expiresAt);
 $('#main').innerHTML=`<section class="studio-editor">${demoNote()}<div class="studio-bar"><div><h1>${e(submission.artistName)} · ${e(submission.exhibitionTitle)}</h1><p>${staffMode?'관리자 사전 업로드 중':e(user.email)+' 계정으로 로그인됨'}${submission.targetGalleryId?' · 공개 갤러리 수정본':''}</p></div><div class="actions"><span class="studio-status status-${e(submission.status)}">${e(STATUS[submission.status])}</span><a class="button secondary" href="/virtual-gallery/submission/${encodeURIComponent(id)}" target="_blank" rel="noopener">3D 미리보기 ↗</a>${staffMode?'<a class="button secondary" href="/admin">관리자로 돌아가기</a>':editable?'<button class="button" id="request-review">심사 요청</button>':'<button class="button secondary" id="cancel-review">요청 취소</button>'}</div></div>${staffMode?'<div class="notice studio-staff-note"><strong>관리자 사전 업로드 모드</strong><br>여기서 올린 작품과 공간 설정은 작가가 링크를 열면 그대로 보이며, 작가가 고치거나 지울 수 있습니다. 작가가 심사를 요청하면 더는 수정할 수 없습니다.</div>':''}${welcome&&artworks.length?`<div class="notice studio-welcome" role="status">언프레임이 작품 ${artworks.length}점을 미리 등록해 두었습니다. 확인하고 필요하면 수정해주세요.</div>`:''}<p class="studio-deadline${left<=2?' is-urgent':''}">${left}일 남음 · 마지막 수정 후 ${EXPIRY_DAYS}일 안에 승인되지 않으면 자동 삭제됩니다. (기한 ${e(dateText(submission.expiresAt))})</p>${submission.status==='rejected'&&submission.reviewNote?`<div class="studio-rejected" role="alert"><strong>수정 요청</strong><p>${e(submission.reviewNote)}</p></div>`:''}${!editable?'<div class="notice">심사 요청 중입니다. 언프레임이 확인하면 결과를 알려드립니다. 수정하려면 요청을 취소해주세요.</div>':''}<div class="studio-layout"><aside><div class="studio-list-head"><h2>작품 ${artworks.length} / 24</h2>${editable?'<button class="button secondary" id="add-artwork">작품 추가</button>':''}</div><div id="studio-artworks"></div><details class="studio-settings-panel" ${phone.matches?'':'open'}><summary><div><h2>공간 · 작가 소개</h2><span>바닥 · 벽 색 · 조명 · 공간 크기 · 작가 소개</span></div></summary><form id="studio-settings" class="studio-settings"><div class="studio-live">${phone.matches?'<button type="button" class="button secondary" id="studio-live-open">3D 미리보기 열기</button>':`<iframe id="studio-live" title="공간 설정 3D 미리보기" src="${e(previewURL(id,submission.settings))}"></iframe>`}<small>바닥과 벽 색은 바로 바뀌고, 조명·천장은 잠시 다시 불러옵니다. 저장 전 미리보기이며 드래그로 둘러볼 수 있습니다.</small></div><label class="field"><span>작가 소개 ${badge(false)}</span><textarea name="artistNote" rows="4" maxlength="600" placeholder="관람객에게 보여줄 짧은 소개 (600자 이내)" ${editable?'':'disabled'}>${e(submission.settings.artistNote||'')}</textarea></label><label class="field"><span>바닥</span><select name="theme" ${editable?'':'disabled'}>${options(THEMES,submission.settings.theme)}</select></label><label class="field"><span>벽 색상</span><select name="wallColor" ${editable?'':'disabled'}>${options(wallColorOptions(submission.settings.wallColor),submission.settings.wallColor)}</select></label><label class="field"><span>조명</span><select name="lighting" ${editable?'':'disabled'}>${options(LIGHTING,submission.settings.lighting)}</select></label><label class="field"><span>공간 크기</span><select name="roomSize" ${editable?'':'disabled'}>${options(Object.fromEntries(Object.entries(ROOMS).map(([key,room])=>[key,room.label])),submission.settings.roomSize||'large')}</select></label><label class="field"><span>천장</span><select name="ceiling" ${editable?'':'disabled'}>${options(CEILINGS,submission.settings.ceiling)}</select></label>${editable?'<button class="button secondary">설정 저장</button>':''}</form></details></aside><div id="studio-form-wrap"></div></div></section>`;
 welcome=false;
 if(!staffMode&&submission.status==='rejected'&&!shown.has('rejected')){shown.add('rejected');popup('수정 요청이 있습니다',`언프레임이 심사 후 수정을 요청했습니다.\n${submission.reviewNote||'자세한 내용은 언프레임에 문의해주세요.'}\n고친 뒤 다시 심사 요청을 눌러주세요.`,{tone:'error'});}
 renderList();renderForm();
 bindLivePreview();
 if(editable){
  $('#add-artwork').onclick=()=>{if(dirty&&!confirm('저장하지 않은 작품 변경 내용을 버릴까요?'))return;if(artworks.length>=24)return toast('작품은 최대 24점까지 등록할 수 있습니다.');selected={...emptyArtwork(),artist:submission.artistName,order:artworks.length,wall:openWall(artworks)};dirty=false;renderList();renderForm();};
  $('#studio-settings').onsubmit=async event=>{event.preventDefault();const values=new FormData(event.target);await run(()=>saveSubmissionSettings(id,Object.fromEntries(values),{asStaff:staffMode}),'공간 설정을 저장했습니다.');};
  if($('#request-review'))$('#request-review').onclick=async()=>{if(dirty&&!confirm('저장하지 않은 작품 변경 내용이 있습니다. 저장하지 않고 심사를 요청할까요?'))return;await run(()=>setSubmissionStatus(id,'submitted'),'',{failTitle:'심사를 요청하지 못했습니다',donePopup:['심사를 요청했습니다',`작품 ${artworks.length}점을 언프레임에 보냈습니다.\n확인이 끝나면 이 링크를 다시 열었을 때 결과를 알려드립니다. 심사 중에는 수정할 수 없고, 고치려면 요청 취소를 눌러주세요.`,{tone:'success'}]});};
 }else if($('#cancel-review'))$('#cancel-review').onclick=()=>run(()=>setSubmissionStatus(id,'draft'),'심사 요청을 취소했습니다. 다시 수정할 수 있습니다.');
}
// Floor and wall colour update the framed room instantly; lighting and ceiling rebuild it.
function bindLivePreview(){
 const form=$('#studio-settings');bindMuseumDefaults(form);
 // On phones the room loads only on request; it costs data and battery.
 $('#studio-live-open')?.addEventListener('click',event=>{event.target.outerHTML=`<iframe id="studio-live" title="공간 설정 3D 미리보기" src="${e(previewURL(id,Object.fromEntries(new FormData(form))))}"></iframe>`;});
 form.addEventListener('change',event=>{
  const frame=$('#studio-live');if(!frame)return;
  const values=Object.fromEntries(new FormData(form));
  if(['lighting','ceiling','roomSize'].includes(event.target.name))frame.src=previewURL(id,values);
  else if(['theme','wallColor'].includes(event.target.name))frame.contentWindow?.postMessage({type:'unframe-look',theme:values.theme,wallColor:values.wallColor},location.origin);
 });
}
async function run(action,done,{closeSheet=false,failTitle='저장하지 못했습니다',donePopup=null}={}){
 if(busy)return;busy=true;
 try{await action();dirty=false;if(donePopup)popup(...donePopup);else toast(done);const data=await load_(id);if(!data)return unavailable();({submission,artworks}=data);
  const savedId=selected?.id;if(selected)selected=artworks.find(art=>art.id===selected.id)||null;
  if(closeSheet&&phone.matches)selected=null;
  editor();
  if(closeSheet&&phone.matches&&savedId){const item=document.querySelector(`[data-art="${CSS.escape(savedId)}"]`);item?.classList.add('is-saved');item?.scrollIntoView({block:'center'});}
 }
 // The message also replaces "저장 중…" under the form: a toast alone is easy to miss on a phone.
 catch(error){const message=studioError(error);popup(failTitle,message+'\n입력한 내용은 그대로 남아 있습니다. 고친 뒤 다시 시도해주세요.',{tone:'error'});const status=document.querySelector('#studio-art-status');if(status)status.textContent=message;}
 finally{busy=false;}
}
function renderList(){
 $('#studio-artworks').innerHTML=artworks.length?artworks.map(art=>`<button type="button" class="studio-art${selected?.id===art.id?' is-selected':''}" data-art="${e(art.id)}"><img data-art-image="${e(art.id)}" src="${e(imageURL(art.image.url)||'/assets/zero.svg')}" alt=""><span><strong>${e(art.title)}</strong><small>${art.kind==='object'?`오브제 · ${e(spotOptions(submission.settings.roomSize||'large')[art.spot]||'자리 미정')}`:e(WALLS[art.wall])} · ${e(art.heightCm)} × ${e(art.widthCm)} cm</small></span></button>`).join(''):'<p class="studio-empty">아직 작품이 없습니다. 작품 추가를 눌러 시작해주세요.</p>';
 document.querySelectorAll('[data-art]').forEach(button=>button.onclick=()=>{if(dirty&&!confirm('저장하지 않은 작품 변경 내용을 버릴까요?'))return;selected=structuredClone(artworks.find(art=>art.id===button.dataset.art));dirty=false;renderList();renderForm();});
 Promise.allSettled(artworks.filter(art=>art.image.path&&!art.image.url).map(async art=>{const image=await resolveImage(art.image);art.image=image;document.querySelectorAll(`[data-art-image="${art.id}"]`).forEach(img=>{img.src=image.url;});}));
}
// Object fields: floor spot for the current room size, plinth, series count, front direction, GLB.
function objectFields(art,editable,field){
 const room=submission.settings.roomSize||'large',spots=spotOptions(room),off=editable?'':'disabled';
 return `<div data-kind="object" class="studio-object"><div class="studio-row studio-row-pair">${field('depthCm','깊이 (cm)',art.depthCm??50,true,'type="number" inputmode="decimal" min="10" max="500" step="any"')}${field('copies','연작 수량',art.copies??1,true,'type="number" inputmode="numeric" min="1" max="5" step="1"')}</div><div class="studio-row"><label class="field"><span>전시 자리 ${badge(true)}</span><select name="spot" ${off}>${options(spots,art.spot||Object.keys(spots)[0])}</select></label><label class="field"><span>좌대 ${badge(true)}</span><select name="plinth" ${off}>${options(PLINTHS,art.plinth||'low')}</select></label></div><label class="field"><span>앞면 방향 <output id="yaw-out">${e(art.yaw??0)}°</output></span><input type="range" name="yaw" min="0" max="359" step="1" value="${e(art.yaw??0)}" ${off}></label><div class="studio-photo"><span class="studio-photo-label">3D 모델 (GLB) ${badge(true)}</span><label class="button secondary studio-photo-button ${editable?'':'is-disabled'}">${art.model?.path||art.model?.url?'GLB 파일 바꾸기':'GLB 파일 선택'}<input id="studio-model" type="file" accept=".glb,model/gltf-binary" ${off}></label><small id="studio-model-name">${e(art.model?.name||'')}</small><small>3D 파일이 없으면 아래 <b>사진으로 입체 만들기</b>로 위의 작품 사진 한 장에서 만들 수 있습니다(앞면만 입체 · 모서리 자리 전용). 3D 파일은 휴대폰 스캔 앱(Polycam, Scaniverse 등)으로 만들 수 있고, 압축하지 않은 GLB, 30MB 이하로 내보내 주세요. 모서리 자리는 작품 뒷면이 보이지 않고, 중앙 자리는 사방에서 보입니다. 위의 작품 이미지는 목록·상세·공유카드에 쓰이는 대표 사진입니다.</small></div>${reliefControlHTML('studio',off)}<p id="studio-model-status" role="status">${art.model?.source==='photo'?'사진으로 만든 입체가 연결되어 있습니다.':''}</p></div>`;
}
function renderForm(){
 const wrap=$('#studio-form-wrap'),editable=canEdit();
 wrap.classList.toggle('is-open',!!selected);document.body.classList.toggle('studio-sheet-open',!!selected&&phone.matches);
 if(!selected){wrap.innerHTML=`<div class="studio-placeholder"><p>${artworks.length?'왼쪽에서 작품을 선택하거나 새 작품을 추가해주세요.':'작품 추가를 눌러 첫 작품을 올려주세요.'}</p></div>`;return;}
 const art=selected,exists=artworks.some(item=>item.id===art.id),field=(name,label,value,required,attrs='')=>`<label class="field"><span>${label} ${badge(required)}</span><input name="${name}" value="${e(value)}" ${required?'required':''} ${attrs} ${editable?'':'disabled'}></label>`;
 wrap.innerHTML=`<form id="studio-art-form" class="studio-art-form"><div class="studio-sheet-head"><h2>${exists?'작품 수정':'작품 추가'}</h2><button type="button" class="text-link" id="studio-sheet-close">닫기</button></div><div class="studio-photo"><span class="studio-photo-label">작품 이미지 ${badge(true)}</span><label class="button studio-photo-button ${editable?'':'is-disabled'}">${art.image.url||art.image.path?'사진 바꾸기':'사진 선택 · 촬영'}<input id="studio-image" type="file" accept="image/jpeg,image/png,image/webp" ${editable?'':'disabled'}></label><small>정면에서 찍은 사진을 권장합니다. 큰 사진은 올리기 전에 자동으로 줄여서 빠르게 올라갑니다. 원형·자유형 작품은 배경이 투명한 PNG를 써주세요.</small></div><p id="studio-image-status" role="status"></p><img id="studio-image-preview" data-art-image="${e(art.id)}" src="${e(imageURL(art.image.url)||'')}" alt="작품 이미지 미리보기" ${art.image.url||art.image.path?'':'hidden'}>${editable?copyPickerHTML(artworks,art.id):''}${field('title','작품명',art.title,true,'maxlength="200"')}<label class="field"><span>작품 종류 ${badge(true)}</span><select name="kind" ${editable?'':'disabled'}>${options({flat:'평면 (회화 · 사진 등)',object:'오브제 · 설치 (3D 파일)'},art.kind||'flat')}</select></label><div data-kind="flat"><label class="field"><span>작품 모양 ${badge(true)}</span><select name="shape" ${editable?'':'disabled'}>${options(SHAPES,art.shape||'rect')}</select></label></div><div class="studio-row studio-row-pair">${field('heightCm','세로 (cm)',art.heightCm,true,'type="number" inputmode="decimal" min="10" max="500" step="any"')}${field('widthCm','가로 (cm)',art.widthCm,true,'type="number" inputmode="decimal" min="10" max="500" step="any"')}</div>${objectFields(art,editable,field)}<div class="studio-row" data-kind="flat"><label class="field"><span>벽면 ${badge(true)}</span><select name="wall" ${editable?'':'disabled'}>${options(wallLabels(artworks,art.id),art.wall)}</select></label></div><div data-kind="flat">${framePickerHTML(art.frame,{label:'형태 · 액자',disabled:!editable,badge:badge(true)})}<div class="studio-row" id="studio-mat" ${PAPER_FRAMES.includes(art.frame)?'':'hidden'}><label class="field"><span>매트 폭</span><select name="mat" ${editable?'':'disabled'}>${options(MATS,art.mat||'medium')}</select></label></div></div><div class="studio-row">${field('year','제작연도',art.year,false,'maxlength="20" placeholder="2026"')}${field('medium','재료',art.medium,false,'maxlength="500" placeholder="캔버스에 유채"')}</div><div class="studio-row"><label class="field"><span>판매 상태 ${badge(true)}</span><select name="saleStatus" ${editable?'':'disabled'}>${options(SALE_STATUS,art.saleStatus||'available')}</select></label>${field('price','가격',art.price,false,'maxlength="100" placeholder="1,200,000원 · 가격 문의"')}</div><label class="field"><span>작품 설명 ${badge(false)}</span><textarea name="description" maxlength="5000" rows="4" ${editable?'':'disabled'}>${e(art.description)}</textarea></label>${field('imageAlt','이미지 설명',art.image.alt,false,'maxlength="1000" placeholder="화면 낭독용 짧은 설명"')}<p class="studio-hint">세로 × 가로는 실제 작품 크기입니다. 공간에서 자동으로 줄이지 않습니다.</p><p id="studio-art-status" role="status"></p>${editable?`<div class="actions studio-sheet-actions">${exists?'<button type="button" class="button secondary danger-text" id="delete-artwork">삭제</button>':''}<button class="button">작품 저장</button></div>`:''}</form>`;
 const form=$('#studio-art-form');form.oninput=()=>{dirty=true;};bindPriceField(form.elements.price);
 form.querySelector('[data-copy-from]')?.addEventListener('change',event=>{const source=artworks.find(item=>item.id===event.target.value);if(!source)return;selected=withCopiedDetails(art,form,source);renderForm();dirty=true;$('#studio-art-status').textContent=`「${source.title}」의 재료 · 크기 · 액자 · 가격을 불러왔습니다. 확인 후 작품 저장을 눌러주세요.`;});form.dataset.locked=String(!editable);
 $('#studio-sheet-close').onclick=()=>{if(dirty&&!confirm('저장하지 않은 작품 변경 내용을 버릴까요?'))return;selected=null;dirty=false;renderList();renderForm();};
 if(editable)bindShapeControls(form);
 bindFramePicker(form);
 form.addEventListener('change',event=>{if(event.target.name==='frame')$('#studio-mat').hidden=!PAPER_FRAMES.includes(event.target.value);});
 bindKindControls(form);
 if(form.elements.spot)syncPhotoSpots(form.elements.spot,art.model?.source==='photo');
 if(!editable)return;
 form.elements.yaw.oninput=()=>{$('#yaw-out').textContent=`${form.elements.yaw.value}°`;};
 $('#studio-model').onchange=async event=>{const file=event.target.files[0];if(!file)return;busy=true;try{art.model=await uploadModel(file,id,percent=>$('#studio-model-status').textContent=`업로드 중 ${percent}%`,'virtualSubmissions',art.id,{artist:submission.artistName,exhibition:submission.exhibitionTitle,title:form.elements.title?.value||art.title});syncPhotoSpots(form.elements.spot,false);$('#studio-model-name').textContent=art.model.name;dirty=true;$('#studio-model-status').textContent='업로드 완료 · 작품 저장을 눌러 반영해주세요.';}catch(error){$('#studio-model-status').textContent=studioError(error);}finally{busy=false;event.target.value='';}};
 $('#studio-relief').onclick=async()=>{if(busy)return;busy=true;try{const model=await makePhotoRelief(form,art,file=>uploadModel(file,id,percent=>$('#studio-model-status').textContent=`업로드 중 ${percent}%`,'virtualSubmissions',art.id,{artist:submission.artistName,exhibition:submission.exhibitionTitle,title:form.elements.title?.value||art.title}),{maxBytes:demo?2*1024*1024:undefined});if(model){art.model=model;dirty=true;$('#studio-model-name').textContent=model.name;$('#studio-model-status').textContent=syncPhotoSpots(form.elements.spot,true)?'입체를 연결했습니다. 사진 입체는 모서리 자리에만 놓을 수 있어 전시 자리를 바꿨습니다. 작품 저장을 눌러 반영해주세요.':'입체를 연결했습니다 · 작품 저장을 눌러 반영해주세요.';}}catch(error){$('#studio-model-status').textContent=studioError(error);}finally{busy=false;}};
 $('#studio-image').onchange=async event=>{const picked=event.target.files[0];if(!picked)return;busy=true;try{$('#studio-image-status').textContent='사진을 준비하는 중…';const file=await prepareImage(picked);const image=await uploadImage(file,id,percent=>$('#studio-image-status').textContent=`업로드 중 ${percent}%`,'virtualSubmissions',art.id,{artist:submission.artistName,exhibition:submission.exhibitionTitle,title:form.elements.title?.value||art.title});art.image=await resolveImage({...image,alt:form.elements.imageAlt.value||file.name});$('#studio-image-preview').src=art.image.url;$('#studio-image-preview').hidden=false;dirty=true;$('#studio-image-status').textContent='업로드 완료 · 작품 저장을 눌러 반영해주세요.'+(art.model?.source==='photo'?' · 새 사진으로 입체를 다시 만들 수 있습니다.':'');}catch(error){$('#studio-image-status').textContent=studioError(error);}finally{busy=false;event.target.value='';}};
 form.onsubmit=async event=>{
  event.preventDefault();const values=new FormData(form),data={...art,artist:submission.artistName};
  for(const key of ['title','year','medium','description','wall','frame','shape','saleStatus','price','kind','spot','plinth'])data[key]=String(values.get(key)||'').trim();
  data.price=storedPrice(data.price);
  data.mat=PAPER_FRAMES.includes(data.frame)?String(values.get('mat')||'medium'):art.mat||'medium';
  for(const key of ['depthCm','copies','yaw'])data[key]=values.get(key);data.model=art.model;
  for(const key of ['widthCm','heightCm'])data[key]=Number(values.get(key));
  data.image={...art.image,alt:String(values.get('imageAlt')||'').trim()};
  const shaped=normalizeKind({...data,...normalizeShape(data)}),{url,...stored}=shaped.image;
  const payload={...shaped,image:demo?shaped.image:{...stored,url:''}};
  if(payload.model&&!demo)payload.model=storedModel(payload.model);
  if(busy){$('#studio-art-status').textContent='사진이나 입체를 올리는 중입니다. 업로드가 끝난 뒤 다시 저장해주세요.';return;}
  $('#studio-art-status').textContent='저장 중…';
  await run(()=>saveSubmissionArtwork(id,payload,{asStaff:staffMode}),'작품을 저장했습니다.',{closeSheet:true});if(!phone.matches)selected=artworks.find(item=>item.id===art.id)||selected;
 };
 if($('#delete-artwork'))$('#delete-artwork').onclick=async()=>{if(!await confirmDelete('이 작품을 삭제할까요?',`「${art.title}」의 정보와 이미지를 삭제합니다.`))return;selected=null;await run(()=>deleteSubmissionArtwork(id,art.id,{asStaff:staffMode}),'작품을 삭제했습니다.',{closeSheet:true});};
}
if(!id)$('#main').innerHTML='<section class="studio-card"><h1>업로드 링크를 확인해주세요</h1><p class="studio-lead">언프레임에서 받은 링크 전체를 그대로 열어주세요.</p></section>';
else load().catch(error=>{$('#main').innerHTML=`<section class="studio-card"><h1>업로드 화면을 열지 못했습니다</h1><p class="studio-lead">${e(studioError(error))}</p></section>`;});
