/* Paperlight: library, menus, settings, importing, backup, sounds, the opening screen. */
import {wiki,cleanPhrase} from './wiki.js';
import {S,save,DEF,FONTS,THEMES,DEV,AMB,isInk,ambientKey,applyTheme,initLook,themeColours,fullFlash,swapView,reduced,esc,wait} from './look.js';
import {Books,Files,KV,uid,persist,usage} from './store.js';
import {openEpub,pdfInfo,pdfToBook,bookToEpub,makeBackup,readBackup,needPdf} from './books.js';
import * as R from './reader.js';
import {SOUNDS,BINAURAL,setSound,setSleep,playing} from './sounds.js';
import {downloadAll} from './dict.js';
import {coverFor,forgetCover} from './covers.js';
import {initCommunity,openCommunity,shareBook} from './community.js';
import {initAlt,renderAlt,wireAlt,measure} from './layout-alt.js';
import {Pen as Ink,TouchPen as TouchInk} from './pen.js';
import {sourceCanvas,inkText,inkPath,sampleCurve,revealSource} from './ink.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const B=document.body;
const inSandbox=(()=>{try{return window.self!==window.top}catch(e){return true}})();
let books=[],filter='all',query='';
S.inkfx=S.inkfx??'on';S.snd=S.snd||{};S.beat=S.beat||'calm';

/* ---------- the reader's name, set on the app like a bookplate ---------- */
try{const q=new URLSearchParams(location.search);const n=(q.get('for')||q.get('name')||'').trim().slice(0,24);
  if(n){S.name=n;S.nameAsked=true;save();history.replaceState(null,'',location.pathname+location.hash)}}catch(e){}
const possessive=n=>/s$/i.test(n)?`${n}’`:`${n}’s`;
const libraryName=()=>S.name?`${possessive(S.name)} Library`:'Library';
function setTitles(){$('#libName').style.setProperty('--n',Math.max(7,(S.name?possessive(S.name):'Your').length));$('#libName').innerHTML=`<span class="l1">${esc(S.name?possessive(S.name):'Your')}</span><span class="l2">Library</span>`;$('#libEy').textContent=S.name?'Paperlight':'Paperlight';document.title=S.name?libraryName():'Paperlight';
  const m=document.querySelector('meta[name=apple-mobile-web-app-title]');if(m)m.content=S.name?libraryName():'Paperlight'}
function askName(){$('#nameIn').value=S.name||'';openSheet('nameSheet');setTimeout(()=>$('#nameIn').focus(),350)}
$('#nameForm').addEventListener('submit',e=>{e.preventDefault();S.name=$('#nameIn').value.trim().slice(0,24);S.nameAsked=true;save();closeSheets();setTitles();
  inkIn($('.libtop'),{write:.55,dry:.5});if(S.name)toast(`Welcome to ${libraryName()}`)});
$('#nameSkip').onclick=()=>{S.nameAsked=true;save();closeSheets()};

/* ---------- toast ---------- */
let tt;function toast(m,ms=2600){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),ms)}

/* ---------- ink: menus flood in from where you touched; every touch leaves a little ink ---------- */
let inkOK=null,lastPt=null,touchInk=null;
function canInk(){if(inkOK===null)inkOK=!!document.createElement('canvas').getContext('2d');return inkOK&&S.inkfx!=='off'&&!reduced()}
/* the library's two inks (the reading page keeps its own colours) */
const risoInks=()=>{const cs=getComputedStyle(B);return {ink:cs.getPropertyValue('--rb').trim()||'#2f4a36',bg:cs.getPropertyValue('--rp').trim()||'#ebe3d2',ink2:cs.getPropertyValue('--ra').trim()||'#b8532f'}}
const inkRuns=new Set();
async function inkIn(el,{write=.5,dry=.45,from}={}){
  if(!canInk())return;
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
  if(!canInk())return;
  const onPage=e.target.closest('#panel')&&!B.classList.contains('menu');if(onPage)return;
  try{if(!touchInk)touchInk=new TouchInk();const c=B.classList.contains('reading')?themeColours():risoInks();touchInk.colours(c.ink);touchInk.touch(e.clientX,e.clientY,e.target.closest('button,.book,.hero')?1.15:.8)}catch(err){inkOK=false}
},true);

function stopInk(){inkRuns.forEach(j=>{j.ink.stop=true;j.cv.remove()});inkRuns.clear()}

/* ---------- sheets ---------- */
function openSheet(id){closeSheets(true);const el=$('#'+id);el.classList.add('open');B.classList.add('scrim');el.scrollTop=0;inkIn(el);return el}
function closeSheets(keepScrim){stopInk();$$('.sheet.open').forEach(s=>s.classList.remove('open'));if(!keepScrim)B.classList.remove('scrim')}
$('#scrim').addEventListener('click',()=>{closeSheets();closeDict()});
function toggleMenu(on){
  if(on===B.classList.contains('menu'))return;
  B.classList.toggle('menu',on);if(!on){closeSheets();return}
  inkIn($('#top'),{write:.4,dry:.35});inkIn($('#bot'),{write:.45,dry:.35});
}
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

/* ---------- display settings sheet ---------- */
$('#swatches').innerHTML=Object.entries(THEMES).map(([k,[n]])=>`<button class="sw" data-theme="${k}" aria-pressed="false"><b>Aa</b>${n}</button>`).join('');
$('.fonts').innerHTML=Object.entries(FONTS).map(([k,[n,f]])=>`<button data-v="${k}" style="font-family:${f.replace(/"/g,'&quot;')}">${n}</button>`).join('');
$$('#sheet .tabs button').forEach(b=>b.onclick=()=>{$$('#sheet .tabs button').forEach(x=>x.setAttribute('aria-selected',x===b));$$('#sheet .pane').forEach(p=>p.classList.toggle('on',p.dataset.pane===b.dataset.tab))});
function swatchStyle(){const saved=S.theme;
  $$('.sw').forEach(b=>{const c=themeColours(b.dataset.theme);b.style.background=c.bg;b.style.color=c.ink;b.setAttribute('aria-pressed',b.dataset.theme===saved)})}
function syncSheet(){
  $$('#sheet .seg[data-set]').forEach(g=>{const k=g.dataset.set;g.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(S[k])===b.dataset.v))});
  $('#fs').value=S.size;$('#fsOut').textContent=S.size+' px';$('#fwOut').textContent=['Light','Regular','Medium','Strong','Bold'][S.bold];
  $('#flight').value=S.light;$('#warm').value=S.warmth;$('#swarm').value=S.swarm;$('#dim').value=S.dim;
  const pearl=S.device==='pearl';$('#flight').disabled=$('#warm').disabled=pearl;
  $('#lOut').textContent=pearl?'none on this device':S.light+'%';$('#wOut').textContent=S.warmth+'%';
  $('#swOut').textContent=S.swarm+'%';$('#dOut').textContent=S.dim+'%';
  $('#ambNote').textContent=S.ambient==='auto'?'now: '+AMB[ambientKey()].label:'';
  $('#devNote').textContent=DEV[S.device].note;$('#themeNote').textContent=THEMES[S.theme][1]+'.';
  $('#einkCtl').hidden=$('#inkTheme').hidden=!isInk();$('#litCtl').hidden=isInk();
  swatchStyle();
}
document.addEventListener('themechange',()=>{if($('#sheet').classList.contains('open'))syncSheet();emptyDrawn=false});
function restyle(){applyTheme();R.applyType();R.relayout();syncSheet();save();renderLib()}
function setTheme(t,origin){
  const was=isInk(),to=t==='eink'||t==='einkdark';
  const apply=()=>{S.theme=t;restyle()};
  if(was||to)fullFlash(apply);
  else if(document.startViewTransition&&origin&&!reduced()){const r=origin.getBoundingClientRect();
    document.documentElement.style.setProperty('--vx',r.left+r.width/2+'px');document.documentElement.style.setProperty('--vy',r.top+r.height/2+'px');document.startViewTransition(apply)}
  else apply();
}
$('#swatches').addEventListener('click',e=>{const b=e.target.closest('.sw');if(b)setTheme(b.dataset.theme,b)});
$$('#sheet .seg[data-set]').forEach(g=>g.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const k=g.dataset.set;let v=b.dataset.v;
  if(k==='bold')v=+v;
  if(k==='device'){S.device=v;S.chrome=DEV[v].chrome;return fullFlash(restyle)}
  S[k]=v;restyle()}));
$('#fs').addEventListener('input',e=>{S.size=+e.target.value;$('#fsOut').textContent=S.size+' px';R.applyType();clearTimeout(window.__fsT);window.__fsT=setTimeout(()=>{R.relayout();save()},160)});
$$('[data-step]').forEach(b=>b.onclick=()=>{S.size=Math.max(14,Math.min(30,S.size+ +b.dataset.step));restyle()});
for(const [id,k] of [['flight','light'],['warm','warmth'],['swarm','swarm'],['dim','dim']])
  $('#'+id).addEventListener('input',e=>{S[k]=+e.target.value;applyTheme();syncSheet();save()});

/* ---------- reading sounds ---------- */
function renderSounds(){
  $('#soundList').innerHTML=SOUNDS.map(s=>{const st=S.snd[s.id]||{on:false,vol:.5};
    return `<div class="snd"><div><div class="n">${s.name}</div><div class="d">${s.note}</div></div><button class="tog" data-snd-on="${s.id}" aria-pressed="${st.on}" aria-label="${s.name}"></button>
      <input type="range" min="0" max="100" value="${Math.round(st.vol*100)}" data-snd-vol="${s.id}" aria-label="${s.name} volume"></div>`}).join('');
  $$('#soundSheet [data-snd=beat] button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===S.beat));
  $$('#soundSheet [data-snd=sleep] button').forEach(b=>b.setAttribute('aria-pressed',String(S.sleep||0)===b.dataset.v));
}
$('#soundList').addEventListener('click',async e=>{const b=e.target.closest('[data-snd-on]');if(!b)return;const id=b.dataset.sndOn;const st=S.snd[id]||{on:false,vol:.5};st.on=!st.on;S.snd[id]=st;save();
  b.setAttribute('aria-pressed',st.on);if(st.on&&id!=='binaural')toast('Making the sound…',1200);
  try{await setSound(id,st.on,st.vol,{beat:BINAURAL[S.beat].beat})}catch(err){toast('Sound could not start on this device.')}});
$('#soundList').addEventListener('input',e=>{const r=e.target.closest('[data-snd-vol]');if(!r)return;const id=r.dataset.sndVol;const st=S.snd[id]||{on:false,vol:.5};st.vol=r.value/100;S.snd[id]=st;save();if(st.on)setSound(id,true,st.vol,{beat:BINAURAL[S.beat].beat})});
$('#soundSheet [data-snd=beat]').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;S.beat=b.dataset.v;save();renderSounds();if(S.snd.binaural?.on)setSound('binaural',true,S.snd.binaural.vol,{beat:BINAURAL[S.beat].beat})});
$('#soundSheet [data-snd=sleep]').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;S.sleep=+b.dataset.v;save();
  const end=setSleep(S.sleep,()=>{Object.values(S.snd).forEach(s=>s.on=false);S.sleep=0;save();renderSounds()});
  $('#sleepOut').textContent=end?'sounds fade out at '+new Date(end).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'';renderSounds()});
function openSounds(){renderSounds();openSheet('soundSheet')}
/* sounds stopped when the app closed; the switches show off until tapped again */
Object.values(S.snd).forEach(s=>s.on=false);

/* ---------- library ---------- */
const coverURLs=new Map();
const pctOf=b=>Math.round((b.progress?.pct||0)*100);
const status=b=>b.finished?'finished':(b.progress?.pct||0)>0.004?'reading':'unread';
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
const ago=t=>{if(!t)return'';const d=Math.floor((Date.now()-t)/864e5);return d<1?'Opened today.':d<2?'Opened yesterday.':d<30?`Opened ${d} days ago.`:'Opened a while ago.'}
function sorted(){
  let list=books.filter(b=>filter==='all'||status(b)===filter);
  if(query){const q=query.toLowerCase();list=list.filter(b=>(b.title+' '+(b.author||'')).toLowerCase().includes(q))}
  const by={recent:(a,b)=>(b.opened||b.added)-(a.opened||a.added),title:(a,b)=>a.title.localeCompare(b.title),author:(a,b)=>(a.author||'~').localeCompare(b.author||'~'),progress:(a,b)=>(b.progress?.pct||0)-(a.progress?.pct||0)}[S.sort];
  return list.sort(by);
}
let altReady=false;
function setupAlt(){if(altReady)return;altReady=true;initAlt({S,save,esc,$,possessive,Books,Files,openEpub,open:id=>openBookById(id),menu:id=>bookMenu(id),rerender:()=>renderLib()});wireAlt()}
function renderLib(){
  if(!['riso','ridge','index'].includes(S.layout))S.layout='riso';
  const alt=S.layout!=='riso';B.classList.toggle('lay-alt',alt);B.classList.toggle('lay-ridge',S.layout==='ridge');B.classList.toggle('lay-index',S.layout==='index');
  if(alt){setupAlt();renderAlt(books);setTitles();if(!books.length)drawEmpty();return}
  const shelf=$('#shelf');shelf.className='grid'+(S.view==='list'?' list':'');
  $('#sortL').textContent={recent:'Recent',title:'Title',author:'Author',progress:'Progress'}[S.sort];
  const cont=[...books].filter(b=>status(b)==='reading').sort((a,b)=>(b.opened||0)-(a.opened||0))[0];
  $('#hero').innerHTML=cont&&!query?`<div class="hero" role="button" tabindex="0" data-open="${cont.id}" aria-label="Continue ${esc(cont.title)}">${coverHTML(cont,true)}<div class="hx">
    <p class="mono">Now reading.<br>${pctOf(cont)}% read.<br>${ago(cont.opened)}</p>
    <div class="pr"><span class="meter"><i style="width:${pctOf(cont)}%"></i></span></div>
    <span class="go">Continue <svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></div>
    ${cont.progress?.excerpt?`<p class="ex">${esc(cont.progress.excerpt)}</p>`:''}</div>`:'';
  $('#lmCount').textContent=books.length?`${books.length} book${books.length>1?'s':''}`:'';
  $('#lmNow').textContent=cont?`${cont.title.replace(/^the /i,'').split(/[:;,(]/)[0].slice(0,22)} at ${pctOf(cont)}%`:'';
  const list=sorted();
  shelf.classList.toggle('shelf-in',!shelfShown);shelfShown=true;
  shelf.innerHTML=list.map((b,i)=>`<div class="book" role="button" tabindex="0" data-open="${b.id}" style="--i:${i}" aria-label="${esc(b.title)}">${coverHTML(b)}
    <div><div class="t">${esc(b.title)}</div><div class="a">${esc(b.author||'')}</div>
    <div class="st">${b.finished?'Done ✓':status(b)==='reading'?`<span class="meter"><i style="width:${pctOf(b)}%"></i></span>${pctOf(b)}%`:b.kind==='pdf'?'PDF':'New'}</div>
    <button class="more" data-more="${b.id}" aria-label="Options for ${esc(b.title)}"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button></div></div>`).join('');
  $('#empty').hidden=books.length>0;
  $('#libFoot').textContent=books.length?`${books.length} book${books.length>1?'s':''} · stored only on this phone`:'';
  $('#shelfCount').textContent=books.length?`${list.length} of ${books.length}`:'';$('.sec').hidden=!books.length;
  $$('#chips button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.f===filter));
  movePill();setTitles();paintCovers($('#lib'));
  if(!books.length)drawEmpty();
}
let shelfShown=false;
function movePill(){const a=$('#chips button[aria-pressed=true]');if(!a)return;const c=$('#chips');c.style.setProperty('--px',a.offsetLeft+'px');c.style.setProperty('--pw',a.offsetWidth+'px')}
let measuring=false;
async function loadLib(){books=await Books.all().catch(()=>[]);renderLib();
  /* chapter lengths for the Ridgeline and Index layouts, counted once per book in the background */
  setupAlt();if(!measuring&&books.some(b=>!b.chLens&&(b.kind==='reflow'||b.kind==='epub')&&!b.hiddenCopy)){measuring=true;measure(books).then(ch=>{measuring=false;if(ch)loadLib()}).catch(()=>measuring=false)}}
$('#chips').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;filter=b.dataset.f;renderLib()});
$('#lSearch').onclick=()=>{const r=$('#searchRow');r.hidden=!r.hidden;if(!r.hidden)$('#q').focus();else{query='';$('#q').value='';renderLib()}};
$('#q').addEventListener('input',e=>{query=e.target.value.trim();renderLib()});
$('#sortB').onclick=()=>{syncLibSeg();openSheet('sortSheet')};
function syncLibSeg(){$$('[data-lib]').forEach(g=>g.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',S[g.dataset.lib]===b.dataset.v)))}
$$('[data-lib]').forEach(g=>g.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;S[g.dataset.lib]=b.dataset.v;save();syncLibSeg();renderLib()}));
$('#lSounds').onclick=openSounds;$('#bSounds').onclick=openSounds;
/* books lean toward your finger while pressed */
let tilted=null;
function tilt(e){const bk=e.target.closest?.('.book,.hero')?.querySelector('.bk');if(!bk)return;const r=bk.getBoundingClientRect();
  const x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;bk.style.setProperty('--ry',(x*16).toFixed(1)+'deg');bk.style.setProperty('--rx',(-y*12).toFixed(1)+'deg');bk.classList.add('press');tilted=bk}
function untilt(){if(!tilted)return;tilted.style.setProperty('--rx','0deg');tilted.style.setProperty('--ry','0deg');tilted.classList.remove('press');tilted=null}
$('#lib').addEventListener('pointerdown',e=>{if(!isInk())tilt(e)});
$('#lib').addEventListener('pointermove',e=>{if(tilted&&e.buttons)tilt(e)});
['pointerup','pointercancel','pointerleave'].forEach(t=>$('#lib').addEventListener(t,untilt));
/* open a book from the shelf; long press (or the dots) for its options */
let lp,lpFired=false;
$('#lib').addEventListener('pointerdown',e=>{const b=e.target.closest('.book');if(!b||e.target.closest('.more'))return;lpFired=false;lp=setTimeout(()=>{lpFired=true;bookMenu(b.dataset.open)},520)});
['pointerup','pointercancel','pointerleave'].forEach(t=>$('#lib').addEventListener(t,()=>clearTimeout(lp)));
$('#lib').addEventListener('scroll',()=>{clearTimeout(lp);untilt()},{passive:true});
$('#lib').addEventListener('click',e=>{const m=e.target.closest('[data-more]');if(m){e.stopPropagation();return bookMenu(m.dataset.more)}
  const o=e.target.closest('[data-open]');if(o&&!lpFired)openBookById(o.dataset.open)});
$('#lib').addEventListener('keydown',e=>{if(e.key==='Enter'){const o=e.target.closest('[data-open]');if(o)openBookById(o.dataset.open)}});

async function openBookById(id){
  const b=await Books.get(id);if(!b)return;
  await swapView(async()=>{$('#lib').hidden=true;$('#read').hidden=false;B.classList.add('reading')});
  try{await R.openBook(b)}catch(e){console.error(e);toast(e.message||'This book could not be opened.');backToLib()}
}
async function backToLib(){closeMenus();R.closeBook();await swapView(async()=>{$('#read').hidden=true;$('#lib').hidden=false;B.classList.remove('reading','pdf');B.dataset.layout='';await loadLib()})}
$('#bLib').onclick=backToLib;

function bookMenu(id){
  const b=books.find(x=>x.id===id);if(!b)return;
  const conv=b.kind==='reflow'&&b.fromPdf;
  $('#bookBody').innerHTML=`<div class="bhead">${coverHTML(b)}<div><div class="t">${esc(b.title)}</div><div class="a">${esc(b.author||'')}</div><div class="a">${b.kind==='pdf'?'PDF, original pages':b.kind==='epub'?'EPUB':conv?'Converted from PDF':'Book'} · ${pctOf(b)}% read</div></div></div>
    <div class="btns"><button class="sbtn dark" data-act="open">Open</button>
    <button class="sbtn" data-act="finish">${b.finished?'Mark as not finished':'Mark as finished'}</button>
    ${conv?'<button class="sbtn" data-act="epub">Save as EPUB file</button><button class="sbtn" data-act="orig">Read the original PDF pages</button>':''}
    ${b.kind==='pdf'&&!b.scanned?'<button class="sbtn" data-act="convert">Convert to a resizable book</button>':''}
    ${b.kind==='epub'?'<button class="sbtn" data-act="share">Share to the community shelf</button>':''}
    <button class="sbtn" data-act="file">Save the original file</button>
    <button class="sbtn" data-act="del">Remove from library</button></div>`;
  openSheet('bookSheet');paintCovers($('#bookBody'));
  $('#bookBody').onclick=async e=>{const a=e.target.closest('[data-act]')?.dataset.act;if(!a)return;
    if(a==='open'){closeSheets();openBookById(id)}
    if(a==='share'){closeSheets();shareBook(b)}
    if(a==='finish'){b.finished=!b.finished;if(!b.finished&&b.progress?.pct>=.995)b.progress.pct=.99;await Books.put(b);closeSheets();loadLib()}
    if(a==='del'){if(e.target.dataset.sure){if(b.sample){S.samplesGone=[...new Set([...(S.samplesGone||[]),id])];save()}await Books.del(id);await Files.del(id+':pdf').catch(()=>{});forgetCover(id);coverURLs.delete(id+'|a');coverURLs.delete(id+'|g');closeSheets();loadLib();toast('Removed')}else{e.target.dataset.sure=1;e.target.textContent='Tap again to remove'}}
    if(a==='epub'){const data=JSON.parse(await (await Files.get(id)).text());download(await bookToEpub(b,data),safeName(b.title)+'.epub')}
    if(a==='file'){const f=await Files.get(b.fromPdf?id+':pdf':id)||await Files.get(id);download(f,safeName(b.title)+(b.kind==='epub'?'.epub':b.fromPdf||b.kind==='pdf'?'.pdf':'.json'))}
    if(a==='orig'){closeSheets();const f=await Files.get(id+':pdf');if(!f)return toast('The original PDF was not kept.');const nb={...b,id:id+':orig',kind:'pdf',title:b.title,progress:{page:1}};await Files.put(nb.id,f);await Books.put({...nb,hiddenCopy:true});openBookById(nb.id)}
    if(a==='convert'){const f=await Files.get(id);const {choice,images}=await askPdf(b.title,null);if(choice==='convert')convertPdf(f,b,null,{images});else closeSheets()}
  };
}
const safeName=s=>s.replace(/[^\p{L}\p{N} ._-]/gu,'').trim().slice(0,80)||'book';
function download(blob,name){
  if(inSandbox){toast('Saving files works when Paperlight runs from its own site.');return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);
}

/* ---------- importing ---------- */
$('#lAdd').onclick=$('#emptyAdd').onclick=()=>$('#fileIn').click();
$('#commB').onclick=()=>openCommunity();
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
  await Books.put({...rec,id,kind:'reflow',fromPdf:true,progress:{ch:0,frac:0,pct:0}});
  closeSheets();toast(`Converted “${rec.title}” · ${data.chapters.length} section${data.chapters.length>1?'s':''}`);loadLib();
}

/* ---------- settings (library) ---------- */
async function openLibSettings(){
  const est=await usage();const per=await navigator.storage?.persisted?.().catch(()=>false);
  const sw=('serviceWorker' in navigator)&&!!navigator.serviceWorker.controller;
  const mb=n=>(n/1048576).toFixed(n>1e8?0:1)+' MB';
  $('#libBody').innerHTML=`<h2 class="sh">Settings</h2>
    <div class="row"><span class="k">Name on the library</span><button class="sbtn" data-s="name" style="min-height:40px">${S.name?esc(S.name):'Add your name'}</button></div>
    <div class="row"><span class="k">Community shelf</span><button class="sbtn" data-s="comm" style="min-height:40px">${S.shelfCode?'Open':'Join'}</button></div>
    <div class="row"><span class="k">Reading look</span><button class="sbtn" data-s="display" style="min-height:40px">Theme, text, screen</button></div>
    <div class="lab">Library layout <span>how your books are laid out</span></div>
    <div class="seg" data-ls="layout"><button data-v="riso">Riso</button><button data-v="ridge">Ridgeline</button><button data-v="index">Index</button></div>
    <div class="lab">Ink animations <span>menus and the opening screen</span></div>
    <div class="seg" data-ls="inkfx"><button data-v="on">On</button><button data-v="off">Off</button></div>
    <div class="lab">Dictionary</div>
    <div class="row"><span>Look up words by</span><span class="v">${S.lookup==='tap'?'tapping':'press and hold'}</span></div>
    <div class="row"><span>Save the whole dictionary for offline use</span><button class="sbtn" data-s="dict" style="min-height:40px">Save · 11 MB</button></div>
    <div class="lab">Offline</div>
    <div class="row"><span>${sw?'Ready: Paperlight works without internet.':inSandbox?'Offline mode turns on when Paperlight runs from its own site and is added to your Home Screen.':'Getting ready for offline use…'}</span></div>
    <div class="lab">Storage</div>
    <div class="row"><span>Space used</span><span class="v">${est?mb(est.usage||0)+' of '+mb(est.quota||0):'unknown'}</span></div>
    <div class="row"><span>Protect the library from automatic clearing</span><button class="sbtn" data-s="persist" style="min-height:40px">${per?'Protected':'Protect'}</button></div>
    <div class="lab">Backup</div>
    <p class="note" style="margin-top:0">Books live only on this phone. A backup file holds every book, cover, bookmark and reading spot.</p>
    <div class="btns two"><button class="sbtn dark" data-s="backup">Make a backup</button><button class="sbtn" data-s="restore">Restore</button></div>
    <div class="lab">About</div>
    <p class="note" style="margin-top:0">Paperlight · Literata typeface by TypeTogether (SIL Open Font License) · definitions from WordNet 3.1, © Princeton University · PDF reading by pdf.js · Bodoni Moda, Archivo and Martian Mono typefaces (SIL Open Font License) · sample books from Project Gutenberg: <i>The Great Gatsby</i> (1925), <i>Moby-Dick</i> (1851) and <i>Walden</i> (1854), all public domain in the US.</p>`;
  $$('#libBody [data-ls]').forEach(g=>g.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',S[g.dataset.ls]===b.dataset.v)));
  openSheet('libSheet');
  $('#libBody').onclick=async e=>{
    const seg=e.target.closest('[data-ls] button');if(seg){S[seg.parentElement.dataset.ls]=seg.dataset.v;save();openLibSettings();if(seg.parentElement.dataset.ls==='layout')renderLib();return}
    const s=e.target.closest('[data-s]')?.dataset.s;if(!s)return;
    if(s==='display'){syncSheet();openSheet('sheet')}
    if(s==='name')askName();
    if(s==='comm'){closeSheets(true);openCommunity()}
    if(s==='dict'){e.target.textContent='Saving…';await downloadAll(p=>e.target.textContent=`Saving ${Math.round(p*100)}%`);e.target.textContent='Saved';await KV.set('dictSaved',true)}
    if(s==='persist'){const ok=await persist();e.target.textContent=ok?'Protected':'Not allowed';if(!ok)toast('iPhone allows this once Paperlight is on your Home Screen.',3600)}
    if(s==='backup'){e.target.textContent='Packing…';const all=await Books.all();const blob=await makeBackup(all.filter(b=>!b.hiddenCopy),async id=>{const a=await Files.get(id);return a});
      download(blob,`Paperlight backup ${new Date().toLocaleDateString('en-CA')}.zip`);e.target.textContent='Make a backup'}
    if(s==='restore')$('#restoreIn').click();
  };
}
$('#lSet').onclick=openLibSettings;
$('#restoreIn').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const items=await readBackup(f);let n=0;for(const it of items){if(it.file)await Files.put(it.rec.id,it.file);delete it.rec.hasCover;await Books.put(it.rec);n++}
    closeSheets();await loadLib();toast(`Restored ${n} book${n===1?'':'s'}`)}catch(err){toast('That file is not a Paperlight backup.')}});

/* ---------- reader menus ---------- */
$('#bAa').onclick=()=>{syncSheet();B.classList.remove('menu');openSheet('sheet')};
$('#bMark').onclick=()=>{const on=R.toggleMark();toast(on?'Bookmarked':'Bookmark removed',1400)};
$('#bToc').onclick=()=>{renderToc();B.classList.remove('menu');openSheet('tocSheet')};
function renderToc(){
  const d=R.tocData();
  $('#tocList').innerHTML=d.toc.map((t,i)=>{const pct=d.cum?Math.round(d.cum[t.ch]/d.total*100)+'%':'';
    return `<li class="${t.ch===d.cur?'cur ':''}d${Math.min(2,t.depth||0)}"><button data-toc="${i}"><span>${esc(t.label)}</span><span>${pct}</span></button></li>`}).join('');
  $('#markList').innerHTML=d.marks.length?d.marks.map((m,i)=>`<li><button data-mark="${i}"><span>${esc(m.text||m.label||'Bookmark')}${m.text?'…':''}</span><span>${Math.round((m.f||0)*100)}%</span></button></li>`).join('')
    :'<li><p class="note">No bookmarks yet. Tap the bookmark icon at the top of a page.</p></li>';
  $('#tocList').onclick=e=>{const b=e.target.closest('[data-toc]');if(b){closeMenus();R.openToc(d.toc[+b.dataset.toc])}};
  $('#markList').onclick=e=>{const b=e.target.closest('[data-mark]');if(b){closeMenus();R.openMark(d.marks[+b.dataset.mark])}};
}
$$('#tocSheet .tabs button').forEach(b=>b.onclick=()=>{$$('#tocSheet .tabs button').forEach(x=>x.setAttribute('aria-selected',x===b));$('#tocList').hidden=b.dataset.tt!=='toc';$('#markList').hidden=b.dataset.tt!=='marks'});
addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenus()}});

/* ---------- opening screen: the library's name is written in ink ---------- */
async function splash(){
  const sp=$('#splash'),cv=$('#splashC');
  const done=()=>{sp.classList.add('done')};
  let skip=false;$('#skip').onclick=sp.onclick=()=>{skip=true};
  if(!canInk()){await wait(250);done();return}
  try{
    await Promise.all([document.fonts.load('800 60px "Bodoni V"'),document.fonts.load('italic 500 60px "Bodoni V"'),document.fonts.load('500 14px "Martian V"')]);
    const W=innerWidth,H=innerHeight,cx=W/2;const c=risoInks();
    const {c:srcC,g}=sourceCanvas(W,H,Math.min(2,devicePixelRatio||1));
    const l1=S.name?possessive(S.name):'Paper',l2=S.name?'Library':'light',sub=S.name?'a Paperlight library':'a library that reads like paper';
    const fit=(t,font,max)=>{g.font=font(100);return Math.min(max,100*(W*.84)/g.measureText(t).width)};
    const f1=n=>`800 ${n}px "Bodoni V"`,f2=n=>`italic 500 ${n}px "Bodoni V"`;
    const s1=fit(l1,f1,96),s2=Math.min(fit(l2,f2,96),s1*1.05);
    const cy=H*.46,y1=cy-s1*.12,y2=y1+s2*.92;
    /* a small open book, drawn with the nib first */
    const bs=Math.min(54,W*.13),by=y1-s1*.95-bs*.5;
    const page=dir=>sampleCurve(t=>[cx+dir*bs*1.2*t,by+Math.sin(t*Math.PI)*-bs*0.18+t*t*bs*0.1],40);
    inkPath(g,page(-1),1.6,0.00,0.12);inkPath(g,page(1),1.6,0.02,0.14);
    inkPath(g,sampleCurve(t=>[cx-bs*1.2+(bs*2.4)*t,by+bs*0.36+Math.sin(t*Math.PI)*-bs*0.06],60),1.1,0.1,0.22);
    inkPath(g,[[cx,by-bs*0.12],[cx,by+bs*0.34]],1.3,0.12,0.17);
    inkText(g,l1,cx,y1,f1(s1),0.2,0.56);
    inkText(g,l2,cx,y2,f2(s2),0.5,0.82,{alt:true});
    inkText(g,sub,cx,y2+s2*.42+18,'500 12.5px "Martian V"',0.82,0.97);
    const ink=new Ink(cv,{mode:'draw',write:1.25,dry:.9});
    ink.colours(c.ink,c.bg,c.ink2);ink.setup(W,H,srcC);
    const run=ink.play();
    await Promise.race([run,new Promise(r=>{const iv=setInterval(()=>{if(skip){clearInterval(iv);r()}},50)})]);
    ink.stop=true;
    {sp.style.transition='opacity .5s';sp.style.opacity='0';await wait(500);done()}
    ink.destroy();
  }catch(e){console.warn(e);done()}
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
  sh.addEventListener('pointerdown',e=>{if(sh.scrollTop>0||e.target.closest('input,button,textarea,a'))return;const r=sh.getBoundingClientRect();if(e.clientY-r.top>70&&!e.target.closest('.grab,.sh'))return;y0=e.clientY;dy=0;t0=performance.now();sh.classList.add('dragging')});
  sh.addEventListener('pointermove',e=>{if(y0===null)return;dy=Math.max(-20,e.clientY-y0);sh.style.transform=`translateY(${dy<0?dy*.3:dy}px)`});
  const end=()=>{if(y0===null)return;y0=null;sh.classList.remove('dragging');const v=dy/Math.max(1,performance.now()-t0);
    if(dy>90||v>.6){sh.classList.add('settle');sh.style.transform=`translateY(${innerHeight}px)`;setTimeout(()=>{closeSheets();closeDict();sh.style.transform='';sh.classList.remove('settle')},260)}
    else{sh.classList.add('settle');sh.style.transform='';setTimeout(()=>sh.classList.remove('settle'),520)}};
  sh.addEventListener('pointerup',end);sh.addEventListener('pointercancel',end)});

/* ---------- an empty shelf, drawn in ink ---------- */
let emptyDrawn=false;
async function drawEmpty(){
  if(emptyDrawn)return;emptyDrawn=true;const cv=$('#emptyArt');if(!canInk()){cv.hidden=true;return}
  await new Promise(r=>requestAnimationFrame(r));
  const W=cv.clientWidth||300,H=cv.clientHeight||170;const {c:src,g}=sourceCanvas(W,H,2);
  const y=H-24;
  inkPath(g,sampleCurve(t=>[12+t*(W-24),y+Math.sin(t*9)*.6],60),2.2,0,.25);
  const books=[[W*.30,58,22,.25],[W*.30+24,72,18,.33],[W*.30+44,64,20,.40]];
  for(const [x,h,w,t] of books){inkPath(g,[[x,y],[x,y-h],[x+w,y-h],[x+w,y]],1.6,t,t+.12);inkPath(g,[[x+3,y-h+10],[x+w-3,y-h+10]],1.1,t+.1,t+.14)}
  const lx=W*.30+70;inkPath(g,[[lx,y],[lx+30,y-58],[lx+46,y-50],[lx+16,y]],1.6,.5,.66);
  inkPath(g,sampleCurve(t=>[W*.72+Math.cos(t*6.28)*10,y-10+Math.sin(t*6.28)*9],40),1.4,.68,.8);
  inkPath(g,[[W*.72,y-19],[W*.72-2,y-36],[W*.72+8,y-44]],1.2,.8,.9);
  const c=risoInks();const ink=new Ink(cv,{mode:'draw',write:1.4,dry:.8});ink.colours(c.ink,c.bg,c.ink2);ink.setup(W,H,src);ink.draw(1);await ink.play();
}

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
      await Books.put(old?{...old,sample:true}:{id:sm.id,kind:'reflow',sample:true,title:sm.title,author:sm.author,cover:null,added:Date.now()-sm.age,opened:0,progress:{ch:0,frac:0,pct:0},marks:[]});
    }catch(e){console.warn('sample',e);toast(`${sm.title} could not be added: `+(e.message||e),4200)}
  }
}
$('#emptySample').onclick=async()=>{await seedSample(true);loadLib()};
function registerSW(){
  if(inSandbox||!('serviceWorker' in navigator))return;
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(e=>console.warn('sw',e));
  /* when a new version takes over, reload once so the fresh code runs right away */
  let had=!!navigator.serviceWorker.controller,reloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!reloaded&&!B.classList.contains('reading')){reloaded=true;location.reload()}had=true});
}
initLook();paperTex();
R.initReader({toggleMenu,isMenuOpen,closeMenus,showDict,showWiki,closeDict,dictOpen});
const sp=splash();
await seedSample();
await loadLib();
books.forEach(async b=>{if(b.hiddenCopy){await Books.del(b.id)}});
books=books.filter(b=>!b.hiddenCopy);renderLib();
registerSW();
window.__pl={S,R,openBookById,loadLib,importFile,inkIn};
await sp;
if(!S.nameAsked)setTimeout(askName,500);

/* definitions now need a press and hold; move everyone over once */
if(!S.lookupHold){S.lookup='hold';S.lookupHold=1;save()}
if(!S.barsV){S.bars='page';S.barsV=1;save()}
initCommunity({S,save,esc,toast,openSheet,closeSheets,importFile,Books,Files,coverFor,loadLib,uid,$});
