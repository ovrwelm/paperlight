/* Wikipedia intro summaries for a phrase picked in the book.
   Tries the exact title first (Wikipedia follows redirects), then falls back to a search
   when there is no page or the page is a disambiguation list. Results are kept for the session. */
const REST='https://en.wikipedia.org/api/rest_v1/page/summary/';
const SEARCH='https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=5&srprop=&srsearch=';
const cache=new Map();

export function cleanPhrase(s){
  return s.replace(/\s+/g,' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'').replace(/[’']s$/u,'').trim();
}
async function summary(title){
  const r=await fetch(REST+encodeURIComponent(title.replace(/ /g,'_'))+'?redirect=true');
  if(!r.ok)return null;return r.json();
}
async function search(q){
  const r=await fetch(SEARCH+encodeURIComponent(q));if(!r.ok)return [];
  const j=await r.json();return (j.query?.search||[]).map(x=>x.title);
}
function shape(s,others){
  return {title:s.title,desc:s.description||'',extract:s.extract||'',thumb:s.thumbnail?.source||'',
    url:s.content_urls?.mobile?.page||`https://en.m.wikipedia.org/wiki/${encodeURIComponent(s.title)}`,others};
}
/* resolves to {title,desc,extract,thumb,url,others} or {others} when nothing fits; throws when offline */
export async function wiki(phrase){
  const q=cleanPhrase(phrase);if(!q)return {others:[]};
  if(cache.has(q))return cache.get(q);
  const job=(async()=>{
    const bare=q.replace(/^(the|a|an)\s+/i,'');
    let s=await summary(bare);
    if(s&&s.type!=='disambiguation'&&s.extract)return shape(s,[]);
    const hits=(await search(q)).filter(t=>t!==s?.title);
    for(const t of hits.slice(0,2)){const s2=await summary(t);if(s2&&s2.type!=='disambiguation'&&s2.extract)return shape(s2,hits.filter(h=>h!==t).slice(0,3))}
    return {others:hits.slice(0,4)};
  })();
  cache.set(q,job);job.catch(()=>cache.delete(q));
  return job;
}
