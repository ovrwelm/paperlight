/* Paperlight: library, menus, settings, importing, backup, sounds, the opening screen. */
import {wiki,cleanPhrase} from './wiki.js';
import {S,save,DEF,FONTS,THEMES,DEV,AMB,isInk,ambientKey,applyTheme,initLook,themeColours,fullFlash,swapView,reduced,esc,wait} from './look.js';
import {Books,Files,KV,uid,persist,usage} from './store.js';
import {openEpub,pdfInfo,pdfToBook,bookToEpub,makeBackup,readBackup,needPdf} from './books.js';
import * as R from './reader.js';
import {toggleListen,stopListen,listenNow} from './listen.js';
import {SOUNDS,BINAURAL,setSound,setSleep,playing} from './sounds.js';
import {downloadAll} from './dict.js';
import {coverFor,forgetCover} from './covers.js';
import {initCommunity,openCommunity,shareBook} from './community.js?v=54';
import {initSync,openSync,syncOn,removing,fresh} from './sync.js';
import {initLib,renderLib as paintLib,intro,measure,clearSel,holdIn,holdOut} from './mr-lib.js';
import {playOpening} from './mr-open.js';
import {enterBook} from './mr-enter.js';
import {leaveBook} from './mr-leave.js';
import {Pen as Ink,TouchPen as TouchInk} from './pen.js';
import {sourceCanvas,inkText,inkPath,sampleCurve,revealSource} from './ink.js';
import * as MR from './mr-read.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const B=document.body;
const inSandbox=(()=>{try{return window.self!==window.top}catch(e){return true}})();
let books=[];
S.inkfx=S.inkfx??'on';S.snd=S.snd||{};S.beat=S.beat||'calm';

function setTitles(){document.title='m-reader'}

/* ---------- toast ---------- */
let tt;function toast(m,ms=2600){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),ms)}

/* ---------- ink: menus flood in from where you touched; every touch leaves a little ink ---------- */
let inkOK=null,lastPt=null,touchInk=null;
function canInk(){return false; /* the old riso ink effects are not part of the m-reader look */
  if(inkOK===null)inkOK=!!document.createElement('canvas').getContext('2d');return inkOK&&S.inkfx!=='off'&&!reduced()}
/* the library's two inks (the reading page keeps its own colours) */
const risoInks=()=>{const cs=getComputedStyle(B);return {ink:cs.getPropertyValue('--rb').trim()||'#2f4a36',bg:cs.getPropertyValue('--rp').trim()||'#ebe3d2',ink2:cs.getPropertyValue('--ra').trim()||'#b8532f'}}
const inkRuns=new Set();
async function inkIn(el,{write=.5,dry=.45,from}={}){
  if(!canInk()||B.classList.contains('reading'))return; /* reader menus appear at once */
  await new Promise(r=>requestAnimationFrame(r));
  const s=revealSource(el);if(s.W<4||s.H<4)return;
  const cv=document.createElement('canvas');cv.className='inkcv';
  Object.assign(cv.style,{left:s.left+'px',top:s.top+'px',width:s.W+'px',height:s.H+'px',zIndex:(+getComputedStyle(el).zIndex||30)+1});
  document.body.appendChild(cv);
  let ink;
  try{
    const c=B.classList.contains('reading')?themeColours():risoInks();
    ink=new Ink(cv,{mode:'reveal',write,dry,feather:.6});
    ink.colours(c.ink,c.bg);ink.setOrigin(0,0);
    const o=from||lastPt||{x:s.left+s.W/2,y:s.top};ink.setOrigin(o.x-s.left,o.y-s.top);ink.setup(s.W,s.H,s.c);
    ink.draw(1);
    const job={ink,cv};inkRuns.add(job);
    await ink.play({coverFade:.28});
    inkRuns.delete(job);
  }catch(e){console.warn('ink',e)}
  ink?.destroy();cv.remove();
}
document.addEventListener('pointerdown',e=>{lastPt={x:e.clientX,y:e.clientY};
  if(!canInk()||B.classList.contains('reading'))return;
  const onPage=e.target.closest('#panel')&&!B.classList.contains('menu');if(onPage)return;
  try{if(!touchInk)touchInk=new TouchInk();const c=B.classList.contains('reading')?themeColours():risoInks();touchInk.colours(c.ink);touchInk.touch(e.clientX,e.clientY,e.target.closest('button,.book,.hero')?1.15:.8)}catch(err){inkOK=false}
},true);

function stopInk(){inkRuns.forEach(j=>{j.ink.stop=true;j.cv.remove()});inkRuns.clear()}

/* ---------- sheets ---------- */
function openSheet(id){closeSheets(true);const el=$('#'+id);el.classList.add('open');B.classList.add('scrim');el.scrollTop=0;if(!(id==='commSheet'&&B.classList.contains('lay-cozy'))&&id!=='bookSheet')inkIn(el);return el}
function closeSheets(keepScrim){stopInk();$$('.sheet.open').forEach(s=>s.classList.remove('open'));if(!keepScrim)B.classList.remove('scrim')}
$('#scrim').addEventListener('click',()=>{closeSheets();closeDict()});
const isMenuOpen=()=>B.classList.contains('menu')||!!$('.sheet.open');
function closeMenus(){B.classList.remove('menu');closeSheets();closeDict()}

/* ---------- dictionary popup ---------- */
let popSeq=0,popRect=null;
function placePop(rect){popRect=rect;
  const pop=$('#dictPop');pop.hidden=false;B.classList.add('scrim');
  const below=rect.top<innerHeight*0.5;
  pop.style.top=below?Math.min(innerHeight*0.5,rect.bottom+12)+'px':'auto';
  pop.style.bottom=below?'auto':`calc(${innerHeight-rect.top+12}px)`;
  pop.scrollTop=0;return ++popSeq;
}
async function showDict(word,rect,pending){
  const body=$('#dictBody'),seq=placePop(rect);$('#dictPop').dataset.kind='dict';
  body.innerHTML=`<div class="w"><b>${esc(word)}</b></div><p class="pos">Looking up…</p>`;
  let r;try{r=await pending}catch(e){r=null}
  if(seq!==popSeq||$('#dictPop').hidden)return;
  const wbtn=`<button class="wk" data-wiki="${esc(word)}">Wikipedia</button>`;
  if(!r){body.innerHTML=`<div class="w"><b>${esc(word)}</b>${wbtn}</div><p class="pos">The dictionary isn’t available right now.</p>`}
  else if(!r.senses.length){return showWiki(word,rect)}
  else{
    const head=`<div class="w"><b>${esc(r.word)}</b><span class="lk">${wbtn}<a href="https://en.wiktionary.org/wiki/${encodeURIComponent(r.word)}" target="_blank" rel="noopener">Wiktionary</a></span></div>`;
    const senses=r.senses.map(s=>`<p class="pos">${esc(s.pos)}</p><ol>${s.defs.map(d=>`<li>${esc(d[0])}${d[1]?` <span class="ex">“${esc(d[1])}”</span>`:''}</li>`).join('')}</ol>`).join('');
    body.innerHTML=head+senses+`<p class="src">WordNet 3.1 · Princeton University · offline</p>`;
  }
  inkIn($('#dictPop'),{write:.35,dry:.3});
}
/* Wikipedia intro for a phrase (or a name the dictionary doesn't know) */
async function showWiki(phrase,rect){
  const body=$('#dictBody'),seq=placePop(rect),pop=$('#dictPop');pop.dataset.kind='wiki';
  const q=cleanPhrase(phrase);
  body.innerHTML=`<div class="wkh"><span class="wkq">“${esc(q)}”</span></div><p class="pos">Looking it up on Wikipedia…</p>`;
  let r,err=false;try{r=await wiki(q)}catch(e){err=true}
  if(seq!==popSeq||pop.hidden)return;
  const others=l=>l&&l.length?`<p class="wko"><span>${r&&r.title?'Not it? Try':'Did you mean'}</span>${l.map(t=>`<button data-wiki="${esc(t)}">${esc(t)}</button>`).join('')}</p>`:'';
  if(err)body.innerHTML=`<div class="wkh"><span class="wkq">“${esc(q)}”</span></div><p class="pos">Wikipedia needs an internet connection.</p>`;
  else if(!r.title)body.innerHTML=`<div class="wkh"><span class="wkq">“${esc(q)}”</span></div><p class="pos">No Wikipedia article matches this.</p>${others(r.others)}`;
  else{
    const paras=r.extract.split(/\n+/).filter(Boolean).map(p=>`<p class="wkx">${esc(p)}</p>`).join('');
    body.innerHTML=`<article class="wk1">${r.thumb?`<img class="wkt" src="${esc(r.thumb)}" alt="" loading="lazy">`:''}
      <h3>${esc(r.title)}</h3>${r.desc?`<p class="wkd">${esc(r.desc)}</p>`:''}${paras}</article>
      ${others(r.others)}
      <p class="src wks"><span>Wikipedia · CC BY-SA</span><a href="${esc(r.url)}" target="_blank" rel="noopener">Read the full article</a></p>`;
  }
  inkIn(pop,{write:.35,dry:.3});
}
$('#dictBody').addEventListener('click',e=>{const b=e.target.closest('[data-wiki]');if(!b)return;e.stopPropagation();
  showWiki(b.dataset.wiki,popRect)});
function closeDict(keepMark){const p=$('#dictPop');if(p.hidden)return;p.hidden=true;popSeq++;if(keepMark)return;R.clearHighlight();if(!$('.sheet.open'))B.classList.remove('scrim')}
const dictOpen=()=>!$('#dictPop').hidden;


/* ---------- library ---------- */
const coverURLs=new Map();
const pctOf=b=>Math.round((b.progress?.pct||0)*100);
function coverHTML(b,big){
  const badge=b.kind==='pdf'?'<span class="badge">PDF</span>':'';
  const u=coverURLs.get(b.id+'|'+(b.cover?'a':'g'));
  return `<div class="bk"><div class="cv"><img ${u?`src="${u}" class="in"`:`data-cid="${b.id}"`} alt="">${badge}</div><i class="shadow"></i></div>`;
}
/* covers are printed off-screen, then dropped in */
function paintCovers(root=document){
  root.querySelectorAll('img[data-cid]').forEach(async img=>{const id=img.dataset.cid;img.removeAttribute('data-cid');
    const b=books.find(x=>x.id===id);if(!b)return;const u=await coverFor(b);coverURLs.set(b.id+'|'+(b.cover?'a':'g'),u);
    img.onload=()=>img.classList.add('in');img.src=u})}
function renderLib(){paintLib(books);setTitles();if(!$('#mrOpen'))document.querySelector('meta[name=theme-color]').content=document.documentElement.classList.contains('mr-night')?'#2a2a29':'#f2f0ea'}   // while the opening plays it keeps the bar black
let measuring=false;
async function loadLib(){books=(await Books.all().catch(()=>[])).filter(b=>!b.hiddenCopy);renderLib();
  /* chapter lengths for the pages / chapters / time-left readouts, counted once per book in the background */
  if(!measuring&&books.some(b=>!b.chLens&&(b.kind==='reflow'||b.kind==='epub'))){measuring=true;measure(books).then(ch=>{measuring=false;if(ch)loadLib()}).catch(()=>measuring=false)}}

/* from the Leader Card's Read button: the m-reader transition (js/mr-enter.js); anything else opens straight away */
/* the book is read again at the very last moment: sync may have brought a newer place since the tap, and an old copy must not win */
const openNewest=async id=>{await fresh();const b=await Books.get(id);if(!b)throw new Error('This book was removed on another device.');return R.openBook(b)};
async function openBookById(id,btn){
  const b=await Books.get(id);if(!b)return;
  if(btn)return enterBook(b,btn,{show:()=>{$('#lib').hidden=true;$('#read').hidden=false;B.classList.add('reading')},open:()=>openNewest(id),
    fail:e=>{console.error(e);toast(e.message||'This book could not be opened.');backToLib()}});
  await swapView(async()=>{$('#lib').hidden=true;$('#read').hidden=false;B.classList.add('reading')});
  try{await openNewest(id)}catch(e){console.error(e);toast(e.message||'This book could not be opened.');backToLib()}
}
const showLib=async()=>{$('#read').hidden=true;$('#lib').hidden=false;B.classList.remove('reading','pdf');B.dataset.layout='';await loadLib()};
async function backToLib(){closeMenus();R.closeBook();clearSel();await swapView(showLib)}
/* the LIBRARY pill: the page's ink drains into the menu button (js/mr-leave.js) */
async function leaveToLib(){closeMenus();await leaveBook(async()=>{R.closeBook();clearSel();await showLib()})}

function bookMenu(id){
  const b=books.find(x=>x.id===id);if(!b)return;
  const conv=b.kind==='reflow'&&b.fromPdf;
  /* "Annotated": the book on the left, leader lines to each action (js/mr-lib.js holdIn) */
  const act=(a,t,s)=>`<button data-act="${a}"><b>${t}</b><i>${s}</i></button>`,fmt=b.kind==='pdf'?'PDF':b.kind==='epub'?'EPUB':conv?'FROM PDF':'BOOK';
  $('#bookBody').innerHTML=`<div class="hbg"></div><svg class="hl" aria-hidden="true"></svg><canvas class="hbk" aria-hidden="true"></canvas>
    <div class="hh"><button class="hx" data-act="x">CLOSE ×</button><h2>${esc(b.title)}</h2><p>${esc((b.author||'').toUpperCase())}${b.author?' · ':''}${fmt} · ${pctOf(b)}% READ</p></div>
    <div class="hacts">${act('open','Open',b.finished?'read it again':pctOf(b)?'continue reading':'start reading')}
    ${act('finish',b.finished?'Not finished':'Mark finished',b.finished?'back to reading':'move to finished')}
    ${conv?act('epub','Save as EPUB','a resizable copy')+act('orig','Original pages','the PDF as printed'):''}
    ${b.kind==='pdf'&&!b.scanned?act('convert','Convert','to a resizable book'):''}
    ${b.kind==='epub'?act('share','Share','to the community shelf'):''}
    ${act('file','Save file',`the original ${b.kind==='epub'?'EPUB':b.fromPdf||b.kind==='pdf'?'PDF':'file'}`)}</div>
    <button class="hdel" data-act="del"><b>Remove</b><i>${syncOn()?'from all your devices':'from this phone'}</i></button>`;
  openSheet('bookSheet');holdIn(id);
  $('#bookBody').onclick=async e=>{const el=e.target.closest('[data-act]'),a=el?.dataset.act;if(!a)return holdOut(closeSheets);
    if(a==='x')return holdOut(closeSheets);
    if(a==='open'){closeSheets();openBookById(id)}
    if(a==='share'){closeSheets();shareBook(b)}
    if(a==='finish'){const fin=!b.finished;await Books.patch(id,c=>c&&{...c,finished:fin,...(!fin&&c.progress?.pct>=.995?{progress:{...c.progress,pct:.99},placeAt:Date.now()}:{})});closeSheets();loadLib()}
    if(a==='del'){if(el.dataset.sure){await removing(b);if(b.sample){S.samplesGone=[...new Set([...(S.samplesGone||[]),id])];save()}await Books.del(id);await Files.del(id+':pdf').catch(()=>{});forgetCover(id);coverURLs.delete(id+'|a');coverURLs.delete(id+'|g');closeSheets();loadLib();toast('Removed')}else{el.dataset.sure=1;el.querySelector('b').textContent='Tap again';el.querySelector('i').textContent='to remove it'}}
    if(a==='epub'){const data=JSON.parse(await (await Files.get(id)).text());download(await bookToEpub(b,data),safeName(b.title)+'.epub')}
    if(a==='file'){const f=await Files.get(b.fromPdf?id+':pdf':id);if(!f)return toast(b.fromPdf?'The original PDF is only on the device you added it from.':'The original file for this book is missing.',3600);download(f,safeName(b.title)+(b.kind==='epub'?'.epub':b.fromPdf||b.kind==='pdf'?'.pdf':'.json'))}
    if(a==='orig'){closeSheets();const f=await Files.get(id+':pdf');if(!f)return toast('The original PDF is only on the device you added it from.',3600);const nb={...b,id:id+':orig',kind:'pdf',title:b.title,progress:{page:1}};await Files.put(nb.id,f);await Books.put({...nb,hiddenCopy:true});openBookById(nb.id)}
    if(a==='convert'){const f=await Files.get(id);const {choice,images}=await askPdf(b.title,null);if(choice==='convert')convertPdf(f,b,null,{images});else closeSheets()}
  };
}
const safeName=s=>s.replace(/[^\p{L}\p{N} ._-]/gu,'').trim().slice(0,80)||'book';
function download(blob,name){
  if(inSandbox){toast('Saving files works when m-reader runs from its own site.');return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);
}

/* ---------- importing ---------- */
$('#fileIn').addEventListener('change',async e=>{const files=[...e.target.files];e.target.value='';for(const f of files)await importFile(f);loadLib()});
function importUI(title,sub,pct){
  $('#importBody').innerHTML=`<h2 class="sh">${esc(title)}</h2><p class="note" style="margin-top:4px">${esc(sub||'')}</p>${pct!=null?`<div class="prog"><i style="width:${Math.round(pct*100)}%"></i></div>`:''}`;
  if(!$('#importSheet').classList.contains('open'))openSheet('importSheet');
}
async function importFile(f){
  const name=f.name.replace(/\.(epub|pdf)$/i,'');
  try{
    if(/\.epub$/i.test(f.name)||f.type==='application/epub+zip'){
      importUI('Adding '+name,'Reading the book…');
      const src=await openEpub(f);const id=uid();
      const cover=await src.cover().catch(()=>null);src.dispose();
      await Files.put(id,f);
      await Books.put({id,kind:'epub',title:src.title||name,author:src.author||'',cover,added:Date.now(),opened:0,progress:{ch:0,frac:0,pct:0},marks:[],size:f.size});
      if(!$('#commSheet').classList.contains('open'))closeSheets();toast(`Added “${src.title||name}”`);return id;
    }else if(/\.pdf$/i.test(f.name)||f.type==='application/pdf'){
      importUI('Adding '+name,'Opening the PDF…');
      const info=await pdfInfo(f);
      if(info.scanned){const id=uid();await Files.put(id,f);await Books.put({id,kind:'pdf',scanned:true,title:info.title||name,author:info.author,cover:info.cover,added:Date.now(),opened:0,progress:{page:1,pct:0},marks:[],size:f.size});
        closeSheets();toast('This PDF is scanned pictures of pages, so it opens as original pages.',4200);return}
      const {choice,images}=await askPdf(info.title||name,info.pages);
      const id=uid();const rec={id,title:info.title||name,author:info.author,cover:info.cover,added:Date.now(),opened:0,marks:[],size:f.size};
      if(choice==='pages'){await Files.put(id,f);await Books.put({...rec,kind:'pdf',progress:{page:1,pct:0}});closeSheets();toast(`Added “${rec.title}”`)}
      else await convertPdf(f,rec,info.pdf,{images});
    }else toast(`${f.name} isn’t an EPUB or PDF.`);
  }catch(err){console.error(err);closeSheets();toast(`Couldn’t add ${name}: ${err.message||'unknown problem'}`,4200)}
}
function askPdf(title,n){return new Promise(res=>{
  let images=false;
  $('#importBody').innerHTML=`<h2 class="sh">${esc(title)}</h2><p class="note" style="margin-top:4px">${n?n+' pages. ':''}How do you want to read it?</p>
    <div class="btns"><button class="sbtn dark" data-c="convert">Convert to a resizable book<br><small style="font-weight:400">Text reflows to your size, font and theme</small></button></div>
    <div class="snd" style="grid-template-columns:minmax(0,1fr) 52px"><div><div class="n">Include pictures</div><div class="d">Keeps the PDF’s images in the book. Takes longer to convert and uses more space.</div></div><button class="tog" type="button" data-pics aria-pressed="false" aria-label="Include pictures"></button></div>
    <div class="btns"><button class="sbtn" data-c="pages">Keep the original pages<br><small style="font-weight:400">Best for comics, charts and layouts</small></button></div>`;
  if(!$('#importSheet').classList.contains('open'))openSheet('importSheet');
  $('#importBody').onclick=e=>{const t=e.target.closest('[data-pics]');if(t){images=!images;t.setAttribute('aria-pressed',images);return}
    const c=e.target.closest('[data-c]');if(c)res({choice:c.dataset.c,images})}})}
async function convertPdf(f,rec,pdf,{images=false}={}){
  importUI('Converting '+rec.title,images?'Rebuilding paragraphs and chapters, and cutting out the pictures. This takes a little longer…':'Rebuilding paragraphs and chapters from the PDF…',0);
  if(!pdf){const L=await needPdf();pdf=await L.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise}
  const data=await pdfToBook(pdf,{title:rec.title,author:rec.author,images,onProgress:p=>{const i=$('#importBody .prog i');if(i)i.style.width=Math.round(p*100)+'%'}});
  const id=rec.kind==='pdf'?uid():rec.id;
  await Files.put(id,new Blob([JSON.stringify(data)],{type:'application/json'}));await Files.put(id+':pdf',f);
  await Books.put({...rec,id,kind:'reflow',fromPdf:true,sha:undefined,base:undefined,placeAt:undefined,   /* a new file: sync must not take it for the PDF */
    progress:{ch:0,frac:0,pct:0}});
  closeSheets();toast(`Converted “${rec.title}” · ${data.chapters.length} section${data.chapters.length>1?'s':''}`);loadLib();
}

/* ---------- settings (library) ---------- */
async function openLibSettings(){
  const est=await usage();const per=await navigator.storage?.persisted?.().catch(()=>false);
  const sw=('serviceWorker' in navigator)&&!!navigator.serviceWorker.controller;
  const mb=n=>(n/1048576).toFixed(n>1e8?0:1)+' MB';
  $('#libBody').innerHTML=`<h2 class="sh">Settings</h2>
    <div class="row"><span class="k">Community shelf</span><button class="sbtn" data-s="comm" style="min-height:40px">${S.shelfCode?'Open':'Join'}</button></div>
    <div class="row"><span class="k">Sync</span><button class="sbtn" data-s="sync" style="min-height:40px">${syncOn()?'On':'Set up'}</button></div>
    <div class="row"><span class="k">Reading look</span><button class="sbtn" data-s="display" style="min-height:40px">Theme, text, screen</button></div>
    <div class="lab">Dictionary</div>
    <div class="row"><span>Look up words by</span><span class="v">${S.lookup==='tap'?'tapping':'press and hold'}</span></div>
    <div class="row"><span>Save the whole dictionary for offline use</span><button class="sbtn" data-s="dict" style="min-height:40px">Save · 11 MB</button></div>
    <div class="lab">Offline</div>
    <div class="row"><span>${sw?'Ready: m-reader works without internet.':inSandbox?'Offline mode turns on when m-reader runs from its own site and is added to your Home Screen.':'Getting ready for offline use…'}</span></div>
    <div class="lab">Storage</div>
    <div class="row"><span>Space used</span><span class="v">${est?mb(est.usage||0)+' of '+mb(est.quota||0):'unknown'}</span></div>
    <div class="row"><span>Protect the library from automatic clearing</span><button class="sbtn" data-s="persist" style="min-height:40px">${per?'Protected':'Protect'}</button></div>
    <div class="lab">Backup</div>
    <p class="note" style="margin-top:0">${syncOn()?'Books live on your synced devices.':'Books live only on this phone.'} A backup file holds every book, cover, bookmark and reading spot.</p>
    <div class="btns two"><button class="sbtn dark" data-s="backup">Make a backup</button><button class="sbtn" data-s="restore">Restore</button></div>
    <div class="lab">About</div>
    <p class="note" style="margin-top:0">m-reader · Literata typeface by TypeTogether (SIL Open Font License) · definitions from WordNet 3.1, © Princeton University · PDF reading by pdf.js · Bodoni Moda, Archivo and Martian Mono typefaces (SIL Open Font License) · sample books from Project Gutenberg: <i>The Great Gatsby</i> (1925), <i>Moby-Dick</i> (1851) and <i>Walden</i> (1854), all public domain in the US.</p>`;
  $$('#libBody [data-ls]').forEach(g=>g.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',S[g.dataset.ls]===b.dataset.v)));
  openSheet('libSheet');
  $('#libBody').onclick=async e=>{
    const seg=e.target.closest('[data-ls] button');if(seg){S[seg.parentElement.dataset.ls]=seg.dataset.v;save();openLibSettings();return}
    const s=e.target.closest('[data-s]')?.dataset.s;if(!s)return;
    if(s==='display'){closeSheets();MR.open('aa')}
    if(s==='comm'){closeSheets(true);openCommunity()}
    if(s==='sync'){closeSheets(true);openSync()}
    if(s==='dict'){e.target.textContent='Saving…';await downloadAll(p=>e.target.textContent=`Saving ${Math.round(p*100)}%`);e.target.textContent='Saved';await KV.set('dictSaved',true)}
    if(s==='persist'){const ok=await persist();e.target.textContent=ok?'Protected':'Not allowed';if(!ok)toast('iPhone allows this once m-reader is on your Home Screen.',3600)}
    if(s==='backup'){e.target.textContent='Packing…';const all=await Books.all();const blob=await makeBackup(all.filter(b=>!b.hiddenCopy),async id=>{const a=await Files.get(id);return a});
      download(blob,`m-reader backup ${new Date().toLocaleDateString('en-CA')}.zip`);e.target.textContent='Make a backup'}
    if(s==='restore')$('#restoreIn').click();
  };
}
$('#restoreIn').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const items=await readBackup(f);let n=0;for(const it of items){if(it.file)await Files.put(it.rec.id,it.file);delete it.rec.hasCover;it.rec.back=Date.now();await Books.put(it.rec);n++}
    closeSheets();await loadLib();toast(`Restored ${n} book${n===1?'':'s'}`)}catch(err){toast('That file is not a Paperlight backup.')}});

addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenus()}});

/* ---------- opening screen (js/mr-open.js): the folded mark plays, then becomes the menu blob; tap to skip ---------- */
async function splash(){
  try{await playOpening({onStart:intro,skipNow:reduced()})}catch(e){console.warn(e);intro(performance.now()/1000-99);$('#mrOpen')?.remove();document.documentElement.classList.remove('mr-dark')}
}

/* ---------- paper texture for backlit themes ---------- */
function paperTex(){const N=420,c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d');
  for(let i=0;i<5200;i++){const x=Math.random()*N,y=Math.random()*N,a=Math.random()*Math.PI,l=2+Math.random()*9;
    g.strokeStyle=Math.random()<.5?`rgba(0,0,0,${.012+Math.random()*.03})`:`rgba(255,255,255,${.02+Math.random()*.05})`;g.lineWidth=.5+Math.random()*.7;
    g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke()}
  const im=g.getImageData(0,0,N,N),d=im.data;for(let i=0;i<d.length;i+=4){const v=(Math.random()-.5)*14;if(d[i+3]<4){d[i]=d[i+1]=d[i+2]=v<0?0:255;d[i+3]=Math.abs(v)}}
  g.putImageData(im,0,0);document.documentElement.style.setProperty('--paper-tex',`url(${c.toDataURL()})`)}

/* ---------- sheets follow the finger and can be pulled down to close ---------- */
$$('.sheet').forEach(sh=>{let y0=null,dy=0,t0=0;
  sh.addEventListener('pointerdown',e=>{if(B.classList.contains('mr-blinding')||sh.id==='bookSheet'||sh.scrollTop>0||e.target.closest('input,button,textarea,a'))return;const r=sh.getBoundingClientRect();if(e.clientY-r.top>70&&!e.target.closest('.grab,.sh'))return;y0=e.clientY;dy=0;t0=performance.now();sh.classList.add('dragging')});
  sh.addEventListener('pointermove',e=>{if(y0===null)return;dy=Math.max(-20,e.clientY-y0);sh.style.transform=`translateY(${dy<0?dy*.3:dy}px)`});
  const end=()=>{if(y0===null)return;y0=null;sh.classList.remove('dragging');const v=dy/Math.max(1,performance.now()-t0);
    if(dy>90||v>.6){sh.classList.add('settle');sh.style.transform=`translateY(${innerHeight}px)`;setTimeout(()=>{closeSheets();closeDict();sh.style.transform='';sh.classList.remove('settle')},260)}
    else{sh.classList.add('settle');sh.style.transform='';setTimeout(()=>sh.classList.remove('settle'),520)}};
  sh.addEventListener('pointerup',end);sh.addEventListener('pointercancel',end)});

/* ---------- start ---------- */
const SAMPLES=[{id:'sample-gatsby',file:'gatsby',title:'The Great Gatsby',author:'F. Scott Fitzgerald',age:3000},
  {id:'sample-moby',file:'moby',title:'Moby-Dick',author:'Herman Melville',age:2000},
  {id:'sample-walden',file:'walden',title:'Walden',author:'Henry David Thoreau',age:1000}];
async function seedSample(force){
  if(S.sampleRemoved&&!S.samplesGone){S.samplesGone=['sample-gatsby'];delete S.sampleRemoved;save()}
  if(force){S.samplesGone=[];save()}
  for(const sm of SAMPLES){
    if((S.samplesGone||[]).includes(sm.id))continue;
    const old=await Books.get(sm.id).catch(()=>null);
    /* the first Gatsby sample held chapter one only: swap in the whole book and keep the reader's place */
    if(old){let one=false;try{const f=await Files.get(sm.id);one=f&&f.size<60000}catch(e){}if(!one)continue}
    try{const r=await fetch(`books/${sm.file}.json`,{cache:'no-cache'});if(!r.ok)throw new Error('download '+r.status);const data=await r.json();
      await Files.put(sm.id,new Blob([JSON.stringify(data)],{type:'application/json'}));
      await Books.put(old?{...old,sample:true}:{id:sm.id,kind:'reflow',sample:true,title:sm.title,author:sm.author,cover:null,added:Date.now()-sm.age,opened:0,progress:{ch:0,frac:0,pct:0},marks:[],back:force?Date.now():0});
    }catch(e){console.warn('sample',e);toast(`${sm.title} could not be added: `+(e.message||e),4200)}
  }
}
function registerSW(){
  if(inSandbox||!('serviceWorker' in navigator))return;
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(e=>console.warn('sw',e));
  /* when a new version takes over, reload once so the fresh code runs right away */
  let had=!!navigator.serviceWorker.controller,reloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!reloaded&&!B.classList.contains('reading')){reloaded=true;location.reload()}had=true});
}
initLook();paperTex();
/* the m-reader menu opens only from the page's top margin (mr-read.js) */
R.initReader({toast,toggleMenu:()=>{},isMenuOpen:()=>MR.isOpen()||isMenuOpen(),closeMenus:()=>{MR.close();closeMenus()},showDict,showWiki,closeDict,dictOpen});
MR.initMr({toast,back:leaveToLib,closeMenus});
initLib({S,save,esc,openSheet,closeSheets,toast,read:(b,btn)=>openBookById(b.id,btn),options:id=>bookMenu(id),
  sounds:()=>MR.open('snd'),settings:openLibSettings,community:()=>openCommunity(),add:()=>$('#fileIn').click(),addSamples:async()=>{await seedSample(true);loadLib()}});
const sp=splash();
await seedSample();
await loadLib();
(await Books.all().catch(()=>[])).forEach(async b=>{if(b.hiddenCopy){await Books.del(b.id)}});
registerSW();
window.__pl={S,R,openBookById,loadLib,importFile,inkIn};
await sp;

/* definitions now need a press and hold; move everyone over once */
if(!S.lookupHold){S.lookup='hold';S.lookupHold=1;save()}
if(!S.barsV){S.bars='page';S.barsV=1;save()}
initCommunity({S,save,esc,toast,openSheet,closeSheets,importFile,Books,Files,coverFor,loadLib,uid,$});
initSync({S,save,toast,openSheet,$,R,loadLib,seed:()=>seedSample(),reading:()=>B.classList.contains('reading'),busy:()=>B.classList.contains('mg-on')||listenNow().on,
  forget:id=>{forgetCover(id);coverURLs.delete(id+'|a');coverURLs.delete(id+'|g')}});
