import {mediaURL,validEdition} from './exhibition-media.js';

export const magazinePickerHTML=`
 <details class="magazine-picker">
  <summary>U# 발행 글 선택</summary>
  <div class="magazine-panel">
   <label class="field"><span>번호 또는 제목 검색</span>
    <input type="search" autocomplete="off" placeholder="예: 026 또는 크리스마스">
   </label>
   <p role="status"></p>
   <button type="button" class="text-link" data-retry hidden>다시 불러오기</button>
   <ul aria-label="U# 발행 글"></ul>
  </div>
 </details>`;

const articleURL=no=>'https://magazine.unframe.kr/article/'+no;
const normalize=text=>text.normalize('NFC').toLowerCase().replace(/\s+/g,'');
export function matchingArticles(articles,query){
 const key=normalize(query).replace(/^#(?=\d)/,'');
 return articles.filter(({editionNo,title})=>editionNo.includes(key)||normalize(title).includes(key));
}

export function bindMagazinePicker(form){
 const url=form.elements.magazineUrl;
 const picker=form.querySelector('.magazine-picker');
 const summary=picker.querySelector('summary'),search=picker.querySelector('input');
 const status=picker.querySelector('[role=status]'),list=picker.querySelector('ul');
 const retry=picker.querySelector('[data-retry]');
 let articles=[],loading=false;

 function updateSelection(){
  const current=mediaURL('magazineUrl',url.value);
  const no=current.split('/article/')[1];
  const selected=articles.find(row=>row.editionNo===no);
  summary.textContent=no?'U# '+no+(selected?' · '+selected.title:'')+' · 변경':'U# 발행 글 선택';
  for(const button of list.querySelectorAll('button')){
   button.setAttribute('aria-pressed',String(button.dataset.issue===no));
  }
 }
 function choose(no){
  if(url.disabled)return;
  const next=articleURL(no);
  if(url.value!==next){
   url.value=next;
   url.dispatchEvent(new Event('input',{bubbles:true}));
  }
  picker.open=false;
  summary.focus();
 }
 function render(){
  if(loading||!articles.length)return;
  const rows=matchingArticles(articles,search.value);
  status.textContent=rows.length?`발행 글 ${rows.length}개`:'검색 결과가 없습니다. 다른 번호나 제목으로 검색해 주세요.';
  list.replaceChildren();
  for(const {editionNo,title} of rows){
   const li=document.createElement('li'),button=document.createElement('button');
   button.type='button';
   button.dataset.issue=editionNo;
   button.textContent=`#${editionNo} · ${title}`;
   button.onclick=()=>choose(editionNo);
   li.append(button);
   list.append(li);
  }
  list.scrollTop=0;
  updateSelection();
 }
 async function load(){
  if(loading)return;
  loading=true;
  retry.hidden=true;
  list.replaceChildren();
  status.textContent='U# 발행 글을 불러오는 중…';
  try{
   const response=await fetch('/api/magazine-articles',{credentials:'omit',signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw new Error();
   const data=await response.json();
   articles=data.articles.filter(row=>validEdition(row?.editionNo)&&typeof row.title==='string');
   if(!articles.length){
    status.textContent='발행 글이 없습니다. 아래에 링크를 직접 입력할 수 있어요.';
    retry.hidden=false;
   }
  }catch{
   articles=[];
   status.textContent='글 목록을 불러오지 못했습니다. 아래에 링크를 직접 입력할 수 있어요.';
   retry.hidden=false;
  }finally{
   loading=false;
   render();
  }
 }
 picker.ontoggle=()=>{
  if(!picker.open)return;
  search.value='';
  load();
  search.focus({preventScroll:true});
 };
 retry.onclick=load;
 // Searching is not an edit. Enter must never submit the surrounding editor.
 search.oninput=event=>{event.stopPropagation();render();};
 picker.onkeydown=event=>{
  if(event.isComposing||event.keyCode===229)return;
  if(event.key==='Escape'&&picker.open){
   event.preventDefault();
   picker.open=false;
   summary.focus();
  }else if(event.target===search&&event.key==='Enter'){
   event.preventDefault();
   list.querySelector('button')?.click();
  }else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   const row=event.target.closest('li');
   if(!row&&event.target!==search)return;
   event.preventDefault();
   if(event.key==='ArrowDown'){
    (row?row.nextElementSibling:list.firstElementChild)?.firstElementChild.focus();
   }else{
    (row?.previousElementSibling?.firstElementChild||search).focus();
   }
  }
 };
 url.addEventListener('input',updateSelection);
 updateSelection();
}
