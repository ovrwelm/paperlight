/* Paperlight storage: books, files and settings live in IndexedDB on this device only. */
const DB_NAME='paperlight',VER=1;let dbp;
function db(){
  return dbp||(dbp=new Promise((res,rej)=>{
    const r=indexedDB.open(DB_NAME,VER);
    r.onupgradeneeded=()=>{const d=r.result;
      if(!d.objectStoreNames.contains('books'))d.createObjectStore('books',{keyPath:'id'});
      if(!d.objectStoreNames.contains('files'))d.createObjectStore('files',{keyPath:'id'});
      if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv',{keyPath:'k'});};
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);
  }));
}
function tx(store,mode,fn){return db().then(d=>new Promise((res,rej)=>{
  const t=d.transaction(store,mode),s=t.objectStore(store);let out;
  Promise.resolve(fn(s)).then(v=>out=v);t.oncomplete=()=>res(out);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error);}))}
const req=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
/* Safari can refuse to store Blobs in IndexedDB in some modes, so files are stored as plain bytes */
async function pack(b){if(!b?.cover||!(b.cover instanceof Blob))return b;return {...b,cover:{__bytes:await b.cover.arrayBuffer(),type:b.cover.type}}}
function unpack(b){if(b?.cover?.__bytes)return {...b,cover:new Blob([b.cover.__bytes],{type:b.cover.type})};return b}
const changed=()=>dispatchEvent(new Event('mr:books'));   // js/sync.js listens
export const Books={
  all:()=>tx('books','readonly',s=>req(s.getAll())).then(a=>a.map(unpack)),
  get:id=>tx('books','readonly',s=>req(s.get(id))).then(unpack),
  put:async b=>{const p=await pack(b);const r=await tx('books','readwrite',s=>req(s.put(p)));changed();return r},
  /* change a stored book in one step, so nothing written meanwhile is lost: fn gets the stored record and returns the new one
     (undefined: leave it, null: delete it). The cover inside is in its stored form. quiet: not a change made by the reader (sync.js) */
  patch:async(id,fn,quiet)=>{await tx('books','readwrite',async s=>{const n=fn(await req(s.get(id)));if(n===null)await req(s.delete(id));else if(n)await req(s.put(n))});if(!quiet)changed()},
  del:id=>Promise.all([tx('books','readwrite',s=>req(s.delete(id))),tx('files','readwrite',s=>req(s.delete(id)))]),
};
export const Files={
  get:id=>tx('files','readonly',s=>req(s.get(id))).then(r=>!r?null:r.bytes?new Blob([r.bytes],{type:r.type||''}):r.blob||null),
  put:async(id,blob)=>{const bytes=await blob.arrayBuffer();return tx('files','readwrite',s=>req(s.put({id,bytes,type:blob.type||''})))},
  del:id=>tx('files','readwrite',s=>req(s.delete(id))),
};
export const KV={
  get:k=>tx('kv','readonly',s=>req(s.get(k))).then(r=>r?r.v:undefined).catch(()=>undefined),
  set:(k,v)=>tx('kv','readwrite',s=>req(s.put({k,v}))).catch(()=>{}),
};
export const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
/* ask the browser not to evict this library when storage runs low (helps on iPhone) */
export async function persist(){try{if(navigator.storage?.persisted&&await navigator.storage.persisted())return true;return await navigator.storage?.persist?.()}catch(e){return false}}
export async function usage(){try{const e=await navigator.storage.estimate();return e}catch(e){return null}}
