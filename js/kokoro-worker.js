/* Runs the read-aloud voice (Kitten TTS, a tiny model) off the main thread, so the page stays smooth while a sentence is being spoken into existence.
   The file keeps its old name so the service worker's cache list stays valid. */
const ORT='https://esm.sh/onnxruntime-web@1.20.1',KITTEN='https://esm.sh/kitten-tts-js@0.1.2?deps=onnxruntime-web@1.20.1',MODEL='KittenML/kitten-tts-nano-0.8';
let tts=null;
/* the model always speaks at its natural pace (MODEL); the faster listening speeds are made by the player (pitch-kept time stretch),
   because pushing the model itself to high speeds is what made it warble */
const NATURAL=1.15;
/* THE VOICE MIX. Chosen by ear in the Voice Mixer page; edit these numbers to change how the voice sounds.
   hp rumble cut Hz, warm/presence/air boost dB, mud/harsh cut dB, ceil brightness ceiling Hz (12000 = off),
   exciter fresh-air %, comp smoothing %, reverb %, room size s, pre pre-delay ms, level dB */
const FX={hp:90,warm:8,mud:8,presence:8,harsh:8,ceil:12000,air:2,exciter:90,comp:25,reverb:29,room:0.3,pre:0,level:0};
/* The mix is applied to each finished sentence (not as a live audio chain), so it also works with the screen locked. */
const bq=(t,f,g,q,sr)=>{const w=2*Math.PI*f/sr,c=Math.cos(w),s=Math.sin(w),al=s/(2*q),A=Math.pow(10,g/40);let b0,b1,b2,a0,a1,a2;
  if(t==='hp'){b0=(1+c)/2;b1=-(1+c);b2=b0;a0=1+al;a1=-2*c;a2=1-al}
  else if(t==='lp'){b0=(1-c)/2;b1=1-c;b2=b0;a0=1+al;a1=-2*c;a2=1-al}
  else if(t==='pk'){b0=1+al*A;b1=-2*c;b2=1-al*A;a0=1+al/A;a1=-2*c;a2=1-al/A}
  else{const sa=2*Math.sqrt(A)*al,sg=t==='hs'?-1:1;   // shelves: ls = low shelf, hs = high shelf
    b0=A*((A+1)-sg*(A-1)*c+sa);b1=sg*2*A*((A-1)-sg*(A+1)*c);b2=A*((A+1)-sg*(A-1)*c-sa);a0=(A+1)+sg*(A-1)*c+sa;a1=-sg*2*((A-1)+sg*(A+1)*c);a2=(A+1)+sg*(A-1)*c-sa}
  return {b0:b0/a0,b1:b1/a0,b2:b2/a0,a1:a1/a0,a2:a2/a0}};
const run=(x,k)=>{let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<x.length;i++){const v=x[i],y=k.b0*v+k.b1*x1+k.b2*x2-k.a1*y1-k.a2*y2;x2=x1;x1=v;y2=y1;y1=y;x[i]=y}};
/* fast convolution (for the room) */
function fft(re,im,inv){const n=re.length;
  for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let len=2;len<=n;len<<=1){const a=(inv?2:-2)*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a),h=len>>1;
    for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let k=0;k<h;k++){const u=i+k,v=u+h,xr=re[v]*cr-im[v]*ci,xi=re[v]*ci+im[v]*cr;re[v]=re[u]-xr;im[v]=im[u]-xi;re[u]+=xr;im[u]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t}}}
  if(inv)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}}
/* a short noisy room that fades out and darkens, as in the Voice Mixer; scaled the way a browser's convolver scales it */
function makeIR(sr,sec){const len=Math.max(1,Math.floor(sr*sec)),d=new Float64Array(len);let y=0,seed=12345;
  for(let i=0;i<len;i++){seed=(seed*1664525+1013904223)>>>0;const r=seed/4294967296*2-1,t=i/len,a=.15+.7*(1-t);y+=a*(r*Math.pow(1-t,2.6)-y);d[i]=y}
  let e=0;for(let i=0;i<len;i++)e+=d[i]*d[i];const k=.00125*(44100/48000)*Math.sqrt(sec*48000)/Math.sqrt(Math.max(e,1e-12));
  for(let i=0;i<len;i++)d[i]*=k;return d}
function convolve(x,h){let N=1;while(N<x.length+h.length)N<<=1;
  const xr=new Float64Array(N),xi=new Float64Array(N),hr=new Float64Array(N),hi=new Float64Array(N);
  xr.set(x);hr.set(h);fft(xr,xi,false);fft(hr,hi,false);
  for(let i=0;i<N;i++){const a=xr[i]*hr[i]-xi[i]*hi[i],b=xr[i]*hi[i]+xi[i]*hr[i];xr[i]=a;xi[i]=b}
  fft(xr,xi,true);return xr.subarray(0,x.length+h.length-1)}
function compress(x,sr,amt){if(amt<=0)return;const k=amt/100,thr=-6-k*30,R=1+k*7,knee=24,at=Math.exp(-1/(sr*.008)),rl=Math.exp(-1/(sr*.22));let env=0;
  for(let i=0;i<x.length;i++){const a=Math.abs(x[i]);env=a>env?at*env+(1-at)*a:rl*env+(1-rl)*a;
    const L=20*Math.log10(Math.max(env,1e-6)),o=L-thr;let out=L;
    if(2*o>-knee){out=2*Math.abs(o)<=knee?L+(1/R-1)*Math.pow(o+knee/2,2)/(2*knee):thr+o/R}
    x[i]*=Math.pow(10,(out-L)/20)}}
function polish(input,sr){
  let p=0;for(let i=0;i<input.length;i++)p=Math.max(p,Math.abs(input[i]));
  const x=new Float32Array(input.length);for(let i=0;i<x.length;i++)x[i]=input[i]*(.8/Math.max(p,1e-4));   // same starting level as the mixer samples
  let e0=0;for(let i=0;i<x.length;i++)e0+=x[i]*x[i];
  const f=FX;
  run(x,bq('hp',f.hp,0,.7,sr));
  const ex=new Float32Array(x);                                                  // fresh air: the highs, pushed into a soft clip, mixed back in
  run(ex,bq('hp',4500,0,.7,sr));for(let i=0;i<ex.length;i++)ex[i]=Math.tanh(ex[i]*4)*(f.exciter/100*.35);
  if(f.warm)run(x,bq('ls',180,f.warm,.7,sr));if(f.mud)run(x,bq('pk',320,-f.mud,1,sr));
  if(f.presence)run(x,bq('pk',3000,f.presence,.9,sr));if(f.harsh)run(x,bq('pk',5500,-f.harsh,1.6,sr));
  if(f.air)run(x,bq('hs',9000,f.air,.7,sr));
  for(let i=0;i<x.length;i++)x[i]+=ex[i];
  if(f.ceil<sr/2-500&&f.ceil<12000)run(x,bq('lp',f.ceil,0,.7,sr));
  compress(x,sr,f.comp);
  const wet=f.reverb/100*1.2,pre=Math.round(sr*f.pre/1000),ir=makeIR(sr,f.room),n=x.length+ir.length+pre;
  const out=new Float32Array(n);for(let i=0;i<x.length;i++)out[i]=x[i];
  if(wet>0){const c=convolve(x,ir);for(let i=0;i<c.length;i++)out[i+pre]+=c[i]*wet}
  let e1=0;for(let i=0;i<x.length;i++)e1+=out[i]*out[i];                         // match the loudness of the untouched voice, then set the output level
  const g=Math.min(4,Math.max(.25,Math.sqrt(e0/Math.max(e1,1e-9))))*Math.pow(10,f.level/20)*(.09/Math.sqrt(Math.max(e0/x.length,1e-9)));
  for(let i=0;i<n;i++){const v=out[i]*g,a=Math.abs(v);out[i]=a>.8?Math.sign(v)*(.8+.18*Math.tanh((a-.8)/.18)):v}   // soft ceiling, no hard clipping
  const fi=Math.round(sr*.008),fo=Math.round(sr*.03);
  for(let i=0;i<fi&&i<n;i++)out[i]*=i/fi;
  for(let i=0;i<fo&&i<n;i++)out[n-1-i]*=i/fo;
  return out}
self.onmessage=async e=>{const m=e.data;
  try{
    if(m.type==='load'){
      /* the library looks for onnxruntime's .wasm files next to itself, which is wrong on the CDN: point it at the right place first */
      const ort=await import(ORT);ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
      const {KittenTTS}=await import(KITTEN);
      tts=await KittenTTS.from_pretrained(MODEL);
      self.postMessage({type:'ready'});
    }else if(m.type==='gen'){
      /* every sentence carries about 1.3 s of silence: trim it to a short breath */
      const a=await tts.generate(m.text,{voice:m.voice,speed:NATURAL});
      const d=a.data,sr=a.sampling_rate,pad=Math.round(sr*.05);let f=0,l=d.length-1;
      while(f<l&&Math.abs(d[f])<.004)f++;while(l>f&&Math.abs(d[l])<.004)l--;
      const f32=polish(new Float32Array(d.slice(Math.max(0,f-pad),Math.min(d.length,l+pad*3))),sr);
      self.postMessage({type:'audio',id:m.id,audio:f32,sr},[f32.buffer]);
    }
  }catch(err){self.postMessage({type:'error',id:m.id,msg:String(err&&err.message||err)})}
};
