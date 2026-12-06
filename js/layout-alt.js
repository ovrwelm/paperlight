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
  const show=i=>{const b=list.find(x=>x.id===slides[i].dataset.open),st=state(b);
    if(X.S.libLayout==='open'||X.S.libLayout==='cozy'){const im=slides[i].querySelector('img');if(im)tint(im)}
    t.textContent=b.title;const pl=Math.max(1,Math.round((1-(b.progress?.pct||0))*pages(b)));
    m.textContent=st==='done'?'Finished':st==='new'?(b.author||'New'):X.S.czTime?`${fmt(minsLeft(b))} left`:`${pl} page${pl>1?'s':''} left`;m.classList.toggle('tap',st==='reading');bar.style.width=pct(b)+'%';bar.parentElement.style.visibility=st==='new'?'hidden':'visible'};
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

export function renderAlt(books){
  const L=X.S.libLayout;
  if(['cozy','depth','open'].includes(L))renderCozy(books);else if(L==='colour')renderColour(books);else if(L==='ridge')renderRidge(books);else renderIndex(books);
  if(['cozy','depth','open','colour'].includes(L))X.paint(X.$('#alt'));
  X.$('#empty').hidden=books.some(b=>!b.hiddenCopy);
}
export function wireAlt(){
  const el=X.$('#alt');let lp=null,fired=false;
  el.addEventListener('pointerdown',e=>{const o=e.target.closest('[data-open]');if(!o)return;fired=false;lp=setTimeout(()=>{fired=true;X.menu(o.getAttribute('data-open'))},520)});
  ['pointerup','pointercancel','pointerleave'].forEach(t=>el.addEventListener(t,()=>clearTimeout(lp)));
  el.addEventListener('click',e=>{
    const sl=e.target.closest('.cz-s');if(sl&&!sl.classList.contains('on')&&!fired){sl.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});return}
    const f=e.target.closest('[data-af]');if(f){X.S.altFilter=f.dataset.af;X.save();return X.rerender()}
    const o=e.target.closest('[data-open]');if(o&&!fired)X.open(o.getAttribute('data-open'));
  });
  if(document.fonts)document.fonts.ready.then(()=>{if(X.S.libLayout==='index')fit()});
}
