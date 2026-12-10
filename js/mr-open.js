/* m-reader opening, in white on matte black: the folded-plane mark, "m-reader" and the SIG readout play;
   then the loading bar's line spreads to the edges, the screen splits along it, and the lower half pulls in to the menu spot and opens into the wobbling blob.
   The library fades in underneath (js/mr-lib.js) once the black lands, on the same clock. Tap anywhere to skip. */
import {TAU,cl,E,lerp,inout,smooth,DPR,now,geo,blobDots,goo,blobCentre} from './mr-blob.js';

const FG='#f2f0ea',BG='#181818';   // the opening plays in white on matte black
/* the look, as tuned in the blur demo: motion blur on what moves, a light fuzz in the white, a glow as the square seals (at 1.32 s) */
const BLUR=2,GRAIN=.2,GRAIN_SIZE=.5,GLOW=.6,GLOW_AT=1.32-.25,GLOW_LEN=1.2,SEAL=1.32;
const ratchet=(x,n)=>{x=cl(x);if(x>=1)return 1;const y=x*n,i=Math.floor(y);return (i+inout(cl((y-i)*3)))/n};
const mono=(g,px)=>{g.font=`400 ${px}px "Martian Mono",monospace`;g.letterSpacing='0px'};
/* placement and size, in design units (the screen is 360 wide). tools/opening-tuner.html changes these live */
export const LAYOUT={logoX:99.5,logoY:264.5,logoSize:161,titleX:180,titleY:475,titleSize:14,titleSpacing:14,barY:242,barWidth:168,barText:4};
let X0,Y0,S,NY,FONT,TRE,TX;
const WORD='m-reader',OPEN_DUR=2.9;
/* after T2 the bar's line spreads (SPREAD s), the screen splits (from PART_AT) and the lower half pulls in to the menu spot (from SQ_AT);
   the library fades in from S0, the ball opens into the blob from OPENS and the opening is gone at END.
   LEAD: the library's intro clock runs this far ahead of T2, so its books start fading in at S0 */
const SPREAD=.6,PART_AT=SPREAD+.12,PART=1,SQ_AT=PART_AT+.75;
export const T2=3.2,S0=SQ_AT+.4,OPENS=S0+.25,END=T2+OPENS+.7,LEAD=2.75-S0;
/* on the library's intro clock: when the MENU label starts to show (just after the blob starts to open), and when the library's own blob takes over */
export const LAB_AT=LEAD+OPENS+.15,HANDOFF=LEAD+END-T2;

function brackets(g,t,t0,[x,y,w,h]){const e=inout(E(t,t0,.5)),q=(1-e)*18,l=9;if(e<=0)return;g.save();g.globalAlpha=e;g.strokeStyle=FG;g.lineWidth=.8;
  [[x-q,y-q,1,1],[x+w+q,y-q,-1,1],[x-q,y+h+q,1,-1],[x+w+q,y+h+q,-1,-1]].forEach(([a,b,sx,sy])=>{g.beginPath();g.moveTo(a,b+l*sy);g.lineTo(a,b);g.lineTo(a+l*sx,b);g.stroke()});g.restore()}
/* the square: its lines draw in, the right edge grows down and seals the corner together with the bottom line, then the lines fold smoothly into the fan */
function mark(c,t){const N=22,C=[X0+S,Y0+S],q=inout(E(t,1.35,1.2)),front=t<SEAL?Y0+S*smooth(E(t,.35,SEAL-.35)):1e9;c.strokeStyle=FG;c.lineJoin='miter';c.lineCap='butt';
  for(let k=0;k<=N;k++){const s=k/N,y=Y0+S*s,p=E(t,.15+k*.035,.4);if(p<=0)continue;const F=[X0+S-S*.9*s*q,y],l=F[0]-X0+Math.hypot(C[0]-F[0],C[1]-F[1]);
   c.lineWidth=.45+3.6*s**1.4;c.setLineDash([Math.min(l*inout(p),F[0]-X0+Math.max(0,front-y)),9999]);c.beginPath();c.moveTo(X0,y);c.lineTo(F[0],F[1]);c.lineTo(C[0],C[1]);c.stroke()}
  c.setLineDash([]);
  /* once sealed, fill the corner so it closes solid; it narrows as the fold thins the right edge */
  if(t>=SEAL){const w=.45+3.6;c.fillStyle=FG;c.fillRect(C[0]-w/2,C[1]-w/2,w/2+w/2*(1-q),w)}
  brackets(c,t,1.9,[X0,Y0,S,S])}
function xs(c,str,font,tr){c.font=font;const w=[...str].map(ch=>c.measureText(ch).width),tot=w.reduce((a,b)=>a+b,0)+tr*(str.length-1);let x=TX-tot/2;return w.map(wi=>{const r=x;x+=wi+tr;return r})}
const T0=1.35,STEP=.15,K=t=>ratchet(E(t,T0,STEP*8),8),NC=t=>Math.floor(K(t)*8+1e-6);
function nameAt(c,t,a=1){c.font=FONT;const w=[...WORD].map(ch=>c.measureText(ch).width),sum=w.reduce((x,y)=>x+y,0),trS=Math.min(40,(310-sum)/7),X=xs(c,WORD,FONT,lerp(trS,TRE,inout(E(t,T0,STEP*8))));   // the letters close in smoothly
  c.fillStyle=FG;c.textAlign='left';c.globalAlpha=a*smooth(E(t,T0,.3));[...WORD].forEach((ch,i)=>c.fillText(ch,X[i],NY));c.globalAlpha=1}
function txt(g,str,x,y,al,a=.6){mono(g,LAYOUT.barText);g.fillStyle=FG;g.globalAlpha=a;g.letterSpacing='.8px';g.textAlign=al;g.fillText(str,x,y);g.letterSpacing='0px';g.globalAlpha=1}
/* the loading bar across the top: "SIG n/8" and "VOL. I" sit just above it, at its two ends */
function hudOpen(c,t,a=1){const {barY:y,barWidth:w,barText:fs}=LAYOUT,x=180-w/2,ty=y-fs-.5;
  txt(c,`SIG ${NC(t)}/8`,x,ty,'left',.6*a);txt(c,'VOL. I',x+w,ty,'right',.6*a);if(a>0){const p=cl(t/OPEN_DUR);c.fillStyle=FG;c.globalAlpha=.15*a;c.fillRect(x,y,w,1);c.globalAlpha=a;c.fillRect(x,y,Math.round(12*p)/12*w,1)}c.globalAlpha=1}
export function tune(o={}){Object.assign(LAYOUT,o);const L=LAYOUT;X0=L.logoX;Y0=L.logoY;S=L.logoSize;NY=L.titleY;TX=L.titleX;TRE=L.titleSpacing;FONT=`100 ${L.titleSize}px Genos`}
tune();

/* the white parts are drawn on their own layer (L), only inside the band from the loading bar to the title.
   While something moves, 14 moments over the last 1/9 s are averaged at half size (a slow shutter), so only moving things smear */
const mk=()=>document.createElement('canvas'),L=mk(),LH=mk(),ACC=mk(),AH=mk(),LG=mk(),S1=mk(),S2=mk(),NOISE=mk(),SNAP=mk();let sized='';
function size(w,h){if(sized===w+'x'+h)return;sized=w+'x'+h;for(const c of [L,ACC,LG,S1,S2,SNAP]){c.width=w;c.height=h}for(const c of [LH,AH]){c.width=w/2;c.height=h/2}
  const cell=Math.max(1,GRAIN_SIZE*DPR()),nw=Math.ceil(w/cell),nh=Math.ceil(h/cell);NOISE.width=nw;NOISE.height=nh;   // the fuzz: light specks, mostly near white
  const g=NOISE.getContext('2d'),im=g.createImageData(nw,nh),d=im.data;let s=13;const r=()=>(s=(s*16807)%2147483647)/2147483647;
  for(let i=0;i<d.length;i+=4){const v=255*(1-.6*r()*r());d[i]=d[i+1]=d[i+2]=v;d[i+3]=255}g.putImageData(im,0,0)}
function band(G,p){const y0=Math.max(0,Math.floor((G.st+(LAYOUT.barY-LAYOUT.barText-8)*G.u)*p));return [y0,Math.ceil((G.st+(LAYOUT.titleY+10)*G.u)*p)-y0]}
function paint(dst,t,G,p,[y0,bh],k=1,parts=[mark,nameAt,hudOpen]){const c=dst.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,y0*k,dst.width,bh*k);
  if(t>=0){c.setTransform(p*G.u*k,0,0,p*G.u*k,p*G.ox*k,p*G.st*k);for(const f of parts)f(c,t)}c.setTransform(1,0,0,1,0,0);return dst}
/* nothing changes between a and b (everything here only moves forward, so equal ends mean no motion in between) */
const look=t=>[t<SEAL+.01?Math.round(t*1e3):-1,E(t,1.35,1.2).toFixed(4),E(t,1.35,.3).toFixed(3),E(t,1.9,.5).toFixed(3),Math.round(12*cl(t/OPEN_DUR)),NC(t)].join();
function whites(t,G,p){const B=band(G,p),[y0,bh]=B,SH=BLUR/18,cp=(dst,src,k1,k2)=>dst.getContext('2d').drawImage(src,0,y0*k1,src.width,bh*k1,0,y0*k2,dst.width,bh*k2);
  let out;if(look(Math.max(0,t-SH))===look(t))out=paint(L,t,G,p,B);
  else{const N=Math.min(14,Math.ceil(9*BLUR)),ah=AH.getContext('2d');ah.clearRect(0,y0/2,AH.width,bh/2);
    for(let j=0;j<N;j++){ah.globalAlpha=1/(j+1);cp(AH,paint(LH,t-j*SH/N,G,p,B,.5),.5,.5)}ah.globalAlpha=1;
    ACC.getContext('2d').clearRect(0,y0,ACC.width,bh);cp(ACC,AH,.5,1);out=ACC}
  const c=out.getContext('2d'),cell=NOISE.width?out.width/NOISE.width:1;c.save();c.globalCompositeOperation='source-atop';c.globalAlpha=.45*GRAIN;   // the fuzz goes into the white only
  c.drawImage(NOISE,0,y0/cell,NOISE.width,bh/cell,0,y0,out.width,bh);c.restore();return [out,B]}
/* soft copy of a layer: shrink it, then stretch it back up (Safari's canvas has no blur filter) */
function soft(g,src,r,p,al){const k=r*p/1.3,k1=Math.sqrt(k),w1=Math.max(1,Math.round(src.width/k1)),h1=Math.max(1,Math.round(src.height/k1)),w2=Math.max(1,Math.round(src.width/k)),h2=Math.max(1,Math.round(src.height/k));
  const a=S1.getContext('2d'),b=S2.getContext('2d');a.clearRect(0,0,w1+2,h1+2);a.drawImage(src,0,0,w1,h1);b.clearRect(0,0,w2+2,h2+2);b.drawImage(S1,0,0,w1,h1,0,0,w2,h2);
  g.globalAlpha=al;g.drawImage(S2,0,0,w2,h2,0,0,src.width,src.height);g.globalAlpha=1}
/* the glow as the square seals: rises fast, then fades over the rest of its length */
function glow(g,t,G,p){const x=(t-GLOW_AT)/GLOW_LEN;if(x<=0||x>=1)return;const k=GLOW*(x<.2?smooth(x/.2):1-smooth((x-.2)/.8));
  paint(LG,t,G,p,band(G,p),1,[mark]);g.globalCompositeOperation='lighter';soft(g,LG,6,p,Math.min(1,.55*k));soft(g,LG,18,p,Math.min(1,.45*k));g.globalCompositeOperation='source-over'}
/* fine speckle that makes the black matte */
const GRAINC=mk();
function grain(w,h){if(GRAINC.width===w&&GRAINC.height===h)return GRAINC;GRAINC.width=w;GRAINC.height=h;const g=GRAINC.getContext('2d');let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647;
  for(const c of ['rgba(255,255,255,.07)','rgba(0,0,0,.25)']){g.fillStyle=c;for(let i=0,n=w*h/52;i<n;i++)g.fillRect(r()*w,r()*h,1.4,1.4)}return GRAINC}

/* one frame at time t (seconds since the opening started). gt = the shared clock the blob turns on */
function draw(cv,g,t,gt){const G=geo(),p=DPR();
  if(cv.width!==Math.round(G.W*p)||cv.height!==Math.round(G.H*p)){cv.width=Math.round(G.W*p);cv.height=Math.round(G.H*p)}
  size(cv.width,cv.height);g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);
  if(t<T2){g.fillStyle=BG;g.fillRect(0,0,cv.width,cv.height);g.globalAlpha=smooth(E(t,0,.4));g.drawImage(grain(cv.width,cv.height),0,0);g.globalAlpha=1;const [w,[y0,bh]]=whites(t,G,p);g.drawImage(w,0,y0,w.width,bh,0,y0,w.width,bh);glow(g,t,G,p);return}
  /* the loading bar's line spreads out to both edges, then the screen splits along it: the top half lifts away,
     the bottom half (logo and title still on it) slides down and pulls in to the menu spot, then opens into the blob */
  const s=t-T2,bc=blobCentre()||[G.ox+180*G.u,G.H-60*G.u],R=15*G.u,{W,H,u}=G,[CX,CY]=bc;g.setTransform(p,0,0,p,0,0);
  if(s<SQ_AT+.55){
    if(SNAP.dataset.at!==sized){SNAP.dataset.at=sized;const q=SNAP.getContext('2d');q.fillStyle=BG;q.fillRect(0,0,SNAP.width,SNAP.height);q.drawImage(grain(SNAP.width,SNAP.height),0,0);
      const [w,[y0,bh]]=whites(T2-.001,G,p);q.drawImage(w,0,y0,w.width,bh,0,y0,w.width,bh)}
    const BY=G.st+LAYOUT.barY*u,BX0=G.ox+(180-LAYOUT.barWidth/2)*u,BX1=G.ox+(180+LAYOUT.barWidth/2)*u,
      e=inout(E(s,0,SPREAD)),ox=E(s,PART_AT,PART),o=inout(ox),bow=20*u*Math.sin(Math.PI*ox),ks=inout(E(s,SQ_AT,.55)),
      yu=BY+.8-o*(BY+30),top=BY-.8+o*(CY-R-BY),x0=lerp(0,CX-R,ks),x1=lerp(W,CX+R,ks),bot=lerp(H+2,CY+R,ks),rad=R*ks,b=bow*(1-ks),mx=(x0+x1)/2;
    const upper=()=>{g.beginPath();g.moveTo(0,-60);g.lineTo(W,-60);g.lineTo(W,yu);g.quadraticCurveTo(W/2,yu+2*bow,0,yu);g.closePath()},
      lower=()=>{g.beginPath();g.moveTo(x0+rad,top);g.quadraticCurveTo(mx,top-2*b,x1-rad,top);g.arcTo(x1,top,x1,top+rad,rad);g.lineTo(x1,bot-rad);g.arcTo(x1,bot,x1-rad,bot,rad);g.lineTo(x0+rad,bot);g.arcTo(x0,bot,x0,bot-rad,rad);g.lineTo(x0,top+rad);g.arcTo(x0,top,x0+rad,top,rad);g.closePath()};
    const hud=E(s,0,.3);   // the SIG / VOL. I readout fades out as the line spreads
    for(const path of [upper,lower]){g.save();path();g.clip();g.drawImage(SNAP,0,0,W,H);
      if(hud>0){g.beginPath();g.rect(0,BY-8*u,W,7.6*u);g.clip();g.globalAlpha=hud;g.fillStyle=BG;g.fillRect(0,0,W,H);g.drawImage(grain(cv.width,cv.height),0,0,W,H)}g.restore()}
    g.fillStyle=g.strokeStyle=FG;g.lineWidth=u;
    if(ox<=0)g.fillRect(lerp(BX0,-1,e),BY,lerp(BX1-BX0,W+2,e),u);   // the line spreads both ways to the edges
    else{const al=1-E(s,PART_AT+.25,.4);if(al>0){g.globalAlpha=al;g.beginPath();g.moveTo(0,yu);g.quadraticCurveTo(W/2,yu+2*bow,W,yu);g.moveTo(0,top);g.quadraticCurveTo(mx,top-2*b,W,top);g.stroke();g.globalAlpha=1}}
    return}
  goo(g,blobDots(gt,smooth(E(s,OPENS,.6)),15).map(([dx,dy,rr])=>[bc[0]+dx*G.u,bc[1]+dy*G.u,rr*G.u]),G.u);
}

/* true once the split's top half has lifted fully off the screen (s = seconds since T2) */
function topGone(s){const G=geo(),BY=G.st+LAYOUT.barY*G.u;return inout(E(s,PART_AT,PART))*(BY+30)>=BY+.8}

/* plays the opening on #mrOpen. onStart(tLib) tells the library when (on the shared clock) the transition starts. Resolves when done or skipped. */
export function playOpening({onStart,skipNow=false}={}){
  const cv=document.getElementById('mrOpen'),g=cv.getContext('2d'),t0=now();
  onStart?.(t0+T2-LEAD);
  return new Promise(async res=>{
    const theme=document.querySelector('meta[name=theme-color]');if(theme)theme.content=BG;   // Safari's own bar matches the black while it plays
    /* newer Safari colours its bar from the page itself, so the page stays black (html.mr-dark) until the top half has lifted off the screen */
    const lib=()=>document.documentElement.classList.contains('mr-night')?'#2a2a29':'#f2f0ea',light=()=>{document.documentElement.classList.remove('mr-dark');cv.style.background='transparent';if(theme)theme.content=lib()};
    let done=false;const finish=()=>{if(done)return;done=true;light();cv.remove();if(theme)theme.content=lib();res()};
    const skip=()=>{onStart?.(now()-99);finish()};
    if(skipNow)return skip();
    cv.addEventListener('pointerdown',skip);
    /* the canvas fonts; wait at most 1.5 s for them */
    const fonts=[FONT,'400 6.5px "Martian Mono"'].map(f=>document.fonts?.load(f));
    draw(cv,g,0,now());
    await Promise.race([Promise.all(fonts).catch(()=>{}),new Promise(r=>setTimeout(r,1500))]);
    if(done)return;
    const s0=now();onStart?.(s0+T2-LEAD);   // the clock starts once the fonts are in
    (function loop(){if(done)return;const gt=now(),t=gt-s0;if(t>=END)return finish();if(t>=T2)cv.style.background='transparent';if(topGone(t-T2))light();   // from T2 the library shows through around the black
    try{draw(cv,g,t,gt)}catch(e){console.warn('opening',e);return skip()}requestAnimationFrame(loop)})();
  });
}
/* debugging: freeze on one frame */
export function openingFrame(t,cv=document.getElementById('mrOpen')){if(cv)draw(cv,cv.getContext('2d'),t,t)}
