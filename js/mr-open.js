/* m-reader opening, in white on matte black: the folded-plane mark, "m-reader" and the SIG readout play;
   then the black pulls in from every edge straight down to the menu spot and opens into the wobbling blob.
   The library fades in underneath (js/mr-lib.js) once the black lands, on the same clock. Tap anywhere to skip. */
import {TAU,cl,E,lerp,inout,smooth,DPR,now,geo,blobDots,goo,blobCentre} from './mr-blob.js';

const FG='#f2f0ea',BG='#181818';   // the opening plays in white on matte black
const ratchet=(x,n)=>{x=cl(x);if(x>=1)return 1;const y=x*n,i=Math.floor(y);return (i+inout(cl((y-i)*3)))/n};
const mono=(g,px)=>{g.font=`400 ${px}px "Martian Mono",monospace`;g.letterSpacing='0px'};
/* placement and size, in design units (the screen is 360 wide). tools/opening-tuner.html changes these live */
export const LAYOUT={logoX:99.5,logoY:264.5,logoSize:161,titleX:180,titleY:475,titleSize:14,titleSpacing:14,barY:242,barWidth:168,barText:4};
let X0,Y0,S,NY,FONT,TRE,TX;
const WORD='m-reader',OPEN_DUR=2.9;
/* after T2 the black pulls in to the menu spot (S0 s), rests as a ball, then opens into the blob by END.
   LEAD: the library's intro clock runs this far ahead of T2, so its books start fading in as the black lands */
export const T2=3.2,S0=.8,OPENS=S0+.25,END=T2+OPENS+.7,LEAD=2.75-S0;
/* on the library's intro clock: when the MENU label starts to show (just after the blob starts to open), and when the library's own blob takes over */
export const LAB_AT=LEAD+OPENS+.15,HANDOFF=LEAD+END-T2;

function brackets(g,t,t0,[x,y,w,h]){const e=inout(E(t,t0,.5)),q=(1-e)*18,l=9;if(e<=0)return;g.save();g.globalAlpha=e;g.strokeStyle=FG;g.lineWidth=.8;
  [[x-q,y-q,1,1],[x+w+q,y-q,-1,1],[x-q,y+h+q,1,-1],[x+w+q,y+h+q,-1,-1]].forEach(([a,b,sx,sy])=>{g.beginPath();g.moveTo(a,b+l*sy);g.lineTo(a,b);g.lineTo(a+l*sx,b);g.stroke()});g.restore()}
function mark(c,t){const N=22,C=[X0+S,Y0+S],q=ratchet(E(t,1.35,1.2),8);c.strokeStyle=FG;c.lineJoin='miter';c.lineCap='butt';
  for(let k=0;k<=N;k++){const s=k/N,y=Y0+S*s,p=E(t,.15+k*.035,.4);if(p<=0)continue;const F=[X0+S-S*.9*s*q,y],l=F[0]-X0+Math.hypot(C[0]-F[0],C[1]-F[1]);
   c.lineWidth=.45+3.6*s**1.4;c.setLineDash([l*inout(p),9999]);c.beginPath();c.moveTo(X0,y);c.lineTo(F[0],F[1]);c.lineTo(C[0],C[1]);c.stroke()}
  c.setLineDash([]);brackets(c,t,1.9,[X0,Y0,S,S])}
function xs(c,str,font,tr){c.font=font;const w=[...str].map(ch=>c.measureText(ch).width),tot=w.reduce((a,b)=>a+b,0)+tr*(str.length-1);let x=TX-tot/2;return w.map(wi=>{const r=x;x+=wi+tr;return r})}
const T0=1.35,STEP=.15,K=t=>ratchet(E(t,T0,STEP*8),8),NC=t=>Math.floor(K(t)*8+1e-6);
function nameAt(c,t,a=1){c.font=FONT;const w=[...WORD].map(ch=>c.measureText(ch).width),sum=w.reduce((x,y)=>x+y,0),trS=Math.min(40,(310-sum)/7),X=xs(c,WORD,FONT,lerp(trS,TRE,K(t)));
  c.fillStyle=FG;c.textAlign='left';c.globalAlpha=a*smooth(E(t,T0,.3));[...WORD].forEach((ch,i)=>c.fillText(ch,X[i],NY));c.globalAlpha=1}
function txt(g,str,x,y,al,a=.6){mono(g,LAYOUT.barText);g.fillStyle=FG;g.globalAlpha=a;g.letterSpacing='.8px';g.textAlign=al;g.fillText(str,x,y);g.letterSpacing='0px';g.globalAlpha=1}
/* the loading bar across the top: "SIG n/8" and "VOL. I" sit just above it, at its two ends */
function hudOpen(c,t,a=1){const {barY:y,barWidth:w,barText:fs}=LAYOUT,x=180-w/2,ty=y-fs-.5;
  txt(c,`SIG ${NC(t)}/8`,x,ty,'left',.6*a);txt(c,'VOL. I',x+w,ty,'right',.6*a);if(a>0){const p=cl(t/OPEN_DUR);c.fillStyle=FG;c.globalAlpha=.15*a;c.fillRect(x,y,w,1);c.globalAlpha=a;c.fillRect(x,y,Math.round(12*p)/12*w,1)}c.globalAlpha=1}
function paintOpen(c,t){mark(c,t);nameAt(c,t);hudOpen(c,t)}
export function tune(o={}){Object.assign(LAYOUT,o);const L=LAYOUT;X0=L.logoX;Y0=L.logoY;S=L.logoSize;NY=L.titleY;TX=L.titleX;TRE=L.titleSpacing;FONT=`100 ${L.titleSize}px Genos`}
tune();

/* fine grain for the matte black, and the last frame of the opening (kept to pull in with the black) */
const GRAIN=document.createElement('canvas'),SNAP=document.createElement('canvas');let snapAt='';
function grain(w,h){if(GRAIN.width===w&&GRAIN.height===h)return GRAIN;GRAIN.width=w;GRAIN.height=h;const g=GRAIN.getContext('2d');let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647;
  for(const c of ['rgba(255,255,255,.07)','rgba(0,0,0,.25)']){g.fillStyle=c;for(let i=0,n=w*h/52;i<n;i++)g.fillRect(r()*w,r()*h,1.4,1.4)}return GRAIN}
function blobAt(c,x,y,r,wob,ph){c.beginPath();for(let i=0;i<=96;i++){const a=i/96*TAU,rr=r+wob*(Math.sin(3*a+ph)*.6+Math.sin(5*a-ph*.8)*.4);i?c.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr):c.moveTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}c.closePath()}

/* one frame at time t (seconds since the opening started). gt = the shared clock the blob turns on */
function draw(cv,g,t,gt){const G=geo(),p=DPR();
  if(cv.width!==Math.round(G.W*p)||cv.height!==Math.round(G.H*p)){cv.width=Math.round(G.W*p);cv.height=Math.round(G.H*p)}
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);
  if(t<T2){g.fillStyle=BG;g.fillRect(0,0,cv.width,cv.height);g.drawImage(grain(cv.width,cv.height),0,0);g.setTransform(p*G.u,0,0,p*G.u,p*G.ox,p*G.st);paintOpen(g,t);return}
  /* the black pulls in from every edge straight to the menu spot (the library shows through around it), then opens into the blob */
  const s=t-T2,bc=blobCentre()||[G.ox+180*G.u,G.H-60*G.u],R=15*G.u;g.setTransform(p,0,0,p,0,0);
  if(s<S0){const a=smooth(E(s,0,S0)),far=Math.hypot(Math.max(bc[0],G.W-bc[0]),bc[1])+8;
    if(snapAt!==cv.width+'x'+cv.height){snapAt=cv.width+'x'+cv.height;SNAP.width=cv.width;SNAP.height=cv.height;const q=SNAP.getContext('2d');q.setTransform(p*G.u,0,0,p*G.u,p*G.ox,p*G.st);paintOpen(q,T2-.001)}
    g.save();blobAt(g,bc[0],bc[1],lerp(far,R,a),7*G.u*Math.sin(Math.PI*a),s*9);g.fillStyle=BG;g.fill();g.clip();g.drawImage(grain(cv.width,cv.height),0,0,G.W,G.H);
    const sc=lerp(1,.08,smooth(E(s/S0,0,.8))),al=1-smooth(E(s/S0,.05,.5));   // the white marks are pulled in with it and fade
    if(al>0){g.globalAlpha=al;g.drawImage(SNAP,0,0,SNAP.width,SNAP.height,bc[0]*(1-sc),bc[1]*(1-sc),G.W*sc,G.H*sc)}g.restore();return}
  goo(g,blobDots(gt,smooth(E(s,OPENS,.6)),15).map(([dx,dy,rr])=>[bc[0]+dx*G.u,bc[1]+dy*G.u,rr*G.u]),G.u);
}

/* plays the opening on #mrOpen. onStart(tLib) tells the library when (on the shared clock) the transition starts. Resolves when done or skipped. */
export function playOpening({onStart,skipNow=false}={}){
  const cv=document.getElementById('mrOpen'),g=cv.getContext('2d'),t0=now();
  onStart?.(t0+T2-LEAD);
  return new Promise(async res=>{
    const theme=document.querySelector('meta[name=theme-color]');if(theme)theme.content=BG;   // Safari's own bar matches the black while it plays
    /* newer Safari colours its bar from the page itself, so the page stays black (html.mr-dark) until the black starts to shrink */
    const light=()=>{document.documentElement.classList.remove('mr-dark');cv.style.background='transparent'};
    let done=false;const finish=()=>{if(done)return;done=true;light();cv.remove();if(theme)theme.content='#f2f0ea';res()};
    const skip=()=>{onStart?.(now()-99);finish()};
    if(skipNow)return skip();
    cv.addEventListener('pointerdown',skip);
    /* the canvas fonts; wait at most 1.5 s for them */
    const fonts=[FONT,'400 6.5px "Martian Mono"'].map(f=>document.fonts?.load(f));
    draw(cv,g,0,now());
    await Promise.race([Promise.all(fonts).catch(()=>{}),new Promise(r=>setTimeout(r,1500))]);
    if(done)return;
    const s0=now();onStart?.(s0+T2-LEAD);   // the clock starts once the fonts are in
    (function loop(){if(done)return;const gt=now(),t=gt-s0;if(t>=END)return finish();if(t>=T2)light();   // from here the library shows through around the black
    try{draw(cv,g,t,gt)}catch(e){console.warn('opening',e);return skip()}requestAnimationFrame(loop)})();
  });
}
/* debugging: freeze on one frame */
export function openingFrame(t,cv=document.getElementById('mrOpen')){if(cv)draw(cv,cv.getContext('2d'),t,t)}
