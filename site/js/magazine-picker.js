import {validEdition} from './exhibition-media.js';
import {mediaPickerHTML,bindMediaPicker,normalizeSearch} from './media-picker.js';

export function matchingArticles(articles,query){
 const key=normalizeSearch(query).replace(/^#(?=\d)/,'');
 return articles.filter(({editionNo,title})=>editionNo.includes(key)||normalizeSearch(title).includes(key));
}
const articlePicker={
 field:'magazineUrl',className:'magazine-picker',label:'U# 발행 글',countLabel:'발행 글',choose:'U# 발행 글 선택',
 searchLabel:'번호 또는 제목 검색',placeholder:'예: 026 또는 크리스마스',marker:'issue',
 endpoint:'/api/magazine-articles',collection:'articles',
 valid:row=>validEdition(row?.editionNo),key:row=>row.editionNo,match:matchingArticles,
 selectedKey:url=>url.split('/article/')[1],
 destination:no=>'https://magazine.unframe.kr/article/'+no,
 rowLabel:({editionNo,title})=>`#${editionNo} · ${title}`,
 selectedLabel:(row,no)=>'U# '+no+(row?' · '+row.title:'')
};
export const magazinePickerHTML=mediaPickerHTML(articlePicker);
export const bindMagazinePicker=form=>bindMediaPicker(form,articlePicker);
