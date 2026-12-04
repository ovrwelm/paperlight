/* Paperlight offline: keep the app, fonts and dictionary on the phone after the first visit. */
const V='paperlight-v8';
const CORE=['./','index.html','css/app.css','js/app.js','js/look.js','js/store.js','js/books.js','js/reader.js','js/dict.js','js/sounds.js','js/ink.js',
  'fonts/literata.woff2','fonts/literata-italic.woff2','fonts/fraunces.woff2','fonts/fraunces-italic.woff2','fonts/instrument.woff2','fonts/bodoni.woff2','fonts/bodoni-italic.woff2','fonts/archivo.woff2','fonts/martian.woff2','js/covers.js','js/pen.js','js/community.js','js/layout-fe.js','fonts/unbounded.woff2','fonts/dmmono.woff2','fonts/dmmono-500.woff2','vendor/jszip.min.js','vendor/pdf.min.js','vendor/pdf.worker.min.js','dict/irregular.json',
  'manifest.webmanifest','icons/icon-180.png','icons/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  /* app files: use the cache, refresh it in the background when online */
  e.respondWith(caches.open(V).then(async c=>{
    const hit=await c.match(e.request,{ignoreSearch:true});
    const net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}).catch(()=>hit);
    return hit||net;
  }));
});
