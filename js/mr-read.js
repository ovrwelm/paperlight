/* m-reader in-book controls: the black Ink Card menu (top-margin tap), LIBRARY / READER / M-GRAM pills, pinch for text size.
   Built from pitches/picked2.html (Ink Card) and picked.html. The page never dims while these are open. */
import {S,save} from './look.js';
import * as R from './reader.js';
import {stopListen} from './listen.js';
import {buildAa} from './mr-aa.js';
import {buildCards,anySound} from './mr-cards.js';
import {buildFv,openReader} from './mr-fv.js';
import {initMgram} from './mgram.js';

const $=s=>document.querySelector(s),B=document.body,root=document.documentElement;
let H={},st='';
if(S.layout==='feed')S.layout='single';   // Feed left the page layouts; m-gram replaces it

/* the pitch's mechanical click (and a buzz where the phone allows it) */
let AC=null,lastT=0;
export function tick(){const n=performance.now();if(n-lastT<28)return;lastT=n;try{navigator.vibrate&&navigator.vibrate(7)}catch(e){}
  try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();const k=Math.floor(AC.sampleRate*.012),b=AC.createBuffer(1,k,AC.sampleRate),d=b.getChannelData(0);
   for(let i=0;i<k;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/k,4);const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();
   f.type='bandpass';f.frequency.value=3200;f.Q.value=1.4;g.gain.value=.5;s.buffer=b;s.connect(f).connect(g).connect(AC.destination);s.start()}catch(e){}}

const WAVE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/></svg>';
const CAM='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/></svg>';
const pad=n=>String(n).padStart(3,'0');

function build(){
  const stage=document.createElement('div');stage.id='mrStage';stage.className='mr-stage';
  stage.innerHTML=`<div class="mr-ly mr-inkv" data-ly="menu"><div class="mr-inkc mr-hit" style="top:410px"></div>
   <div class="mr-mo mr-row2" style="top:432px"><span class="mr-ttl"><span data-mr="title"></span> · CH <span data-mr="chn"></span> / <span data-mr="chc"></span></span><span class="mr-xb mr-hit" data-go="" role="button" aria-label="Close menu">✕</span></div>
   <div class="mr-big"><b class="mr-bn" data-mr="pg"></b><span class="mr-mo">/ <span data-mr="pgs"></span> PAGES<br><span data-mr="mc"></span></span></div>
   <div class="mr-rl mr-hit" aria-label="Drag to move through the book"><u></u><b></b><span data-mr="ticks"></span><em></em></div>
   <div class="mr-mo mr-row2" style="top:574px;opacity:.6"><span>DRAG TO MOVE</span><span data-mr="pc"></span></div>
   <div class="mr-cbs">${[['toc','☰','CONTENTS'],['snd','♪','SOUND'],['mark','◆','MARK'],['aa','Aa','AA']].map(([a,g,l])=>`<div class="mr-hit" data-a="${a}" role="button" aria-label="${l}"><b class="mr-cd">${g}</b><span class="mr-mo">${l}</span></div>`).join('')}</div></div>`;
  const top=document.createElement('div');top.id='mrTop';top.className='mr-tstage';
  top.innerHTML=`<div class="mr-pill mr-hit" data-a="lib" style="top:10px" role="button"><b>←</b>LIBRARY</div>
   <div class="mr-pill mr-hit mr-rdr" data-a="rdr" style="top:50px" role="button"><b>${WAVE}</b>READER</div>
   <div class="mr-pill mr-hit" data-a="gram" style="top:90px" role="button"><b>${CAM}</b>M-GRAM</div>`;
  const z=document.createElement('div');z.id='mrZ';z.className='mr-ztop';z.setAttribute('role','button');z.setAttribute('aria-label','Open the menu');
  z.innerHTML='<span>TAP THE TOP MARGIN FOR THE MENU</span>';
  const sz=document.createElement('div');sz.id='mrSz';sz.className='mr-sz';sz.innerHTML='<b></b> PT';
  B.append(stage,top,z,sz);buildAa(stage);buildCards(stage,H);
}

/* ---------- open / close ---------- */
export const isOpen=()=>!!st;
export function open(s){
  st=s||'';$('#mrStage').dataset.s=st;$('#mrTop').dataset.s=st;B.classList.toggle('mr-open',!!st);
  if(st==='menu')paintMenu();
  OPENERS[st]?.();
}
export const close=()=>open('');
export const OPENERS={};   // later cards register what they need when shown

/* ---------- the menu numbers ---------- */
/* reader.js paginates per chapter, so book pages are estimated once per text size from the page's area */
function est(){const I=R.info();if(!I)return null;if(I.pdf)return {...I,np:I.of,pg:I.cur};
  const v=$('#view'),fs=+S.size||18,lh=+S.lh||1.5,cols=S.layout==='spread'?2:1;
  const lines=Math.max(1,Math.floor(v.clientHeight/(fs*lh))),cpl=Math.max(8,v.clientWidth/cols/(fs*.5));
  const np=Math.max(1,Math.round(I.total/(lines*cpl*cols)));
  return {...I,np,pg:Math.min(np,Math.max(1,Math.ceil(I.f*np-.01)))}}
export const bookPages=est;
let E=null,drag=null;
function paintMenu(){E=est();if(!E)return;showAt(drag??E.f);
  const q=k=>$(`#mrStage [data-mr=${k}]`);
  q('title').textContent=E.title.toUpperCase();q('chn').textContent=String(E.chNo).padStart(2,'0');q('chc').textContent=String(E.chN).padStart(2,'0');
  q('pgs').textContent=E.np;
  /* chapter ticks, thinned so long books (Moby-Dick has 137) don't turn into a smear */
  let last=-1,t='';if(!E.pdf){for(const c of new Set((R.tocData().toc||[]).map(x=>x.ch))){const p=E.cum[c]/E.total;if(p-last>=.025){t+=`<i style="left:${(p*100).toFixed(2)}%"></i>`;last=p}}t+='<i style="left:100%"></i>'}
  q('ticks').innerHTML=t;
  const cd=k=>$(`#mrStage [data-a=${k}] .mr-cd`);
  cd('snd').classList.toggle('mr-o',!anySound());cd('mark').classList.toggle('mr-o',!E.marked);
}
function showAt(f){const q=k=>$(`#mrStage [data-mr=${k}]`),pg=E.pdf?Math.round(f*(E.np-1))+1:Math.min(E.np,Math.max(1,Math.ceil(f*E.np-.01)));
  $('#mrStage .mr-rl').style.setProperty('--v',(f*100).toFixed(2)+'%');
  q('pg').textContent=pad(pg);q('pc').textContent=Math.round(f*100)+'%';
  q('mc').textContent=E.pdf?'PDF PAGES':drag!=null?'LET GO TO JUMP':`${Math.max(1,Math.round(E.chLeft))} MIN LEFT IN CH`;
  return pg}
function wireRule(){const rl=$('#mrStage .mr-rl');let lastPg=0;
  const pick=e=>{const b=rl.getBoundingClientRect();drag=Math.max(0,Math.min(1,(e.clientX-b.left)/b.width));const p=showAt(drag);if(p!==lastPg){lastPg=p;tick()}};
  rl.addEventListener('pointerdown',e=>{if(!E)return;rl.setPointerCapture(e.pointerId);lastPg=0;pick(e)});
  rl.addEventListener('pointermove',e=>{if(drag!=null&&rl.hasPointerCapture(e.pointerId))pick(e)});
  const up=async()=>{if(drag==null)return;const f=drag;drag=null;await R.goFraction(f);if(st==='menu')paintMenu()};
  rl.addEventListener('pointerup',up);rl.addEventListener('pointercancel',up)}

/* ---------- taps ---------- */
function onTap(e){const g=e.target.closest('[data-go]');if(g){tick();open(g.dataset.go);return}
  const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;tick();
  if(a==='lib'){close();stopListen();H.back()}
  else if(a==='mark'){R.toggleMark();paintMenu()}
  else if(a==='toc'||a==='snd'||a==='aa')ACTIONS[a]();
  else if(a==='rdr')ACTIONS.rdr();
  else if(a==='gram'){close();if(window.mrOpenMgram)window.mrOpenMgram();else H.toast('m-gram is coming soon')}
}
export const ACTIONS={toc:()=>open('toc'),snd:()=>open('snd'),aa:()=>open('aa'),rdr:()=>openReader()};

/* ---------- the top margin ---------- */
let hinted=false,lastBook=null;
function sizeZone(){const v=$('#view');if(!v||$('#read').hidden)return;root.style.setProperty('--mrz',Math.max(44,v.getBoundingClientRect().top)+'px')}
function onChrome(){sizeZone();if(st==='menu'&&drag==null)paintMenu();
  const I=R.info();if(I&&I.title!==lastBook){lastBook=I.title;
    let n=+localStorage.getItem('mrHint')||0;if(!hinted&&n<3){hinted=true;localStorage.setItem('mrHint',n+1);const z=$('#mrZ');z.classList.add('mr-hl');setTimeout(()=>z.classList.remove('mr-hl'),2600)}}}

/* ---------- pinch on the page: text size, with only a tiny readout ---------- */
let szT,rlT;
function setSize(n,quiet){n=Math.max(14,Math.min(30,Math.round(n)));if(!quiet){const sz=$('#mrSz');sz.querySelector('b').textContent=n;sz.classList.add('on');clearTimeout(szT);szT=setTimeout(()=>sz.classList.remove('on'),900)}
  if(n===S.size)return;S.size=n;tick();R.applyType();clearTimeout(rlT);rlT=setTimeout(()=>{R.relayout();save()},160);document.dispatchEvent(new Event('mr:size'))}
export const nudgeSize=setSize;
function wirePinch(){const rd=$('#read'),pts=new Map();let d0=0,s0=0,on=false;
  const D=()=>{const[a,b]=[...pts.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
  const pdf=()=>R.info()?.pdf;
  rd.addEventListener('pointerdown',e=>{if(!e.target.closest('#panel')||e.target.closest('.mr-fv'))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===2&&!st&&!pdf()){on=true;d0=D();s0=S.size;$('#panel').dispatchEvent(new PointerEvent('pointercancel',{bubbles:true}));setSize(s0)}
    if(on)e.stopPropagation()},true);
  rd.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(on){e.stopPropagation();if(pts.size===2)setSize(s0+(D()-d0)/(22*unit()))}},true);
  const up=e=>{if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);if(on)e.stopPropagation();if(!pts.size)on=false};
  rd.addEventListener('pointerup',up,true);rd.addEventListener('pointercancel',e=>{if(e.isTrusted)up(e)},true);
  rd.addEventListener('click',e=>{if(on)e.stopPropagation()},true);
  rd.addEventListener('gesturestart',e=>e.preventDefault());
  let acc=0;rd.addEventListener('wheel',e=>{if(!e.ctrlKey||st||pdf())return;e.preventDefault();acc-=e.deltaY;let s=S.size;while(Math.abs(acc)>12){const k=Math.sign(acc);acc-=k*12;s+=k}setSize(s)},{passive:false});
}

/* ---------- scale: one design unit = viewport width / 360, capped so the cards fit a landscape screen ---------- */
const unit=()=>Math.min(innerWidth/360,innerHeight/480);
function fit(){root.style.setProperty('--mru',unit().toFixed(4));sizeZone()}

export function initMr(hooks){H=hooks;build();buildFv(H);initMgram(H);fit();addEventListener('resize',fit);wireRule();wirePinch();
  for(const el of [$('#mrStage'),$('#mrTop')])el.addEventListener('click',onTap);
  $('#mrZ').addEventListener('click',()=>{tick();H.closeMenus?.();open('menu')});
  document.addEventListener('mr:chrome',onChrome);
  addEventListener('keydown',e=>{if(e.key==='Escape')close()});
  /* outside the book (cards opened from the library), a tap elsewhere closes them */
  document.addEventListener('pointerdown',e=>{if(st&&!B.classList.contains('reading')&&!e.target.closest('#mrStage .mr-hit,#mrTop .mr-hit'))close()},true);
}
