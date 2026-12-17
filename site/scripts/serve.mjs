import magazineArticles from '../netlify/edge-functions/magazine-articles.js';
import upPlaylists from '../netlify/edge-functions/up-playlists.js';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {PUBLIC_PAGES,translateHTML} from './i18n-html.mjs';
const root=resolve(import.meta.dirname,'..');const port=Number(process.env.PORT||4173);const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.webp':'image/webp','.png':'image/png'};
createServer(async(req,res)=>{try{let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(path==='/api/magazine-articles'||path==='/api/up-playlists'){
  const result=await (path==='/api/magazine-articles'?magazineArticles:upPlaylists)(req);
  res.writeHead(result.status,Object.fromEntries(result.headers));
  res.end(await result.text());
  return;
 }
 const english=/^\/en(\/|$)/.test(path);if(english)path=path.slice(3)||'/';if(/^\/shop-preview\/[^/]+\/?$/.test(path))path='/shop-preview.html';if(path==='/')path='/index.html';if(/^\/virtual-gallery(?:\/submission)?(?:\/[^/]+)?\/?$/.test(path))path='/virtual-gallery.html';if(/^\/artist-studio(?:\/[^/]+)?\/?$/.test(path))path='/artist-studio.html';if(path==='/about'||path==='/about/')path='/about.html';if(path==='/project-scroll'||path==='/project-scroll/')path='/project-scroll.html';if(path==='/project-lab'||path==='/project-lab/')path='/project-lab.html';if(path==='/project'||path==='/project/')path='/project.html';if(path==='/admin'||path==='/admin/')path='/admin.html';if(path==='/exhibition'||path==='/exhibition/')path='/exhibition.html';if(/^\/exhibition\/[^/]+\/?$/.test(path))path='/detail.html';if(/^\/exhibitions\/[^/]+\/?$/.test(path)){res.writeHead(301,{Location:path.replace('/exhibitions/','/exhibition/')});res.end();return;}const file=resolve(root,'.'+path);if(!file.startsWith(root+'/')){res.writeHead(403);res.end();return;}if(!(await stat(file)).isFile())throw Error();const page=file.slice(root.length+1);if(english&&!PUBLIC_PAGES.includes(page))throw Error();const body=english?translateHTML(await readFile(file,'utf8'),'en'):await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body);}catch{res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('페이지를 찾을 수 없습니다.');}}).listen(port,'127.0.0.1',()=>console.log(`Local: http://127.0.0.1:${port}`));
