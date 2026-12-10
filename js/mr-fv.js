/* m-reader READER: "Follow the words" (pitches/picked2.html, Read aloud E). One big sentence at a time, words light up as the voice
   says them, tap to pause, swipe to skip. It sits inside #panel and uses the page's own variables, so the book's font, theme,
   size, boldness, warmth and dim all carry over. */
import {toggleListen,listenCmd,listenNow} from './listen.js';
import {tick,close,isOpen} from './mr-read.js';

const B=document.body;let fv,pageView=false,W=[],lit=-1,shown=-1,raf=0,H={};

function update(){const L=listenNow(),on=L.on&&!pageView&&!isOpen();
  B.classList.toggle('mr-fvon',on);document.querySelector('#mrTop .mr-rdr')?.classList.toggle('on',L.on&&!L.paused);
  if(!L.on){pageView=false;shown=-1;return}
  const t=k=>L.plan[k]?.text||'';
  if(shown!==L.idx||!W.length){shown=L.idx;W=t(L.idx).split(/\s+/).filter(Boolean);lit=-1;
    fv.querySelector('.mr-fvp').textContent=t(L.idx-1);fv.querySelector('.mr-fvn').textContent=t(L.idx+1);
    const c=fv.querySelector('.mr-fvc');c.style.fontSize='';c.innerHTML=W.map(w=>`<i>${w.replace(/[&<>]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[x]))}</i>`).join(' ');
    /* a very long sentence shrinks until it fits */
    if(on)for(let k=1;k>.55&&c.scrollHeight>fv.clientHeight*.62;k-=.08)c.style.fontSize=`calc(var(--fs,18px) * ${(1.4*k).toFixed(2)})`}
  fv.querySelector('[data-a=voice]').textContent=L.voice;fv.querySelector('[data-a=speed]').textContent=L.speed+'×';
  const st=L.status||'';fv.querySelector('.mr-fvs').textContent=L.paused?'PAUSED · TAP TO PLAY':!/^\d+ \/ \d+$/.test(st)?st.toUpperCase():'TAP TO PAUSE · SWIPE TO SKIP';
  if(on&&!raf)raf=requestAnimationFrame(light)}
function light(){const L=listenNow(),a=L.audio;
  if(!B.classList.contains('mr-fvon')){raf=0;return}raf=requestAnimationFrame(light);
  const ready=/^\d+ \/ \d+$/.test(L.status||'')&&a.duration>0&&isFinite(a.duration);
  const n=ready?Math.min(W.length,Math.floor(a.currentTime/a.duration*W.length*1.08)+1):0;
  if(n!==lit){lit=n;fv.querySelectorAll('.mr-fvc i').forEach((w,k)=>w.classList.toggle('on',k<n))}}

export function openReader(){close();pageView=false;if(!listenNow().on)toggleListen(H.toast);update()}

export function buildFv(hooks){H=hooks;fv=document.createElement('div');fv.className='mr-fv';
  fv.innerHTML=`<div class="mr-fvp"></div><div class="mr-fvc" aria-live="polite"></div><div class="mr-fvn"></div>
   <div class="mr-fvb"><span class="mr-fch" data-a="back" role="button" aria-label="Previous sentence">‹</span><span class="mr-fch" data-a="voice" role="button" aria-label="Voice"></span><span class="mr-fch" data-a="speed" role="button" aria-label="Speed"></span><span class="mr-fch" data-a="fwd" role="button" aria-label="Next sentence">›</span><span class="mr-fch mr-dk" data-a="page" role="button">Page view</span></div>
   <div class="mr-fvs"></div>`;
  document.querySelector('#panel').appendChild(fv);
  /* the page underneath must not turn or look words up while this is in front */
  let x0=null;
  fv.addEventListener('pointerdown',e=>{e.stopPropagation();x0=e.clientX});
  fv.addEventListener('pointermove',e=>e.stopPropagation());
  fv.addEventListener('pointerup',e=>{e.stopPropagation();if(x0===null)return;const dx=(e.clientX-x0)/(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mru'))||1);x0=null;
    const a=e.target.closest('[data-a]')?.dataset.a;tick();
    if(a==='page'){pageView=true;update()}else if(a)listenCmd(a);else if(dx>40)listenCmd('back');else if(dx<-40)listenCmd('fwd');else listenCmd('pp')});
  fv.addEventListener('pointercancel',e=>{e.stopPropagation();x0=null});
  fv.addEventListener('click',e=>e.stopPropagation());
  document.addEventListener('mr:listen',update);
  new MutationObserver(update).observe(B,{attributes:true,attributeFilter:['class']});
}
