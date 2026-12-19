/* Paperlight reader: chapter pagination, e-paper page turns, saved spot, contents, bookmarks,
   tap-a-word dictionary, bionic-style bolding, and PDFs shown as original pages. */
import {S,save,isSpread,isInk,DEV,wait,reduced,fullFlash,isFlashing,esc} from './look.js';
import {Books,Files} from './store.js';
import {openEpub,openReflow,needPdf} from './books.js';
import {lookup} from './dict.js';
import {feedHTML,wireFeed} from './feed.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const B=document.body,root=document.documentElement;
let view,flow,ghosts,pdfBox,pdfC;
let book=null,src=null,ch=0,chCount=1,sizes=[1],total=1,cum=[0];
let W=0,H=0,step=0,pages=1,page=0,perView=1,curX=0,partials=0,busy=false,chapHTML='';
let pdf=null,pdfPage=1,pdfPages=1,pdfRender=0;
let ui={};

export function initReader(hooks){
  ui=hooks;view=$('#view');flow=$('#flow');ghosts=$('#ghosts');pdfBox=$('#pdfBox');pdfC=$('#pdfC');
  bindTouch();
  wireFeed(flow,{book:()=>book,save:()=>Books.put(book),chapter:d=>chapterJump(ch+d,{}),tap:feedTap,mark:feedMark,
    share:async(t,title)=>{const txt=`“${t}”
— ${title}`;try{if(navigator.share)await navigator.share({text:txt});else{await navigator.clipboard.writeText(txt);ui.toast?.('Copied to your clipboard')}}catch(e){}}});
  for(const t of ['pointerdown','wheel','keydown'])addEventListener(t,()=>{hand=true},{passive:true,capture:true});
  view.addEventListener('scroll',()=>{if(!scrollish()||isPdf())return;updateChrome();savePosSoon(hand)},{passive:true});
  addEventListener('keydown',e=>{if(!active()||document.querySelector('.sheet.open'))return;
    if(e.key==='ArrowRight'||e.key===' '||e.key==='PageDown'){e.preventDefault();next()}else if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();prev()}});
  /* a phone's toolbar sliding away while you scroll changes only the height: that must not rebuild a scrolling layout (Feed went blank) */
  let lastW=innerWidth;
  addEventListener('resize',()=>{if(!active())return;const wch=innerWidth!==lastW;lastW=innerWidth;if(scrollish()&&!wch){updateChrome();return}relayoutSoon()});
  setInterval(()=>{if(active())updateChrome()},30000);
}
const active=()=>!$('#read').hidden&&book;
const scrollish=()=>S.layout==='scroll'||S.layout==='feed';   // Feed scrolls like the Scroll layout
const isFeed=()=>S.layout==='feed'&&!isPdf();
const isPdf=()=>book?.kind==='pdf';

/* ---------- opening a book ---------- */
export async function openBook(b){
  closeBook(false);book=b;went=hand=false;settling=true;B.classList.toggle('pdf',isPdf());
  const blob=await Files.get(b.id);if(!blob)throw new Error('This book’s file is missing.');
  if(isPdf()){const L=await needPdf();pdf=await L.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;pdfPages=pdf.numPages;
    flow.hidden=true;pdfBox.hidden=false;pdfPage=Math.min(pdfPages,Math.max(1,b.progress?.page||1));chCount=1;sizes=[1];
    applyType();await(ready=settle(renderPdf()));updateChrome();return}
  flow.hidden=false;pdfBox.hidden=true;
  src=b.kind==='epub'?await openEpub(blob):await openReflow(blob);
  chCount=src.count;sizes=src.sizes.map(s=>Math.max(1,s));total=sizes.reduce((a,c)=>a+c,0);
  cum=[0];for(const s of sizes)cum.push(cum[cum.length-1]+s);
  const p=b.progress||{ch:0,frac:0};
  applyType();await(ready=settle(loadChapter(Math.min(chCount-1,p.ch||0),{frac:p.frac||0})));
}
export function closeBook(persist=true){
  if(persist&&book)savePos();
  B.dataset.feed='';themeColor('');
  src?.dispose?.();src=null;chCache.clear();pdf?.destroy?.();pdf=null;book=null;ghosts.innerHTML='';flow.innerHTML='';
}
export const currentBook=()=>book;

const chCache=new Map();
function chapterData(i){if(!chCache.has(i)){const p=src.chapter(i);chCache.set(i,p);p.catch(()=>chCache.delete(i))}
  for(const k of chCache.keys())if(Math.abs(k-i)>1)chCache.delete(k);return chCache.get(i)}
async function loadChapter(i,{frac=0,last=false,anchor=''}={}){
  ch=i;const c=await chapterData(i);chapHTML=c.html;
  renderChapter();
  await document.fonts.ready;
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  await imagesReady();
  layout();lastScroll=scrollish();
  if(anchor){const el=flow.querySelector('#'+CSS.escape(`c${i}-${anchor}`));if(el)toEl(el)}
  else if(last)goPage(pages-1,true);
  else goPage(Math.round(frac*Math.max(0,pages-perView)),true);
  updateChrome();savePosSoon();
  const src0=src;setTimeout(()=>{if(src!==src0)return;if(i+1<chCount)chapterData(i+1);if(i>0)chapterData(i-1)},900);
}
function renderChapter(){
  const isLast=ch===chCount-1;
  flow.innerHTML=isFeed()?feedHTML(chapHTML,{book,ch,chCount,label:chapterLabel()}):chapHTML+(isLast?`<p class="bookend">— End of ${esc(book.title)} —</p>`:'');
  /* added as a real element after parsing, so a book with a broken or unclosed tag can't swallow it */
  const em=document.createElement('span');em.className='endmark';em.id='endmark';flow.appendChild(em);
  if(S.bionic!=='off')isFeed()?flow.querySelectorAll('.fp-t').forEach(e=>bionic(e,S.bionic)):bionic(flow,S.bionic);
  B.dataset.bionic=S.bionic;
}
function imagesReady(){const imgs=[...flow.querySelectorAll('img')].filter(i=>!i.complete);
  return Promise.race([Promise.all(imgs.map(i=>new Promise(r=>{i.onload=i.onerror=r}))),wait(1500)])}

/* ---------- bionic-style reading: bold the first part of each word ---------- */
function bionic(rootEl,strength){
  const k=strength==='strong'?0.5:0.38;
  const tw=document.createTreeWalker(rootEl,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('h1,h2,h3,h4,.chap,.sc,b.bx')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
  const nodes=[];while(tw.nextNode())nodes.push(tw.currentNode);
  for(const n of nodes){const t=n.nodeValue;if(!/[A-Za-z]/.test(t))continue;
    const f=document.createDocumentFragment();let last=0;
    t.replace(/[A-Za-z][A-Za-z’']*/g,(w,at)=>{if(at>last)f.append(t.slice(last,at));
      const n2=w.length<=3?1:Math.ceil(w.length*k);const b=document.createElement('b');b.className='bx';b.textContent=w.slice(0,n2);f.append(b,w.slice(n2));last=at+w.length});
    if(last<t.length)f.append(t.slice(last));n.replaceWith(f)}
}

/* ---------- typography and layout ---------- */
const FONTS={literata:'"Literata V",Georgia,serif',newyork:'ui-serif,"New York","Iowan Old Style",Georgia,serif',charter:'Charter,"Bitstream Charter","Charis SIL",Georgia,serif',
  iowan:'"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif',georgia:'Georgia,serif',sans:'-apple-system,system-ui,"Segoe UI",Roboto,sans-serif'};
/* the phone's status bar follows Feed's Instagram day / night colours, and goes back to the book theme afterwards */
function themeColor(fd){const m=document.querySelector('meta[name=theme-color]');if(!m)return;
  m.content=fd==='day'?'#ffffff':fd==='night'?'#000000':(root.style.getPropertyValue('--bg').trim()||m.content)}
export function applyType(){
  const st=root.style;
  st.setProperty('--font',FONTS[S.font]||FONTS.literata);st.setProperty('--fs',S.size+'px');st.setProperty('--lh',S.lh);
  const measure=((view?.clientWidth)||340)/(isSpread()?2:1)/(S.size*0.47);
  /* Kindle's typesetting falls back to ragged-right when lines get short */
  st.setProperty('--align',S.align==='justify'&&measure<34?'left':S.align);
  st.setProperty('--mx',(isPdf()?6:+S.margin)+'px');
  B.dataset.layout=isPdf()?'single':S.layout==='feed'?'scroll':S.layout;B.classList.toggle('feed',isFeed());
  const fd=isFeed()?(S.feedTheme||'day'):'';B.dataset.feed=fd;themeColor(fd);B.dataset.chrome=S.chrome;B.dataset.bars=S.bars||'page';B.dataset.bionic=S.bionic;
}
const pageOf=el=>{const r=el.getClientRects()[0];if(!r)return 0;return Math.max(0,Math.floor((r.left-flow.getBoundingClientRect().left+2)/step))};
function layout(){
  root.style.setProperty('--lift','0px');
  if(isPdf())return;
  if(scrollish()){perView=1;flow.style.transform='none';flow.style.width='';flow.style.transition='none';ghosts.innerHTML='';
    pages=Math.max(1,Math.round(flow.scrollHeight/Math.max(1,view.clientHeight)));return}
  /* the page holds a whole number of lines; the leftover sliver goes above the text, not below it,
     so the gap between the last line and the page number stays the same in portrait and landscape */
  const lineH=parseFloat(getComputedStyle(flow).lineHeight)||0,H0=view.getBoundingClientRect().height;
  const spare=lineH>8?H0-Math.floor(H0/lineH+0.001)*lineH:0;
  root.style.setProperty('--lift',Math.max(0,spare-3).toFixed(2)+'px');
  view.scrollTop=0;W=view.clientWidth;H=view.clientHeight;
  const spread=isSpread();perView=spread?2:1;
  const gap=spread?Math.max(40,+S.margin*2):(+S.margin*3);
  const colw=spread?(W-gap)/2:W;
  root.style.setProperty('--gap',gap+'px');root.style.setProperty('--colw',colw+'px');root.style.setProperty('--colh',H+'px');
  flow.style.width=W+'px';step=colw+gap;
  const left=flow.getBoundingClientRect().left;
  const endX=($('#endmark')||flow.lastElementChild||flow).getBoundingClientRect().left-left;
  pages=Math.max(1,Math.floor((endX+1)/step)+1);
}
/* the exact spot from the last re-layout, reused until you turn a page: rounding it again on every window resize would creep backwards */
let spot={};
export function relayout(){
  if(!book)return;applyType();
  if(isPdf()){renderPdf();return}
  const wasScroll=lastScroll,sf=view.scrollTop/Math.max(1,view.scrollHeight-view.clientHeight),f=spot.book===book&&spot.ch===ch&&spot.page===page&&spot.pages===pages?spot.f:pages>perView?page/Math.max(1,pages-perView):0;
  renderChapter();
  requestAnimationFrame(()=>{layout();lastScroll=scrollish();
    if(scrollish()){const fr=wasScroll?sf:f;view.scrollTop=fr*Math.max(0,view.scrollHeight-view.clientHeight)}
    else{const fr=wasScroll?sf:f;goPage(Math.round(fr*Math.max(0,pages-perView)),true);spot={book,ch,page,pages,f:fr}}updateChrome()});
}
let lastScroll=false;
let rt;function relayoutSoon(){clearTimeout(rt);rt=setTimeout(relayout,140)}
/* page turns: one quick, smooth slide on every theme (no e-ink flash or ghosting) */
const TURN=280;let ghostT;
function setX(x,anim){curX=x;flow.style.transition=anim?`transform ${anim}ms cubic-bezier(.22,.9,.3,1)`:'none';flow.style.transform=`translate3d(${x}px,0,0)`}
function goPage(p,instant){const maxP=Math.max(0,pages-perView);p=Math.max(0,Math.min(maxP,p));if(perView===2)p-=p%2;page=p;
  if(scrollish()){view.scrollTop=p/Math.max(1,pages-1)*(view.scrollHeight-view.clientHeight);return}
  setX(-p*step,instant?0:TURN)}

/* ---------- e-paper page update ---------- */
function cloneAt(x,cls){const c=flow.cloneNode(true);c.removeAttribute('id');c.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));
  c.style.width=W+'px';c.style.transition='none';c.style.transform=`translate3d(${x}px,0,0)`;if(cls)c.classList.add(cls);ghosts.appendChild(c);return c}
/* a copy of just the page on screen (not the whole chapter): each visible paragraph piece is cloned
   into a clipped box at the same spot, shifted up by the part of it that sat on earlier pages */
function pageSnapshot(){
  const vr=view.getBoundingClientRect(),kids=flow.children,n=kids.length;if(!n)return null;
  const onOrAfter=el=>{const rs=el.getClientRects();return rs.length&&rs[rs.length-1].right>vr.left+1};
  let lo=0,hi=n-1;while(lo<hi){const m=(lo+hi)>>1;if(onOrAfter(kids[m]))hi=m;else lo=m+1}
  const g=document.createElement('div');g.className='flow ghost gpage';
  for(let i=lo;i<n&&i<lo+80;i++){const el=kids[i];if(el.id==='endmark')break;const rs=[...el.getClientRects()];if(!rs.length)continue;
    if(rs[0].left>=vr.right-1)break;
    let before=0;for(const r of rs){if(r.right<=vr.left+1){before+=r.height;continue}if(r.left>=vr.right-1)break;
      const box=document.createElement('section');box.className='gbox';
      box.style.cssText=`left:${r.left-vr.left}px;top:${r.top-vr.top}px;width:${r.width}px;height:${r.height}px`;
      const c=el.cloneNode(true);c.removeAttribute('id');c.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));
      c.style.cssText+=`;width:${r.width}px;margin:0;transform:translateY(${-before}px)`;box.appendChild(c);g.appendChild(box);before+=r.height}}
  return g.childElementCount?g:null;
}
async function inkTurn(np){
  const fx=S.fx,every=+S.refresh;partials++;
  const oldX=curX,newX=-np*step;
  if(fx!=='off'&&!reduced()&&every>0&&partials>=every){partials=0;busy=true;
    await fullFlash(()=>{ghosts.innerHTML='';setX(newX,0);page=np;updateChrome()});busy=false;return}
  page=np;
  if(fx==='off'||reduced()){setX(newX,0);updateChrome();return}
  busy=true;
  const trans=cloneAt(oldX,'mottle');trans.style.opacity='.6';
  setX(newX,0);flow.style.opacity='.45';updateChrome();
  await wait(70);trans.style.opacity='.14';flow.style.opacity='.85';
  await wait(80);trans.remove();flow.style.opacity='';
  cloneAt(oldX,'ghost');const gs=[...ghosts.querySelectorAll('.ghost')];while(gs.length>3)gs.shift().remove();
  const base=DEV[S.device].ghost*(fx==='full'?1:0.5);
  [...ghosts.querySelectorAll('.ghost')].reverse().forEach((e,i)=>e.style.opacity=(base*(1-i*0.3)).toFixed(3));
  busy=false;
}
async function turnTo(np){
  if(settling)return;
  const maxP=Math.max(0,pages-perView);
  if(np>maxP){if(ch<chCount-1)return chapterJump(ch+1,{});return}
  if(np<0){if(ch>0)return chapterJump(ch-1,{last:true});return}
  if(np===page){setX(-page*step,200);return}
  const inkFx=isInk()&&S.fx!=='off'&&!reduced();
  const snap=inkFx?pageSnapshot():null;
  page=np;setX(-np*step,TURN);updateChrome();
  /* e-ink ghosting: once the slide settles, a faint trace of the page you left stays behind */
  if(inkFx){clearTimeout(ghostT);ghostT=setTimeout(()=>{
    if(!snap)return;const g=snap;g.style.opacity='0';g.style.transition='opacity .25s ease-out';ghosts.appendChild(g);
    const gs=[...ghosts.querySelectorAll('.ghost')];while(gs.length>3)gs.shift().remove();
    const base=DEV[S.device].ghost*(S.fx==='full'?1:0.5);
    requestAnimationFrame(()=>[...ghosts.querySelectorAll('.ghost')].reverse().forEach((e,i)=>e.style.opacity=(base*(1-i*0.3)).toFixed(3)))},TURN)}
  else ghosts.innerHTML='';
  savePosSoon(true);
}
async function chapterJump(i,opts){
  went=true;
  partials=0;
  const go=async()=>{ghosts.innerHTML='';await loadChapter(i,opts)};
  if(isInk())await fullFlash(go);
  else if(document.startViewTransition&&!reduced())await document.startViewTransition(go).finished.catch(()=>{});
  else await go();
}
export function next(){if(isPdf())return pdfTurn(pdfPage+1);if(scrollish())return;turnTo(page+perView)}
export function prev(){if(isPdf())return pdfTurn(pdfPage-1);if(scrollish())return;turnTo(page-perView)}
export async function goFraction(f,quiet){
  if(isPdf())return pdfTurn(Math.max(1,Math.round(f*(pdfPages-1))+1));
  const target=f*total;let i=0;while(i<chCount-1&&cum[i+1]<=target)i++;
  const fr=(target-cum[i])/sizes[i];
  if(i===ch){goPage(Math.round(fr*Math.max(0,pages-perView)),true);updateChrome();savePosSoon(true)}
  else if(quiet){went=true;partials=0;ghosts.innerHTML='';await loadChapter(i,{frac:fr})}   // m-gram: no flash or fade, the page is hidden
  else await chapterJump(i,{frac:fr});
}
const toEl=el=>{if(isFeed())view.scrollTop+=el.getBoundingClientRect().top-view.getBoundingClientRect().top-8;else goPage(pageOf(el),true)};
export async function goTo(i,anchor){if(i===ch&&anchor){const el=flow.querySelector('#'+CSS.escape(`c${i}-${anchor}`));if(el){toEl(el);updateChrome();savePosSoon(true);return}}
  await chapterJump(i,{anchor})}

/* ---------- PDF pages ---------- */
async function renderPdf(){
  if(!pdf)return;const my=++pdfRender;
  const pg=await pdf.getPage(pdfPage);if(my!==pdfRender)return;
  const vp1=pg.getViewport({scale:1});const bw=view.clientWidth,bh=view.clientHeight;
  const wide=S.pdfFit==='width';pdfBox.classList.toggle('wide',wide);
  const k=wide?bw/vp1.width:Math.min(bw/vp1.width,bh/vp1.height);
  const dpr=Math.min(3,window.devicePixelRatio||1);const vp=pg.getViewport({scale:k*dpr});
  const off=document.createElement('canvas');off.width=Math.round(vp.width);off.height=Math.round(vp.height);
  const g=off.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,off.width,off.height);
  await pg.render({canvasContext:g,viewport:vp}).promise;if(my!==pdfRender)return;
  if(isInk())inkPdf(g,off.width,off.height);
  else if(S.theme!=='paper')tintPdf(g,off.width,off.height);
  pdfC.width=off.width;pdfC.height=off.height;pdfC.style.width=off.width/dpr+'px';pdfC.style.height=off.height/dpr+'px';
  pdfC.getContext('2d').drawImage(off,0,0);pdfBox.scrollTop=0;
}
const rgb=v=>{const h=getComputedStyle(root).getPropertyValue(v).trim();const n=parseInt(h.slice(1),16);return [n>>16&255,n>>8&255,n&255]};
/* a PDF on e-paper: 16 grey levels between the panel's ink and paper, ordered dithering for pictures */
function inkPdf(g,w,h){const im=g.getImageData(0,0,w,h),d=im.data,P=rgb('--bg'),K=rgb('--ink');
  const bay=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;let L=(d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722)/255;
    L=Math.min(1,Math.max(0,L+(bay[(y&3)*4+(x&3)]/16-.47)/15));const q=Math.round(L*15)/15;
    d[i]=K[0]+(P[0]-K[0])*q;d[i+1]=K[1]+(P[1]-K[1])*q;d[i+2]=K[2]+(P[2]-K[2])*q}
  g.putImageData(im,0,0)}
function tintPdf(g,w,h){const im=g.getImageData(0,0,w,h),d=im.data,P=rgb('--bg'),K=rgb('--ink');
  for(let i=0;i<d.length;i+=4){const L=(d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722)/255;const sat=Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2]);
    if(sat>40&&S.theme==='sepia')continue;d[i]=K[0]+(P[0]-K[0])*L;d[i+1]=K[1]+(P[1]-K[1])*L;d[i+2]=K[2]+(P[2]-K[2])*L}
  g.putImageData(im,0,0)}
async function pdfTurn(n){
  n=Math.max(1,Math.min(pdfPages,n));if(n===pdfPage)return;
  /* real e-readers flash on every PDF page; that keeps pictures clean */
  const go=async()=>{pdfPage=n;await renderPdf();updateChrome()};
  if(isInk())await fullFlash(go);else await go();
  savePosSoon(true);
}

/* ---------- reading progress ---------- */
const fmtMin=m=>m<1?'less than a minute':m<60?`${Math.round(m)} min`:`${Math.floor(m/60)} hr ${Math.round(m%60)} min`;
function stats(){
  if(isPdf())return {f:pdfPages>1?(pdfPage-1)/(pdfPages-1):1,cur:pdfPage,of:pdfPages,chLeft:0,bookLeft:0};
  let pf;
  if(scrollish()){pf=view.scrollTop/Math.max(1,view.scrollHeight-view.clientHeight)}
  else pf=pages<=perView?1:(page+perView)/pages;
  pf=Math.min(1,pf);
  const done=cum[ch]+sizes[ch]*pf;
  const cpm=5.6*250;
  return {f:done/total,cur:scrollish()?Math.round(pf*Math.max(1,pages-1))+1:page+1,of:pages,
    chLeft:sizes[ch]*(1-pf)/cpm,bookLeft:(total-done)/cpm};
}
/* the tiny header row in the top margin (no clock, no footer); the m-reader menu listens for mr:chrome */
export function updateChrome(){
  if(!book)return;
  const s=stats(),el={hl:$('#hl'),hc:$('#hc'),hr:$('#hr')};
  for(const e of Object.values(el))e.textContent='';
  if(isPdf()){el.hl.textContent=book.title;el.hr.textContent=`P. ${s.cur} / ${s.of}`}
  else if(S.chrome==='kobo'){el.hl.textContent=chapterLabel();el.hr.textContent=fmtMin(s.chLeft)+' left in chapter'}
  else if(S.chrome==='book')el.hc.textContent=book.title;
  else{el.hl.textContent=book.title;el.hr.textContent='CH '+String(chapterNo()).padStart(2,'0')}
  document.dispatchEvent(new CustomEvent('mr:chrome'));
}
const tocList=()=>src?.toc?.length?src.toc:[...Array(chCount)].map((_,i)=>({label:`Section ${i+1}`,ch:i,anchor:''}));
function chapterNo(){const t=tocList();let n=0;t.forEach((x,i)=>{if(x.ch<=ch)n=i});return n+1}
/* what the m-reader menu shows */
export function info(){if(!book)return null;
  return {...stats(),ch,chCount,cum,total,title:book.title,pdf:isPdf(),label:chapterLabel(),chNo:chapterNo(),chN:isPdf()?1:tocList().length,marked:!!findMark()}}
function chapterLabel(i=ch){if(!src)return '';let best=null;for(const t of src.toc||[])if(t.ch<=i)best=t;return best?.label||`Section ${i+1}`}
/* m-gram (js/mgram.js) builds its feed from any chapter's HTML */
export const chapterHTML=i=>chapterData(i).then(c=>c.html);
export const labelOf=i=>chapterLabel(i);
/* m-gram: turn to the page where this text starts (the match nearest the current page) */
export function goText(key){if(!book||isPdf()||!key)return;
  const re=new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/ /g,'\\s+'),'i'),vr=view.getBoundingClientRect();let best=null,bd=Infinity;
  for(const b of flow.querySelectorAll('p,h1,h2,h3,h4,li,blockquote,figcaption')){const m=re.exec(b.textContent);if(!m)continue;
    const r=rangeFor(b,m.index,m.index+1).getClientRects()[0];if(!r)continue;const d=scrollish()?Math.abs(r.top-vr.top):Math.abs(r.left-vr.left);if(d<bd){bd=d;best=r}}
  if(!best)return;if(scrollish())view.scrollTop+=best.top-vr.top-8;else goPage(Math.floor((best.left-flow.getBoundingClientRect().left+2)/step),true);
  updateChrome();savePosSoon(true)}

/* ---------- saving the reading spot ---------- */
/* went: you really moved (turned a page, jumped, scrolled). Opening a book or resizing the window is not moving, so it never
   counts as newer than reading done on another device (js/sync.js). hand: you touched the page since opening the book */
let went=false,hand=false,ready=null,settling=false;   // ready: the opening book's first page. settling: the book is still landing on its place, page turns wait
const settle=p=>p.finally(()=>{settling=false});
let st;function savePosSoon(real){if(real)went=true;clearTimeout(st);st=setTimeout(savePos,400)}
async function savePos(){
  if(!book)return;const s=stats();
  const frac=isPdf()?0:(scrollish()?view.scrollTop/Math.max(1,view.scrollHeight-view.clientHeight):pages>perView?page/(pages-perView):0);
  let excerpt=book.progress?.excerpt||'';if(!isPdf()){try{excerpt=pageText().slice(0,180)}catch(e){}}
  if(went){book.placeAt=Date.now();went=false}else book.placeAt??=(book.progress?.pct||0)>0?book.opened||0:0;
  book.progress={ch,frac,page:pdfPage,pct:s.f,excerpt};book.opened=Date.now();
  if(s.f>=0.995&&!book.finished)book.finished=true;
  try{await Books.put(book)}catch(e){}
}
export const flush=()=>went?savePos():null;
/* sync: go to the place reached on another device */
export async function jumpTo({progress:p,placeAt}){
  const b=book,set=()=>{b.progress=p;b.placeAt=placeAt;went=false};if(!b)return;
  if(!src&&!pdf)return set();   // still opening: it will open there
  await ready;if(book!==b||went)return;settling=true;
  if(isPdf()){pdfPage=Math.min(pdfPages,Math.max(1,p.page||1));await settle(renderPdf());updateChrome()}else await settle(loadChapter(Math.min(chCount-1,p.ch||0),{frac:p.frac||0}));
  if(book===b&&!went)set()}
export const position=()=>book?.progress;
/* Feed: a tap on a slide (after the double-tap wait) works like a tap on the Scroll layout */
function feedTap(e){if(ui.isMenuOpen()){ui.closeMenus();return}if(ui.dictOpen()){ui.closeDict();return}
  if(S.lookup==='tap'&&tryLookup(e.clientX,e.clientY))return;ui.toggleMenu(true)}
/* Feed: the bookmark on a post */
function feedMark(id,pf,text){book.marks=book.marks||[];const k='post:'+id,f=book.marks.find(m=>m.k===k);
  if(f)book.marks=book.marks.filter(m=>m!==f);else book.marks.push({ch,f:(cum[ch]+sizes[ch]*pf)/total,page:0,label:chapterLabel(),text:text.slice(0,90),at:Date.now(),k});
  Books.put(book);updateChrome();return !f}

/* ---------- bookmarks and contents ---------- */
function markKey(){const s=stats();return isPdf()?`p${pdfPage}`:`${ch}:${(s.f).toFixed(4)}`}
function findMark(){if(!book?.marks)return null;const s=stats();return book.marks.find(m=>isPdf()?m.page===pdfPage:(m.ch===ch&&Math.abs(m.f-s.f)<0.6/Math.max(1,pages)*sizes[ch]/total+1e-4))}
export function toggleMark(){
  if(!book)return;book.marks=book.marks||[];const f=findMark();
  if(f)book.marks=book.marks.filter(m=>m!==f);
  else{const s=stats();const txt=isPdf()?'':pageText().slice(0,90);book.marks.push({ch,f:s.f,page:pdfPage,label:chapterLabel(),text:txt,at:Date.now(),k:markKey()})}
  Books.put(book);updateChrome();return !f;
}
function pageText(){const r=view.getBoundingClientRect();const x=r.left+12,y=r.top+12;const cr=caretAt(x,y);if(!cr)return '';
  const p=cr.node.parentElement.closest('p,div,li,h1,h2,h3')||cr.node.parentElement;return p.textContent.trim()}
export function tocData(){
  if(isPdf()){const n=pdfPages;return {toc:[...Array(Math.min(n,400))].map((_,i)=>({label:`Page ${i+1}`,ch:i,anchor:'',pdf:true})),marks:book.marks||[],cur:pdfPage-1}}
  return {toc:src?.toc?.length?src.toc:[...Array(chCount)].map((_,i)=>({label:`Section ${i+1}`,ch:i,anchor:''})),marks:book?.marks||[],cur:ch,cum,total};
}
export async function openMark(m){if(isPdf())return pdfTurn(m.page);await goFraction(m.f)}
export async function openToc(t){if(t.pdf)return pdfTurn(t.ch+1);await goTo(t.ch,t.anchor)}

/* ---------- touch: tap zones, swipes, links, word lookup ---------- */
function caretAt(x,y){
  if(document.caretPositionFromPoint){const p=document.caretPositionFromPoint(x,y);if(p&&p.offsetNode?.nodeType===3)return {node:p.offsetNode,offset:p.offset}}
  if(document.caretRangeFromPoint){const r=document.caretRangeFromPoint(x,y);if(r&&r.startContainer.nodeType===3)return {node:r.startContainer,offset:r.startOffset}}
  return null;
}
/* find the whole word under a point. Safari gives no caret position inside text that can't be selected,
   so instead: find the paragraph under the finger, split it into words with Intl.Segmenter,
   and measure each word's box until one contains the point. Works across bionic <b> pieces too. */
function wordAt(x,y){
  const el=document.elementsFromPoint(x,y).find(n=>flow.contains(n));if(!el)return null;
  const block=el.closest('p,li,h1,h2,h3,h4,blockquote,td,figcaption,div')||el;if(!flow.contains(block))return null;
  const text=block.textContent;const seg=new Intl.Segmenter('en',{granularity:'word'});
  for(const s of seg.segment(text)){if(!s.isWordLike)continue;
    const range=rangeFor(block,s.index,s.index+s.segment.length);
    for(const r of range.getClientRects()){if(x>=r.left-2&&x<=r.right+2&&y>=r.top-3&&y<=r.bottom+3)return {word:s.segment,range,sentence:sentenceAround(text,s.index)}}}
  return null;
}
function rangeFor(el,a,b){const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let pos=0,n,r=document.createRange(),set=false;
  while((n=tw.nextNode())){const L=n.nodeValue.length;if(!set&&a<=pos+L){r.setStart(n,a-pos);set=true}if(set&&b<=pos+L){r.setEnd(n,b-pos);break}pos+=L}return r}
function sentenceAround(t,i){const a=Math.max(t.lastIndexOf('.',i),t.lastIndexOf('!',i),t.lastIndexOf('?',i))+1;let b=t.slice(i).search(/[.!?]/);b=b<0?t.length:i+b+1;return t.slice(a,b).trim()}

let sx=0,sy=0,st0=0,dx=0,drag=false,down=false,holdT=null,held=false;
function bindTouch(){
  const tz=$('#panel');
  /* scroll layout: press and hold a word for its definition */
  let sh=null,shx=0,shy=0;
  tz.addEventListener('pointerdown',e=>{if(!(scrollish()&&!isPdf()&&S.lookup==='hold'))return;shx=e.clientX;shy=e.clientY;clearTimeout(sh);sh=setTimeout(()=>{held=true;holdStart(shx,shy)},430)});
  tz.addEventListener('pointermove',e=>{if(selecting&&scrollish()){holdMove(e.clientX,e.clientY);return}if(sh&&Math.hypot(e.clientX-shx,e.clientY-shy)>8){clearTimeout(sh);sh=null}});
  ['pointerup','pointercancel'].forEach(t=>tz.addEventListener(t,()=>{clearTimeout(sh);sh=null;if(selecting&&scrollish())holdEnd()}));
  /* while picking words, the page must not scroll under the finger */
  document.addEventListener('touchmove',e=>{if(selecting&&e.cancelable)e.preventDefault()},{passive:false});
  tz.addEventListener('pointerdown',e=>{if(scrollish()&&!isPdf())return;if(e.target.closest('#fl'))return;down=true;sx=e.clientX;sy=e.clientY;st0=performance.now();dx=0;drag=false;held=false;
    try{tz.setPointerCapture(e.pointerId)}catch(_){}
    if(S.lookup==='hold'&&!isPdf()){clearTimeout(holdT);holdT=setTimeout(()=>{if(!drag&&down){held=true;holdStart(sx,sy)}},430)}});
  tz.addEventListener('pointermove',e=>{if(!down)return;if(selecting){holdMove(e.clientX,e.clientY);return}if(held)return;dx=e.clientX-sx;const dy=e.clientY-sy;
    if(!drag&&Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)){drag=true;clearTimeout(holdT)}
    if(drag&&!isPdf()){const maxP=Math.max(0,pages-perView);const edge=(page===0&&dx>0&&ch===0)||(page>=maxP&&dx<0&&ch===chCount-1);setX(-page*step+(edge?dx*0.3:dx),0)}});
  tz.addEventListener('pointerup',e=>{if(!down)return;down=false;clearTimeout(holdT);if(held){if(selecting)holdEnd();return}
    const dt=performance.now()-st0,v=dx/Math.max(1,dt);
    if(drag){if(dx<-W*0.16||v<-0.45)next();else if(dx>W*0.16||v>0.45)prev();else if(!isPdf())setX(-page*step,240);return}
    if(ui.isMenuOpen()){ui.closeMenus();return}
    if(ui.dictOpen()){ui.closeDict();return}
    const link=e.target.closest?.('a[data-href]');
    if(link&&src){const t=src.resolveHref(ch,link.dataset.href);if(t){goTo(t.ch,t.anchor);return}}
    const r=tz.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
    if(S.lookup==='tap'&&!isPdf()){
      if(x<0.2)return prev();if(x>0.8)return next();
      if(tryLookup(e.clientX,e.clientY))return;
      return ui.toggleMenu(true);
    }
    if(x<0.3)prev();else if(x>0.7)next();else ui.toggleMenu(true)});
  tz.addEventListener('pointercancel',()=>{down=false;clearTimeout(holdT);if(selecting){holdEnd();return}if(!isPdf())setX(-page*step,240)});
  $('#panel').addEventListener('click',e=>{if(scrollish()&&!isPdf()&&e.target.closest('#view')){
    if(held){held=false;return}
    if(S.lookup==='tap'&&tryLookup(e.clientX,e.clientY))return;ui.toggleMenu(!ui.isMenuOpen())}});
}
function tryLookup(x,y){
  const w=wordAt(x,y);if(!w)return false;
  paintSel(w.range);
  ui.showDict(w.word,w.range.getBoundingClientRect(),lookup(w.word));
  return true;
}
/* press and hold: the word lights up and its definition opens.
   keep holding and slide: the marker grows word by word, and letting go looks the phrase up on Wikipedia. */
let selecting=false,selA=null,selB=null,selRange=null;
function holdStart(x,y){
  const w=wordAt(x,y);if(!w)return;
  selecting=true;selA=selB=w;selRange=w.range;paintSel(w.range);
  ui.showDict(w.word,w.range.getBoundingClientRect(),lookup(w.word));
}
function holdMove(x,y){
  const w=wordAt(x,y-6);if(!w||sameWord(w,selB))return;
  selB=w;selRange=spanOf(selA,selB);paintSel(selRange);
  if(!sameWord(selA,selB))ui.closeDict(true);
}
function holdEnd(){
  selecting=false;if(!selRange)return;
  if(selA&&selB&&!sameWord(selA,selB)){
    const text=selRange.toString().replace(/\s+/g,' ').trim();
    ui.showWiki(text,selRange.getBoundingClientRect());
  }
}
const sameWord=(a,b)=>a&&b&&a.range.compareBoundaryPoints(Range.START_TO_START,b.range)===0;
function spanOf(a,b){
  const r=document.createRange(),first=a.range.compareBoundaryPoints(Range.START_TO_START,b.range)<=0;
  const s=first?a.range:b.range,e=first?b.range:a.range;
  r.setStart(s.startContainer,s.startOffset);r.setEnd(e.endContainer,e.endOffset);return r;
}
/* the marker: one band per line, merged from the range's boxes, drawn on a layer above the page */
function paintSel(range){
  const L=document.getElementById('selLayer');if(!L)return;
  const lines=[];
  for(const r of range.getClientRects()){
    if(r.width<1||r.height<1||r.right<0||r.left>innerWidth)continue;
    const mid=(r.top+r.bottom)/2,l=lines.find(q=>Math.abs(q.mid-mid)<q.h*0.45);
    if(l){l.left=Math.min(l.left,r.left);l.right=Math.max(l.right,r.right);l.top=Math.min(l.top,r.top);l.bottom=Math.max(l.bottom,r.bottom)}
    else lines.push({mid,h:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom});
  }
  const fresh=!L.childElementCount;
  L.innerHTML=lines.map((q,i)=>`<i style="left:${(q.left-3).toFixed(1)}px;top:${(q.top+q.h*0.08).toFixed(1)}px;width:${(q.right-q.left+6).toFixed(1)}px;height:${(q.h*0.86).toFixed(1)}px;--d:${i*40}ms"></i>`).join('');
  L.classList.toggle('grow',fresh);
}
export function clearHighlight(){selecting=false;selA=selB=selRange=null;const L=document.getElementById('selLayer');if(L)L.innerHTML='';try{CSS.highlights?.delete('lookup')}catch(e){}}

/* ---------- read aloud: sentences from the top of this page, and follow-along ---------- */
export function listenSentences(){
  if(!book||isPdf())return [];
  const seg=new Intl.Segmenter('en',{granularity:'sentence'}),out=[];
  const blocks=[...flow.querySelectorAll('p,h1,h2,h3,h4,li,blockquote,figcaption')].filter(b=>!b.querySelector('p,h1,h2,h3,h4,li,blockquote,figcaption'));
  for(const b of blocks){const t=b.textContent;
    /* a heading made of parts (<b>V</b><small>The Great Gatsby</small>) is read part by part, so "V" and the title don't run together */
    if(/^H\d$/.test(b.tagName)&&b.children.length>1){let o=0;for(const n of b.childNodes){const x=n.textContent,text=x.replace(/\s+/g,' ').trim();if(/[A-Za-z0-9]/.test(text))out.push({text,block:b,a:o,b:o+x.length});o+=x.length}continue}
    for(const s of seg.segment(t)){const text=s.segment.replace(/\s+/g,' ').trim();if(/[A-Za-z0-9]/.test(text))out.push({text,block:b,a:s.index,b:s.index+s.segment.length})}}
  const vr=view.getBoundingClientRect(),scroll=scrollish();
  const startsOnOrAfter=s=>{const r=rangeFor(s.block,s.a,s.b).getClientRects()[0];if(!r)return true;return scroll?r.top>=vr.top-2:r.left>=vr.left-2};
  let lo=0,hi=out.length;while(lo<hi){const m=(lo+hi)>>1;if(startsOnOrAfter(out[m]))hi=m;else lo=m+1}
  return out.slice(Math.min(lo,Math.max(0,out.length-1)));
}
/* light up the sentence being read; turn the page first if it sits on another page */
export async function focusSentence(s){
  const range=rangeFor(s.block,s.a,s.b),r=range.getClientRects()[0];if(!r)return;
  if(scrollish()){const vr=view.getBoundingClientRect();if(r.bottom>vr.bottom-20||r.top<vr.top)view.scrollTo({top:view.scrollTop+r.top-vr.top-vr.height*.3,behavior:'smooth'});await wait(350)}
  else{let p=Math.max(0,Math.floor((r.left-flow.getBoundingClientRect().left+2)/step));if(perView===2)p-=p%2;
    if(p!==page){page=p;setX(-p*step,TURN);updateChrome();savePosSoon(true);await wait(TURN+60)}}
  paintSel(rangeFor(s.block,s.a,s.b));
}
/* no flash or fade between chapters while reading aloud: the next chapter swaps in as fast as a page turn */
export async function listenNextChapter(){if(!book||isPdf()||ch>=chCount-1)return false;partials=0;ghosts.innerHTML='';await loadChapter(ch+1,{});return true}
/* the first sentences of the next chapter, so the voice can prepare them before the chapter changes */
export async function listenPeek(){if(!book||isPdf()||ch>=chCount-1)return [];
  const c=await chapterData(ch+1),d=new DOMParser().parseFromString(c.html,'text/html'),seg=new Intl.Segmenter('en',{granularity:'sentence'}),out=[];
  for(const b of d.body.querySelectorAll('p,h1,h2,h3,h4,li,blockquote,figcaption')){if(b.querySelector('p,h1,h2,h3,h4,li,blockquote,figcaption'))continue;
    for(const s of seg.segment(b.textContent)){const t=s.segment.replace(/\s+/g,' ').trim();if(/[A-Za-z0-9]/.test(t))out.push(t);if(out.length>=3)return out}}
  return out}
