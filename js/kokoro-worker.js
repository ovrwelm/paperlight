/* Runs the read-aloud voice (Kitten TTS, a tiny model) off the main thread, so the page stays smooth while a sentence is being spoken into existence.
   The file keeps its old name so the service worker's cache list stays valid. */
const ORT='https://esm.sh/onnxruntime-web@1.20.1',KITTEN='https://esm.sh/kitten-tts-js@0.1.2?deps=onnxruntime-web@1.20.1',MODEL='KittenML/kitten-tts-nano-0.8';
let tts=null;
self.onmessage=async e=>{const m=e.data;
  try{
    if(m.type==='load'){
      /* the library looks for onnxruntime's .wasm files next to itself, which is wrong on the CDN: point it at the right place first */
      const ort=await import(ORT);ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
      const {KittenTTS}=await import(KITTEN);
      tts=await KittenTTS.from_pretrained(MODEL);
      self.postMessage({type:'ready'});
    }else if(m.type==='gen'){
      const a=await tts.generate(m.text,{voice:m.voice,speed:m.speed});
      const f=new Float32Array(a.data);
      self.postMessage({type:'audio',id:m.id,audio:f,sr:a.sampling_rate},[f.buffer]);
    }
  }catch(err){self.postMessage({type:'error',id:m.id,msg:String(err&&err.message||err)})}
};
