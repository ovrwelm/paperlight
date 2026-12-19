/* m-reader library (pitches/trans.html + read.html paintLib / paintSel, select.html pitch B "Leader Card", covers.html I).
   Two columns of hovering 3D books, each with inner 3D corner brackets and an X / Y / Z axis.
   Tap a book: the others fade, the page scanner settles on your page, the outer frame brackets and readouts appear,
   and a Leader Card stands beside it with a black round Read button.
   The menu blob (Paperlight/paperlight js/dots.js): five dots melted together; tap it and they pull apart into
   five still circles beside Library, Sounds, Add books, Search and Settings. */
import {TAU,INK,cl,E,lerp,inout,smooth,DPR,now,geo,blobDots,goo,blobCentre,isNight,pal,NIGHT_INK} from './mr-blob.js';
import {coverFor,forgetCover} from './covers.js';
import {Books,Files} from './store.js';
import {LAB_AT,HANDOFF} from './mr-open.js';
import {openEpub} from './books.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
let NIGHT=false;
const B=document.body,ink=a=>NIGHT?`rgba(236,232,222,${a})`:`rgba(17,17,17,${a})`,add3=(a,d)=>a.map((v,j)=>v+d[j]);
const pad2=n=>String(n).padStart(2,'0'),pad3=n=>String(n).padStart(3,'0');
const backOut=x=>{const c=1.4;return 1+(c+1)*(x-1)**3+c*(x-1)**2};
const seg=(g,a,b,al,lw)=>{g.strokeStyle=ink(al);g.lineWidth=lw||.6;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()};
const mtxt=(c,s,x,y,px,al,align='left')=>{if(al<=0)return;c.save();c.globalAlpha=al;c.fillStyle=NIGHT?NIGHT_INK:INK;c.font=`400 ${px}px "Martian Mono",monospace`;c.textAlign=align;c.fillText(s,x,y);c.restore()};
let H={},all=[],shown=[],filter='all',query='';

/* ---------- reading numbers (estimates until the chapters have been counted) ---------- */
const words=b=>b.words||Math.max(8000,Math.round((b.size||400000)/(b.kind==='pdf'?40:11)));
const pct=b=>b.finished?1:Math.min(1,b.progress?.pct||0);
export const status=b=>b.finished?'finished':(b.progress?.pct||0)>0.004?'reading':'unread';
const ago=t=>{if(!t)return 'NEVER OPENED';const d=Math.floor((Date.now()-t)/864e5);return d<1?'TODAY':d<2?'YESTERDAY':d<14?`${d} DAYS AGO`:d<60?`${Math.round(d/7)} WEEKS AGO`:`${Math.round(d/30)} MONTHS AGO`};
export function info(b){const pgs=Math.max(1,Math.round(words(b)/250)),p=pct(b),cur=b.kind==='pdf'?Math.max(1,b.progress?.page||1):Math.max(1,Math.round(p*pgs)),
  chN=b.chLens?.length||0,left=Math.max(1,Math.round((1-p)*words(b)/240)),st=status(b);
  return {pgs:Math.max(pgs,cur),cur,p,pc:Math.round(p*100),ch:Math.min(chN||1,(b.progress?.ch||0)+1),chN,
    left:st==='finished'?'DONE':left>=60?`${Math.floor(left/60)}H ${pad2(left%60)}M`:`${left}M`,last:ago(b.opened),
    cta:st==='finished'?'Read again':st==='reading'?'Continue reading':'Start reading',
    line:st==='finished'?'finished':st==='reading'?`${Math.round(p*100)}% read`:'not started'}}
/* chapter lengths, counted once per book in the background (from the old Ridgeline layout) */
export async function measure(books){let changed=false;
  for(const b of books){if(b.chLens||b.hiddenCopy)continue;
    try{if(b.kind==='reflow'){const d=JSON.parse(await (await Files.get(b.id)).text());b.chLens=d.chapters.map(c=>(c.html.replace(/<[^>]+>/g,' ').match(/\S+/g)||[]).length);b.words=b.chLens.reduce((a,c)=>a+c,0)}
      else if(b.kind==='epub'){const src=await openEpub(await Files.get(b.id));b.chLens=src.sizes.slice();b.words=Math.round(src.sizes.reduce((a,c)=>a+c,0)/7.5);src.dispose()}
      else continue;await Books.patch(b.id,c=>c&&{...c,chLens:b.chLens,words:b.words},true);changed=true}catch(e){}}
  return changed}

/* ---------- the hovering 3D book (one shared WebGL renderer, as in the pitches) ---------- */
const PX=256,BW=1.31,BH=1.965;let T=null,Tp=null;
function three(){return Tp||(Tp=(async()=>{const THREE=await import('three'),{RoundedBoxGeometry}=await import('three/addons/geometries/RoundedBoxGeometry.js');
  const r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(PX,PX,false);r.setClearColor(0,0);r.outputColorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,1,.1,50);cam.position.set(0,0,4.4);
  scene.add(new THREE.HemisphereLight('#fff6e8','#3a3027',1.2));
  const key=new THREE.DirectionalLight('#ffe9c9',2.3);key.position.set(-3,5,5);scene.add(key);
  const rim=new THREE.DirectionalLight('#c8d5e5',.9);rim.position.set(4,2,-4);scene.add(rim);
  T={THREE,RB:RoundedBoxGeometry,r,scene,cam,v3:new THREE.Vector3()};return T})())}
const recs=new Map();   // book id -> {g3, thick, ph, disposables}
function thickOf(b){return .17+.17*Math.min(1,info(b).pgs/700)}
async function makeRec(b){const key=b.id+'|'+(b.cover?'a':'g')+'|'+b.title;if(recs.get(b.id)?.key===key)return;
  disposeRec(b.id);const rec={key,ph:(b.title||'').length,thick:thickOf(b),g3:null,dis:[]};recs.set(b.id,rec);
  try{const [{THREE,RB},url]=await Promise.all([three(),coverFor(b)]);
    const im=new Image();im.src=url;await im.decode();if(recs.get(b.id)!==rec)return;
    const cv=document.createElement('canvas');cv.width=240;cv.height=360;const c=cv.getContext('2d',{willReadFrequently:true});
    const s=Math.max(240/im.naturalWidth,360/im.naturalHeight);c.drawImage(im,(240-im.naturalWidth*s)/2,(360-im.naturalHeight*s)/2,im.naturalWidth*s,im.naturalHeight*s);
    /* the boards take the cover's darkest quarter */
    const d=c.getImageData(0,0,240,360).data,px=[];for(let y=6;y<360;y+=24)for(let x=6;x<240;x+=24){const i=(y*240+x)*4;px.push([d[i],d[i+1],d[i+2]])}
    px.sort((a,q)=>(a[0]+a[1]+a[2])-(q[0]+q[1]+q[2]));const dk=px.slice(0,Math.max(1,px.length>>2)),dark=[0,1,2].map(j=>Math.round(dk.reduce((a,q)=>a+q[j],0)/dk.length));
    /* night mode: the same cover as a "night edition", light and dark swapped but every colour keeping its hue */
    const cvN=document.createElement('canvas');cvN.width=240;cvN.height=360;const cn=cvN.getContext('2d'),im2=c.getImageData(0,0,240,360);nightEdition(im2.data);cn.putImageData(im2,0,0);
    const t=rec.thick,g=new THREE.Group(),tx=new THREE.CanvasTexture(cv),txN=new THREE.CanvasTexture(cvN);for(const x of [tx,txN]){x.colorSpace=THREE.SRGBColorSpace;x.anisotropy=4}
    const board=new THREE.MeshStandardMaterial({color:new THREE.Color(`rgb(${dark.join(',')})`),roughness:.78}),front=new THREE.MeshStandardMaterial({map:tx,roughness:.72}),
      paper=new THREE.MeshStandardMaterial({color:'#e9dfca',roughness:.9}),geos=[],add=(geo,m,z,x=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,0,z);g.add(o)};
    const pg=new RB(BW-.075,BH-.105,Math.max(.08,t-.052),3,.018),bg=new RB(BW,BH,.034,4,.025),sp=new RB(.055,BH-.01,t+.012,3,.018);
    add(pg,paper,0);add(bg,[board,board,board,board,front,board],t/2);add(bg,board,-t/2);add(sp,board,0,-BW/2+.022);
    const flip=c3=>{const a=new Uint8ClampedArray([...c3,255]);nightEdition(a);return `rgb(${a[0]},${a[1]},${a[2]})`};
    rec.look={front,board,paper,tx,txN,board0:`rgb(${dark.join(',')})`,boardN:flip(dark),paper0:'#e9dfca',paperN:flip([233,223,202]),night:false};
    rec.dis=[tx,txN,board,front,paper,pg,bg,sp];rec.g3=g}catch(e){console.warn('book',b.title,e)}}
function disposeRec(id){const r=recs.get(id);if(!r)return;r.dis.forEach(x=>x.dispose?.());recs.delete(id)}
function nightEdition(d){for(let i=0;i<d.length;i+=4){const r=d[i]/255,g=d[i+1]/255,b=d[i+2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,dd=mx-mn;let h=0,s=0;
    if(dd>1e-6){s=dd/(l<.5?mx+mn:2-mx-mn);h=(mx===r?(g-b)/dd+(g<b?6:0):mx===g?(b-r)/dd+2:(r-g)/dd+4)/6}
    const L=.2+.66*Math.pow(1-l,1.05),S=Math.min(1,s*1.35),q=L<.5?L*(1+S):L+S-L*S,p=2*L-q,f=x=>{x=(x%1+1)%1;return 255*(x<1/6?p+(q-p)*6*x:x<.5?q:x<2/3?p+(q-p)*(2/3-x)*6:p)};
    d[i]=f(h+1/3);d[i+1]=f(h);d[i+2]=f(h-1/3)}}
function render3D(rec,t){const g=rec.g3,ph=rec.ph,L=rec.look;
  if(L&&L.night!==NIGHT){L.night=NIGHT;L.front.map=NIGHT?L.txN:L.tx;L.board.color.set(NIGHT?L.boardN:L.board0);L.paper.color.set(NIGHT?L.paperN:L.paper0)}
  g.rotation.set(-.38+Math.sin(t*.3+ph)*.07,Math.sin(t*.45+ph)*.7,Math.sin(t*.37+ph)*.1,'YXZ');g.position.y=Math.sin(t*1.1+ph)*.06;
  T.scene.add(g);T.r.render(T.scene,T.cam);T.scene.remove(g);return T.r.domElement}
const project=(rec,p)=>{const v=T.v3.set(p[0],p[1],p[2]).applyMatrix4(rec.g3.matrixWorld).project(T.cam);return [(v.x+1)/2*PX,(1-v.y)/2*PX]};

/* ---------- one cell: the book, its brackets and axis; when selected also the page scanner and the outer frame ---------- */
const RD=56,CX=78,CY=78;
function drawCell(cell,t,G){const {cv,g,b}=cell,p=DPR(),w=Math.round(156*G.u*p);if(cv.width!==w){cv.width=cv.height=w}
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,w);g.setTransform(p*G.u,0,0,p*G.u,0,0);
  const rec=recs.get(b.id),r=introBook(cell.i);if(!rec?.g3||!T||r<=0)return;
  const src=render3D(rec,t),k=2*RD/PX,P=v=>{const[x,y]=project(rec,v);return [CX-RD+x*k,CY-RD+y*k]};
  g.globalAlpha=r;g.fillStyle=NIGHT?'rgba(0,0,0,.3)':ink(.1);g.beginPath();g.ellipse(CX,CY+RD*.98,RD*.5,RD*.07,0,0,TAU);g.fill();g.drawImage(src,CX-RD,CY-RD,2*RD,2*RD);
  const T3=rec.thick,m=.07,X=BW/2+m,Y=BH/2+m,Z=T3/2+m,L=.18;
  for(const sx of[-1,1])for(const sy of[-1,1])for(const sz of[-1,1]){const q=[sx*X,sy*Y,sz*Z],a=P(q);[[L,0,0],[0,L,0],[0,0,Math.min(L,T3)]].forEach(d=>seg(g,a,P(add3(q,[-sx*d[0],-sy*d[1],-sz*d[2]])),.6))}
  const o=[-X,-Y,Z],po=P(o);[[.42,0,0],[0,.42,0],[0,0,.42]].forEach(d=>{const e=P(add3(o,d));seg(g,po,e,.8,.7);g.fillStyle=ink(.85);g.beginPath();g.arc(e[0],e[1],1,0,TAU);g.fill()});
  g.globalAlpha=1;
  /* selected: amount s eases in over .5 s (and out over .3 s) */
  const s=sel.id===b.id?cl((t-sel.t0)/.5):prev.id===b.id?1-cl((t-prev.t0)/.3):0;cell.anchor=null;if(s<=0)return;
  const I=info(b),st=sel.id===b.id?sel.t0:prev.st,kk=inout(cl((t-st)/1.1)),yc=(.5-I.cur/I.pgs)*BH,
    ys=BH*.47+(yc-BH*.47)*kk+(kk>=1?Math.sin((t-st-1.1)*1.6)*.012:0),pg=kk>=1?I.cur:Math.max(1,Math.round((.5-ys/BH)*I.pgs)),
    cs=[[-BW/2,ys,-T3/2],[BW/2,ys,-T3/2],[BW/2,ys,T3/2],[-BW/2,ys,T3/2]].map(P);
  g.save();g.globalAlpha=cl(s*1.5);g.strokeStyle=ink(.9);g.lineWidth=.8;g.beginPath();cs.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.stroke();
  const rt=cs.reduce((a,q)=>q[0]>a[0]?q:a),lt=cs.reduce((a,q)=>q[0]<a[0]?q:a),tip=[rt[0]+12,rt[1]];seg(g,rt,tip,.55);g.restore();
  mtxt(g,`P.${pad3(pg)}`,tip[0]+2,tip[1]+2,5.5,.9*cl(s*1.5));
  cell.anchor=cell.i%2?lt:[tip[0]+26,tip[1]];
  /* the outermost frame: brackets come in from the book to the cell's corners, then the readouts */
  const e=backOut(cl(s)),q=6+(1-e)*28,l=9;g.save();g.globalAlpha=cl(s*1.6);g.strokeStyle=ink(.6);g.lineWidth=.8;
  [[q,q,1,1],[156-q,q,-1,1],[q,156-q,1,-1],[156-q,156-q,-1,-1]].forEach(([x,y,a,c])=>{g.beginPath();g.moveTo(x,y+l*c);g.lineTo(x,y);g.lineTo(x+l*a,y);g.stroke()});g.restore();
  const ra=.6*cl(s*2-1);mtxt(g,(b.title||'').toUpperCase().slice(0,15),q,q-1.5,6,ra);mtxt(g,String(Math.round(((t*.45)%TAU)*57.3)).padStart(3,'0')+'°',156-q,q-1.5,6,ra,'right');
  mtxt(g,`P.${pad3(pg)} / ${pad3(I.pgs)}${I.chN?` · ${pad2(I.ch)}/${pad2(I.chN)}`:''}`,q,156-q+6.5,6,ra)}

/* ---------- the opening hands over: books, then words, fade in on its clock ---------- */
let introAt=null;
export function intro(tStart){introAt=tStart;B.classList.add('mr-intro')}
const introT=()=>introAt==null?99:now()-introAt;
function introBook(i){const tt=introT();return tt>=99?1:smooth(E(tt,2.75+Math.min(i,5)*.12,.45))}

/* ---------- selection ---------- */
let sel={id:null,t0:0},prev={id:null,t0:0,st:0};
function select(id){const t=now();if(id===sel.id)id=null;if(sel.id)prev={id:sel.id,t0:t,st:sel.t0};sel={id,t0:t};
  const grid=$('#mrGrid');grid.classList.toggle('picked',!!id);$$('.mr-bk').forEach(c=>c.classList.toggle('on',c.dataset.id===id));
  const pop=$('#mrPop');pop.classList.remove('on');B.classList.toggle('mr-sel',!!id);if(!id)return;
  const b=all.find(x=>x.id===id),cell=cells.find(c=>c.b.id===id),I=info(b),{u}=geo();
  pop.innerHTML=`<i class="c c1"></i><i class="c c2"></i><i class="c c3"></i><i class="c c4"></i>
    <div class="k st"><span>P.${pad3(I.cur)} / ${pad3(I.pgs)}</span><button type="button" data-close aria-label="Close">✕</button></div>
    <h3 class="st" style="--d:1">${H.esc(b.title)}</h3>
    <div class="ln">${[(b.author||'').toUpperCase(),`CH ${I.chN?`${pad2(I.ch)}/${pad2(I.chN)}`:pad2(I.ch)} · ${I.pc}%`,`LEFT ${I.left}`,`LAST ${I.last}`].map((s,i)=>`<span class="ty" style="--d:${i}">${H.esc(s)}</span>`).join('')}</div>
    <button type="button" class="rd st" style="--d:6" data-read><b>→</b><span>${I.cta.toUpperCase().replace(' ','<br>')}</span></button>`;
  placePop();
  void pop.offsetWidth;pop.classList.add('on');
  /* keep the row clear of the menu blob */
  const lib=$('#lib'),lr=lib.getBoundingClientRect(),cr=cell.el.getBoundingClientRect(),bottom=lr.bottom-(geo().sb+110*u);
  const dy=cr.top<lr.top+8?cr.top-lr.top-8:cr.top+200*u>bottom?cr.top+200*u-bottom:0;if(dy)lib.scrollBy({top:dy,behavior:'smooth'})}
/* the card sits beside the chosen cell; re-placed on resize since rows move */
function placePop(){const cell=cells.find(c=>c.b.id===sel.id);if(!cell)return;const pop=$('#mrPop'),left=cell.i%2===0;
  pop.style.left=left?'calc(186*var(--u))':'0';pop.style.top=cell.el.offsetTop+'px';pop.dataset.side=left?'r':'l'}
addEventListener('resize',placePop);
export function clearSel(){if(sel.id)select(sel.id)}
export const selectedId=()=>sel.id;

/* ---------- rendering the shelf ---------- */
let cells=[];const seen=new Set();
const io=new IntersectionObserver(es=>es.forEach(e=>{const c=e.target.__cell;if(c)c.vis=e.isIntersecting}),{root:null,rootMargin:'80px'});
function sorted(){let list=all.filter(b=>!b.hiddenCopy&&(filter==='all'||status(b)===filter));
  if(query){const q=query.toLowerCase();list=list.filter(b=>(b.title+' '+(b.author||'')).toLowerCase().includes(q))}
  const by={recent:(a,b)=>(b.opened||b.added)-(a.opened||a.added),title:(a,b)=>a.title.localeCompare(b.title),author:(a,b)=>(a.author||'~').localeCompare(b.author||'~'),progress:(a,b)=>(b.progress?.pct||0)-(a.progress?.pct||0)}[H.S.sort]||((a,b)=>(b.opened||b.added)-(a.opened||a.added));
  return list.sort(by)}
const FL={all:'ALL',reading:'READING',unread:'NEW',finished:'FINISHED'},SL={recent:'RECENT',title:'TITLE',author:'AUTHOR',progress:'PROGRESS'};
export function renderLib(books){all=books.filter(b=>!b.hiddenCopy);shown=sorted();
  const n=all.length,rd=all.filter(b=>status(b)==='reading').length,fin=all.filter(b=>status(b)==='finished').length;
  $('#mrSum').textContent=`${pad2(n)} BOOK${n===1?'':'S'} · ${pad2(rd)} IN PROGRESS · ${pad2(fin)} FINISHED`;
  const narrowed=filter!=='all'||!!query;$('#mrFilt').hidden=!narrowed||!n;
  $('#mrFiltT').textContent=`SHOWING ${FL[filter]}${query?` · “${query.toUpperCase()}”`:''} · ${shown.length} OF ${n}`;
  $('#mrEmpty').hidden=n>0;$('#mrNone').hidden=!n||shown.length>0;$('#bmCount').textContent=`${n} book${n===1?'':'s'} · filter · sort · community`;
  $$('#mrShelfSheet [data-mf]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mf===filter));
  $$('#mrShelfSheet [data-ms]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.ms===(H.S.sort||'recent')));
  const ids=new Set(all.map(b=>b.id));for(const id of [...recs.keys()])if(!ids.has(id))disposeRec(id);
  if(sel.id&&!shown.some(b=>b.id===sel.id)){sel={id:null,t0:0};B.classList.remove('mr-sel');$('#mrPop').classList.remove('on');$('#mrGrid').classList.remove('picked')}
  const grid=$('#mrGrid');cells.forEach(c=>io.unobserve(c.el));grid.querySelectorAll('.mr-bk').forEach(e=>e.remove());
  cells=shown.map((b,i)=>{const I=info(b),el=document.createElement('div');el.className='mr-bk'+(b.id===sel.id?' on':'');el.dataset.id=b.id;el.setAttribute('role','button');el.tabIndex=0;
    el.setAttribute('aria-label',`${b.title}, ${I.line}`);
    el.innerHTML=`<canvas aria-hidden="true"></canvas><b>${H.esc(b.title)}</b><i>${I.line}</i>`;grid.insertBefore(el,$('#mrPop'));
    const cv=el.firstChild,c={el,cv,g:cv.getContext('2d'),b,i,vis:true};el.__cell=c;io.observe(el);makeRec(b);return c});
  grid.classList.toggle('picked',!!sel.id)}

/* ---------- the menu: Lob (Paperlight/paperlight menu6 pitch 2) ----------
   Five drops leave the blob in arcs, the bottom word first, and land as a short bar under each centred word; the word drops in on a spring.
   Closing: each bar rounds back into a drop and they all fly home. */
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const spring=x=>1-Math.exp(-6*x)*Math.cos(11*x);
const rowTop=(G,i)=>G.st+150*G.u+i*86*G.u, barY=(G,i)=>rowTop(G,i)+56*G.u, TITLE=G=>G.st+108*G.u;   // matches #mrMenu .bm in css/mr-lib.css
const TI=i=>.1+(4-i)*.11,DI=i=>.4+.05*(4-i);
let menuOpen=false,mT=-99;const mK=[0,0,0,0,0],mL=[0,0,0,0,0];
function rowState(i,t){
  if(reduced())return menuOpen?{k:1,land:9,word:1,drop:0}:{k:0,land:-1,word:0,drop:0};
  const s=t-mT;
  if(menuOpen){const k=E(s,TI(i),DI(i)),land=k>=1?s-TI(i)-DI(i):-1;return {k,land,word:land<0?0:smooth(E(land,0,.25)),drop:land<0?0:12*(1-spring(E(land,0,.55)))}}
  const hold=mL[i]?.12:0,k=mK[i]*(1-inout(E(s,hold+i*.04,.42)));
  return {k,land:mL[i]&&s<hold?-2:-1,shrink:E(s,0,.12),word:mL[i]?1-smooth(E(s,0,.2)):0,drop:0}}
export function setMenu(on){if(on===menuOpen)return;const t=now();
  if(on)clearSel();else for(let i=0;i<5;i++){const r=rowState(i,t);mK[i]=r.k;mL[i]=r.land>=0?1:0}
  menuOpen=on;mT=t;B.classList.toggle('bopen',on);$('#mrBlobBtn').setAttribute('aria-expanded',on);$('#mrBlobBtn').setAttribute('aria-label',on?'Close menu':'Menu')}
function menuNow(on){setMenu(on);mK.fill(0);mL.fill(0)}

/* ---------- Library and Settings: the roller blind (menu8 pitch 2) ----------
   The tapped word glides up to be the title; its bar widens to both edges, then a black page unrolls down from it.
   The page is the real sheet (#mrShelfSheet, #libSheet, and any sheet opened from them), shaped by --bt --bx --bh --br. Tapping the title rolls it back up. */
let bl=null;
const blK=t=>{if(!bl)return 0;if(reduced())return bl.dir>0?1:0;const s=t-bl.t0;
  return bl.dir>0?lerp(bl.k0,1,inout(E(s,0,Math.max(.1,1.15*(1-bl.k0))))):bl.k0*(1-inout(E(s,0,Math.max(.1,.75*bl.k0))))};
function blind(i,open){bl={row:i,t0:now(),dir:1,k0:0,seen:false};B.classList.add('mr-blinding');$$('#mrMenu .bm').forEach((r,j)=>r.classList.toggle('cur',j===i));open()}
function blindBack(then){if(!bl||bl.dir<0)return;const t=now();bl.k0=blK(t);bl.t0=t;bl.dir=-1;bl.then=then}
function blindEnd(){bl=null;B.classList.remove('mr-blinding');$$('#mrMenu .bm').forEach(r=>{r.classList.remove('cur');r.style.transform=''})}
function stepBlind(t,G){if(!bl)return;
  const open=!!document.querySelector('.sheet.open');if(open)bl.seen=true;
  /* the sheet was closed some other way (Reading look, a restore...): put everything away at once */
  if(bl.dir>0&&bl.seen&&!open){blindEnd();menuNow(false);return}
  const k=blK(t),i=bl.row,u=G.u,off=(TITLE(G)-rowTop(G,i))*k,e1=smooth(E(k,0,.55)),e2=smooth(E(k,.2,.8)),bt=barY(G,i)+off-2.3*u;
  $$('#mrMenu .bm')[i].style.transform=`translateY(${off}px)`;
  const st=B.style;st.setProperty('--bt',bt+'px');st.setProperty('--bx',lerp(G.W/2-14*u,0,e1)+'px');st.setProperty('--bh',lerp(4.6*u,G.H-bt+2,e2)+'px');st.setProperty('--br',lerp(2.3*u,0,e1)+'px');
  if(bl.dir<0&&k<=0){const then=bl.then;blindEnd();H.closeSheets();then?.()}}

let gooSig='';
function drawGoo(t,G){const cv=$('#mrGoo'),p=DPR(),g=cv.getContext('2d');if(cv.width!==Math.round(G.W*p)||cv.height!==Math.round(G.H*p)){cv.width=Math.round(G.W*p);cv.height=Math.round(G.H*p);gooSig=''}
  stepBlind(t,G);
  const show=introT()>=HANDOFF&&!document.querySelector('canvas.mr-leave'),bc=blobCentre();if(!show||!bc){if(gooSig!=='none'){g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);gooSig='none'}return}
  const still=reduced(),u=G.u,cx=G.ox+180*u,rows=$$('#mrMenu .bm'),base=blobDots(still?0:t,1,15),live=[],bars=[],bk=blK(t),fade=1-smooth(E(bk,0,.5));
  let busy=!menuOpen||!!bl&&(bl.dir<0||bk<1);
  rows.forEach((el,i)=>{const r=rowState(i,t),[dx,dy,rr]=base[i],x0=bc[0]+dx*u,y0=bc[1]+dy*u,r0=rr*u,by=barY(G,i),f=bl&&i!==bl.row?fade:1;
    el.style.opacity=r.word*f;if(!bl||i!==bl.row)el.style.transform=r.drop?`translateY(${-r.drop*u}px)`:'';
    if(r.land<9&&r.k<1||r.land>=0&&r.land<.6)busy=true;
    if(r.k<=0){if(!menuOpen)live.push([x0,y0,r0]);return}
    if(r.land>=0||r.land===-2){if(bl&&i===bl.row)return;const a=r.land===-2?r.shrink:0,w=r.land>=0?lerp(15,28,spring(E(r.land,0,.5))):lerp(28,15,a),h=r.land>=0?lerp(15,4.6,smooth(E(r.land,0,.16))):lerp(4.6,15,a);
      bars.push([cx-w*u/2,by-h*u/2,w*u,h*u,f]);return}
    const side=i%2?1:-1,hop=Math.abs(by-y0)*.35+55*u,pos=q=>[lerp(x0,cx,q)+side*48*u*Math.sin(Math.PI*q),lerp(y0,by,q)-4*hop*q*(1-q)],
      [x,y]=pos(r.k),[tx,ty]=pos(Math.max(0,r.k-.06)),rad=lerp(r0,7.4*u,r.k);live.push([x,y,rad],[tx,ty,rad*.62])});
  /* open and settled: nothing moves, so draw it once */
  const sig='open'+G.W+G.H+(bl?bl.row:'')+NIGHT;if(!busy&&gooSig===sig)return;
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);g.setTransform(p,0,0,p,0,0);
  g.fillStyle=pal().ink;for(const[x,y,w,h,a]of bars){if(a<=0)continue;g.globalAlpha=a;g.beginPath();g.roundRect(x,y,w,h,Math.min(w,h)/2);g.fill()}g.globalAlpha=1;
  goo(g,live,u);gooSig=busy?'':sig}

/* ---------- one loop for the books, the leader line and the blob ---------- */
function frame(){requestAnimationFrame(frame);const lib=$('#lib');if(document.hidden||lib.hidden||B.classList.contains('reading')||B.classList.contains('mr-entering'))return;
  const t=now(),G=geo(),tt=introT();
  if(introAt!=null){if(tt>4.2){introAt=null;B.classList.remove('mr-intro');lib.style.removeProperty('--mr-w');B.style.removeProperty('--mr-lab')}
    else{lib.style.setProperty('--mr-w',smooth(E(tt,3.15,.5)));B.style.setProperty('--mr-lab',smooth(E(tt,LAB_AT,.4)))}}
  for(const c of cells)if(c.vis)try{drawCell(c,t,G)}catch(e){}
  const ldr=$('#mrLdr'),pop=$('#mrPop'),c=sel.id&&cells.find(x=>x.b.id===sel.id);
  if(c&&c.anchor){const gr=$('#mrGrid').getBoundingClientRect(),cr=c.cv.getBoundingClientRect(),k=cr.width/156,x=cr.left-gr.left+c.anchor[0]*k,y=cr.top-gr.top+c.anchor[1]*k,
    pl=pop.offsetLeft,pt=pop.offsetTop,pw=pop.offsetWidth,r=pop.dataset.side==='r',ex=r?pl:pl+pw,u=G.u;
    ldr.querySelector('polyline').setAttribute('points',`${x},${y} ${r?ex-10*u:ex+10*u},${y} ${ex},${pt+20*u}`);ldr.querySelector('polyline').setAttribute('stroke-width',.7*u);
    const dot=ldr.querySelector('circle');dot.setAttribute('cx',ex);dot.setAttribute('cy',pt+20*u);dot.setAttribute('r',1.8*u);ldr.classList.add('on')}else ldr.classList.remove('on');
  drawGoo(t,G)}

/* ---------- night mode: DAY · NIGHT in the header; the change spreads from it in printed dots (a view transition clipped to a halftone) ---------- */
function togBar(){const t=$('#mrTog');if(!t)return;const s=t.querySelectorAll('span')[NIGHT?1:0];t.style.setProperty('--tx',(s.offsetLeft+s.offsetWidth/2)+'px')}
function applyNight(on){NIGHT=on;document.documentElement.classList.toggle('mr-night',on);const t=$('#mrTog');t?.setAttribute('aria-pressed',on);togBar();
  if(!$('#mrOpen')&&!B.classList.contains('reading'))document.querySelector('meta[name=theme-color]').content=pal().bg}
function toggleNight(){const on=!NIGHT;H.S.night=on;H.save();
  if(!document.startViewTransition||reduced())return applyNight(on);
  const r=$('#mrTog').getBoundingClientRect(),ox=r.left+r.width/2,oy=r.top+r.height/2,root=document.documentElement,W=innerWidth,Hh=innerHeight,
    D=Math.max(...[[0,0],[W,0],[0,Hh],[W,Hh]].map(([x,y])=>Math.hypot(x-ox,y-oy))),S=11,DUR=.95;
  const clip=e=>{const f=(e*1.25-.237)*D-8;let p=f>0?`M${(ox-f).toFixed(1)},${oy.toFixed(1)}a${f.toFixed(1)},${f.toFixed(1)} 0 1,0 ${(2*f).toFixed(1)},0a${f.toFixed(1)},${f.toFixed(1)} 0 1,0 ${(-2*f).toFixed(1)},0`:'M0,0';
    for(let y=S/2;y<Hh+S;y+=S)for(let x=S/2;x<W+S;x+=S){const d=Math.hypot(x-ox,y-oy);if(d<f-12)continue;const rr=cl((e*1.25-d/D)/.25)*8.2;if(rr>.3)p+=`M${(x-rr).toFixed(1)},${y}a${rr.toFixed(1)},${rr.toFixed(1)} 0 1,0 ${(2*rr).toFixed(1)},0a${rr.toFixed(1)},${rr.toFixed(1)} 0 1,0 ${(-2*rr).toFixed(1)},0`}
    root.style.setProperty('--mr-ht',`path("${p}")`)};
  clip(0);root.classList.add('mr-ht');
  /* Safari tints its bar from theme-color and the page background, so both keep the old colour (only html and body: #lib is inside the live new view)
     until the dots have filled the top edge of the screen (its far corner is solid) */
  const old=pal().bg,meta=document.querySelector('meta[name=theme-color]'),hold=[root,B],corner=Math.max(Math.hypot(ox,oy),Math.hypot(W-ox,oy));let held=true;
  const letGo=()=>{if(!held)return;held=false;hold.forEach(el=>el.style.removeProperty('background'));applyNight(on)};
  const vt=document.startViewTransition(()=>{applyNight(on);if(meta)meta.content=old});
  vt.ready.then(()=>{hold.forEach(el=>el.style.background=old);const t0=now();
    (function f(){const e=inout(cl((now()-t0)/DUR));clip(e);if((e*1.25-.237)*D-8>=corner)letGo();if(e<1)requestAnimationFrame(f)})()}).catch(()=>{});
  vt.finished.finally(()=>{letGo();root.classList.remove('mr-ht');root.style.removeProperty('--mr-ht')})}

/* ---------- press and hold a book: "Annotated" (pitches: press and hold, 2).
   The held book lifts out of its cell to the left of a full page; thin leader lines draw from it to each action. ---------- */
let hold=null;
export function holdIn(id){const sh=$('#bookSheet'),cell=cells.find(c=>c.b.id===id),bk=sh.querySelector('.hbk'),svg=sh.querySelector('.hl'),still=reduced();
  hold?.stop();if(!cell)return;const g=bk.getContext('2d');let run=true;
  cell.el.classList.add('held');
  (function f(){if(!run)return;if(!sh.classList.contains('open'))return hold?.stop();if(bk.width!==cell.cv.width){bk.width=bk.height=cell.cv.width}
    g.clearRect(0,0,bk.width,bk.height);g.drawImage(cell.cv,0,0);requestAnimationFrame(f)})();
  /* the book flies from its cell (FLIP: start where the cell is, end where the CSS put it) */
  const a=cell.cv.getBoundingClientRect(),z=bk.getBoundingClientRect(),from=`translate(${a.left-z.left}px,${a.top-z.top}px) scale(${a.width/z.width})`;
  /* leader lines: from the book's right edge, across, down to each action's dot */
  const sr=sh.getBoundingClientRect(),cx=z.left+z.width/2-sr.left,cy=z.top+z.height/2-sr.top,acts=[...sh.querySelectorAll('.hacts button,.hdel')],n=acts.length,u=geo().u;
  svg.setAttribute('viewBox',`0 0 ${sr.width} ${sr.height}`);
  const k=z.width/112,bx=cx+44*u*k/1.65,ys=acts.map((_,j)=>cy-52*u+j*(104*u/Math.max(1,n-1)));
  svg.innerHTML=acts.map((el,j)=>{const r=el.querySelector('b').getBoundingClientRect(),ex=r.left-sr.left-9*u,ey=r.top-sr.top+r.height/2,mx=ex-12*u;
      return `<path pathLength="1" d="M${bx},${ys[j]}H${mx}V${ey}H${ex}"/><circle class="d0" cx="${bx}" cy="${ys[j]}" r="1.8"/><circle class="d1" cx="${ex}" cy="${ey}" r="1.8"/>`}).join('')
    +[[-1,-1],[1,-1],[-1,1],[1,1]].map(([sx,sy])=>{const x=cx+sx*z.width*.4,y=cy+sy*z.height*.4;return `<path class="br" d="M${x-sx*9},${y}H${x}V${y-sy*9}"/>`}).join('');
  const T=(el,kf,o)=>still?null:el.animate(kf,{fill:'both',easing:'cubic-bezier(.65,0,.35,1)',...o});
  T(sh.querySelector('.hbg'),[{opacity:0},{opacity:1}],{duration:380});
  T(bk,[{transform:from},{transform:'none'}],{duration:620});
  T(sh.querySelector('.hh'),[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:400,delay:280});
  svg.querySelectorAll('path:not(.br)').forEach((p,j)=>T(p,[{strokeDashoffset:1},{strokeDashoffset:0}],{duration:420,delay:380+j*60}));
  svg.querySelectorAll('.d0,.br').forEach(p=>T(p,[{opacity:0},{opacity:1}],{duration:200,delay:380}));
  svg.querySelectorAll('.d1').forEach((p,j)=>T(p,[{opacity:0},{opacity:1}],{duration:160,delay:700+j*60}));
  acts.forEach((el,j)=>T(el,[{opacity:0,transform:'translateX(-6px)'},{opacity:1,transform:'none'}],{duration:300,delay:720+j*60,easing:'ease-out'}));
  hold={from,stop(){run=false;cell.el.classList.remove('held');hold=null}}}
/* CLOSE: everything fades and the book flies back into its cell, then the sheet closes */
export function holdOut(done){const sh=$('#bookSheet');if(!hold||reduced())return done();const h=hold,o={fill:'both',duration:420,easing:'cubic-bezier(.65,0,.35,1)'};
  [sh.querySelector('.hh'),sh.querySelector('.hl'),...sh.querySelectorAll('.hacts button,.hdel')].forEach(el=>el.animate([{opacity:1},{opacity:0}],{...o,duration:180}));
  sh.querySelector('.hbg').animate([{opacity:1},{opacity:0}],{...o,delay:120});
  sh.querySelector('.hbk').animate([{transform:'none'},{transform:h.from}],o).finished.then(()=>{done();sh.getAnimations({subtree:true}).forEach(a=>a.cancel())})}

function setUnits(){togBar();const G=geo();document.documentElement.style.setProperty('--u',G.u+'px');document.documentElement.style.setProperty('--ox',G.ox+'px')}

export function initLib(hooks){H=hooks;applyNight(!!H.S.night);$('#mrTog').onclick=toggleNight;document.fonts?.ready.then(togBar);setUnits();addEventListener('resize',setUnits);three().catch(e=>console.warn('three',e));
  const grid=$('#mrGrid');let lp=null,lpFired=false;
  grid.addEventListener('pointerdown',e=>{const c=e.target.closest('.mr-bk');if(!c)return;lpFired=false;clearTimeout(lp);lp=setTimeout(()=>{lpFired=true;H.options(c.dataset.id)},520)});
  ['pointerup','pointercancel','pointerleave'].forEach(t=>grid.addEventListener(t,()=>clearTimeout(lp)));
  $('#lib').addEventListener('scroll',()=>clearTimeout(lp),{passive:true});
  grid.addEventListener('contextmenu',e=>{if(e.target.closest('.mr-bk'))e.preventDefault()});
  grid.addEventListener('click',e=>{if(lpFired){lpFired=false;return}
    if(e.target.closest('[data-close]'))return select(sel.id);
    const rd=e.target.closest('[data-read]');if(rd){const b=all.find(x=>x.id===sel.id);if(b)H.read(b,rd.querySelector('b'));return}
    if(e.target.closest('#mrPop'))return;
    const c=e.target.closest('.mr-bk');if(c)return select(c.dataset.id);if(sel.id)select(sel.id)});
  grid.addEventListener('keydown',e=>{if(e.key==='Enter'){const c=e.target.closest('.mr-bk');if(c)select(c.dataset.id)}});
  $('#lib').addEventListener('click',e=>{if(sel.id&&!e.target.closest('#mrGrid'))select(sel.id)});
  /* menu */
  const closeAll=()=>bl?blindBack(()=>setMenu(false)):setMenu(false);
  $('#mrBlobBtn').onclick=()=>setMenu(!menuOpen);$('#bClose').onclick=closeAll;
  addEventListener('keydown',e=>{if(e.key==='Escape'){if(menuOpen)closeAll();else if(sel.id)select(sel.id)}});
  $('#mrMenu').addEventListener('click',e=>{const r=e.target.closest('[data-bm]');
    if(bl){if(r?.classList.contains('cur'))blindBack();return}   // the title takes you back to the menu
    const a=r?.dataset.bm,i=$$('#mrMenu .bm').indexOf(r);
    if(a==='lib')return blind(i,()=>H.openSheet('mrShelfSheet'));
    if(a==='set')return blind(i,()=>H.settings());
    setMenu(false);if(!r)return;
    if(a==='add')return H.add();   // the file picker must open inside the tap itself (iPhone)
    if(a==='find'){$('#mrFind').hidden=false;$('#q').focus();$('#lib').scrollTo({top:0});return}
    if(a==='snd')setTimeout(H.sounds,260)});
  /* search */
  $('#q').addEventListener('input',e=>{query=e.target.value.trim();renderLib(all)});
  const clearAll=()=>{query='';filter='all';$('#q').value='';$('#mrFind').hidden=true;renderLib(all)};
  $('#mrFindX').onclick=clearAll;$('#mrFiltX').onclick=clearAll;
  /* the Library sheet: filter, sort, community shelf */
  $('#mrShelfSheet').addEventListener('click',e=>{const f=e.target.closest('[data-mf]'),s=e.target.closest('[data-ms]');
    if(f){filter=f.dataset.mf;renderLib(all)}if(s){H.S.sort=s.dataset.ms;H.save();renderLib(all)}
    if(e.target.closest('[data-mcomm]')){H.closeSheets(true);H.community()}});
  $('#mrEmptyAdd').onclick=()=>H.add();$('#mrEmptySample').onclick=()=>H.addSamples();
  requestAnimationFrame(frame)}
export {forgetCover};
