/* Book -> reader (pitches/read.html, pitch C "Button to Bookmark").
   You tap the black Read button; everything clears; the button glides down and shrinks into the progress dot at your %;
   the line draws out from it, then the page number, then the page appears top to bottom.
   The reading page has no progress line any more, so the dot, line and page number fade away as the text arrives.
   An overlay on top of the real reader: it covers the reader while the book loads, then wipes away. */
import {TAU,cl,E,lerp,smooth,DPR,now,geo,pal} from './mr-blob.js';
import {themeColours} from './look.js';
import {info} from './mr-lib.js';

const TT=.3,END=TT+2.05;
const rgb=h=>{const n=parseInt(String(h).replace('#','').slice(0,6),16);return [n>>16&255,n>>8&255,n&255]};
const mixC=(a,b,k)=>`rgb(${a.map((v,i)=>Math.round(v+(b[i]-v)*k)).join(',')})`;
const sweep=(x,k=1.6)=>f=>smooth(cl(x*k-f*(k-1)));

export function enterBook(b,btn,{show,open,fail}){const {bg:PAPER,ink:INK}=pal();   // the library's colours (night mode too)
  const I=info(b),r0=btn.getBoundingClientRect(),bx=r0.left+r0.width/2,by=r0.top+r0.height/2;
  const cv=document.createElement('canvas');cv.className='mr-enter';document.body.appendChild(cv);const g=cv.getContext('2d');
  btn.style.visibility='hidden';
  let t0=now(),swapped=false,ok=false,err=null,held=0,col=null;
  /* Safari tints its bar from theme-color and the page background: both keep the library colour until the cover has faded halfway to the book's */
  const meta=document.querySelector('meta[name=theme-color]'),pin=[document.documentElement,document.body];let want=null,pinned=false;
  const keep=()=>{if(meta&&meta.content!==PAPER){want=meta.content;meta.content=PAPER}};
  const mo=new MutationObserver(keep);   // the reader sets the bar as it loads: put it back before Safari paints
  const hold=()=>{pinned=true;keep();pin.forEach(el=>el.style.background=PAPER);if(meta)mo.observe(meta,{attributes:true})};
  const letGo=()=>{if(!pinned)return;pinned=false;mo.disconnect();pin.forEach(el=>el.style.removeProperty('background'));if(meta&&want)meta.content=want};
  /* where the text column sits: live once the reader is showing, estimated before */
  const column=G=>{const v=document.getElementById('view'),r=v&&!document.getElementById('read').hidden?v.getBoundingClientRect():null;
    if(r&&r.width)return {L:r.left,R:r.right,top:r.top,bot:r.bottom};const m=+(window.__pl?.S?.margin||26);return {L:m,R:G.W-m,top:G.st+40,bot:G.H-G.sb-40}};
  return new Promise(res=>{
    const end=()=>{letGo();cv.remove();btn.style.visibility='';document.body.classList.remove('mr-entering');res()};
    (function loop(){
      if(err){end();fail(err);return}
      let t=now()-t0-held;
      /* once the cover hides the library, its 3D books stop redrawing; the heavy book loading waits until the dot has landed, so the drop stays smooth */
      if(t>=TT+.3)document.body.classList.add('mr-entering');
      if(!swapped&&t>=TT+.95){swapped=true;hold();show();col=themeColours();open().then(()=>ok=true,e=>err=e||new Error('This book could not be opened.'))}
      /* hold on the dot until the book has loaded */
      if(t>TT+.95&&!ok){held+=t-(TT+.95);t=TT+.95}
      if(t>=END){end();return}
      if(pinned&&E(t,TT+1.25,.4)>=.5)letGo();
      requestAnimationFrame(loop);
      const G=geo(),p=DPR(),u=G.u;if(cv.width!==Math.round(G.W*p)||cv.height!==Math.round(G.H*p)){cv.width=Math.round(G.W*p);cv.height=Math.round(G.H*p)}
      g.setTransform(p,0,0,p,0,0);g.clearRect(0,0,G.W,G.H);
      const C=column(G),BARY=G.H-Math.max(38*u,G.sb+20),dotX=C.L+(C.R-C.L)*I.p,
        a=smooth(E(t,TT,.3)),m=smooth(E(t,TT+.1,.85)),mx=smooth(E(t,TT+.1,.7)),bar=smooth(E(t,TT+.95,.45)),ch=smooth(E(t,TT+1.25,.4)),tx=E(t,TT+1.35,.7),fade=1-smooth(tx);
      /* the cover: paper over the library while it clears, then wiped off the reader (top and bottom bars with the page number, then the text top to bottom) */
      const pc=rgb(PAPER),bg=col?mixC(pc,rgb(col.bg),ch):PAPER,inkC=col?mixC(rgb(INK),rgb(col.ink),ch):INK;
      g.fillStyle=bg;
      if(!swapped){g.globalAlpha=a;g.fillRect(0,0,G.W,G.H)}
      else{/* one gradient for the whole screen: the bars clear with ch, the text top to bottom, with soft seams between (no hard lines) */
        const sw=sweep(tx),h=C.bot-C.top,R=40*u,bar=1-ch,c=col?pc.map((v,i)=>Math.round(v+(rgb(col.bg)[i]-v)*ch)).join(','):pc.join(','),gr=g.createLinearGradient(0,0,0,G.H);
        for(let y=0;y<=G.H;y+=6){const al=Math.min(1-sw(cl((y-C.top)/h)),lerp(bar,1,cl((y-C.top+R)/R)),lerp(1,bar,cl((y-C.bot)/R)));gr.addColorStop(y/G.H,`rgba(${c},${al})`)}
        g.fillStyle=gr;g.fillRect(0,0,G.W,G.H)}
      g.globalAlpha=1;
      /* the progress line draws out from the dot and fades as the text arrives; the page number is the reader's own footer, uncovered with the bottom band */
      if(bar>0&&fade>0){const l=dotX-(dotX-C.L)*bar,r=dotX+(C.R-dotX)*bar;g.fillStyle=inkC;g.globalAlpha=.2*fade;g.fillRect(l,BARY-.4*u,r-l,.8*u);g.globalAlpha=.9*fade;g.fillRect(l,BARY-.6*u,dotX-l,1.2*u)}
      /* the tap ring and the button itself */
      const e=E(t,0,.6);if(e>0&&e<1){g.globalAlpha=.6*(1-e);g.strokeStyle=INK;g.lineWidth=.7*u;g.beginPath();g.arc(bx,by,(20+26*smooth(e))*u,0,TAU);g.stroke()}
      const press=1-.12*Math.sin(Math.PI*E(t,0,.2)),x=lerp(bx,dotX,mx),y=lerp(by,BARY,m),rad=lerp(20*u*press,3*u,m),arrow=cl(1-a*1.6);
      g.globalAlpha=fade;g.fillStyle=inkC;g.beginPath();g.arc(x,y,rad,0,TAU);g.fill();
      if(arrow>0){g.globalAlpha=arrow;g.fillStyle=PAPER;g.font=`400 ${15*rad/20}px system-ui,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText('→',x,y+.5);g.textBaseline='alphabetic'}
      g.globalAlpha=1})();
  })}
