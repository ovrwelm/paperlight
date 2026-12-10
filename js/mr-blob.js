/* m-reader shared bits: the pitch's design grid (360 units wide, scaled to the phone) and the ink blob (five dots melted together, metaballs). */
export const TAU=Math.PI*2,INK='#111',PAPER='#f2f0ea';
/* night mode (html.mr-night): warm dark grey with paper-white ink. pal() gives the library's colours right now */
export const NIGHT_BG='#2a2a29',NIGHT_INK='#ece8de';
export const isNight=()=>document.documentElement.classList.contains('mr-night');
export const pal=()=>isNight()?{bg:NIGHT_BG,ink:NIGHT_INK}:{bg:PAPER,ink:INK};
export const cl=x=>Math.max(0,Math.min(1,x)),E=(t,a,d)=>cl((t-a)/d),lerp=(a,b,k)=>a+(b-a)*k;
export const inout=x=>x<.5?4*x*x*x:1-(-2*x+2)**3/2,smooth=x=>{x=cl(x);return x*x*x*(x*(x*6-15)+10)};
export const DPR=()=>Math.min(2,devicePixelRatio||1);
/* window.__mrSlow = 5 plays every m-reader animation five times slower (for checking frames) */
export const now=()=>performance.now()/1000/(window.__mrSlow||1);

/* safe areas (iPhone notch and home bar), read once from a probe */
let probe;
function safe(){if(!probe){probe=document.createElement('div');probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)';document.body.appendChild(probe)}
  const s=getComputedStyle(probe);return [parseFloat(s.paddingTop)||0,parseFloat(s.paddingBottom)||0]}
/* u = one design unit in css px; ox centres the 360-unit column on wide screens; st/sb = safe insets */
export function geo(){const W=innerWidth,H=innerHeight,u=Math.min(W,480)/360,[st,sb]=safe();return {W,H,u,ox:(W-360*u)/2,st,sb}}

/* spread 0: one ball of radius R; spread 1: the five wobbling dots of the menu blob (design units, relative to the centre) */
export function blobDots(t,spread,R=15){const r1=lerp(R/Math.sqrt(5),9,spread),out=[];for(let i=0;i<5;i++){const a=-Math.PI/2+t*.8+i*TAU/5,k=spread*(12.4+3*Math.sin(t*1.7+i*1.9)),r=r1+spread*1.6*Math.sin(t*2.1+i*1.3);out.push([k*Math.cos(a),k*Math.sin(a),r])}return out}

/* metaballs: dots are [x,y,r] in screen css px; u keeps the edge exactly as soft as in the pitch. g is a ctx in css px (setTransform(dpr)) */
const BUF=document.createElement('canvas'),bx=BUF.getContext('2d');let img=null;
export function goo(g,dots,u,al=1){if(al<=0||!dots.length)return;const p=DPR();
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const[x,y,r]of dots){const m=r*2.6+6*u;x0=Math.min(x0,x-m);y0=Math.min(y0,y-m);x1=Math.max(x1,x+m);y1=Math.max(y1,y+m)}
  x0=Math.floor(x0);y0=Math.floor(y0);const w=Math.ceil((x1-x0)*p),h=Math.ceil((y1-y0)*p);if(w<=0||h<=0)return;
  if(!img||img.width<w||img.height<h){BUF.width=Math.max(w,img?.width||0);BUF.height=Math.max(h,img?.height||0);img=bx.createImageData(BUF.width,BUF.height)}
  const C=isNight()?[236,232,222]:[17,17,17],d=img.data,k=1/p,e2=.01*u*u,D=dots.map(([x,y,r])=>[x-x0,y-y0,r*r]),IW=img.width;
  for(let j=0;j<h;j++){const py=j*k;for(let i=0;i<w;i++){const px=i*k;let f=0;for(const[dx,dy,r2]of D){const q=(px-dx)*(px-dx)+(py-dy)*(py-dy);f+=r2/(q+e2)}
    const o=(j*IW+i)*4;d[o]=C[0];d[o+1]=C[1];d[o+2]=C[2];d[o+3]=cl((f-1)*14+.5)*255}}
  bx.putImageData(img,0,0,0,0,w,h);g.save();g.globalAlpha=al;g.drawImage(BUF,0,0,w,h,x0,y0,w/p,h/p);g.restore()}

/* the resting menu blob: centre of its button, in screen px */
export function blobCentre(){const b=document.getElementById('mrBlobBtn');if(!b)return null;const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}
