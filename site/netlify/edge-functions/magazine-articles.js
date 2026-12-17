import {validEdition} from '../../js/exhibition-media.js';

// U#'s public index is already filtered to published articles. Never forward
// an admin cookie, search term, request header or user-supplied URL upstream.
const index='https://magazine.unframe.kr/api/article-index';
export const config={path:'/api/magazine-articles'};

export async function publishedArticles(fetcher=fetch){
 const response=await fetcher(index,{redirect:'error',signal:AbortSignal.timeout(7000)});
 if(!response.ok)throw new Error('U# index unavailable');
 const data=await response.json();
 if(!Array.isArray(data?.articles))throw new Error('Invalid U# index');
 const issues=new Map();
 for(const row of data.articles){
  if(!validEdition(row?.editionNo)||typeof row.title!=='string'||!row.title.trim())continue;
  if(('status' in row&&row.status!=='published')||('published' in row&&row.published!==true))continue;
  issues.set(row.editionNo,{editionNo:row.editionNo,title:row.title.trim()});
 }
 return [...issues.values()].sort((a,b)=>b.editionNo.localeCompare(a.editionNo,'en',{numeric:true}));
}

export default async function(request){
 if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
 try{
  const articles=await publishedArticles();
  return Response.json({articles},{headers:{'Cache-Control':'no-store'}});
 }catch{
  return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
 }
}
