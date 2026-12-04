/* Paperlight ink: a small GPU simulation of ink soaking into paper.
   Based on the physics described for ink in absorbent paper (Chu & Tai, MoXi, SIGGRAPH 2005)
   and watercolour pigment behaviour (Curtis et al., SIGGRAPH 1997):
   - water wicks outward through a fibre network; dry fibres pin the front until enough water arrives,
     which makes the ragged, feathered edge of real ink
   - pigment rides with the water and piles up at the drying front (edge darkening)
   - pigment settles into the paper's low spots (granulation)
   - wet ink is darker and cooler; it lightens a little as it dries and sinks in
   Ink sources carry an arrival time, so lines and letters appear as if written by an unseen pen. */

const VS=`#version 300 es
in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`;

const STEP=`#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform sampler2D uS,uP,uSrc;uniform vec2 uPx;uniform float uT,uWrite,uInj,uK,uPin,uEvap,uDep,uCarry;
void main(){
  vec4 s=texture(uS,v);float W=s.r,P=s.g,D=s.b;
  vec4 pp=texture(uP,v);float perm=pp.r,pin=pp.g,h=pp.b;
  vec4 src=texture(uSrc,v);
  float t0=(src.g+(pp.g-.3)*.035)*uWrite;
  float on=src.r*smoothstep(t0,t0+.04,uT)*(1.-smoothstep(t0+.08,t0+.22,uT));
  W+=on*uInj*(1.-W);P+=on*uInj*.9*(1.-P);
  float dW=0.,dP=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    if(i==0&&j==0)continue;
    vec2 off=vec2(i,j)*uPx;vec4 n=texture(uS,v+off);vec4 np=texture(uP,v+off);
    float w=(i==0||j==0)?1.:.7071;
    float g=n.r-W;
    float k=uK*w*sqrt(perm*np.r);
    if(g>0.&&W<.015&&n.r<pin*uPin)k=0.;
    if(g<0.&&n.r<.015&&W<np.g*uPin)k=0.;
    float f=k*g;dW+=f;
    float c=g>0.?n.g/max(n.r,.02):P/max(W,.02);
    dP+=f*min(c,1.5)*uCarry;
  }
  W=max(0.,W+dW-uEvap*(.35+(1.-perm)*.65));P=max(0.,P+dP);
  float dry=1.-smoothstep(0.,.12,W);
  float dep=P*(uDep+dry*.35)*(.55+.9*(1.-h));
  D=min(1.6,D+dep);P-=dep;
  o=vec4(W,P,D,1.);
}`;

const DRAW=`#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform sampler2D uS,uP,uHi;uniform vec3 uInk,uPaper;uniform float uHalo,uMode,uAlphaPaper,uLevels,uT,uWrite,uCrisp;uniform vec2 uRes;
float hash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
void main(){
  vec4 s=texture(uS,v);vec4 hi=texture(uHi,v);vec4 pp=texture(uP,v);
  float W=s.r,P=s.g,D=s.b;
  float grain=.9+.2*pp.b+.06*(hash(floor(v*uRes*.5))-.5);
  float ta=(hi.g+(pp.g-.3)*.035)*uWrite;float arrived=smoothstep(ta-.01,ta+.16,uT);
  float core=smoothstep(.35,.65,hi.r)*arrived*uCrisp;
  float dens=(D*.95+P*1.25)*grain+core*1.5;
  float a=1.-exp(-2.6*dens);
  float wet=smoothstep(.02,.25,W);
  vec3 ink=mix(uInk,uInk*.72+vec3(0.,.01,.035),wet*.6);
  if(uLevels>1.){a=floor(a*uLevels+.5)/uLevels;}
  /* wet paper turns slightly darker and more translucent until it dries */
  vec3 paper=uPaper*(1.-.10*wet);
  if(uMode<.5){o=vec4(mix(paper,ink,a),1.);}
  else{
    float reveal=smoothstep(.06,.5,a+core);
    float halo=a*(1.-smoothstep(.0,.6,hi.r));
    float cover=uAlphaPaper*(1.-reveal);
    vec3 col=mix(uPaper,ink,clamp(halo*.95,0.,1.));
    float al=max(cover,halo*uHalo);
    o=vec4(col*al,al);
  }
}`;

function compile(gl,src,type){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
function program(gl,fs){const p=gl.createProgram();gl.attachShader(p,compile(gl,VS,gl.VERTEX_SHADER));gl.attachShader(p,compile(gl,fs,gl.FRAGMENT_SHADER));
  gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return p}
const hexRGB=h=>{h=h.trim();if(h.startsWith('#')){const n=parseInt(h.slice(1),16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]}
  const m=h.match(/[\d.]+/g)||[0,0,0];return m.slice(0,3).map(x=>x/255)};

/* paper: fibres (high permeability strands), pinning thresholds, and surface height for granulation */
function paperTexture(w,h,seed=1){
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
  g.fillStyle='#000';g.fillRect(0,0,w,h);
  let r=seed;const rnd=()=>(r=(r*16807)%2147483647)/2147483647;
  g.lineCap='round';
  const n=Math.round(w*h/26);
  for(let i=0;i<n;i++){
    const x=rnd()*w,y=rnd()*h,a=rnd()*Math.PI,len=6+rnd()*22,bend=(rnd()-.5)*.8;
    g.strokeStyle=`rgba(255,255,255,${.10+rnd()*.22})`;g.lineWidth=.6+rnd()*1.1;
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a+bend)*len*.5,y+Math.sin(a+bend)*len*.5,x+Math.cos(a)*len,y+Math.sin(a)*len);g.stroke();
  }
  const fib=g.getImageData(0,0,w,h).data;const out=new Uint8Array(w*h*4);
  const lo=new Float32Array(w*h);
  /* low-frequency height for granulation */
  const G=Math.max(4,Math.round(w/18)),gr=[...Array((G+1)*(G+1))].map(rnd);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const gx=x/w*G,gy=y/h*G,x0=gx|0,y0=gy|0,fx=gx-x0,fy=gy-y0,at=(i,j)=>gr[j*(G+1)+i];
    lo[y*w+x]=(at(x0,y0)*(1-fx)+at(x0+1,y0)*fx)*(1-fy)+(at(x0,y0+1)*(1-fx)+at(x0+1,y0+1)*fx)*fy;
  }
  for(let i=0;i<w*h;i++){
    const f=fib[i*4]/255;
    const perm=Math.min(1,.38+f*.9+rnd()*.08);
    const pin=Math.min(1,.10+(1-f)*.55*rnd()+rnd()*.12);
    const ht=Math.min(1,lo[i]*.6+rnd()*.4);
    out[i*4]=perm*255;out[i*4+1]=pin*255;out[i*4+2]=ht*255;out[i*4+3]=255;
  }
  return out;
}

export class Ink{
  /* opts: {mode:'draw'|'reveal', scale:sim pixels per CSS pixel, ink:'#..', paper:'#..', write:seconds, dry:seconds, levels, fps, crisp} */
  constructor(canvas,opts={}){
    this.c=canvas;this.o={mode:'draw',scale:1,write:2,dry:1.2,levels:0,fps:0,crisp:1,K:.045,pin:1.35,evap:.0028,dep:.02,carry:.75,inj:.38,...opts};
    const gl=canvas.getContext('webgl2',{premultipliedAlpha:true,alpha:true,antialias:false,preserveDrawingBuffer:false});
    if(!gl)throw new Error('no webgl2');this.gl=gl;
    this.half=!!gl.getExtension('EXT_color_buffer_float')||!!gl.getExtension('EXT_color_buffer_half_float');
    this.pStep=program(gl,STEP);this.pDraw=program(gl,DRAW);
    const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  }
  tex(w,h,data,float){const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
    if(float&&this.half)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);
    else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,data||null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t}
  /* src: a canvas (CSS size w x h, drawn at hi scale) whose red = coverage, green = arrival order */
  setup(cssW,cssH,srcCanvas){
    const gl=this.gl,dpr=Math.min(2.5,window.devicePixelRatio||1);
    this.c.width=Math.round(cssW*dpr);this.c.height=Math.round(cssH*dpr);
    const sw=Math.max(8,Math.round(cssW*this.o.scale)),sh=Math.max(8,Math.round(cssH*this.o.scale));this.sw=sw;this.sh=sh;
    /* sim-resolution copy of the source */
    const lc=document.createElement('canvas');lc.width=sw;lc.height=sh;const lg=lc.getContext('2d');lg.drawImage(srcCanvas,0,0,sw,sh);
    const flip=(cv)=>{const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;const out=new Uint8Array(d.length),rw=cv.width*4;
      for(let y=0;y<cv.height;y++)out.set(d.subarray((cv.height-1-y)*rw,(cv.height-y)*rw),y*rw);
      /* anti-aliased edges carry order x coverage; undo that so edges arrive with their letter, not early */
      for(let i=0;i<out.length;i+=4){const r=out[i];if(r<22){out[i]=0;out[i+1]=255}else if(r<255)out[i+1]=Math.min(255,Math.round(out[i+1]*255/r))}return out};
    this.tSrc=this.tex(sw,sh,flip(lc));
    this.tHi=this.tex(srcCanvas.width,srcCanvas.height,flip(srcCanvas));
    this.tPaper=this.tex(sw,sh,paperTexture(sw,sh,(Math.random()*1e6|0)+1));
    this.A=[this.tex(sw,sh,null,true),this.tex(sw,sh,null,true)];
    this.F=this.A.map(t=>{const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);return f});
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){this.half=false;this.A=[this.tex(sw,sh,null,false),this.tex(sw,sh,null,false)];
      this.F=this.A.map(t=>{const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return f})}
    this.cur=0;this.t=0;
  }
  colours(ink,paper){this.ink=hexRGB(ink);this.paper=hexRGB(paper)}
  step(n=1){const gl=this.gl,o=this.o,p=this.pStep;gl.useProgram(p);gl.viewport(0,0,this.sw,this.sh);
    const u=k=>gl.getUniformLocation(p,k);
    gl.uniform1i(u('uS'),0);gl.uniform1i(u('uP'),1);gl.uniform1i(u('uSrc'),2);gl.uniform2f(u('uPx'),1/this.sw,1/this.sh);
    gl.uniform1f(u('uWrite'),o.write);gl.uniform1f(u('uInj'),o.inj);gl.uniform1f(u('uK'),o.K);gl.uniform1f(u('uPin'),o.pin);
    gl.uniform1f(u('uEvap'),o.evap);gl.uniform1f(u('uDep'),o.dep);gl.uniform1f(u('uCarry'),o.carry);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.tPaper);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.tSrc);
    for(let i=0;i<n;i++){gl.uniform1f(u('uT'),this.t);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.A[this.cur]);
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.F[1-this.cur]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);this.cur=1-this.cur;}
  }
  draw(cover=1){const gl=this.gl,o=this.o,p=this.pDraw;gl.useProgram(p);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.c.width,this.c.height);
    const u=k=>gl.getUniformLocation(p,k);
    gl.uniform1i(u('uS'),0);gl.uniform1i(u('uP'),1);gl.uniform1i(u('uHi'),2);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.A[this.cur]);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.tPaper);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.tHi);
    gl.uniform3fv(u('uInk'),this.ink);gl.uniform3fv(u('uPaper'),this.paper);gl.uniform1f(u('uMode'),o.mode==='reveal'?1:0);
    gl.uniform1f(u('uAlphaPaper'),cover);gl.uniform1f(u('uLevels'),o.levels||0);gl.uniform1f(u('uT'),this.t);gl.uniform1f(u('uWrite'),o.write);
    gl.uniform1f(u('uCrisp'),o.crisp);gl.uniform1f(u('uHalo'),o.halo??.6);gl.uniform2f(u('uRes'),this.c.width,this.c.height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  /* run: the sim advances in fixed steps; e-paper mode updates the screen at a low, stepped rate */
  play({onFrame,coverFade=0.35}={}){
    const o=this.o,total=o.write+o.dry,stepsPerSec=150,dt=1/stepsPerSec;
    return new Promise(res=>{let last=performance.now(),acc=0,shown=0;this.stop=false;
      const tick=now=>{if(this.stop)return res();
        const el=Math.min(.05,(now-last)/1000*(1/(window.__slow||1)));last=now;acc+=el;
        let n=0;while(acc>=dt&&n<12){this.t+=dt;acc-=dt;n++}
        if(n)this.step(n);
        const frameGap=o.fps?1/o.fps:0;
        if(!frameGap||this.t-shown>=frameGap){shown=this.t;
          const cover=o.mode==='reveal'?Math.max(0,Math.min(1,(total-this.t)/coverFade)):1;
          this.draw(this.t<total-coverFade?1:cover);onFrame?.(this.t/total)}
        if(this.t>=total)return res();
        requestAnimationFrame(tick)};
      requestAnimationFrame(tick)});
  }
  /* run the simulation without drawing (used for tests and for skipping ahead) */
  finish(){const o=this.o,total=o.write+o.dry;while(this.t<total){this.t+=1/150;this.step(1)}this.draw(0)}
  destroy(){this.stop=true;const ext=this.gl.getExtension('WEBGL_lose_context');ext?.loseContext()}
}

/* ---------- building ink sources ---------- */
/* a source canvas: red = where ink goes, green = when it arrives (0..1 over the writing time) */
export function sourceCanvas(w,h,scale=2){const c=document.createElement('canvas');c.width=Math.round(w*scale);c.height=Math.round(h*scale);
  const g=c.getContext('2d');g.scale(scale,scale);g.fillStyle='#000';g.fillRect(0,0,w,h);return {c,g,scale}}
/* text written left to right, letter by letter; each glyph fills from its left edge */
export function inkText(g,text,x,y,font,t0,t1,{align='center',letterSpacing=0}={}){
  g.save();g.font=font;g.textBaseline='alphabetic';
  const chars=[...text];const widths=chars.map(ch=>g.measureText(ch).width+letterSpacing);const W=widths.reduce((a,b)=>a+b,0);
  let cx=align==='center'?x-W/2:align==='right'?x-W:x;
  chars.forEach((ch,i)=>{const a=t0+(t1-t0)*(i/chars.length),b=t0+(t1-t0)*((i+1)/chars.length);
    const gr=g.createLinearGradient(cx,0,cx+widths[i],0);gr.addColorStop(0,`rgb(255,${a*255|0},0)`);gr.addColorStop(1,`rgb(255,${b*255|0},0)`);
    g.fillStyle=gr;g.fillText(ch,cx,y);cx+=widths[i]});
  g.restore();return W;
}
/* a stroke drawn along its length (points in CSS px) */
export function inkPath(g,pts,width,t0,t1){
  let L=0;const seg=[];for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);seg.push(d);L+=d}
  let acc=0;g.save();g.lineCap='round';g.lineJoin='round';
  for(let i=1;i<pts.length;i++){const a=t0+(t1-t0)*acc/L;acc+=seg[i-1];const b=t0+(t1-t0)*acc/L;
    const gr=g.createLinearGradient(pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1]);gr.addColorStop(0,`rgb(255,${a*255|0},0)`);gr.addColorStop(1,`rgb(255,${b*255|0},0)`);
    g.strokeStyle=gr;g.lineWidth=typeof width==='function'?width(acc/L):width;g.beginPath();g.moveTo(...pts[i-1]);g.lineTo(...pts[i]);g.stroke()}
  g.restore();
}
export function sampleCurve(f,n=80){return [...Array(n+1)].map((_,i)=>f(i/n))}

/* reveal an element's content as if it were inked onto the page:
   every word is redrawn as an ink source in its own font and place, and every control's outline
   or fill becomes a source too, so the ink seeps into the real shapes, top to bottom */
export function revealSource(el){
  const r=el.getBoundingClientRect(),W=Math.ceil(r.width),H=Math.ceil(Math.min(r.height,el.clientHeight||r.height));
  const {c,g}=sourceCanvas(W,H,1.5);
  const items=[];
  const vis=e=>{const q=e.getBoundingClientRect();return q.bottom>r.top&&q.top<r.top+H&&q.width>0&&getComputedStyle(e).visibility!=='hidden'};
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;
  while((n=walker.nextNode())){const pe=n.parentElement;if(!pe||!n.nodeValue.trim()||pe.closest('[hidden]'))continue;
    const cs=getComputedStyle(pe);if(cs.display==='none'||cs.visibility==='hidden')continue;
    const font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;const up=cs.textTransform==='uppercase';
    const t=n.nodeValue;const re=/\S+/g;let m;
    while((m=re.exec(t))){const rg=document.createRange();rg.setStart(n,m.index);rg.setEnd(n,m.index+m[0].length);
      const q=rg.getClientRects()[0];if(!q||q.width===0||q.bottom<r.top||q.top>r.top+H)continue;
      items.push({kind:'text',x:q.left-r.left,y:q.top-r.top,w:q.width,h:q.height,s:up?m[0].toUpperCase():m[0],font,ls:parseFloat(cs.letterSpacing)||0})}}
  for(const e of el.querySelectorAll('button,input,.sw,.cv,.tog,hr,img,svg,.meter,.prog')){
    if(!vis(e)||e.closest('[hidden]'))continue;const q=e.getBoundingClientRect(),cs=getComputedStyle(e);
    const rad=Math.min(q.height/2,parseFloat(cs.borderTopLeftRadius)||0),bw=parseFloat(cs.borderTopWidth)||0;
    const bg=cs.backgroundColor,dark=/rgb\((\d+), (\d+), (\d+)\)/.exec(bg);
    const filled=dark&&(+dark[1]+ +dark[2]+ +dark[3])<300;
    const tag=e.tagName;
    items.push({kind:tag==='INPUT'?'line':tag==='svg'?'icon':tag==='IMG'||e.classList.contains('cv')?'pic':filled?'fill':bw>0||e.classList.contains('tog')?'box':'none',
      x:q.left-r.left,y:q.top-r.top,w:q.width,h:q.height,rad,bw:Math.max(1.2,bw)});
  }
  const rules=[...el.querySelectorAll('.row,.snd,.list li button')].filter(vis);
  for(const e of rules){const q=e.getBoundingClientRect();items.push({kind:'line',x:q.left-r.left,y:q.bottom-r.top-1,w:q.width,h:1.5})}
  if(parseFloat(getComputedStyle(el).borderTopWidth)>0)items.push({kind:'line',x:0,y:0,w:W,h:2});
  if(parseFloat(getComputedStyle(el).borderBottomWidth)>0)items.push({kind:'line',x:0,y:H-2,w:W,h:2});
  const maxY=Math.max(1,...items.map(i=>i.y));
  const col=(t)=>`rgb(255,${Math.round(Math.min(1,t)*255)},0)`;
  for(const it of items.sort((a,b)=>a.y-b.y||a.x-b.x)){
    if(it.kind==='none')continue;
    const a=Math.min(.85,it.y/maxY*.7+it.x/W*.12+Math.random()*.04),b=Math.min(1,a+(it.kind==='text'?.05+it.w/W*.25:.18));
    const gr=g.createLinearGradient(it.x,0,it.x+it.w,0);gr.addColorStop(0,col(a));gr.addColorStop(1,col(b));
    g.fillStyle=gr;g.strokeStyle=gr;
    if(it.kind==='text'){g.font=it.font;g.textBaseline='alphabetic';if('letterSpacing' in g)g.letterSpacing=it.ls+'px';
      const mt=g.measureText('Hg');const asc=mt.fontBoundingBoxAscent??mt.actualBoundingBoxAscent,desc=mt.fontBoundingBoxDescent??mt.actualBoundingBoxDescent;
      g.fillText(it.s,it.x,it.y+(it.h-(asc+desc))/2+asc)}
    else if(it.kind==='line'){g.fillRect(it.x,it.y,it.w,Math.max(1.5,it.h))}
    else if(it.kind==='fill'){g.beginPath();g.roundRect(it.x,it.y,it.w,it.h,it.rad);g.fill()}
    else if(it.kind==='box'){g.lineWidth=it.bw;g.beginPath();g.roundRect(it.x+it.bw/2,it.y+it.bw/2,it.w-it.bw,it.h-it.bw,it.rad);g.stroke()}
    else if(it.kind==='pic'){g.globalAlpha=.8;g.fillRect(it.x,it.y,it.w,it.h);g.globalAlpha=1}
    else if(it.kind==='icon'){g.lineWidth=1.6;g.beginPath();g.arc(it.x+it.w/2,it.y+it.h/2,Math.min(it.w,it.h)*.32,0,7);g.stroke()}
  }
  return {c,W,H,left:r.left,top:r.top};
}
