import {t} from './i18n.js';
// Artwork prices are typed in won. A plain number reads as "200,000원" and gets a dollar estimate for
// visitors abroad: the day's rate plus 6% for exchange and payment fees, rounded up to $10. Shipping
// abroad is estimated apart from the price, by the work's longest side (see SHIPPING_USD). Anything
// else ("가격 문의") is shown as typed.
export const USD_MARKUP=1.06,FALLBACK_KRW_PER_USD=1400;
// International express from Seoul with packing and insurance, by longest side in cm: rough guides
// for the gallery to adjust. Larger works, and objects, are quoted on request.
export const SHIPPING_USD=[[50,60],[100,150],[150,300]];
export function shippingEstimate(art={}){
 if(art.kind==='object')return null;
 const side=Math.max(Number(art.widthCm)||0,Number(art.heightCm)||0);if(!side)return null;
 return SHIPPING_USD.find(([upTo])=>side<=upTo)?.[1]??null;
}
const RATE_KEY='unframe-usd-rate',RATE_TTL=12*3600*1000,RATE_URL='https://open.er-api.com/v6/latest/USD';
// The number of won in a price, or null when it is not a plain amount.
export function wonAmount(text){
 // Commas anywhere count as separators: typing into "5,000" gives "5,0000" before it is regrouped.
 const plain=String(text??'').replace(/[\s,]/g,'').replace(/(\uC6D0|krw|₩)/gi,'');
 return /^\d+$/.test(plain)?Number(plain):null;
}
export const groupDigits=number=>Math.round(number).toLocaleString('en-US');
// The stored form: digits only for an amount, the text as typed otherwise.
export const storedPrice=text=>{const won=wonAmount(text);return won===null?String(text??'').trim():String(won);};
export function usdEstimate(won,krwPerUsd=FALLBACK_KRW_PER_USD){return Math.ceil(won*USD_MARKUP/krwPerUsd/10)*10;}
// The last known rate (won per dollar), from this browser's cache or the fallback.
export function krwPerUsd(){
 try{const saved=JSON.parse(globalThis.localStorage?.getItem(RATE_KEY)||'null');if(saved?.rate>500&&saved.rate<5000)return saved.rate;}catch{}
 return FALLBACK_KRW_PER_USD;
}
// Refreshes the cached rate at most every 12 hours; failures keep the last rate.
export async function refreshRate(fetcher=globalThis.fetch){
 try{
  const saved=JSON.parse(globalThis.localStorage?.getItem(RATE_KEY)||'null');if(saved&&Date.now()-saved.at<RATE_TTL)return saved.rate;
  const response=await fetcher(RATE_URL);if(!response.ok)return krwPerUsd();
  const rate=Number((await response.json())?.rates?.KRW);if(!(rate>500&&rate<5000))return krwPerUsd();
  globalThis.localStorage?.setItem(RATE_KEY,JSON.stringify({rate,at:Date.now()}));return rate;
 }catch{return krwPerUsd();}
}
// "200,000원 (약 US$160)" in Korean, "₩200,000 (approx. US$160)" in English; with `art`, the
// shipping estimate follows: "· 해외 배송 약 US$60 별도", or "· 해외 배송비 별도 문의".
export function priceText(text,{rate=krwPerUsd(),lang,art=null}={}){
 const won=wonAmount(text);if(won===null)return String(text??'').trim();
 const price=t('price.withUsd',{won:groupDigits(won),usd:groupDigits(usdEstimate(won,rate))},lang);
 if(!art)return price;
 const shipping=shippingEstimate(art);
 return price+(shipping===null?t('price.shippingAsk',{},lang):t('price.shipping',{usd:groupDigits(shipping)},lang));
}
