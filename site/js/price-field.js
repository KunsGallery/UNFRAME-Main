import {wonAmount,groupDigits,usdEstimate,krwPerUsd,refreshRate,USD_MARKUP,shippingEstimate} from './price.js';
// The price field on staff and artist forms: an amount reads "200,000원" once typed, with the
// dollar figure visitors abroad will see underneath. Words ("가격 문의") are left alone.
export const priceValue=text=>{const won=wonAmount(text);return won===null?String(text??''):`${groupDigits(won)}원`;};
export function priceHint(text,rate=krwPerUsd(),art={}){
 const won=wonAmount(text);if(won===null)return '숫자로 입력하면 200,000원처럼 쉼표와 원이 붙고, 해외 관람객에게는 달러 금액과 배송비도 함께 보입니다.';
 const shipping=shippingEstimate(art);
 return `해외 표시: 약 US$${groupDigits(usdEstimate(won,rate))} (환율 ${groupDigits(rate)}원 + 환전·결제 수수료 ${Math.round((USD_MARKUP-1)*100)}%) · ${shipping===null?'해외 배송비 별도 문의':`해외 배송 약 US$${groupDigits(shipping)} 별도 (가장 긴 변 기준)`}`;
}
export function bindPriceField(input){
 if(!input)return;
 input.value=priceValue(input.value);
 const hint=document.createElement('small');hint.className='help price-hint';input.after(hint);
 // The shipping guide follows the size fields of the same form.
 const form=input.form,size=()=>({widthCm:form?.elements.widthCm?.value,heightCm:form?.elements.heightCm?.value,kind:form?.elements.kind?.value});
 const show=()=>{hint.textContent=priceHint(input.value,krwPerUsd(),size());};
 form?.addEventListener('input',event=>{if(['widthCm','heightCm','kind'].includes(event.target.name))show();});form?.addEventListener('change',event=>{if(event.target.name==='kind')show();});
 input.addEventListener('input',()=>{
  // Regroup digits as they are typed, keeping the caret's place from the end.
  const won=wonAmount(input.value);if(won!==null&&!/원/.test(input.value)){const fromEnd=input.value.length-input.selectionEnd;input.value=groupDigits(won);const at=Math.max(0,input.value.length-fromEnd);input.setSelectionRange(at,at);}
  show();
 });
 // While editing, the field holds just the digits and commas; "원" comes back on leaving it.
 input.addEventListener('focus',()=>{const won=wonAmount(input.value);if(won!==null)input.value=groupDigits(won);});
 input.addEventListener('blur',()=>{input.value=priceValue(input.value);show();});
 show();refreshRate().then(show);
}
