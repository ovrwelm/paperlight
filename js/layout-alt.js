/* Two extra library layouts, picked in Settings:
   Ridgeline: each book is a ridge whose outline is the real length of its chapters; the part you've read is filled.
   Index: no covers, only type. Each title is set to fill the line; weight = how far you've read, width = how long the book is. */

let X;
export function initAlt(ctx){X=ctx}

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
  const name=X.S.name?X.possessive(X.S.name):'Your';
  el.innerHTML=`<div class="rg-head"><div class="rg-fig">FIG. 1<br>words per chapter,<br>${all.length} volume${all.length>1?'s':''}</div>
    <h1><span>${X.esc(name)}</span><span class="o">Library</span></h1>
    <div class="rg-side">${now?`<b>${pct(now)}%</b>through <i>${X.esc(now.title)}</i>.<br>p. ${Math.min(pages(now),Math.floor((now.progress?.pct||0)*pages(now))+1)} of ${pages(now)}, ${fmt(minsLeft(now))} left.<br>Tap a ridge to open it.`:`<b>${all.length}</b>book${all.length>1?'s':''} on the chart.<br>Tap a ridge to open it.`}</div></div>
    ${list.length?`<svg class="rg-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${ax}${ridges}</svg>`:`<p class="rg-none">Nothing here. Try another filter.</p>`}
    ${filterBar('rg-filt',['<i></i>','<i class="r"></i>','<i class="n"></i>','<i class="d"></i>'])}`;
}

/* ---------------- Index ---------------- */
function renderIndex(books){
  const el=X.$('#alt');const all=books.filter(b=>!b.hiddenCopy),list=filtered(books),now=current(all);
  const order=now&&list.includes(now)?[now,...list.filter(b=>b!==now).sort((a,b)=>pct(b)-pct(a)||(b.opened||b.added)-(a.opened||a.added))]:list;
  const maxW=Math.max(...all.map(words)),minW=Math.min(...all.map(words));
  const name=X.S.name?X.possessive(X.S.name):'Your';
  el.innerHTML=`<div class="ix-mast"><b>${X.esc(name.toUpperCase())} LIBRARY</b>An index in ${all.length} entr${all.length>1?'ies':'y'}.<br>Weight = how far. Width = how long.</div>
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
addEventListener('resize',()=>{if(X?.S.layout==='index')fit()});

export function renderAlt(books){
  if(X.S.layout==='ridge')renderRidge(books);else renderIndex(books);
  X.$('#empty').hidden=books.some(b=>!b.hiddenCopy);
}
export function wireAlt(){
  const el=X.$('#alt');let lp=null,fired=false;
  el.addEventListener('pointerdown',e=>{const o=e.target.closest('[data-open]');if(!o)return;fired=false;lp=setTimeout(()=>{fired=true;X.menu(o.getAttribute('data-open'))},520)});
  ['pointerup','pointercancel','pointerleave'].forEach(t=>el.addEventListener(t,()=>clearTimeout(lp)));
  el.addEventListener('click',e=>{
    const f=e.target.closest('[data-af]');if(f){X.S.altFilter=f.dataset.af;X.save();return X.rerender()}
    const o=e.target.closest('[data-open]');if(o&&!fired)X.open(o.getAttribute('data-open'));
  });
  if(document.fonts)document.fonts.ready.then(()=>{if(X.S.layout==='index')fit()});
}
