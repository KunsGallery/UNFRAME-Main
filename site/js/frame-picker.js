// The artwork form's frame choice as small picture tiles instead of a dropdown: each tile draws the
// frame round a sample picture, and hovering or choosing one shows a larger preview with a short note.
// The radios are named `frame`, so FormData and form.elements.frame.value work as with a select.
import {FRAMES} from './virtual-model.js';

export const FRAME_NOTES={
 canvas:'테두리 없이 캔버스 옆면이 보입니다.',
 black:'얇은 무광 블랙 원목 액자. 결이 은은하게 비칩니다.',
 white:'화이트 도장 원목 액자. 밝은 벽과 잘 어울립니다.',
 wood:'밝은 오크 원목 액자. 나뭇결이 살아 있습니다.',
 walnut:'짙은 월넛 원목 액자. 차분하고 고급스러운 느낌입니다.',
 gold:'브러시드 골드 메탈 액자.',
 silver:'브러시드 실버 메탈 액자.',
 'floater-black':'캔버스와 액자 사이에 그림자 틈이 있어 작품이 떠 보이는 블랙 플로터 액자.',
 'floater-wood':'캔버스와 액자 사이에 그림자 틈이 있어 작품이 떠 보이는 오크 플로터 액자.',
 'classic-gold':'구슬 장식이 새겨진 클래식 골드 액자. 고전 회화나 유화에 어울립니다.',
 'paper-black':'종이 작품용. 매트(여백 판)를 두르고 얇은 블랙 액자에 넣습니다.',
 'paper-oak':'종이 작품용. 아이보리 매트를 두르고 얇은 오크 액자에 넣습니다.',
 'paper-float':'종이를 판 위에 띄워 가장자리와 그림자가 보이게 합니다. 종이 자체가 작품의 일부일 때 좋습니다.',
 acrylic:'투명 아크릴 두 장 사이에 종이를 끼우고 모서리 금속 핀으로 겁니다.',
 none:'종이·포스터처럼 테두리 없이 벽에 붙입니다.'
};
const SWATCH={
 black:['#1e1e1f','#3a3936'],white:['#f2f0eb','#d6d1c6'],wood:['#b88353','#8a5a32'],walnut:['#6a442b','#3b2416'],
 gold:['#e2c27a','#9c7838'],silver:['#e4e5e4','#8e9090'],'floater-black':['#1a1a1b','#3a3936'],'classic-gold':['#d8b96a','#7e5e26'],'floater-wood':['#b88353','#8a5a32']
};

// A 60 x 60 drawing of the frame round a small landscape.
export function frameSwatch(frame){
 const id=`fs-${frame}`,picture=(x,y,size)=>`<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#d9cdb4"/><rect x="${x}" y="${y+size*.62}" width="${size}" height="${size*.38}" fill="#7f8f6a"/><circle cx="${x+size*.68}" cy="${y+size*.32}" r="${size*.12}" fill="#e9a95a"/>`;
 let body;
 if(frame==='canvas')body=`<rect x="14" y="14" width="36" height="36" fill="#bfb39b"/>${picture(10,10,36)}`;
 else if(frame==='none')body=`<rect x="11" y="11" width="38" height="38" fill="rgba(0,0,0,.12)"/>${picture(10,10,38)}`;
 else if(frame==='paper-black'||frame==='paper-oak'){
  const [light,dark]=SWATCH[frame==='paper-black'?'black':'wood'];
  body=`<rect x="6" y="6" width="48" height="48" fill="${dark}"/><rect x="8" y="8" width="44" height="44" fill="${light===SWATCH.black[0]?'#f7f6f2':'#f1ece0'}"/><rect x="17" y="17" width="26" height="26" fill="none" stroke="#d6d0c4" stroke-width="1"/>${picture(18,18,24)}`;
 }else if(frame==='paper-float')body=`<rect x="6" y="6" width="48" height="48" fill="#1e1e1f"/><rect x="8" y="8" width="44" height="44" fill="#ebe8e1"/><rect x="18" y="18" width="26" height="26" fill="rgba(0,0,0,.18)"/>${picture(16,15,26)}`;
 else if(frame==='acrylic')body=`<rect x="7" y="7" width="46" height="46" fill="#e3ecef" stroke="#b9c8cd"/>${picture(15,15,30)}${[[11,11],[49,11],[11,49],[49,49]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.6" fill="#9a9a96"/>`).join('')}`;
 else if(frame==='classic-gold')body=`<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6c97c"/><stop offset="1" stop-color="#8a6a2c"/></linearGradient></defs><rect x="4" y="4" width="52" height="52" fill="url(#${id})"/><rect x="8.5" y="8.5" width="43" height="43" fill="none" stroke="#6e5220" stroke-width="1.6" stroke-dasharray="1.6 1.4"/><rect x="12" y="12" width="36" height="36" fill="#a8843c"/>${picture(13,13,34)}`;
 else{
  const [light,dark]=SWATCH[frame],floater=frame.startsWith('floater-'),border=floater?4:7,gap=floater?3:0,inner=6+border+gap;
  body=`<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`
   +`<rect x="6" y="6" width="48" height="48" fill="url(#${id})"/>`
   +`<path d="M6 6L${6+border} ${6+border}M54 6L${54-border} ${6+border}M6 54L${6+border} ${54-border}M54 54L${54-border} ${54-border}" stroke="rgba(0,0,0,.25)" stroke-width=".6"/>`
   +(floater?`<rect x="${6+border}" y="${6+border}" width="${48-2*border}" height="${48-2*border}" fill="#111"/>`:'')
   +picture(inner,inner,60-2*inner);
 }
 return `<svg viewBox="0 0 60 60" width="60" height="60" aria-hidden="true">${body}</svg>`;
}

export function framePickerHTML(value,{label='작품 형태 · 액자',disabled=false,badge=''}={}){
 const tiles=Object.entries(FRAMES).map(([key,text])=>`<label class="frame-option" data-frame="${key}"><input type="radio" name="frame" value="${key}" ${key===value?'checked':''} ${disabled?'disabled':''}><span class="frame-swatch">${frameSwatch(key)}</span><span class="frame-name">${text.replace(/ \(.*\)$/,'').replace(/ 액자$/,'')}</span></label>`).join('');
 return `<fieldset class="frame-picker"><legend>${label} ${badge}</legend><div class="frame-options">${tiles}</div><div class="frame-preview" aria-live="polite"><span class="frame-preview-art"></span><p></p></div></fieldset>`;
}

// Shows the hovered tile, or the chosen one when the pointer leaves, in the preview box.
export function bindFramePicker(root){
 const picker=root.querySelector('.frame-picker');if(!picker)return;
 const art=picker.querySelector('.frame-preview-art'),note=picker.querySelector('.frame-preview p');
 const show=frame=>{if(!frame)return;art.innerHTML=frameSwatch(frame).replace('width="60" height="60"','width="120" height="120"');note.innerHTML=`<strong>${FRAMES[frame]}</strong><br>${FRAME_NOTES[frame]||''}`;};
 const chosen=()=>picker.querySelector('input[name=frame]:checked')?.value;
 picker.addEventListener('mouseover',event=>show(event.target.closest('.frame-option')?.dataset.frame));
 picker.addEventListener('focusin',event=>show(event.target.closest('.frame-option')?.dataset.frame));
 picker.addEventListener('mouseleave',()=>show(chosen()));
 picker.addEventListener('change',()=>show(chosen()));
 show(chosen()||'canvas');
}
