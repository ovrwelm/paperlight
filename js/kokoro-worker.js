/* Runs the read-aloud voice (Kitten TTS, a tiny model) off the main thread, so the page stays smooth while a sentence is being spoken into existence.
   The file keeps its old name so the service worker's cache list stays valid. */
const ORT='https://esm.sh/onnxruntime-web@1.20.1',KITTEN='https://esm.sh/kitten-tts-js@0.1.2?deps=onnxruntime-web@1.20.1',MODEL='KittenML/kitten-tts-nano-0.8';
let tts=null;
/* the model always speaks at its natural pace (MODEL); the faster listening speeds are made by the player (pitch-kept time stretch),
   because pushing the model itself to high speeds is what made it warble */
const NATURAL=1.15;
/* voice polish, done on the finished samples so it also works with the screen locked (no live audio graph needed):
   rumble out, a little warmth and clarity in, hiss softened, even loudness, soft peaks, no clicks at the edges */
const bq=(t,f,g,q,sr)=>{const w=2*Math.PI*f/sr,c=Math.cos(w),s=Math.sin(w),al=s/(2*q),A=Math.pow(10,g/40);let b0,b1,b2,a0,a1,a2;
  if(t==='hp'){b0=(1+c)/2;b1=-(1+c);b2=b0;a0=1+al;a1=-2*c;a2=1-al}
  else if(t==='lp'){b0=(1-c)/2;b1=1-c;b2=b0;a0=1+al;a1=-2*c;a2=1-al}
  else if(t==='pk'){b0=1+al*A;b1=-2*c;b2=1-al*A;a0=1+al/A;a1=-2*c;a2=1-al/A}
  else{const sa=2*Math.sqrt(A)*al;b0=A*((A+1)-(A-1)*c+sa);b1=2*A*((A-1)-(A+1)*c);b2=A*((A+1)-(A-1)*c-sa);a0=(A+1)+(A-1)*c+sa;a1=-2*((A-1)+(A+1)*c);a2=(A+1)+(A-1)*c-sa}   // low shelf
  return {b0:b0/a0,b1:b1/a0,b2:b2/a0,a1:a1/a0,a2:a2/a0}};
const run=(x,k)=>{let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<x.length;i++){const v=x[i],y=k.b0*v+k.b1*x1+k.b2*x2-k.a1*y1-k.a2*y2;x2=x1;x1=v;y2=y1;y1=y;x[i]=y}};
function polish(x,sr){
  run(x,bq('hp',90,0,.7,sr));run(x,bq('ls',220,1.5,.7,sr));run(x,bq('pk',3200,2.5,.8,sr));run(x,bq('lp',9500,0,.7,sr));
  let e=0;for(let i=0;i<x.length;i++)e+=x[i]*x[i];const rms=Math.sqrt(e/Math.max(1,x.length)),g=Math.min(4,.07/Math.max(rms,1e-4));
  for(let i=0;i<x.length;i++)x[i]=.92*Math.tanh(x[i]*g*1.2)/Math.tanh(1.2);
  const fi=Math.round(sr*.008),fo=Math.round(sr*.03);
  for(let i=0;i<fi&&i<x.length;i++)x[i]*=i/fi;
  for(let i=0;i<fo&&i<x.length;i++)x[x.length-1-i]*=i/fo;
  return x}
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
