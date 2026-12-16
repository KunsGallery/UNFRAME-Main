import {t,lang} from './i18n.js';

export const CONTACT = Object.freeze({
  email:'support@unframe.kr', phone:'0502-5553-6671', tel:'tel:050255536671'
});

export function inquiryURL(kind,l=lang()){
  const key=kind==='rental'?'contact.rental':kind==='collaboration'?'contact.collab':null;
  const mail='mailto:'+CONTACT.email;
  if(!key)return mail;
  const subject=encodeURIComponent('[UNFRAME] '+t(key,{},l));
  return mail+'?subject='+subject+'&body='+encodeURIComponent(t(key+'Text',{},l));
}

export function visitMaps(l=lang()){
  // Same venue query as the Imweb site. Keep local Korean search terms in both languages.
  const query=encodeURIComponent(t('visit.query',{},'ko'));
  return [
    ['https://map.naver.com/p/search/','visit.naver'],
    ['https://map.kakao.com/link/search/','visit.kakao']
  ].map(([base,key])=>`<a href="${base}${query}" target="_blank" rel="noopener">${t(key,{},l)} <span aria-hidden="true">↗</span></a>`).join('');
}

// An offsite event or an editor's custom map must never be routed to Insadong.
export function needsVenueMaps(item){
  const address=String(item.address||'').replace(/\s+/g,' ').trim();
  return !String(item.mapUrl||'').trim() && /unframe/i.test(item.location||'')
    && ['ko','en'].some(l=>address.includes(t('visit.street',{},l)))
    && /\b108(?!\d)/.test(address) && !/17[-\d]/.test(address);
}
