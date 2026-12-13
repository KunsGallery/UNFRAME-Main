import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wonAmount,storedPrice,usdEstimate,priceText,refreshRate,krwPerUsd,shippingEstimate} from '../js/price.js';
import {priceValue,priceHint} from '../js/price-field.js';
import {copyDetails,COPY_FIELDS} from '../js/artwork-form.js';
test('a won amount is read however it is typed; words stay words',()=>{
 for(const text of ['200000','200,000','200,000원','200,000 원','₩200,000','2,00000','20,0000'])assert.equal(wonAmount(text),200000,text);
 assert.equal(wonAmount('5,50000'),550000,'a comma left behind while typing');
 for(const text of ['가격 문의','','200,000 USD',','])assert.equal(wonAmount(text),null,text);
 assert.equal(storedPrice('200,000원'),'200000');assert.equal(storedPrice(' 가격 문의 '),'가격 문의');
 assert.equal(priceValue('200000'),'200,000원');assert.equal(priceValue('가격 문의'),'가격 문의');
});
test('the dollar figure adds 6% for exchange and payment fees, rounded up to $10',()=>{
 assert.equal(usdEstimate(200000,1400),160); // 200,000 × 1.06 ÷ 1,400 = 151.4 → 160
 assert.equal(usdEstimate(10000000,1326),8000);
 assert.equal(priceText('200000',{rate:1400,lang:'ko'}),'200,000원 (약 US$160)');
 assert.equal(priceText('200,000원',{rate:1400,lang:'en'}),'₩200,000 (approx. US$160)');
 assert.equal(priceText('가격 문의',{rate:1400,lang:'ko'}),'가격 문의');
});
test('shipping abroad is estimated apart, by the longest side; big works and objects are quoted',()=>{
 assert.equal(shippingEstimate({widthCm:45,heightCm:50}),60);assert.equal(shippingEstimate({widthCm:65,heightCm:91}),150);
 assert.equal(shippingEstimate({widthCm:130,heightCm:97}),300);assert.equal(shippingEstimate({widthCm:200,heightCm:150}),null);
 assert.equal(shippingEstimate({kind:'object',widthCm:30,heightCm:30}),null);assert.equal(shippingEstimate({}),null);
 assert.equal(priceText('200000',{rate:1400,lang:'ko',art:{widthCm:45,heightCm:65}}),'200,000원 (약 US$160) · 해외 배송 약 US$150 별도');
 assert.equal(priceText('200000',{rate:1400,lang:'en',art:{widthCm:200,heightCm:150}}),'₩200,000 (approx. US$160) · international shipping quoted on request');
 assert.equal(priceHint('200000',1400,{widthCm:45,heightCm:50}),'해외 표시: 약 US$160 (환율 1,400원 + 환전·결제 수수료 6%) · 해외 배송 약 US$60 별도 (가장 긴 변 기준)');
});
test('the rate is fetched at most twice a day and bad answers keep the last rate',async()=>{
 const values=new Map();globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 let calls=0;const fetcher=async()=>{calls++;return Response.json({rates:{KRW:1450.5}});};
 assert.equal(await refreshRate(fetcher),1450.5);assert.equal(await refreshRate(fetcher),1450.5);assert.equal(calls,1);assert.equal(krwPerUsd(),1450.5);
 values.clear();assert.equal(await refreshRate(async()=>Response.json({rates:{KRW:3}})),krwPerUsd());
 assert.equal(await refreshRate(async()=>{throw new Error('offline');}),krwPerUsd());
 delete globalThis.localStorage;
});
test('copying from a saved work takes its details but not its title, image or wall',()=>{
 const source={id:'a',title:'한글꽃',image:{path:'x'},description:'설명',wall:'left',year:'2026',medium:'Washing and ink on denim',widthCm:45,heightCm:65,frame:'canvas',canvasThickness:3.5,saleStatus:'available',price:'200000'};
 const copied=copyDetails(source);
 assert.deepEqual(Object.keys(copied).sort(),COPY_FIELDS.filter(key=>key in source).sort());
 for(const key of ['title','image','description','wall','id'])assert.ok(!(key in copied),key);
});
