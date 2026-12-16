import {escapeHTML as e,imageURL,dateRange} from './model.js';
import {mediaAnchors} from './exhibition-media-view.js';
import {hashFor} from './virtual-links.js';
import {exhibitionWorks,homeExhibitions} from './home-content-model.js';
import {t,localized,localHref} from './i18n.js';
function experienceNav(item,rooms,url){
 const online=rooms.some(room=>room.exhibition.id===item.id&&room.exhibition.published===true&&room.gallery.settings.published===true);
 const links=mediaAnchors(item);
 if(!online&&!links)return '';
 return `<nav class="home-exhibition-links" aria-label="${e(t('ex.mediaNav'))} · ${e(localized(item,'title'))}">${online?`<a href="${e(url)}#ex-online">${t('ex.online')}</a>`:''}${links}</nav>`;
}
export function currentExhibitionsView(items,rooms,cover,{loading=false,failed=false}={}){
 const {items:current,past}=homeExhibitions(items);
 if(!current.length)return `<div class="home-empty"><p>${t('home.preparingNext')}</p><a href="${localHref('/exhibition')}">${t('home.exploreArchive')}</a></div>`;
 // With nothing on view, the latest exhibition stands in, under a note that the next one is in preparation.
 return (past?`<p class="home-past-note">${t('home.preparingNext')} <a href="${localHref('/exhibition')}">${t('home.exploreArchive')}</a></p>`:'')+current.map(item=>{const poster=cover(item.cover),url=localHref(`/exhibition/${encodeURIComponent(item.id)}`),works=exhibitionWorks(item.id,rooms),title=localized(item,'title');return `<article class="home-exhibition-row"><div class="home-exhibition-info"><a class="home-exhibition-poster" href="${url}">${imageURL(poster?.url)?`<img src="${e(imageURL(poster.url))}" alt="${e(item.cover?.alt||t('home.posterAlt',{title}))}" loading="lazy">`:''}</a><div><h3>${e(title)}</h3><p class="home-exhibition-artists">${e(item.artists)}</p><p>${e(dateRange(item))}<br>${e(localized(item,'location'))}</p><a class="home-exhibition-detail" href="${url}">${t('home.exhibitionDetail')}</a></div>${experienceNav(item,rooms,url)}</div><div class="home-exhibition-works">${works.length?works.map(({artwork,galleryId})=>`<a class="home-work" href="${localHref(`/virtual-gallery/${encodeURIComponent(galleryId)}`)}${hashFor(artwork.id)}" aria-label="${e(t('home.workLabel',{artist:artwork.artist,title:localized(artwork,'title'),exhibition:title}))}"><figure><div class="home-work-image"><img src="${e(imageURL(artwork.image?.url))}" alt="${e(artwork.image?.alt||localized(artwork,'title'))}" loading="lazy"></div><figcaption><span>${e(artwork.artist)}</span><strong>${e(localized(artwork,'title'))}</strong>${artwork.year?`<small>${e(artwork.year)}</small>`:''}</figcaption></figure></a>`).join(''):`<p class="home-works-message" ${loading?'role="status"':''}>${loading?t('home.worksLoading'):failed?t('home.worksFailed'):t('home.worksPreparing')}</p>`}</div></article>`;}).join('');
}
