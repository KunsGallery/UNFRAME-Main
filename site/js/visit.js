import {t,lang} from './i18n.js';
import {venueChoice} from './exhibition-editor-model.js';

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

export const VISIT_MAPS=Object.freeze({
  kakao:'https://map.kakao.com/place/1854787193',
  naver:'https://naver.me/Gwfiryrr'
});

export function visitMaps(l=lang()){
  return Object.entries(VISIT_MAPS).map(([provider,url])=>
    `<a href="${url}" target="_blank" rel="noopener">${t('visit.'+provider,{},l)} <span aria-hidden="true">↗</span></a>`).join('');
}

// The original Korean editor venue is authoritative, not its display translation.
// An explicit different room, street or venue is never routed to UNFRAME.
export function isUnframeVisit(item){
  const venue=String(item.location||'').trim();
  if(!venue||venueChoice(venue)!=='unframe')return false;
  const address=String(item.address||'').replace(/\s+/g,' ').trim();
  return !address||(
    (/인사동\s*4길\s*17(?![-\d])/.test(address)||/\b17 Insadong 4-gil\b/i.test(address))
    && /\b108(?!\d)/.test(address)
  );
}

function knownVenueMap(value){
  try{
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||url.port)return false;
    const path=url.pathname.replace(/\/$/,'');
    if(url.origin==='https://kko.to')return path==='/ox6fb76Bsd';
    if(url.origin==='https://naver.me')return path==='/Gwfiryrr';
    if(url.origin==='https://place.map.kakao.com')return path==='/1854787193';
    if(url.origin==='https://map.kakao.com'&&/^\/(?:place|link\/map)\/1854787193$/.test(path))return true;
    if(url.origin==='https://map.naver.com'&&path==='/p/entry/place/2022906803')return true;
    // Replace only the exact former links, not an editor-authored search for a different venue.
    const query=t('visit.query',{},'ko'), decoded=decodeURIComponent(path);
    return (url.origin==='https://map.naver.com'&&decoded==='/p/search/'+query)
      || (url.origin==='https://map.kakao.com'&&decoded==='/link/search/'+query);
  }catch{return false;}
}

export function needsVenueMaps(item){
  const stored=String(item.mapUrl||'').trim();
  return isUnframeVisit(item)&&(!stored||knownVenueMap(stored));
}
