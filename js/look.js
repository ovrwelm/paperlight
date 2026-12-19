/* Paperlight look: settings, the e-paper light model, panel grain, refresh flashes, springs. */
export const DEF={theme:'cozy',device:'pw',ambient:'auto',light:35,warmth:20,font:'literata',size:18,bold:1,lh:'1.5',align:'justify',
  layout:'auto',feedTheme:'day',chrome:'kindle',margin:'26',refresh:'6',fx:'full',swarm:0,dim:0,progIdx:0,bionic:'off',lookup:'hold',bars:'page',
  voice:'Luna',speed:1,sort:'recent',view:'grid',pdfMode:'ask',sleep:0};
export const S={...DEF};
try{Object.assign(S,JSON.parse(localStorage.getItem('paperlight')||'{}'))}catch(e){}
try{if(!localStorage.getItem('paperlight')&&document.documentElement.dataset.theme==='dark')S.theme='night'}catch(e){}
/* the library layout used to share the key S.layout with the reading layout (single / two pages / scroll); now it has its own */
const LIBL=['cozy','depth','open','riso','ridge','index'];
if(!S.libLayout)S.libLayout=LIBL.includes(S.layout)?S.layout:'cozy';
if(LIBL.includes(S.layout))S.layout='auto';
if(!S.autoPages){S.autoPages=1;if(S.layout==='single')S.layout='auto'} /* once: the old default, One page, becomes Automatic */
/* two pages side by side: picked, or Automatic in a window wider than any phone held sideways */
export const isSpread=()=>S.layout==='spread'||S.layout==='auto'&&innerWidth>=1000;
if(!S.czTheme){S.czTheme=1;S.theme='cozy'} /* once: Cozy becomes the reading theme */
export const save=()=>{try{localStorage.setItem('paperlight',JSON.stringify(S))}catch(e){}};

export const FONTS={literata:['Literata','"Literata V",Georgia,serif'],newyork:['New York','ui-serif,"New York","Iowan Old Style",Georgia,serif'],
  charter:['Charter','Charter,"Bitstream Charter","Charis SIL",Georgia,serif'],iowan:['Iowan','"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif'],
  georgia:['Georgia','Georgia,serif'],sans:['System sans','-apple-system,system-ui,"Segoe UI",Roboto,sans-serif']};
export const THEMES={eink:['E-ink','Paper-grey panel, lit like a real device'],einkdark:['Ink dark','Dark mode on e-paper: light ink on the dark state'],
  paper:['Paper','Crisp white for a backlit screen'],sepia:['Sepia','The same page and ink colours as the Kindle app sepia mode'],night:['Night','True black for OLED, dim warm text'],cozy:['Cozy','Warm cream paper with a soft grain, like the library']};
/* device presets: contrast ratio, white-state offset, bezel, page chrome, grain and ghosting strength */
export const DEV={pw:{name:'Kindle Paperwhite',cr:20,dL:0,bezel:'flush',chrome:'kindle',grain:1,ghost:0.016,note:'Carta 1300 · 20:1 · flush glass'},
  clara:{name:'Kobo Clara BW',cr:19,dL:-1,bezel:'recessed',chrome:'kobo',grain:1.1,ghost:0.022,note:'Carta 1300 · recessed panel'},
  pearl:{name:'Classic Kindle',cr:10,dL:-6,bezel:'recessed',chrome:'kindle',grain:1.5,ghost:0.05,note:'Pearl · 10:1 · no front light'}};
/* room light: colour (linear RGB) and how much of it reaches the page */
export const AMB={day:{c:[0.94,0.985,1.0],E:0.60,label:'Daylight'},room:{c:[1.0,0.955,0.80],E:0.46,label:'Lamp'},dim:{c:[1.0,0.94,0.74],E:0.25,label:'Dim'}};

const root=document.documentElement;
const toS=v=>{v=Math.max(0,Math.min(1,v));return Math.round(255*(v<=0.0031308?12.92*v:1.055*v**(1/2.4)-0.055))};
export const hex=c=>'#'+c.map(v=>toS(v).toString(16).padStart(2,'0')).join('');
const Y=c=>0.2126*c[0]+0.7152*c[1]+0.0722*c[2];
export const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const sc=(a,k)=>a.map(v=>v*k);
export const isInk=()=>S.theme==='eink'||S.theme==='einkdark';
export function ambientKey(){
  if(S.ambient!=='auto')return S.ambient;
  const h=new Date().getHours();return h>=7&&h<17?'day':h>=17&&h<22?'room':'dim';
}
/* The panel is a reflector: what we see = reflectance x (room light + front light).
   The dark state reflects about 1/CR of the white state; the front light's guide layer adds a faint veil. */
export function panelColours(){
  const d=DEV[S.device],a=AMB[ambientKey()],f=S.device==='pearl'?0:S.light/100,w=S.warmth/100;
  const led=mix([0.95,0.98,1.0],[1.0,0.62,0.22],w);
  const Ea=a.E,Ef=0.58*f*(1-0.25*w);
  /* the eye adapts to the room's colour, but not to the light the device itself emits */
  const ac=mix([1,1,1],sc(a.c,1/Y(a.c)),0.6);
  const tot=[ac[0]*Ea+led[0]*Ef,ac[1]*Ea+led[1]*Ef,ac[2]*Ea+led[2]*Ef];
  const y=Y([a.c[0]*Ea+led[0]*Ef,a.c[1]*Ea+led[1]*Ef,a.c[2]*Ea+led[2]*Ef]);const tint=sc(tot,1/Y(tot));
  const Lstar=Math.min(95,116*Math.cbrt(Math.min(y,0.9)*0.96)-16+d.dL);
  const pY=((Lstar+16)/116)**3;
  let paper=sc(tint,pY);const mx=Math.max(...paper);if(mx>1)paper=sc(paper,1/mx);
  const veil=0.003+0.011*f;
  const ink=sc(mix(tint,[1.05,0.99,0.90],0.5),pY/d.cr+veil);
  return {paper,ink,f,ambShare:Ea/(Ea+Ef+1e-6)};
}
const LIT={paper:['#fbfaf7','#1c1b19','#7d7970'],sepia:['#fbf0d9','#5f4b32','#8c7656'],night:['#000000','#a7a29a','#5c5852'],cozy:['#f7ecdc','#4a3a2e','#8a7258']};
export function themeColours(t=S.theme){
  if(t==='eink'||t==='einkdark'){const P=panelColours();let p=P.paper,k=P.ink;
    if(t==='einkdark'){const x=p;p=k;k=sc(x,0.9)}
    return {bg:hex(p),ink:hex(k),mute:hex(mix(p,k,0.78)),soft:hex(mix(p,k,0.09)),rule:hex(k),P}}
  const [bg,ink,mute]=LIT[t];return {bg,ink,mute,rule:mute,soft:null}
}
export function applyTheme(){
  const B=document.body,d=DEV[S.device],ink=isInk();
  B.dataset.t=S.theme;B.classList.toggle('ink',ink);B.dataset.bezel=ink?d.bezel:'none';
  const c=themeColours();
  const soft=c.soft||`color-mix(in oklab,${c.ink} 6%,${c.bg})`;
  for(const [k,v] of Object.entries({'--bg':c.bg,'--ink':c.ink,'--mute':c.mute,'--rule':c.rule,'--soft':soft}))root.style.setProperty(k,v);
  if(ink){const fxo=S.fx==='off'?0:S.fx==='soft'?0.55:1;
    root.style.setProperty('--grain-o',(fxo*d.grain).toFixed(2));
    const s=(c.P.ambShare*0.075*fxo).toFixed(3);
    root.style.setProperty('--lightgrad',fxo?`linear-gradient(128deg,rgb(255 255 255/${s}) 0%,transparent 48%,rgb(0 0 0/${(s*0.9).toFixed(3)}) 100%)`:'none');}
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=c.bg;
  root.style.setProperty('--warm-o',ink?0:(S.swarm/100*0.42).toFixed(3));
  root.style.setProperty('--dim-o',ink?0:(S.dim/100).toFixed(2));
  root.style.setProperty('--fw',400+S.bold*35+(ink?15:0));
  document.dispatchEvent(new CustomEvent('themechange'));
}

/* panel grain and the mottled mask used while pixels change */
export function makeNoise(){
  const dpr=Math.min(3,window.devicePixelRatio||1),N=Math.round(256*dpr),cv=document.createElement('canvas');cv.width=cv.height=N;
  const g=cv.getContext('2d'),im=g.createImageData(N,N),D=im.data;
  const G=14,grid=[...Array(G*G)].map(()=>Math.random()*2-1),sm=t=>t*t*(3-2*t);
  const vn=(x,y)=>{const gx=x/N*G,gy=y/N*G,x0=Math.floor(gx),y0=Math.floor(gy),fx=sm(gx-x0),fy=sm(gy-y0),
    at=(i,j)=>grid[((j+G)%G)*G+((i+G)%G)];
    return (at(x0,y0)*(1-fx)+at(x0+1,y0)*fx)*(1-fy)+(at(x0,y0+1)*(1-fx)+at(x0+1,y0+1)*fx)*fy};
  const M=new Float32Array(N*N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const fine=(Math.random()+Math.random()+Math.random()-1.5)/1.5,lo=vn(x,y);
    const v=fine*0.030+lo*0.011;M[y*N+x]=fine*0.8+lo*0.35;
    const i=(y*N+x)*4;if(v<0){D[i]=D[i+1]=D[i+2]=0;D[i+3]=-v*255}else{D[i]=D[i+1]=D[i+2]=255;D[i+3]=v*200}}
  g.putImageData(im,0,0);const grain=cv.toDataURL('image/png');
  for(let k=0;k<N*N;k++){const v=Math.max(0,Math.min(1,0.94+M[k]*0.09));D[k*4]=D[k*4+1]=D[k*4+2]=0;D[k*4+3]=v*255}
  g.putImageData(im,0,0);const mask=cv.toDataURL('image/png');
  root.style.setProperty('--grain',`url(${grain})`);root.style.setProperty('--mask',`url(${mask})`);
}

/* spring easing via CSS linear() */
export function springEasing(k=190,c=24){let x=0,v=0,pts=[],dt=1/240,t=0;
  while(t<1.2){const a=-k*(x-1)-c*v;v+=a*dt;x+=v*dt;t+=dt;if(Math.round(t*240)%6===0)pts.push(+x.toFixed(4))}
  return `linear(0, ${pts.join(', ')}, 1)`}
export function initLook(){
  root.style.setProperty('--spring',CSS.supports('transition-timing-function','linear(0, 1)')?springEasing():'cubic-bezier(.2,.9,.25,1.1)');
  makeNoise();applyTheme();
}

export const wait=ms=>new Promise(r=>setTimeout(r,ms*(window.__slow||1)));
export const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
let flashing=false;
export const isFlashing=()=>flashing;
/* full refresh: invert, black, white, then the new image (about 0.4 s) */
/* the black e-ink flash was dropped: changes now happen instantly or with a soft crossfade */
export async function fullFlash(fn){
  if(document.startViewTransition&&!reduced()){await document.startViewTransition(()=>fn?.()).finished.catch(()=>{});return}
  await fn?.();return;
  const app=document.getElementById('app'),fl=document.getElementById('flash');flashing=true;
  app.classList.add('inv');await wait(90);app.classList.remove('inv');
  fl.style.background='var(--ink)';fl.className='on mottle';await wait(110);fl.className='on';await wait(60);
  await fn?.();
  fl.style.background='var(--bg)';fl.className='on mottle';await wait(90);fl.className='';flashing=false;
}
/* a view change on e-paper is instant with a short flash; on backlit themes it uses a view transition */
export function swapView(fn){
  if(document.startViewTransition&&!reduced()){return document.startViewTransition(fn).finished.catch(()=>{})}
  return Promise.resolve(fn());
}
export function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
