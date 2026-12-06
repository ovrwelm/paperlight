/* Paperlight Shelf, in 3D. A phone port of "The Complete Shelf" by Mint (MIT, see vendor/MINT-LICENSE):
   https://github.com/mintdotgg/mint-playground/tree/main/experiences/complete-shelf
   Kept from it: spines face you, the chosen book slides out into a clear lane, turns, and settles forward (book-motion.ts);
   exponential damping; drag, then a magnetic landing; one invisible box per book for tapping; OrbitControls only while inspecting.
   Changed: our own covers, a phone-sized camera, one shared WebGL context, our books instead of a catalog. */
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {INKS} from './covers.js';

const W=1.31,H=1.965,PRESENT_Z=.4,SHELF_Z=-.64,P_SCALE=1.035,FOCUS_Z=1.4,FOCUS_SCALE=.92,YAW=Math.PI/2;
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
    case 0:return {z:lerp(PRESENT_Z,lane,e),yaw:0,s:lerp(P_SCALE,1,e)};
    case 1:return {z:lane,yaw:lerp(0,YAW,e),s:1};
    case 2:return {z:lerp(lane,SHELF_Z,e),yaw:YAW,s:1};
    case 3:return {z:lerp(SHELF_Z,lane,e),yaw:YAW,s:1};
    case 4:return {z:lane,yaw:lerp(YAW,0,e),s:1};
    default:return {z:lerp(lane,PRESENT_Z,e),yaw:0,s:lerp(1,P_SCALE,e)}}}
function focusPose(p){const a=sm(Math.min(1,p/.55)),b=sm(Math.max(0,(p-.55)/.45));return {z:lerp(PRESENT_Z,FOCUS_Z,a),yaw:0,s:lerp(P_SCALE,FOCUS_SCALE,b)}}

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
  const r=renderer(),canvas=r.domElement,N=list.length,ac=new AbortController(),sig={signal:ac.signal};
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(33,1,.1,60);
  scene.add(new THREE.HemisphereLight('#fff8ea','#6e5848',1.7));
  const key=new THREE.DirectionalLight('#fff6e7',2.4);key.position.set(-3.5,6,5.5);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-7,right:7,top:6,bottom:-2,near:.5,far:22});key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.0005;scene.add(key,key.target);
  const rim=new THREE.DirectionalLight('#c8d5e5',.9);rim.position.set(5,3,-4);scene.add(rim);

  /* the shelf: one long plank and a lip */
  const shelf=new THREE.Group(),furniture=new THREE.Group();shelf.add(furniture);scene.add(shelf);
  const thick=list.map(b=>.17+.17*Math.min(1,b.pages/700)),gap=.02,centre=[];let cur=0;
  thick.forEach((t,i)=>{cur+=t/2;centre[i]=cur;cur+=t/2+gap});
  const len=cur+16,plankMat=new THREE.MeshStandardMaterial({color:'#6b4a36',roughness:.7});
  const plank=new THREE.Mesh(new RoundedBoxGeometry(len,.22,2.1,3,.04),plankMat);plank.position.set(cur/2,-.11,-.3);plank.receiveShadow=true;furniture.add(plank);
  const lip=new THREE.Mesh(new RoundedBoxGeometry(len,.14,.16,3,.03),new THREE.MeshStandardMaterial({color:'#7d5942',roughness:.6}));lip.position.set(cur/2,-.07,.8);furniture.add(lip);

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
  const place=(bk,p)=>{bk.content.position.z=p.z;bk.content.rotation.y=p.yaw;bk.content.scale.setScalar(p.s);bk.pose=p};

  /* state */
  let loading=0,target=0,scroll=0,shown=0,tr=null,mode='browse',fp=0,idleT=0,dragging=false,controls=null,selected=0,lastTs=0,raf=0,fromPos=new THREE.Vector3(),fromTgt=new THREE.Vector3(),isolated=false;
  const home=new THREE.Vector3(),homeTgt=new THREE.Vector3(0,1.1,.1),tgt=new THREE.Vector3(),bookC=new THREE.Vector3();
  books.forEach((b,i)=>place(b,i===0?{z:PRESENT_Z,yaw:0,s:P_SCALE}:{z:SHELF_Z,yaw:YAW,s:1}));
  const setMode=m=>{mode=m;stage.dataset.mode=m;cb.mode(m)};
  const size=()=>{const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight),a=w/h;
    r.setPixelRatio(Math.min(devicePixelRatio,1.5));r.setSize(w,h,false);camera.aspect=a;
    /* back far enough that the presented book plus a sliver of its neighbours fills the width, and its full height fits */
    const k=2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));camera.updateProjectionMatrix();
    home.set(0,1.25,PRESENT_Z+Math.max(2.45/(k*a),2.6/k));if(mode==='browse')camera.position.copy(home);if(mode==='browse')camera.lookAt(homeTgt)};
  new ResizeObserver(size).observe(stage);
  stage.prepend(canvas);size();
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  const hit=e=>{const b=canvas.getBoundingClientRect();ndc.set((e.clientX-b.left)/b.width*2-1,-((e.clientY-b.top)/b.height)*2+1);ray.setFromCamera(ndc,camera);
    const h=ray.intersectObjects(picks.filter(p=>p.parent.parent.visible!==false),false)[0];return h?h.object.userData.i:-1};

  const browseTo=i=>{target=Math.max(0,Math.min(N-1,i))};
  const focus=()=>{if(mode!=='browse'||tr)return;selected=shown;controls=null;loading=0;setMode('focusing')};
  const back=async()=>{if(mode!=='inspect'&&mode!=='focusing')return;
    if(controls){fromPos.copy(camera.position);fromTgt.copy(controls.target);controls.dispose();controls=null}else{fromPos.copy(camera.position);fromTgt.copy(homeTgt)}
    isolated=false;furniture.visible=true;books.forEach(b=>b.slot.visible=true);setMode('returning')};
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
        else{books.forEach((b,i)=>place(b,i===shown?{z:PRESENT_Z,yaw:0,s:P_SCALE}:{z:SHELF_Z,yaw:YAW,s:1}))}}
    }
    if(mode==='focusing'||mode==='returning'){
      fp=mode==='focusing'?Math.min(1,fp+dt/(reduced?.08:.46)):Math.max(0,fp-dt/(reduced?.08:.34));
      const e=mode==='focusing'?easeOut(fp):fp;
      place(books[selected],focusPose(e));
      if(!isolated&&mode==='focusing'&&e>.72){isolated=true;furniture.visible=false;books.forEach((b,i)=>b.slot.visible=i===selected)}
      if(mode==='focusing'){camera.lookAt(tgt.lerpVectors(homeTgt,bookC.set(books[selected].slot.position.x+shelf.position.x,H/2,FOCUS_Z),e))}
      else{camera.position.lerpVectors(home,fromPos,e);camera.lookAt(tgt.lerpVectors(homeTgt,fromTgt,e))}
      if(mode==='focusing'&&fp>=1&&!loading){loading=1;
        import('three/addons/controls/OrbitControls.js').then(({OrbitControls})=>{if(mode!=='focusing'||controls||ac.signal.aborted)return;
          controls=new OrbitControls(camera,canvas);controls.target.copy(bookC);controls.enableDamping=true;controls.dampingFactor=.075;controls.enablePan=false;
          controls.minDistance=2.2;controls.maxDistance=6.8;controls.minPolarAngle=Math.PI*.2;controls.maxPolarAngle=Math.PI*.8;controls.rotateSpeed=.8;controls.update();setMode('inspect')}).catch(()=>back());
        fp=.9999}   /* waits here until the controls have loaded */
      if(mode==='returning'&&fp<=0){setMode('browse');books.forEach((b,i)=>place(b,i===shown?{z:PRESENT_Z,yaw:0,s:P_SCALE}:{z:SHELF_Z,yaw:YAW,s:1}));camera.position.copy(home);camera.lookAt(homeTgt)}
    }
    if(controls)controls.update();
    /* the shelf slides so the chosen slot is centred */
    const f=Math.min(Math.max(0,N-2),Math.floor(scroll)),g=Math.min(N-1,f+1),u=scroll-f;
    shelf.position.x=-(N>1?lerp(centre[f],centre[g],u):centre[0]);
    r.render(scene,camera)};
  raf=requestAnimationFrame(frame);
  cb.active(0);setMode('browse');

  return {browseTo,toggle,get mode(){return mode},get shown(){return shown},
    dispose(){ac.abort();cancelAnimationFrame(raf);controls?.dispose();
      scene.traverse(o=>{o.geometry?.dispose();[].concat(o.material||[]).forEach(m=>m.dispose())});textures.forEach(t=>t.dispose());
      canvas.remove();delete stage.dataset.mode}}
}
