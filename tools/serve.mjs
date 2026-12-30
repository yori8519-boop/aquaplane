// Petit serveur statique pour le développement : node tools/serve.mjs [port] [dossier brut]
import http from 'http';import fs from 'fs';import path from 'path';
const root=process.cwd(),port=+process.argv[2]||5173,raw=process.argv[3];
const T={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',webp:'image/webp',jpg:'image/jpeg',png:'image/png',wasm:'application/wasm'};
http.createServer((q,s)=>{
  const u=decodeURIComponent(q.url.split('?')[0]);
  if(q.method==='POST'&&u.startsWith('/save/')&&raw){const f=path.join(raw,'out',path.basename(u));fs.mkdirSync(path.dirname(f),{recursive:true});q.pipe(fs.createWriteStream(f)).on('finish',()=>s.end('ok'));return}
  const base=u.startsWith('/raw/')&&raw?raw:root;let f=path.join(base,u.startsWith('/raw/')?u.slice(4):u);
  if(!path.resolve(f).startsWith(path.resolve(base))){s.writeHead(403);return s.end()}
  if(u.endsWith('/'))f=path.join(f,'index.html');
  fs.readFile(f,(e,b)=>{if(e){s.writeHead(404);return s.end('404')}s.writeHead(200,{'Content-Type':T[path.extname(f).slice(1)]||'application/octet-stream','Cache-Control':'no-store'});s.end(b)})
}).listen(port,'127.0.0.1',()=>console.log('http://localhost:'+port));
