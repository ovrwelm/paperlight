/* m-reader Contents ("Paper index", pitches/picked.html Contents E) and Sound ("Sound circles", Sound D). */
import {S,save,esc} from './look.js';
import * as R from './reader.js';
import {setSound,setSleep,BINAURAL} from './sounds.js';
import {tick,close,OPENERS,bookPages} from './mr-read.js';

S.snd=S.snd||{};S.beat=S.beat||'calm';
Object.values(S.snd).forEach(s=>s.on=false);S.sleep=0;   // sounds stop when the app closes; the circles show off until tapped again

/* ---------- Contents: a printed book's contents page ---------- */
const roman=n=>{let s='';for(const [v,r] of [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])while(n>=v){s+=r;n-=v}return s};
/* real labels stay; plain numbers become Roman ("1. Loomings." -> "I. Loomings.", "3" -> "Chapter III") */
function label(t){let m;
  if((m=t.match(/^(\d{1,3})\s*$/)))return 'Chapter '+roman(+m[1]);
  if((m=t.match(/^(chapter|part|book)\s+(\d{1,3})\b(.*)$/i)))return m[1][0].toUpperCase()+m[1].slice(1).toLowerCase()+' '+roman(+m[2])+m[3];
  if((m=t.match(/^(\d{1,3})\.\s+(.+)$/)))return roman(+m[1])+'. '+m[2];
  return t}
const words=(t,n)=>{const w=String(t||'').trim().split(/\s+/);return w.slice(0,n).join(' ')+(w.length>n?'…':'')};

function buildToc(stage){
  const ly=document.createElement('div');ly.className='mr-ly';ly.dataset.ly='toc';
  ly.innerHTML=`<div class="mr-kpap mr-hit"><div class="mr-kph"><span class="mr-bk" data-go="menu" role="button">‹ Menu</span><span class="mr-x3" data-go="" role="button" aria-label="Close">✕</span></div>
   <div class="mr-kpt"><span></span>Contents</div><div class="mr-kpl"></div></div>`;
  stage.appendChild(ly);const L=ly.querySelector('.mr-kpl');let D=null;
  OPENERS.toc=()=>{const E=bookPages();if(!E)return;D=R.tocData();
    const pg=f=>Math.min(E.np,Math.floor(f*E.np)+1);let cur=-1;D.toc.forEach((t,i)=>{if(t.ch<=D.cur)cur=i});
    ly.querySelector('.mr-kpt span').textContent=E.title.toUpperCase();
    L.innerHTML=D.toc.map((t,i)=>`<div class="mr-kr${i===cur?' cur':''}" data-to="${i}" role="button"><span>${esc(E.pdf?t.label:label(t.label))}</span><i></i><span>${E.pdf?t.ch+1:pg(E.cum[t.ch]/E.total)}</span></div>`).join('')+
      `<div class="mr-krh">Bookmarks</div>`+(D.marks.length?D.marks.map((m,i)=>`<div class="mr-kr mr-kbm" data-mk="${i}" role="button"><span>${esc(m.text?words(m.text,6):E.pdf?m.label||'Bookmark':label(m.label||'Bookmark'))}</span><i></i><span>${E.pdf?m.page:pg(m.f||0)}</span></div>`).join('')
      :'<div class="mr-krh mr-kno">No bookmarks yet. Tap Mark in the menu.</div>');
    const c=L.querySelector('.cur');L.scrollTop=c?c.offsetTop-L.offsetTop-60:0};
  L.addEventListener('click',e=>{const r=e.target.closest('[data-to],[data-mk]');if(!r||!D)return;tick();close();
    if(r.dataset.to!=null)R.openToc(D.toc[+r.dataset.to]);else R.openMark(D.marks[+r.dataset.mk])});
}

/* ---------- Sound: round buttons like the menu's; tap = on/off, drag up/down = volume ring ---------- */
const RAIN='<svg class="mr-rn" viewBox="0 0 24 24"><g><path transform="translate(7 9) scale(.75)" d="M0-6C2.2-2.7 3.5-.9 3.5.9a3.5 3.5 0 0 1-7 0C-3.5-.9-2.2-2.7 0-6z"/><path transform="translate(16.5 8)" d="M0-6C2.2-2.7 3.5-.9 3.5.9a3.5 3.5 0 0 1-7 0C-3.5-.9-2.2-2.7 0-6z"/><path transform="translate(11 17.5) scale(.85)" d="M0-6C2.2-2.7 3.5-.9 3.5.9a3.5 3.5 0 0 1-7 0C-3.5-.9-2.2-2.7 0-6z"/></g></svg>';
const SN=[['brown','∿','Brown noise'],['rain',RAIN,'Rain'],['library','❡','Library'],['beats','♪','Soft beats']];
const BEAT=[[null,'Off'],['focus','Focus 14 Hz'],['calm','Calm 10 Hz'],['deep','Deep 6 Hz']],SLEEP=[[0,'Off'],[15,'15 min'],[30,'30 min'],[60,'1 hour']];
export const anySound=()=>Object.values(S.snd).some(s=>s.on);

function buildSound(stage,H){
  const ly=document.createElement('div');ly.className='mr-ly mr-inkv';ly.dataset.ly='snd';
  ly.innerHTML=`<div class="mr-inkc mr-hit" style="top:478px"></div>
   <div class="mr-hd2" style="top:500px"><span class="mr-bk mr-hit" data-go="menu" role="button">‹ Menu</span><b>Sound</b><span class="mr-x2 mr-hit" data-go="" role="button" aria-label="Close">✕</span></div>
   ${SN.map(([k,g,n],i)=>`<div class="mr-vd mr-hit" data-k="${k}" style="left:${34+78*i}px" role="button" aria-label="${n}: tap to switch, drag up or down for volume"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30"/><circle class="mr-ar" cx="32" cy="32" r="30" pathLength="100"/></svg><b>${g}</b></div><div class="mr-vfl" style="left:${63+78*i}px;top:604px">${n}</div>`).join('')}
   <div class="mr-vrow" style="top:640px"><span class="mr-vc mr-hit" data-cyc="beat" role="button"></span><span class="mr-vc mr-hit" data-cyc="sleep" role="button"></span></div>`;
  stage.appendChild(ly);
  const lvl=k=>S.snd[k]?.on?Math.round((S.snd[k].vol??.5)*100):0;
  const play=async(k,on)=>{if(on&&k!=='binaural')H.toast('Making the sound…',1200);
    try{await setSound(k,on,S.snd[k]?.vol??.5,{beat:BINAURAL[S.beat]?.beat})}catch(e){H.toast('Sound could not start on this device.')}};
  const paint=()=>{ly.querySelectorAll('.mr-vd').forEach(d=>{const v=lvl(d.dataset.k);d.style.setProperty('--v',v);d.classList.toggle('on',v>0)});
    const bi=S.snd.binaural?.on?BEAT.findIndex(b=>b[0]===S.beat):0,si=Math.max(0,SLEEP.findIndex(s=>s[0]===S.sleep));
    const c=ly.querySelector('[data-cyc=beat]');c.innerHTML=`Binaural · <b>${BEAT[bi][1]}</b>`;c.classList.toggle('on',bi>0);
    const z=ly.querySelector('[data-cyc=sleep]');z.innerHTML=`Sleep · <b>${SLEEP[si][1]}</b>`;z.classList.toggle('on',si>0)};
  ly.querySelectorAll('.mr-vd').forEach(d=>{const k=d.dataset.k;let y0=null,v0=0,moved=false;
    d.addEventListener('pointerdown',e=>{try{d.setPointerCapture(e.pointerId)}catch(_){}y0=e.clientY;v0=lvl(k);moved=false});
    d.addEventListener('pointermove',e=>{if(y0===null)return;const s=d.getBoundingClientRect().height/d.offsetHeight||1,dy=(y0-e.clientY)/s;if(Math.abs(dy)>6)moved=true;if(!moved)return;
      const v=Math.max(0,Math.min(100,v0+Math.round(dy/8)*10));if(v===lvl(k))return;const was=S.snd[k]?.on;
      S.snd[k]={on:v>0,vol:v>0?v/100:(S.snd[k]?.vol??.5)};save();tick();paint();if(v>0||was)play(k,v>0)});
    const up=()=>{if(y0===null)return;y0=null;if(moved)return;const st=S.snd[k]||{on:false,vol:.5};st.on=!st.on;S.snd[k]=st;save();tick();paint();play(k,st.on)};
    d.addEventListener('pointerup',up);d.addEventListener('pointercancel',()=>{y0=null})});
  ly.addEventListener('click',e=>{const c=e.target.closest('[data-cyc]');if(!c)return;tick();
    if(c.dataset.cyc==='beat'){const i=(S.snd.binaural?.on?BEAT.findIndex(b=>b[0]===S.beat):0)+1,b=BEAT[i%BEAT.length][0];
      if(b)S.beat=b;S.snd.binaural={on:!!b,vol:S.snd.binaural?.vol??.5};save();play('binaural',!!b)}
    else{S.sleep=SLEEP[(Math.max(0,SLEEP.findIndex(s=>s[0]===S.sleep))+1)%SLEEP.length][0];save();
      setSleep(S.sleep,()=>{Object.values(S.snd).forEach(s=>s.on=false);S.sleep=0;save();paint()})}
    paint()});
  OPENERS.snd=paint;
}
export function buildCards(stage,H){buildToc(stage);buildSound(stage,H)}
