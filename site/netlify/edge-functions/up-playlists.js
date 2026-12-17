import {validUpPlaylistID} from '../../js/exhibition-media.js';

const index='https://up.unframe.kr/api/catalog';
export const config={path:'/api/up-playlists'};

const visible=row=>row&&row.isActive!==false&&row.isHidden!==true&&row.isUnlisted!==true&&
 row.discoverable!==false&&row.isDiscoverable!==false&&row.isPublic!==false&&
 (row.visibility===undefined||row.visibility==='public');

export async function publicPlaylists(fetcher=fetch){
 // Fixed public feed, not listeners' shared playlists, gathering or any private API.
 // Never pass along cookies, URL parameters, search terms or authorization.
 const response=await fetcher(index,{redirect:'error',signal:AbortSignal.timeout(7000)});
 if(!response.ok)throw new Error('UP catalog unavailable');
 const data=await response.json();
 if(!Array.isArray(data?.playlists)||!Array.isArray(data.tracks))throw new Error('Invalid UP catalog');
 const publicTracks=new Set(data.tracks.filter(row=>visible(row)&&row.status!=='draft'&&
  row.isPublished!==false&&validUpPlaylistID(row.id)&&typeof row.audioUrl==='string'&&row.audioUrl.trim()).map(row=>row.id));
 const playlists=new Map();
 for(const row of data.playlists){
  if(!visible(row)||row.status!=='published'||row.isPublished!==true||
   !validUpPlaylistID(row.id)||typeof row.title!=='string'||!row.title.trim()||
   !Array.isArray(row.trackIds)||!row.trackIds.some(id=>publicTracks.has(id)))continue;
  playlists.set(row.id,{id:row.id,title:row.title.trim()});
 }
 return [...playlists.values()];
}

export default async function(request){
 if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
 try{
  return Response.json({playlists:await publicPlaylists()},{headers:{'Cache-Control':'no-store'}});
 }catch{
  return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
 }
}
