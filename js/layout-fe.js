/* Fore-edge layout: the book you're reading stands up top in three-quarter view, its page edges
   painted to show how far you've read. Below, your other books sit in three piles (Reading, Next, Done)
   you can drag between, or on a "time left" ruler that answers "what can I finish in the time I have?". */

let X;
export function initFE(ctx){X=ctx}

const coverCache=new Map();
async function coverURL(b){
  const k=b.id+(b.cover?':a':':g');if(coverCache.has(k))return coverCache.get(k);
  const u=b.cover?URL.createObjectURL(b.cover):await X.coverFor({...b,cover:null});coverCache.set(k,u);return u;
}
export function forgetFE(id){for(const k of [...coverCache.keys()])if(k.startsWith(id+':'))coverCache.delete(k)}

/* which pile a book lives in */
export function pileOf(b){
  if(b.finished)return'done';
  if(b.pile==='next')return'next';
  if(b.pile==='reading'||(b.progress?.pct||0)>0.004)return'reading';
  return'next';
}
/* words → pages and minutes; EPUB and PDF lengths are estimated from file size until counted */
const words=b=>b.words||Math.max(8000,Math.round((b.size||400000)/(b.kind==='pdf'?40:11)));
const pages=b=>Math.max(1,Math.round(words(b)/250));
const minsLeft=b=>Math.max(1,Math.round((1-(b.progress?.pct||0))*words(b)/240));
const fmt=m=>m<60?`${m} min`:m<600?`${(m/60).toFixed(1).replace('.0','')} h`:`${Math.round(m/60)} h`;
const pct=b=>b.finished?100:Math.round((b.progress?.pct||0)*100);

let spread=null; /* which pile is spread open */

export function renderFE(books){
  const fe=X.$('#fe');const {S,esc}=X;
  const live=books.filter(b=>!b.hiddenCopy);
  const reading=live.filter(b=>pileOf(b)==='reading').sort((a,b)=>(b.opened||0)-(a.opened||0));
  const hero=reading[0]||live.filter(b=>pileOf(b)==='next').sort((a,b)=>(b.added||0)-(a.added||0))[0];
  const piles={reading:reading.filter(b=>b!==hero),next:live.filter(b=>pileOf(b)==='next'&&b!==hero),done:live.filter(b=>pileOf(b)==='done'&&b!==hero)};
  const n=live.length;
  const view=S.feView==='time'?'time':'piles';
  if(!n){fe.innerHTML='';X.$('#empty').hidden=false;return}
  X.$('#empty').hidden=true;

  /* hero */
  const p=hero?(hero.progress?.pct||0):0,pg=pages(hero),t=Math.round(12+Math.min(1,pg/700)*32),rp=Math.round(t*p);
  const chap=hero.kind==='pdf'?`page ${hero.progress?.page||1}`:`chapter ${(hero.progress?.ch||0)+1}`;
  const started=p>0.004;
  const heroHTML=`<div class="fe-hero" data-open="${hero.id}" role="button" tabindex="0" aria-label="${started?'Keep reading':'Start'} ${esc(hero.title)}">
    <div class="fe-book"><div class="fe-floor"></div><div class="fe-boards"></div>
      <div class="fe-block" style="--t:${t}px;--rp:${rp}px"><div class="fe-read"></div></div>
      <div class="fe-jacket"><img data-fe="${hero.id}" alt=""><i></i></div>
      ${started?`<i class="fe-ribbon" style="left:${158+rp}px"></i>`:''}</div>
    <div class="fe-num"><b>${Math.round(p*100)}<small>%</small></b>
      <p>${started?`p. ${Math.min(pg,Math.floor(p*pg)+1)} of ${pg}<br>${fmt(minsLeft(hero))} left<br>${chap}`:`${pg} pages<br>about ${fmt(minsLeft(hero))}<br>not started`}</p>
      <span class="fe-go">${started?'Keep reading':'Start reading'}</span></div>
    <div class="fe-legend"><span><i class="r"></i>pages read</span><span><i></i>pages to go</span></div></div>`;

  /* piles */
  const pileHTML=(key,name)=>{const list=piles[key];const top=list.slice(0,3);
    const sub=list.length?`${list.length} book${list.length>1?'s':''}`:key==='reading'&&hero&&started?'just the one up top':'nothing yet';
    return `<button class="fe-pile${spread===key?' on':''}" data-pile="${key}" type="button" aria-label="${name}, ${sub}">
      <span class="fe-stk">${top.length?top.map((b,k)=>`<span class="fe-c" data-id="${b.id}" style="transform:rotate(${[-6,4,-2][k]}deg) translate(${[-4,5,0][k]}px,${[2,-2,4][k]}px);z-index:${3-k}"><img data-fe="${b.id}" alt=""></span>`).reverse().join(''):`<span class="fe-dash">+</span>`}</span>
      <span class="fe-nm"><b>${name}</b><span>${sub}</span></span></button>`};
  const spreadHTML=spread?`<div class="fe-spread"><div class="fe-sh"><b>${{reading:'Reading',next:'Next',done:'Done'}[spread]}</b><button type="button" data-close aria-label="Close">×</button></div>
    <div class="fe-row">${piles[spread].map(b=>`<div class="fe-si" data-open="${b.id}" role="button" tabindex="0"><span class="fe-c"><img data-fe="${b.id}" alt=""></span><b>${esc(b.title)}</b><span>${spread==='done'?'finished':pct(b)?pct(b)+'%':'new'}, ${fmt(minsLeft(b))}</span></div>`).join('')||'<p class="fe-none">Nothing here yet. Drag a book onto this pile to move it.</p>'}</div></div>`:'';

  /* time ruler: evenly spaced ticks, each a step up in time */
  const TK=[0,30,60,180,360,900],TL=['0','30m','1h','3h','6h','15h'];
  const W=Math.min(357,innerWidth-36)-12,xOf=m=>{m=Math.min(m,900);let i=0;while(i<TK.length-2&&m>TK[i+1])i++;return 6+(i+(m-TK[i])/(TK[i+1]-TK[i]))/(TK.length-1)*W};
  const lim=S.feTime||180;
  const pins=[...piles.reading,...piles.next].sort((a,b)=>minsLeft(a)-minsLeft(b));
  const timeHTML=`<div class="fe-chips">${[[15,'15 min'],[60,'1 hr'],[180,'an evening'],[900,'weekend']].map(([m,l])=>`<button type="button" data-time="${m}" aria-pressed="${lim===m}">${l}</button>`).join('')}</div>
    <div class="fe-ruler"><div class="fe-win" style="width:${xOf(lim)}px"><span>finish in ${fmt(lim)}</span></div><div class="fe-axis"></div>
    ${TK.map((m,i)=>`<i class="fe-tk" style="left:${xOf(m)}px"></i><span class="fe-tl" style="left:${xOf(m)}px">${TL[i]}</span>`).join('')}
    ${pins.map((b,k)=>{const lift=k%2?0:20;return `<div class="fe-pin${minsLeft(b)>lim?' dim':''}" data-open="${b.id}" role="button" tabindex="0" style="left:${xOf(minsLeft(b))}px;top:${8+lift}px;--stem:${59-lift}px" aria-label="${esc(b.title)}, ${fmt(minsLeft(b))} left"><span class="fe-c"><img data-fe="${b.id}" alt=""></span><span class="fe-tag">${fmt(minsLeft(b))}</span></div>`}).join('')}
    ${hero&&started?`<i class="fe-dot" style="left:${xOf(minsLeft(hero))}px"></i>`:''}
    ${!pins.length?`<span class="fe-solo" style="left:${Math.min(xOf(minsLeft(hero))+10,W-150)}px">${esc(short(hero.title))} needs ${fmt(minsLeft(hero))}.<br>${minsLeft(hero)<=lim?'You have time to finish it.':'Add more books to plan around.'}</span>`:''}</div>`;

  fe.innerHTML=`<div class="fe-head"><h1><b>${esc(S.name?X.possessive(S.name):'Your')}</b><span>Library</span></h1><div class="fe-cnt">${n} book${n>1?'s':''}<br>${view==='time'?'by time':'3 piles'}</div></div>
    ${heroHTML}
    <div class="fe-meta"><span>tap the book to <b>${started?'keep reading':'start'}</b></span><span>${view==='time'?(hero&&started?`● ${esc(short(hero.title))}, ${fmt(minsLeft(hero))} to go`:''):'hold a book to drag it'}</span></div>
    <div class="fe-low"><div class="fe-lh"><b>${view==='time'?'How long have you got?':'Your piles'}</b>
      <span class="fe-seg" role="tablist"><button type="button" data-view="piles" aria-pressed="${view==='piles'}">Piles</button><button type="button" data-view="time" aria-pressed="${view==='time'}">Time</button></span></div>
      ${view==='time'?timeHTML:`<div class="fe-piles">${pileHTML('reading','Reading')}${pileHTML('next','Next')}${pileHTML('done','Done')}</div>${spreadHTML}`}</div>
    <nav class="fe-filt" aria-label="Show">${[['all','All'],['reading','Reading'],['next','New'],['done','Done']].map(([k,l])=>`<button type="button" data-f="${k}" aria-pressed="${(spread||'all')===k}">${l}</button>`).join('')}</nav>`;
  for(const img of fe.querySelectorAll('img[data-fe]')){const b=live.find(x=>x.id===img.dataset.fe);if(b)coverURL(b).then(u=>{img.onload=()=>img.classList.add('in');img.src=u})}
}
const short=t=>t.replace(/^the /i,'').split(/[:;,(]/)[0].slice(0,22);

/* taps, filters, view switch, and dragging books between piles */
export function wireFE(){
  const fe=X.$('#fe');
  fe.addEventListener('click',e=>{
    if(dragged){dragged=false;return}
    const v=e.target.closest('[data-view]');if(v){X.S.feView=v.dataset.view;X.save();spread=null;return X.rerender()}
    const tm=e.target.closest('[data-time]');if(tm){X.S.feTime=+tm.dataset.time;X.save();return X.rerender()}
    if(e.target.closest('[data-close]')){spread=null;return X.rerender()}
    const f=e.target.closest('.fe-filt [data-f]');if(f){spread=f.dataset.f==='all'?null:f.dataset.f;if(X.S.feView==='time'&&spread){X.S.feView='piles';X.save()}return X.rerender()}
    const pl=e.target.closest('[data-pile]');if(pl){spread=spread===pl.dataset.pile?null:pl.dataset.pile;return X.rerender()}
    const o=e.target.closest('[data-open]');if(o)X.open(o.dataset.open);
  });
  /* long-press a book (top of a pile, or in a spread) to pick it up; drop it on another pile */
  let timer=null,ghost=null,src=null,sx=0,sy=0;
  fe.addEventListener('pointerdown',e=>{
    const c=e.target.closest('.fe-pile .fe-c,.fe-si');if(!c)return;
    const id=c.dataset.id||c.dataset.open;sx=e.clientX;sy=e.clientY;
    timer=setTimeout(()=>{timer=null;src=id;const r=c.getBoundingClientRect();
      ghost=c.cloneNode(true);ghost.className='fe-ghost';ghost.style.cssText=`width:${Math.min(r.width,70)}px;left:${e.clientX-30}px;top:${e.clientY-45}px`;
      document.body.appendChild(ghost);navigator.vibrate?.(12);fe.classList.add('fe-dragging')},380)});
  addEventListener('pointermove',e=>{
    if(timer&&Math.hypot(e.clientX-sx,e.clientY-sy)>8){clearTimeout(timer);timer=null}
    if(!ghost)return;e.preventDefault();ghost.style.left=e.clientX-30+'px';ghost.style.top=e.clientY-45+'px';
    fe.querySelectorAll('.fe-pile').forEach(p=>{const r=p.getBoundingClientRect();p.classList.toggle('drop',e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom)})},{passive:false});
  addEventListener('pointerup',async e=>{
    clearTimeout(timer);timer=null;if(!ghost)return;
    const target=fe.querySelector('.fe-pile.drop')?.dataset.pile;ghost.remove();ghost=null;fe.classList.remove('fe-dragging');dragged=true;setTimeout(()=>dragged=false,50);
    if(!target||!src)return;const b=(await X.Books.get(src));if(!b)return;
    if(target==='done'){b.finished=true;b.pile='done'}
    else{b.finished=false;b.pile=target;if(target==='next'&&b.progress?.pct>=.995)b.progress.pct=.99}
    await X.Books.put(b);X.toast(`Moved “${short(b.title)}” to ${target==='next'?'Next':target==='done'?'Done':'Reading'}`);X.reload();
  });
  addEventListener('pointercancel',()=>{clearTimeout(timer);timer=null;if(ghost){ghost.remove();ghost=null;fe.classList.remove('fe-dragging')}});
}
let dragged=false;

/* count real words for converted books and samples, once, so pages and times are exact */
export async function countWords(books){
  let changed=false;
  for(const b of books){if(b.words||b.kind!=='reflow')continue;
    try{const f=await X.Files.get(b.id);const d=JSON.parse(await f.text());b.words=d.chapters.reduce((n,c)=>n+(c.html.replace(/<[^>]+>/g,' ').match(/\S+/g)||[]).length,0);await X.Books.put(b);changed=true}catch(e){}}
  return changed;
}
