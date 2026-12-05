/* Runs the Kokoro voice off the main thread, so the page stays smooth while a sentence is being spoken into existence. */
const KOKORO='https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm',MODEL='onnx-community/Kokoro-82M-v1.0-ONNX';
let tts=null;
self.onmessage=async e=>{const m=e.data;
  try{
    if(m.type==='load'){
      const {KokoroTTS}=await import(KOKORO);const prog={};
      tts=await KokoroTTS.from_pretrained(MODEL,{dtype:m.dtype||'q8',device:m.device||'wasm',progress_callback:p=>{
        if(p.status==='progress'&&p.total>1e6){prog[p.file]=[p.loaded,p.total];const l=Object.values(prog).reduce((a,c)=>a+c[0],0),t=Object.values(prog).reduce((a,c)=>a+c[1],0);self.postMessage({type:'progress',pct:l/t})}}});
      self.postMessage({type:'ready'});
    }else if(m.type==='gen'){
      const a=await tts.generate(m.text,{voice:m.voice,speed:m.speed});
      self.postMessage({type:'audio',id:m.id,audio:a.audio,sr:a.sampling_rate},[a.audio.buffer]);
    }
  }catch(err){self.postMessage({type:'error',id:m.id,msg:String(err&&err.message||err)})}
};
