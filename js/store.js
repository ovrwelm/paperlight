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
export const Books={
  all:()=>tx('books','readonly',s=>req(s.getAll())),
  get:id=>tx('books','readonly',s=>req(s.get(id))),
  put:b=>tx('books','readwrite',s=>req(s.put(b))),
  del:id=>Promise.all([tx('books','readwrite',s=>req(s.delete(id))),tx('files','readwrite',s=>req(s.delete(id)))]),
};
export const Files={
  get:id=>tx('files','readonly',s=>req(s.get(id))).then(r=>r&&r.blob),
  put:(id,blob)=>tx('files','readwrite',s=>req(s.put({id,blob}))),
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
