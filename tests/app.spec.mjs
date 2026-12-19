// m-reader click-through tests. Each test starts with an empty phone (fresh storage) and the 3 sample books.
import {test,expect} from '@playwright/test';

const errors=new WeakMap();
test.beforeEach(async({page})=>{
  const list=[];errors.set(page,list);
  page.on('pageerror',e=>list.push(e.message));
  page.on('console',m=>{if(m.type()==='error')list.push(m.text())});
});
test.afterEach(async({page})=>{expect(errors.get(page),'no errors in the console').toEqual([])});

async function openApp(page){
  await page.goto('/');
  await expect(page.getByRole('button',{name:/^The Great Gatsby/})).toBeVisible({timeout:20_000});
}
async function openBook(page,title='The Great Gatsby'){
  await openApp(page);
  await page.getByRole('button',{name:new RegExp('^'+title)}).click();
  await page.locator('[data-read]').click();
  await expect(page.locator('#read')).toBeVisible();
  await expect(page.locator('#read article p').first()).toBeVisible({timeout:20_000});
}
async function openMenu(page){
  await page.getByRole('button',{name:'Open the menu'}).click();
  await expect(page.getByRole('button',{name:'M-GRAM'})).toBeVisible();
}
async function openMgram(page){
  await openMenu(page);
  await page.getByRole('button',{name:'M-GRAM'}).click();
  await expect(page.locator('.mg .fpost').first()).toBeVisible({timeout:20_000});
  await expect.poll(()=>page.locator('.mg').evaluate(e=>getComputedStyle(e).opacity)).toBe('1');   // finished fading in
}

test('opening plays, then the library shows the 3 sample books',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/');
  await expect(page.locator('[aria-label="m-reader is opening"]')).toBeAttached();
  for(const t of ['The Great Gatsby','Moby-Dick','Walden'])
    await expect(page.getByRole('button',{name:new RegExp('^'+t)})).toBeVisible({timeout:20_000});
  await expect(page.getByRole('heading',{name:'m-reader'})).toBeVisible();
});

test('the library header never peeks through before the opening plays',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  // the moment before the app's code has run (like a slow phone start): block the code entirely
  await page.route('**/js/app.js',r=>r.abort());
  await page.goto('/');
  await page.waitForTimeout(500);
  const onTop=await page.evaluate(()=>{const h=document.querySelector('#lib h1')||document.querySelector('#lib [role=heading],#lib h2');const r=h.getBoundingClientRect();
    return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.id+'|'+getComputedStyle(document.getElementById('mrOpen')).backgroundColor});
  expect(onTop).toBe('mrOpen|rgb(24, 24, 24)');   // matte black, like the opening
  errors.get(page).length=0;   // the blocked file is reported as an error on purpose
});

test('the MENU label waits until the black has landed and the blob is opening',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>{window.__mrSlow=4});   // 4x slower, so the moments are easy to tell apart
  await page.goto('/');
  // wall-clock seconds between the label starting to show and the opening ending (the blob fully open)
  const gap=await page.evaluate(()=>new Promise(res=>{let lab=null;(function f(){const t=performance.now()/1000;
    if(lab==null&&parseFloat(document.body.style.getPropertyValue('--mr-lab'))>0)lab=t;
    if(!document.getElementById('mrOpen'))return res(lab==null?-1:t-lab);requestAnimationFrame(f)})()}));
  // the blob starts opening .7 s (x4) before the end: the label must not show before that
  expect(gap).toBeGreaterThan(0);
  expect(gap).toBeLessThan(.7*4);
});

test('the menu blob has Library, Sounds, Add books, Search, Settings, and Community shelf is in it',async({page})=>{
  await openApp(page);
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  for(const n of ['Library','Sounds','Add books','Search','Settings'])
    await expect(page.getByRole('navigation',{name:'Menu'}).getByRole('button',{name:new RegExp('^'+n)})).toBeVisible();
  await expect(page.getByRole('button',{name:/^Settings community/})).toBeVisible();
  await page.getByRole('navigation',{name:'Menu'}).getByRole('button',{name:/^Library/}).click();
  await expect(page.getByText(/Community shelf/).first()).toBeVisible();
});

test('Library and Settings unroll as a black page, and so does the Community shelf opened from them',async({page})=>{
  await openApp(page);
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  const nav=page.getByRole('navigation',{name:'Menu'}),bg=id=>page.locator(id).evaluate(e=>getComputedStyle(e).backgroundColor);
  await nav.getByRole('button',{name:/^Library/}).click();
  await expect(page.locator('#mrShelfSheet')).toBeVisible();
  expect(await bg('#mrShelfSheet')).toBe('rgb(17, 17, 17)');
  await page.locator('#mrShelfSheet [data-mf=reading]').click();
  await expect(page.locator('#mrShelfSheet [data-mf=reading]')).toHaveAttribute('aria-pressed','true');
  await nav.getByRole('button',{name:/^Library/}).click();   // the title goes back to the menu
  await expect(page.locator('#mrShelfSheet')).toBeHidden();
  await expect(nav.getByRole('button',{name:/^Sounds/})).toBeVisible();
  await nav.getByRole('button',{name:/^Settings/}).click();
  await expect(page.locator('#libSheet')).toBeVisible();
  await expect(page.getByText('Make a backup')).toBeVisible();
  await page.locator('#libBody [data-s=comm]').click();
  await expect(page.locator('#commSheet')).toBeVisible();
  expect(await bg('#commSheet')).toBe('rgb(17, 17, 17)');
  await page.getByRole('button',{name:/^CLOSE/}).click();
  await expect(page.locator('#commSheet')).toBeHidden();
  await expect(page.locator('body')).not.toHaveClass(/bopen|mr-blinding/);
});

test('LIBRARY pill: the page drains into the menu button and the library comes back',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await openBook(page);
  await openMenu(page);
  await page.getByRole('button',{name:'← LIBRARY'}).click();
  await expect(page.locator('canvas.mr-leave')).toHaveCount(1);
  await expect(page.locator('#lib')).toBeVisible();
  await expect(page.locator('canvas.mr-leave')).toHaveCount(0,{timeout:10_000});
  await expect(page.locator('body')).not.toHaveClass(/mr-leaving|reading/);
  await expect(page.getByRole('button',{name:/^The Great Gatsby/})).toBeVisible();
});

test('picking a book shows its Leader Card, Read opens it with no bottom progress bar',async({page})=>{
  await openBook(page);
  await expect(page.locator('#read')).not.toContainText('Leader');
  await expect(page.getByText(/top margin for the menu/i),'no menu hint when a book opens').toHaveCount(0);
  const bottomBar=await page.evaluate(()=>[...document.querySelectorAll('#read *')].some(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);
    return r.width>200&&r.height<=4&&r.top>innerHeight-40&&s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>0}));
  expect(bottomBar,'no progress line at the bottom of the page').toBe(false);
});

test('top margin opens the Ink Card; the page is not dimmed; Contents, Sound and Aa open',async({page})=>{
  await openBook(page);
  const before=await page.locator('#read article').evaluate(e=>getComputedStyle(e).opacity);
  await openMenu(page);
  await expect(page.getByRole('button',{name:'← LIBRARY'})).toBeVisible();
  for(const n of ['READER','M-GRAM','CONTENTS','SOUND','MARK','AA'])
    await expect(page.getByRole('button',{name:n,exact:true})).toBeVisible();
  expect(await page.locator('#read article').evaluate(e=>getComputedStyle(e).opacity)).toBe(before);
  await page.getByRole('button',{name:'CONTENTS',exact:true}).click();
  await expect(page.getByText(/Contents$/).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await openMenu(page);
  await page.getByRole('button',{name:'SOUND',exact:true}).click();
  await expect(page.getByRole('button',{name:/^Rain:/})).toBeVisible();
  await page.keyboard.press('Escape');
  await openMenu(page);
  await page.getByRole('button',{name:'AA',exact:true}).click();
  await expect(page.getByText('Reading recipes')).toBeVisible();
  await page.getByRole('button',{name:'Larger text'}).click();
});

test('Home Screen app: the book info sits below the blurry band under the clock',async({page})=>{
  await openBook(page);
  const y=()=>page.locator('#hd').evaluate(e=>e.getBoundingClientRect().top);
  const before=await y();
  await page.evaluate(()=>document.documentElement.classList.add('ios-pwa'));   // what an installed iPhone app sets
  expect(await y()-before).toBe(24);
});

test('after a pinch whose finger-lift got lost, taps turn pages again',async({page})=>{
  await openBook(page);
  await page.waitForTimeout(2000);   // the book-opening animation finishes
  const pg=()=>page.evaluate(()=>{const i=window.__pl.R.info();return JSON.stringify([i.ch,i.cur])});
  const before=await pg();
  // two fingers go down on the page and spread; on iPhone the lift can go to text the re-layout removed, so #read never hears it
  await page.evaluate(()=>{const el=document.querySelector('#view')||document.querySelector('#panel'),r=el.getBoundingClientRect(),y=r.top+r.height/2;
    const f=(t,id,x,p)=>el.dispatchEvent(new PointerEvent(t,{pointerId:id,clientX:x,clientY:y,bubbles:true,pointerType:'touch',isPrimary:p}));
    f('pointerdown',11,150,true);f('pointerdown',12,240,false);f('pointermove',12,300,false)});
  await page.waitForTimeout(2000);   // the pages re-lay out at the new size
  await page.mouse.click(370,500);   // right edge: next page
  await expect.poll(pg).not.toBe(before);
});

test('LIBRARY pill goes back to the library',async({page})=>{
  await openBook(page);
  await openMenu(page);
  await page.getByRole('button',{name:'← LIBRARY'}).click();
  await expect(page.locator('#lib')).toBeVisible();
  await expect(page.locator('#read')).toBeHidden();
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(242, 240, 234)');
});

test('m-gram: posts fit their squares, a like is kept, Liked page and back pill work',async({page})=>{
  await openBook(page);
  await openMgram(page);
  const over=await page.locator('.mg .fp-s').evaluateAll(s=>s.filter(x=>x.firstElementChild&&x.firstElementChild.offsetHeight>x.clientHeight+1).length);
  expect(over,'no slide text spills out of its square').toBe(0);
  // like the 3rd post
  const post=page.locator('.mg .fpost').nth(2);
  await post.scrollIntoViewIfNeeded();
  await post.getByRole('button',{name:'Like'}).click();
  await expect(post.getByRole('button',{name:'Like'})).toHaveAttribute('aria-pressed','true');
  // Liked page shows it, and it sits above the feed
  await page.getByRole('button',{name:'Liked posts'}).click();
  await page.waitForTimeout(600);   // the Liked page slides in
  const top=await page.evaluate(()=>{const e=document.elementFromPoint(innerWidth/2,innerHeight/2);return !!e?.closest('.lkv,[class*=lk]')&&!e.closest('.fpost')});
  expect(top,'Liked page is on top of the feed').toBe(true);
  await page.getByRole('button',{name:'Back to the feed'}).click();
  // back to the page, then reopen: the like survived
  await page.getByRole('button',{name:'Back to the page'}).click();
  await expect(page.locator('#read article p').first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button',{name:/^The Great Gatsby/})).toBeVisible({timeout:20_000});
  const likes=await page.evaluate(async()=>{const {Books}=await import('/js/store.js');const b=(await Books.all()).find(x=>/Gatsby/.test(x.title));return Object.keys(b.feed?.likes||{}).length});
  expect(likes).toBe(1);
});

test('m-gram night mode changes m-gram only',async({page})=>{
  await openBook(page);
  const theme=await page.evaluate(()=>document.body.dataset.t);
  await openMgram(page);
  await page.getByRole('button',{name:'m-gram',exact:true}).click();
  await page.getByRole('switch').click();
  // on iPhone the strip behind the clock shows the page's base colour: it must be m-gram's black, not the book's paper
  const base=()=>page.evaluate(()=>[getComputedStyle(document.documentElement).backgroundColor,getComputedStyle(document.body).backgroundColor]);
  expect(await base()).toEqual(['rgb(0, 0, 0)','rgb(0, 0, 0)']);
  await page.getByRole('button',{name:'Back to the page'}).click();
  expect(await page.evaluate(()=>document.body.dataset.t)).toBe(theme);
});

test('m-gram: a phone that crashed while m-gram opened gets m-gram without the transition',async({page})=>{
  await openApp(page);
  await page.evaluate(()=>localStorage.setItem('mgOpening','1'));   // as if the page died mid-opening
  await page.reload();
  await expect(page.getByRole('button',{name:/^The Great Gatsby/})).toBeVisible({timeout:20_000});
  expect(await page.evaluate(()=>[localStorage.getItem('mgNoAnim'),localStorage.getItem('mgOpening')])).toEqual(['1',null]);
  await page.getByRole('button',{name:/^The Great Gatsby/}).click();
  await page.locator('[data-read]').click();
  await expect(page.locator('#read article p').first()).toBeVisible({timeout:20_000});
  await openMgram(page);
  expect(await page.evaluate(()=>(window.mgAnims||[]).length),'no transition played').toBe(0);
  await page.getByRole('button',{name:'Back to the page'}).click();
  await expect(page.locator('#read article p').first()).toBeVisible();
});

test('covers: a book with its own cover keeps its colours, one without gets a print',async({page})=>{
  await openApp(page);
  const px=await page.evaluate(async()=>{const {coverFor}=await import('/js/covers.js');
    const c=document.createElement('canvas');c.width=300;c.height=450;const g=c.getContext('2d');g.fillStyle='#1e6fd9';g.fillRect(0,0,300,450);
    const blob=await new Promise(r=>c.toBlob(r,'image/png'));
    const read=async u=>{const im=new Image();im.src=u;await im.decode();const k=document.createElement('canvas');k.width=im.width;k.height=im.height;const q=k.getContext('2d');q.drawImage(im,0,0);return [...q.getImageData(im.width/2,im.height/2,1,1).data]};
    return {own:await read(await coverFor({id:'t1',title:'Own',cover:blob})),gen:await read(await coverFor({id:'t2',title:'No cover'}))}});
  expect(Math.abs(px.own[2]-217)).toBeLessThan(10);   // still blue
  expect(px.gen[2]).toBeLessThan(200);                  // printed inks, not that blue
});

test('library night mode: DAY · NIGHT turns the page warm dark grey and is remembered',async({page})=>{
  await openApp(page);
  await page.click('#mrTog');
  await expect(page.locator('html')).toHaveClass(/mr-night/);
  await expect(page.locator('#mrTog')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>getComputedStyle(document.querySelector('#lib')).backgroundColor)).toBe('rgb(42, 42, 41)');
  await page.reload();await openApp(page);
  await expect(page.locator('html')).toHaveClass(/mr-night/);
  await page.click('#mrTog');
  await expect(page.locator('html')).not.toHaveClass(/mr-night/);
});

test('night mode: opening a book keeps the Safari bar dark until the page arrives',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await openApp(page);
  await page.click('#mrTog');
  await expect(page.locator('html')).toHaveClass(/mr-night/);
  await page.waitForTimeout(1200);   // the night switch has finished
  await page.getByRole('button',{name:/^The Great Gatsby/}).click();
  // watch the bar colour every frame, and when the reader is swapped in under the cover
  await page.evaluate(()=>{const m=document.querySelector('meta[name=theme-color]'),log=window.barLog=[];let sw=0;
    (function f(){const t=performance.now();if(!sw&&document.body.classList.contains('reading'))sw=t;log.push({t,c:m.content,sw,bg:getComputedStyle(document.body).backgroundColor});if(!document.querySelector('canvas.mr-enter')&&sw)return;requestAnimationFrame(f)})()});
  await page.locator('[data-read]').click();
  await expect(page.locator('#read article p').first()).toBeVisible({timeout:20_000});
  await expect(page.locator('canvas.mr-enter')).toHaveCount(0,{timeout:10_000});
  const {early,last,lib}=await page.evaluate(()=>{const L=window.barLog,lib='#2a2a29',sw=L.find(x=>x.sw)?.sw;
    const first=L.find(x=>x.c!==lib);return {lib,last:L.at(-1).c,early:first?first.t-sw:null}});
  expect(early,'bar keeps the library colour for a while after the reader is swapped in').toBeGreaterThan(300);
  expect(last).not.toBe(lib);   // and ends on the book's colour
  expect(await page.evaluate(()=>document.body.style.background)).toBe('');
});

test('press and hold a book: the Annotated page lists its actions and CLOSE brings the library back',async({page})=>{
  await openApp(page);
  const bk=page.getByRole('button',{name:/^Walden/}),r=await bk.boundingBox();
  await page.mouse.move(r.x+r.width/2,r.y+60);await page.mouse.down();await page.waitForTimeout(700);await page.mouse.up();
  const sh=page.locator('#bookSheet');
  await expect(sh).toHaveClass(/open/);
  await expect(sh.locator('h2')).toHaveText('Walden');
  for(const t of ['Open','Mark finished','Save file','Remove'])await expect(sh.getByRole('button',{name:new RegExp('^'+t)})).toBeVisible();
  expect(await sh.locator('.hl path:not(.br)').count()).toBe(await sh.locator('.hacts button,.hdel').count());
  await sh.getByRole('button',{name:/^Remove/}).click();
  await expect(sh.locator('.hdel b')).toHaveText('Tap again');
  await sh.locator('.hx').click();
  await expect(sh).not.toHaveClass(/open/);
  await expect(page.getByRole('button',{name:/^Walden/})).toBeVisible();
});

test('Automatic format: two pages in a wide window, one in a narrow one or on a phone held sideways; a picked format wins',async({page})=>{
  test.slow();   // many window sizes: more than a minute on a busy computer
  const cols=()=>page.evaluate(()=>{const v=document.querySelector('#view').clientWidth,c=parseFloat(document.documentElement.style.getPropertyValue('--colw'));return Math.round(v/c)});
  const firstWord=()=>page.evaluate(()=>{const v=document.querySelector('#view').getBoundingClientRect(),w=document.createTreeWalker(document.querySelector('#flow'),NodeFilter.SHOW_TEXT);let n=0,t;
    while(t=w.nextNode()){for(let i=0;i<t.length;i+=5){const r=document.createRange();r.setStart(t,i);r.setEnd(t,i+1);const b=r.getClientRects()[0];if(b&&b.width&&b.left>=v.left-1&&b.top>=v.top-1)return n+i}n+=t.length}return -1});
  // settings saved by an older version, where One page was simply the default
  await page.addInitScript(()=>{if(!localStorage.getItem('paperlight'))localStorage.setItem('paperlight',JSON.stringify({layout:'single',czTheme:1,theme:'cozy'}))});
  await openBook(page);
  await expect.poll(cols).toBe(1);
  await page.setViewportSize({width:932,height:430});
  await expect.poll(()=>page.evaluate(()=>{const v=document.querySelector('#view').clientWidth;return innerWidth===932&&v>600&&parseFloat(document.querySelector('#flow').style.width)===v})).toBe(true);expect(await cols()).toBe(1);   // once the new width is laid out
  await page.setViewportSize({width:720,height:780});await page.waitForTimeout(500);
  for(let i=0;i<5;i++){await page.keyboard.press('ArrowRight');await page.waitForTimeout(400)}
  const before=await firstWord();
  await page.setViewportSize({width:1536,height:780});
  await expect.poll(cols).toBe(2);
  for(let i=0;i<3;i++){   // maximise and restore again and again: the place must not wander off
    await page.setViewportSize({width:720,height:780});await expect.poll(cols).toBe(1);await page.waitForTimeout(400);
    await page.setViewportSize({width:1536,height:780});await expect.poll(cols).toBe(2);await page.waitForTimeout(400)}
  await page.setViewportSize({width:720,height:780});await expect.poll(cols).toBe(1);await page.waitForTimeout(400);
  const after=await firstWord();
  expect(after).toBe(before);   // the very same page
  await page.evaluate(async()=>{const {S,save}=await import('/js/look.js');S.layout='single';save()});
  await page.reload();
  await page.setViewportSize({width:1536,height:780});
  await page.getByRole('button',{name:/^The Great Gatsby/}).click();
  await page.locator('[data-read]').click();
  await expect(page.locator('#read article p').first()).toBeVisible({timeout:20_000});
  await expect.poll(cols).toBe(1);
});

test('in a low, wide computer window the menu words can all be clicked',async({page})=>{
  await page.setViewportSize({width:1536,height:780});
  await openApp(page);
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  await page.getByRole('navigation',{name:'Menu'}).getByRole('button',{name:/^Settings/}).click();   // the close button used to cover it
  await expect(page.locator('[data-s=sync]')).toBeVisible();
});
