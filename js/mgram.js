/* m-gram: the book as an Instagram-style feed. Built from pitches/liked2.html (feed, Liked grid, Stories, back pill,
   avatar ring / hold / crop, day-night) and transition A of pitches/mgram.html (the page shrinks into the first post).
   Posts, likes, notes and the post bookmark come from feed.js; they are saved on the book (book.feed, book.marks). */
import * as R from './reader.js';
import {Books} from './store.js';
import {esc} from './look.js';
import {feedHTML,wireFeed,buildPosts} from './feed.js';
import {tick} from './mr-read.js';

const $=s=>document.querySelector(s),B=document.body;
const HP='<path d="M20.8 5a5.2 5.2 0 0 0-7.4 0L12 6.4 10.6 5a5.2 5.2 0 0 0-7.4 7.4l1.4 1.4L12 21.2l7.4-7.4 1.4-1.4a5.2 5.2 0 0 0 0-7.4z"/>';
const HF=`<svg viewBox="0 0 24 24" class="mg-hf">${HP}</svg>`;
let H={},root,col,scr,flow,book=null,mch=0,slides=[],firsts=[],shown=false,busy=false;
let entry=null,spot=null,home=null,landed=null,startProg=null,dirty=false,themeWas='';

/* one design unit: the pitch phone is 360 wide */
const U=()=>Math.min(innerWidth,480)/360;
const setU=()=>root.style.setProperty('--u',U().toFixed(4)+'px');

function build(){
  root=document.createElement('div');root.id='mg';root.className='mg';root.hidden=true;
  root.innerHTML=`<div class="mg-col">
   <div class="mg-bar"><span class="mg-bk" data-mg="back" role="button" aria-label="Back to the page">‹</span><b class="mg-ttl" data-mg="dd" role="button">m-gram<i><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></i></b><span class="mg-hb" data-mg="lk" role="button" aria-label="Liked posts"><svg viewBox="0 0 24 24">${HP}</svg></span></div>
   <div class="mg-scr"><div class="mg-flow"></div></div>
   <div class="mg-dd"><div class="mg-dr" data-mg="night" role="switch"><span><b>Night mode</b><em>Only changes m-gram. Your book keeps its own look.</em></span><span class="mg-sw"><i></i></span></div></div>
   <div class="mg-pill" data-mg="home" role="button"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg><span></span></div>
   <div class="mg-lkv"><div class="mg-bar mg-lkb"><span class="mg-bk" data-mg="lkback" role="button" aria-label="Back to the feed">‹</span><b>Liked</b><span class="mg-lkc">${HF}<span></span></span></div><div class="mg-lkin"></div></div>
   <div class="mg-sx"><div class="mg-sto"><div class="mg-lpg"></div><span class="mg-sxc" data-mg="sx" role="button" aria-label="Close">✕</span><div class="mg-lsc"><span class="mg-lch"></span><q class="mg-lq"></q><span class="mg-lag"></span></div>
     <div class="mg-lsb"><span class="mg-lgo" data-mg="go" role="button">Go to post</span><span class="mg-lht" data-mg="slike" role="button" aria-label="Like">${HF}</span></div><div class="mg-tap l" data-mg="sprev"></div><div class="mg-tap r" data-mg="snext"></div></div></div>
   <div class="mg-avp"><label class="mg-avb"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="15" rx="3"/><circle cx="12" cy="12.5" r="3.6"/><path d="M8.5 5l1.4-2h4.2l1.4 2"/></svg>Upload photo<input type="file" accept="image/*" hidden></label><span class="mg-avb mg-avr" data-mg="avr" role="button"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/></svg>Remove photo</span></div>
   <div class="mg-crp"><div class="mg-crt"><span data-mg="cc" role="button">Cancel</span><span data-mg="cd" role="button">Done</span></div><div class="mg-cra"><img alt=""><i class="mg-crm"></i></div>
     <div class="mg-crs"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/></svg><input type="range" class="mg-crz" min="1" max="4" step=".01" value="1" aria-label="Zoom"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg></div></div>
  </div>`;
  $('#read').appendChild(root);
  col=root.firstElementChild;scr=root.querySelector('.mg-scr');flow=root.querySelector('.mg-flow');
}

/* ---------- the feed ---------- */
const norm=t=>t.replace(/\s+/g,' ').trim().toLowerCase();
async function render(i){
  mch=i;const html=await R.chapterHTML(i),I=R.info();
  const posts=buildPosts(html);slides=posts.map(p=>p.map(s=>norm(s.parts.map(x=>x.t).join(' '))));firsts=posts.map(p=>p.map(s=>norm(s.parts[0]?.t||'').slice(0,40)));
  flow.innerHTML=feedHTML(html,{book,ch:i,chCount:I.chCount,label:R.labelOf(i)});
  /* a heading made of parts (<b>II</b><small>The Great Gatsby</small>) keeps its parts on separate lines */
  const heads=new Map();for(const h of new DOMParser().parseFromString(html,'text/html').querySelectorAll('h1,h2,h3,h4')){const ps=[...h.childNodes].map(n=>n.textContent.replace(/\s+/g,' ').trim()).filter(Boolean);if(ps.length>1)heads.set(h.textContent.replace(/\s+/g,' ').trim(),ps)}
  for(const h of flow.querySelectorAll('.fp-hd')){const ps=heads.get(h.textContent);if(ps)h.innerHTML=ps.map(esc).join('<br>')}
  for(const h of flow.querySelectorAll('.fp-hdr')){const a=h.querySelector('.fp-av');a.removeAttribute('style');a.setAttribute('aria-label','Book photo');h.insertAdjacentHTML('beforeend','<i class="mg-more" aria-hidden="true">···</i>')}
  fitSlides();
}
/* the text has one fixed size; the rare slide that would still spill over gets a little smaller */
function fitSlides(){for(const s of flow.querySelectorAll('.fp-s')){const t=s.firstElementChild;t.style.fontSize='';
  const room=s.clientHeight-parseFloat(getComputedStyle(s).paddingTop)-10*U();let f=parseFloat(getComputedStyle(t).fontSize),n=0;
  while(t.offsetHeight>room&&n++<30){f-=.4;t.style.fontSize=f+'px'}}}
const postEls=()=>[...flow.querySelectorAll('.fpost')];
const topOf=el=>el.getBoundingClientRect().top-scr.getBoundingClientRect().top+scr.scrollTop;
/* the post at the top of the screen, and which of its slides is showing */
function cur(){const ps=postEls(),y=scr.scrollTop+60*U();let k=0;ps.forEach((p,n)=>{if(topOf(p)<=y)k=n});
  const sl=ps[k]?.querySelector('.fp-slides');return {ch:mch,post:k,slide:sl?Math.round(sl.scrollLeft/Math.max(1,sl.clientWidth)):0}}
/* the slide that holds the first sentence on the page; a short line ("Yes.") can match several, so take the one nearest the page's place */
function findEntry(){const s=R.listenSentences()[0],key=s?norm(s.text).slice(0,40):'',flat=slides.flat();
  const I=R.info(),pf=Math.max(0,(I.cur-1)/Math.max(1,I.of)),est=Math.min(flat.length-1,Math.floor(pf*flat.length));
  let n=-1;if(key)flat.forEach((t,k)=>{if(t.includes(key)&&(n<0||Math.abs(k-est)<Math.abs(n-est)))n=k});
  if(n<0)n=est;let p=0;while(n>=slides[p].length){n-=slides[p].length;p++}return {post:p,slide:n}}
function showSpot(p,slide,smooth){const el=postEls()[p];if(!el)return null;
  scr.scrollTo({top:topOf(el),behavior:smooth?'smooth':'instant'});
  const sl=el.querySelector('.fp-slides');if(sl&&slide)sl.scrollLeft=slide*sl.clientWidth;return el}
/* where a slide sits in the whole book (0-1), from the length of the text before it */
function fracOf(sp){const I=R.info(),all=slides.flat(),before=slides.slice(0,sp.post).flat().concat(slides[sp.post]?.slice(0,sp.slide)||[]);
  const len=a=>a.reduce((n,t)=>n+t.length+1,0),pf=len(before)/Math.max(1,len(all));
  return (I.cum[sp.ch]+(I.cum[sp.ch+1]-I.cum[sp.ch])*pf+1)/I.total}

/* ---------- open and close: transition A ---------- */
async function openMg(){
  if(busy||shown)return;const I=R.info();if(!I)return;if(I.pdf){H.toast?.('m-gram needs a book with text, not PDF pages');return}
  busy=true;book=R.currentBook();startProg={...book.progress};dirty=false;home=landed=null;
  root.classList.remove('lk','sto','crop','ddo');pill(false);paintLook();setU();
  root.style.opacity='0';root.hidden=false;
  ls('mgOpening','1');   // still here after a reload = this phone crashed opening m-gram
  await render(I.ch);const e=findEntry();entry={ch:I.ch,...e};spot={...entry};
  const el=showSpot(e.post,e.slide);
  B.classList.add('mg-on','mg-tr');themeWas=$('meta[name=theme-color]')?.content||'';themeColor();
  await play(true,el);root.style.opacity='';B.classList.remove('mg-tr');shown=true;busy=false;
  setTimeout(()=>ls('mgOpening',null),3000);
}
/* localStorage is written at once, so the note survives a crash (IndexedDB may not) */
function ls(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(_){}}
const simple=()=>{try{return !!localStorage.getItem('mgSimple')}catch(_){return false}};
async function closeMg(){
  if(busy||!shown)return;busy=true;closeLayers();
  if(home){if(home.ch!==mch)await render(home.ch);scr.scrollTop=home.top;spot=home.spot;pill(false);home=landed=null}
  else spot=cur();
  const moved=spot.ch!==entry.ch||spot.post!==entry.post||spot.slide!==entry.slide;
  if(moved){await R.goFraction(fracOf(spot),true);R.goText(firsts[spot.post]?.[spot.slide])}
  else if(dirty){book.progress=startProg;Books.put(book)}
  const el=postEls()[spot.post];
  if(el&&Math.abs(topOf(el)-scr.scrollTop)>2){scr.scrollTo({top:topOf(el),behavior:'smooth'});await new Promise(r=>setTimeout(r,320))}
  B.classList.add('mg-tr');await play(false,el);
  root.hidden=true;B.classList.remove('mg-on','mg-tr');const m=$('meta[name=theme-color]');if(m&&themeWas)m.content=themeWas;
  shown=false;busy=false;
}
/* the pitch's steps, played forward (page -> feed) or exactly backwards. Sizes come from the live page and post. */
async function play(fwd,el){
  if(simple()){tick();return}   // a phone that crashed in the transition opens and closes m-gram at once
  const pan=$('#panel'),P=pan.getBoundingClientRect(),V=$('#view').getBoundingClientRect(),u=U();
  const media=el?.querySelector('.fp-media'),S=media?media.getBoundingClientRect():{left:0,top:scr.getBoundingClientRect().top,width:360*u,height:360*u};
  const px=35*u,pt=22*u,k=(S.width-2*px)/Math.max(1,V.width);
  const tx=S.left+px-P.left-k*(V.left-P.left),ty=S.top+pt-P.top-k*(V.top-P.top);
  const L=Math.max(0,V.left-P.left-px/k),T=Math.max(0,V.top-P.top-pt/k),Rr=Math.max(0,P.width-L-S.width/k),Bb=Math.max(0,P.height-T-S.height/k);
  const steps=[{el:pan,d:650,at:0,k:[{zIndex:5,transformOrigin:'0 0',transform:'none',clipPath:'inset(0px 0px 0px 0px)'},{zIndex:5,transformOrigin:'0 0',transform:`translate(${tx}px,${ty}px) scale(${k})`,clipPath:`inset(${T}px ${Rr}px ${Bb}px ${L}px)`}]},
    {el:$('#hd'),d:220,at:0,k:[{opacity:1},{opacity:0}]},{el:pan,d:160,at:640,k:[{opacity:1},{opacity:0}],e:'linear'},
    {el:root,d:420,at:220,k:[{opacity:0},{opacity:1}]},{el:scr,d:520,at:220,k:[{transform:`translate3d(0,${26*u}px,0)`},{transform:'translate3d(0,0,0)'}],e:'cubic-bezier(.2,.8,.2,1)'},
    {el:media,d:160,at:640,k:[{opacity:0},{opacity:1}],e:'linear'}].filter(s=>s.el);
  tick();const Tt=Math.max(...steps.map(s=>s.at+s.d));
  const as=steps.map(s=>s.el.animate(s.k,{duration:s.d,delay:fwd?s.at:Tt-s.at-s.d,easing:s.e||'cubic-bezier(.6,0,.2,1)',fill:'both',direction:fwd?'normal':'reverse'}));
  window.mgAnims=as;   // lets a test pause the transition mid-way
  /* a page put in the background can stall animations: never wait much longer than the transition itself */
  await Promise.race([Promise.all(as.map(a=>a.finished.catch(()=>{}))),new Promise(r=>setTimeout(r,Tt+400))]);await new Promise(r=>setTimeout(r,40));as.forEach(a=>a.cancel());
}

/* ---------- look: night mode, avatar photo and ring ---------- */
function themeColor(){const m=$('meta[name=theme-color]');if(m)m.content=book?.mgNight?'#000000':'#ffffff'}
function paintLook(){root.classList.toggle('night',!!book.mgNight);
  if(book.avatar)root.style.setProperty('--pic',`url("${book.avatar}")`);else root.style.removeProperty('--pic');
  root.classList.toggle('pic',!!book.avatar);ring()}
const ring=()=>root.classList.toggle('ring',likes().length>0);

/* ---------- likes: Liked grid and Stories ---------- */
function likes(){return Object.entries(book?.feed?.likes||{}).map(([id,v])=>{const [c,i]=id.split('.').map(Number);return {id,ch:c,i,t:v.t||'',at:v.at||0}}).filter(l=>l.t).sort((a,b)=>a.ch-b.ch||a.i-b.i)}
function chNo(c){let n=0;(R.tocData().toc||[]).forEach((x,i)=>{if(x.ch<=c)n=i});return n+1}
/* the saved text is the post's first 140 letters: end it on a full sentence when there is one */
const quote=t=>{const m=t.match(/^.*[.!?][’”"]?(?=\s|$)/);return m&&m[0].length>40?m[0]:t.replace(/\s+\S*$/,'')+'…'};
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
function ago(at){const m=(Date.now()-at)/6e4;if(m<1)return 'Liked just now';if(m<60)return `Liked ${Math.round(m)} min ago`;const h=m/60;if(h<24)return `Liked ${Math.round(h)} h ago`;
  const d=h/24;if(d<2)return 'Liked yesterday';if(d<7)return `Liked ${Math.round(d)} days ago`;const w=Math.round(d/7);return w<5?`Liked ${plural(w,'week')} ago`:`Liked ${plural(Math.round(d/30),'month')} ago`}
let LK=[];
function paintLiked(){LK=likes();const chs=new Set(LK.map(l=>l.ch)).size;
  root.querySelector('.mg-lkc span').textContent=LK.length;
  root.querySelector('.mg-lkin').innerHTML=`<div class="mg-lgh"><span class="mg-lgi">${HF}</span><div><b>Liked posts</b><span>${plural(LK.length,'post')} · ${plural(chs,'chapter')}</span></div>${LK.length?`<span class="mg-lsbtn" data-mg="story" role="button"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>Stories</span>`:''}</div>
   <div class="mg-lgg">${LK.map((l,n)=>`<div data-post="${n}" role="button"><p>${esc(l.t)}</p><span>Ch ${chNo(l.ch)}</span></div>`).join('')}</div>`}
let si=0,sT=0,sLK=[];
function story(){sLK=likes();if(!sLK.length)return;root.querySelector('.mg-lpg').innerHTML=sLK.map(()=>'<i><u></u></i>').join('');
  root.querySelector('.mg-sx').classList.add('on');root.classList.add('sto');showStory(0)}
function showStory(n){si=(n+sLK.length)%sLK.length;const l=sLK[si],q=k=>root.querySelector('.mg-'+k);
  q('lch').textContent=`CHAPTER ${chNo(l.ch)} · POST ${l.i+1}`;q('lq').textContent=quote(l.t);q('lag').textContent=ago(l.at);
  q('lht').classList.toggle('off',!book.feed?.likes?.[l.id]);
  [...root.querySelectorAll('.mg-lpg i')].forEach((b,k)=>{b.className='';if(k<si)b.className='done';else if(k===si){void b.offsetWidth;b.className='now'}});
  clearTimeout(sT);sT=setTimeout(()=>{if(root.querySelector('.mg-sx.on'))showStory(si+1)},5000)}
function stopStory(){clearTimeout(sT);root.querySelector('.mg-sx').classList.remove('on');root.classList.remove('sto');root.querySelectorAll('.mg-lpg i').forEach(b=>b.className='')}
/* the heart in Stories: unlike (and like again) the passage on screen */
function storyLike(){const l=sLK[si],st=book.feed||(book.feed={likes:{},notes:{}}),on=!st.likes[l.id];
  if(on)st.likes[l.id]={t:l.t,at:l.at};else delete st.likes[l.id];Books.put(book);ring();
  root.querySelector('.mg-lht').classList.toggle('off',!on);
  const p=flow.querySelector(`.fpost[data-id="${l.id}"]`);if(p){const b=p.querySelector('.fp-like');b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);p.querySelector('.fp-lk').textContent=on?'Liked by you':'Be the first to like this'}}

/* ---------- jump to a liked post, and the pill back to your spot ---------- */
async function jump(l){closeLiked();stopStory();
  if(!home){const c=cur();home={ch:mch,top:scr.scrollTop,spot:c,label:`Back to your spot · Ch ${chNo(mch)}, post ${c.post+1}`}}
  const other=l.ch!==mch;if(other)await render(l.ch);
  const k=l.t.replace(/\s+/g,' ').slice(0,50),ps=postEls(),fi=ps.findIndex(p=>p.textContent.replace(/\s+/g,' ').includes(k));l={...l,i:fi<0?l.i:fi};
  const el=ps[l.i];if(!el)return;const top=topOf(el);scr.scrollTo({top,behavior:other?'instant':'smooth'});
  landed={ch:l.ch,post:l.i,top,reached:other};el.classList.remove('flsh');void el.offsetWidth;el.classList.add('flsh');
  root.querySelector('.mg-pill span').textContent=home.label;setTimeout(()=>{if(home)pill(true)},450)}
const pill=on=>root.querySelector('.mg-pill').classList.toggle('on',on);
async function goHome(){if(!home)return;const h=home;home=landed=null;pill(false);
  if(h.ch!==mch){await render(h.ch);scr.scrollTop=h.top}else scr.scrollTo({top:h.top,behavior:'smooth'});spot=h.spot}
/* reading on: past a few posts the pill goes and this becomes your spot (saved as you go) */
let scT=0;
function onScroll(){if(!shown)return;clearTimeout(scT);scT=setTimeout(()=>{const c=cur();
  if(landed&&!landed.reached&&Math.abs(scr.scrollTop-landed.top)<4)landed.reached=true;
  if(home&&landed?.reached&&(c.ch!==landed.ch||Math.abs(c.post-landed.post)>=3)){home=landed=null;pill(false)}
  if(home)return;if(c.ch===spot.ch&&c.post===spot.post&&c.slide===spot.slide)return;spot=c;
  const I=R.info(),f=fracOf(c),pf=(f*I.total-I.cum[c.ch])/(I.cum[c.ch+1]-I.cum[c.ch]);
  book.progress={...book.progress,ch:c.ch,frac:Math.max(0,Math.min(1,pf)),pct:f};dirty=true;Books.put(book)},180)}

/* ---------- layers ---------- */
const closeLiked=()=>root.classList.remove('lk');
function closeLayers(){closeLiked();stopStory();root.classList.remove('ddo','crop');root.querySelector('.mg-avp').classList.remove('on')}
function onTap(e){const t=e.target,a=t.closest('[data-mg]')?.dataset.mg;
  if(a!=='dd'&&a!=='night'&&!t.closest('.mg-dd'))root.classList.remove('ddo');
  if(t.closest('.fp-av'))return;
  if(!t.closest('.mg-avp'))root.querySelector('.mg-avp').classList.remove('on');
  const g=t.closest('.mg-lgg [data-post]');if(g){tick();jump(LK[+g.dataset.post]);return}
  if(!a)return;
  if(a==='back'){tick();closeMg()}
  else if(a==='dd'){tick();root.classList.toggle('ddo')}
  else if(a==='night'){tick();book.mgNight=!book.mgNight;Books.put(book);paintLook();themeColor()}
  else if(a==='lk'){tick();paintLiked();root.classList.add('lk')}
  else if(a==='lkback'){tick();closeLiked()}
  else if(a==='story'){tick();story()}
  else if(a==='sx'){tick();stopStory()}
  else if(a==='snext'){tick();showStory(si+1)}else if(a==='sprev'){tick();showStory(si-1)}
  else if(a==='go'){tick();jump(sLK[si])}
  else if(a==='slike'){tick();storyLike()}
  else if(a==='home'){tick();goHome()}
  else if(a==='avr'){tick();delete book.avatar;Books.put(book);paintLook();root.querySelector('.mg-avp').classList.remove('on')}
}

/* ---------- avatar: tap = Stories, press and hold = photo menu, then the circle crop ---------- */
function wireAvatar(){const avp=root.querySelector('.mg-avp'),crp=root.querySelector('.mg-crp'),img=crp.querySelector('img'),zs=crp.querySelector('.mg-crz'),fin=avp.querySelector('input');
  let hold=0,held=false,x0=0,y0=0;
  const menu=a=>{const c=col.getBoundingClientRect(),r=a.getBoundingClientRect();avp.style.left=(r.left-c.left)+'px';avp.style.top=(r.bottom-c.top+8*U())+'px';avp.classList.toggle('has',!!book.avatar);avp.classList.add('on')};
  const cancel=()=>{clearTimeout(hold);root.querySelectorAll('.fp-av.hold').forEach(v=>v.classList.remove('hold'))};
  root.addEventListener('pointerdown',e=>{const a=e.target.closest('.fp-av');if(!a)return;held=false;x0=e.clientX;y0=e.clientY;a.classList.add('hold');
    hold=setTimeout(()=>{held=true;a.classList.remove('hold');tick();try{navigator.vibrate&&navigator.vibrate(15)}catch(_){}menu(a)},500)},true);
  root.addEventListener('pointermove',e=>{if(hold&&Math.hypot(e.clientX-x0,e.clientY-y0)>10)cancel()},true);
  ['pointerup','pointercancel','pointerleave'].forEach(t=>root.addEventListener(t,cancel,true));
  root.addEventListener('contextmenu',e=>{if(e.target.closest('.fp-av'))e.preventDefault()},true);
  root.addEventListener('click',e=>{const a=e.target.closest('.fp-av');if(!a)return;e.stopPropagation();if(held){held=false;return}
    avp.classList.remove('on');if(likes().length){tick();story()}},true);
  fin.addEventListener('change',()=>{const f=fin.files[0];if(f){avp.classList.remove('on');load(URL.createObjectURL(f))}fin.value=''});
  /* the crop: drag, two-finger pinch or the slider zooms 1-4x */
  let x=0,y=0,z=1,b=1,nw=0,nh=0;const D=()=>264*U();
  const place=()=>{const d=D(),w=nw*b*z,h=nh*b*z;x=Math.max(-(w-d)/2,Math.min((w-d)/2,x));y=Math.max(-(h-d)/2,Math.min((h-d)/2,y));
    img.style.cssText=`width:${nw*b}px;height:${nh*b}px;transform:translate3d(calc(-50% + ${x}px),calc(-50% + ${y}px),0) scale(${z})`};
  function load(src){img.onload=()=>{nw=img.naturalWidth;nh=img.naturalHeight;b=D()/Math.min(nw,nh);x=y=0;z=1;zs.value=1;place();root.classList.add('crop')};img.src=src}
  zs.addEventListener('input',()=>{z=+zs.value;place()});
  const area=crp.querySelector('.mg-cra'),pts=new Map();let g0=null;
  const gest=()=>{const p=[...pts.values()];if(p.length>1)return {x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2,d:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)};return {x:p[0].x,y:p[0].y,d:0}};
  const start=()=>{if(!pts.size){g0=null;return}g0={...gest(),ox:x,oy:y,oz:z}};
  area.addEventListener('pointerdown',e=>{e.preventDefault();pts.set(e.pointerId,{x:e.clientX,y:e.clientY});try{area.setPointerCapture(e.pointerId)}catch(_){}start()});
  area.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId)||!g0)return;e.preventDefault();pts.set(e.pointerId,{x:e.clientX,y:e.clientY});const g=gest();
    if(g.d&&g0.d){z=Math.max(1,Math.min(4,g0.oz*g.d/g0.d));zs.value=z}x=g0.ox+g.x-g0.x;y=g0.oy+g.y-g0.y;place()});
  const up=e=>{pts.delete(e.pointerId);start()};area.addEventListener('pointerup',up);area.addEventListener('pointercancel',up);
  ['gesturestart','gesturechange','touchmove'].forEach(t=>area.addEventListener(t,e=>e.preventDefault(),{passive:false}));
  area.addEventListener('wheel',e=>{e.preventDefault();z=Math.max(1,Math.min(4,z-e.deltaY*.002));zs.value=z;place()},{passive:false});
  crp.addEventListener('click',e=>{const a=e.target.closest('[data-mg]')?.dataset.mg;e.stopPropagation();
    if(a==='cc'){tick();root.classList.remove('crop')}
    else if(a==='cd'){tick();const d=D(),c=document.createElement('canvas');c.width=c.height=240;const s=b*z,w=nw*s,h=nh*s,sx=((w-d)/2-x)/s,sy=((h-d)/2-y)/s;
      const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,240,240);g.drawImage(img,sx,sy,d/s,d/s,0,0,240,240);
      book.avatar=c.toDataURL('image/jpeg',.88);Books.put(book);paintLook();root.classList.remove('crop');if(img.src.startsWith('blob:'))URL.revokeObjectURL(img.src)}});
}

export function initMgram(hooks){H=hooks;build();setU();
  try{if(localStorage.getItem('mgOpening')){localStorage.removeItem('mgOpening');localStorage.setItem('mgSimple','1')}}catch(_){}
  const save=()=>{Books.put(book);ring()};
  wireFeed(flow,{book:()=>book,save,chapter:async d=>{tick();await render(mch+d);scr.scrollTop=0},tap:()=>{},
    mark:(id,pf,text)=>{const I=R.info(),c=mch,k='post:'+id;book.marks=book.marks||[];const f=book.marks.find(m=>m.k===k);
      if(f)book.marks=book.marks.filter(m=>m!==f);else book.marks.push({ch:c,f:(I.cum[c]+(I.cum[c+1]-I.cum[c])*pf)/I.total,page:0,label:R.labelOf(c),text:text.slice(0,90),at:Date.now(),k});
      Books.put(book);return !f},
    share:async(t,title)=>{const txt=`“${t}”\n— ${title}`;try{if(navigator.share)await navigator.share({text:txt});else{await navigator.clipboard.writeText(txt);H.toast?.('Copied to your clipboard')}}catch(e){}}});
  wireAvatar();
  root.addEventListener('click',onTap,true);
  scr.addEventListener('scroll',onScroll,{capture:true,passive:true});
  scr.addEventListener('pointerdown',()=>{if(landed)landed.reached=true});   // a finger on the feed stops the glide: reading starts here
  let lastW=innerWidth;addEventListener('resize',()=>{if(innerWidth===lastW)return;lastW=innerWidth;setU();if(shown)fitSlides()});
  addEventListener('keydown',e=>{if(e.key!=='Escape'||!shown)return;
    if(root.classList.contains('crop'))root.classList.remove('crop');else if(root.querySelector('.mg-sx.on'))stopStory();else if(root.classList.contains('lk'))closeLiked();else closeMg()});
  window.mrOpenMgram=openMg;
}
