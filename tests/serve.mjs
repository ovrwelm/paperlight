// Tiny file server for the tests: serves this folder on http://localhost:8150
import http from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join,normalize} from 'node:path';
const root=normalize(join(import.meta.dirname,'..'));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.epub':'application/epub+zip','.wasm':'application/wasm'};
http.createServer(async(q,r)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p.endsWith('/'))p+='index.html';
  const f=normalize(join(root,p));if(!f.startsWith(root)){r.writeHead(403);return r.end()}
  try{const b=await readFile(f);r.writeHead(200,{'content-type':types[extname(f)]||'application/octet-stream','cache-control':'no-store'});r.end(b)}
  catch{r.writeHead(404);r.end()}}).listen(8150,'127.0.0.1');
