/* Offline dictionary: WordNet 3.1 definitions, split by first letter and loaded on demand. */
const letters={};let irregular=null;
const POS={n:'noun',v:'verb',adj:'adjective',adv:'adverb'};
async function letter(ch){
  if(!/^[a-z]$/.test(ch))return {};
  return letters[ch]||(letters[ch]=fetch(`dict/${ch}.json`).then(r=>{if(!r.ok)throw new Error('dict');return r.json()}).catch(e=>{delete letters[ch];throw e}));
}
/* word endings: WordNet's "morphy" rules */
const RULES={n:[['ses','s'],['xes','x'],['zes','z'],['ches','ch'],['shes','sh'],['men','man'],['ies','y'],['s','']],
  v:[['ies','y'],['es','e'],['es',''],['ed','e'],['ed',''],['ing','e'],['ing',''],['s','']],
  adj:[['er',''],['est',''],['er','e'],['est','e'],['ier','y'],['iest','y']],adv:[]};
export function candidates(w){
  const out=new Set([w]);
  if(irregular?.[w])out.add(irregular[w]);
  for(const list of Object.values(RULES))for(const [suf,rep] of list)if(w.endsWith(suf)&&w.length>suf.length+1)out.add(w.slice(0,-suf.length)+rep);
  /* doubled consonant: running -> run, stopped -> stop */
  const m=w.match(/^(.*?)([bdgklmnprt])\2(ing|ed|er|est)$/);if(m)out.add(m[1]+m[2]);
  if(w.endsWith("'s")||w.endsWith('’s'))out.add(w.slice(0,-2));
  if(w.endsWith('ly')&&w.length>4)out.add(w.slice(0,-2));
  return [...out];
}
export async function lookup(raw){
  const w=raw.toLowerCase().replace(/[’']/g,"'").replace(/^[^a-z]+|[^a-z']+$/g,'');
  if(!w)return null;
  if(!irregular)irregular=await fetch('dict/irregular.json').then(r=>r.json()).catch(()=>({}));
  for(const c of candidates(w)){
    const d=await letter(c[0]);const e=d[c];
    if(e)return {word:c,asked:raw,senses:e.map(([p,s])=>({pos:POS[p]||p,defs:s}))};
  }
  return {word:w,asked:raw,senses:[]};
}
/* fetch every letter so lookups work offline (the service worker keeps them) */
export async function downloadAll(onProgress){
  const L='abcdefghijklmnopqrstuvwxyz'.split('');let n=0;
  for(const c of L){await letter(c).catch(()=>{});onProgress?.(++n/L.length)}
}
