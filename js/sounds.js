/* Reading sounds, all made in the browser (no audio files, so they work offline):
   brown noise, rain, library room tone, soft lo-fi beats, and binaural beats (needs headphones). */
const SR=44100;let ctx,master;const tracks={};let sleepTimer=null;
export const SOUNDS=[
  {id:'brown',name:'Brown noise',note:'Deep, steady rumble'},
  {id:'rain',name:'Rain',note:'Light rain with drops on the window'},
  {id:'library',name:'Library',note:'Quiet room, distant pages and steps'},
  {id:'beats',name:'Soft beats',note:'Slow lo-fi loop, 72 bpm'},
  {id:'binaural',name:'Binaural beats',note:'Use headphones'},
];
export const BINAURAL={focus:{label:'Focus',beat:14},calm:{label:'Calm',beat:10},deep:{label:'Deep',beat:6}};
function ac(){if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=1;master.connect(ctx.destination);
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}}
  if(ctx.state==='suspended')ctx.resume();return ctx}
const rnd=(a,b)=>a+Math.random()*(b-a);
/* loop seam: crossfade the tail into the head so the loop never clicks */
function seamless(buf,fade=0.6){const n=Math.round(fade*SR);for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c),L=d.length;
  for(let i=0;i<n;i++){const t=i/n;d[i]=d[i]*t+d[L-n+i]*(1-t)}}
  const out=new AudioBuffer({numberOfChannels:buf.numberOfChannels,length:buf.length-n,sampleRate:buf.sampleRate});
  for(let c=0;c<buf.numberOfChannels;c++)out.copyToChannel(buf.getChannelData(c).subarray(0,buf.length-n),c);return out}
function noiseBuffer(sec,kind='white',ch=2){const b=new AudioBuffer({numberOfChannels:ch,length:Math.round(sec*SR),sampleRate:SR});
  for(let c=0;c<ch;c++){const d=b.getChannelData(c);let last=0,b0=0,b1=0,b2=0;
    for(let i=0;i<d.length;i++){const w=Math.random()*2-1;
      if(kind==='brown'){last=(last+0.02*w)/1.02;d[i]=last*3.5}
      else if(kind==='pink'){b0=0.99765*b0+w*0.0990460;b1=0.96300*b1+w*0.2965164;b2=0.57000*b2+w*1.0526913;d[i]=(b0+b1+b2+w*0.1848)*0.11}
      else d[i]=w}}
  return b}
async function render(sec,ch,build){const o=new OfflineAudioContext(ch,Math.round(sec*SR),SR);build(o);return o.startRendering()}

const BUILD={
  async brown(){return seamless(noiseBuffer(14,'brown'),1)},
  async rain(){return seamless(await render(16,2,o=>{
    const hiss=o.createBufferSource();hiss.buffer=noiseBuffer(16,'pink');const hp=o.createBiquadFilter();hp.type='highpass';hp.frequency.value=500;
    const lp=o.createBiquadFilter();lp.type='lowpass';lp.frequency.value=7000;const g=o.createGain();g.gain.value=.5;hiss.connect(hp).connect(lp).connect(g).connect(o.destination);hiss.start();
    const rum=o.createBufferSource();rum.buffer=noiseBuffer(16,'brown');const rg=o.createGain();rg.gain.value=.18;rum.connect(rg).connect(o.destination);rum.start();
    /* individual drops: short, pitched, panned clicks with a little body */
    for(let i=0;i<900;i++){const t=rnd(0,15.8),f=rnd(1800,5200);const os=o.createOscillator();os.frequency.setValueAtTime(f,t);os.frequency.exponentialRampToValueAtTime(f*.55,t+.03);
      const eg=o.createGain();eg.gain.setValueAtTime(0,t);eg.gain.linearRampToValueAtTime(rnd(.01,.05),t+.002);eg.gain.exponentialRampToValueAtTime(.0001,t+rnd(.02,.06));
      const pn=o.createStereoPanner();pn.pan.value=rnd(-.9,.9);os.connect(eg).connect(pn).connect(o.destination);os.start(t);os.stop(t+.08)}
    for(let i=0;i<40;i++){const t=rnd(0,15.6);const nb=o.createBufferSource();nb.buffer=noiseBuffer(.2,'white',1);const bp=o.createBiquadFilter();bp.type='bandpass';bp.frequency.value=rnd(700,1400);bp.Q.value=2;
      const eg=o.createGain();eg.gain.setValueAtTime(rnd(.05,.12),t);eg.gain.exponentialRampToValueAtTime(.0001,t+.15);const pn=o.createStereoPanner();pn.pan.value=rnd(-.6,.6);
      nb.connect(bp).connect(eg).connect(pn).connect(o.destination);nb.start(t)}
  }),1)},
  async library(){return seamless(await render(32,2,o=>{
    const room=o.createBufferSource();room.buffer=noiseBuffer(32,'brown');const lp=o.createBiquadFilter();lp.type='lowpass';lp.frequency.value=260;const g=o.createGain();g.gain.value=.5;room.connect(lp).connect(g).connect(o.destination);room.start();
    const hum=o.createOscillator();hum.frequency.value=60;const hg=o.createGain();hg.gain.value=.006;hum.connect(hg).connect(o.destination);hum.start();
    const hum2=o.createOscillator();hum2.frequency.value=120;const hg2=o.createGain();hg2.gain.value=.003;hum2.connect(hg2).connect(o.destination);hum2.start();
    /* pages turning somewhere in the room */
    let t=rnd(1,4);while(t<30){const d=rnd(.25,.45),nb=o.createBufferSource();nb.buffer=noiseBuffer(d,'white',1);
      const bp=o.createBiquadFilter();bp.type='bandpass';bp.frequency.setValueAtTime(rnd(2500,4000),t);bp.frequency.linearRampToValueAtTime(rnd(1200,1800),t+d);bp.Q.value=.8;
      const eg=o.createGain();eg.gain.setValueAtTime(0,t);eg.gain.linearRampToValueAtTime(rnd(.03,.07),t+d*.35);eg.gain.linearRampToValueAtTime(0,t+d);
      const pn=o.createStereoPanner();pn.pan.value=rnd(-.8,.8);nb.connect(bp).connect(eg).connect(pn).connect(o.destination);nb.start(t);t+=rnd(3,8)}
    /* distant footsteps crossing the room */
    let s=rnd(6,10);while(s<28){const steps=5+Math.floor(rnd(0,5)),pan0=rnd(-.8,0),pan1=rnd(0,.8);
      for(let k=0;k<steps;k++){const tt=s+k*rnd(.5,.62);const os=o.createOscillator();os.frequency.setValueAtTime(rnd(70,95),tt);os.frequency.exponentialRampToValueAtTime(40,tt+.08);
        const eg=o.createGain();eg.gain.setValueAtTime(0,tt);eg.gain.linearRampToValueAtTime(.05,tt+.005);eg.gain.exponentialRampToValueAtTime(.0001,tt+.12);
        const pn=o.createStereoPanner();pn.pan.value=pan0+(pan1-pan0)*k/steps;os.connect(eg).connect(pn).connect(o.destination);os.start(tt);os.stop(tt+.15)}
      s+=rnd(9,14)}
  }),1.5)},
  async beats(){const bpm=72,beat=60/bpm,bars=4,len=bars*4*beat;return render(len,2,o=>{
    const out=o.createGain();out.gain.value=.8;const tone=o.createBiquadFilter();tone.type='lowpass';tone.frequency.value=3200;out.connect(tone).connect(o.destination);
    const kick=t=>{const os=o.createOscillator();os.frequency.setValueAtTime(120,t);os.frequency.exponentialRampToValueAtTime(42,t+.18);const g=o.createGain();g.gain.setValueAtTime(.55,t);g.gain.exponentialRampToValueAtTime(.001,t+.35);os.connect(g).connect(out);os.start(t);os.stop(t+.4)};
    const snare=t=>{const n=o.createBufferSource();n.buffer=noiseBuffer(.3,'white',1);const bp=o.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1800;bp.Q.value=.7;
      const g=o.createGain();g.gain.setValueAtTime(.16,t);g.gain.exponentialRampToValueAtTime(.001,t+.22);n.connect(bp).connect(g).connect(out);n.start(t)};
    const hat=(t,v)=>{const n=o.createBufferSource();n.buffer=noiseBuffer(.08,'white',1);const hp=o.createBiquadFilter();hp.type='highpass';hp.frequency.value=7000;
      const g=o.createGain();g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+.05);const pn=o.createStereoPanner();pn.pan.value=.25;n.connect(hp).connect(g).connect(pn).connect(out);n.start(t)};
    /* Fmaj7, Em7, Dm7, Cmaj7 on a soft electric-piano voice */
    const chords=[[53,57,60,64],[52,55,59,62],[50,53,57,60],[48,52,55,59]];const hz=m=>440*2**((m-69)/12);
    chords.forEach((ch,bi)=>{const t=bi*4*beat;ch.forEach((m,k)=>{[0,4].forEach(det=>{const os=o.createOscillator();os.type='sine';os.frequency.value=hz(m);os.detune.value=det-2;
      const g=o.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.045,t+.03+k*.015);g.gain.exponentialRampToValueAtTime(.012,t+4*beat*.9);g.gain.linearRampToValueAtTime(0,t+4*beat);
      os.connect(g).connect(out);os.start(t);os.stop(t+4*beat)})})});
    for(let b=0;b<bars*4;b++){const t=b*beat;if(b%4===0||b%4===2&&b%8===6)kick(t);if(b%4===2.5)kick(t);if(b%4===1||b%4===3)snare(t+.02);
      hat(t,.05);hat(t+beat*.5+beat*.08,.03)}
    kick(2.5*beat);kick(10.5*beat);
    /* vinyl crackle */
    for(let i=0;i<len*14;i++){const t=rnd(0,len-.01);const n=o.createBufferSource();n.buffer=noiseBuffer(.004,'white',1);const g=o.createGain();g.gain.value=rnd(.01,.05);n.connect(g).connect(o.destination);n.start(t)}
  })},
};
const cache={};
export async function setSound(id,on,vol=.5,opts={}){
  const c=ac();
  if(!on){const t=tracks[id];if(t){t.g.gain.setTargetAtTime(0,c.currentTime,.3);setTimeout(()=>{t.stop();},1200);delete tracks[id]}return}
  if(tracks[id]){tracks[id].g.gain.setTargetAtTime(vol*vol,c.currentTime,.1);if(id==='binaural'&&opts.beat)tracks[id].retune(opts.beat);return}
  const g=c.createGain();g.gain.value=0;g.connect(master);
  if(id==='binaural'){
    const base=200,mk=(f,p)=>{const os=c.createOscillator();os.frequency.value=f;const pn=c.createStereoPanner();pn.pan.value=p;const og=c.createGain();og.gain.value=.25;os.connect(og).connect(pn).connect(g);os.start();return os};
    let L=mk(base,-1),R=mk(base+(opts.beat||10),1);
    tracks[id]={g,stop(){L.stop();R.stop();g.disconnect()},retune(b){R.frequency.setTargetAtTime(base+b,c.currentTime,.5)}};
  }else{
    const buf=cache[id]||(cache[id]=await BUILD[id]());
    const s=c.createBufferSource();s.buffer=buf;s.loop=true;s.connect(g);s.start();
    tracks[id]={g,stop(){try{s.stop()}catch(e){}g.disconnect()}};
  }
  g.gain.setTargetAtTime(vol*vol,c.currentTime,.4);
}
export const playing=()=>Object.keys(tracks);
export function setSleep(min,onEnd){
  clearTimeout(sleepTimer);sleepTimer=null;if(!min)return null;
  const end=Date.now()+min*60000;
  sleepTimer=setTimeout(()=>{const c=ac();master.gain.setTargetAtTime(0,c.currentTime,6);
    setTimeout(()=>{Object.keys(tracks).forEach(k=>{tracks[k].stop();delete tracks[k]});master.gain.value=1;onEnd?.()},25000)},Math.max(0,min*60000-20000));
  return end;
}
export function stopAll(){Object.keys(tracks).forEach(k=>setSound(k,false))}
