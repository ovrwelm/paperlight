/* Paperlight Shelf, in 3D. A phone port of "The Complete Shelf" by Mint (MIT, see vendor/MINT-LICENSE):
   https://github.com/mintdotgg/mint-playground/tree/main/experiences/complete-shelf
   Kept from it: spines face you, the chosen book slides out into a clear lane, turns, and settles forward (book-motion.ts);
   exponential damping; drag, then a magnetic landing; one invisible box per book for tapping; OrbitControls only while inspecting.
   Changed: our own covers, a phone-sized camera, one shared WebGL context, our books instead of a catalog. */
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {INKS} from './covers.js';

/* ---- desk props: CC0 models from KayKit (see assets/desk), plus a few things drawn in code ---- */
const PROPS={   /* file, height in shelf units (a book is 1.97 tall), width of the gap it gets */
  lamp:['lamp_table',1.6,.9],mug:['mug_full',.5,.55],plant:['cactus_small_A',.62,.55],frame:['pictureframe_standing_A',1.05,.75],stack:['book_set',.62,.85],notebook:[null,0,1.05]};
const CYCLE=['mug','plant','notebook','frame','stack'];
let MODELS=null;
function loadModels(){return MODELS||(MODELS=import('three/addons/loaders/GLTFLoader.js').then(async({GLTFLoader})=>{
  const ld=new GLTFLoader(),out={};
  await Promise.all([...new Set(Object.values(PROPS).map(p=>p[0]).filter(Boolean))].map(async f=>{out[f]=(await ld.loadAsync(`assets/desk/${f}.gltf`)).scene}));
  return out}).catch(e=>{MODELS=null;throw e}))}
const glowTex=(()=>{let t;return()=>t||(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64);
  r.addColorStop(0,'#fff');r.addColorStop(.35,'#ffffff55');r.addColorStop(1,'#ffffff00');g.fillStyle=r;g.fillRect(0,0,128,128);t=new THREE.CanvasTexture(c);return t})()})();
const lampGlow=()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,128,128);
  const r=g.createRadialGradient(64,64,0,64,64,64);for(let i=0;i<=12;i++){const u=i/12;r.addColorStop(u,`rgba(255,183,102,${Math.exp(-u*u*6).toFixed(3)})`)}   /* soft bell-shaped fall-off, no visible rim */g.fillStyle=r;g.fillRect(0,0,128,128);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t};
function fabricTex(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#d9772f';g.fillRect(0,0,64,64);
  for(let i=0;i<64;i+=2){g.fillStyle=i%4?'rgba(255,190,120,.2)':'rgba(120,45,5,.18)';g.fillRect(i,0,1,64);g.fillStyle=i%4?'rgba(120,45,5,.15)':'rgba(255,190,120,.18)';g.fillRect(0,i,64,1)}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
function woodTex(len){const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');
  g.fillStyle='#6b4a36';g.fillRect(0,0,512,128);let s=11;const r=()=>(s=(s*16807)%2147483647)/2147483647;
  for(let i=0;i<70;i++){const y=r()*128,a=.04+r()*.1;g.strokeStyle=r()>.5?`rgba(40,22,12,${a})`:`rgba(190,140,100,${a*.8})`;g.lineWidth=.6+r()*1.6;g.beginPath();g.moveTo(0,y);
    for(let x=0;x<=512;x+=64)g.lineTo(x,y+(r()-.5)*5);g.stroke()}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(Math.max(1,len/4),1);t.anisotropy=4;return t}
function ruled(w,h,lines,margin){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle='#efe6d2';g.fillRect(0,0,w,h);
  g.strokeStyle='#8aa3b855';g.lineWidth=1.5;for(let y=h*.14;y<h;y+=h/lines){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}
  if(margin){g.strokeStyle='#c4584a77';g.beginPath();g.moveTo(w*.14,0);g.lineTo(w*.14,h);g.stroke()}
  g.strokeStyle='#3a4a6a99';g.lineWidth=2;let s=5;const r=()=>(s=(s*16807)%2147483647)/2147483647;     /* a few lines of scribbled handwriting */
  for(let k=0;k<4;k++){const y=h*.14+k*h/lines*(1+.0)-4;g.beginPath();g.moveTo(w*.2,y);for(let x=w*.2;x<w*(.5+r()*.35);x+=9)g.lineTo(x,y-3-r()*6*(k%2?1:.6));g.stroke()}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
function notebook(){const g=new THREE.Group(),cover=new THREE.MeshStandardMaterial({color:INKS.brick,roughness:.8}),paper=new THREE.MeshStandardMaterial({color:'#fff',roughness:.9,map:ruled(256,320,13,true)});
  const add=(geo,m,x,y,z,ry)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.rotation.y=ry||0;o.castShadow=o.receiveShadow=true;g.add(o);return o};
  add(new RoundedBoxGeometry(.78,.1,1,2,.02),[cover,cover,paper,cover,cover,cover],0,.05,0,.14);                 /* the notebook, open page up */
  add(new RoundedBoxGeometry(.7,.012,.9,1,.004),new THREE.MeshStandardMaterial({color:'#fff',roughness:.9,map:ruled(256,320,13,false)}),.12,.116,.08,-.32);   /* a loose sheet on top */
  add(new RoundedBoxGeometry(.7,.012,.9,1,.004),new THREE.MeshStandardMaterial({color:'#efe6d2',roughness:.9}),-.18,.122,.2,.5);
  const pen=new THREE.Group(),body=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.62,6),new THREE.MeshStandardMaterial({color:INKS.mustard,roughness:.6})),tip=new THREE.Mesh(new THREE.ConeGeometry(.022,.07,6),new THREE.MeshStandardMaterial({color:'#d9b48a'}));
  tip.position.y=-.34;pen.add(body,tip);pen.rotation.z=Math.PI/2;pen.rotation.y=.5;pen.position.set(.36,.15,-.28);pen.traverse(o=>o.castShadow=true);g.add(pen);
  return g}

const OVER=36,W=1.31,H=1.965,PRESENT_Z=.4,SHELF_Z=-.64,P_SCALE=1.035,FOCUS_Z=1.4,FOCUS_SCALE=.92,YAW=Math.PI/2,PY1=.32,PY2=.7,PIT2=.4;   /* presented book is angled (PY1); inspected twists further (PY2) and tips forward (PIT2) */
const DUR=[.11,.14,.13,.13,.14,.11],PH=['retreat','turn','shelve','extract','turn','settle'];   /* out: 0-2, in: 3-5 */
const clamp01=v=>Math.min(1,Math.max(0,v)),sm=v=>(v=clamp01(v))*v*(3-2*v),lerp=(a,b,t)=>a+(b-a)*t,easeOut=v=>1-(1-clamp01(v))**3;
const damp=(a,b,l,dt)=>a+(b-a)*(1-Math.exp(-l*dt));

/* one renderer for the whole page: a new WebGL context on every filter tap would hit the browser's cap */
let R=null;
function renderer(){
  if(R)return R;
  const canvas=document.createElement('canvas');canvas.className='sh-gl';
  const r=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});   /* throws without WebGL: the caller falls back to the flat shelf */
  r.outputColorSpace=THREE.SRGBColorSpace;r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFShadowMap;
  return R=r;
}

/* the pose of the presented book while the shelf changes hands (book-motion.ts) */
function layoutLane(maxT){return SHELF_Z+W/2+Math.hypot(W,maxT)/2*1.08+.035}
function browsePose(k,t,lane){const e=sm(t);
  switch(k){
    case 0:return {z:lerp(PRESENT_Z,lane,e),yaw:PY1,s:lerp(P_SCALE,1,e)};
    case 1:return {z:lane,yaw:lerp(PY1,YAW,e),s:1};
    case 2:return {z:lerp(lane,SHELF_Z,e),yaw:YAW,s:1};
    case 3:return {z:lerp(SHELF_Z,lane,e),yaw:YAW,s:1};
    case 4:return {z:lane,yaw:lerp(YAW,PY1,e),s:1};
    default:return {z:lerp(lane,PRESENT_Z,e),yaw:PY1,s:lerp(1,P_SCALE,e)}}}
function focusPose(p){const a=sm(Math.min(1,p/.55)),b=sm(Math.max(0,(p-.55)/.45));return {z:lerp(PRESENT_Z,FOCUS_Z,a),yaw:lerp(PY1,PY2,sm(Math.min(1,p/.8))),pit:PIT2*sm(Math.min(1,p/.8)),s:lerp(P_SCALE,FOCUS_SCALE,b)}}

function spineTex(title,author,key){
  const c=document.createElement('canvas');c.width=128;c.height=1024;const g=c.getContext('2d');
  g.fillStyle=INKS[key];g.fillRect(0,0,128,1024);
  g.fillStyle='#ffffff14';g.fillRect(0,0,10,1024);g.fillStyle='#00000026';g.fillRect(112,0,16,1024);
  g.fillStyle='#ffffff30';g.fillRect(0,70,128,3);g.fillRect(0,951,128,3);
  g.fillStyle=key==='paper'?INKS.dark:INKS.paper;g.textBaseline='middle';
  g.save();g.translate(64,512);g.rotate(Math.PI/2);           /* reads top to bottom, like a spine */
  let px=58;const f=p=>`800 ${p}px "Archivo V",Archivo,system-ui,sans-serif`;g.font=f(px);
  const room=(author?640:820);while(g.measureText(title).width>room&&px>22){px-=2;g.font=f(px)}
  g.textAlign='left';g.fillText(title,-420,-(author?14:0));
  if(author){g.font='500 30px "Martian V","Archivo V",system-ui,sans-serif';g.globalAlpha=.75;g.textAlign='right';g.fillText(author.split(' ').pop(),420,0)}
  g.restore();
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}

/* list: [{id,title,author,pages}]; img(i): the cover <img> for book i; tint(img): ink name; cb: {active(i),mode(m),open(i),menu(i)} */
export function mountShelf(stage,list,{img,tint,cb}){
  const r=renderer(),canvas=r.domElement,N=list.length,ac=new AbortController(),sig={signal:ac.signal}; r.autoClear=false;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(33,1,.1,60);
  scene.add(new THREE.HemisphereLight('#ffeccd','#6e5848',1.45));
  const key=new THREE.DirectionalLight('#ffe9c9',2.1);key.position.set(-3.5,6,5.5);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-7,right:7,top:6,bottom:-2,near:.5,far:22});key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.0005;key.shadow.normalBias=.04;scene.add(key,key.target);
  const rim=new THREE.DirectionalLight('#c8d5e5',.9);rim.position.set(5,3,-4);scene.add(rim);

  /* the shelf: one long plank and a lip */
  const shelf=new THREE.Group(),furniture=new THREE.Group();shelf.add(furniture);scene.add(shelf);
  const thick=list.map(b=>.17+.17*Math.min(1,b.pages/700)),gap=.02,centre=[],gaps=[];let cur=0;
  const addGap=kind=>{const wd=PROPS[kind][2]+.8;gaps.push({kind,x:cur+wd/2});cur+=wd+gap};   /* +.8: the front book is 1.3 wide, so a prop needs room beside it */
  addGap('lamp');   /* the lamp stands just before the first (most recent) book, then something small after every second book */
  thick.forEach((t,i)=>{cur+=t/2;centre[i]=cur;cur+=t/2+gap;if((i+1)%2===0&&i<N-1)addGap(CYCLE[(i/2|0)%CYCLE.length])});
  const len=cur+16,plankMat=new THREE.MeshStandardMaterial({color:'#fff',roughness:.7,map:woodTex(len)});
  const plank=new THREE.Mesh(new RoundedBoxGeometry(len,.22,3.6,3,.04),plankMat);plank.position.set(cur/2,-.11,.4);plank.receiveShadow=true;furniture.add(plank);
  const lip=new THREE.Mesh(new RoundedBoxGeometry(len,.14,.16,3,.03),new THREE.MeshStandardMaterial({color:'#7d5942',roughness:.6}));lip.position.set(cur/2,-.07,2.15);furniture.add(lip);

  /* orange fabric hung behind the books, in soft vertical folds */
  const fab=fabricTex();fab.repeat.set(len*2.2,14);
  const fg=new THREE.PlaneGeometry(len,7.5,Math.ceil(len*7),20),fpos=fg.attributes.position;
  for(let i=0;i<fpos.count;i++){const x=fpos.getX(i);fpos.setZ(i,Math.sin(x*2.3)*.12+Math.sin(x*.8+1.3)*.18)}
  fg.computeVertexNormals();
  const cloth=new THREE.Mesh(fg,new THREE.MeshPhysicalMaterial({color:'#fff',map:fab,roughness:1,sheen:1,sheenRoughness:.5,sheenColor:new THREE.Color('#ffb36b')}));
  cloth.position.set(cur/2,3.1,-2);cloth.receiveShadow=true;furniture.add(cloth);
  /* books */
  const lane=layoutLane(Math.max(...thick)),picks=[],textures=[];
  const books=list.map((b,i)=>{
    const t=thick[i],slot=new THREE.Group(),content=new THREE.Group(),phys=new THREE.Group();
    slot.position.set(centre[i],H/2,.04);slot.add(content);content.add(phys);
    const keyName=['brick','forest','mustard','dark','paper'][[...b.title].reduce((a,c)=>a*31+c.charCodeAt(0)>>>0,7)%5];
    const board=new THREE.MeshStandardMaterial({color:INKS[keyName],roughness:.78}),front=new THREE.MeshStandardMaterial({color:INKS[keyName],roughness:.72});
    const paper=new THREE.MeshStandardMaterial({color:'#e9dfca',roughness:.9});
    const sp=new THREE.MeshStandardMaterial({color:'#fff',roughness:.7,map:spineTex(b.title,b.author,keyName)});textures.push(sp.map);
    const mesh=(g,m,x,y,z)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;phys.add(o);return o};
    mesh(new RoundedBoxGeometry(W-.075,H-.105,Math.max(.08,t-.052),3,.018),paper,0,0,0);
    const bg=new RoundedBoxGeometry(W,H,.034,4,.025);
    mesh(bg,[board,board,board,board,front,board],0,0,t/2);mesh(bg,board,0,0,-t/2);
    mesh(new RoundedBoxGeometry(.055,H-.01,t+.012,3,.018),[board,sp,board,board,board,board],-W/2+.022,0,0);
    const pick=new THREE.Mesh(new THREE.BoxGeometry(W,H,t+.07),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));pick.userData.i=i;content.add(pick);picks.push(pick);
    shelf.add(slot);
    /* the cover arrives later (it is printed on demand): put it on the front board and match the spine's ink to it */
    const im=img(i),apply=()=>{if(!im||!im.naturalWidth)return;const tx=new THREE.Texture(im);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;tx.needsUpdate=true;textures.push(tx);
      front.map=tx;front.color.set('#fff');front.needsUpdate=true;
      const k=tint(im);if(k){const old=sp.map;sp.map=spineTex(b.title,b.author,k);textures.push(sp.map);old.dispose();sp.needsUpdate=true}};
    if(im){if(im.complete&&im.naturalWidth)apply();else im.addEventListener('load',apply,{once:true,...sig})}
    return {slot,content,pose:{z:SHELF_Z,yaw:YAW,s:1}};
  });
  const place=(bk,p)=>{bk.content.position.z=p.z;bk.content.rotation.y=p.yaw;bk.content.rotation.x=p.pit||0;bk.content.scale.setScalar(p.s);bk.pose=p};

  /* desk props: the models arrive a moment after the shelf, so books never wait for them */
  const LAMP=4.5,lampLight=new THREE.PointLight('#ffae55',0,0,2),steam=[],glows=[];shelf.add(lampLight);
  loadModels().then(M=>{if(ac.signal.aborted)return;
    gaps.forEach((g,gi)=>{const [file,h]=PROPS[g.kind],w=new THREE.Group();w.position.set(g.x,0,1.05);
      if(file){const o=M[file].clone(true),v=new THREE.Vector3();o.rotation.y=g.kind==='lamp'?.5:(gi%2?.4:-.35);
        const b0=new THREE.Box3().setFromObject(o).getSize(v);o.scale.setScalar(Math.min(h/v.y,PROPS[g.kind][2]*.9/Math.max(v.x,v.z)));const bb=new THREE.Box3().setFromObject(o);
        o.position.set(-(bb.min.x+bb.max.x)/2,-bb.min.y,-(bb.min.z+bb.max.z)/2);
        o.traverse(m=>{if(m.isMesh){m.castShadow=m.receiveShadow=true;if(m.material){m.material.roughness=.85;m.material.metalness=0;if(g.kind==='lamp'){m.material=m.material.clone();m.material.emissive=new THREE.Color('#ffc57a');m.material.emissiveIntensity=.5}}}});w.add(o);
        if(g.kind==='mug'){const sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z,top=new THREE.Mesh(new THREE.CircleGeometry(sz*.36,24),new THREE.MeshStandardMaterial({color:'#8a4a1f',roughness:.25}));   /* the model is a beer mug with foam: a dark tea surface covers the foam; the handle sticks out to one side, so the body is centred sz/2 from that edge */
          top.rotation.x=-Math.PI/2;top.position.set(-sx/2+sz/2,bb.max.y-bb.min.y-.015,0);w.add(top)}}
      else w.add(notebook());
      if(g.kind==='lamp'){lampLight.position.set(g.x,h*.9,-.3);   /* close to the fabric so it washes the folds like a real lamp */
        const m=cloth.material,GS=8,e=m.emissiveMap=lampGlow(),uc=(g.x-cur/2)/len+.5,vc=(h*.8-(cloth.position.y-3.75))/7.5;   /* the glow is part of the cloth */
        e.repeat.set(len/GS,7.5/GS);e.offset.set(.5-uc*e.repeat.x,.5-vc*e.repeat.y);m.emissive.set('#fff');m.emissiveIntensity=1.6;m.needsUpdate=true}
      if(g.kind==='mug')for(let k=0;k<3;k++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex(),color:'#fff4e2',transparent:true,opacity:0,depthWrite:false}));sp.userData={x:g.x,y:h+.08,k};steam.push(sp);w.add(sp)}
      furniture.add(w)})}).catch(e=>console.warn('desk props unavailable',e));
  const tick=ts=>{lampLight.intensity=furniture.visible?LAMP:0;
    steam.forEach(sp=>{const u=sp.userData,t=((ts/1000)*.32+u.k/3)%1;sp.position.set(Math.sin(t*5+u.k*2)*.06,u.y+t*.75,.05);sp.scale.setScalar(.2+t*.34);sp.material.opacity=Math.sin(Math.PI*t)*.3})};

  /* state */
  let loading=0,target=0,scroll=0,shown=0,tr=null,mode='browse',fp=0,idleT=0,dragging=false,controls=null,selected=0,lastTs=0,raf=0,fromPos=new THREE.Vector3(),fromTgt=new THREE.Vector3(),isolated=false;
  /* the two panes (header above, foreground below) cast soft shadows into the opening; drawn inside the window only, so a book pushed out stays unshaded */
  const ovScene=new THREE.Scene(),ovCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  ovScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'varying vec2 v;void main(){float t=1.-smoothstep(0.,.3,1.-v.y),b=1.-smoothstep(0.,.22,v.y),a=t*t*.24+b*b*.18+(1.-smoothstep(0.,.05,min(v.x,1.-v.x)))*.1;gl_FragColor=vec4(.1,.04,.01,a);}'})));
  const camA=new THREE.PerspectiveCamera(33,1,.1,60),winK={v:0},shiftK={v:0},home=new THREE.Vector3(),homeTgt=new THREE.Vector3(0,1.1,.1),tgt=new THREE.Vector3(),bookC=new THREE.Vector3();
  books.forEach((b,i)=>place(b,i===0?{z:PRESENT_Z,yaw:PY1,s:P_SCALE}:{z:SHELF_Z,yaw:YAW,s:1}));
  const setMode=m=>{mode=m;stage.dataset.mode=m;cb.mode(m)};
  const size=()=>{const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight),a=w/h,H2=h+2*OVER;
    r.setPixelRatio(Math.min(devicePixelRatio,1.5));r.setSize(w,H2,false);camera.aspect=w/H2;
    camera.fov=2*THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(33/2))*H2/h));   /* taller canvas, same scale */
    /* back far enough that the presented book plus a sliver of its neighbours fills the width, and its full height fits */
    const k=2*Math.tan(THREE.MathUtils.degToRad(33/2));camera.updateProjectionMatrix();
    home.set(0,1.1,PRESENT_Z+Math.max(2.95/(k*a),2.6/k));if(mode==='browse')camera.position.copy(home);if(mode==='browse')camera.lookAt(homeTgt);
    camA.fov=camera.fov;camA.aspect=camera.aspect;camA.position.copy(home);camA.lookAt(homeTgt);camA.updateProjectionMatrix()};
  new ResizeObserver(size).observe(stage);
  canvas.style.cssText=`top:-${OVER}px;height:calc(100% + ${2*OVER}px);--m:${OVER}px`;   /* the canvas reaches past the stage so a book can overlap the header and the area below */
  stage.prepend(canvas);size();
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  const hit=e=>{const b=canvas.getBoundingClientRect();ndc.set((e.clientX-b.left)/b.width*2-1,-((e.clientY-b.top)/b.height)*2+1);ray.setFromCamera(ndc,camera);
    const h=ray.intersectObjects(picks.filter(p=>p.parent.parent.visible!==false),false)[0];return h?h.object.userData.i:-1};

  const browseTo=i=>{target=Math.max(0,Math.min(N-1,i))};
  const focus=()=>{if(mode!=='browse'||tr)return;selected=shown;controls=null;loading=0;shiftK.v=0;setMode('focusing')};
  const back=async()=>{if(mode!=='inspect'&&mode!=='focusing')return;
    if(controls){fromPos.copy(camera.position);fromTgt.copy(controls.target);controls.dispose();controls=null}else{fromPos.copy(camera.position);fromTgt.copy(homeTgt)}
    setMode('returning')};
  const toggle=()=>mode==='browse'?focus():back();

  /* input: drag moves the shelf, a quick tap picks a book */
  let d0=0,s0=0,moved=false,t0=0,lp=0;const unit=()=>Math.max(105,canvas.clientWidth*.11)*.42;   /* ~ one book per 45px on a phone */
  canvas.addEventListener('pointerdown',e=>{if(mode!=='browse')return;d0=e.clientX;s0=target;moved=false;t0=e.timeStamp;dragging=true;canvas.setPointerCapture(e.pointerId);
    const i=hit(e);clearTimeout(lp);if(i>=0)lp=setTimeout(()=>{if(!moved){moved=true;cb.menu(i)}},520)},sig);
  canvas.addEventListener('pointermove',e=>{if(!dragging)return;const dx=e.clientX-d0;if(!moved&&Math.abs(dx)>7){moved=true;clearTimeout(lp)}
    if(moved)target=Math.max(0,Math.min(N-1,s0-dx/unit()));idleT=0},sig);
  const up=e=>{clearTimeout(lp);if(!dragging)return;dragging=false;idleT=0;
    if(!moved&&e.type==='pointerup'&&mode==='browse'){const i=hit(e);if(i>=0){if(i===shown&&!tr)focus();else browseTo(i)}}};
  canvas.addEventListener('pointerup',up,sig);canvas.addEventListener('pointercancel',up,sig);
  stage.addEventListener('keydown',e=>{if(e.key==='Escape'){back();return}if(mode!=='browse'){return}
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();browseTo(Math.round(target)+(e.key==='ArrowRight'?1:-1))}
    else if(e.key==='Home')browseTo(0);else if(e.key==='End')browseTo(N-1);else if(e.key==='Enter'||e.key===' '){e.preventDefault();focus()}},sig);
  canvas.addEventListener('wheel',e=>{if(mode!=='browse')return;if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){e.preventDefault();target=Math.max(0,Math.min(N-1,target+e.deltaX*.0024));idleT=0}},{passive:false,...sig});

  const frame=ts=>{raf=requestAnimationFrame(frame);
    const dt=Math.min(.05,(ts-lastTs)/1000||0);lastTs=ts;
    if(!stage.offsetParent||document.hidden)return;   /* library hidden (reading) */
    const sp=reduced?.45:1;
    if(mode==='browse'){
      idleT+=dt;if(!dragging&&idleT>.15)target=damp(target,Math.round(target),8.5,dt);
      scroll=damp(scroll,target,reduced?20:10,dt);
      const want=Math.round(target);
      if(!tr&&want!==shown)tr={k:0,t:0,to:-1};
      if(tr){tr.t+=dt;
        while(tr&&tr.t>=Math.max(.055,DUR[tr.k]*sp)){tr.t-=Math.max(.055,DUR[tr.k]*sp);tr.k++;
          if(tr.k===3){tr.to=Math.round(target);cb.active(tr.to)}
          if(tr.k===6){shown=tr.to;tr=null}}
        if(tr){const bi=tr.k<3?shown:tr.to;books.forEach((b,i)=>{if(i!==bi&&b.pose.yaw!==YAW)place(b,{z:SHELF_Z,yaw:YAW,s:1})});
          place(books[bi],browsePose(tr.k,tr.t/Math.max(.055,DUR[tr.k]*sp),lane))}
        else{books.forEach((b,i)=>place(b,i===shown?{z:PRESENT_Z,yaw:PY1,s:P_SCALE}:{z:SHELF_Z,yaw:YAW,s:1}))}}
    }
    if(mode==='focusing'||mode==='returning'){
      fp=mode==='focusing'?Math.min(1,fp+dt/(reduced?.08:.46)):Math.max(0,fp-dt/(reduced?.08:.34));
      const e=mode==='focusing'?easeOut(fp):fp;
      place(books[selected],focusPose(e));
      if(mode==='focusing'){camera.lookAt(tgt.lerpVectors(homeTgt,bookC.set(books[selected].slot.position.x+shelf.position.x,H/2,FOCUS_Z),e))}
      else{camera.position.lerpVectors(home,fromPos,e);camera.lookAt(tgt.lerpVectors(homeTgt,fromTgt,e))}
      if(mode==='focusing'&&fp>=1&&!loading){loading=1;
        import('three/addons/controls/OrbitControls.js').then(({OrbitControls})=>{if(mode!=='focusing'||controls||ac.signal.aborted)return;
          controls=new OrbitControls(camera,canvas);controls.target.copy(bookC);controls.enableDamping=true;controls.dampingFactor=.075;controls.enablePan=false;
          controls.minDistance=2.2;controls.maxDistance=6.8;controls.minPolarAngle=Math.PI*.2;controls.maxPolarAngle=Math.PI*.8;controls.rotateSpeed=.8;controls.update();setMode('inspect')}).catch(()=>back());
        fp=.9999}   /* waits here until the controls have loaded */
      if(mode==='returning'&&fp<=0){setMode('browse');books.forEach((b,i)=>place(b,i===shown?{z:PRESENT_Z,yaw:PY1,s:P_SCALE}:{z:SHELF_Z,yaw:YAW,s:1}));camera.position.copy(home);camera.lookAt(homeTgt)}
    }
    if(controls)controls.update();
    /* the shelf slides so the chosen slot is centred */
    const f=Math.min(Math.max(0,N-2),Math.floor(scroll)),g=Math.min(N-1,f+1),u=scroll-f;
    shelf.position.x=-(N>1?lerp(centre[f],centre[g],u):centre[0]);
    books.forEach((b,i)=>{const d=i-scroll;b.slot.position.x=centre[i]+Math.sign(d)*.5*Math.max(0,1-Math.abs(Math.abs(d)-1))});   /* the books beside the centred one step aside so their spines show */
    tick(ts);
    /* the scene (backdrop, shelf, props) is drawn by a fixed camera inside a window whose top and bottom close in while a book is out; the book itself is drawn on top, uncropped, by the moving camera */
    const out=mode!=='browse',h=stage.clientHeight,tt=winK.v=out?Math.min(1,winK.v+dt/.5):Math.max(0,winK.v-dt/.4),t=h*.18*(tt*tt*(3-2*tt)),sl=books[selected]?.slot;
    r.setScissorTest(false);r.clear();r.setScissorTest(true);r.setScissor(0,OVER+t,stage.clientWidth,h-2*t);
    if(out&&sl)sl.visible=false;r.render(scene,out?camA:camera);
    r.setViewport(0,OVER+t,stage.clientWidth,h-2*t);r.render(ovScene,ovCam);r.setViewport(0,0,stage.clientWidth,h+2*OVER);
    if(out&&sl){r.setScissorTest(false);r.clearDepth();sl.visible=true;const vis=books.map(b=>b.slot.visible);books.forEach((b,i)=>b.slot.visible=i===selected);furniture.visible=false;
      r.render(scene,camera);furniture.visible=true;books.forEach((b,i)=>b.slot.visible=vis[i])}};
  raf=requestAnimationFrame(frame);
  cb.active(0);setMode('browse');

  return {browseTo,toggle,get mode(){return mode},get shown(){return shown},
    dispose(){ac.abort();cancelAnimationFrame(raf);controls?.dispose();
      scene.traverse(o=>{o.geometry?.dispose();[].concat(o.material||[]).forEach(m=>m.dispose())});textures.forEach(t=>t.dispose());
      canvas.remove();delete stage.dataset.mode}}
}
