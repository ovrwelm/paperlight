/* m-reader opening (pitches/trans.html, round 3 "C · Wedge to Menu (refined)", opening = paintOpen).
   The folded-plane mark, "m-reader" and the SIG readout play; then the lines draw back into their corner, the wedge fills,
   rounds into a ball on the corner point, the ball drops to the menu spot and opens into the wobbling blob.
   The library itself fades in underneath (js/mr-lib.js), on the same clock. Tap anywhere to skip. */
import {TAU,INK,PAPER,cl,E,lerp,inout,smooth,DPR,now,geo,blobDots,goo,blobCentre} from './mr-blob.js';

const ratchet=(x,n)=>{x=cl(x);if(x>=1)return 1;const y=x*n,i=Math.floor(y);return (i+inout(cl((y-i)*3)))/n};
const mono=(g,px)=>{g.font=`400 ${px}px "Martian Mono",monospace`;g.letterSpacing='0px'};
/* placement and size, in design units (the screen is 360 wide). tools/opening-tuner.html changes these live */
export const LAYOUT={logoX:99.5,logoY:134.5,logoSize:161,titleX:180,titleY:345,titleSize:14,titleSpacing:14,barY:51,barWidth:312,barText:6.5};
let X0,Y0,S,NY,FONT,TRE,TX,P0,WRP,WV;
const WORD='m-reader',OPEN_DUR=2.9;
export const T2=3.2,END=T2+3.2;   // transition start; the ball has become the blob at END

function brackets(g,t,t0,[x,y,w,h]){const e=inout(E(t,t0,.5)),q=(1-e)*18,l=9;if(e<=0)return;g.save();g.globalAlpha=e;g.strokeStyle=INK;g.lineWidth=.8;
  [[x-q,y-q,1,1],[x+w+q,y-q,-1,1],[x-q,y+h+q,1,-1],[x+w+q,y+h+q,-1,-1]].forEach(([a,b,sx,sy])=>{g.beginPath();g.moveTo(a,b+l*sy);g.lineTo(a,b);g.lineTo(a+l*sx,b);g.stroke()});g.restore()}
function mark(c,t){const N=22,C=[X0+S,Y0+S],q=ratchet(E(t,1.35,1.2),8);c.strokeStyle=INK;c.lineJoin='miter';c.lineCap='butt';
  for(let k=0;k<=N;k++){const s=k/N,y=Y0+S*s,p=E(t,.15+k*.035,.4);if(p<=0)continue;const F=[X0+S-S*.9*s*q,y],l=F[0]-X0+Math.hypot(C[0]-F[0],C[1]-F[1]);
   c.lineWidth=.45+3.6*s**1.4;c.setLineDash([l*inout(p),9999]);c.beginPath();c.moveTo(X0,y);c.lineTo(F[0],F[1]);c.lineTo(C[0],C[1]);c.stroke()}
  c.setLineDash([]);brackets(c,t,1.9,[X0,Y0,S,S])}
function xs(c,str,font,tr){c.font=font;const w=[...str].map(ch=>c.measureText(ch).width),tot=w.reduce((a,b)=>a+b,0)+tr*(str.length-1);let x=TX-tot/2;return w.map(wi=>{const r=x;x+=wi+tr;return r})}
const T0=1.35,STEP=.15,K=t=>ratchet(E(t,T0,STEP*8),8),NC=t=>Math.floor(K(t)*8+1e-6);
function nameAt(c,t,a=1){c.font=FONT;const w=[...WORD].map(ch=>c.measureText(ch).width),sum=w.reduce((x,y)=>x+y,0),trS=Math.min(40,(310-sum)/7),X=xs(c,WORD,FONT,lerp(trS,TRE,K(t)));
  c.fillStyle=INK;c.textAlign='left';c.globalAlpha=a*smooth(E(t,T0,.3));[...WORD].forEach((ch,i)=>c.fillText(ch,X[i],NY));c.globalAlpha=1}
function txt(g,str,x,y,al,a=.6){mono(g,LAYOUT.barText);g.fillStyle=INK;g.globalAlpha=a;g.letterSpacing='.8px';g.textAlign=al;g.fillText(str,x,y);g.letterSpacing='0px';g.globalAlpha=1}
/* the loading bar across the top: "SIG n/8" and "VOL. I" sit just above it, at its two ends */
function hudOpen(c,t,a=1){const {barY:y,barWidth:w,barText:fs}=LAYOUT,x=180-w/2,ty=y-fs-.5;
  txt(c,`SIG ${NC(t)}/8`,x,ty,'left',.6*a);txt(c,'VOL. I',x+w,ty,'right',.6*a);if(a>0){const p=cl(t/OPEN_DUR);c.fillStyle=INK;c.globalAlpha=.15*a;c.fillRect(x,y,w,1);c.globalAlpha=a;c.fillRect(x,y,Math.round(12*p)/12*w,1)}c.globalAlpha=1}
function paintOpen(c,t){mark(c,t);nameAt(c,t);hudOpen(c,t)}
function corners(c,x,y,w,a){if(a<=0)return;c.save();c.globalAlpha=a;c.strokeStyle=INK;c.lineWidth=.8;const l=9;[[x,y,1,1],[x+w,y,-1,1],[x,y+w,1,-1],[x+w,y+w,-1,-1]].forEach(([p,q,sx,sy])=>{c.beginPath();c.moveTo(p,q+l*sy);c.lineTo(p,q);c.lineTo(p+l*sx,q);c.stroke()});c.restore()}
function lines(c,q,frac=1,rev=false,al=1){if(frac<=0||al<=0)return;const N=22,C=[X0+S,Y0+S];c.save();c.globalAlpha=al;c.strokeStyle=INK;c.lineCap='butt';c.lineJoin='miter';
  for(let k=0;k<=N;k++){const s=k/N,y=Y0+S*s,F=[X0+S-S*.9*s*q,y],p=rev?[C,F,[X0,y]]:[[X0,y],F,C],l=Math.hypot(F[0]-X0,0)+Math.hypot(C[0]-F[0],C[1]-F[1]);
   c.lineWidth=.45+3.6*s**1.4;c.setLineDash([l*frac,9999]);c.beginPath();p.forEach((v,i)=>i?c.lineTo(v[0],v[1]):c.moveTo(v[0],v[1]));c.stroke()}c.restore()}
/* the wedge outline when the lines have drawn back to fraction f, and the same shape as 96 radii so it can melt into a circle */
function wedge(f){const N=22,C=[X0+S,Y0+S],V=[C];for(let k=0;k<=N;k++){const s=k/N,F=[X0+S-S*.9*s,Y0+S*s],d1=Math.hypot(F[0]-C[0],F[1]-C[1]),l=d1+(F[0]-X0),L=f*l;
   V.push(L<=d1?[C[0]+(F[0]-C[0])/d1*L,C[1]+(F[1]-C[1])/d1*L]:[F[0]-(L-d1),F[1]])}return V}
function radial(V,G,n=96){const out=[];for(let j=0;j<n;j++){const a=j/n*TAU,dx=Math.cos(a),dy=Math.sin(a);let best=0;
   for(let e=0;e<V.length;e++){const A=V[e],B=V[(e+1)%V.length],ex=B[0]-A[0],ey=B[1]-A[1],den=dx*ey-dy*ex;if(Math.abs(den)<1e-9)continue;
    const u=((A[0]-G[0])*ey-(A[1]-G[1])*ex)/den,v=((A[0]-G[0])*dy-(A[1]-G[1])*dx)/den;if(u>0&&v>=0&&v<=1)best=Math.max(best,u)}out.push(best)}return out}
const FW=.07;
export function tune(o={}){Object.assign(LAYOUT,o);const L=LAYOUT;X0=L.logoX;Y0=L.logoY;S=L.logoSize;NY=L.titleY;TX=L.titleX;TRE=L.titleSpacing;FONT=`100 ${L.titleSize}px Genos`;
  P0=[X0+S-5.5,Y0+S-5.5];WRP=radial(wedge(FW),P0);WV=wedge(FW)}
tune();

/* one frame at time t (seconds since the opening started). gt = the shared clock the blob turns on */
function draw(cv,g,t,gt){const G=geo(),p=DPR();
  if(cv.width!==Math.round(G.W*p)||cv.height!==Math.round(G.H*p)){cv.width=Math.round(G.W*p);cv.height=Math.round(G.H*p)}
  g.setTransform(p,0,0,p,0,0);g.clearRect(0,0,G.W,G.H);
  if(t<T2){g.fillStyle=PAPER;g.fillRect(0,0,G.W,G.H)}   // after T2 the library shows through
  g.setTransform(p*G.u,0,0,p*G.u,p*G.ox,p*G.st);
  if(t<T2){paintOpen(g,t);return}
  const f=smooth(E(t,T2,.4)),r=E(t,T2+.1,.85)**2,fill=smooth(cl((r-.72)/.28)),lo=cl((r-.9)/.1),
   m1=1-(1-E(t,T2+.95,.4))**3,m2=smooth(E(t,T2+1.3,.85)),m3=smooth(E(t,T2+2.5,.7)),R0=5.5;
  nameAt(g,t,1-f);hudOpen(g,t,1-f);corners(g,X0,Y0,S,1-f);
  if(m2<=0){
   if(fill>0){const fr=lerp(1,FW,r),V=fr>FW+1e-3?wedge(fr):WV;g.save();g.globalAlpha=fill;g.fillStyle=INK;g.beginPath();
    if(m1<=0)V.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));
    else WRP.forEach((d,j)=>{const a=j/WRP.length*TAU,rr=lerp(d,R0,m1),px=P0[0]+rr*Math.cos(a),py=P0[1]+rr*Math.sin(a);j?g.lineTo(px,py):g.moveTo(px,py)});
    g.closePath();g.fill();g.restore()}
   lines(g,1,lerp(1,FW,r),true,1-lo);return}
  /* the ball drops from the corner to the real menu spot, then opens into the blob */
  const bc=blobCentre()||[G.ox+180*G.u,G.st+641*G.u],sx=G.ox+P0[0]*G.u,sy=G.st+P0[1]*G.u,
    x=lerp(sx,bc[0],m2),y=lerp(sy,bc[1],m2),R=lerp(R0,15,m2);
  g.setTransform(p,0,0,p,0,0);goo(g,blobDots(gt,m3,R).map(([dx,dy,rr])=>[x+dx*G.u,y+dy*G.u,rr*G.u]),G.u);
}

/* plays the opening on #mrOpen. onStart(tLib) tells the library when (on the shared clock) the transition starts. Resolves when done or skipped. */
export function playOpening({onStart,skipNow=false}={}){
  const cv=document.getElementById('mrOpen'),g=cv.getContext('2d'),t0=now();
  onStart?.(t0+T2);
  return new Promise(async res=>{
    let done=false;const finish=()=>{if(done)return;done=true;cv.remove();res()};
    const skip=()=>{onStart?.(now()-99);finish()};
    if(skipNow)return skip();
    cv.addEventListener('pointerdown',skip);
    /* the canvas fonts; wait at most 1.5 s for them */
    const fonts=[FONT,'400 6.5px "Martian Mono"'].map(f=>document.fonts?.load(f));
    draw(cv,g,0,now());cv.style.background='transparent';   // the canvas paints its own paper from here on, so the library can show through later
    await Promise.race([Promise.all(fonts).catch(()=>{}),new Promise(r=>setTimeout(r,1500))]);
    if(done)return;
    const s0=now();onStart?.(s0+T2);   // the clock starts once the fonts are in
    (function loop(){if(done)return;const gt=now(),t=gt-s0;if(t>=END)return finish();try{draw(cv,g,t,gt)}catch(e){console.warn('opening',e);return skip()}requestAnimationFrame(loop)})();
  });
}
/* debugging: freeze on one frame */
export function openingFrame(t,cv=document.getElementById('mrOpen')){if(cv)draw(cv,cv.getContext('2d'),t,t)}
