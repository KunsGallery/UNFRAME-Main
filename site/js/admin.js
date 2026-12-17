import {exhibitionMedia,readMediaFields,mediaSaveError} from './exhibition-media.js';
import {magazinePickerHTML,bindMagazinePicker} from './magazine-picker.js';
import {upPickerHTML,bindUpPicker} from './up-picker.js';
import {englishFieldsHTML,readEnglish} from './admin-english.js';
import {productsDashboard,resetProductsSession} from './admin-products.js';
import {loadViewingRoom} from './exhibition-viewing-room.js';
import {adminVirtual} from './admin-virtual.js';
import {listPending,purgeExpiredSubmissions} from './submission-store.js';
import {labelAllMedia} from './media-labels.js';
import {pendingNoticeHTML,bindReviewButtons} from './admin-submissions.js';
import {exhibitionView,bindExhibitionImages} from './exhibition-view.js';
import {VENUES,venueChoice,venueName} from './exhibition-editor-model.js';
import {highlightsDashboard} from './admin-highlights.js';
import {demo,firestoreClient,listExhibitions,hydrateImages,session,login,logout,isStaff,saveExhibition,deleteExhibition,uploadImage,resolveImage,removeImage,resetDemo} from './store.js';
import {escapeHTML as e,imageURL,dateRange,stateLabels,exhibitionState,sortExhibitions,todaySeoul,validateExhibition} from './model.js';
import {$,toast,confirmDelete} from './ui.js';
let records=[],user=null,current=null,dirty=false,busy=false,filter='all',query='',demoEntered=false;
const empty=()=>{const id=crypto.randomUUID();return {id,slug:id,title:'',startDate:todaySeoul(),endDate:todaySeoul(),location:'',artists:'',summary:'',description:'',hours:'',admission:'',address:'',mapUrl:'',bookingUrl:'',cover:{url:'',path:'',alt:''},gallery:[],order:0,viewingRoomEnabled:false,published:false};};
const setDirty=()=>{dirty=true;if($('#save-state'))$('#save-state').textContent='변경 내용이 아직 저장되지 않았습니다.';};
window.addEventListener('beforeunload',event=>{if(dirty||busy){event.preventDefault();event.returnValue='';}});
function canLeave(){return !busy&&(!dirty||window.confirm('저장하지 않은 변경 내용이 있습니다. 나가시겠어요?'));}
function authView(message='') {
 $('#main').innerHTML=`<section class="login-panel"><h1>전시를 기록하고,<br>다음 만남을 준비하세요.</h1><p>전시 정보와 이미지를 한곳에서 관리합니다.<br>승인된 직원 계정만 사용할 수 있습니다.</p>${demo?'<div class="notice">현재는 샘플 체험 모드입니다. 실제 로그인이나 Firebase 저장은 수행하지 않습니다. 변경 사항은 이 브라우저에만 저장됩니다.</div><button id="demo-enter" class="button">샘플 관리자 체험하기</button>':'<button id="google-login" class="button">Google 계정으로 로그인</button>'}<p class="small-note">${e(message||'공개 전시 페이지는 로그인 없이 볼 수 있습니다.')}</p><a class="text-link" href="/exhibition">← 전시 페이지로 돌아가기</a></section>`;
 if(demo)$('#demo-enter').onclick=()=>{demoEntered=true;dashboard();};
 else $('#google-login').onclick=async()=>{const button=$('#google-login');button.disabled=true;try{await login();}catch(error){authView(authError(error));}};
}
function authError(error){if(error.code==='auth/unauthorized-domain')return '이 사이트 주소는 Google 로그인이 아직 승인되지 않았습니다. 운영자에게 사이트 주소 등록을 요청해주세요.';if(error.code==='auth/operation-not-allowed')return 'Google 로그인이 아직 활성화되지 않았습니다. 운영자에게 로그인 설정을 요청해주세요.';if(error.code==='auth/invalid-api-key')return '사이트의 Firebase 연결 설정을 확인해주세요.';if(error.code==='auth/popup-closed-by-user')return '로그인 창을 닫았습니다. 다시 로그인해주세요.';if(error.code==='auth/popup-blocked')return '브라우저의 팝업 차단을 해제하고 다시 로그인해주세요.';return '로그인에 실패했습니다. Firebase 설정과 승인 도메인을 확인해주세요.';}
// Expired artist uploads are cleaned once per admin session; the queue shows pending reviews.
let purged=false;
async function showSubmissionQueue(){
 try{
  if(!purged){purged=true;const count=await purgeExpiredSubmissions();if(count)toast(`기한이 지난 작가 업로드 ${count}건을 정리했습니다.`);}
  const html=pendingNoticeHTML(await listPending());const toolbar=$('.admin-toolbar');
  if(html&&toolbar&&!$('.pending-notice')){toolbar.insertAdjacentHTML('beforebegin',html);bindReviewButtons(dashboard);}
 }catch(error){console.warn('작가 업로드 상태를 확인하지 못했습니다.',error);}
}
// Tags every file stored before uploads carried names (artist, work, exhibition) in R2.
async function labelMedia(){
 const button=$('#label-media');if(!confirm('저장된 모든 전시·작가 파일에 이름표를 붙일까요? 파일 수에 따라 몇 분 걸릴 수 있습니다.'))return;
 button.disabled=true;
 try{const {files,labelled,missing}=await labelAllMedia((done,total)=>{button.textContent=done?`이름표 붙이는 중 ${done}/${total}`:`파일 찾는 중… ${total}개`;});toast(`파일 ${files}개 중 ${labelled}개에 이름표를 붙였습니다.${missing?` 저장소에 없는 파일 ${missing}개는 건너뛰었습니다.`:''}`);}
 catch(error){toast(error.message);}
 finally{button.disabled=false;button.textContent='파일 이름표 붙이기';}
}
async function dashboard() {
 const expectedUser=user;
 try{records=await hydrateImages(await listExhibitions(true),false);}catch(error){authView('전시를 불러오지 못했습니다. 계정 권한과 Firebase 설정을 확인해주세요.');return;}
 if(!demo&&user!==expectedUser)return;
 current=null;dirty=false;
 $('#main').innerHTML=`<section class="admin-wrap"><div class="admin-title"><div><h1>전시 관리</h1><p>${demo?'샘플 관리자 체험 중':e(user?.email)} · 전시 ${records.length}개</p></div><div class="actions">${demo?'':'<button id="label-media" class="button secondary" title="R2에 저장된 기존 파일에 작가·작품·전시 이름을 붙입니다">파일 이름표 붙이기</button>'}<button id="manage-highlights" class="button secondary">프로젝트 소식 · 추가 슬라이드</button><button id="new" class="button">새 전시 등록</button><button id="signout" class="button secondary">${demo?'체험 종료':'로그아웃'}</button></div></div><nav class="admin-product-tabs" aria-label="관리 영역"><button aria-current="page">전시 관리</button><button id="manage-products">상품 관리</button></nav><div class="notice"><strong>전시는 한 번만 등록하면 됩니다.</strong><br>공개한 현재 전시는 대표 이미지·제목·기간을 사용해 메인 히어로에 자동 표시됩니다. 히어로용 재등록은 필요 없습니다. 전시 종료일이 지나면 메인에서 자동으로 내려가고 아카이브에 남습니다. 진행 중인 전시가 보이지 않으면 시작일·종료일을 확인해주세요. 프로젝트 소식 · 추가 슬라이드는 전시 외 소식과 버추얼 갤러리를 등록하는 메뉴입니다.</div>${demo?'<div class="notice">샘플 체험 · 이 브라우저에서만 저장됩니다. 실제 운영 모드에서는 승인된 Google 계정만 전시를 관리할 수 있습니다. <button id="reset" class="text-link">샘플 초기화</button></div>':''}<div class="admin-toolbar"><label><span class="sr-only">전시 검색</span><input id="admin-search" type="search" placeholder="전시 제목·작가 검색" value="${e(query)}"></label><label><span class="sr-only">게시 상태</span><select id="admin-filter"><option value="all">전체 상태</option><option value="published">게시됨</option><option value="draft">임시 저장</option></select></label></div><div class="table-scroll"><table class="admin-table"><thead><tr><th>전시</th><th>기간</th><th class="location-col">전시 상태</th><th>게시 상태</th><th>관리</th></tr></thead><tbody id="admin-rows"></tbody></table></div><div id="admin-empty" class="empty" hidden><h3>등록된 전시가 없습니다.</h3><p>새 전시를 등록하거나 검색 조건을 바꿔보세요.</p></div></section>`;
 showSubmissionQueue();
 $('#manage-products').onclick=()=>productsDashboard(dashboard);if($('#label-media'))$('#label-media').onclick=labelMedia;$('#manage-highlights').onclick=()=>highlightsDashboard(dashboard);$('#new').onclick=()=>editor(empty());$('#signout').onclick=async()=>{await logout();demoEntered=false;user=null;authView();};
 $('#admin-search').oninput=event=>{query=event.target.value;renderRows();};$('#admin-filter').value=filter;$('#admin-filter').onchange=event=>{filter=event.target.value;renderRows();};
 if($('#reset'))$('#reset').onclick=async()=>{if(await confirmDelete('샘플을 초기화할까요?','이 브라우저에서 작성한 샘플 전시와 이미지는 지워집니다.')){await resetDemo();await dashboard();toast('샘플 데이터를 초기화했습니다.');}};
 renderRows();
 if(new URLSearchParams(location.search).get('tab')==='products'){history.replaceState(null,'','/admin');await productsDashboard(dashboard);}
}
function renderRows(){const list=sortExhibitions(records).filter(x=>(filter==='all'||(filter==='published'?x.published:!x.published))&&[x.title,x.artists].join(' ').toLowerCase().includes(query.toLowerCase()));$('#admin-empty').hidden=list.length>0;$('#admin-rows').innerHTML=list.map(x=>`<tr><td><div class="table-title"><img src="${e(imageURL(x.cover?.url)||'/assets/zero.svg')}" alt=""><div><strong>${e(x.title)}</strong><small>${e(x.location)}</small></div></div></td><td>${e(dateRange(x))}</td><td class="location-col">${e(stateLabels[exhibitionState(x)])}</td><td><span class="badge ${x.published?'':'draft'}">${x.published?'게시됨':'임시 저장'}</span></td><td><div class="row-actions"><button data-edit="${e(x.id)}">수정</button><button data-virtual="${e(x.id)}">버추얼 갤러리</button>${x.published?`<a class="text-link" href="/exhibition/${e(x.id)}" target="_blank" rel="noopener">보기</a>`:''}<button class="delete" data-delete="${e(x.id)}">삭제</button></div></td></tr>`).join('');document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=async()=>{try{const [item]=await hydrateImages([structuredClone(records.find(x=>x.id===b.dataset.edit))]);editor(item);}catch{toast('전시 사진을 불러오지 못했습니다. 연결을 확인해주세요.');}});document.querySelectorAll('[data-virtual]').forEach(button=>button.onclick=()=>adminVirtual(button.dataset.virtual,dashboard));document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{const x=records.find(x=>x.id===b.dataset.delete);if(!await confirmDelete('전시를 삭제할까요?',`「${x.title}」의 전시 정보와 업로드된 사진을 삭제합니다. 복구할 수 없습니다.`))return;b.disabled=true;try{await deleteExhibition(x.id);const paths=[x.cover,...x.gallery].map(i=>i?.path).filter(Boolean);const results=await Promise.allSettled([...new Set(paths)].map(removeImage));await dashboard();toast(results.some(r=>r.status==='rejected')?'전시를 삭제했습니다. 일부 사진 파일은 저장소에서 별도로 정리해야 합니다.':'전시를 삭제했습니다.');}catch(error){b.disabled=false;toast('삭제하지 못했습니다. 권한과 연결을 확인해주세요.');}});}
const requiredFields=['title','startDate','endDate','order'];
const badge=name=>`<small class="field-badge ${name==='description'?'publish-required':requiredFields.includes(name)?'':'is-optional'}">${name==='description'?'게시 시 필수':requiredFields.includes(name)?'필수':'선택'}</small>`;
const limits={title:200,location:1000,artists:3000,hours:1000,address:1000,mapUrl:2000,bookingUrl:2000,magazineUrl:2000,ostUrl:2000,coverAlt:1000};
const field=(name,label,value,type='text',help='')=>`<label class="field"><span>${label.replace(/\s*\*$/,'')} ${badge(name)}</span><input name="${name}" type="${type}" value="${e(value)}" ${requiredFields.includes(name)?'required':''} ${limits[name]?`maxlength="${limits[name]}"`:''}${name==='order'?' min="0" max="1000000" step="1"':''}>${help?`<small>${help}</small>`:''}</label>`;
const area=(name,label,value,rows=4,help='')=>`<label class="field"><span>${label} ${badge(name)}</span><textarea name="${name}" rows="${rows}" maxlength="${name==='description'?30000:600}" ${name==='description'&&current?.published?'required':''}>${e(value)}</textarea>${help?`<small>${help}</small>`:''}</label>`;
function venueField(location){const choice=venueChoice(location);return `<label class="field"><span>전시 장소 <small class="field-badge">필수</small></span><select name="locationChoice" required>${VENUES.map(venue=>`<option value="${venue.value}" ${choice===venue.value?'selected':''}>${e(venue.label)}</option>`).join('')}<option value="custom" ${choice==='custom'?'selected':''}>직접 입력</option></select></label><label class="field" id="custom-location-field" ${choice==='custom'?'':'hidden'}><span>전시 장소 직접 입력 <small class="field-badge">필수</small></span><textarea name="customLocation" rows="2" maxlength="1000" ${choice==='custom'?'required':'disabled'}>${choice==='custom'?e(location):''}</textarea></label>`;}
function mediaFields(item){
 const {magazineUrl,ostUrl}=exhibitionMedia(item);
 return `<section class="editor-section"><h2>전시 기록과 음악</h2><p class="help">공개한 전시의 홈 카드와 상세 화면에 표시합니다. 링크를 비우면 해당 항목을 숨깁니다.</p>
 ${magazinePickerHTML}
 ${field('magazineUrl','U# 전시 기록 링크',magazineUrl,'url','위에서 글을 고르면 주소가 채워집니다. U# 글(/article/026)이나 글 모음(/exhibition/…) 주소를 직접 붙여넣어도 됩니다.')}
 ${upPickerHTML}
 ${field('ostUrl','UP 전시 OST 링크',ostUrl,'url','위에서 플레이리스트를 고르면 주소가 채워집니다. UP 공유 주소(/?playlist=…), 전시(/exhibitions/…) 또는 플레이리스트(/playlist/…) 주소를 직접 붙여넣어도 됩니다.')}</section>`;
}
function editor(item) {
 current=item;dirty=false;
 $('#main').innerHTML=`<section class="admin-wrap"><div class="admin-title"><div><button id="back-list" class="text-link">← 전시 목록</button><h1 style="margin-top:14px">${records.some(x=>x.id===item.id)?'전시 수정':'새 전시 등록'}</h1></div><span id="save-state" class="unsaved">저장할 내용을 입력해주세요.</span></div>${demo?'<div class="notice">샘플 체험 모드 · 변경 사항은 이 브라우저에만 저장됩니다.</div>':''}<form id="editor-form"><p class="field-legend"><strong>필수</strong> 항목은 임시 저장에도 필요합니다. <strong>게시 시 필수</strong>인 전시 소개와 대표 이미지는 공개할 때 필요하며, 나머지는 선택 항목입니다.</p><div class="editor-layout"><div><section class="editor-section"><h2>기본 정보</h2>${field('title','전시 제목 *',item.title)}<input type="hidden" name="slug" value="${e(item.slug)}"><div class="field-row">${field('startDate','시작일 *',item.startDate,'date')}${field('endDate','종료일 *',item.endDate,'date')}</div>${venueField(item.location)}${field('artists','참여 작가',item.artists,'text','여러 작가는 쉼표 또는 줄바꿈으로 구분할 수 있습니다.')} ${area('summary','짧은 소개',item.summary,3,'목록과 상세 페이지 상단에 표시됩니다. 최대 600자.')} ${area('description','전시 소개',item.description,10,'게시 시 필수입니다. 임시 저장할 때는 비워둘 수 있습니다. 줄바꿈과 문단이 유지됩니다. 최대 30,000자.')}${englishFieldsHTML('exhibition',item)}</section><section class="editor-section"><h2>관람 정보</h2>${field('hours','관람 시간·휴관 안내',item.hours)}${field('address','주소',item.address)}${field('mapUrl','지도 링크',item.mapUrl,'url')}${field('bookingUrl','방문 예약 링크',item.bookingUrl,'url')}</section>${mediaFields(item)}<section class="editor-section"><h2>전시 사진 <small class="field-badge is-optional">선택</small></h2><p class="help">JPG·PNG·WebP, 파일당 10MB 이하. 작은 사진을 누르면 해당 사진의 설명·캡션·순서를 편집할 수 있습니다.${demo?' 샘플 모드는 파일당 2MB 이하.':''}</p><label class="upload-zone">전시 사진 추가<input id="gallery-upload" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><p id="gallery-progress" aria-live="polite"></p><div id="gallery-editor" class="gallery-editor"></div></section></div><aside><section class="editor-section"><h2>대표 이미지 <small class="field-badge publish-required">게시 시 필수</small></h2><p class="help">공개하려면 대표 이미지가 필요합니다. 이미 업로드한 이미지가 있으면 다시 올리지 않아도 됩니다.</p><label class="upload-zone">대표 이미지 업로드<small id="cover-upload-spec" class="help">가로형 사진 권장 · 16:9 · 1920 × 1080 px 이상<br>히어로는 화면에 맞춰 가장자리가 잘릴 수 있으니 주요 피사체는 중앙에 배치해주세요.<br>JPG·PNG·WebP · 파일당 10MB 이하</small><input aria-describedby="cover-upload-spec" id="cover-upload" type="file" accept="image/jpeg,image/png,image/webp"></label><p id="cover-progress" aria-live="polite"></p><div id="cover-preview" class="cover-preview"></div>${field('coverAlt','이미지 설명',item.cover?.alt||'','text','스크린리더와 이미지 열람에 사용할 설명입니다.')}</section><section class="editor-section publish-panel"><h2>저장 및 게시</h2><label class="check-line"><input name="viewingRoomEnabled" type="checkbox" ${item.viewingRoomEnabled===true?'checked':''}>참여 작가 · 대표작 뷰잉룸 사용</label><p class="help">공개한 버추얼 갤러리의 작품을 가로로 보여줍니다. 작품은 버추얼 갤러리의 작품 관리에서 등록해주세요.</p>${field('order','노출 순서',item.order,'number','작은 숫자부터 먼저 표시합니다.')}<label class="check-line"><input name="published" type="checkbox" ${item.published?'checked':''}>공개 페이지에 게시</label><p>공개한 전시는 전시 기간 동안 메인 히어로에도 자동 표시됩니다. 대표 이미지·제목·기간을 다시 등록하지 않아도 됩니다. 게시를 끄면 직원만 확인할 수 있습니다.</p><button id="save" class="button" type="submit">저장하기</button><button id="preview" class="button secondary" type="button">저장 전 미리보기</button><p id="form-status" class="form-status" role="alert"></p></section></aside></div></form><dialog id="gallery-photo-editor" class="photo-editor-dialog" aria-labelledby="photo-editor-title"><div class="photo-editor-heading"><h2 id="photo-editor-title">사진 편집</h2><button type="button" id="photo-editor-close" class="button secondary">닫기</button></div><img id="photo-editor-image" alt="선택한 사진"><label class="field"><span>이미지 설명 <small class="field-badge is-optional">선택</small></span><input id="photo-editor-alt" maxlength="1000"></label><label class="field"><span>사진 캡션 <small class="field-badge is-optional">선택</small></span><textarea id="photo-editor-caption" rows="3" maxlength="2000"></textarea></label><p class="help">변경 내용은 전시의 저장하기를 눌러야 반영됩니다.</p><div class="photo-editor-actions"><button type="button" id="photo-move-before" class="button secondary">앞으로 이동</button><button type="button" id="photo-move-after" class="button secondary">뒤로 이동</button><button type="button" id="photo-remove" class="button secondary">목록에서 제거</button></div></dialog><dialog id="exhibition-preview" class="exhibition-preview-dialog" aria-label="전시 상세 미리보기"><div class="preview-toolbar"><p>저장 전 미리보기 · 공개 페이지에는 아직 반영되지 않았습니다.</p><button id="close-exhibition-preview" type="button" class="button secondary">편집으로 돌아가기</button></div><div id="exhibition-preview-content"></div></dialog><dialog id="preview-lightbox" class="ex-image-lightbox"><button type="button" aria-label="확대 이미지 닫기">닫기</button><img alt="확대 사진"><p></p></dialog></section>`;
 $('#back-list').onclick=()=>{if(canLeave())dashboard();};$('#editor-form').oninput=setDirty;$('#editor-form').onsubmit=save;
 bindMagazinePicker($('#editor-form'));
 bindUpPicker($('#editor-form'));
 $('#cover-upload').onchange=coverUpload;$('#gallery-upload').onchange=galleryUpload;$('#preview').onclick=preview;
 $('#editor-form [name=locationChoice]').onchange=event=>{const custom=event.target.value==='custom';$('#custom-location-field').hidden=!custom;const input=$('#editor-form [name=customLocation]');input.disabled=!custom;input.required=custom;setDirty();if(custom)input.focus();};
 $('#editor-form [name=published]').onchange=event=>{$('#editor-form [name=description]').required=event.target.checked;setDirty();};
 $('#close-exhibition-preview').onclick=()=>$('#exhibition-preview').close();
 $('#photo-editor-close').onclick=()=>$('#gallery-photo-editor').close();
 $('#gallery-photo-editor').addEventListener('close',()=>{renderGallery();document.querySelector(`[data-photo="${Math.min(selectedPhoto,current.gallery.length-1)}"]`)?.focus();});

 renderCover();renderGallery();
}
function snapshot(){const form=new FormData($('#editor-form'));const data={...current};for(const k of ['title','slug','startDate','endDate','artists','summary','description','hours','address','mapUrl','bookingUrl'])data[k]=String(form.get(k)||'').trim();data.location=venueName(String(form.get('locationChoice')),String(form.get('customLocation')||''));data.admission='';data.order=Number(form.get('order'));data.published=form.has('published');data.viewingRoomEnabled=form.has('viewingRoomEnabled');data.cover={...current.cover,alt:String(form.get('coverAlt')||'').trim()};Object.assign(data,readEnglish('exhibition',form),readMediaFields(form,current));return data;}
function renderCover(){$('#cover-preview').innerHTML=current.cover?.url?`<img src="${e(imageURL(current.cover.url))}" alt="${e(current.cover.alt)}">`:'';}
let selectedPhoto=0;
function renderGallery(){
 $('#gallery-editor').innerHTML=current.gallery.length?`<p class="gallery-count">${current.gallery.length} / 30장 · 사진을 눌러 편집</p><div class="gallery-thumbnail-grid">${current.gallery.map((image,index)=>`<button type="button" data-photo="${index}" class="gallery-thumbnail" aria-label="${index+1}번째 사진 편집: ${e(image.alt||image.caption||'전시 사진')}"><img src="${e(imageURL(image.url))}" alt=""><span>${index+1}</span></button>`).join('')}</div>`:'<p class="gallery-count">추가한 사진이 여기에 작은 그리드로 표시됩니다.</p>';
 document.querySelectorAll('[data-photo]').forEach(button=>button.onclick=()=>openPhoto(Number(button.dataset.photo)));
}
function openPhoto(index){
 selectedPhoto=index;const image=current.gallery[index];if(!image)return;
 $('#photo-editor-title').textContent=`사진 편집 · ${index+1} / ${current.gallery.length}`;
 $('#photo-editor-image').src=imageURL(image.url);$('#photo-editor-image').alt=image.alt||'선택한 전시 사진';
 $('#photo-editor-alt').value=image.alt||'';$('#photo-editor-caption').value=image.caption||'';
 $('#photo-editor-alt').oninput=event=>{current.gallery[selectedPhoto].alt=event.target.value;setDirty();};
 $('#photo-editor-caption').oninput=event=>{current.gallery[selectedPhoto].caption=event.target.value;setDirty();};
 $('#photo-move-before').disabled=index===0;$('#photo-move-after').disabled=index===current.gallery.length-1;
 const move=delta=>{const next=selectedPhoto+delta;[current.gallery[selectedPhoto],current.gallery[next]]=[current.gallery[next],current.gallery[selectedPhoto]];setDirty();renderGallery();openPhoto(next);};
 $('#photo-move-before').onclick=()=>move(-1);$('#photo-move-after').onclick=()=>move(1);
 $('#photo-remove').onclick=()=>{current.gallery.splice(selectedPhoto,1);setDirty();renderGallery();$('#gallery-photo-editor').close();};
 const dialog=$('#gallery-photo-editor');if(!dialog.open)dialog.showModal();
}
function lock(value){busy=value;document.querySelectorAll('#editor-form button,#editor-form input,#editor-form textarea,#editor-form select').forEach(control=>{if(value){control.dataset.previouslyDisabled=String(control.disabled);control.disabled=true;}else if('previouslyDisabled' in control.dataset){control.disabled=control.dataset.previouslyDisabled==='true';delete control.dataset.previouslyDisabled;}});}
async function coverUpload(event){const file=event.target.files[0];if(!file)return;lock(true);$('#cover-progress').textContent='업로드 중…';try{const im=await uploadImage(file,current.id,p=>$('#cover-progress').textContent=`업로드 중 ${p}%`);current.cover=await resolveImage(im);$('#editor-form [name=coverAlt]').value=im.alt;setDirty();renderCover();$('#cover-progress').textContent='업로드 완료 · 저장하기를 눌러 반영해주세요.';}catch(error){$('#cover-progress').textContent=error.message;}finally{lock(false);event.target.value='';}}
async function galleryUpload(event){const files=[...event.target.files];if(!files.length)return;if(current.gallery.length+files.length>30){toast('전시 사진은 최대 30장까지 등록할 수 있습니다.');return;}lock(true);try{for(let i=0;i<files.length;i++){$('#gallery-progress').textContent=`${i+1}/${files.length} 업로드 중…`;current.gallery.push({...await resolveImage(await uploadImage(files[i],current.id)),caption:''});setDirty();renderGallery();}$('#gallery-progress').textContent='업로드 완료 · 저장하기를 눌러 반영해주세요.';}catch(error){$('#gallery-progress').textContent=error.message;}finally{lock(false);event.target.value='';}}
async function save(event){event.preventDefault();if(busy)return;$('#form-status').textContent='';let data;try{data=snapshot();validateExhibition(data);}catch(error){$('#form-status').textContent=error.message;return;}lock(true);$('#save').textContent='저장 중…';try{if(records.some(x=>x.slug===data.slug&&x.id!==data.id))throw new Error('이미 사용 중인 전시 주소입니다.');await saveExhibition(data);current=data;dirty=false;await dashboard();toast(data.published?'전시를 저장하고 게시했습니다.':'전시를 임시 저장했습니다.');}catch(error){$('#form-status').textContent=mediaSaveError(error,data);$('#save').textContent='저장하기';}finally{lock(false);}}
function preview(){let data;try{data=snapshot();$('#form-status').textContent='';}catch(error){$('#form-status').textContent=error.message;return;}const dialog=$('#exhibition-preview');$('#exhibition-preview-content').innerHTML=exhibitionView(data,{preview:true});bindExhibitionImages($('#exhibition-preview-content'),data,$('#preview-lightbox'));dialog.showModal();dialog.scrollTop=0;loadViewingRoom($('#exhibition-preview-content'),data);}
let adminAuthVersion=0;
if(demo)authView();else{
 try{const f=await firestoreClient();f.auth.onAuthStateChanged(f.a,async next=>{
  const version=++adminAuthVersion;resetProductsSession();records=[];current=null;dirty=false;busy=false;user=next;$('#main').innerHTML='<div class="loading" role="status">관리자 권한을 확인하고 있습니다.</div>';
  try{if(next&&await isStaff(next)){if(version===adminAuthVersion)await dashboard();}else if(version===adminAuthVersion)authView(next?'이 계정은 관리자 권한이 없습니다.':'');}catch{if(version===adminAuthVersion)authView('계정 권한과 Firebase 연결을 확인해주세요.');}
 });}catch{authView('Firebase 연결 설정이 아직 완료되지 않았습니다.');}
}
