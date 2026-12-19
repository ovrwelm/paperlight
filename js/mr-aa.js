/* m-reader Aa card: "Reading recipes" (pitches/picked2.html, Display E). The ink puck with − / + for size, Font / Theme / Spacing,
   four recipes, and "Fine-tune everything" holding every reading setting the old Display sheet had (minus Feed, clock, progress readout). */
import {S,save,DEF,DEV,isInk,applyTheme,themeColours} from './look.js';
import * as R from './reader.js';
import {tick,nudgeSize,OPENERS} from './mr-read.js';

const OPT={font:[['literata','Literata'],['newyork','New York'],['charter','Charter'],['iowan','Iowan'],['georgia','Georgia'],['sans','Sans']],
 bold:[[0,'0'],[1,'1'],[2,'2'],[3,'3'],[4,'4']],bionic:[['off','Off'],['light','Light'],['strong','Strong']],
 lh:[['1.32','Snug'],['1.5','Normal'],['1.72','Airy']],align:[['justify','Justified'],['left','Ragged']],
 theme:[['cozy','Cozy'],['paper','Paper'],['eink','E-ink'],['einkdark','Ink dark'],['sepia','Sepia'],['night','Night']],
 device:[['pw','Paperwhite'],['clara','Clara BW'],['pearl','Classic']],ambient:[['auto','Auto'],['day','Daylight'],['room','Lamp'],['dim','Dim']],
 layout:[['auto','Automatic'],['single','One page'],['spread','Two pages'],['scroll','Scroll']],chrome:[['kindle','Kindle'],['kobo','Kobo'],['book','Print'],['none','Clean']],
 margin:[['16','Narrow'],['26','Normal'],['40','Wide']],lookup:[['hold','Press and hold'],['tap','Tap']],fx:[['full','Real'],['soft','Subtle'],['off','Off']]};
const SLD={light:100,warmth:100,swarm:100,dim:80};
const LBL={font:'Font',bold:'Boldness',bionic:'Bionic',lh:'Spacing',align:'Alignment',theme:'Theme',device:'Device',ambient:'Room light',layout:'Format',chrome:'Page style',
 margin:'Margins',lookup:'Look up',fx:'Panel effects',light:'Front light',warmth:'Warmth',swarm:'Screen warmth',dim:'Extra dim'};
const FF={literata:'"Literata V",Georgia,serif',newyork:'ui-serif,"New York",Georgia,serif',charter:'Charter,"Bitstream Charter",Cambria,serif',iowan:'"Iowan Old Style","Palatino Linotype",Palatino,serif',georgia:'Georgia,serif',sans:'system-ui,"Segoe UI",sans-serif'};
const EINK={device:1,ambient:1,fx:1,light:1,warmth:1},LIT={swarm:1,dim:1},COLOUR={light:1,warmth:1,swarm:1,dim:1,ambient:1,fx:1,lookup:1};
const vis=k=>EINK[k]?isInk()&&!((k==='light'||k==='warmth')&&S.device==='pearl'):LIT[k]?!isInk():true;
const REC=[['Cozy evening','Cozy · Literata · airy',{theme:'cozy',font:'literata',lh:'1.72',bold:1,bionic:'off',align:'justify',margin:'26',swarm:40,dim:0},18],
 ['Bright day','Paper · Charter · crisp',{theme:'paper',font:'charter',lh:'1.5',bold:2,bionic:'off',align:'justify',margin:'26',swarm:0,dim:0},17],
 ['Quick read','Bionic · sans · ragged',{theme:'paper',font:'sans',lh:'1.32',bold:1,bionic:'light',align:'left',margin:'16',swarm:0,dim:0},16],
 ['In bed','Night · dimmer · bigger',{theme:'night',font:'georgia',lh:'1.72',bold:1,bionic:'off',align:'left',margin:'40',swarm:30,dim:40},20]];
const MIN=14,N=16;   // sizes 14-30, as before

/* saved values the lists don't know (old builds) fall back to the defaults */
for(const [k,L] of Object.entries(OPT))if(!L.some(o=>String(o[0])===String(S[k])))S[k]=DEF[k];

const optL=(k,v)=>k in SLD?v+'%':(OPT[k].find(o=>String(o[0])===String(v))||[])[1];
const cyr=k=>`<div class="mr-cyr" data-k="${k}"${EINK[k]||LIT[k]?` data-vk="${k}"`:''}><span>${LBL[k]}</span><b></b></div>`;
const sld=k=>`<div class="mr-sl2" data-k="${k}" data-vk="${k}"><span>${LBL[k]}</span><i><u></u><em></em></i><b></b></div>`;
const tsws=()=>`<div class="mr-tsws">${OPT.theme.map(([k,l])=>`<span class="mr-tsw" data-th="${k}" title="${l}" role="button" aria-label="${l} theme">Aa</span>`).join('')}</div>`;
const gh=t=>`<div class="mr-gh">${t}</div>`;

export function buildAa(stage){
  const ly=document.createElement('div');ly.className='mr-ly mr-inkv';ly.dataset.ly='aa';
  ly.innerHTML=`<div class="mr-fc mr-hit"><div class="mr-hd3"><span class="mr-bk" data-go="menu" role="button">‹ Menu</span><b>Display</b><span class="mr-x2" data-go="" role="button" aria-label="Close">✕</span></div>
   <div class="mr-g2"><div class="mr-pkb"><svg class="mr-pk2" width="120" height="110" viewBox="0 0 120 110" aria-label="Text size: drag up or down"></svg><div class="mr-nbr"><span class="mr-nb2" data-d="-1" role="button" aria-label="Smaller text">−</span><span class="mr-nb2" data-d="1" role="button" aria-label="Larger text">+</span></div></div>
    <div class="mr-col"><div class="mr-szl">Text size <b data-fsn></b> pt</div>${cyr('font')}${cyr('theme')}${cyr('lh')}</div></div>
   <div class="mr-lab2">Reading recipes</div><div class="mr-rcp">${REC.map(([n,d],i)=>`<div class="mr-rc" data-r="${i}" role="button"><b>${n}</b><span>${d}</span></div>`).join('')}</div>
   <div class="mr-more" role="button"><span>Fine-tune everything</span><b>›</b></div>
   <div class="mr-mlist">${gh('TEXT')}${cyr('bold')}${cyr('bionic')}${cyr('align')}${gh('THEME')}${tsws()}${cyr('device')}${cyr('ambient')}
    ${gh('PAGE')}${cyr('layout')}${cyr('chrome')}${cyr('margin')}${cyr('lookup')}${gh('SCREEN')}${cyr('fx')}${sld('light')}${sld('warmth')}${sld('swarm')}${sld('dim')}</div></div>`;
  stage.appendChild(ly);
  const fc=ly.querySelector('.mr-fc');
  /* ---- the ink puck: black knob, paper notch, bezel ticks; drag up = bigger, 12 design px per point ---- */
  const svg=ly.querySelector('.mr-pk2'),NS='http://www.w3.org/2000/svg',el=(t,a,p)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);p.appendChild(e);return e};
  const cx=60,cy=55,Rr=27,a0=-2.4,a1=2.4,ang=i=>a0+(a1-a0)*i/N,P=(a,r)=>[cx+r*Math.sin(a),cy-r*Math.cos(a)];
  const tk=Array.from({length:N+1},()=>el('line',{stroke:'#f2f0ea','stroke-linecap':'round'},svg));
  const g=el('g',{},svg);el('circle',{cx,cy,r:Rr,fill:'#f2f0ea'},g);el('line',{x1:cx,y1:cy-Rr*.4,x2:cx,y2:cy-Rr*.8,stroke:'#111','stroke-width':3.2,'stroke-linecap':'round'},g);
  const sp={t:0,v:0,vel:0};
  const mark=i=>{sp.t=ang(i);tk.forEach((l,k)=>{const a=ang(k),on=k===i,[x1,y1]=P(a,on?Rr+8:Rr+12),[x2,y2]=P(a,on?Rr+25:Rr+19);
    l.setAttribute('x1',x1);l.setAttribute('y1',y1);l.setAttribute('x2',x2);l.setAttribute('y2',y2);l.setAttribute('stroke-width',on?2.4:1);l.setAttribute('opacity',on||k<i?1:.22)})};
  let pos=0,drg=false,lp=0;const idx=()=>S.size-MIN;
  sp.v=ang(idx());
  svg.addEventListener('pointerdown',e=>{try{svg.setPointerCapture(e.pointerId)}catch(_){}drg=true;lp=e.clientY;pos=idx()*12});
  svg.addEventListener('pointermove',e=>{if(!drg)return;const k=svg.getBoundingClientRect().width/120;pos=Math.max(0,Math.min(N*12,pos-(e.clientY-lp)/k));lp=e.clientY;
    const j=Math.round(pos/12);if(j!==idx())nudgeSize(MIN+j,true)});
  const up=()=>{drg=false};svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',up);
  ly.querySelectorAll('.mr-nb2').forEach(b=>{let t1,t2;const go=()=>nudgeSize(S.size+ +b.dataset.d,true);
    b.addEventListener('pointerdown',()=>{go();let d=320;const rep=()=>{go();d=Math.max(60,d*.82);t2=setTimeout(rep,d)};t1=setTimeout(rep,450)});
    const stop=()=>{clearTimeout(t1);clearTimeout(t2)};b.addEventListener('pointerup',stop);b.addEventListener('pointerleave',stop);b.addEventListener('pointercancel',stop)});
  let raf=0;const loop=()=>{sp.vel=sp.vel*.5+(sp.t-sp.v)*.32;sp.v+=sp.vel;g.setAttribute('transform',`rotate(${sp.v*180/Math.PI} ${cx} ${cy})`);
    raf=document.body.classList.contains('mr-open')&&ly.parentNode.dataset.s==='aa'?requestAnimationFrame(loop):0};
  /* ---- applying a setting changes the real page at once ---- */
  const relay=()=>{applyTheme();R.applyType();R.relayout();save()};
  const setv=(k,v)=>{if(String(S[k])===String(v))return;S[k]=v;if(k==='device')S.chrome=DEV[v].chrome;tick();if(COLOUR[k]){applyTheme();save()}else relay();paint()};
  function paint(){
    ly.querySelectorAll('[data-fsn]').forEach(e=>e.textContent=S.size);mark(idx());
    ly.querySelectorAll('.mr-cyr[data-k]').forEach(o=>{const b=o.querySelector('b');b.textContent=optL(o.dataset.k,S[o.dataset.k]);b.style.fontFamily=o.dataset.k==='font'?FF[S.font]:''});
    ly.querySelectorAll('.mr-sl2[data-k]').forEach(o=>{const k=o.dataset.k;o.style.setProperty('--v',S[k]/SLD[k]*100+'%');o.querySelector('b').textContent=S[k]+'%'});
    ly.querySelectorAll('.mr-tsw').forEach(o=>{const c=themeColours(o.dataset.th);o.style.background=c.bg;o.style.color=c.ink;o.classList.toggle('on',o.dataset.th===S.theme)});
    ly.querySelectorAll('[data-vk]').forEach(o=>o.hidden=!vis(o.dataset.vk));
    ly.querySelectorAll('.mr-rc').forEach(r=>{const x=REC[+r.dataset.r];r.classList.toggle('on',Object.entries(x[2]).every(([k,v])=>String(S[k])===String(v)))});
  }
  fc.addEventListener('click',e=>{
    const c=e.target.closest('.mr-cyr[data-k]');if(c){const k=c.dataset.k,L=OPT[k],i=L.findIndex(x=>String(x[0])===String(S[k]));setv(k,L[(i+1)%L.length][0]);return}
    const t=e.target.closest('.mr-tsw');if(t){setv('theme',t.dataset.th);return}
    const r=e.target.closest('.mr-rc');if(r){const x=REC[+r.dataset.r];Object.assign(S,x[2]);S.size=x[3];tick();relay();paint();return}
    if(e.target.closest('.mr-more')){fc.classList.toggle('open');tick()}});
  let act=null;const pick=e=>{const b=act.getBoundingClientRect(),k=act.parentNode.dataset.k;setv(k,Math.max(0,Math.min(10,Math.round((e.clientX-b.left)/b.width*10)))*SLD[k]/10)};
  fc.addEventListener('pointerdown',e=>{const i=e.target.closest('.mr-sl2 i');if(!i)return;act=i;try{i.setPointerCapture(e.pointerId)}catch(_){}pick(e)});
  fc.addEventListener('pointermove',e=>{if(act)pick(e)});fc.addEventListener('pointerup',()=>act=null);
  document.addEventListener('mr:size',()=>{if(ly.parentNode.dataset.s==='aa')paint()});
  document.addEventListener('themechange',()=>{if(ly.parentNode.dataset.s==='aa')paint()});
  OPENERS.aa=()=>{fc.classList.remove('open');paint();sp.v=ang(idx());if(!raf)raf=requestAnimationFrame(loop)};
}
