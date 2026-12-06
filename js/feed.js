/* Paperlight Feed layout: a chapter becomes a feed of Instagram-style posts.
   Each post has three swipe-able slides of book text (instead of a picture), a header, like / note / share / bookmark buttons and a caption.
   Likes and notes are saved on the book, on this device. */
import {esc} from './look.js';

const WORDS=70,PER=3;   // about 70 words on a slide (a little more if a sentence would leave it half empty), three slides to a post
const wc=s=>(s.match(/\S+/g)||[]).length;
const SEG=()=>new Intl.Segmenter('en',{granularity:'sentence'});
const BLOCKS='p,h1,h2,h3,h4,li,blockquote,figcaption';

/* a very long sentence is cut at a comma, semicolon or dash so it still fits on a slide */
function chop(t){if(wc(t)<=WORDS+18)return [t];const out=[];let rest=t;
  while(wc(rest)>WORDS+18){const ws=rest.split(/(\s+)/);let n=0,cut=-1,len=0;
    for(let i=0;i<ws.length;i+=2){n++;len+=ws[i].length+(ws[i+1]||'').length;if(n>=WORDS*.5&&/[,;:—–]$/.test(ws[i])){cut=len;if(n>=WORDS*.8)break}if(n>=WORDS)break}
    if(cut<0){let k=0,l=0;for(let i=0;i<ws.length;i+=2){k++;l+=ws[i].length+(ws[i+1]||'').length;if(k>=WORDS){cut=l;break}}}
    out.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim()}
  if(rest)out.push(rest);return out}
/* chapter HTML -> posts. Text is cut only between sentences. */
export function buildPosts(html){
  const doc=new DOMParser().parseFromString(html,'text/html'),seg=SEG(),slides=[];
  let cur={w:0,parts:[],ids:[]},pending=[];const seen=new Set();
  const flush=()=>{if(cur.parts.length)slides.push(cur);cur={w:0,parts:[],ids:[]}};
  for(const el of doc.body.querySelectorAll('*')){
    if(el.id&&!seen.has(el.id)){pending.push(el.id);seen.add(el.id)}
    if(!el.matches(BLOCKS)||el.querySelector(BLOCKS))continue;
    for(const d of el.querySelectorAll('[id]'))if(!seen.has(d.id)){pending.push(d.id);seen.add(d.id)}
    const text=el.textContent.replace(/\s+/g,' ').trim();if(!/[A-Za-z0-9]/.test(text))continue;
    const head=/^H[1-4]$/.test(el.tagName),quote=el.tagName==='BLOCKQUOTE';
    cur.ids.push(...pending);pending=[];
    if(head){if(cur.w>WORDS*.45)flush();cur.parts.push({k:'h',t:text});cur.w+=wc(text)+12;continue}
    let frag=[],fw=0,first=true;
    const put=()=>{if(frag.length){cur.parts.push({k:quote?'q':'p',t:frag.join(' '),cont:!first});cur.w+=fw;first=false}frag=[];fw=0};
    for(const s of seg.segment(text)){const t=s.segment.trim();if(!t)continue;
      for(const piece of chop(t)){const w=wc(piece);
        const have=cur.w+fw;
        if(have+w>WORDS&&have>0&&!(have<WORDS*.7&&have+w<=WORDS*1.45)){put();flush()}
        frag.push(piece);fw+=w}}
    put();
  }
  flush();
  const posts=[];for(let i=0;i<slides.length;i+=PER)posts.push(slides.slice(i,i+PER));
  return posts;
}

const slideHTML=s=>`<section class="fp-s"><div class="fp-t">${s.ids.map(i=>`<i class="fp-a" id="${esc(i)}"></i>`).join('')}${s.parts.map(p=>p.k==='h'?`<h4 class="fp-hd">${esc(p.t)}</h4>`:p.k==='q'?`<blockquote class="${p.cont?'cont':''}">${esc(p.t)}</blockquote>`:`<p class="${p.cont?'cont':''}">${esc(p.t)}</p>`).join('')}</div></section>`;
const IC={heart:'<path d="M20.8 5a5.2 5.2 0 0 0-7.4 0L12 6.4 10.6 5a5.2 5.2 0 0 0-7.4 7.4l1.4 1.4L12 21.2l7.4-7.4 1.4-1.4a5.2 5.2 0 0 0 0-7.4z"/>',
  note:'<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.1A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/>',
  send:'<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>',mark:'<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>'};
const ic=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const avHTML=book=>book.avatar?`<span class="fp-av" role="button" tabindex="0" aria-label="Change picture"><img src="${book.avatar}" alt=""></span>`:`<span class="fp-av" role="button" tabindex="0" aria-label="Change picture" style="background:${hue(book.title)}">${esc([...book.title.replace(/^(the|a|an)\s+/i,'')][0]||'B').toUpperCase()}</span>`;
const COL=['#b8532f','#2f4a36','#c99a3a','#2a241b'];
const hue=s=>{let h=0;for(const c of s)h=(h*31+c.codePointAt(0))>>>0;return COL[h%COL.length]};

export function feedHTML(html,{book,ch,chCount,label}){
  const posts=buildPosts(html),st=book.feed||{},likes=st.likes||{},notes=st.notes||{},marks=book.marks||[];
  const n=posts.length,av=avHTML(book);
  const out=[ch>0?`<button class="fp-nav" data-fa="prev" type="button">Previous chapter</button>`:''];
  posts.forEach((sl,i)=>{
    const id=`${ch}.${i}`,liked=!!likes[id],nn=(notes[id]||[]).length,marked=marks.some(m=>m.k==='post:'+id);
    out.push(`<article class="fpost" data-id="${id}" data-i="${i}" data-n="${n}">
      <header class="fp-hdr">${av}<div class="fp-who"><b>${esc(book.title)}</b><span>${esc(label||('Section '+(ch+1)))}</span></div></header>
      <div class="fp-media"><div class="fp-slides">${sl.map(slideHTML).join('')}</div>${sl.length>1?`<span class="fp-n">1/${sl.length}</span>`:''}<span class="fp-big" aria-hidden="true">${ic('heart')}</span></div>
      <div class="fp-btns"><button class="fp-b fp-like${liked?' on':''}" data-fa="like" type="button" aria-label="Like" aria-pressed="${liked}">${ic('heart')}</button>
        <button class="fp-b" data-fa="note" type="button" aria-label="Notes">${ic('note')}</button>
        <button class="fp-b" data-fa="share" type="button" aria-label="Share">${ic('send')}</button>
        <span class="fp-dots">${sl.length>1?sl.map((_,k)=>`<i${k?'':' class="on"'}></i>`).join(''):''}</span>
        <button class="fp-b fp-mk${marked?' on':''}" data-fa="mark" type="button" aria-label="Bookmark" aria-pressed="${marked}">${ic('mark')}</button></div>
      <div class="fp-lk">${liked?'Liked by you':'Be the first to like this'}</div>
      <div class="fp-cap"><b>${esc(book.title)}</b> ${esc(label||'')} · post ${i+1} of ${n}</div>
      <button class="fp-vn" data-fa="note" type="button">${nn?`View ${nn} note${nn>1?'s':''}`:'Add a note…'}</button>
      <div class="fp-cm" hidden></div></article>`)});
  out.push(ch<chCount-1?`<button class="fp-nav" data-fa="next" type="button">Next chapter</button>`:`<p class="fp-end">The end</p>`);
  return out.join('');
}

/* change the book's picture: choose a photo, drag and zoom it inside a circle, save a 256px square */
function pickAvatar(book,done){
  const f=document.createElement('input');f.type='file';f.accept='image/*';
  f.onchange=()=>{const file=f.files[0];if(!file)return;const img=new Image();img.onload=()=>crop(img);img.src=URL.createObjectURL(file)};
  f.click();
  function crop(img){
    const Z=280,o=document.createElement('div');o.className='av-crop';
    o.innerHTML=`<div class="av-box"><div class="av-view"><canvas width="${Z}" height="${Z}"></canvas></div><input type="range" min="0" max="100" value="0" aria-label="Zoom"><div class="av-act"><button type="button" data-a="x">Cancel</button>${book.avatar?'<button type="button" data-a="r">Remove</button>':''}<button type="button" data-a="s">Save</button></div></div>`;
    document.body.append(o);
    const cv=o.querySelector('canvas'),g=cv.getContext('2d'),sl=o.querySelector('input');
    const min=Z/Math.min(img.width,img.height);let k=min,x=0,y=0;   // x,y = image centre offset from the middle
    const clamp=()=>{const mx=Math.max(0,(img.width*k-Z)/2),my=Math.max(0,(img.height*k-Z)/2);x=Math.max(-mx,Math.min(mx,x));y=Math.max(-my,Math.min(my,y))};
    const draw=(c=g,s=Z)=>{const r=s/Z;c.fillStyle='#000';c.fillRect(0,0,s,s);c.drawImage(img,(Z/2+x-img.width*k/2)*r,(Z/2+y-img.height*k/2)*r,img.width*k*r,img.height*k*r)};
    draw();
    sl.oninput=()=>{k=min*(1+sl.value/100*3);clamp();draw()};
    let p=null;cv.onpointerdown=e=>{p=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId)};
    cv.onpointermove=e=>{if(!p)return;x+=e.clientX-p[0];y+=e.clientY-p[1];p=[e.clientX,e.clientY];clamp();draw()};
    cv.onpointerup=cv.onpointercancel=()=>p=null;
    o.onclick=e=>{const a=e.target.dataset?.a;if(!a&&e.target!==o)return;
      if(a==='s'){const out=document.createElement('canvas');out.width=out.height=256;draw(out.getContext('2d'),256);book.avatar=out.toDataURL('image/jpeg',.85);done()}
      else if(a==='r'){delete book.avatar;done()}
      if(a||e.target===o){o.remove();URL.revokeObjectURL(img.src)}};
  }
}

/* buttons, double-tap to like, notes, and the dots under the slides */
export function wireFeed(flow,H){
  const post=el=>el.closest('.fpost'),book=()=>H.book();
  const state=()=>{const b=book();return b.feed||(b.feed={likes:{},notes:{}})};
  const text=p=>[...p.querySelectorAll('.fp-t')].map(t=>t.innerText.replace(/\n+/g,' ')).join(' ').trim();
  function like(p,on){const id=p.dataset.id,st=state(),btn=p.querySelector('.fp-like');
    const now=on??!st.likes[id];if(now)st.likes[id]={t:text(p).slice(0,140),at:Date.now()};else delete st.likes[id];
    btn.classList.toggle('on',now);btn.setAttribute('aria-pressed',now);p.querySelector('.fp-lk').textContent=now?'Liked by you':'Be the first to like this';H.save()}
  function notes(p){const id=p.dataset.id,box=p.querySelector('.fp-cm'),st=state(),list=st.notes[id]||[];
    box.hidden=!box.hidden;if(box.hidden)return;
    const draw=()=>{const l=st.notes[id]||[];box.innerHTML=l.map((n,i)=>`<div class="fp-note"><span><b>you</b> ${esc(n.t)}</span><button type="button" data-fa="del" data-k="${i}" aria-label="Delete note">×</button></div>`).join('')
      +`<form class="fp-form"><input type="text" placeholder="Add a note…" aria-label="Add a note" enterkeyhint="send"><button type="submit">Post</button></form>`;
      p.querySelector('.fp-vn').textContent=l.length?`View ${l.length} note${l.length>1?'s':''}`:'Add a note…'};
    draw();box._draw=draw;box.querySelector('input').focus({preventScroll:true})}
  flow.addEventListener('submit',e=>{const f=e.target.closest('.fp-form');if(!f)return;e.preventDefault();e.stopPropagation();
    const p=post(f),inp=f.querySelector('input'),t=inp.value.trim();if(!t)return;
    const st=state(),id=p.dataset.id;(st.notes[id]=st.notes[id]||[]).push({t,at:Date.now(),x:text(p).slice(0,100)});H.save();p.querySelector('.fp-cm')._draw();p.querySelector('.fp-cm input').focus({preventScroll:true})});
  let tapT=0,tapX=null;
  flow.addEventListener('click',e=>{
    const a=e.target.closest('[data-fa]');
    if(a){e.stopPropagation();const act=a.dataset.fa,p=post(a);
      if(act==='like')like(p);
      else if(act==='note')notes(p);
      else if(act==='del'){const st=state(),id=p.dataset.id;st.notes[id].splice(+a.dataset.k,1);H.save();p.querySelector('.fp-cm')._draw()}
      else if(act==='share')H.share(text(p),flow.closest('#read')&&book().title);
      else if(act==='mark'){const on=H.mark(p.dataset.id,(+p.dataset.i)/Math.max(1,+p.dataset.n),text(p));a.classList.toggle('on',on);a.setAttribute('aria-pressed',on)}
      else if(act==='prev')H.chapter(-1);else if(act==='next')H.chapter(1);
      return}
    if(e.target.closest('.fp-av')){e.stopPropagation();pickAvatar(book(),()=>{H.save();flow.querySelectorAll('.fp-av').forEach(x=>x.outerHTML=avHTML(book()))});return}
    if(e.target.closest('.fp-cm,.fp-form,.fp-hdr,.fp-btns,.fp-lk,.fp-cap,.fp-vn')){e.stopPropagation();return}
    const sl=e.target.closest('.fp-slides');
    if(sl){e.stopPropagation();const now=performance.now(),p=post(sl);
      if(tapX===sl&&now-tapT<300){clearTimeout(sl._t);tapX=null;like(p,true);const big=p.querySelector('.fp-big');big.classList.remove('pop');void big.offsetWidth;big.classList.add('pop');return}
      tapX=sl;tapT=now;const ev=e;clearTimeout(sl._t);sl._t=setTimeout(()=>{tapX=null;H.tap(ev)},300)}
  });
  /* the 1/3 counter and the dots follow the slide on screen */
  flow.addEventListener('scroll',e=>{const s=e.target;if(!s.classList?.contains('fp-slides'))return;
    const k=Math.round(s.scrollLeft/Math.max(1,s.clientWidth)),p=post(s);
    p.querySelectorAll('.fp-dots i').forEach((d,j)=>d.classList.toggle('on',j===k));const c=p.querySelector('.fp-n');if(c)c.textContent=`${k+1}/${s.children.length}`},true);
}
