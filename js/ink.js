/* Paperlight ink v2: a GPU simulation of ink moving through paper, at full frame rate.
   Physics after Chu & Tai (MoXi, SIGGRAPH 2005) and Curtis et al. (SIGGRAPH 1997):
   - water wicks through a fibre network; dry fibres pin the front until enough water builds up,
     which gives the ragged, feathered edge of real ink
   - the water also MOVES: a curl-noise flow field (divergence-free, like a real fluid) carries
     water and pigment in slow swirls and tendrils; in menus a gentle outward push floods the page
   - pigment rides the water and piles up at the drying front (edge darkening), and settles into
     the paper's low spots (granulation)
   - wet paper is darker; as it dries the wash sinks in and fades
   Three uses: 'draw' (the opening screen writes itself), 'reveal' (a menu floods in from where you
   tapped, its words blooming as the ink reaches them, then the wash dries away) and 'drops'
   (a touch leaves a small ink bloom that spreads and sinks into the paper). */

const VS=`#version 300 es
in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`;

const NOISE=`
vec3 prm(vec3 x){return mod(((x*34.)+1.)*x,289.);}
float snoise(vec2 v){const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
  vec2 i=floor(v+dot(v,C.yy));vec2 x0=v-i+dot(i,C.xx);vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);
  vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod(i,289.);
  vec3 p=prm(prm(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));
  vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.);m=m*m;m=m*m;
  vec3 x=2.*fract(p*C.www)-1.;vec3 h=abs(x)-.5;vec3 ox=floor(x+.5);vec3 a0=x-ox;
  m*=1.79284291400159-.85373472095314*(a0*a0+h*h);
  vec3 g;g.x=a0.x*x0.x+h.x*x0.y;g.yz=a0.yz*x12.xz+h.yz*x12.yw;return 130.*dot(m,g);}
vec2 curl(vec2 p,float t){float e=.05;
  float a=snoise(p+vec2(0.,e)+t*.31),b=snoise(p-vec2(0.,e)+t*.31),c=snoise(p+vec2(e,0.)-t*.27),d=snoise(p-vec2(e,0.)-t*.27);
  return vec2(a-b,-(c-d))/(2.*e);}
float hash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
`;

const STEP=`#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform sampler2D uS,uP,uSrc;uniform vec2 uPx,uOrigin;
uniform float uT,uWrite,uInj,uK,uPin,uEvap,uDep,uCarry,uFade,uSwirl,uRadial,uAspect,uQuant,uMode,uSrcRad,uSrcDur,uVisit,uScale;
uniform vec4 uDrops[8];
${NOISE}
void main(){
  vec2 asp=vec2(uAspect,1.);
  vec4 s0=texture(uS,v);
  /* the flow: swirling curl noise everywhere water is, plus an outward push in menus */
  vec2 vel=curl(v*asp*2.2*uScale,uT)*uSwirl;
  if(uRadial>0.){vec2 d=(v-uOrigin)*asp;float L=length(d)+1e-4;vel+=d/L*uRadial*(.75+.5*snoise(v*asp*6.+uT*.5));}
  vec4 sa=texture(uS,v-vel*uPx);
  float W=sa.r,P=sa.g,D=s0.b,A=s0.a;
  vec4 pp=texture(uP,v);float perm=pp.r,pin=pp.g,h=pp.b;
  vec4 src=texture(uSrc,v);
  /* ink arriving */
  if(uMode<.5){
    float t0=(src.g+(pin-.3)*.035)*uWrite;
    float on=src.r*smoothstep(t0,t0+.04,uT)*(1.-smoothstep(t0+.08,t0+.24,uT));
    W+=on*uInj*(1.-W);P+=on*uInj*.9*(1.-P);
  }else if(uMode<1.5){
    vec2 dd=(v-uOrigin)*asp/uPx.y;float r=length(dd);
    float on=(1.-smoothstep(uSrcRad*.4,uSrcRad,r))*(1.-smoothstep(uSrcDur*.6,uSrcDur,uT));
    W+=on*uInj*(1.-W);P+=on*uInj*.55*(1.-P);
    /* words bloom as the wet front reaches them */
    float bloom=src.r*smoothstep(.02,.12,W)*(1.-A);
    P+=bloom*.22;
  }
  for(int k=0;k<8;k++){vec4 dr=uDrops[k];if(dr.w<=0.)continue;float age=uT-dr.z;if(age<0.||age>.16)continue;
    float r=length((v-dr.xy)*asp/uPx.y);float on=(1.-smoothstep(2.,6.*dr.w,r))*(1.-age/.16);
    W+=on*.55*(1.-W);P+=on*.45*(1.-P);}
  /* wicking through the fibres, with pinning at dry fibres */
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
  /* the wash sinks into the paper and fades */
  D=max(0.,D-uFade*D*(.6+.8*dry));
  A=clamp(A+smoothstep(.01,.1,W)*uVisit,0.,1.);
  if(uQuant>0.){float n=(hash(v*997.+uT*13.)-.5)/255.;W=max(0.,W+n);P=max(0.,P+n*.5);D=max(0.,D+n*.5);}
  o=vec4(W,P,D,A);
}`;

const DRAW=`#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform sampler2D uS,uP,uHi;uniform vec3 uInk,uPaper;uniform float uMode,uCover,uT,uWrite,uDry,uCrisp,uHalo,uMaxA;uniform vec2 uRes;
${NOISE}
void main(){
  vec4 s=texture(uS,v);vec4 hi=texture(uHi,v);vec4 pp=texture(uP,v);
  float W=s.r,P=s.g,D=s.b,A=s.a;
  float grain=.9+.2*pp.b+.06*(hash(floor(v*uRes*.5))-.5);
  float wet=smoothstep(.02,.25,W);
  vec3 ink=mix(uInk,uInk*.72+vec3(0.,.01,.035),wet*.6);
  if(uMode<.5){
    float ta=(hi.g+(pp.g-.3)*.035)*uWrite;float arrived=smoothstep(ta-.01,ta+.16,uT);
    float core=smoothstep(.35,.65,hi.r)*arrived*uCrisp;
    float dens=(D*.95+P*1.25)*grain+core*1.5;
    float a=1.-exp(-2.6*dens);
    vec3 paper=uPaper*(1.-.10*wet);
    o=vec4(mix(paper,ink,a),1.);
  }else if(uMode<1.5){
    float dens=(D*.9+P*1.1)*grain*uHalo;
    float a=clamp(1.-exp(-2.4*dens),0.,1.)*(1.-.92*smoothstep(uWrite*.75,uWrite+uDry*.85,uT));
    float cover=(1.-smoothstep(.12,.9,A))*uCover;
    vec3 paper=uPaper*(1.-.07*wet*(1.-cover));
    float al=a+cover*(1.-a);
    vec3 col=ink*a+paper*cover*(1.-a);
    float wetA=.07*wet*(1.-cover)*(1.-a);
    o=vec4(col+uInk*wetA,al+wetA);
  }else{
    float dens=(D*.9+P*1.2)*grain;
    float a=clamp(1.-exp(-2.6*dens),0.,1.)*uMaxA;
    float wa=.05*wet;
    o=vec4(ink*a,a+wa*(1.-a));
  }
}`;

function compile(gl,src,type){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
function program(gl,fs){const p=gl.createProgram();gl.attachShader(p,compile(gl,VS,gl.VERTEX_SHADER));gl.attachShader(p,compile(gl,fs,gl.FRAGMENT_SHADER));
  gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
  const u={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i);u[a.name.replace('[0]','')]=gl.getUniformLocation(p,a.name)}p.u=u;return p}
export const hexRGB=h=>{h=String(h).trim();if(h.startsWith('#')){const n=parseInt(h.slice(1),16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]}
  const m=h.match(/[\d.]+/g)||[0,0,0];return m.slice(0,3).map(x=>x/255)};

/* paper: fibres (high permeability strands), pinning thresholds, and surface height for granulation */
function paperTexture(w,h,seed=1){
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});
  g.fillStyle='#000';g.fillRect(0,0,w,h);
  let r=seed;const rnd=()=>(r=(r*16807)%2147483647)/2147483647;
  g.lineCap='round';
  const n=Math.round(w*h/24);
  for(let i=0;i<n;i++){
    const x=rnd()*w,y=rnd()*h,a=rnd()*Math.PI,len=6+rnd()*24,bend=(rnd()-.5)*.9;
    g.strokeStyle=`rgba(255,255,255,${.10+rnd()*.22})`;g.lineWidth=.6+rnd()*1.1;
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a+bend)*len*.5,y+Math.sin(a+bend)*len*.5,x+Math.cos(a)*len,y+Math.sin(a)*len);g.stroke();
  }
  const fib=g.getImageData(0,0,w,h).data;const out=new Uint8Array(w*h*4);
  const G=Math.max(4,Math.round(w/18)),gr=[...Array((G+1)*(G+1))].map(rnd);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,gx=x/w*G,gy=y/h*G,x0=gx|0,y0=gy|0,fx=gx-x0,fy=gy-y0,at=(a,b)=>gr[b*(G+1)+a];
    const lo=(at(x0,y0)*(1-fx)+at(x0+1,y0)*fx)*(1-fy)+(at(x0,y0+1)*(1-fx)+at(x0+1,y0+1)*fx)*fy;
    const f=fib[i*4]/255;
    out[i*4]=Math.min(1,.38+f*.9+rnd()*.08)*255;out[i*4+1]=Math.min(1,.10+(1-f)*.55*rnd()+rnd()*.12)*255;
    out[i*4+2]=Math.min(1,lo*.6+rnd()*.4)*255;out[i*4+3]=255;
  }
  return out;
}

export function webgl2OK(){try{return !!document.createElement('canvas').getContext('webgl2')}catch(e){return false}}

export class Ink{
  /* opts: mode 'draw'|'reveal'|'drops', scale (sim px per CSS px), write, dry, swirl, radial, fade, ... */
  constructor(canvas,opts={}){
    const M={draw:{K:.045,pin:1.35,evap:.0036,dep:.022,carry:.6,inj:.36,swirl:.11,radial:0,fade:.006,visit:0,halo:1,maxA:1},
      reveal:{K:.055,pin:.9,evap:.0026,dep:.022,carry:1.05,inj:.9,swirl:.75,radial:4.2,fade:.014,visit:.12,halo:.44,maxA:1,srcRad:22,srcDur:.5},
      drops:{K:.06,pin:.9,evap:.006,dep:.035,carry:1,inj:.6,swirl:.28,radial:0,fade:.022,visit:0,halo:1,maxA:.42}};
    this.c=canvas;this.o={mode:'draw',scale:1,write:2,dry:1.2,crisp:1,...M[opts.mode||'draw'],...opts};
    const gl=canvas.getContext('webgl2',{premultipliedAlpha:true,alpha:true,antialias:false,preserveDrawingBuffer:false});
    if(!gl)throw new Error('no webgl2');this.gl=gl;
    this.half=!!gl.getExtension('EXT_color_buffer_float')||!!gl.getExtension('EXT_color_buffer_half_float');
    this.pStep=program(gl,STEP);this.pDraw=program(gl,DRAW);
    const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    this.drops=new Float32Array(32);this.dropN=0;this.origin=[.5,.5];
  }
  tex(w,h,data,float){const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
    if(float&&this.half)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);
    else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,data||null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t}
  fbos(){const gl=this.gl,sw=this.sw,sh=this.sh;
    const make=f=>{this.A=[this.tex(sw,sh,null,f),this.tex(sw,sh,null,f)];
      this.F=this.A.map(t=>{const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
        gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);return fb});
      return gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE};
    if(!make(true)){this.half=false;make(false)}
    this.cur=0;
  }
  /* src: canvas (CSS w x h drawn at some scale): red = where ink goes, green = when it arrives */
  setup(cssW,cssH,srcCanvas){
    const gl=this.gl,dpr=Math.min(2.5,window.devicePixelRatio||1);
    this.cw=cssW;this.ch=cssH;
    this.c.width=Math.round(cssW*dpr);this.c.height=Math.round(cssH*dpr);
    const sw=Math.max(8,Math.round(cssW*this.o.scale)),sh=Math.max(8,Math.round(cssH*this.o.scale));this.sw=sw;this.sh=sh;
    const flip=(cv)=>{const d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,cv.width,cv.height).data;const out=new Uint8Array(d.length),rw=cv.width*4;
      for(let y=0;y<cv.height;y++)out.set(d.subarray((cv.height-1-y)*rw,(cv.height-y)*rw),y*rw);
      /* anti-aliased edges carry order x coverage: undo it, and make empty pixels arrive last so blending never makes edges early */
      for(let i=0;i<out.length;i+=4){const r=out[i];if(r<22){out[i]=0;out[i+1]=255}else if(r<255)out[i+1]=Math.min(255,Math.round(out[i+1]*255/r))}return out};
    if(srcCanvas){
      const lc=document.createElement('canvas');lc.width=sw;lc.height=sh;lc.getContext('2d',{willReadFrequently:true}).drawImage(srcCanvas,0,0,sw,sh);
      this.tSrc=this.tex(sw,sh,flip(lc));this.tHi=this.tex(srcCanvas.width,srcCanvas.height,flip(srcCanvas));
    }else{const z=new Uint8Array(4*4);this.tSrc=this.tex(2,2,z);this.tHi=this.tex(2,2,z)}
    this.tPaper=this.tex(sw,sh,paperTexture(sw,sh,(Math.random()*1e6|0)+1));
    this.fbos();this.t=0;
  }
  colours(ink,paper){this.ink=hexRGB(ink);this.paper=hexRGB(paper)}
  setOrigin(x,y){x=Math.max(6,Math.min(this.cw-6,x));y=Math.max(6,Math.min(this.ch-6,y));this.origin=[x/this.cw,1-y/this.ch]}
  /* a touch: x,y in CSS px of this canvas */
  drop(x,y,size=1){const k=(this.dropN++%8)*4;this.drops.set([x/this.cw,1-y/this.ch,this.t,size],k)}
  step(n=1){const gl=this.gl,o=this.o,p=this.pStep,u=p.u;gl.useProgram(p);gl.viewport(0,0,this.sw,this.sh);
    gl.uniform1i(u.uS,0);gl.uniform1i(u.uP,1);gl.uniform1i(u.uSrc,2);gl.uniform2f(u.uPx,1/this.sw,1/this.sh);
    gl.uniform1f(u.uWrite,o.write);gl.uniform1f(u.uInj,o.inj);gl.uniform1f(u.uK,o.K);gl.uniform1f(u.uPin,o.pin);
    gl.uniform1f(u.uEvap,this.half?o.evap:o.evap*1.6);gl.uniform1f(u.uDep,o.dep);gl.uniform1f(u.uCarry,o.carry);gl.uniform1f(u.uFade,o.fade);
    gl.uniform1f(u.uSwirl,o.swirl);gl.uniform1f(u.uRadial,o.radial);gl.uniform1f(u.uAspect,this.sw/this.sh);gl.uniform1f(u.uQuant,this.half?0:1);
    gl.uniform1f(u.uMode,o.mode==='draw'?0:o.mode==='reveal'?1:2);gl.uniform2f(u.uOrigin,...this.origin);
    gl.uniform1f(u.uSrcRad,o.srcRad||10);gl.uniform1f(u.uSrcDur,o.srcDur||.3);gl.uniform1f(u.uVisit,o.visit);gl.uniform1f(u.uScale,Math.max(.6,this.sh/300));
    gl.uniform4fv(u.uDrops,this.drops);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.tPaper);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.tSrc);
    for(let i=0;i<n;i++){gl.uniform1f(u.uT,this.t);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.A[this.cur]);
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.F[1-this.cur]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);this.cur=1-this.cur;this.t+=1/150}
  }
  draw(cover=1){const gl=this.gl,o=this.o,p=this.pDraw,u=p.u;gl.useProgram(p);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.c.width,this.c.height);
    gl.uniform1i(u.uS,0);gl.uniform1i(u.uP,1);gl.uniform1i(u.uHi,2);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.A[this.cur]);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.tPaper);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.tHi);
    gl.uniform3fv(u.uInk,this.ink);gl.uniform3fv(u.uPaper,this.paper);gl.uniform1f(u.uMode,o.mode==='draw'?0:o.mode==='reveal'?1:2);
    gl.uniform1f(u.uCover,cover);gl.uniform1f(u.uT,this.t);gl.uniform1f(u.uWrite,o.write);gl.uniform1f(u.uDry,o.dry);gl.uniform1f(u.uCrisp,o.crisp);
    gl.uniform1f(u.uHalo,o.halo);gl.uniform1f(u.uMaxA,o.maxA);gl.uniform2f(u.uRes,this.c.width,this.c.height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  /* run for write+dry seconds at full frame rate; the sim takes fixed 1/150 s steps */
  play({onFrame,coverFade=.3,until}={}){
    const o=this.o,total=until??(o.write+o.dry);
    return new Promise(res=>{let last=performance.now(),acc=0;this.stop=false;
      const tick=now=>{if(this.stop)return res();
        const el=Math.min(.05,(now-last)/1000/(window.__slow||1));last=now;acc+=el;
        let n=0;while(acc>=1/150&&n<10){acc-=1/150;n++}
        if(n)this.step(n);
        const cover=o.mode==='reveal'?Math.max(0,Math.min(1,(total-this.t)/coverFade)):1;
        this.draw(cover);onFrame?.(this.t/total);
        if(this.t>=total)return res();
        requestAnimationFrame(tick)};
      requestAnimationFrame(tick)});
  }
  destroy(){this.stop=true;try{this.gl.getExtension('WEBGL_lose_context')?.loseContext()}catch(e){}}
}

/* ---------- a full-screen layer that answers every touch with a little ink ---------- */
export class TouchInk{
  constructor(){this.on=false;this.cv=document.createElement('canvas');this.cv.className='touchink';this.cv.setAttribute('aria-hidden','true');document.body.appendChild(this.cv);
    this.ink=new Ink(this.cv,{mode:'drops',scale:.5});this.resize();this.running=false;this.lastTouch=-9;
    addEventListener('resize',()=>this.resize())}
  resize(){this.ink.setup(innerWidth,innerHeight,null)}
  colours(ink,paper){this.ink.colours(ink,paper)}
  touch(x,y,size=1){
    this.ink.drop(x,y,size);this.lastTouch=this.ink.t;
    if(this.running)return;this.running=true;
    let last=performance.now(),acc=0;
    const tick=now=>{const el=Math.min(.05,(now-last)/1000);last=now;acc+=el;let n=0;while(acc>=1/150&&n<8){acc-=1/150;n++}
      if(n)this.ink.step(n);this.ink.draw(1);
      if(this.ink.t-this.lastTouch>2.6){this.running=false;this.resize();this.ink.draw(1);return}
      requestAnimationFrame(tick)};
    requestAnimationFrame(tick);
  }
}

/* ---------- building ink sources ---------- */
export function sourceCanvas(w,h,scale=2){const c=document.createElement('canvas');c.width=Math.round(w*scale);c.height=Math.round(h*scale);
  const g=c.getContext('2d',{willReadFrequently:true});g.scale(scale,scale);g.fillStyle='#000';g.fillRect(0,0,w,h);return {c,g,scale}}
export function inkText(g,text,x,y,font,t0,t1,{align='center',letterSpacing=0,alt=false}={}){
  g.save();g.font=font;g.textBaseline='alphabetic';
  const chars=[...text];const widths=chars.map(ch=>g.measureText(ch).width+letterSpacing);const W=widths.reduce((a,b)=>a+b,0);
  let cx=align==='center'?x-W/2:align==='right'?x-W:x;
  chars.forEach((ch,i)=>{const a=t0+(t1-t0)*(i/chars.length),b=t0+(t1-t0)*((i+1)/chars.length);
    const gr=g.createLinearGradient(cx,0,cx+widths[i],0);gr.addColorStop(0,`rgb(255,${a*255|0},${alt?255:0})`);gr.addColorStop(1,`rgb(255,${b*255|0},${alt?255:0})`);
    g.fillStyle=gr;g.fillText(ch,cx,y);cx+=widths[i]});
  g.restore();return W;
}
export function inkPath(g,pts,width,t0,t1){
  let L=0;const seg=[];for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);seg.push(d);L+=d}
  let acc=0;g.save();g.lineCap='round';g.lineJoin='round';
  for(let i=1;i<pts.length;i++){const a=t0+(t1-t0)*acc/L;acc+=seg[i-1];const b=t0+(t1-t0)*acc/L;
    const gr=g.createLinearGradient(pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1]);gr.addColorStop(0,`rgb(255,${a*255|0},0)`);gr.addColorStop(1,`rgb(255,${b*255|0},0)`);
    g.strokeStyle=gr;g.lineWidth=typeof width==='function'?width(acc/L):width;g.beginPath();g.moveTo(...pts[i-1]);g.lineTo(...pts[i]);g.stroke()}
  g.restore();
}
export function sampleCurve(f,n=80){return [...Array(n+1)].map((_,i)=>f(i/n))}

/* the words and controls of a menu, redrawn as ink shapes so the flood can bloom into them */
export function revealSource(el){
  const r=el.getBoundingClientRect(),W=Math.ceil(r.width),H=Math.ceil(Math.min(r.height,innerHeight-r.top));
  const {c,g}=sourceCanvas(W,H,Math.min(2,devicePixelRatio||1));
  g.fillStyle='rgb(255,255,0)';g.strokeStyle='rgb(255,255,0)';
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;
  while((n=walker.nextNode())){const pe=n.parentElement;if(!pe||!n.nodeValue.trim()||pe.closest('[hidden]'))continue;
    const cs=getComputedStyle(pe);if(cs.display==='none'||cs.visibility==='hidden')continue;
    g.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;g.textBaseline='alphabetic';
    const up=cs.textTransform==='uppercase';const t=n.nodeValue;const re=/\S+/g;let m;
    while((m=re.exec(t))){const rg=document.createRange();rg.setStart(n,m.index);rg.setEnd(n,m.index+m[0].length);
      const q=rg.getClientRects()[0];if(!q||!q.width||q.bottom<r.top||q.top>r.top+H)continue;
      const mt=g.measureText('Hg');const asc=mt.fontBoundingBoxAscent??mt.actualBoundingBoxAscent,desc=mt.fontBoundingBoxDescent??mt.actualBoundingBoxDescent;
      g.fillText(up?m[0].toUpperCase():m[0],q.left-r.left,q.top-r.top+(q.height-(asc+desc))/2+asc)}}
  for(const e of el.querySelectorAll('button,input,.sw,.cv,.tog')){const q=e.getBoundingClientRect();if(!q.width||q.bottom<r.top||q.top>r.top+H||e.closest('[hidden]'))continue;
    const cs=getComputedStyle(e),rad=Math.min(q.height/2,parseFloat(cs.borderTopLeftRadius)||0),bw=parseFloat(cs.borderTopWidth)||0;
    const m=/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(cs.backgroundColor);const dark=m&&(m[4]===undefined||+m[4]>.5)&&(+m[1]+ +m[2]+ +m[3])<300;
    g.beginPath();g.roundRect(q.left-r.left+.75,q.top-r.top+.75,q.width-1.5,q.height-1.5,rad);
    if(dark||e.classList.contains('cv')){g.globalAlpha=.7;g.fill();g.globalAlpha=1}else{g.lineWidth=bw>0||e.tagName==='INPUT'?1.5:1;g.stroke()}}
  return {c,W,H,left:r.left,top:r.top};
}
