/* Paperlight ink v3: a fine pen soaking into paper.
   v2 simulated ink drifting in water. This one follows how a fountain pen actually marks a page:
   - ink runs THROUGH each stroke from where the nib touched down, so letters fill along their own
     lines (a geodesic flood inside the shape, not a wipe across the screen)
   - where the nib lands and lifts it pools into a small blot
   - at the stroke edge the ink wicks out along single paper fibres: thin, spidery hairlines
     (capillary feathering along cellulose, the "soft spidery edge" of ink on uncoated paper)
   - fresh ink is wet and heavy, then settles lighter in the middle and darker at the rim as it dries
   Input is a mask canvas from sourceCanvas()/inkText()/inkPath()/revealSource():
   R = coverage, G = when that part should be written (0..1), B > 128 = second ink colour. */

const hex=h=>{h=String(h).trim();if(h.startsWith('#')){let s=h.slice(1);if(s.length===3)s=[...s].map(c=>c+c).join('');const n=parseInt(s,16);return [n>>16&255,n>>8&255,n&255]}
  const m=h.match(/[\d.]+/g);return m?m.slice(0,3).map(Number):[40,40,40]};
const sstep=x=>x<=0?0:x>=1?1:x*x*(3-2*x);

/* binary heap keyed on Float32 distances */
class Heap{constructor(n){this.k=new Float32Array(n);this.v=new Int32Array(n);this.n=0}
  push(key,val){let i=this.n++;const k=this.k,v=this.v;while(i>0){const p=(i-1)>>1;if(k[p]<=key)break;k[i]=k[p];v[i]=v[p];i=p}k[i]=key;v[i]=val}
  pop(){const k=this.k,v=this.v,top=v[0];this.last=k[0];const key=k[--this.n],val=v[this.n];let i=0;
    for(;;){let c=2*i+1;if(c>=this.n)break;if(c+1<this.n&&k[c+1]<k[c])c++;if(k[c]>=key)break;k[i]=k[c];v[i]=v[c];i=c}k[i]=key;v[i]=val;return top}}

export class Pen{
  constructor(cv,o={}){this.cv=cv;this.mode=o.mode||'draw';this.write=o.write??1;this.dry=o.dry??.6;this.stop=false;this.feather=o.feather??1;this.blots=o.blots??(this.mode==='draw')}
  colours(ink,bg,ink2){this.ink=hex(ink);this.bg=hex(bg);this.ink2=hex(ink2||ink)}
  setOrigin(x,y){this.ox=x;this.oy=y}
  setup(W,H,src){
    const w=src.width,h=src.height,s=w/W;this.s=s;this.cv.width=w;this.cv.height=h;
    const g=this.cv.getContext('2d');this.g=g;
    const d=src.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
    const N=w*h,cov=new Float32Array(N),gt=new Float32Array(N),alt=new Uint8Array(N);
    let x0=w,y0=h,x1=0,y1=0;
    for(let i=0;i<N;i++){const r=d[i*4];if(r>8){cov[i]=r/255;gt[i]=d[i*4+1]/255;alt[i]=d[i*4+2]>128?1:0;const x=i%w,y=(i/w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
    this.w=w;this.h=h;
    /* 1. pieces of ink: connected shapes (letters, strokes) */
    const comp=new Int32Array(N).fill(-1),comps=[];const q=new Int32Array(N);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*w+x;if(cov[i]<.04||comp[i]>=0)continue;
      const id=comps.length;let qh=0,qt=0;q[qt++]=i;comp[i]=id;let gmin=2,gmax=-1,seed=i,best=1e9,n=0;
      const ox=(this.ox??0)*s,oy=(this.oy??0)*s;
      while(qh<qt){const j=q[qh++];n++;const jx=j%w,jy=(j/w)|0;
        if(this.mode==='draw'){if(gt[j]<gmin){gmin=gt[j];seed=j}}else{const dd=(jx-ox)**2+(jy-oy)**2;if(dd<best){best=dd;seed=j}}
        if(gt[j]>gmax)gmax=gt[j];
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=jx+dx,ny=jy+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const k=ny*w+nx;if(comp[k]<0&&cov[k]>=.04){comp[k]=id;q[qt++]=k}}}
      comps.push({seed,gmin,gmax,n,best:Math.sqrt(best)})}
    /* 2. how far the ink must travel inside its own shape to reach each pixel */
    let M=0;for(const c of comps)M+=c.n;
    const geo=new Float32Array(N).fill(Infinity),heap=new Heap(M*8+16);
    for(const c of comps){geo[c.seed]=0;heap.push(0,c.seed)}
    const R2=Math.SQRT2;
    while(heap.n){const j=heap.pop(),dj=heap.last;if(dj>geo[j])continue;const jx=j%w,jy=(j/w)|0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=jx+dx,ny=jy+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const k=ny*w+nx;
        if(cov[k]<.04)continue;const nd=dj+(dx&&dy?R2:1);if(nd<geo[k]&&heap.n<heap.k.length){geo[k]=nd;heap.push(nd,k)}}}
    for(const c of comps){c.gmaxGeo=0;c.far=c.seed}
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*w+x,c=comp[i];if(c<0)continue;const C=comps[c];if(geo[i]>C.gmaxGeo&&isFinite(geo[i])){C.gmaxGeo=geo[i];C.far=i}}
    /* 3. when each piece starts and how long the pen takes to run through it (seconds) */
    const total=this.mode==='draw'?2.2*this.write:.7*Math.max(.6,this.write*1.4);
    const diag=Math.hypot(w,h);
    for(const c of comps){
      if(this.mode==='draw'){c.t0=c.gmin*total;c.dur=Math.max(.05,(c.gmax-c.gmin)*total)}
      else{c.t0=(c.best/diag)*total*.75;c.dur=Math.min(total*.35,c.gmaxGeo/(1300*s))}}
    const T=new Float32Array(N).fill(Infinity),A=new Float32Array(N),Ink2=alt;
    const isEdge=i=>{const x=i%w,y=(i/w)|0;return x<1||y<1||x>=w-1||y>=h-1||cov[i-1]<.5||cov[i+1]<.5||cov[i-w]<.5||cov[i+w]<.5};
    const grain=i=>{const x=i%w,y=(i/w)|0;const v=Math.sin(x*12.9898+y*78.233)*43758.5453;return v-Math.floor(v)};
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*w+x,c=comp[i];if(c<0)continue;const C=comps[c];
      const f=C.gmaxGeo>0&&isFinite(geo[i])?geo[i]/C.gmaxGeo:0;T[i]=C.t0+f*C.dur;
      /* dried tone: lighter in the belly of a stroke, darker at its rim, with a little granulation */
      A[i]=cov[i]*(isEdge(i)?1:.86+grain(i)*.08)}
    /* 4. blots where the nib touched down and lifted */
    const extra=[];
    if(this.blots)for(const c of comps){if(c.gmaxGeo<10*s)continue;const half=Math.max(1,c.n/Math.max(1,c.gmaxGeo)/2);
      /* only pen lines pool at their ends; type is already a finished letterform */
      if(half>1.6*s)continue;const rb=Math.min(2.6*s,Math.max(1.2*s,half*1.5));
      for(const [p,tt] of [[c.seed,c.t0],[c.far,c.t0+c.dur]]){const px=p%w,py=(p/w)|0,r=Math.ceil(rb);
        for(let yy=-r;yy<=r;yy++)for(let xx=-r;xx<=r;xx++){const dd=Math.hypot(xx,yy);if(dd>rb)continue;const nx=px+xx,ny=py+yy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const k=ny*w+nx;
          const a=Math.min(1,(rb-dd)/1.2);if(a>A[k]||T[k]===Infinity){if(T[k]===Infinity){T[k]=tt+.03;extra.push(k);Ink2[k]=Ink2[p]}A[k]=Math.max(A[k],a)}}}}
    /* 5. feathering: ink wicks out along single paper fibres that touch a wet edge */
    if(this.feather>0){
      const bx0=Math.max(0,x0-12*s),by0=Math.max(0,y0-12*s),bx1=Math.min(w-1,x1+12*s),by1=Math.min(h-1,y1+12*s);
      const count=Math.round((bx1-bx0)*(by1-by0)/(150*s*s)*this.feather);let seed=1234567;const rnd=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296};
      for(let f=0;f<count;f++){const fx=bx0+rnd()*(bx1-bx0),fy=by0+rnd()*(by1-by0),a=rnd()*Math.PI,len=(2+rnd()*rnd()*7)*s,bend=(rnd()-.5)*.3/s;
        const pts=[];let ang=a,px=fx,py=fy;for(let j=0;j<len;j++){const ix=px|0,iy=py|0;if(ix<0||iy<0||ix>=w||iy>=h)break;const k=iy*w+ix;if(!pts.length||pts[pts.length-1]!==k)pts.push(k);px+=Math.cos(ang);py+=Math.sin(ang);ang+=bend}
        let anchor=-1;for(let j=0;j<pts.length;j++)if(cov[pts[j]]>.5&&T[pts[j]]<Infinity){anchor=j;break}
        if(anchor<0)continue;const tA=T[pts[anchor]],strength=.22+rnd()*.33;
        const run=(dir)=>{let out=0;for(let j=anchor+dir;j>=0&&j<pts.length;j+=dir){const k=pts[j];if(cov[k]>.5){out=0;continue}out++;
          const a2=strength*Math.pow(1-out/(len+1),1.4);if(a2<.05)break;if(T[k]===Infinity){T[k]=tA+.06+(out/s)*.03;extra.push(k);Ink2[k]=Ink2[pts[anchor]];A[k]=a2}else if(cov[k]<.5)A[k]=Math.max(A[k],a2)}};
        run(1);run(-1)}}
    /* 6. the pixels that will ever hold ink, in the order they get it */
    let list=[];for(let y=Math.max(0,y0-14*s);y<=Math.min(h-1,y1+14*s);y++)for(let x=Math.max(0,x0-14*s);x<=Math.min(w-1,x1+14*s);x++){const i=y*w+x;if(T[i]<Infinity&&A[i]>0)list.push(i)}
    list.sort((a,b)=>T[a]-T[b]);this.list=Int32Array.from(list);this.T=T;this.A=A;this.alt=Ink2;
    this.end=list.length?T[list[list.length-1]]:0;
    this.img=g.createImageData(w,h);this.px=new Uint32Array(this.img.data.buffer);
    if(this.mode==='reveal'){const [r,gg,b]=this.bg,v=(255<<24)|(b<<16)|(gg<<8)|r;this.px.fill(v)}
    g.putImageData(this.img,0,0);
  }
  draw(){}
  pixel(i,t){const T=this.T[i];if(t<T)return false;const soft=.045,wet=this.dry*.9;
    const p=sstep((t-T)/soft),wv=1-sstep((t-T-soft)/wet);
    const a=Math.min(1,this.A[i]*p*(1+.22*wv));const ink=this.alt[i]?this.ink2:this.ink;
    if(this.mode==='reveal'){const bg=this.bg;const r=bg[0]+(ink[0]-bg[0])*a,g=bg[1]+(ink[1]-bg[1])*a,b=bg[2]+(ink[2]-bg[2])*a;this.px[i]=(255<<24)|(b<<16)|(g<<8)|r}
    else this.px[i]=((a*255)<<24)|(ink[2]<<16)|(ink[1]<<8)|ink[0];
    return true}
  async play({coverFade=0}={}){
    const L=this.list,w=this.w,g=this.g;let done=0;const t0=performance.now();const tail=.045+this.dry*.9;
    await new Promise(res=>{const frame=()=>{if(this.stop)return res();const t=(performance.now()-t0)/1000;
      let x0=w,y0=this.h,x1=-1,y1=-1;const mark=i=>{const x=i%w,y=(i/w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y};
      /* finished pixels settle once; the wet band is recomputed every frame */
      while(done<L.length&&this.T[L[done]]+tail<t){this.pixel(L[done],t);mark(L[done]);done++}
      for(let k=done;k<L.length;k++){const i=L[k];if(this.T[i]>t)break;this.pixel(i,t);mark(i)}
      if(x1>=0)g.putImageData(this.img,0,0,x0,y0,x1-x0+1,y1-y0+1);
      if(t>this.end+tail)return res();requestAnimationFrame(frame)};requestAnimationFrame(frame)});
    if(coverFade&&!this.stop){this.cv.style.transition=`opacity ${coverFade}s ease-out`;this.cv.style.opacity='0';await new Promise(r=>setTimeout(r,coverFade*1000))}
  }
  destroy(){this.list=this.T=this.A=null}
}

/* a touch leaves a small nib mark: a dot that pools, sends a few hairlines along the fibres, then sinks in */
export class TouchPen{
  constructor(){const c=document.createElement('canvas');c.className='touchink';document.body.appendChild(c);this.c=c;this.g=c.getContext('2d');this.drops=[];this.ink=[40,60,50];this.size()}
  size(){const d=Math.min(2,devicePixelRatio||1);this.d=d;this.c.width=innerWidth*d;this.c.height=innerHeight*d}
  colours(ink){this.ink=hex(ink)}
  touch(x,y,k=1){if(this.c.width!==Math.round(innerWidth*this.d))this.size();
    const hairs=[...Array(5+Math.floor(Math.random()*5))].map(()=>{const a=Math.random()*6.283;return{a,len:(4+Math.random()*Math.random()*14)*k,bend:(Math.random()-.5)*.25,w:.45+Math.random()*.5}});
    this.drops.push({x,y,k,t0:performance.now(),r:(1.6+Math.random()*1.1)*k,hairs});if(!this.run){this.run=true;requestAnimationFrame(()=>this.frame())}}
  frame(){const g=this.g,d=this.d,now=performance.now();g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,innerWidth,innerHeight);
    const [r,gg,b]=this.ink;
    this.drops=this.drops.filter(p=>{const t=(now-p.t0)/1000;if(t>1.5)return false;
      const life=t<.7?1:1-sstep((t-.7)/.8);const grow=sstep(t/.12),spread=sstep(t/.5);
      g.fillStyle=`rgba(${r},${gg},${b},${.82*life})`;g.beginPath();g.arc(p.x,p.y,p.r*grow,0,6.283);g.fill();
      g.strokeStyle=`rgba(${r},${gg},${b},${.5*life})`;g.lineCap='round';
      for(const h of p.hairs){g.lineWidth=h.w;g.beginPath();let x=p.x+Math.cos(h.a)*p.r*.8,y=p.y+Math.sin(h.a)*p.r*.8,a=h.a;g.moveTo(x,y);
        const L=h.len*spread;for(let s=0;s<L;s+=1.5){x+=Math.cos(a)*1.5;y+=Math.sin(a)*1.5;a+=h.bend*.15;g.lineTo(x,y)}g.stroke()}
      return true});
    if(this.drops.length)requestAnimationFrame(()=>this.frame());else{this.run=false;g.clearRect(0,0,innerWidth,innerHeight)}}
}
