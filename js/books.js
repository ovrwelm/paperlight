/* Paperlight book formats: EPUB reading, PDF read-as-is, PDF -> reflowable book (and EPUB export), backup files. */
import {esc} from './look.js';
const libs={};
export function loadScript(src){return libs[src]||(libs[src]=new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('Could not load '+src));document.head.appendChild(s)}))}
export const needZip=()=>loadScript('vendor/jszip.min.js').then(()=>window.JSZip);
export async function needPdf(){await loadScript('vendor/pdf.min.js');const L=window.pdfjsLib;L.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.js';return L}

const resolve=(base,href)=>{try{const u=new URL(href,'https://x/'+base);return decodeURIComponent(u.pathname.slice(1))}catch(e){return href}};
const resolveH=(b,h)=>resolve(b,h)+(h.includes('#')?'#'+h.split('#')[1]:'');   /* keeps the #section part, for contents entries and links */
const dir=p=>p.includes('/')?p.slice(0,p.lastIndexOf('/')+1):'';
const parseXml=s=>{let d=new DOMParser().parseFromString(s,'application/xhtml+xml');if(d.querySelector('parsererror'))d=new DOMParser().parseFromString(s,'text/html');return d};
const byLocal=(el,name)=>[...el.getElementsByTagName('*')].filter(e=>e.localName===name);

/* ---- sanitising book HTML: keep structure, drop scripts, styles and publisher classes ---- */
const KEEP=new Set(['p','div','span','h1','h2','h3','h4','h5','h6','em','i','b','strong','u','s','blockquote','ul','ol','li','br','hr','img','a','sup','sub','small','big','table','thead','tbody','tr','td','th','pre','code','figure','figcaption','section','article','header','footer','aside','cite','q','abbr','dl','dt','dd','center','nav']);
const DROP=new Set(['script','style','link','meta','iframe','object','embed','form','input','button','audio','video','title','head','noscript']);
export async function sanitize(body,{prefix,base,img}){
  const out=document.createElement('div');
  async function walk(src,dst){
    for(const n of [...src.childNodes]){
      if(n.nodeType===3){dst.appendChild(document.createTextNode(n.nodeValue));continue}
      if(n.nodeType!==1)continue;
      const t=n.localName.toLowerCase();
      if(DROP.has(t))continue;
      if(t==='svg'){const im=byLocal(n,'image')[0];if(im){const h=im.getAttribute('href')||im.getAttributeNS('http://www.w3.org/1999/xlink','href');if(h){const e=document.createElement('img');e.src=await img(resolve(base,h));e.className='full';dst.appendChild(e)}}continue}
      if(!KEEP.has(t)){await walk(n,dst);continue}
      const e=document.createElement(t==='center'?'div':t==='nav'?'div':t);
      const id=n.getAttribute('id');if(id)e.id=prefix+id;
      if(t==='a'){const h=n.getAttribute('href');if(h){e.dataset.href=h;e.setAttribute('role','link')}}
      if(t==='img'){const s=n.getAttribute('src');if(!s)continue;e.src=await img(resolve(base,s));e.alt=n.getAttribute('alt')||''}
      if(t==='td'||t==='th'){const c=n.getAttribute('colspan');if(c)e.colSpan=+c}
      const cls=(n.getAttribute('class')||'').toLowerCase();
      if(/center/.test(cls)||t==='center')e.classList.add('ctr');
      if(/(no-?indent|noindent|first|flush)/.test(cls))e.classList.add('np');
      await walk(n,e);dst.appendChild(e);
    }
  }
  await walk(body,out);
  return out.innerHTML;
}

/* ---- EPUB ---- */
export async function openEpub(blob){
  const JSZip=await needZip();const zip=await JSZip.loadAsync(blob);
  const txt=p=>{const f=zip.file(p);if(!f)throw new Error('Missing '+p);return f.async('string')};
  const cont=parseXml(await txt('META-INF/container.xml'));
  const opfPath=byLocal(cont,'rootfile')[0].getAttribute('full-path');const base=dir(opfPath);
  const opf=parseXml(await txt(opfPath));
  const meta=n=>(byLocal(opf,n)[0]?.textContent||'').trim();
  const man={};for(const it of byLocal(opf,'item'))man[it.getAttribute('id')]={href:resolve(base,it.getAttribute('href')),type:it.getAttribute('media-type'),props:it.getAttribute('properties')||''};
  const spineEl=byLocal(opf,'spine')[0];
  const spine=byLocal(opf,'itemref').map(r=>man[r.getAttribute('idref')]).filter(Boolean).filter(m=>/html|xml/.test(m.type));
  const sizes=spine.map(m=>{const f=zip.file(m.href);return f?.['_data']?.uncompressedSize||5000});
  /* cover */
  let coverHref=Object.values(man).find(m=>/cover-image/.test(m.props))?.href;
  if(!coverHref){const mc=byLocal(opf,'meta').find(m=>m.getAttribute('name')==='cover');if(mc)coverHref=man[mc.getAttribute('content')]?.href}
  if(!coverHref){coverHref=Object.values(man).find(m=>/image/.test(m.type)&&/cover/i.test(m.href))?.href}
  /* contents */
  let toc=[];
  const navItem=Object.values(man).find(m=>/\bnav\b/.test(m.props));
  const hrefToIdx=h=>{const [p,a]=h.split('#');const i=spine.findIndex(s=>s.href===p);return i<0?null:{ch:i,anchor:a||''}};
  try{
    if(navItem){const nd=parseXml(await txt(navItem.href));const nav=byLocal(nd,'nav').find(n=>/toc/.test(n.getAttribute('epub:type')||n.getAttributeNS('http://www.idpf.org/2007/ops','type')||''))||byLocal(nd,'nav')[0];
      for(const a of nav?byLocal(nav,'a'):[]){const t=hrefToIdx(resolveH(dir(navItem.href),a.getAttribute('href')||''));if(t)toc.push({label:a.textContent.trim().replace(/\s+/g,' '),...t,depth:byLocalDepth(a,nav)})}}
    if(!toc.length){const ncxId=spineEl?.getAttribute('toc');const ncx=ncxId?man[ncxId]:Object.values(man).find(m=>/ncx/.test(m.type));
      if(ncx){const nd=parseXml(await txt(ncx.href));for(const np of byLocal(nd,'navPoint')){const lab=byLocal(np,'text')[0]?.textContent.trim();const src=byLocal(np,'content')[0]?.getAttribute('src');
        const t=src&&hrefToIdx(resolveH(dir(ncx.href),src));if(t&&lab)toc.push({label:lab,...t,depth:depthOf(np,'navPoint')})}}}
  }catch(e){console.warn('toc',e)}
  /* A book whose whole text sits in one or two giant files would read as a single endless chapter. Such files are cut into
     "virtual" parts of roughly 20 to 40 pages, at headings where possible: the book keeps one spine, but each part loads on its own. */
  const BIG=150000,PART=60000,MINCUT=15000;
  const bodyOf=d=>d.body||byLocal(d,'body')[0]||d.documentElement;
  const holder=body=>{let c=body;while(true){const el=[...c.childNodes].filter(n=>n.nodeType===1||(n.nodeType===3&&n.nodeValue.trim()));if(el.length===1&&el[0].nodeType===1&&/^(div|section|article|main)$/i.test(el[0].localName))c=el[0];else return c}};
  const items=[];const anchors=new Map();let vToc=null;
  for(let i=0;i<spine.length;i++){
    let cuts=null;
    if(sizes[i]>BIG){try{
      const d=parseXml(await txt(spine[i].href)),c=holder(bodyOf(d)),kids=[...c.childNodes];
      const lens=kids.map(n=>(n.textContent||'').length),tot=lens.reduce((a,b)=>a+b,0);
      if(tot>PART*1.5){
        /* 1. the book's own contents list: cut exactly where its chapters start (top level only, if there are enough of those) */
        const own=toc.filter(t=>t.ch===i&&t.anchor),top=own.filter(t=>!t.depth),use=top.length>=3?top:own;
        const at=new Set();
        for(const t of use){const el=c.ownerDocument.getElementById(t.anchor)||[...c.ownerDocument.getElementsByTagName('*')].find(e=>e.getAttribute('name')===t.anchor||e.getAttribute('id')===t.anchor);
          let n=el;while(n&&n.parentNode!==c)n=n.parentNode;const k=n?kids.indexOf(n):-1;if(k>0)at.add(k)}
        const base=at.size>=2?[0,...[...at].sort((x,y)=>x-y)]:[0];
        /* 2. inside a stretch that is still huge (or when the book has no usable contents list): headings, then plain size */
        cuts=[];const sum=(f,t)=>lens.slice(f,t).reduce((x,y)=>x+y,0);
        base.forEach((f,bi)=>{const t=bi+1<base.length?base[bi+1]:kids.length;cuts.push(f);
          if(base.length>1&&sum(f,t)<PART*4)return;
          let acc=0;for(let k=f;k<t;k++){const head=kids[k].nodeType===1&&/^h[1-4]$/i.test(kids[k].localName);
            if(k>f&&((head&&acc>=MINCUT)||acc>=PART*1.5)){cuts.push(k);acc=0}acc+=lens[k]}});
        cuts.push(kids.length);
        cuts.slice(0,-1).forEach((from,pi)=>{const vi=items.length;items.push({s:spine[i],from,to:cuts[pi+1],size:Math.max(1,Math.round(sizes[i]*lens.slice(from,cuts[pi+1]).reduce((a,b)=>a+b,0)/tot))});
          for(let k=from;k<cuts[pi+1];k++){const n=kids[k];if(n.nodeType!==1)continue;for(const e of [n,...n.querySelectorAll('[id],a[name]')]){const id=e.getAttribute('id')||e.getAttribute('name');if(id)anchors.set(i+'#'+id,vi)}}});
      }}catch(e){console.warn('split',e);cuts=null}}
    if(!cuts)items.push({s:spine[i],from:-1,size:sizes[i],orig:i});
    items.filter(x=>x.s===spine[i]).forEach(x=>x.orig=i);
  }
  const first=new Map();items.forEach((x,vi)=>{if(!first.has(x.orig))first.set(x.orig,vi)});
  const toVirtual=t=>{const vi=anchors.get(t.ch+'#'+t.anchor);return {ch:vi??first.get(t.ch)??t.ch,anchor:t.anchor}};
  if(items.length!==spine.length){toc=toc.map(t=>({...t,...toVirtual(t)}))}
  const vsizes=items.map(x=>x.size);
  const urls=new Map();
  const img=async p=>{if(urls.has(p))return urls.get(p);const f=zip.file(p);if(!f)return '';const u=URL.createObjectURL(await f.async('blob'));urls.set(p,u);return u};
  return {
    title:meta('title')||'Untitled',author:meta('creator'),count:items.length,sizes:vsizes,toc,
    async cover(){if(!coverHref||!zip.file(coverHref))return null;return shrink(await zip.file(coverHref).async('blob'))},
    async chapter(i){const it=items[i],s=it.s;const d=parseXml(await txt(s.href));let body=bodyOf(d);
      if(it.from>=0)body={childNodes:[...holder(body).childNodes].slice(it.from,it.to)};
      return {html:await sanitize(body,{prefix:`c${i}-`,base:dir(s.href),img}),title:toc.find(t=>t.ch===i)?.label||''}},
    resolveHref(fromCh,h){if(/^[a-z]+:/i.test(h))return null;const cur=items[fromCh];
      const t=h.startsWith('#')?{ch:cur.orig,anchor:h.slice(1)}:hrefToIdx(resolveH(dir(cur.s.href),h));if(!t)return null;
      return items.length!==spine.length?toVirtual(t):t},
    dispose(){urls.forEach(u=>URL.revokeObjectURL(u))}
  };
}
function byLocalDepth(a,nav){let d=0,p=a.parentElement;while(p&&p!==nav){if(p.localName==='ol')d++;p=p.parentElement}return Math.max(0,d-1)}
function depthOf(el,name){let d=0,p=el.parentElement;while(p){if(p.localName===name)d++;p=p.parentElement}return d}

/* ---- reflowable books we made ourselves (sample, converted PDFs) ---- */
export async function openReflow(blob){
  const data=JSON.parse(await blob.text());const ch=data.chapters;
  return {title:data.title,author:data.author,count:ch.length,sizes:ch.map(c=>c.html.length),
    toc:ch.map((c,i)=>({label:c.title||`Part ${i+1}`,ch:i,anchor:'',depth:0})),
    async chapter(i){return {html:ch[i].html,title:ch[i].title}},resolveHref:()=>null,dispose(){}};
}

/* ---- images ---- */
export async function shrink(blob,w=360){
  try{const bmp=await createImageBitmap(blob);const k=Math.min(1,w/bmp.width);const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
    c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);return await new Promise(r=>c.toBlob(r,'image/jpeg',0.86))}catch(e){return blob}
}

/* ---- PDF ---- */
export async function pdfInfo(blob){
  const L=await needPdf();const pdf=await L.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;
  const meta=await pdf.getMetadata().catch(()=>({}));
  const p1=await pdf.getPage(1);const vp=p1.getViewport({scale:1});
  const k=360/vp.width;const c=document.createElement('canvas');c.width=360;c.height=Math.round(vp.height*k);
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  await p1.render({canvasContext:g,viewport:p1.getViewport({scale:k})}).promise;
  const cover=await new Promise(r=>c.toBlob(r,'image/jpeg',0.85));
  let chars=0;const probe=Math.min(pdf.numPages,4);
  for(let i=1;i<=probe;i++){const t=await (await pdf.getPage(i)).getTextContent();chars+=t.items.reduce((a,b)=>a+(b.str||'').trim().length,0)}
  return {pdf,pages:pdf.numPages,title:(meta.info?.Title||'').trim(),author:(meta.info?.Author||'').trim(),cover,scanned:chars/probe<25};
}

/* PDF text -> chapters of paragraphs.
   Lines are rebuilt from positioned text, running heads and page numbers are removed,
   paragraphs are joined across lines and pages, end-of-line hyphens are mended,
   two-column pages are read left column first, and big type becomes headings. */
/* pictures on a PDF page: follow the drawing operations, track the transform, and crop each image from a rendered page */
async function pageImages(L,page,vp){
  const ops=await page.getOperatorList();const O=L.OPS;const U=L.Util;
  let m=[1,0,0,1,0,0];const st=[];const boxes=[];
  for(let i=0;i<ops.fnArray.length;i++){const fn=ops.fnArray[i],a=ops.argsArray[i];
    if(fn===O.save)st.push(m.slice());else if(fn===O.restore)m=st.pop()||[1,0,0,1,0,0];
    else if(fn===O.transform)m=U.transform(m,a);
    else if(fn===O.paintImageXObject||fn===O.paintInlineImageXObject||fn===O.paintImageXObjectRepeat||fn===O.paintJpegXObject){
      const t=U.transform(vp.transform,m);const pts=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>[t[0]*x+t[2]*y+t[4],t[1]*x+t[3]*y+t[5]]);
      const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);boxes.push({x:Math.max(0,Math.min(...xs)),y:Math.max(0,Math.min(...ys)),x2:Math.min(vp.width,Math.max(...xs)),y2:Math.min(vp.height,Math.max(...ys))})}}
  return boxes.filter(b=>(b.x2-b.x)>vp.width*.08&&(b.y2-b.y)>vp.height*.05);
}
export async function pdfToBook(pdf,{onProgress,title,author,images=false}={}){
  const pages=[];const L=images?await needPdf():null;
  for(let n=1;n<=pdf.numPages;n++){
    const page=await pdf.getPage(n);const vp=page.getViewport({scale:1});const tc=await page.getTextContent();
    const items=tc.items.filter(it=>it.str!==undefined&&it.transform).map(it=>{const [a,b,c,d,e,f]=it.transform;const size=Math.hypot(c,d)||Math.hypot(a,b)||10;
      return {s:it.str,x:e,y:vp.height-f,w:it.width||0,size,font:it.fontName||''}}).filter(it=>it.s.length);
    items.sort((p,q)=>p.y-q.y||p.x-q.x);
    const lines=[];
    for(const it of items){
      let L=lines.find(l=>Math.abs(l.y-it.y)<Math.max(2,it.size*0.45)&&!(it.x<l.x0-2&&Math.abs(it.x+it.w-l.x0)>it.size*3));
      if(!L){L={y:it.y,items:[],x0:it.x,x1:it.x+it.w,size:it.size};lines.push(L)}
      L.items.push(it);L.x0=Math.min(L.x0,it.x);L.x1=Math.max(L.x1,it.x+it.w);L.size=Math.max(L.size,it.size);
    }
    for(const L of lines){L.items.sort((p,q)=>p.x-q.x);let t='',end=null;
      for(const it of L.items){if(end!==null){const gap=it.x-end;if(gap>it.size*0.18&&!/\s$/.test(t)&&!/^\s/.test(it.s))t+=' '}t+=it.s;end=it.x+it.w}
      L.text=t.replace(/\s+/g,' ').trim();L.bold=L.items.some(i=>/bold|black|heavy/i.test(i.font))}
    let ls=lines.filter(l=>l.text);
    /* two columns: read the left column, then the right */
    const mid=vp.width/2,left=ls.filter(l=>l.x1<mid+vp.width*0.03),right=ls.filter(l=>l.x0>mid-vp.width*0.03);
    if(left.length>6&&right.length>6&&left.length+right.length>ls.length*0.8){
      const span=ls.filter(l=>!left.includes(l)&&!right.includes(l));ls=[...span.filter(l=>l.y<Math.min(...left.map(x=>x.y))),...left.sort((a,b)=>a.y-b.y),...right.sort((a,b)=>a.y-b.y),...span.filter(l=>l.y>=Math.min(...left.map(x=>x.y)))]}
    else ls.sort((a,b)=>a.y-b.y);
    /* pictures, cropped from the page rendered at twice its size */
    if(images){try{
      let boxes=await pageImages(L,page,vp);
      const textArea=ls.length;boxes=boxes.filter(b=>!((b.x2-b.x)*(b.y2-b.y)>vp.width*vp.height*.8&&textArea>8));
      if(boxes.length){const k=2,c=document.createElement('canvas');c.width=Math.round(vp.width*k);c.height=Math.round(vp.height*k);
        const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);await page.render({canvasContext:g,viewport:page.getViewport({scale:k})}).promise;
        for(const b of boxes){const w=Math.round((b.x2-b.x)*k),h=Math.round((b.y2-b.y)*k);if(w<8||h<8)continue;
          const s2=Math.min(1,1100/w),cc=document.createElement('canvas');cc.width=Math.round(w*s2);cc.height=Math.round(h*s2);
          cc.getContext('2d').drawImage(c,b.x*k,b.y*k,w,h,0,0,cc.width,cc.height);
          ls.push({img:cc.toDataURL('image/jpeg',.82),y:b.y,x0:b.x,x1:b.x2,y2:b.y2,size:0,text:'',items:[]});
          /* drop text that sits inside the picture (labels already in the image) */
          ls=ls.filter(l=>l.img||!(l.y>b.y&&l.y<b.y2&&l.x0>=b.x-2&&l.x1<=b.x2+2))}
        ls.sort((a,b)=>a.y-b.y)}
    }catch(e){console.warn('pictures',e)}}
    pages.push({h:vp.height,w:vp.width,lines:ls});
    onProgress?.(n/pdf.numPages*(images?0.9:0.8));
  }
  /* running heads, running feet and page numbers */
  const key=t=>t.toLowerCase().replace(/\d+/g,'#').replace(/\s+/g,' ').trim();
  const freq=new Map();
  for(const p of pages)for(const l of p.lines){if(l.img)continue;if(l.y<p.h*0.1||l.y>p.h*0.9){const k=key(l.text);freq.set(k,(freq.get(k)||0)+1)}}
  for(const p of pages)p.lines=p.lines.filter(l=>{if(l.img)return true;const edge=l.y<p.h*0.1||l.y>p.h*0.9;if(!edge)return true;
    if(/^[\divxlc\s\-–—|.]+$/i.test(l.text))return false;return !((freq.get(key(l.text))||0)>=Math.max(3,pages.length*0.3))});
  /* body size and measure */
  const sizes=new Map();for(const p of pages)for(const l of p.lines){if(l.img)continue;const s=Math.round(l.size*2)/2;sizes.set(s,(sizes.get(s)||0)+l.text.length)}
  const body=[...sizes.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]||10;
  const blocks=[];let para=null,prev=null;
  const flush=()=>{if(para){blocks.push(para);para=null}};
  for(const p of pages){
    const bodyLines=p.lines.filter(l=>!l.img&&Math.abs(l.size-body)<body*0.15);
    const lm=bodyLines.length?Math.min(...bodyLines.map(l=>l.x0)):0,rm=bodyLines.length?Math.max(...bodyLines.map(l=>l.x1)):p.w;
    const gaps=[];for(let i=1;i<bodyLines.length;i++){const g=bodyLines[i].y-bodyLines[i-1].y;if(g>0&&g<body*3)gaps.push(g)}
    gaps.sort((a,b)=>a-b);const lead=gaps[Math.floor(gaps.length/2)]||body*1.25;
    let lastY=null;
    for(const l of p.lines){
      if(l.img){flush();blocks.push({img:l.img});lastY=l.y2;prev=null;continue}
      const big=l.size>body*1.22,head=big||(l.bold&&l.text.length<70&&l.x1<rm-body*4&&!/[.,;]$/.test(l.text));
      if(head&&l.text.length<120){
        if(para?.head&&para.size===Math.round(l.size)&&lastY!==null&&l.y-lastY<l.size*1.8){para.text+=' '+l.text}
        else{flush();para={head:true,level:l.size>body*1.6?1:2,text:l.text,size:Math.round(l.size)}}
        lastY=l.y;prev=l;continue}
      const gap=lastY===null?0:l.y-lastY;
      const indent=l.x0>lm+body*0.8&&l.x0<lm+body*4;
      const prevShort=prev&&!prev.head&&prev.x1<rm-body*2.5&&/[.!?:"”’)]$/.test(prev.text);
      const newPara=!para||para.head||gap>lead*1.45||indent||(prevShort&&lastY!==null);
      if(newPara){flush();para={text:l.text,center:Math.abs((l.x0+l.x1)/2-(lm+rm)/2)<body*2&&l.x1-l.x0<(rm-lm)*0.6}}
      else{
        if(/[A-Za-z]-$/.test(para.text)&&/^[a-z]/.test(l.text))para.text=para.text.slice(0,-1)+l.text;
        else if(/[­]$/.test(para.text))para.text=para.text.slice(0,-1)+l.text;
        else para.text+=' '+l.text;
      }
      lastY=l.y;prev=l;
    }
    /* a paragraph carries across the page break unless the page ended with a sentence and a short line */
    if(para&&!para.head&&prev&&prev.x1<rm-body*2.5&&/[.!?"”’]$/.test(para.text))flush();
    lastY=null;
  }
  flush();
  /* chapters: split on top-level headings, else every ~5000 words */
  const chapters=[];let cur=null;let words=0;
  const start=t=>{cur={title:t,parts:[]};chapters.push(cur);words=0};
  for(const b of blocks){
    if(b.head&&b.level===1){start(b.text);cur.parts.push(`<h2>${esc(b.text)}</h2>`);continue}
    if(!cur)start('');
    if(!b.head&&words>5000&&!blocks.some(x=>x.head&&x.level===1)){start('')}
    if(b.img){cur.parts.push(`<figure><img src="${b.img}" alt=""></figure>`);continue}
    if(b.head)cur.parts.push(`<h3>${esc(b.text)}</h3>`);
    else{cur.parts.push(`<p${b.center?' class="ctr np"':''}>${esc(b.text)}</p>`);words+=b.text.split(' ').length}
  }
  chapters.forEach((c,i)=>{if(!c.title)c.title=chapters.length>1?`Part ${i+1}`:(title||'Text')});
  onProgress?.(1);
  return {title,author,chapters:chapters.map(c=>({title:c.title,html:c.parts.join('')}))};
}

/* ---- EPUB export for converted books ---- */
export async function bookToEpub(book,data){
  const JSZip=await needZip();const z=new JSZip();
  z.file('mimetype','application/epub+zip',{compression:'STORE'});
  z.file('META-INF/container.xml','<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const x=s=>esc(s);
  const items=data.chapters.map((c,i)=>`<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('');
  const spine=data.chapters.map((c,i)=>`<itemref idref="c${i}"/>`).join('');
  const toXhtml=h=>new XMLSerializer().serializeToString(Object.assign(document.createElement('div'),{innerHTML:h})).replace(/^<div[^>]*>|<\/div>$/g,'');
  data.chapters.forEach((c,i)=>z.file(`OEBPS/c${i}.xhtml`,`<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${x(c.title)}</title><link rel="stylesheet" href="book.css"/></head><body>${toXhtml(c.html)}</body></html>`));
  z.file('OEBPS/book.css','body{font-family:serif;line-height:1.45}p{margin:0;text-indent:1.3em;text-align:justify}p.np,h2+p,h3+p{text-indent:0}.ctr{text-align:center}h2{text-align:center;margin:2em 0 1em}');
  z.file('OEBPS/nav.xhtml',`<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>${data.chapters.map((c,i)=>`<li><a href="c${i}.xhtml">${x(c.title)}</a></li>`).join('')}</ol></nav></body></html>`);
  z.file('OEBPS/content.opf',`<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">paperlight-${book.id}</dc:identifier><dc:title>${x(book.title)}</dc:title><dc:creator>${x(book.author||'Unknown')}</dc:creator><dc:language>en</dc:language><meta property="dcterms:modified">${new Date().toISOString().slice(0,19)}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="book.css" media-type="text/css"/>${items}</manifest><spine>${spine}</spine></package>`);
  return z.generateAsync({type:'blob',mimeType:'application/epub+zip'});
}

/* ---- backup: one zip with every book file, cover and reading position ---- */
export async function makeBackup(books,getFile){
  const JSZip=await needZip();const z=new JSZip();const recs=[];
  for(const b of books){const r={...b};delete r.cover;if(b.cover){z.file(`covers/${b.id}.jpg`,b.cover);r.hasCover=true}
    const f=await getFile(b.id);if(f)z.file(`files/${b.id}`,f);recs.push(r)}
  z.file('library.json',JSON.stringify({app:'paperlight',version:1,made:new Date().toISOString(),books:recs}));
  return z.generateAsync({type:'blob'});
}
export async function readBackup(blob){
  const JSZip=await needZip();const z=await JSZip.loadAsync(blob);const lib=JSON.parse(await z.file('library.json').async('string'));
  const out=[];for(const r of lib.books){const f=z.file(`files/${r.id}`);const c=z.file(`covers/${r.id}.jpg`);
    out.push({rec:{...r,cover:c?await c.async('blob'):null},file:f?await f.async('blob'):null})}
  return out;
}
