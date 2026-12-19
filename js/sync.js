/* Private sync: the same books, reading place, bookmarks and m-gram likes/notes on all of one person's devices.
   Every device keeps its whole library in IndexedDB and works offline; this file swaps changes through the "sync" edge function
   (supabase/functions/sync), which only answers to the library's secret code.
   A book is recognised by the fingerprint (SHA-256) of its file, so the same file added on two devices is one book. */
import {Books,Files,KV,uid} from './store.js';

const FN='https://gaqnznymryliihbfqspr.supabase.co/functions/v1/sync';
const KEY='sb_publishable_qKjqsp5k_P6GHcRfa_d3Cg_Vb4UfPb_';
const MAX_FILE=50*1024*1024,HOUR=36e5;

/* ---------- merging (pure) ---------- */
/* when the reader last really moved in the book. Books read before sync existed only know when they were last opened. */
export const place=b=>b.placeAt??((b.progress?.pct||0)>0?b.opened||0:0);
/* the last sign that someone wants this book; a removal only counts if it came later */
const alive=b=>Math.max(place(b),b.back||0,b.sample?0:b.added||0);
const sig=v=>typeof v==='string'?v.length+v.slice(-24):v;
const FLAGS={finished:v=>!!v,mgNight:v=>!!v,avatar:v=>v||''};
/* bookmarks, likes and notes as one list of named items */
function items(b){const m=new Map(),f=b.feed||{};
  for(const x of b.marks||[])m.set('m'+(x.k||x.at),x);
  for(const id in f.likes||{})m.set('l'+id,f.likes[id]);
  for(const id in f.notes||{})for(const n of f.notes[id])m.set('n'+id+'|'+n.at,n);
  return m}
/* what this device and the online copy agreed on last time. It is stored on the book itself, so an older copy of the book always
   carries its own older agreement. It is how "deleted here" is told apart from "added there". */
const baseOf=(r,who)=>({who,items:[...items(r).keys()],...Object.fromEntries(Object.entries(FLAGS).map(([k,f])=>[k,sig(f(r[k]))]))});
/* l = this device, r = the online copy, who = which library (an agreement with another library does not count) */
export function merge(l,r,who){
  const base=l.base?.who===who?l.base:null,old=new Set(base?.items),L=items(l),R=items(r),all=new Map();
  for(const [k,v] of R)if(L.has(k)||!old.has(k))all.set(k,v);
  for(const [k,v] of L)if(!R.has(k)&&!old.has(k))all.set(k,v);
  const far=place(r)>=place(l)?r:l,marks=[],feed={likes:{},notes:{}};
  for(const [k,v] of [...all].sort((a,b)=>(a[1].at||0)-(b[1].at||0)||(a[0]<b[0]?-1:1))){
    if(k[0]==='m')marks.push(v);else if(k[0]==='l')feed.likes[k.slice(1)]=v;
    else{const id=k.slice(1,k.lastIndexOf('|'));(feed.notes[id]=feed.notes[id]||[]).push(v)}}
  const out={kind:r.kind,title:r.title,author:r.author||'',size:r.size,scanned:r.scanned,fromPdf:r.fromPdf,sample:r.sample,
    added:Math.min(l.added||Infinity,r.added||Infinity),opened:Math.max(l.opened||0,r.opened||0),back:Math.max(l.back||0,r.back||0),
    progress:far.progress,placeAt:place(far),marks,feed};
  for(const [k,f] of Object.entries(FLAGS)){const a=f(l[k]),b=f(r[k]);out[k]=!base?a||b:sig(a)!==base[k]?a:b}
  return clean(out)}
/* the database refuses half emoji (text cut at 90 letters) and empty characters */
const clean=v=>typeof v==='string'?v.replace(/\p{Cs}|\0/gu,''):Array.isArray(v)?v.map(clean):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(e=>e[1]!==undefined).map(([k,x])=>[k,clean(x)])):v;
const stable=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort((a,b)=>a[0]<b[0]?-1:1)):x);
const same=(a,b)=>stable(a)===stable(b);

/* ---------- talking to the server ---------- */
let X,st=null,state='',okAt=0;   // X: helpers from app.js; st: the last known online copy {who,since,rows}; state: what Settings shows
const on=()=>!!X?.S.syncCode;
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const sha=async b=>hex(await crypto.subtle.digest('SHA-256',b));
async function call(action,body={},code=X.S.syncCode){
  let r;const text=JSON.stringify({action,code,...body});
  try{r=await fetch(FN,{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY},body:text,keepalive:document.hidden&&text.length<30000})}   // keepalive: finishes even if the phone is being locked
  catch(e){throw new Error('No connection. Sync needs internet.')}
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw Object.assign(new Error(j.error||'Sync had a problem. It will try again by itself.'),{full:j.full});
  return j}
const still=code=>{if(X.S.syncCode!==code)throw new Error('Sync was turned off')};
const keyOf=b=>b.sample?b.id:b.sha;
const isOpen=b=>X.R.currentBook()?.id===b.id;
const gones=async()=>await KV.get('syncGone')||{};
async function dropGone(k){const g=await gones();delete g[k];await KV.set('syncGone',g)}

/* compare this device with the online copy: apply what is new to the device, return what is new for the others */
async function reconcile(who){
  const local=new Map(),push=[],gone=await gones();let changed=false;
  for(const b of (await Books.all()).filter(b=>!b.hiddenCopy)){
    if(!keyOf(b)){const f=await Files.get(b.id);if(!f)continue;
      const s=await sha(await f.arrayBuffer());await Books.patch(b.id,c=>c&&{...c,sha:s},true);b.sha=s;if(isOpen(b))X.R.currentBook().sha=s}
    const k=keyOf(b),twin=local.get(k);
    if(!twin){local.set(k,b);continue}
    /* the same file twice on this device: one book, with everything from both */
    if(isOpen(b)||isOpen(twin))continue;
    const pdf=await Files.get(b.id+':pdf');if(pdf&&!await Files.get(twin.id+':pdf'))await Files.put(twin.id+':pdf',pdf);
    await Books.patch(twin.id,c=>c&&{...c,...merge({...c,base:null},b)},true);await Books.del(b.id);await Files.del(b.id+':pdf');
    local.set(k,await Books.get(twin.id));changed=true}
  for(const k of new Set([...local.keys(),...Object.keys(st.rows),...Object.keys(gone)])){
    let l=local.get(k);const row=st.rows[k],r=row?.data,expect=row?.rev||0;
    if(gone[k]){
      if(l||!r||r.removed||alive(r)>gone[k])await dropGone(k);   // added again here, or read somewhere else since
      else{push.push({key:k,expect,data:{removed:gone[k]}});continue}}
    if(!l)continue;                                              // only online: files() fetches it
    if(isOpen(l))l=X.R.currentBook();
    if(r?.removed&&alive(l)<=r.removed){
      if(isOpen(l))continue;
      let died=false;await Books.patch(l.id,c=>{died=c&&alive(c)<=r.removed;return died?null:undefined},true);
      if(died){await Files.del(l.id);await Files.del(l.id+':pdf');X.forget(l.id);if(l.sample){X.S.samplesGone=[...new Set([...(X.S.samplesGone||[]),l.id])];X.save()}changed=true}
      continue}
    const live=r&&!r.removed?r:null,m=live?merge(l,live,who):merge({...l,base:null},l);
    if(!live||!same(m,live))push.push({key:k,expect,data:m});
    if(live&&!isOpen(l))await Books.patch(l.id,c=>{if(!c)return;
      const n={...c,...merge(c,live,who),base:baseOf(live,who)};if(same({...n,cover:0},{...c,cover:0}))return;changed=true;return n},true)}
  if(changed&&!X.reading())await X.loadLib();
  return push}

async function pass(){
  const code=X.S.syncCode,who=(await sha(new TextEncoder().encode(code))).slice(0,12);
  if(!st)st=await KV.get('sync');
  if(st?.who!==who)st={who,since:0,rows:{}};
  const mine=st;let first=!st.since;
  for(let i=0;i<60;i++){
    const push=first?[]:await reconcile(who);still(code);
    /* up to 20 books a trip, and not more than about 400 kB */
    const some=[];let n=0;for(const p of push){const s=JSON.stringify(p).length;if(some.length&&(some.length>=20||n+s>4e5))break;some.push(p);n+=s}
    const r=await call('sync',{since:mine.since,push:some});still(code);
    for(const x of r.rows){mine.rows[x.key]={rev:x.rev,data:x.data,file:x.file};mine.since=Math.max(mine.since,x.rev)}
    if(r.rows.length)await KV.set('sync',mine);
    if(!first&&!r.rows.length)break;first=first&&r.more}
  okAt=Date.now()}

/* ---------- when to sync ---------- */
let running=null,again=false,jump=false,timer=0;
export function syncNow(){
  if(!on()||!navigator.onLine){show();return Promise.resolve()}
  if(running){again=true;return running}
  running=(async()=>{try{show('Syncing…');do{again=false;await pass()}while(again&&on());state='';follow();filesSoon()}
    catch(e){state=e.message;console.warn('sync',e)}finally{running=null;show()}})();
  return running}
const soon=()=>{if(!on())return;clearTimeout(timer);timer=setTimeout(syncNow,3000)};
/* a book is being opened: fetch the newest place first, but never keep the reader waiting for a slow connection */
export function fresh(){if(!on()||!navigator.onLine||Date.now()-okAt<10000)return;jump=true;return Promise.race([syncNow(),new Promise(r=>setTimeout(r,1200))])}
/* you come back to a book that stayed open here and read on elsewhere meanwhile: go to the newer place */
function follow(){if(!jump)return;const b=X.R.currentBook();if(!b){jump=false;return}
  const r=st?.rows[keyOf(b)]?.data;jump=false;
  if(r&&!r.removed&&place(r)>place(b)&&!X.busy()){X.R.jumpTo(r);X.toast('Moved to where you left off on your other device')}}

/* ---------- book files, one at a time in the background ---------- */
let filing=null;const tried=new Map();let stuck='';   // tried: book -> {at, why} of one that could not be sent or fetched, left alone for an hour
const skip=(k,why)=>{tried.set(k,{at:Date.now(),why});stuck=why},resting=k=>{const t=tried.get(k);if(t&&Date.now()-t.at<HOUR){stuck=t.why;return true}};
function filesSoon(){if(!filing)filing=files().catch(e=>{if(on()){state=e.message;console.warn('sync files',e)}}).finally(()=>{filing=null;show()})}
const toData=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(b)});
const MIME={epub:'application/epub+zip',pdf:'application/pdf',reflow:'application/json'};
const byKey=async()=>new Map((await Books.all()).filter(b=>!b.hiddenCopy).map(b=>[keyOf(b),b]));
async function files(){
  const code=X.S.syncCode,mine=st,here=await byKey();let did=false;stuck='';
  for(const k of Object.keys(mine.rows)){still(code);
    const row=mine.rows[k],d=row.data;if(d.removed)continue;
    const l=here.get(k);
    if(d.sample){   /* samples come with the app: nothing to store. Bring one back only if another device uses it */
      if(!l&&(place(d)||d.back)&&!(await gones())[k]){X.S.samplesGone=(X.S.samplesGone||[]).filter(i=>i!==k);X.save();await X.seed();did=true}
      continue}
    if(l&&!row.file){
      if(resting(k))continue;
      const f=await Files.get(l.id);if(!f)continue;
      if(f.size>MAX_FILE){skip(k,'Books over 50 MB stay on this device.');continue}
      show('Sending “'+d.title+'”…');
      try{const u=await call('upload',{key:k,size:f.size});
        const p=await fetch(u.url,{method:'PUT',headers:{'Content-Type':MIME[d.kind]||'application/octet-stream','x-upsert':'false'},body:f});if(!p.ok)throw new Error('A book could not be sent. It will be tried again.');
        await call('file',{key:k,path:u.path,cover:l.cover?await toData(l.cover):null});did=true}
      catch(e){if(!e.full)throw e;skip(k,e.message)}
    }else if(!l&&row.file&&!(await gones())[k]){
      if(resting(k))continue;
      show('Fetching “'+d.title+'”…');
      const u=await call('download',{key:k}),r=await fetch(u.url);if(!r.ok)throw new Error('A book could not be fetched. It will be tried again.');
      const bytes=await r.arrayBuffer();
      if(await sha(bytes)!==k){skip(k,'One book arrived damaged and was not added.');continue}
      still(code);const now=mine.rows[k].data;if(now.removed||(await byKey()).has(k)||(await gones())[k])continue;
      const id=uid();await Files.put(id,new Blob([bytes],{type:MIME[d.kind]||''}));
      await Books.put({...now,id,sha:k,cover:u.cover?await (await fetch(u.cover)).blob():null,base:baseOf(now,mine.who)});did=true;
      if(!X.reading())await X.loadLib()}}
  if(did){if(!X.reading())await X.loadLib();syncNow()}}

/* the Remove button: remember it, so the other devices remove the book too (a book that just goes missing here is fetched again) */
export async function removing(b){if(!on())return;
  const k=keyOf(b)||await Files.get(b.id).then(async f=>f&&sha(await f.arrayBuffer()));if(!k)return;
  await KV.set('syncGone',{...await gones(),[k]:Date.now()});soon()}
export const syncOn=on;

/* ---------- Settings → Sync ---------- */
const CH='abcdefghjkmnpqrstuvwxyz23456789';
const newCode=()=>[...crypto.getRandomValues(new Uint8Array(30))].map(n=>CH[n%CH.length]).join('');
const pretty=c=>c.match(/.{5}/g).join('-');
function show(s){const el=X.$('#syncState');if(!el)return;
  el.textContent=s||(!navigator.onLine?'Offline. Changes are kept here and sent when internet is back.':state||(running||filing?'Syncing…':stuck||(okAt?'Up to date':'Not synced yet')))}
export function openSync(){
  const body=X.$('#commBody'),head='<h2 class="sh">Sync</h2>';
  const sheet=()=>{if(!X.$('#commSheet').classList.contains('open'))X.openSheet('commSheet')};
  const join=async(code,action,btn)=>{const was=btn.textContent;btn.textContent='…';btn.disabled=true;
    try{await call(action,{},code);X.S.syncCode=code;X.save();st=null;state='';tried.clear();okAt=0;syncNow();openSync()}
    catch(e){btn.textContent=was;btn.disabled=false;X.toast(e.message,4200)}};
  if(!on()){
    body.innerHTML=head+`<p class="note" style="margin-top:4px">Keep the same books, reading place, bookmarks and m-gram likes and notes on your phone, tablet and computer. Make a backup on each device first (Settings, Backup).</p>
      <div class="btns"><button class="sbtn dark" data-y="new">Turn on: this is my first device</button></div>
      <form id="syncJoin" autocomplete="off"><p class="note">Already on with another device? Type or paste the code shown in its Settings, Sync.</p>
      <input class="field" id="syncCode" aria-label="Sync code" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off">
      <div class="btns"><button class="sbtn" type="submit">Join with this code</button></div></form>`;
    sheet();
    X.$('#syncJoin').onsubmit=e=>{e.preventDefault();const c=X.$('#syncCode').value.toLowerCase().replace(/[^a-z0-9]/g,'');
      if(c.length!==30)return X.toast('The code has 6 groups of 5 letters and numbers.',3600);join(c,'check',e.target.querySelector('button'))};
    body.onclick=e=>{const b=e.target.closest('[data-y=new]');if(b)join(newCode(),'create',b)};
    return}
  body.innerHTML=head+`<p class="note" id="syncState" role="status" style="margin-top:4px"></p>
    <div class="btns"><button class="sbtn dark" data-y="now">Sync now</button></div>
    <p class="note">To add another device, open m-reader there, go to Settings, Sync and enter the code. Anyone with the code can read your books, so treat it like a password.</p>
    <p class="note" id="syncShown" style="user-select:all;-webkit-user-select:all;overflow-wrap:anywhere;font-size:1.15em" hidden>${pretty(X.S.syncCode)}</p>
    <div class="btns two"><button class="sbtn" data-y="show">Show the code</button><button class="sbtn" data-y="copy">Copy the code</button></div>
    <div class="btns"><button class="sbtn" data-y="off">Turn off on this device</button></div>`;
  sheet();show();
  body.onclick=async e=>{const b=e.target.closest('[data-y]'),y=b?.dataset.y;if(!y)return;
    if(y==='now'){tried.clear();syncNow()}
    if(y==='show'){const p=X.$('#syncShown');p.hidden=!p.hidden;b.textContent=p.hidden?'Show the code':'Hide the code'}
    if(y==='copy'){try{await navigator.clipboard.writeText(pretty(X.S.syncCode));X.toast('Copied')}catch(_){X.$('#syncShown').hidden=false;X.toast('Press and hold the code to copy it.')}}
    if(y==='off'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Tap again. Your books stay here.';return}
      delete X.S.syncCode;X.save();st=null;await KV.set('sync',null);await KV.set('syncGone',{});openSync()}}}

export function initSync(ctx){X=ctx;
  addEventListener('mr:books',soon);
  addEventListener('online',()=>{jump=true;syncNow()});addEventListener('offline',()=>show());
  document.addEventListener('visibilitychange',async()=>{if(!on())return;if(document.hidden)await X.R.flush();else jump=true;syncNow()});
  setInterval(()=>{if(!document.hidden)syncNow()},60000);
  syncNow()}
