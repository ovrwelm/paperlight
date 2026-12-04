/* Community shelf: EPUBs shared between friends who know the shelf's invite code.
   Files live in Supabase Storage. The page never holds database rights: every request goes through
   the "shelf" edge function, which checks the invite code first. Books you add are copied onto this
   phone, so they keep working offline like any other book. */

const FN='https://gaqnznymryliihbfqspr.supabase.co/functions/v1/shelf';
const KEY='sb_publishable_qKjqsp5k_P6GHcRfa_d3Cg_Vb4UfPb_';

let X; /* helpers handed over by app.js */
export function initCommunity(ctx){X=ctx}

/* this phone's id on the shelf (S.device is taken: it holds the e-reader model for the reading look) */
function device(){if(!X.S.shelfDevice||X.S.shelfDevice.length<8){X.S.shelfDevice=crypto.randomUUID?crypto.randomUUID():X.uid()+X.uid()+X.uid();X.save()}return X.S.shelfDevice}
async function call(action,body={},code=X.S.shelfCode){
  let r;try{r=await fetch(FN,{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY},body:JSON.stringify({action,code,device:device(),...body})})}
  catch(e){throw new Error('No connection. The community shelf needs internet.')}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'The shelf had a problem.');return j;
}
const mb=n=>(n/1048576).toFixed(n<1048576*10?1:0)+' MB';
const when=t=>{const d=Math.floor((Date.now()-new Date(t))/864e5);return d<1?'today':d<2?'yesterday':d<30?d+' days ago':new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'})};

export async function openCommunity(){
  const body=X.$('#commBody');
  if(!X.S.shelfCode){
    body.innerHTML=`<h2 class="sh">Community shelf</h2>
      <p class="note" style="margin-top:4px">A shared shelf for you and your friends. Anyone with the invite code can add EPUBs to it and copy books from it onto their own phone.</p>
      <form id="commJoin" class="btns" autocomplete="off"><input class="field" id="commCode" placeholder="Invite code" autocapitalize="none" spellcheck="false" style="text-align:left;font-size:18px">
      <button class="sbtn dark" type="submit">Join the shelf</button></form>
      <p class="note">Only share books you’re allowed to share: your own writing, public-domain books, or files the author gave away.</p>`;
    X.openSheet('commSheet');
    X.$('#commJoin').onsubmit=async e=>{e.preventDefault();const code=X.$('#commCode').value.trim().toLowerCase();if(!code)return;
      const btn=e.target.querySelector('button');btn.textContent='Checking…';
      try{await call('check',{},code);X.S.shelfCode=code;X.save();openCommunity()}catch(err){btn.textContent='Join the shelf';X.toast(err.message,3600)}};
    return;
  }
  body.innerHTML=`<h2 class="sh">Community shelf</h2><p class="note" style="margin-top:4px">Loading the shelf…</p>`;
  if(!X.$('#commSheet').classList.contains('open'))X.openSheet('commSheet');
  let list;try{list=(await call('list')).books}catch(err){
    body.innerHTML=`<h2 class="sh">Community shelf</h2><p class="note">${X.esc(err.message)}</p>
      <div class="btns two"><button class="sbtn dark" data-c="retry">Try again</button><button class="sbtn" data-c="leave">Use a different code</button></div>`;
    body.onclick=e=>{const c=e.target.closest('[data-c]')?.dataset.c;if(c==='retry')openCommunity();if(c==='leave'){delete X.S.shelfCode;X.save();openCommunity()}};return}
  const have=X.S.commAdded||{};
  body.innerHTML=`<h2 class="sh">Community shelf</h2>
    <p class="note" style="margin-top:4px">${list.length} book${list.length===1?'':'s'} shared. Tap Add to copy one onto this phone.</p>
    <div class="btns"><button class="sbtn dark" data-c="share">Share one of my EPUBs</button></div>
    <div class="comm">${list.map(b=>`<div class="crow" data-id="${b.id}">
      <div class="ccv">${b.cover?`<img src="${X.esc(b.cover)}" alt="" loading="lazy">`:`<img data-gen="${b.id}" alt="">`}</div>
      <div class="cmeta"><b>${X.esc(b.title)}</b><span>${X.esc(b.author||'Unknown author')}</span>
        <small>${b.added_by?'shared by '+X.esc(b.added_by)+', ':''}${when(b.created_at)}, ${mb(b.size)}</small></div>
      <div class="cact">${have[b.id]?'<span class="got">On your shelf</span>':`<button class="sbtn dark" data-c="add">Add</button>`}${b.mine?'<button class="sbtn" data-c="remove">Take down</button>':''}</div></div>`).join('')||'<p class="note">Nothing here yet. Be the first to share a book.</p>'}</div>
    <div class="btns"><button class="sbtn" data-c="leave">Leave this shelf</button></div>`;
  /* books without cover art get a printed one, same as the home shelf */
  for(const img of body.querySelectorAll('img[data-gen]')){const b=list.find(x=>x.id===img.dataset.gen);X.coverFor({id:'c-'+b.id,title:b.title,author:b.author}).then(u=>img.src=u)}
  body.onclick=async e=>{const c=e.target.closest('[data-c]')?.dataset.c;if(!c)return;const id=e.target.closest('[data-id]')?.dataset.id;const btn=e.target.closest('button');
    if(c==='share')return pickToShare();
    if(c==='leave'){if(btn.dataset.sure){delete X.S.shelfCode;X.save();X.closeSheets();X.toast('You left the community shelf.')}else{btn.dataset.sure=1;btn.textContent='Tap again to leave'}return}
    if(c==='add'){const b=list.find(x=>x.id===id);btn.textContent='Copying…';btn.disabled=true;
      try{const {url}=await call('download',{id});const r=await fetch(url);if(!r.ok)throw new Error('Download failed');const blob=await r.blob();
        const newId=await X.importFile(new File([blob],b.title+'.epub',{type:'application/epub+zip'}));
        X.S.commAdded={...(X.S.commAdded||{}),[id]:newId||true};X.save();X.loadLib();btn.outerHTML='<span class="got">On your shelf</span>'}
      catch(err){btn.textContent='Add';btn.disabled=false;X.toast(err.message,3600)}}
    if(c==='remove'){if(!btn.dataset.sure){btn.dataset.sure=1;btn.textContent='Tap again';return}
      try{await call('remove',{id});openCommunity()}catch(err){X.toast(err.message,3600)}}
  };
}

async function pickToShare(){
  const books=(await X.Books.all()).filter(b=>b.kind==='epub'&&!b.hiddenCopy);
  const body=X.$('#commBody');
  body.innerHTML=`<h2 class="sh">Share an EPUB</h2>
    <p class="note" style="margin-top:4px">Pick a book to put on the community shelf. Your copy stays on your phone. Only share books you’re allowed to share.</p>
    <div class="comm">${books.map(b=>`<button class="crow pick" data-id="${b.id}"><div class="cmeta"><b>${X.esc(b.title)}</b><span>${X.esc(b.author||'')}</span></div></button>`).join('')||'<p class="note">You have no EPUB books yet. Converted PDFs can be saved as EPUB first from their book menu.</p>'}</div>
    <div class="btns"><button class="sbtn" data-back>Back to the shelf</button></div>`;
  body.onclick=async e=>{if(e.target.closest('[data-back]'))return openCommunity();const p=e.target.closest('.pick');if(!p)return;
    const b=books.find(x=>x.id===p.dataset.id);await shareBook(b)};
}

export async function shareBook(b){
  if(!X.S.shelfCode){X.toast('Join a community shelf first.');return openCommunity()}
  const file=await X.Files.get(b.id);if(!file)return X.toast('The original file for this book is missing.');
  X.toast(`Sharing “${b.title}”…`,6000);
  try{
    const r=await call('upload',{title:b.title,author:b.author||'',by:X.S.name||'',size:file.size,cover:!!b.cover});
    const put=(url,blob,type)=>fetch(url,{method:'PUT',headers:{'Content-Type':type,'x-upsert':'false'},body:blob}).then(x=>{if(!x.ok)throw new Error('Upload failed ('+x.status+')')});
    await put(r.upload,file,'application/epub+zip');
    if(r.coverUpload&&b.cover)await put(r.coverUpload,b.cover,b.cover.type||'image/jpeg').catch(()=>{});
    await call('done',{id:r.id});
    X.toast(`“${b.title}” is on the community shelf.`,3200);
    if(X.$('#commSheet').classList.contains('open'))openCommunity();
  }catch(err){X.toast(err.message,4200)}
}
