/* Runs the read-aloud voice (Kitten TTS, a tiny model) off the main thread, so the page stays smooth while a sentence is being spoken into existence.
   The file keeps its old name so the service worker's cache list stays valid. */
const ORT='https://esm.sh/onnxruntime-web@1.20.1',KITTEN='https://esm.sh/kitten-tts-js@0.1.2?deps=onnxruntime-web@1.20.1',MODEL='KittenML/kitten-tts-nano-0.8';
let tts=null;const PACE=1.2;
self.onmessage=async e=>{const m=e.data;
  try{
    if(m.type==='load'){
      /* the library looks for onnxruntime's .wasm files next to itself, which is wrong on the CDN: point it at the right place first */
      const ort=await import(ORT);ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
      const {KittenTTS}=await import(KITTEN);
      tts=await KittenTTS.from_pretrained(MODEL);
      self.postMessage({type:'ready'});
    }else if(m.type==='gen'){
      /* Kitten's own pace is a touch slow and every sentence carries about 1.3 s of silence: speed up a little, then trim the silence to a short breath */
      const a=await tts.generate(m.text,{voice:m.voice,speed:Math.min(2,m.speed*PACE)});
      const d=a.data,sr=a.sampling_rate,pad=Math.round(sr*.05);let f=0,l=d.length-1;
      while(f<l&&Math.abs(d[f])<.004)f++;while(l>f&&Math.abs(d[l])<.004)l--;
      const f32=new Float32Array(d.slice(Math.max(0,f-pad),Math.min(d.length,l+pad*3)));
      self.postMessage({type:'audio',id:m.id,audio:f32,sr},[f32.buffer]);
    }
  }catch(err){self.postMessage({type:'error',id:m.id,msg:String(err&&err.message||err)})}
};
