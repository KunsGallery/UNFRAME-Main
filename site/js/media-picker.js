import {mediaURL} from './exhibition-media.js';

export const mediaPickerHTML=options=>`
 <details class="media-picker ${options.className}">
  <summary>${options.choose}</summary>
  <div class="media-picker-panel">
   <label class="field"><span>${options.searchLabel}</span>
    <input type="search" autocomplete="off" placeholder="${options.placeholder}">
   </label>
   <p role="status"></p>
   <button type="button" class="text-link" data-retry hidden>다시 불러오기</button>
   <ul aria-label="${options.label}"></ul>
  </div>
 </details>`;

export const normalizeSearch=text=>text.normalize('NFC').toLowerCase().replace(/\s+/g,'');

export function bindMediaPicker(form,options){
 const url=form.elements[options.field];
 const picker=form.querySelector('.'+options.className);
 const summary=picker.querySelector('summary'),search=picker.querySelector('input');
 const status=picker.querySelector('[role=status]'),list=picker.querySelector('ul');
 const retry=picker.querySelector('[data-retry]');
 let entries=[],loading=false;

 function updateSelection(){
  const current=mediaURL(options.field,url.value);
  const key=options.selectedKey(current);
  const selected=entries.find(row=>options.key(row)===key);
  summary.textContent=key?options.selectedLabel(selected,key)+' · 변경':options.choose;
  for(const button of list.querySelectorAll('button')){
   button.setAttribute('aria-pressed',String(button.dataset[options.marker]===key));
  }
 }
 function choose(key){
  if(url.disabled)return;
  const next=options.destination(key);
  if(url.value!==next){
   url.value=next;
   url.dispatchEvent(new Event('input',{bubbles:true}));
  }
  picker.open=false;
  summary.focus();
 }
 function render(){
  if(loading||!entries.length)return;
  const rows=options.match(entries,search.value);
  status.textContent=rows.length?`${options.countLabel} ${rows.length}개`:`검색 결과가 없습니다. ${options.searchLabel.replace(' 검색','')}으로 다시 검색해 주세요.`;
  list.replaceChildren();
  for(const row of rows){
   const key=options.key(row);
   const li=document.createElement('li'),button=document.createElement('button');
   button.type='button';
   button.dataset[options.marker]=key;
   button.textContent=options.rowLabel(row);
   button.onclick=()=>choose(key);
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
  status.textContent=`${options.label} 목록을 불러오는 중…`;
  try{
   const response=await fetch(options.endpoint,{credentials:'omit',signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw new Error();
   const data=await response.json();
   entries=data[options.collection].filter(row=>options.valid(row)&&typeof row.title==='string');
   if(!entries.length){
    status.textContent=`${options.label} 목록이 비어 있습니다. 아래에 링크를 직접 입력할 수 있어요.`;
    retry.hidden=false;
   }
  }catch{
   entries=[];
   status.textContent='목록을 불러오지 못했습니다. 아래에 링크를 직접 입력할 수 있어요.';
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
