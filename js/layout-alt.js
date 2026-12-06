/* Two extra library layouts, picked in Settings:
   Ridgeline: each book is a ridge whose outline is the real length of its chapters; the part you've read is filled.
   Index: no covers, only type. Each title is set to fill the line; weight = how far you've read, width = how long the book is. */

import {INKS} from './covers.js';
let X;
export function initAlt(ctx){X=ctx}

/* Booth layout: the backdrop is washed with the scheme colour that dominates the selected cover (the covers are printed in these inks) */
const WASH={brick:'#f3b79d',forest:'#bfd6c4',mustard:'#f1d58f',dark:'#d6c9ba'},tints=new Map();
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
export function dominant(img){
  if(tints.has(img.src))return tints.get(img.src);
  const c=document.createElement('canvas');c.width=24;c.height=36;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,24,36);
  const d=g.getImageData(0,0,24,36).data,t={paper:0,brick:0,forest:0,mustard:0,dark:0};
  for(let i=0;i<d.length;i+=4){let best='paper',bd=1e9;for(const k in t){const p=rgb(INKS[k]),e=(d[i]-p[0])**2+(d[i+1]-p[1])**2+(d[i+2]-p[2])**2;if(e<bd){bd=e;best=k}}t[best]++}
  let top=Object.keys(WASH).sort((a,b)=>t[b]-t[a])[0];if(t[top]<d.length/4*.15)top='paper';   /* paper and bare covers: no wash */
  tints.set(img.src,top);return top}
function tint(img){const go=()=>document.documentElement.style.setProperty('--booth-tint',WASH[dominant(img)]||'#ffffff');
  if(img.complete&&img.naturalWidth)go();else img.addEventListener('load',go,{once:true})}

/* lengths: words and per-chapter sizes, counted once in the background */
const words=b=>b.words||Math.max(8000,Math.round((b.size||400000)/(b.kind==='pdf'?40:11)));
const pages=b=>Math.max(1,Math.round(words(b)/250));
const minsLeft=b=>Math.max(1,Math.round((1-(b.progress?.pct||0))*words(b)/240));
const fmt=m=>m<60?`${m} min`:m<600?`${(m/60).toFixed(1).replace('.0','')} h`:`${Math.round(m/60)} h`;
const pct=b=>b.finished?100:Math.round((b.progress?.pct||0)*100);
const state=b=>b.finished?'done':(b.progress?.pct||0)>0.004?'reading':'new';

export async function measure(books){
  let changed=false;
  for(const b of books){if(b.chLens||b.hiddenCopy)continue;
    try{
      if(b.kind==='reflow'){const d=JSON.parse(await (await X.Files.get(b.id)).text());
        b.chLens=d.chapters.map(c=>(c.html.replace(/<[^>]+>/g,' ').match(/\S+/g)||[]).length);b.words=b.chLens.reduce((a,c)=>a+c,0)}
      else if(b.kind==='epub'){const src=await X.openEpub(await X.Files.get(b.id));b.chLens=src.sizes.slice();b.words=Math.round(src.sizes.reduce((a,c)=>a+c,0)/7.5);src.dispose()}
      else continue;
      await X.Books.put(b);changed=true;
    }catch(e){}
  }
  return changed;
}

function filtered(books){const f=X.S.altFilter||'all';return books.filter(b=>!b.hiddenCopy&&(f==='all'||state(b)===f))}
const current=books=>books.filter(b=>state(b)==='reading').sort((a,b)=>(b.opened||0)-(a.opened||0))[0];
const filterBar=(cls,labels)=>{const f=X.S.altFilter||'all';return `<nav class="${cls}" aria-label="Show">${[['all','All'],['reading','Reading'],['new','New'],['done','Done']].map(([k,l],i)=>`<button type="button" data-af="${k}" aria-pressed="${f===k}">${labels?labels[i]:''}${l}</button>`).join('')}</nav>`};

/* ---------------- Ridgeline ---------------- */
function ridge(b,i,W,base,amp,isNow){
  const L=0,R=W,n=Math.max(2,(b.chLens||[]).length||Math.min(30,Math.max(6,Math.round(pages(b)/25))));
  let vals=b.chLens&&b.chLens.length>1?b.chLens.slice():null;
  if(!vals){/* no chapter data (PDF): a gentle seeded line so it still reads as a book, not a chart error */
    let s=[...b.title].reduce((a,c)=>a*31+c.charCodeAt(0)|0,7);const r=()=>(s=(s*16807)%2147483647,(s&0x7fffffff)/2147483647);vals=Array.from({length:n},()=>.5+r()*.5)}
  /* very long books (Moby-Dick has 137 chapters) are grouped into 32 runs so the ridge stays readable */
  if(vals.length>32){const g=[];const per=vals.length/32;for(let k=0;k<32;k++){let t=0;for(let j=Math.floor(k*per);j<Math.floor((k+1)*per);j++)t+=vals[j];g.push(t)}vals=g}
  const mx=Math.max(...vals);const pts=vals.map(v=>v/mx);
  /* one point per chapter boundary, positioned by cumulative length so long chapters take more room */
  const tot=vals.reduce((a,c)=>a+c,0);let acc=0;const xs=[0];vals.forEach(v=>{acc+=v;xs.push(acc/tot)});
  const ys=pts.map(p=>base-(.18+p*.82)*amp);
  const P=[[L,ys[0]]];for(let k=0;k<vals.length;k++)P.push([L+(xs[k]+xs[k+1])/2*(R-L),ys[k]]);P.push([R,ys[ys.length-1]]);
  let d=`M${L} ${base} L${P[0][0]} ${P[0][1]}`;for(let k=1;k<P.length;k++){const [x0,y0]=P[k-1],[x1,y1]=P[k],mx2=(x0+x1)/2;d+=` C${mx2} ${y0}, ${mx2} ${y1}, ${x1} ${y1}`}d+=` L${R} ${base}`;
  const st=state(b),p=st==='done'?1:(b.progress?.pct||0),cut=L+(R-L)*p,id='rc'+i;
  const fill=st==='done'?'var(--rg-sage)':'var(--rg-clay)';
  let o=`<clipPath id="${id}"><rect x="0" y="0" width="${cut}" height="2000"/></clipPath><g class="rg-book" data-open="${b.id}">`;
  o+=`<rect x="0" y="${base-amp-6}" width="${W}" height="${amp+30}" fill="transparent"/>`;
  o+=`<path d="${d} Z" fill="var(--rg-paper)"/>`;
  if(p>0)o+=`<path d="${d} Z" fill="${fill}" clip-path="url(#${id})"/>`;
  o+=`<path d="${d}" fill="none" stroke="var(--rg-ink)" stroke-width="${isNow?1.6:1}"/>`;
  for(let k=1;k<xs.length-1;k++){const x=L+xs[k]*(R-L);o+=`<line x1="${x}" y1="${base}" x2="${x}" y2="${base+3}" stroke="var(--rg-ink)" stroke-width=".6"/>`}
  o+=`<line x1="${L}" y1="${base}" x2="${R}" y2="${base}" stroke="var(--rg-ink)" stroke-width=".8"/>`;
  o+=`<text x="${L}" y="${base+13}" class="rg-t">${X.esc(b.title.length>34?b.title.slice(0,33)+'…':b.title)}</text>`;
  o+=`<text x="${R}" y="${base+13}" text-anchor="end" class="rg-m">${X.esc((b.author||'').split(' ').pop().slice(0,14))}${b.chLens?`, ${b.chLens.length} ch`:''}, ${st==='done'?'done':pct(b)+'%'}</text>`;
  if(isNow&&p>0&&p<1){const k=Math.min(vals.length-1,Math.floor(p*vals.length)),py=ys[k];
    o+=`<line x1="${cut}" y1="${py-4}" x2="${cut}" y2="${base-amp-14}" stroke="var(--rg-ink)" stroke-width="1"/><circle cx="${cut}" cy="${py}" r="3.2" fill="var(--rg-ink)"/>`;
    const pg=Math.min(pages(b),Math.floor(p*pages(b))+1),bw=104,bx=Math.min(Math.max(cut-20,0),W-bw);
    o+=`<g class="rg-go" data-open="${b.id}"><rect x="${bx}" y="${base-amp-34}" width="${bw}" height="22" rx="11" fill="var(--rg-ink)"/><text x="${bx+bw/2}" y="${base-amp-19}" text-anchor="middle" class="rg-gt">Continue p. ${pg} →</text></g>`}
  return o+'</g>';
}
function renderRidge(books){
  const el=X.$('#alt');const all=books.filter(b=>!b.hiddenCopy),list=filtered(books),now=current(all);
  const W=Math.min(357,innerWidth-36);
  const order=now&&list.includes(now)?[now,...list.filter(b=>b!==now)]:list;
  let y=0;const ridges=order.map((b,i)=>{const isNow=b===now;const amp=isNow?62:46;y+=i===0?(isNow?amp+40:amp+8):amp+20;return ridge(b,i,W,y,amp,isNow)}).join('');
  const H=y+46;
  const ax=[0,1,2,3,4].map(k=>{const x=W*k/4;return `<line x1="${x}" y1="0" x2="${x}" y2="${H-24}" class="rg-grid"/><text x="${x}" y="${H-10}" text-anchor="${k===0?'start':k===4?'end':'middle'}" class="rg-m">${k*25}%</text>`}).join('');
  el.innerHTML=`<div class="rg-head"><div class="rg-fig">FIG. 1<br>words per chapter,<br>${all.length} volume${all.length>1?'s':''}</div>
    <div class="rg-side">${now?`<b>${pct(now)}%</b>through <i>${X.esc(now.title)}</i>.<br>p. ${Math.min(pages(now),Math.floor((now.progress?.pct||0)*pages(now))+1)} of ${pages(now)}, ${fmt(minsLeft(now))} left.<br>Tap a ridge to open it.`:`<b>${all.length}</b>book${all.length>1?'s':''} on the chart.<br>Tap a ridge to open it.`}</div></div>
    ${list.length?`<svg class="rg-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${ax}${ridges}</svg>`:`<p class="rg-none">Nothing here. Try another filter.</p>`}
    ${filterBar('rg-filt',['<i></i>','<i class="r"></i>','<i class="n"></i>','<i class="d"></i>'])}`;
}

/* ---------------- Index ---------------- */
function renderIndex(books){
  const el=X.$('#alt');const all=books.filter(b=>!b.hiddenCopy),list=filtered(books),now=current(all);
  const order=now&&list.includes(now)?[now,...list.filter(b=>b!==now).sort((a,b)=>pct(b)-pct(a)||(b.opened||b.added)-(a.opened||a.added))]:list;
  const maxW=Math.max(...all.map(words)),minW=Math.min(...all.map(words));
  el.innerHTML=`<div class="ix-mast">An index in ${all.length} entr${all.length>1?'ies':'y'}.<br>Weight = how far. Width = how long.</div>
    <div class="ix-list">${order.map((b,k)=>{const st=state(b);const wt=st==='done'?800:Math.round(160+(b.progress?.pct||0)*740);
      const wd=maxW===minW?90:Math.round(62+(words(b)-minW)/(maxW-minW)*63);
      const t=b.title.replace(/^the /i,'');
      return `<div class="ix-row${b===now?' now':''}${st==='done'?' done':''}" data-open="${b.id}" role="button" tabindex="0" aria-label="${X.esc(b.title)}, ${st==='done'?'finished':pct(b)+'%'}">
        <i class="hl"></i><span class="t" style="font-weight:${wt};font-stretch:${wd}%">${X.esc(t)}</span>
        <span class="n">№${k+1}<br>${st==='done'?'done':pct(b)+'%'}<br>${pages(b)}pp</span></div>
        ${b===now?`<div class="ix-note">↑ Reading now. p. ${Math.min(pages(b),Math.floor((b.progress?.pct||0)*pages(b))+1)} of ${pages(b)}, ${fmt(minsLeft(b))} left. <u data-open="${b.id}">Continue</u></div>`:''}`}).join('')||'<p class="ix-none">Nothing here. Try another filter.</p>'}</div>
    ${filterBar('ix-filt')}`;
  fit();
}
/* set every title to fill the measure exactly */
function fit(){
  const rows=X.$('#alt').querySelectorAll('.ix-row');if(!rows.length)return;
  const W=rows[0].clientWidth-46;
  rows.forEach(r=>{const t=r.querySelector('.t');t.style.fontSize='40px';const w=t.getBoundingClientRect().width;if(w)t.style.fontSize=Math.min(118,40*W/w)+'px'});
}
addEventListener('resize',()=>{if(X?.S.libLayout==='index')fit()});


/* the title, time left and progress bar under the focused book (Cozy and Shelf) */
function info(b,t,m,bar){const st=state(b);
  t.textContent=b.title;const pl=Math.max(1,Math.round((1-(b.progress?.pct||0))*pages(b)));
  m.textContent=st==='done'?'Finished':st==='new'?(b.author||'New'):X.S.czTime?`${fmt(minsLeft(b))} left`:`${pl} page${pl>1?'s':''} left`;m.classList.toggle('tap',st==='reading');bar.style.width=pct(b)+'%';bar.parentElement.style.visibility=st==='new'?'hidden':'visible'}

/* ---------------- Cozy: one big cover in the middle, neighbours leaning in ---------------- */
function renderCozy(books){
  const el=X.$('#alt'),open=X.S.libLayout==='open';   /* open: the info sits on a foreground panel */
  const all=books.filter(b=>!b.hiddenCopy),now=current(all);
  const list=filtered(books).sort((a,b)=>(b===now)-(a===now)||(b.opened||b.added)-(a.opened||a.added));
  el.innerHTML=list.length?`<div class="cz-rail">${list.map((b,i)=>`<div class="cz-s${i===0?' on':''}" data-open="${b.id}" data-i="${i}" role="button" tabindex="0" aria-label="${X.esc(b.title)}">${X.cover(b)}</div>`).join('')}</div>
    ${open?'<div class="op-fg">':''}<div class="cz-info" aria-live="polite"><div class="cz-t"></div><div class="cz-m"></div><div class="cz-bar"><i></i></div></div>${open?'</div>':''}`
    :`<p class="cz-none">Nothing here. Try another filter.</p>`;
  (open&&el.querySelector('.op-fg')||el).insertAdjacentHTML('beforeend',filterBar('cz-filt')+'<button type="button" class="cz-comm">Community shelf</button>');
  el.querySelector('.cz-comm').onclick=()=>X.comm();
  if(!list.length)return;
  const rail=el.querySelector('.cz-rail'),slides=[...rail.children],t=el.querySelector('.cz-t'),m=el.querySelector('.cz-m'),bar=el.querySelector('.cz-bar i');
  const show=i=>{const b=list.find(x=>x.id===slides[i].dataset.open);
    if(X.S.libLayout==='open'||X.S.libLayout==='cozy'){const im=slides[i].querySelector('img');if(im)tint(im)}
    info(b,t,m,bar)};
  m.onclick=()=>{if(!m.classList.contains('tap'))return;X.S.czTime=!X.S.czTime;X.save();show(cur)};
  let cur=-1,raf=0;
  const update=()=>{raf=0;const c=rail.scrollLeft+rail.clientWidth/2;let best=0,bd=1e9;
    slides.forEach((sl,i)=>{const w=sl.offsetWidth,d=(sl.offsetLeft+w/2-c)/w,a=Math.min(1,Math.abs(d));
      if(a<bd){bd=a;best=i}
      if(Math.abs(d)>2.6){if(sl._far)return;sl._far=1}else sl._far=0; /* off-screen slides are left alone */
      sl.style.transform=`translate3d(0,${(a*22).toFixed(1)}px,0) rotate(${(d*4).toFixed(2)}deg) scale(${(1-a*.18).toFixed(3)})`;sl.style.opacity=(1-a*.12).toFixed(3);sl.style.setProperty('--d',d.toFixed(3))});
    if(best!==cur){cur=best;slides.forEach((sl,i)=>sl.classList.toggle('on',i===best));show(best)}};
  rail.addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(update)},{passive:true});
  update();
}

/* ---------------- Colouring in: covers start grey and gain colour from the bottom as you read ---------------- */
function renderColour(books){
  const el=X.$('#alt'),all=books.filter(b=>!b.hiddenCopy),now=current(all);
  const list=filtered(books).sort((a,b)=>(b===now)-(a===now)||(b.opened||b.added)-(a.opened||a.added));
  const img=b=>X.cover(b).match(/<img[^>]*>/)[0];   /* just the picture: no spine or tilt, this layout is flat */
  el.innerHTML=(list.length?`<div class="co-grid">${list.map(b=>{const p=pct(b);return `<div class="co-c" data-open="${b.id}" role="button" tabindex="0" aria-label="${X.esc(b.title)}, ${state(b)==='done'?'finished':p+'% read'}"><div class="co-g">${img(b)}<div class="co-gr" style="--cut:${p}%">${img(b)}</div></div><div class="co-t"><b>${X.esc(b.title)}</b>${state(b)==="done"?"Finished":state(b)==="new"?"New":p+"% read"}</div></div>`}).join('')}</div>`:`<p class="cz-none">Nothing here. Try another filter.</p>`)
    +`<div class="co-foot">${filterBar('co-filt')}<button type="button" class="co-comm">Community shelf</button></div>`;
  el.querySelector('.co-comm').onclick=()=>X.comm();
}

/* ---------------- Shelf: a row of spines on a plank; the book you land on is pulled forward as a cover ---------------- */
const SPINES=['brick','forest','mustard','dark','paper'];
const hash=s=>{let h=2166136261;for(const c of s){h^=c.codePointAt(0);h=Math.imul(h,16777619)}return h>>>0};
let shelf3d=null;
function renderShelf(books){
  shelf3d?.dispose();shelf3d=null;
  const el=X.$('#alt'),all=books.filter(b=>!b.hiddenCopy),now=current(all);
  const list=filtered(books).sort((a,b)=>(b===now)-(a===now)||(b.opened||b.added)-(a.opened||a.added));
  el.innerHTML=(list.length?`<div class="sh-stage" tabindex="0" aria-label="Bookshelf: swipe sideways"><div class="sh-plank"></div>${list.map((b,i)=>{const h=hash(b.id||b.title),k=SPINES[h%5];
      return `<div class="sh-i" data-open="${b.id}" data-i="${i}" role="button" aria-label="${X.esc(b.title)}"><div class="sh-sp" style="background:${INKS[k]};color:${k==='paper'?INKS.dark:INKS.paper}"><b>${X.esc(b.title)}</b><i>${X.esc((b.author||'').split(' ').pop())}</i></div><div class="sh-cv">${X.cover(b)}</div></div>`}).join('')}</div>
    <div class="cz-info" aria-live="polite"><div class="cz-t"></div><div class="cz-m"></div><div class="cz-bar"><i></i></div></div>`:`<p class="cz-none">Nothing here. Try another filter.</p>`)
    +(list.length?'<div class="sh-act"><button type="button" class="sh-read">Read</button><button type="button" class="sh-inspect">Inspect in 3D</button></div>':'')+filterBar('cz-filt')+'<button type="button" class="cz-comm">Community shelf</button>';
  el.querySelector('.cz-comm').onclick=()=>X.comm();
  if(!list.length)return;
  const stage=el.querySelector('.sh-stage'),items=[...stage.querySelectorAll('.sh-i')],t=el.querySelector('.cz-t'),m=el.querySelector('.cz-m'),bar=el.querySelector('.cz-bar i');
  const init2D=()=>{
  const N=items.length,gap=3,sw=list.map(b=>34+hash(b.title)%9),shH=list.map(b=>.86+hash(b.id||b.title)%12/100);   /* spine widths and heights vary a little, like real books */
  const P=[];let acc=0;sw.forEach((w,i)=>{P[i]=acc;acc+=w+gap});
  let pos=0,cur=-1,cw,ch,SW;
  const size=()=>{SW=stage.clientWidth;cw=Math.min(SW*.56,230);ch=cw*1.5;stage.style.setProperty('--ch',ch+'px')};
  const place=()=>{
    pos=Math.max(0,Math.min(N-1,pos));const f=Math.min(N-2<0?0:N-2,Math.floor(pos)),u=pos-f,g=Math.min(f+1,N-1);
    const open=i=>i===f?(g===f?1:1-u):i===g?u:0,ex=i=>(cw-sw[i])*open(i),L=i=>P[i]+(i>f?ex(f):0)+(i>g&&g!==f?ex(g):0);
    const c=g===f?L(f)+(sw[f]+ex(f))/2:(L(f)+(sw[f]+ex(f))/2)*(1-u)+(L(g)+(sw[g]+ex(g))/2)*u;
    const best=Math.round(pos);
    items.forEach((it,i)=>{const o=open(i),x=L(i)-c+SW/2,w=sw[i]+ex(i);
      if(x>SW+10||x+w<-10){it.style.display='none';return}
      it.style.display='';it.style.width=w+'px';it.style.height=(ch*shH[i]+(ch-ch*shH[i])*o)+'px';it.style.transform=`translate3d(${x.toFixed(1)}px,0,0)`;
      it.style.setProperty('--o',o.toFixed(3));it.classList.toggle('on',i===best);it.tabIndex=i===best?0:-1});
    if(best!==cur){cur=best;info(list[best],t,m,bar)}};
  let raf=0;const go=(i,quick)=>{cancelAnimationFrame(raf);i=Math.max(0,Math.min(N-1,i));const from=pos,t0=performance.now();
    if(quick||matchMedia('(prefers-reduced-motion:reduce)').matches){pos=i;return place()}
    const step=n=>{const k=Math.min(1,(n-t0)/320);pos=from+(i-from)*(1-(1-k)**3);place();if(k<1)raf=requestAnimationFrame(step)};raf=requestAnimationFrame(step)};
  m.onclick=()=>{if(!m.classList.contains('tap'))return;X.S.czTime=!X.S.czTime;X.save();info(list[cur],t,m,bar)};
  el._go=go;
  /* drag: one book is about the distance of a cover-and-a-spine; a quick flick carries on */
  let d0=null,p0=0,moved=false,lx=0,lt=0,vel=0;const unit=()=>(cw+sw[0])/2;
  stage.addEventListener('pointerdown',e=>{cancelAnimationFrame(raf);d0=e.clientX;p0=pos;moved=false;lx=e.clientX;lt=e.timeStamp;vel=0});
  stage.addEventListener('pointermove',e=>{if(d0===null)return;const dx=e.clientX-d0;
    if(!moved&&Math.abs(dx)>8){moved=true;stage.setPointerCapture(e.pointerId);stage.dispatchEvent(new Event('pointercancel',{bubbles:true}))}   /* cancels the long-press menu */
    if(!moved)return;vel=(e.clientX-lx)/Math.max(1,e.timeStamp-lt);lx=e.clientX;lt=e.timeStamp;pos=p0-dx/unit();place()});
  const end=()=>{if(d0===null)return;d0=null;if(moved)go(Math.round(pos-vel*.6*(1000/unit())*.12))};
  stage.addEventListener('pointerup',end);stage.addEventListener('pointercancel',e=>{if(e.isTrusted)end()});
  stage.addEventListener('click',e=>{if(moved){e.stopPropagation();moved=false}},true);   /* a drag is not a tap */
  stage.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(Math.round(pos)+(e.key==='ArrowRight'?1:-1))}});
  stage.addEventListener('wheel',e=>{if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){e.preventDefault();go(Math.round(pos)+(e.deltaX>0?1:-1))}},{passive:false});
  new ResizeObserver(()=>{size();place()}).observe(stage);
  size();go(0,true);
  };
  const act=el.querySelector('.sh-inspect');
  import('./shelf3d.js').then(M=>{if(!stage.isConnected)return;
    shelf3d=M.mountShelf(stage,list.map(b=>({id:b.id,title:b.title,author:b.author,pages:pages(b)})),{img:i=>items[i].querySelector('img'),tint:dominant,
      cb:{active:i=>info(list[i],t,m,bar),mode:md=>{if(act)act.textContent=md==='browse'?'Inspect in 3D':'Back to shelf'},menu:i=>X.menu(list[i].id)}});
    stage.classList.add('sh3');
    el.querySelector('.sh-read').onclick=()=>X.open(list[shelf3d.shown].id);act.onclick=()=>shelf3d.toggle()
  }).catch(e=>{console.warn('3D shelf unavailable, using the flat shelf',e);if(stage.isConnected)init2D()});
}

export function renderAlt(books){
  const L=X.S.libLayout;if(L!=='shelf'){shelf3d?.dispose();shelf3d=null}
  if(['cozy','depth','open'].includes(L))renderCozy(books);else if(L==='shelf')renderShelf(books);else if(L==='colour')renderColour(books);else if(L==='ridge')renderRidge(books);else renderIndex(books);
  if(['cozy','depth','open','colour','shelf'].includes(L))X.paint(X.$('#alt'));
  X.$('#empty').hidden=books.some(b=>!b.hiddenCopy);
}
export function wireAlt(){
  const el=X.$('#alt');let lp=null,fired=false;
  el.addEventListener('pointerdown',e=>{const o=e.target.closest('[data-open]');if(!o)return;fired=false;lp=setTimeout(()=>{fired=true;X.menu(o.getAttribute('data-open'))},520)});
  ['pointerup','pointercancel','pointerleave'].forEach(t=>el.addEventListener(t,()=>clearTimeout(lp)));
  el.addEventListener('click',e=>{
    const sh=e.target.closest('.sh-i');if(sh&&!fired){if(sh.classList.contains('on'))X.open(sh.dataset.open);else el._go(+sh.dataset.i);return}
    const sl=e.target.closest('.cz-s');if(sl&&!sl.classList.contains('on')&&!fired){sl.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});return}
    const f=e.target.closest('[data-af]');if(f){X.S.altFilter=f.dataset.af;X.save();return X.rerender()}
    const o=e.target.closest('[data-open]');if(o&&!fired)X.open(o.getAttribute('data-open'));
  });
  if(document.fonts)document.fonts.ready.then(()=>{if(X.S.libLayout==='index')fit()});
}
