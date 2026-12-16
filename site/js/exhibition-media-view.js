import {escapeHTML as e} from './model.js';
import {exhibitionMedia} from './exhibition-media.js';
import {t} from './i18n.js';

export function mediaAnchors(item){
 const {magazineUrl,ostUrl}=exhibitionMedia(item);
 return [[magazineUrl,'ex.magazine'],[ostUrl,'ex.ost']].filter(([url])=>url).map(([url,key])=>
  `<a class="ex-media-link" href="${e(url)}" target="_blank" rel="noopener noreferrer" aria-label="${e(t(key))} · ${e(t('ex.opensNew'))}">${e(t(key))} <span aria-hidden="true">↗</span></a>`
 ).join('');
}
