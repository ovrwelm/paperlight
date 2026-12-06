/* Paperlight opening screen: the Phonebook drawing is inked onto bare paper.
   img/opening-map.png (made by tools/make-opening.py) says when the spreading ink reaches every
   pixel (red) and how much ink sits there, softened (green) and sharp (blue). A WebGL shader plays
   it back: wet drops spread along the pen lines, the front creeps unevenly on paper fibres, fresh
   ink is darker, glossy and bleeds a little past the line, then dries into the finished drawing. */

const TMAX=8,END=5.6,RS=.9; /* RS: when the rain begins, just before the booth appears */
/* the drawing's own box inside img/opening.jpg, in image pixels */
const CX=432,CY=1012,CW=638,CH=1110;

const VS='attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS=`precision highp float;
uniform sampler2D uImg,uMap,uPap,uMask;
uniform vec2 uRes,uSize;uniform vec4 uBox;uniform float uT,uF,uPx,uFd;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec2 uv=(p-uBox.xy)/uBox.zw,ip=uv*uSize,c=clamp(uv,0.,1.);
  float gr=vn(ip*.8)*.6+vn(ip*2.3)*.4;
  vec3 bg=texture2D(uPap,vec2(.5,.03)).rgb*(.975+.05*gr);
  vec3 O=texture2D(uImg,c).rgb,M=texture2D(uMap,c).rgb;
  vec3 paper=mix(O,texture2D(uPap,c).rgb*(.975+.05*gr),smoothstep(0.,.05,max(M.b,M.g*.6)));
  /* when the ink gets here: the stored time, roughened by paper fibres */
  float sf=texture2D(uMask,c).g; /* 1 on the outline strokes: they all fade in together */
  float T=M.r*${TMAX}.+((vn(ip*.05)-.5)*.6+(vn(ip*.45)-.5)*.18+(vn(ip*1.7)-.5)*.07)*(1.-sf);
  float age=uT-T;
  vec3 col=mix(paper,O,smoothstep(0.,mix(.34,.22,sf),age));
  /* the booth dissolves into bare paper (the title above it stays) */
  float ds=smoothstep(0.,.3,uFd*1.3-(vn(ip*.03)*.6+vn(ip*.12)*.4)*.3)*smoothstep(740.,820.,ip.y);
  col=mix(col,texture2D(uPap,c).rgb*(.975+.05*gr),ds);
  vec3 wi=vec3(.075,.05,.035);
  float wet=smoothstep(-.1,.18,age)*(1.-smoothstep(.2,2.4,age))*(1.-sf); /* the outline fades in as final ink: no wet look */
  float halo=M.g*(.55+.9*vn(ip*.4+3.)*vn(ip*.13+9.)*2.);
  col=mix(col,wi,clamp(halo*wet*.85,0.,1.)*(1.-.4*M.b));
  col=mix(col,wi,M.b*wet*.55);
  col=mix(col,wi,clamp(exp(-max(age,0.)*4.)*step(0.,age)*M.g*.6*(1.-sf),0.,1.));
  /* wet ink catches the light at its edges */
  vec2 px=1.5/uSize;
  float gx=texture2D(uMap,c+vec2(px.x,0.)).g-texture2D(uMap,c-vec2(px.x,0.)).g;
  float gy=texture2D(uMap,c+vec2(0.,px.y)).g-texture2D(uMap,c-vec2(0.,px.y)).g;
  vec3 n=normalize(vec3(-gx*5.,-gy*5.,1.));
  col+=pow(max(dot(n,normalize(vec3(-.5,-.6,.62))),0.),24.)*wet*M.g*.45;
  /* pen-sketched rain from the top of the screen, behind the title: five depths of hairline streaks, ripples on the ground; it starts once the booth is inked */
  vec2 rc=(ip-vec2(415.,1180.))/vec2(300.,400.);
  float zone=(1.-smoothstep(1.,1.8,abs(rc.x)))*(1.-smoothstep(1600.,1750.,ip.y))*smoothstep(0.,.9,uT-${RS.toFixed(2)}-max(ip.y,0.)/1700.*.9);
  float rn=0.;
  for(int L=0;L<5;L++){
    float fl=float(L),wc=11.+fl*5.5,P=260.+fl*65.,len=22.+fl*12.,hw=max(.2+.07*fl,.5*uPx);
    float q=ip.x-ip.y*(.15+.012*fl),cl=floor(q/wc),a=h(vec2(cl,fl+1.)),b=h(vec2(cl,fl+9.));
    float v=(380.+fl*75.)*(.85+.3*h(vec2(cl,fl+3.)));
    float dx=abs(fract(q/wc)*wc-wc*(.2+.6*a)+sin(ip.y*.03+a*6.)*.9);
    float ph=fract((ip.y-v*uT)/P+b),t=ph*P/len;
    float on=step(.3+.05*fl,h(vec2(cl,fl+5.)))*step(t,1.);
    float cov=clamp((hw+.5*uPx-dx)/uPx,0.,1.);
    rn=max(rn,on*cov*pow(t,1.4)*(.3+.1*fl));
  }
  /* ripples where drops hit the wet ground */
  vec2 g=vec2(ip.x/44.,(ip.y-1500.)/16.),gi=floor(g),gf=fract(g);
  float rp=h(gi+7.),ph2=fract(uT*.8+rp),rr=ph2*8.;
  vec2 d2=(gf-vec2(.3+.4*h(gi+3.),.3+.4*h(gi+5.)))*vec2(44.,16.)*vec2(1.,2.6);
  rn=max(rn,step(.5,rp)*step(0.,ip.y-1490.)*step(ip.y,1600.)*(1.-smoothstep(.2,.2+uPx,abs(length(d2)-rr)))*(1.-ph2)*.35);
  col=mix(col,vec3(.2,.15,.12),clamp(rn,0.,1.)*zone*(1.-uFd)*(1.-texture2D(uMask,c).r)*(1.-clamp(M.g*1.6,0.,1.))*(.75+.25*vn(ip*.9)));
  vec2 e=min(uv,1.-uv)*uBox.zw;
  gl_FragColor=vec4(mix(bg,col,smoothstep(0.,uF,min(e.x,e.y))),1.);
}`;

const load=f=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=new URL('../img/'+f,import.meta.url).href});

export function openingMap(cv,{W,H,still=false,keep=false}){
  const dpr=Math.min(2,devicePixelRatio||1);
  cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
  const gl=cv.getContext('webgl',{alpha:false,antialias:false});
  if(!gl)throw new Error('no webgl');
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(pr,'a');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  gl.viewport(0,0,cv.width,cv.height);gl.clearColor(.97,.91,.85,1);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  const U=n=>gl.getUniformLocation(pr,n);
  let stopped=false,want=null;const ctl={};
  const done=Promise.all([load('opening.jpg'),load('opening-map.png'),load('opening-paper.png'),load('opening-mask.png')]).then(imgs=>new Promise(res=>{
    imgs.forEach((im,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
      for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)});
    ['uImg','uMap','uPap','uMask'].forEach((n,i)=>gl.uniform1i(U(n),i));
    const iw=imgs[0].naturalWidth,ih=imgs[0].naturalHeight;
    /* the drawing fits the screen with a little air around it; wider screens fade the paper's edges out */
    const s=Math.min(W*.9/CW,H*.86/CH)*dpr;
    gl.uniform2f(U('uRes'),cv.width,cv.height);gl.uniform2f(U('uSize'),iw,ih);
    gl.uniform4f(U('uBox'),cv.width/2-CX*s,cv.height/2-CY*s,iw*s,ih*s);gl.uniform1f(U('uF'),70*s);gl.uniform1f(U('uPx'),1/s);
    const uT=U('uT'),uFd=U('uFd'),k=window.__slow||1;let S0=performance.now(),fd=0,fade=null,ended=false;
    const draw=t=>{gl.uniform1f(uT,t);gl.uniform1f(uFd,fd);gl.drawArrays(gl.TRIANGLES,0,3)};
    /* keep: after END the loop goes on (the rain falls) so the booth and rain can be faded out */
    const frame=now=>{if(stopped){res();return}
      const t=(now-S0)/1000/k;
      if(fade){const x=Math.min(1,(now-fade.from)/fade.ms);fd=x*x*(3-2*x)}
      draw(t);
      if(t>=END&&!ended){ended=true;res()}
      if(t>=END&&!keep)return;
      if(fade&&fd>=1){ctl.running=false;fade.ok();fade=null;return}
      requestAnimationFrame(frame)};
    ctl.seek=t=>{S0=performance.now()-t*1000*k};
    ctl.fade=ms=>new Promise(ok=>{fade={ms,from:performance.now(),ok};if(!ctl.running){ctl.running=true;requestAnimationFrame(frame)}});
    if(want!=null)ctl.seek(want);
    if(still){fd=1;draw(END+2);res();return}
    ctl.running=true;requestAnimationFrame(frame)}));
  return{done,stop(){stopped=true},seek:t=>{want=t;ctl.seek?.(t)},fadeOut:ms=>done.then(()=>ctl.fade(ms))};
}
