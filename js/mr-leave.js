/* Reader -> library: "Ink drains" (Paperlight/paperlight leave5 pitch 2).
   Every line of the page runs down into a funnel and pools at the bottom, where it becomes the menu blob; the clean paper becomes the library.
   The page's words are redrawn once onto a canvas (the browser cannot photograph itself), then that picture is drained in thin strips. */
import {cl,E,lerp,smooth,DPR,now,geo,blobDots,goo,blobCentre,pal} from './mr-blob.js';
import {themeColours} from './look.js';

const END=1.55,SH=2;
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

/* draw what is on the reading page (words, pictures, a PDF page) onto g, in css px */
function capture(g,W,Hh){const root=document.getElementById('read');
  for(const el of root.querySelectorAll('#flow img,#pdfBox:not([hidden]) canvas')){const r=el.getBoundingClientRect();if(r.width&&r.right>0&&r.left<W&&r.bottom>0&&r.top<Hh)try{g.drawImage(el,r.left,r.top,r.width,r.height)}catch(e){}}
  const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),rg=document.createRange(),on=r=>r.width>0&&r.right>0&&r.left<W&&r.bottom>0&&r.top<Hh;
  g.textBaseline='alphabetic';
  for(let n;n=tw.nextNode();){const txt=n.nodeValue;if(!txt.trim()||n.parentElement.closest('#ghosts'))continue;
    rg.selectNodeContents(n);if(![...rg.getClientRects()].some(on))continue;
    const cs=getComputedStyle(n.parentElement);if(cs.visibility==='hidden'||+cs.opacity===0)continue;
    const up=cs.textTransform==='uppercase',size=parseFloat(cs.fontSize),font=(px)=>`${cs.fontStyle} ${cs.fontWeight} ${px}px ${cs.fontFamily}`,spaced=parseFloat(cs.letterSpacing)>0;
    g.fillStyle=cs.color;
    const one=(a,b,r)=>{let w=txt.slice(a,b);if(up)w=w.toUpperCase();g.font=font(size);const m=g.measureText(w),asc=m.fontBoundingBoxAscent??size*.8;g.fillText(w,r.left,r.top+asc);return [r.right,r.top+asc]};
    const put=(a,b)=>{rg.setStart(n,a);rg.setEnd(n,b);const rs=[...rg.getClientRects()].filter(r=>r.width>0);if(!rs.length)return;
      if(rs.length===1&&!(spaced&&b-a>1)){if(on(rs[0]))one(a,b,rs[0]);return}
      /* a word broken over two lines, or tracked-out letters: one letter at a time, and the hyphen the browser added at the break */
      /* (at a break both letters next to the browser's hyphen report its box as well as their own) */
      let hy=false;for(let i=a;i<b;i++){rg.setStart(n,i);rg.setEnd(n,i+1);const rr=[...rg.getClientRects()].filter(r=>r.width>0),two=rr.length>1,r=two&&hy?rr[rr.length-1]:rr[0];if(!r)continue;
        const e=on(r)?one(i,i+1,r):null;if(two&&!hy&&e){g.font=font(size);g.fillText('-',rr[1].left,e[1])}hy=two&&!hy}};
    /* a three-line drop cap (css: .lead::first-letter) reports no usable box, so it is placed from its paragraph */
    let from=0;const P=n.parentElement.closest('.lead');
    if(P&&(CSS.supports('initial-letter','3')||CSS.supports('-webkit-initial-letter','3'))){const w2=document.createTreeWalker(P,NodeFilter.SHOW_TEXT);let f1;while((f1=w2.nextNode())&&!f1.nodeValue.trim());
      const i=txt.search(/\S/),pr=P.getClientRects()[0],pc=getComputedStyle(P),ps=parseFloat(pc.fontSize),L=parseFloat(pc.lineHeight)||ps*1.5;
      if(f1===n&&pr&&on(pr)){const pf=px=>`${pc.fontStyle} 420 ${px}px ${pc.fontFamily}`;g.font=pf(ps);const m=g.measureText('H'),cap=m.actualBoundingBoxAscent,asc=m.fontBoundingBoxAscent??ps*.8,des=m.fontBoundingBoxDescent??ps*.2,k=(2*L+cap)/cap;
        g.font=pf(ps*k);g.fillStyle=pc.color;g.fillText(txt[i],pr.left,pr.top+(L-asc-des)/2+asc+2*L);g.fillStyle=cs.color;from=i+1}}
    for(const w of txt.matchAll(/\S+/g)){const a=Math.max(from,w.index),b=w.index+w[0].length;if(a<b)put(a,b)}}}

export async function leaveBook(swap){
  if(reduced())return swap();
  const {bg:PAPER,ink:INK}=pal();   // what the library will look like (night mode too)
  const G=geo(),p=DPR(),W=G.W,Hh=G.H,col=themeColours();
  const mk=()=>{const c=document.createElement('canvas');c.width=Math.round(W*p);c.height=Math.round(Hh*p);return c};
  const pageC=mk(),pg=pageC.getContext('2d');pg.setTransform(p,0,0,p,0,0);
  try{capture(pg,W,Hh)}catch(e){console.warn(e);return swap()}
  /* which strips hold any ink, so empty ones cost nothing; and a second copy in library ink for the page to turn into as it drains */
  const d=pg.getImageData(0,0,pageC.width,pageC.height).data,rows=[],sp=Math.round(SH*p);
  for(let y=0;y<pageC.height;y+=sp){let hit=false;for(let j=y;j<Math.min(pageC.height,y+sp)&&!hit;j++)for(let i=(j*pageC.width)*4+3,e=i+pageC.width*4;i<e;i+=16)if(d[i]>24){hit=true;break}if(hit)rows.push(y/p)}
  const inkC=mk(),ig=inkC.getContext('2d');ig.drawImage(pageC,0,0);ig.globalCompositeOperation='source-in';ig.fillStyle=INK;ig.fillRect(0,0,inkC.width,inkC.height);
  const cv=document.createElement('canvas');cv.className='mr-enter mr-leave';cv.width=pageC.width;cv.height=pageC.height;document.body.appendChild(cv);const g=cv.getContext('2d');
  const t0=now();let swapped=false;
  const draw=s=>{g.setTransform(p,0,0,p,0,0);g.clearRect(0,0,W,Hh);
    const bc=swapped&&blobCentre()||[W/2,Hh-Math.max(59*G.u,G.sb+44)],mix=smooth(E(s,.1,.9));
    g.globalAlpha=1-mix;g.fillStyle=col.bg;g.fillRect(0,0,W,Hh);g.globalAlpha=mix;g.fillStyle=PAPER;g.fillRect(0,0,W,Hh);
    if(s>1)g.clearRect(0,0,W,Hh);   // the paper is the library's own from here: its books and words fade in underneath
    for(const y of rows){const kk=E(s,(Hh-y)/Hh*.62,.62);if(kk>=1)continue;const e=kk*kk*(3-2*kk),w=lerp(W,4,e),al=1-E(kk,.86,.14),dx=bc[0]-w/2,dy=lerp(y,bc[1]-4,e*e);
      if(mix<1){g.globalAlpha=al*(1-mix);g.drawImage(pageC,0,y*p,cv.width,sp,dx,dy,w,SH+.5)}
      if(mix>0){g.globalAlpha=al*mix;g.drawImage(inkC,0,y*p,cv.width,sp,dx,dy,w,SH+.5)}}
    g.globalAlpha=1;
    const k=smooth(E(s,.18,1))*(1+.18*Math.sin(Math.PI*E(s,.6,.7)));
    if(k>0)goo(g,blobDots(now(),1,15).map(([x,y,r])=>[bc[0]+x*G.u*k,bc[1]+y*G.u*k,r*G.u*Math.max(.05,k)]),G.u)};
  draw(0);document.body.classList.add('mr-leaving');
  try{await swap()}catch(e){console.warn(e)}swapped=true;
  return new Promise(res=>(function loop(){const s=now()-t0;
    if(s>=1)document.body.classList.remove('mr-leaving');   // (the blob stays ours until the end: js/mr-lib.js waits for the canvas to go)
    /* hand the blob over without a gap: the library starts drawing its own blob under ours, and ours goes two frames later */
    if(s>=END){cv.classList.remove('mr-leave');document.body.classList.remove('mr-leaving');requestAnimationFrame(()=>requestAnimationFrame(()=>{cv.remove();res()}));return}
    draw(s);requestAnimationFrame(loop)})())}
