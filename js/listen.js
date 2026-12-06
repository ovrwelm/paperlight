/* Paperlight read aloud: a neural voice (Kitten, runs on the phone) reads the page; the sentence being read is marked and pages turn by themselves.
   The voice engine and its ~25 MB model download once, the first time you press Listen. */
import {S,save} from './look.js';
import * as R from './reader.js';
import {speakable} from './pronounce.js';

const VOICES=[['Bella','Bella'],['Luna','Luna'],['Rosie','Rosie'],['Kiki','Kiki'],['Leo','Leo'],['Jasper','Jasper'],['Bruno','Bruno'],['Hugo','Hugo']];
const SPEEDS=[.8,1,1.25,1.5,1.75,2],BASE=1.56/1.15;   // 1× is now what 1.3× used to be; the player stretches the sound (pitch kept), the model stays at its natural pace
const rate=()=>Math.min(4,Math.max(.5,(+S.speed||1)*BASE));
const SILENT='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
const $=s=>document.querySelector(s);
let tts=null,loading=null,on=false,paused=false,run=0,plan=[],idx=0,bufs=new Map(),tok=0,q=Promise.resolve(),endHook=null,fails=0,lastErr="",pre=new Map(),peeked=false,inPlay=false,playing=false,jumped=false,toast=()=>{};
const audio=new Audio();audio.preload='auto';audio.preservesPitch=audio.webkitPreservesPitch=true;
function setRate(){audio.defaultPlaybackRate=audio.playbackRate=rate()}

function bar(){let b=$('#lbar');if(b)return b;b=document.createElement('div');b.id='lbar';
  b.innerHTML=`<button class="ib" data-a="back" aria-label="Previous sentence"><svg viewBox="0 0 24 24"><path d="M18 5v14M16 12L7 5v14z"/></svg></button>
  <button class="ib" data-a="pp" aria-label="Pause"><svg viewBox="0 0 24 24"></svg></button>
  <button class="ib" data-a="fwd" aria-label="Next sentence"><svg viewBox="0 0 24 24"><path d="M6 5v14M8 12l9-7v14z"/></svg></button>
  <span class="st"></span>
  <button class="ib tx" data-a="speed" aria-label="Speed"></button><button class="ib tx" data-a="voice" aria-label="Voice"></button>
  <button class="ib" data-a="x" aria-label="Stop reading aloud"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  b.addEventListener('click',e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;e.stopPropagation();
    if(a==='x')stopListen();else if(a==='pp')pause(!paused);else if(a==='fwd')skip(1);else if(a==='back')skip(-1);
    else if(a==='speed'){S.speed=SPEEDS[(SPEEDS.indexOf(+S.speed)+1)%SPEEDS.length];save();setRate();paint()}
    else if(a==='voice'){const i=VOICES.findIndex(v=>v[0]===S.voice);S.voice=VOICES[(i+1)%VOICES.length][0];save();drop();paint()}});
  document.body.appendChild(b);return b}
const status=t=>{const b=bar();b.querySelector('.st').textContent=t};
function paint(){const b=bar();b.classList.toggle('on',on);if(!on)return;
  b.querySelector('[data-a=pp] svg').innerHTML=paused?'<path d="M8 5l11 7-11 7z"/>':'<path d="M8 5v14M16 5v14"/>';
  b.querySelector('[data-a=pp]').setAttribute('aria-label',paused?'Play':'Pause');
  b.querySelector('[data-a=speed]').textContent=(+S.speed)+'×';b.querySelector('[data-a=voice]').textContent=VOICES.find(v=>v[0]===S.voice)?.[1]||'Voice'}

let worker=null,jobs=new Map(),jid=0;
function engine(){
  if(loading)return loading;
  if(!SPEEDS.includes(+S.speed)){S.speed=1;save()}   // speeds from before the 1× recalibration
  if(!VOICES.some(v=>v[0]===S.voice)){S.voice='Luna';save()}   // an old voice name from the previous engine
  status('Loading…');worker=new Worker(new URL('./kokoro-worker.js',import.meta.url),{type:'module'});
  loading=new Promise((ok,bad)=>{
    worker.onmessage=e=>{const m=e.data;
      if(m.type==='progress')status(`Voice ${Math.round(m.pct*100)}%`);
      else if(m.type==='ready'){tts=true;ok()}
      else if(m.type==='audio'){jobs.get(m.id)?.[0](m);jobs.delete(m.id)}
      else if(m.type==='error'){if(m.id)jobs.get(m.id)?.[1](new Error(m.msg));else bad(new Error(m.msg))}};
    worker.onerror=e=>{const er=new Error(e.message||'worker crashed');lastErr=er.message;for(const j of jobs.values())j[1](er);bad(er)};
    worker.postMessage({type:'load'})}).catch(e=>{loading=null;worker?.terminate();throw e});
  return loading}
const gen=(text,voice,speed)=>new Promise((ok,bad)=>{const id=++jid;jobs.set(id,[ok,bad]);worker.postMessage({type:'gen',id,text,voice,speed})});
function wav(f,sr){const n=f.length,b=new DataView(new ArrayBuffer(44+n*2)),w=(o,s)=>[...s].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');b.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,sr,true);b.setUint32(28,sr*2,true);b.setUint16(32,2,true);b.setUint16(34,16,true);w(36,'data');b.setUint32(40,n*2,true);
  for(let i=0;i<n;i++)b.setInt16(44+i*2,Math.max(-1,Math.min(1,f[i]))*32767,true);return new Blob([b],{type:'audio/wav'})}
/* one sentence at a time, in order; changing voice or speed throws away what was made ahead */
const make=text=>{const my=tok;return q=q.then(async()=>{if(my!==tok)return null;const a=await gen(speakable(text),S.voice,1);return URL.createObjectURL(wav(a.audio,a.sr))}).catch(e=>{lastErr=e.message;return null})};
function synth(i){if(bufs.has(i))return bufs.get(i);const t=plan[i].text,p=pre.get(t)||make(t);pre.delete(t);   // the next chapter's opening sentences may already be made
  bufs.set(i,p);return p}
function dropPre(){for(const p of pre.values())p.then(u=>u&&URL.revokeObjectURL(u));pre.clear()}
function drop(){tok++;dropPre();for(const [i,p] of bufs)if(i!==idx)p.then(u=>u&&URL.revokeObjectURL(u));for(const i of [...bufs.keys()])if(i!==idx)bufs.delete(i)}

async function loop(my){
  while(my===run&&idx<plan.length){
    for(let k=0;k<3&&idx+k<plan.length;k++)synth(idx+k);
    if(!peeked&&idx>=plan.length-3){peeked=true;R.listenPeek().then(ts=>{if(my===run)for(const t of ts)if(!pre.has(t))pre.set(t,make(t))}).catch(()=>{})}
    const t0=Date.now(),tm=setInterval(()=>status(`Preparing ${Math.round((Date.now()-t0)/1000)}s`),1000);status('Preparing 0s');
    const i0=idx,url=await synth(i0);clearInterval(tm);if(my!==run)return;if(idx!==i0)continue;   // skipped while waiting
    if(!url){if(++fails>=3){status('Voice error');toast('The voice failed: '+(lastErr||'unknown').slice(0,80),6000);stopListen();return}idx++;continue}fails=0;
    paint();status(`${idx+1} / ${plan.length}`);
    R.focusSentence(plan[idx]);
    audio.src=url;setRate();inPlay=true;
    try{await audio.play()}catch(e){if(e.name==='NotAllowedError'){toast('Tap play to start the voice');paused=true;paint()}}
    inPlay=false;if(my!==run)return;if(jumped){jumped=false;idx++;continue}   // a skip landed while the sound was starting
    playing=true;await new Promise(res=>{endHook=res;audio.onended=res;audio.onerror=res});playing=false;
    if(my!==run)return;
    idx++;
    for(const [i,p] of bufs)if(i<idx){p.then(u=>u&&URL.revokeObjectURL(u));bufs.delete(i)}
  }
  if(my!==run)return;
  if(await R.listenNextChapter()){plan=R.listenSentences();idx=0;bufs.clear();peeked=false;return loop(my)}
  stopListen();toast('Finished reading aloud');
}
function pause(p){paused=p;if(p)audio.pause();else audio.play().catch(()=>{});paint();if('mediaSession'in navigator)navigator.mediaSession.playbackState=p?'paused':'playing'}
function skip(d){if(!on)return;paused=false;const n=plan.length;
  if(playing||inPlay){idx=Math.max(-1,Math.min(n-1,idx+d-1));if(inPlay)jumped=true;audio.pause();endHook?.()}else idx=Math.max(0,Math.min(n-1,idx+d));paint()}

export async function toggleListen(t){
  if(t)toast=t;
  if(on)return stopListen();
  if(S.layout==='feed'){toast('Read aloud is not in Feed yet');return}
  const book=R.currentBook();if(!book||book.kind==='pdf'){toast('Read aloud works with books, not PDF pages');return}
  plan=R.listenSentences();if(!plan.length){toast('Nothing to read here');return}
  on=true;paused=false;idx=0;bufs.clear();dropPre();peeked=false;tok++;const my=++run;paint();
  audio.src=SILENT;audio.play().catch(()=>{});          // lets the phone allow sound later, since this runs from your tap
  try{await engine()}catch(e){if(my===run){stopListen();toast('Could not load the voice. Check your connection and try again.')}console.warn(e);return}
  if(my!==run)return;
  if('mediaSession'in navigator){navigator.mediaSession.metadata=new MediaMetadata({title:book.title,artist:'Paperlight'});
    for(const [a,f] of [['play',()=>pause(false)],['pause',()=>pause(true)],['nexttrack',()=>skip(1)],['previoustrack',()=>skip(-1)]])try{navigator.mediaSession.setActionHandler(a,f)}catch(e){}}
  loop(my);
}
export function stopListen(){
  if(!on&&!$('#lbar'))return;on=false;paused=false;run++;tok++;audio.pause();endHook?.();endHook=null;
  for(const p of bufs.values())p.then(u=>u&&URL.revokeObjectURL(u));bufs.clear();dropPre();R.clearHighlight();paint();
}
