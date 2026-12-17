import {validUpPlaylistID,upPlaylistID,upPlaylistURL} from './exhibition-media.js';
import {mediaPickerHTML,bindMediaPicker,normalizeSearch} from './media-picker.js';

export function matchingPlaylists(playlists,query){
 const key=normalizeSearch(query);
 return playlists.filter(({title})=>normalizeSearch(title).includes(key));
}
const playlistPicker={
 field:'ostUrl',className:'up-picker',label:'UP 공개 플레이리스트',countLabel:'플레이리스트',choose:'UP 공개 플레이리스트 선택',
 searchLabel:'플레이리스트 제목 검색',placeholder:'예: Christmas 또는 OBLIQUE',marker:'playlist',
 endpoint:'/api/up-playlists',collection:'playlists',
 valid:row=>validUpPlaylistID(row?.id),key:row=>row.id,match:matchingPlaylists,
 selectedKey:upPlaylistID,destination:upPlaylistURL,
 rowLabel:row=>row.title,selectedLabel:row=>row?'UP · '+row.title:'UP 플레이리스트 선택됨'
};
export const upPickerHTML=mediaPickerHTML(playlistPicker);
export const bindUpPicker=form=>bindMediaPicker(form,playlistPicker);
