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
  lamp:['desk/lamp_table',1.6,.9],mug:['desk/mug_full',.5,.55],plant:['desk/cactus_small_A',.62,.55],frame:['desk/pictureframe_standing_A',1.05,.75],stack:['desk/book_set',.62,.85],notebook:[null,0,1.05],
  candles:['fantasy/CandleStick_Triple',.8,.75],candle:['fantasy/Candle_2',.65,.4],scroll:['fantasy/Scroll_1',.25,.9],potion:['fantasy/Potion_2',.75,.5],books:['fantasy/Book_Stack_1',.6,.8],tea:['fantasy/Mug',.5,.55],plate:['fantasy/Table_Plate',.12,.85]};   /* desk/: KayKit Furniture Bits; fantasy/: Quaternius Fantasy Props MegaKit (both CC0) */
const CYCLE=['mug','candles','plate','plant','scroll','tea','notebook','candle','potion','frame','stack','books'];
let MODELS=null;
function loadModels(){return MODELS||(MODELS=import('three/addons/loaders/GLTFLoader.js').then(async({GLTFLoader})=>{
  const ld=new GLTFLoader(),out={};
  await Promise.all([...new Set(Object.values(PROPS).map(p=>p[0]).filter(Boolean))].map(async f=>{out[f]=(await ld.loadAsync(`assets/${f}.gltf`)).scene}));
  return out}).catch(e=>{MODELS=null;throw e}))}
const lampGlow=()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,128,128);
  const r=g.createRadialGradient(64,64,0,64,64,64);for(let i=0;i<=12;i++){const u=i/12;r.addColorStop(u,`rgba(255,183,102,${Math.exp(-u*u*6).toFixed(3)})`)}   /* soft bell-shaped fall-off, no visible rim */g.fillStyle=r;g.fillRect(0,0,128,128);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t};
function fabricTex(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#d9772f';g.fillRect(0,0,64,64);
  for(let i=0;i<64;i+=2){g.fillStyle=i%4?'rgba(255,190,120,.2)':'rgba(120,45,5,.18)';g.fillRect(i,0,1,64);g.fillStyle=i%4?'rgba(120,45,5,.15)':'rgba(255,190,120,.18)';g.fillRect(0,i,64,1)}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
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

const W=1.31,H=1.965,PRESENT_Z=-.9,CLOTH_Z=-2,REST_Z=CLOTH_Z+.12,CLOTH_H=16,P_SCALE=1.035,FOCUS_Z=1.4,FOCUS_SCALE=.92,PY1=.32,PY2=.7,PIT2=.4;   /* presented book is angled (PY1); inspected twists further (PY2) and tips forward (PIT2) */
const DUR=[.16,.05,.05,.05,.2,.05];   /* 0: the shown book sinks onto the table; 3-5: the next one lifts into the angled pose */
const PRES={z:PRESENT_Z,yaw:PY1,s:P_SCALE};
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

/* the pose of a book while the shown one changes hands: it sinks flat onto the table, then the next one lifts into the angled pose */
function browsePose(k,t,rest){const e=sm(t);
  if(k===0)return {z:lerp(PRESENT_Z,rest.z,e),yaw:lerp(PY1,0,e),s:lerp(P_SCALE,1,e)};
  if(k<4)return rest;
  if(k===4)return {z:lerp(rest.z,PRESENT_Z,e),yaw:lerp(0,PY1,e),s:lerp(1,P_SCALE,e)};
  return PRES}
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
  scene.add(new THREE.HemisphereLight('#ffeccd','#6e5848',.8));
  const key=new THREE.DirectionalLight('#ffe9c9',1.1);key.position.set(-2,1.5,8);
  scene.add(key,key.target);
  const rim=new THREE.DirectionalLight('#c8d5e5',.9);rim.position.set(5,3,-4);scene.add(rim);

  /* the table: orange fabric seen from above (the camera looks straight at it); books and props lie flat on it, covers and tops toward you */
  const shelf=new THREE.Group(),furniture=new THREE.Group();shelf.add(furniture);scene.add(shelf);
  const thick=list.map(b=>.17+.17*Math.min(1,b.pages/700)),gap=.12,centre=[],gaps=[];let cur=0;
  const addGap=kind=>{const wd=PROPS[kind][2]+.15;gaps.push({kind,x:cur+wd/2});cur+=wd+gap};
  addGap('lamp');   /* the lamp lies just before the first (most recent) book, then something small after every book */
  thick.forEach((t,i)=>{cur+=W/2;centre[i]=cur;cur+=W/2+gap;if(i<N-1)addGap(CYCLE[i%CYCLE.length])});
  const len=cur+16;
  const fab=fabricTex();fab.repeat.set(len*2.2,CLOTH_H*1.87);
  const fg=new THREE.PlaneGeometry(len,CLOTH_H,Math.ceil(len*7),20),fpos=fg.attributes.position;
  for(let i=0;i<fpos.count;i++){const x=fpos.getX(i);fpos.setZ(i,Math.sin(x*2.3)*.05+Math.sin(x*.8+1.3)*.07)}
  fg.computeVertexNormals();
  const cloth=new THREE.Mesh(fg,new THREE.MeshPhysicalMaterial({color:'#fff',map:fab,roughness:1,sheen:1,sheenRoughness:.5,sheenColor:new THREE.Color('#ffb36b')}));
  cloth.position.set(cur/2,1.1,CLOTH_Z);cloth.receiveShadow=true;furniture.add(cloth);
  /* books */
  const picks=[],textures=[];
  const books=list.map((b,i)=>{
    const t=thick[i],slot=new THREE.Group(),content=new THREE.Group(),phys=new THREE.Group();
    slot.position.set(centre[i],H/2,0);slot.add(content);content.add(phys);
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
    const rest={z:REST_Z+t/2,yaw:0,s:1};return {slot,content,rest,pose:rest};
  });
  const place=(bk,p)=>{bk.content.position.z=p.z;bk.content.rotation.y=p.yaw;bk.content.rotation.x=p.pit||0;bk.content.scale.setScalar(p.s);bk.pose=p};

  /* desk props: the models arrive a moment after the shelf, so books never wait for them */
  const LAMP=30,flames=[],lampLight=new THREE.PointLight('#ffae55',0,0,2);   /* the lamp is the only light that casts shadows, so every shadow points away from it */
  lampLight.castShadow=true;lampLight.shadow.mapSize.set(1024,1024);lampLight.shadow.camera.near=.2;lampLight.shadow.camera.far=24;lampLight.shadow.bias=-.002;lampLight.shadow.normalBias=.03;shelf.add(lampLight);
  loadModels().then(M=>{if(ac.signal.aborted)return;
    gaps.forEach((g,gi)=>{const [file,h]=PROPS[g.kind],w=new THREE.Group();w.position.set(g.x,H/2,CLOTH_Z+.06);w.rotation.x=Math.PI/2;   /* lying on the table: its top faces the camera */
      if(file){const o=M[file].clone(true),v=new THREE.Vector3();o.rotation.y=g.kind==='lamp'?.5:g.kind.startsWith('candle')?0:(gi%2?.4:-.35);
        const b0=new THREE.Box3().setFromObject(o).getSize(v);o.scale.setScalar(Math.min(h/v.y,PROPS[g.kind][2]*.9/Math.max(v.x,v.z)));const bb=new THREE.Box3().setFromObject(o);
        o.position.set(-(bb.min.x+bb.max.x)/2,-bb.min.y,-(bb.min.z+bb.max.z)/2);
        o.traverse(m=>{if(m.isMesh){m.castShadow=g.kind!=='lamp';m.receiveShadow=true;if(m.material){m.material.roughness=.85;m.material.metalness=0;if(g.kind==='lamp'){m.material=m.material.clone();m.material.emissive=new THREE.Color('#ffc57a');m.material.emissiveIntensity=.5}}}});w.add(o);
        if(g.kind.startsWith('candle')){const top=bb.max.y-bb.min.y,sc=o.scale.x;   /* each candle gets a small flame and a small warm light that flickers */
          (g.kind==='candles'?[-.17,0,.17]:[0]).forEach((fx,k)=>{const fl=new THREE.Mesh(new THREE.SphereGeometry(.035,10,8),new THREE.MeshBasicMaterial({color:'#ffe2a0'}));fl.scale.set(1,1.7,1);fl.position.set(fx*sc,top+.03,0);
            const li=new THREE.PointLight('#ffb060',0,3.5,2);li.position.set(fx*sc,top+.2,0);w.add(fl,li);flames.push({li,k:k+gi})})}
        if(g.kind==='mug'){const sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z,top=new THREE.Mesh(new THREE.CircleGeometry(sz*.36,24),new THREE.MeshStandardMaterial({color:'#8a4a1f',roughness:.25}));   /* the model is a beer mug with foam: a dark tea surface covers the foam; the handle sticks out to one side, so the body is centred sz/2 from that edge */
          top.rotation.x=-Math.PI/2;top.position.set(-sx/2+sz/2,bb.max.y-bb.min.y-.015,0);w.add(top)}}
      else w.add(notebook());
      if(g.kind==='lamp'){lampLight.position.set(g.x,H/2,CLOTH_Z+6);   /* just above the shade, close to the fabric, so it washes it like a real lamp */
        const m=cloth.material,GS=8,e=m.emissiveMap=lampGlow(),uc=(g.x-cur/2)/len+.5,vc=(H/2-(cloth.position.y-CLOTH_H/2))/CLOTH_H;   /* the glow is part of the cloth */
        e.repeat.set(len/GS,CLOTH_H/GS);e.offset.set(.5-uc*e.repeat.x,.5-vc*e.repeat.y);m.emissive.set('#fff');m.emissiveIntensity=1.6;m.needsUpdate=true}
      furniture.add(w)})}).catch(e=>console.warn('desk props unavailable',e));
  const tick=ts=>{lampLight.intensity=furniture.visible?LAMP:0;flames.forEach(f=>f.li.intensity=furniture.visible?1.6+Math.sin(ts*.011+f.k*2.1)*.25+Math.sin(ts*.023+f.k)*.15:0)};

  /* state */
  let loading=0,target=0,scroll=0,shown=0,tr=null,mode='browse',fp=0,idleT=0,dragging=false,controls=null,selected=0,lastTs=0,raf=0,fromPos=new THREE.Vector3(),fromTgt=new THREE.Vector3(),isolated=false;
  const camA=new THREE.PerspectiveCamera(33,1,.1,60),home=new THREE.Vector3(),homeTgt=new THREE.Vector3(0,1.1,.1),tgt=new THREE.Vector3(),bookC=new THREE.Vector3();
  books.forEach((b,i)=>place(b,i===0?PRES:b.rest));
  const setMode=m=>{mode=m;stage.dataset.mode=m;cb.mode(m)};
  /* the canvas is the screen; the picture is slid every frame to follow the stage, so the table scrolls with the page and can never run out */
  let vo=NaN;
  const follow=()=>{const w=canvas.clientWidth,h=canvas.clientHeight,sr=stage.getBoundingClientRect(),oy=Math.round(h/2-(sr.top+sr.height/2));
    if(oy===vo&&camera.view?.fullWidth===w)return;vo=oy;
    camera.setViewOffset(w,h,0,oy,w,h);camera.updateProjectionMatrix();camA.setViewOffset(w,h,0,oy,w,h);camA.updateProjectionMatrix()};
  const size=()=>{const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),a=w/h;
    r.setPixelRatio(Math.min(devicePixelRatio,1.5));r.setSize(w,h,false);camera.aspect=a;camera.fov=33;
    /* back far enough that the presented book plus a sliver of its neighbours fills the width */
    const k=2*Math.tan(THREE.MathUtils.degToRad(33/2));
    home.set(0,1.1,PRESENT_Z+Math.max(2.95/(k*a),2.6/k));
    camera.updateProjectionMatrix();if(mode==='browse'){camera.position.copy(home);camera.lookAt(homeTgt)}
    camA.fov=33;camA.aspect=a;camA.position.copy(home);camA.lookAt(homeTgt);camA.updateProjectionMatrix();vo=NaN;follow()};
  const ro=new ResizeObserver(size);ro.observe(stage);ro.observe(canvas);
  stage.prepend(canvas);size();
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  const hit=e=>{const b=canvas.getBoundingClientRect();ndc.set((e.clientX-b.left)/b.width*2-1,-((e.clientY-b.top)/b.height)*2+1);ray.setFromCamera(ndc,camera);
    const h=ray.intersectObjects(picks.filter(p=>p.parent.parent.visible!==false),false)[0];return h?h.object.userData.i:-1};

  const browseTo=i=>{target=Math.max(0,Math.min(N-1,i))};
  const focus=()=>{if(mode!=='browse'||tr)return;selected=shown;controls=null;loading=0;setMode('focusing')};
  const back=async()=>{if(mode!=='inspect'&&mode!=='focusing')return;
    if(controls){fromPos.copy(camera.position);fromTgt.copy(controls.target);controls.dispose();controls=null}else{fromPos.copy(camera.position);fromTgt.copy(homeTgt)}
    setMode('returning')};
  const toggle=()=>mode==='browse'?focus():back();

  /* input: drag moves the shelf, a quick tap picks a book */
  let d0=0,s0=0,moved=false,t0=0,lp=0;const unit=()=>canvas.clientWidth*.45;   /* about one book per swipe of half the screen */
  stage.addEventListener('pointerdown',e=>{if(mode!=='browse')return;d0=e.clientX;s0=target;moved=false;t0=e.timeStamp;dragging=true;stage.setPointerCapture(e.pointerId);
    const i=hit(e);clearTimeout(lp);if(i>=0)lp=setTimeout(()=>{if(!moved){moved=true;cb.menu(i)}},520)},sig);
  stage.addEventListener('pointermove',e=>{if(!dragging)return;const dx=e.clientX-d0;if(!moved&&Math.abs(dx)>7){moved=true;clearTimeout(lp)}
    if(moved)target=Math.max(0,Math.min(N-1,s0-dx/unit()));idleT=0},sig);
  const up=e=>{clearTimeout(lp);if(!dragging)return;dragging=false;idleT=0;
    if(!moved&&e.type==='pointerup'&&mode==='browse'){const i=hit(e);if(i>=0){if(i===shown&&!tr)focus();else browseTo(i)}}};
  stage.addEventListener('pointerup',up,sig);stage.addEventListener('pointercancel',up,sig);
  stage.addEventListener('keydown',e=>{if(e.key==='Escape'){back();return}if(mode!=='browse'){return}
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();browseTo(Math.round(target)+(e.key==='ArrowRight'?1:-1))}
    else if(e.key==='Home')browseTo(0);else if(e.key==='End')browseTo(N-1);else if(e.key==='Enter'||e.key===' '){e.preventDefault();focus()}},sig);
  stage.addEventListener('wheel',e=>{if(mode!=='browse')return;if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){e.preventDefault();target=Math.max(0,Math.min(N-1,target+e.deltaX*.0024));idleT=0}},{passive:false,...sig});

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
        if(tr){const bi=tr.k<3?shown:tr.to;books.forEach((b,i)=>{if(i!==bi&&b.pose!==b.rest)place(b,b.rest)});
          place(books[bi],browsePose(tr.k,tr.t/Math.max(.055,DUR[tr.k]*sp),books[bi].rest))}
        else{books.forEach((b,i)=>place(b,i===shown?PRES:b.rest))}}
    }
    if(mode==='focusing'||mode==='returning'){
      fp=mode==='focusing'?Math.min(1,fp+dt/(reduced?.08:.46)):Math.max(0,fp-dt/(reduced?.08:.34));
      const e=mode==='focusing'?easeOut(fp):fp;
      place(books[selected],focusPose(e));
      if(mode==='focusing'){camera.lookAt(tgt.lerpVectors(homeTgt,bookC.set(books[selected].slot.position.x+shelf.position.x,H/2,FOCUS_Z),e))}
      else{camera.position.lerpVectors(home,fromPos,e);camera.lookAt(tgt.lerpVectors(homeTgt,fromTgt,e))}
      if(mode==='focusing'&&fp>=1&&!loading){loading=1;
        import('three/addons/controls/OrbitControls.js').then(({OrbitControls})=>{if(mode!=='focusing'||controls||ac.signal.aborted)return;
          controls=new OrbitControls(camera,stage);controls.target.copy(bookC);controls.enableDamping=true;controls.dampingFactor=.075;controls.enablePan=false;
          controls.minDistance=2.2;controls.maxDistance=6.8;controls.minPolarAngle=Math.PI*.2;controls.maxPolarAngle=Math.PI*.8;controls.rotateSpeed=.8;controls.update();setMode('inspect')}).catch(()=>back());
        fp=.9999}   /* waits here until the controls have loaded */
      if(mode==='returning'&&fp<=0){setMode('browse');books.forEach((b,i)=>place(b,i===shown?PRES:b.rest));camera.position.copy(home);camera.lookAt(homeTgt)}
    }
    follow();
    if(controls)controls.update();
    /* the shelf slides so the chosen slot is centred */
    const f=Math.min(Math.max(0,N-2),Math.floor(scroll)),g=Math.min(N-1,f+1),u=scroll-f;
    shelf.position.x=-(N>1?lerp(centre[f],centre[g],u):centre[0]);
    tick(ts);
    /* the table and props are drawn by a fixed camera; a book being inspected is drawn on top by the moving camera */
    const out=mode!=='browse',sl=books[selected]?.slot;
    r.clear();
    if(out&&sl)sl.visible=false;r.render(scene,out?camA:camera);
    if(out&&sl){r.clearDepth();sl.visible=true;const vis=books.map(b=>b.slot.visible);books.forEach((b,i)=>b.slot.visible=i===selected);furniture.visible=false;
      r.render(scene,camera);furniture.visible=true;books.forEach((b,i)=>b.slot.visible=vis[i])}};
  raf=requestAnimationFrame(frame);
  cb.active(0);setMode('browse');

  return {browseTo,toggle,get mode(){return mode},get shown(){return shown},
    dispose(){ac.abort();cancelAnimationFrame(raf);controls?.dispose();
      scene.traverse(o=>{o.geometry?.dispose();[].concat(o.material||[]).forEach(m=>m.dispose())});textures.forEach(t=>t.dispose());
      canvas.remove();delete stage.dataset.mode}}
}
