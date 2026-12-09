/* Paperlight Shelf, in 3D. A phone port of "The Complete Shelf" by Mint (MIT, see vendor/MINT-LICENSE):
   https://github.com/mintdotgg/mint-playground/tree/main/experiences/complete-shelf
   Kept from it: spines face you, the chosen book slides out into a clear lane, turns, and settles forward (book-motion.ts);
   exponential damping; drag, then a magnetic landing; one invisible box per book for tapping; OrbitControls only while inspecting.
   Changed: our own covers, a phone-sized camera, one shared WebGL context, our books instead of a catalog. */
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {INKS} from './covers.js';

/* ---- ledge props: CC0 models from KayKit (see assets/desk) and Quaternius (assets/fantasy) ---- */
/* the room: file, height (or width for the rug) in shelf units where a book is 1.97 tall, x, z, turn */
const ROOM={chair:['desk/armchair',2.21,-3.05,-.6,.6,0,0,0,0],case:['fantasy/Bookcase_2',5.2,-2.1,-5.45,0,0,0,0,0],rug:['desk/rug_oval_A',4.47,0,2,0,'w',0,0,0],table:['desk/table_low',2.6,0,2,0,'w',0,0,0],lamp:['desk/lamp_standing',4.2,2.15,-4.6,0,0,0,0,0],
  plant:['desk/cactus_small_A',.61,.85,2,0,0,.52,0,0],mug:['desk/mug_full',.6,-.85,2,.5,0,.52,0,0],stack:['desk/book_set',.48,-.05,2,.3,0,.56,0,0]};
let MODELS=null;
function loadModels(){return MODELS||(MODELS=import('three/addons/loaders/GLTFLoader.js').then(async({GLTFLoader})=>{
  const ld=new GLTFLoader(),out={};
  await Promise.all([...new Set(Object.values(ROOM).map(p=>p[0]))].map(async f=>{out[f]=(await ld.loadAsync(`assets/${f}.gltf`)).scene}));
  return out}).catch(e=>{MODELS=null;throw e}))}
const lampGlow=()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,128,128);
  const r=g.createRadialGradient(64,64,0,64,64,64);for(let i=0;i<=12;i++){const u=i/12;r.addColorStop(u,`rgba(255,183,102,${Math.exp(-u*u*6).toFixed(3)})`)}   /* soft bell-shaped fall-off, no visible rim */g.fillStyle=r;g.fillRect(0,0,128,128);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t};
/* the attic: striped wallpaper above, dark wooden panelling below, a honey-coloured ledge the books stand on */
const rn=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(7);
function paint(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
const specks=(g,w,h,n,cols)=>{for(let i=0;i<n;i++){g.fillStyle=cols[(rn()*cols.length)|0];g.fillRect(rn()*w,rn()*h,1+rn()*1.6,1+rn()*1.6)}};
const WALLS={   /* wallpaper choices for the editor: each draws one 128px tile */
  stripes:g=>{g.fillStyle='#ead9ae';g.fillRect(0,0,128,128);for(let x=0;x<128;x+=32){g.fillStyle='#dcc896';g.fillRect(x,0,12,128);g.fillStyle='#c0765c';for(let y=8;y<128;y+=32)g.fillRect(x+19,y,3,7)}},
  floral:g=>{g.fillStyle='#ecdcba';g.fillRect(0,0,128,128);[[32,32],[96,96],[96,32],[32,96]].forEach(([x,y],i)=>{g.fillStyle=i%3?'#c98080':'#d9a05a';for(let a=0;a<5;a++){g.beginPath();g.arc(x+Math.cos(a*1.257)*7,y+Math.sin(a*1.257)*7,5,0,7);g.fill()}g.fillStyle='#f3e6c4';g.beginPath();g.arc(x,y,4,0,7);g.fill();g.fillStyle='#7f9a66';g.fillRect(x-14,y+13,8,3);g.fillRect(x+7,y+12,8,3)})},
  plaid:g=>{g.fillStyle='#7f9a74';g.fillRect(0,0,128,128);g.fillStyle='#c8d3b0';g.fillRect(0,28,128,10);g.fillRect(28,0,10,128);g.fillStyle='#4d6a4f';g.fillRect(0,84,128,18);g.fillRect(84,0,18,128);g.fillStyle='#e6d8a8';g.fillRect(0,60,128,3);g.fillRect(60,0,3,128)},
  blue:g=>{g.fillStyle='#d6dfe4';g.fillRect(0,0,128,128);for(let x=0;x<128;x+=32){g.fillStyle='#aebfcc';g.fillRect(x,0,10,128);g.fillStyle='#f4f1e6';g.fillRect(x+14,0,3,128)}},
  damask:g=>{g.fillStyle='#4f6a52';g.fillRect(0,0,128,128);g.fillStyle='#6f8b70';[[32,32],[96,96]].forEach(([x,y])=>{g.beginPath();g.moveTo(x,y-22);g.lineTo(x+14,y);g.lineTo(x,y+22);g.lineTo(x-14,y);g.fill();g.fillStyle='#c2b27a';g.beginPath();g.arc(x,y,4,0,7);g.fill();g.fillStyle='#6f8b70'});g.fillStyle='#5f7b61';g.beginPath();g.arc(96,32,10,0,7);g.arc(32,96,10,0,7);g.fill()},
  orange:g=>{g.fillStyle='#d9772f';g.fillRect(0,0,128,128);for(let i=0;i<128;i+=4){g.fillStyle=i%8?'rgba(255,190,120,.2)':'rgba(120,45,5,.18)';g.fillRect(i,0,2,128);g.fillStyle=i%8?'rgba(120,45,5,.15)':'rgba(255,190,120,.18)';g.fillRect(0,i,128,2)}},
  linen:g=>{g.fillStyle='#e4d9bf';g.fillRect(0,0,128,128);for(let i=0;i<128;i+=2){g.fillStyle=rn()<.5?'rgba(120,100,60,.16)':'rgba(255,255,255,.22)';g.fillRect(i,0,1,128);g.fillStyle=rn()<.5?'rgba(120,100,60,.14)':'rgba(255,255,255,.2)';g.fillRect(0,i,128,1)}},
  brick:g=>{g.fillStyle='#d8c8b0';g.fillRect(0,0,128,128);for(let r=0;r<8;r++)for(let c=-1;c<4;c++){const x=c*32+(r%2?16:0);g.fillStyle=['#b5573c','#a24a32','#c2664a'][(r*3+c+9)%3];g.fillRect(x+1,r*16+1,30,14)}},
  panels:g=>{g.fillStyle='#8a6038';g.fillRect(0,0,128,128);for(let x=0;x<128;x+=32){g.fillStyle='#4a2c16';g.fillRect(x,0,2,128);for(let i=0;i<7;i++){g.fillStyle=rn()<.5?'rgba(40,20,5,.2)':'rgba(230,170,110,.18)';g.fillRect(x+4+rn()*24,0,1+rn()*2,128)}}},
  teal:g=>{g.fillStyle='#2f5a5e';g.fillRect(0,0,128,128);for(let i=-128;i<128;i+=6){g.strokeStyle=i%12?'rgba(255,255,255,.07)':'rgba(0,0,0,.12)';g.beginPath();g.moveTo(i,0);g.lineTo(i+128,128);g.stroke()}},
  pink:g=>{g.fillStyle='#ecc9c0';g.fillRect(0,0,128,128);for(let x=0;x<128;x+=16){g.fillStyle=x%32?'#e3b3a8':'#f4dcd4';g.fillRect(x,0,8,128)}},
  cream:g=>{g.fillStyle='#e9d6aa';g.fillRect(0,0,128,128)}};
const wallTex=name=>paint(128,128,(g,w,h)=>{(WALLS[name]||WALLS.stripes)(g);specks(g,w,h,260,['#b8a06a22','#ffffff22'])});
const woodTex=(dark)=>paint(128,256,(g,w,h)=>{g.fillStyle=dark?'#5a3520':'#a9733f';g.fillRect(0,0,w,h);for(let i=0;i<60;i++){g.fillStyle=`rgba(${rn()<.5?'30,12,2':'200,130,70'},${.1+rn()*.18})`;g.fillRect(rn()*w,0,1+rn()*2,h)}
  for(let x=0;x<w;x+=32){g.fillStyle='rgba(20,8,0,.5)';g.fillRect(x,0,2,h)}});
/* floor choices: [maker, tile width, tile depth in world units at size 1]; any wallpaper name also works as a floor */
const FLOORS={
  planks:[()=>woodTex(false),4,2.3],darkplanks:[()=>woodTex(true),4,2.3],
  oak:[()=>paint(128,128,(g,w,h)=>{g.fillStyle='#c8a068';g.fillRect(0,0,w,h);for(let r=0;r<4;r++){g.fillStyle=['#c9a46c','#bd9460','#d2ad76','#c39a64'][r];g.fillRect(0,r*32,w,31);for(let i=0;i<14;i++){g.fillStyle='rgba(90,55,20,.16)';g.fillRect(rn()*w,r*32+rn()*30,10+rn()*30,1)}g.fillStyle='rgba(60,35,10,.55)';g.fillRect(0,r*32+31,w,1);g.fillRect((r*53)%128,r*32,1,32)}}),4,4],
  herringbone:[()=>paint(128,128,(g,w,h)=>{g.fillStyle='#6e4526';g.fillRect(0,0,w,h);for(let bx=0;bx<128;bx+=32){g.save();g.beginPath();g.rect(bx,0,32,128);g.clip();const d=(bx/32)%2?1:-1;for(let k=-48;k<176;k+=10){g.strokeStyle=['#a8774a','#9a6a3e','#b0804f'][((k+48)/10|0)%3];g.lineWidth=9;g.beginPath();g.moveTo(bx-4,k);g.lineTo(bx+36,k+d*40);g.stroke()}g.restore()}}),3,3],
  checker:[()=>paint(128,128,(g)=>{for(let y=0;y<4;y++)for(let x=0;x<4;x++){g.fillStyle=(x+y)%2?'#7a4b2a':'#eadbb8';g.fillRect(x*32,y*32,32,32)}}),4,4],
  terracotta:[()=>paint(128,128,(g)=>{g.fillStyle='#dccdae';g.fillRect(0,0,128,128);for(let y=0;y<2;y++)for(let x=0;x<2;x++){g.fillStyle=['#c1673f','#b85f38','#c97347','#bd6540'][(x+y*2)%4];g.fillRect(x*64+3,y*64+3,58,58)}}),4,4],
  carpet:[()=>paint(128,128,(g,w,h)=>{g.fillStyle='#7f4a3c';g.fillRect(0,0,w,h);specks(g,w,h,2600,['#a8685066','#5a2f2466','#00000022'])}),4,4],
  slate:[()=>paint(128,128,(g)=>{g.fillStyle='#2e3133';g.fillRect(0,0,128,128);const cs=[0,40,86,128];for(let y=0;y<3;y++)for(let x=0;x<3;x++){g.fillStyle=['#565b5e','#4d5255','#60666a'][(x*2+y)%3];g.fillRect(cs[x]+2,cs[y]+2,cs[x+1]-cs[x]-4,cs[y+1]-cs[y]-4)}}),4,4]};
const floorTex=n=>{const f=FLOORS[n];return f?{t:f[0](),x:f[1],z:f[2]}:{t:wallTex(n),x:4,z:4}};
const FLW=36,FLD=40;   /* the floor is a big sheet so the room can be pushed forward */
const shaftTex=()=>paint(32,128,(g,w,h)=>{const v=g.createLinearGradient(0,0,0,h);v.addColorStop(0,'rgba(255,255,255,.9)');v.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=v;g.fillRect(0,0,w,h);
  const x=g.createLinearGradient(0,0,w,0);x.addColorStop(0,'#000');x.addColorStop(.35,'rgba(0,0,0,0)');x.addColorStop(.65,'rgba(0,0,0,0)');x.addColorStop(1,'#000');g.globalCompositeOperation='destination-out';g.fillStyle=x;g.fillRect(0,0,w,h)});

const W=1.31,H=1.965,CLOTH_Z=-3.4,REST_Z=CLOTH_Z+.12,FOCUS_Z=1.4,FOCUS_SCALE=.92,PY2=.7,PIT2=.4;   /* presented book is angled (PY1); inspected twists further (PY2) and tips forward (PIT2) */
const DUR=[.16,.05,.05,.05,.2,.05];   /* 0: the shown book sinks onto the table; 3-5: the next one lifts into the angled pose */
const LOOK={floor:.35,floorType:'planks',wall:'orange',wallScale:.3,roomX:0,roomY:0,roomZ:0,rowZ:8.15,gap:0,rowY:.5,rowYaw:0,rowPit:-.44,rowScale:.54,hover:1.32,presZ:3.2,presYaw:.32,presScale:1.035,camDist:1,camY:3.1,lookY:1.75,fov:50};   /* the editor's numbers; these are the defaults */
const PRES={z:LOOK.presZ,yaw:LOOK.presYaw,s:LOOK.presScale,y:LOOK.hover};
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
  if(k===0)return {z:lerp(PRES.z,rest.z,e),yaw:lerp(PRES.yaw,rest.yaw||0,e),s:lerp(PRES.s,rest.s,e),pit:lerp(0,rest.pit||0,e),y:lerp(PRES.y,rest.y||0,e)};
  if(k<4)return rest;
  if(k===4)return {z:lerp(rest.z,PRES.z,e),yaw:lerp(rest.yaw||0,PRES.yaw,e),s:lerp(rest.s,PRES.s,e),pit:lerp(rest.pit||0,0,e),y:lerp(rest.y||0,PRES.y,e)};
  return PRES}
function focusPose(p){const a=sm(Math.min(1,p/.55)),b=sm(Math.max(0,(p-.55)/.45));return {y:lerp(PRES.y,0,a),z:lerp(PRES.z,FOCUS_Z,a),yaw:lerp(PRES.yaw,PY2,sm(Math.min(1,p/.8))),pit:PIT2*sm(Math.min(1,p/.8)),s:lerp(PRES.s,FOCUS_SCALE,b)}}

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
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(LOOK.fov,1,.1,60);
  scene.add(new THREE.HemisphereLight('#fff0d6','#8a6a4a',.55));
  const key=new THREE.DirectionalLight('#ffe9c9',.35);key.position.set(-2,1.5,8);
  scene.add(key,key.target);
  const rim=new THREE.DirectionalLight('#c8d5e5',.5);rim.position.set(5,3,-4);scene.add(rim);

  /* the attic: books and props stand on a wooden ledge against a papered wall, covers toward you */
  const shelf=new THREE.Group(),furniture=new THREE.Group();scene.add(shelf,furniture);   /* the shelf group slides (the books); the room stays put */
  const thick=list.map(b=>.17+.17*Math.min(1,b.pages/700)),centre=[];let cur=0;
  const relayout=g=>{cur=0;thick.forEach((t,i)=>{cur+=W/2;centre[i]=cur;cur+=W/2+g});books?.forEach((b,i)=>b.slot.position.x=centre[i])};let books=null;relayout(LOOK.gap);
  const len=cur+16;
  /* books */
  const picks=[],textures=[];
  books=list.map((b,i)=>{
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
    const bz=REST_Z+t/2,rest={z:bz+LOOK.rowZ,yaw:LOOK.rowYaw,pit:LOOK.rowPit,s:LOOK.rowScale,y:LOOK.rowY};return {slot,content,rest,pose:rest,bz};
  });
  const place=(bk,p)=>{bk.content.position.z=p.z;bk.content.position.y=p.y||0;bk.content.rotation.y=p.yaw;bk.content.rotation.x=p.pit||0;bk.content.scale.setScalar(p.s);bk.pose=p};

  /* the room is built at once from drawn textures, the furniture arrives a moment later so books never wait for it */
  const wt=wallTex(LOOK.wall),fo=floorTex(LOOK.floorType),ft=fo.t;wt.repeat.set(5/LOOK.wallScale,5/LOOK.wallScale);ft.repeat.set(FLW/(fo.x*LOOK.floor),FLD/(fo.z*LOOK.floor));furniture.position.set(LOOK.roomX,LOOK.roomY,LOOK.roomZ);
  const wallMesh=new THREE.Mesh(new THREE.PlaneGeometry(44,15),new THREE.MeshLambertMaterial({map:wt}));wallMesh.position.set(0,6.4,-6);wallMesh.receiveShadow=true;furniture.add(wallMesh);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(FLW,FLD),new THREE.MeshLambertMaterial({map:ft}));floor.rotation.x=-Math.PI/2;floor.position.set(0,0,8);floor.receiveShadow=true;furniture.add(floor);
  const base=new THREE.Mesh(new THREE.BoxGeometry(44,.45,.12),new THREE.MeshLambertMaterial({color:'#6a4224'}));base.position.set(0,.22,-5.95);furniture.add(base);
  const frameM=new THREE.MeshLambertMaterial({color:'#6a4224'}),bar=(w,h,x,y)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,.16),frameM);o.position.set(x,y,-5.9);furniture.add(o)};
  const WX=1.3,WY=5.3;   /* the window: bright panes, a frame, a glow around it and two slanting shafts of sun */
  const pane=new THREE.Mesh(new THREE.PlaneGeometry(2.6,3.6),new THREE.MeshBasicMaterial({color:'#fff6dc'}));pane.position.set(WX,WY,-5.95);furniture.add(pane);
  bar(2.9,.16,WX,WY+1.85);bar(2.9,.16,WX,WY-1.85);bar(.16,3.9,WX-1.4,WY);bar(.16,3.9,WX+1.4,WY);bar(.1,3.6,WX,WY);bar(2.6,.1,WX,WY+.1);
  const add=(map,color,op,w,h,x,y,z,rz)=>{const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,color,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false}));o.position.set(x,y,z);o.rotation.z=rz||0;furniture.add(o);return o};
  const glow=lampGlow(),shaft=shaftTex();
  add(glow,'#fff0c0',.9,9,9,WX,WY,-5.8);add(shaft,'#ffe6a8',.5,2.3,9,WX-.6,WY-3.6,-3.2,.34);add(shaft,'#ffe6a8',.4,1.6,9,WX+.7,WY-3.8,-3,.3);
  const sun=new THREE.DirectionalLight('#ffe2a8',.95);sun.position.set(4,9,3);sun.target.position.set(0,0,2);furniture.add(sun,sun.target);   /* the only light that casts shadows */
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:1,far:32});sun.shadow.bias=-.001;sun.shadow.normalBias=.03;
  const lampLight=new THREE.PointLight('#ffb25a',22,14,2);furniture.add(lampLight);
  const lampGlowSprite=add(glow,'#ffb25a',.8,4.6,4.6,ROOM.lamp[2],ROOM.lamp[1]*0+3.6,ROOM.lamp[3]+.4);
  lampLight.position.set(ROOM.lamp[2]-.3,3.5,ROOM.lamp[3]+1.2);
  loadModels().then(M=>{if(ac.signal.aborted)return;
    const parts={};
    Object.entries(ROOM).forEach(([name,[file,h,x,z,ry,byWidth,y,rx,rz]])=>{const o=M[file].clone(true),v=new THREE.Vector3(),g=new THREE.Group();new THREE.Box3().setFromObject(o).getSize(v);
      o.scale.setScalar(h/(byWidth?v.x:v.y));const bb=new THREE.Box3().setFromObject(o);o.position.set(-(bb.min.x+bb.max.x)/2,-bb.min.y+(file.includes('rug')?.02:0),-(bb.min.z+bb.max.z)/2);
      o.traverse(m=>{if(m.isMesh){m.castShadow=!file.includes('rug');m.receiveShadow=true;if(file.includes('lamp'))m.material=new THREE.MeshBasicMaterial({color:'#ffe3a8'})}});
      g.add(o);g.position.set(x,y||0,z);g.rotation.order='YXZ';g.rotation.set(rx||0,ry,rz||0);furniture.add(g);if(name==='lamp'){lampGlowSprite.position.set(0,3.6,.4);lampLight.position.set(-.3,3.5,1.2);g.add(lampGlowSprite,lampLight)}parts[name]={g,k:1}});
    if(/[?&]edit\b/.test(location.search))editor(parts);}).catch(e=>console.warn('room furniture unavailable',e));
  /* ?edit on the address: sliders for the furniture, the floor, the wallpaper and the book row, and the numbers to copy back */
  let panel=null;
  const editor=parts=>{const names=Object.keys(parts),groups=['room','floor','wall','row','chosen','camera'],d=panel=document.createElement('div');
    d.style.cssText='position:fixed;left:6px;right:6px;bottom:6px;z-index:60;background:#2a190ce8;color:#f6e8cc;font:13px system-ui;padding:8px 10px;border-radius:12px;pointer-events:auto;max-height:46vh;overflow:auto';
    const btn='font:inherit;padding:5px 10px;color:#2a190c;background:#f6e8cc';
    d.innerHTML=`<div style="display:flex;gap:8px;align-items:center"><select id="ed-n" style="flex:1;font:inherit;padding:4px;color:#2a190c;background:#f6e8cc">${names.map(n=>`<option>${n}</option>`).join('')}${groups.map(n=>`<option>${n}</option>`).join('')}</select><button id="ed-c" style="${btn}">Show numbers</button><button id="ed-h" style="${btn}">Hide</button></div><div id="ed-b"></div><textarea id="ed-t" rows="6" style="display:none;width:100%;font:11px monospace;margin-top:6px"></textarea>`;
    document.body.append(d);const $=i=>d.querySelector('#'+i);let cur=names[0];
    const wallSet=()=>{const t=wallTex(LOOK.wall);t.repeat.set(5/LOOK.wallScale,5/LOOK.wallScale);wallMesh.material.map=t;wallMesh.material.needsUpdate=true};
    const floorSet=()=>{const o=floorTex(LOOK.floorType);o.t.repeat.set(FLW/(o.x*LOOK.floor),FLD/(o.z*LOOK.floor));floor.material.map=o.t;floor.material.needsUpdate=true};
    const roomSet=()=>furniture.position.set(LOOK.roomX,LOOK.roomY,LOOK.roomZ);
    const rowSet=()=>{relayout(LOOK.gap);books.forEach((b,i)=>{Object.assign(b.rest,{z:b.bz+LOOK.rowZ,y:LOOK.rowY,yaw:LOOK.rowYaw,pit:LOOK.rowPit,s:LOOK.rowScale});if(!(i===shown&&mode==='browse'))place(b,b.rest)})};
    const chosenSet=()=>{Object.assign(PRES,{z:LOOK.presZ,yaw:LOOK.presYaw,s:LOOK.presScale,y:LOOK.hover});if(mode==='browse'&&!tr&&books[shown])place(books[shown],PRES);size()};
    const camSet=()=>{size()};
    const C=(l,min,max,st,get,set)=>({l,min,max,st,get,set});
    const controls=()=>{const q=parts[cur];
      if(q)return[C('Left / right',-9,9,.05,()=>q.g.position.x,v=>q.g.position.x=v),C('Up / down',-1.5,6,.02,()=>q.g.position.y,v=>q.g.position.y=v),C('Forward / back',-8,14,.05,()=>q.g.position.z,v=>q.g.position.z=v),C('Size',.4,2.5,.02,()=>q.k,v=>{q.k=v;q.g.scale.setScalar(v)}),C('Turn',-3.2,3.2,.05,()=>q.g.rotation.y,v=>q.g.rotation.y=v),C('Tilt forward / back',-3.2,3.2,.05,()=>q.g.rotation.x,v=>q.g.rotation.x=v),C('Roll sideways',-3.2,3.2,.05,()=>q.g.rotation.z,v=>q.g.rotation.z=v)];
      if(cur==='room')return[C('Whole room forward',-10,16,.05,()=>LOOK.roomZ,v=>{LOOK.roomZ=v;roomSet()}),C('Whole room left / right',-8,8,.05,()=>LOOK.roomX,v=>{LOOK.roomX=v;roomSet()}),C('Whole room up / down',-3,5,.02,()=>LOOK.roomY,v=>{LOOK.roomY=v;roomSet()})];
      if(cur==='floor')return[C('Plank size (smaller = smaller planks)',.1,2,.02,()=>LOOK.floor,v=>{LOOK.floor=v;floorSet()})];
      if(cur==='wall')return[C('Pattern size',.05,3,.05,()=>LOOK.wallScale,v=>{LOOK.wallScale=v;wallSet()})];
      if(cur==='row')return[C('Closer to camera',-6,16,.05,()=>LOOK.rowZ,v=>{LOOK.rowZ=v;rowSet()}),C('Space between books',0,2.5,.02,()=>LOOK.gap,v=>{LOOK.gap=v;rowSet()}),C('Height off the floor',-.5,4,.02,()=>LOOK.rowY,v=>{LOOK.rowY=v;rowSet()}),C('Turn (standing angle)',-1.6,1.6,.02,()=>LOOK.rowYaw,v=>{LOOK.rowYaw=v;rowSet()}),C('Lean forward / back',-1,1,.02,()=>LOOK.rowPit,v=>{LOOK.rowPit=v;rowSet()}),C('Size',.3,2.5,.02,()=>LOOK.rowScale,v=>{LOOK.rowScale=v;rowSet()})];
      if(cur==='chosen')return[C('Closer to camera',-4,12,.05,()=>LOOK.presZ,v=>{LOOK.presZ=v;chosenSet()}),C('Hover height',0,4,.02,()=>LOOK.hover,v=>{LOOK.hover=v;chosenSet()}),C('Turn',-1.6,1.6,.02,()=>LOOK.presYaw,v=>{LOOK.presYaw=v;chosenSet()}),C('Size',.4,2.5,.02,()=>LOOK.presScale,v=>{LOOK.presScale=v;chosenSet()})];
      return[C('Camera distance (1 = now)',.3,3,.02,()=>LOOK.camDist,v=>{LOOK.camDist=v;camSet()}),C('Camera height',0,12,.05,()=>LOOK.camY,v=>{LOOK.camY=v;camSet()}),C('Looking at height',0,9,.05,()=>LOOK.lookY,v=>{LOOK.lookY=v;camSet()}),C('Lens (wider = bigger room)',25,85,1,()=>LOOK.fov,v=>{LOOK.fov=v;camSet()})]};
    const render=()=>{const cs=controls(),b=$('ed-b');
      b.innerHTML=(cur==='floor'?`<label style="display:flex;gap:8px;align-items:center">Floor<select id="ed-f" style="flex:1;font:inherit;padding:4px;color:#2a190c;background:#f6e8cc">${Object.keys(FLOORS).concat(Object.keys(WALLS)).map(n=>`<option${n===LOOK.floorType?' selected':''}>${n}</option>`).join('')}</select></label>`:'')+(cur==='wall'?`<label style="display:flex;gap:8px;align-items:center">Pattern<select id="ed-w" style="flex:1;font:inherit;padding:4px;color:#2a190c;background:#f6e8cc">${Object.keys(WALLS).map(n=>`<option${n===LOOK.wall?' selected':''}>${n}</option>`).join('')}</select></label>`:'')
        +cs.map((c,i)=>`<label style="display:flex;gap:8px;align-items:center"><span style="width:96px;line-height:1.1;font-size:12px">${c.l}</span><input data-i="${i}" type="range" min="${c.min}" max="${c.max}" step="${c.st}" value="${c.get()}" style="flex:1"><output style="width:42px;text-align:right">${(+c.get()).toFixed(2)}</output></label>`).join('');
      b.querySelectorAll('input').forEach(el=>el.oninput=()=>{const c=cs[+el.dataset.i];c.set(+el.value);el.nextElementSibling.textContent=(+el.value).toFixed(2)});
      const f=b.querySelector('#ed-f');if(f)f.onchange=()=>{LOOK.floorType=f.value;floorSet()};const w=b.querySelector('#ed-w');if(w)w.onchange=()=>{LOOK.wall=w.value;wallSet()}};
    $('ed-n').onchange=e=>{cur=e.target.value;render()};
    $('ed-h').onclick=()=>{const b=$('ed-b');b.style.display=b.style.display==='none'?'':'none'};
    $('ed-c').onclick=()=>{const r=n=>+(+n).toFixed(2),t=$('ed-t'),NL=String.fromCharCode(10);
      t.value='ROOM:'+NL+names.map(n=>{const [f,h,,,,w]=ROOM[n],q=parts[n],p=q.g.position;return `${n}:['${f}',${r(h*q.k)},${r(p.x)},${r(p.z)},${r(q.g.rotation.y)},${w?"'w'":0},${r(p.y)},${r(q.g.rotation.x)},${r(q.g.rotation.z)}]`}).join(','+NL)+NL+'LOOK:'+NL+JSON.stringify(LOOK);
      t.style.display='block';t.select();navigator.clipboard?.writeText(t.value).catch(()=>{})};
    render()};

  const tick=ts=>{lampGlowSprite.material.opacity=.75+Math.sin(ts*.002)*.05;if(mode==='browse'&&!tr&&books[shown])books[shown].content.position.y=PRES.y+Math.sin(ts*.0016)*.07};   /* the chosen book hovers over the table */

  /* state */
  let loading=0,target=0,scroll=0,shown=0,tr=null,mode='browse',fp=0,idleT=0,dragging=false,controls=null,selected=0,lastTs=0,raf=0,fromPos=new THREE.Vector3(),fromTgt=new THREE.Vector3(),isolated=false;
  const camA=new THREE.PerspectiveCamera(LOOK.fov,1,.1,60),home=new THREE.Vector3(),homeTgt=new THREE.Vector3(0,1.75,-.9),tgt=new THREE.Vector3(),bookC=new THREE.Vector3();
  books.forEach((b,i)=>place(b,i===0?PRES:b.rest));
  const setMode=m=>{mode=m;stage.dataset.mode=m;cb.mode(m)};
  /* the canvas is the screen; the picture is slid every frame to follow the stage, so the table scrolls with the page and can never run out */
  let vo=NaN;
  const follow=()=>{const w=canvas.clientWidth,h=canvas.clientHeight,sr=stage.getBoundingClientRect(),oy=Math.round(h/2-(sr.top+sr.height/2));
    if(oy===vo&&camera.view?.fullWidth===w)return;vo=oy;
    camera.setViewOffset(w,h,0,oy,w,h);camera.updateProjectionMatrix();camA.setViewOffset(w,h,0,oy,w,h);camA.updateProjectionMatrix()};
  const size=()=>{const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),a=w/h;
    r.setPixelRatio(Math.min(devicePixelRatio,1.5));r.setSize(w,h,false);camera.aspect=a;camera.fov=LOOK.fov;
    /* back far enough that the presented book plus a sliver of its neighbours fills the width */
    const k=2*Math.tan(THREE.MathUtils.degToRad(LOOK.fov/2));
    homeTgt.set(0,LOOK.lookY,PRES.z);home.set(0,LOOK.camY,PRES.z+Math.max(4.4/(k*a),3.9/k)*LOOK.camDist);
    camera.updateProjectionMatrix();if(mode==='browse'){camera.position.copy(home);camera.lookAt(homeTgt)}
    camA.fov=LOOK.fov;camA.aspect=a;camA.position.copy(home);camA.lookAt(homeTgt);camA.updateProjectionMatrix();vo=NaN;follow()};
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
    dispose(){ac.abort();panel?.remove();cancelAnimationFrame(raf);controls?.dispose();
      scene.traverse(o=>{o.geometry?.dispose();[].concat(o.material||[]).forEach(m=>m.dispose())});textures.forEach(t=>t.dispose());
      canvas.remove();delete stage.dataset.mode}}
}
