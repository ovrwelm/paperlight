/* Paperlight offline: keep the app, fonts and dictionary on the phone after the first visit. */
const V='mreader-v161';
const CORE=['./','index.html','css/app.css','js/app.js','js/look.js','js/store.js','js/books.js','js/reader.js','js/dict.js','js/sounds.js','js/ink.js','js/feed.js','js/listen.js','js/pronounce.js','js/kokoro-worker.js',
  'fonts/literata.woff2','fonts/literata-italic.woff2','fonts/fraunces.woff2','fonts/fraunces-italic.woff2','fonts/instrument.woff2','fonts/bodoni.woff2','fonts/bodoni-italic.woff2','fonts/archivo.woff2','fonts/martian.woff2','fonts/funnel-display.woff2','fonts/martian-mono.woff2','fonts/genos.woff2','js/covers.js','js/pen.js','js/community.js','js/sync.js','js/wiki.js','vendor/jszip.min.js','vendor/pdf.min.js','vendor/pdf.worker.min.js','dict/irregular.json',
  'vendor/three/three.module.min.js','vendor/three/three.core.min.js','vendor/three/addons/geometries/RoundedBoxGeometry.js',
  'css/mr-lib.css','js/mr-read.js','js/mr-aa.js','js/mr-cards.js','js/mr-fv.js','css/mr-read.css','js/mgram.js','css/mgram.css','js/mr-blob.js','js/mr-open.js','js/mr-lib.js','js/mr-enter.js','js/mr-leave.js',
  'manifest.webmanifest','icons/icon-180.png','icons/icon-512.png'];
/* fetch every file fresh when installing; GitHub Pages lets browsers keep old copies for 10 minutes */
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  /* the app's own code (pages, scripts, styles): newest from the network when online, cached copy when offline.
     everything else (fonts, books, dictionary): cache first, it never changes */
  const code=e.request.mode==='navigate'||/\.(js|css|html|json|webmanifest)$/.test(u.pathname)&&!u.pathname.includes('/dict/')&&!u.pathname.includes('/books/');
  e.respondWith(caches.open(V).then(async c=>{
    const hit=await c.match(e.request,{ignoreSearch:true});
    if(code){try{const r=await fetch(e.request,{cache:'no-cache'});if(r.ok)c.put(e.request,r.clone());return r}catch(err){return hit||Response.error()}}
    const net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}).catch(()=>hit);
    return hit||net;
  }));
});
