/* Riso covers. A book with no cover art gets one printed for it: two inks, one shape, the title.
   The title is hashed, so the same book always gets the same cover on every device.
   A book that has its own art keeps it, reprinted as a two-ink duotone so the shelf matches. */

export const INKS={paper:'#ebe3d2',brick:'#b8532f',forest:'#2f4a36',mustard:'#c99a3a',dark:'#2a241b'};
const W=480,H=720;
const cache=new Map();
let fontsReady=null;
function fonts(){return fontsReady||(fontsReady=Promise.all([
  document.fonts.load('800 60px "Archivo V"'),document.fonts.load('500 20px "Martian V"')]).catch(()=>{}))}

function hash(s){let h=2166136261;for(const c of s){h^=c.codePointAt(0);h=Math.imul(h,16777619)}return h>>>0}
function rng(seed){let s=seed||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return((s>>>0)%100000)/100000}}

/* a word in the title can pick the picture; otherwise the hash does */
const HINTS=[[/gatsby|sun|summer|light|day|gold/i,'sun',['paper','forest']],[/whale|sea|ocean|moby|wave|ship|island|river|water/i,'waves',['paper','forest']],
  [/walden|wood|forest|tree|garden|wild/i,'trees',['paper','forest']],[/night|moon|dark|dracula|vampire|star/i,'moon'],
  [/house|home|door|room|castle|church|emma|pride/i,'arch'],[/war|road|journey|time|machine|city/i,'bands'],
  [/lighthouse|tower|horizon/i,'horizon'],[/heart|love|rose|flower/i,'bloom']];
const MOTIFS=['sun','waves','trees','moon','arch','bands','horizon','bloom','corner','dune'];

const PAL=[['forest','brick'],['brick','forest'],['mustard','forest'],['forest','mustard'],['paper','brick'],['paper','forest'],['mustard','brick']];

function dots(g,x,y,w,h,col,step=12,r=.42){g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.fillStyle=col;
  for(let j=y+step/2;j<y+h+step;j+=step)for(let i=x+step/2;i<x+w+step;i+=step){g.moveTo(i+step*r,j);g.arc(i,j,step*r,0,6.283)}g.fill();g.restore()}

function motif(g,m,A,B,r){A=A;
  g.globalCompositeOperation='multiply';
  const cx=W/2;
  switch(m){
    case 'sun':dots(g,0,H*.46,W,H*.2,B,13);g.fillStyle=A;g.beginPath();g.arc(cx-20+r()*40,H*.36,W*.25,0,6.283);g.fill();
      g.save();g.beginPath();g.arc(cx+14,H*.37,W*.25,0,6.283);g.clip();g.beginPath();g.rect(cx+W*.06,0,W,H);g.clip();dots(g,0,0,W,H,INKS.mustard,7,.3);g.restore();break;
    case 'waves':for(let k=0;k<3;k++){g.fillStyle=k%2?A:B;g.beginPath();g.ellipse(cx+(k-1)*40,H*(.62+k*.1),W*.85,H*.2,0,Math.PI,0);g.lineTo(W,H);g.lineTo(0,H);g.fill()}break;
    case 'trees':{let x=40;A=INKS.mustard;g.fillStyle=B;while(x<W-30){const w=10+r()*26;g.fillRect(x,H*(.18+r()*.25),w,H);x+=w+18+r()*30}
      g.fillStyle=A;g.fillRect(0,H*.78,W,H*.22);break}
    case 'moon':g.fillStyle=B;g.fillRect(0,0,W,H);g.fillStyle=A;g.beginPath();g.arc(cx+60,H*.3,W*.2,0,6.283);g.fill();
      dots(g,0,H*.55,W,H*.45,INKS.dark,11);break;
    case 'arch':g.fillStyle=A;g.fillRect(0,0,W,H);g.fillStyle=B;const aw=W*.38;g.beginPath();g.moveTo(cx-aw/2,H*.72);g.lineTo(cx-aw/2,H*.3);g.arc(cx,H*.3,aw/2,Math.PI,0);g.lineTo(cx+aw/2,H*.72);g.fill();break;
    case 'bands':g.save();g.translate(cx,H*.42);g.rotate(-.24);g.fillStyle=A;g.fillRect(-W,-50,W*2,110);g.fillStyle=B;g.fillRect(-W,40,W*2,56);g.restore();break;
    case 'horizon':dots(g,0,0,W,H*.48,A,12);g.fillStyle=B;g.fillRect(W*.16,H*.39,W*.68,7);g.fillRect(W*.16,H*.42,W*.68,7);break;
    case 'bloom':for(let k=0;k<6;k++){g.fillStyle=k%2?A:B;g.save();g.translate(cx,H*.36);g.rotate(k*1.047);g.beginPath();g.ellipse(0,-60,34,70,0,0,6.283);g.fill();g.restore()}break;
    case 'corner':g.fillStyle=B;g.fillRect(0,0,W,H);g.fillStyle=A;g.beginPath();g.arc(W*.15,H*.12,W*.62,0,6.283);g.fill();break;
    case 'dune':g.fillStyle=A;g.fillRect(0,0,W,H);g.fillStyle=B;g.beginPath();g.arc(cx-60,H*1.02,W*.72,0,6.283);g.fill();
      g.fillStyle=INKS.brick;g.beginPath();g.arc(cx+120,H*1.12,W*.6,0,6.283);g.fill();break;
  }
  g.globalCompositeOperation='source-over';
}

function wrapTitle(g,t,maxW,size){
  const words=t.toUpperCase().split(/\s+/),lines=[];let cur='';
  g.font=`800 ${size}px "Archivo V",sans-serif`;
  for(const w of words){const test=cur?cur+' '+w:w;if(g.measureText(test).width>maxW&&cur){lines.push(cur);cur=w}else cur=test}
  if(cur)lines.push(cur);
  /* a single word too wide for the cover gets hyphenated */
  return lines.flatMap(l=>{if(g.measureText(l).width<=maxW)return[l];const k=Math.max(3,Math.floor(l.length*maxW/g.measureText(l).width)-1);return[l.slice(0,k)+'-',l.slice(k)]});
}

function typeset(g,b,onDark,band){
  const pad=34,maxW=W-pad*2;let size=76,lines;
  const t=b.title||'Untitled';
  /* shrink until every whole word fits; only hyphenate when even the smallest size can't hold a word */
  for(;size>34;size-=4){g.font=`800 ${size}px "Archivo V",sans-serif`;const words=t.toUpperCase().split(/\s+/);
    if(words.every(w=>g.measureText(w).width<=maxW)){lines=wrapTitle(g,t,maxW,size);if(lines.length<=3)break}}
  if(!lines)lines=wrapTitle(g,t,maxW,size);
  lines=lines.slice(0,4);const lh=size*.92,block=lines.length*lh;
  if(band){g.fillStyle=band;g.fillRect(0,H-block-pad*1.7,W,block+pad*1.7);onDark=true}
  g.fillStyle=onDark?INKS.paper:INKS.forest;g.font=`800 ${size}px "Archivo V",sans-serif`;g.textBaseline='alphabetic';
  if(g.letterSpacing!==undefined)g.letterSpacing='-1px';
  lines.forEach((l,i)=>g.fillText(l,pad,H-pad-block+lh*(i+1)-size*.12));
  if(g.letterSpacing!==undefined)g.letterSpacing='0px';
  if(b.author){g.font='500 17px "Martian V",monospace';const a=b.author.toUpperCase().slice(0,34),w=g.measureText(a).width;
    g.fillStyle=INKS.paper;g.fillRect(pad-8,pad-6,w+16,32);g.fillStyle=INKS.forest;g.fillText(a,pad,pad+18)}
}

function grain(g,r){g.globalCompositeOperation='multiply';g.fillStyle='rgba(60,40,20,.05)';for(let i=0;i<1400;i++)g.fillRect(r()*W,r()*H,1.4,1.4);g.globalCompositeOperation='source-over'}

function generated(b){
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  const seed=hash((b.title||'')+'|'+(b.author||''));const r=rng(seed);
  const hint=HINTS.find(([re])=>re.test(b.title||''));const m=hint?hint[1]:MOTIFS[seed%MOTIFS.length];
  const [bg,second]=hint&&hint[2]?hint[2]:PAL[(seed>>>4)%PAL.length];
  g.fillStyle=INKS[bg];g.fillRect(0,0,W,H);
  const A=INKS[bg==='brick'?'mustard':'brick'],B2=INKS[second==='paper'?'forest':second];
  motif(g,m,A,B2,r);
  const darkBg=bg==='forest'||m==='moon'||m==='corner';
  /* titles always sit on a clean band of ink unless the background is plain and dark */
  typeset(g,b,darkBg,darkBg?null:INKS.forest);
  grain(g,r);
  return c;
}

async function duotone(blob){
  const bmp=await createImageBitmap(blob);
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  const s=Math.max(W/bmp.width,H/bmp.height);g.drawImage(bmp,(W-bmp.width*s)/2,(H-bmp.height*s)/2,bmp.width*s,bmp.height*s);
  const d=g.getImageData(0,0,W,H),p=d.data;
  const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  const lo=hex(INKS.dark),mid=hex(INKS.brick),hi=hex(INKS.paper);
  for(let i=0;i<p.length;i+=4){let L=(p[i]*.3+p[i+1]*.59+p[i+2]*.11)/255;L=Math.min(1,Math.max(0,(L-.08)/.84));
    const [a,b,t]=L<.5?[lo,mid,L*2]:[mid,hi,(L-.5)*2];
    p[i]=a[0]+(b[0]-a[0])*t;p[i+1]=a[1]+(b[1]-a[1])*t;p[i+2]=a[2]+(b[2]-a[2])*t}
  g.putImageData(d,0,0);grain(g,rng(7));
  return c;
}

const toURL=c=>new Promise(res=>c.toBlob(b=>res(URL.createObjectURL(b)),'image/jpeg',.9));

/* returns an object URL for the book's printed cover */
export async function coverFor(b){
  const key=b.id+'|'+(b.cover?'art':'gen')+'|'+(b.title||'');
  if(cache.has(key))return cache.get(key);
  const p=(async()=>{await fonts();
    if(b.cover){try{return await toURL(await duotone(b.cover))}catch(e){console.warn('cover art',e)}}
    return toURL(generated(b))})();
  cache.set(key,p);return p;
}
export function forgetCover(id){for(const k of [...cache.keys()])if(k.startsWith(id+'|'))cache.delete(k)}
