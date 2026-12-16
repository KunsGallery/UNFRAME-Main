import {t} from './i18n.js';
import {CONTACT,inquiryURL,visitMaps} from './visit.js';

const address=t('footer.address');
document.querySelector('#visit-info').innerHTML=`
  <address>${address}</address>
  <div class="visit-hours">${t('footer.hours')}</div>
  <div class="visit-actions">
    ${visitMaps()}
    <button type="button" id="copy-visit-address">${t('visit.copy')}</button>
  </div>
  <div role="status" id="visit-status"></div>`;

document.querySelector('#copy-visit-address').addEventListener('click',async()=>{
  const message=document.querySelector('#visit-status');
  try{
    await navigator.clipboard.writeText(address.replace(/<br\s*\/?>/gi,' '));
    message.textContent=t('visit.copied');
  }catch{
    message.textContent=t('visit.manual');
  }
});
for(const link of document.querySelectorAll('[data-contact-kind]')){
  link.href=inquiryURL(link.dataset.contactKind);
}
document.querySelector('#contact-channels').innerHTML=`
  <a href="mailto:${CONTACT.email}">${CONTACT.email}</a>
  <a href="${CONTACT.tel}">${CONTACT.phone}</a>`;
