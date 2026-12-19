// Private sync between two devices (two separate browser profiles). The server is a small stand-in with the same rules as
// supabase/migrations/private_sync.sql and supabase/functions/sync, so these tests never touch the real one.
import {test,expect} from '@playwright/test';
import {createRequire} from 'node:module';import http from 'node:http';
test.describe.configure({timeout:120_000});
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
const JSZip=createRequire(import.meta.url)('../vendor/jszip.min.js');

async function epub(title='Test Voyage'){
  const z=new JSZip(),x='http://www.w3.org/1999/xhtml';
  z.file('mimetype','application/epub+zip');
  z.file('META-INF/container.xml','<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="c.opf"/></rootfiles></container>');
  const n=[0,1,2,3];
  z.file('c.opf',`<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>${title}</dc:title><dc:creator>A. Tester</dc:creator></metadata><manifest><item id="cov" href="cover.png" media-type="image/png" properties="cover-image"/>${n.map(i=>`<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${n.map(i=>`<itemref idref="c${i}"/>`).join('')}</spine></package>`);
  z.file('cover.png',PNG);
  for(const i of n)z.file(`c${i}.xhtml`,`<html xmlns="${x}"><body><h2>Chapter ${i+1}</h2>${[...Array(40)].map((_,k)=>`<p>Chapter ${i+1}, paragraph ${k+1}. ${'The ship went on over the quiet water. '.repeat(8)}</p>`).join('')}</body></html>`);
  return {name:title+'.epub',mimeType:'application/epub+zip',buffer:await z.generateAsync({type:'nodebuffer'})}}

async function server(){
  const s={code:null,rev:0,rows:new Map(),store:new Map(),calls:0,full:false};
  const reply=(r,b,status=200)=>r.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(b)});
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
  /* the file store is a real little web server: the Safari engine does not let a test see an uploaded file otherwise */
  const web=http.createServer(async(q,r)=>{const h={...cors,'access-control-allow-methods':'GET,PUT','access-control-allow-headers':'content-type,x-upsert'};
    if(q.method==='OPTIONS'){r.writeHead(204,h);return r.end()}
    if(q.method==='PUT'){const b=[];for await(const c of q)b.push(c);s.store.set(q.url,Buffer.concat(b));r.writeHead(200,h);return r.end('{}')}
    r.writeHead(s.store.has(q.url)?200:404,h);r.end(s.store.get(q.url))});
  await new Promise(r=>web.listen(0,'127.0.0.1',r));web.unref();const base='http://127.0.0.1:'+web.address().port;
  s.attach=async ctx=>{
    await ctx.route('**/functions/v1/sync',async r=>{const q=r.request();if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
      s.calls++;ctx.calls=(ctx.calls||0)+1;const p=q.postDataJSON();if(ctx.slow)await new Promise(r=>setTimeout(r,ctx.slow));
      if(p.action==='create'){if(s.code)return reply(r,{error:'already on'},409);s.code=p.code;return reply(r,{ok:true})}
      if(p.code!==s.code)return reply(r,{error:'That sync code isn’t right.'},403);
      const row=s.rows.get(p.key);
      if(p.action==='check')return reply(r,{ok:true});
      if(p.action==='sync'){for(const c of p.push){const cur=s.rows.get(c.key);if((cur?.rev||0)!==c.expect)continue;
          s.rows.set(c.key,{...(c.data.removed?{}:cur),key:c.key,rev:++s.rev,data:c.data})}
        return reply(r,{rows:[...s.rows.values()].filter(x=>x.rev>p.since).sort((a,b)=>a.rev-b.rev).map(x=>({key:x.key,rev:x.rev,data:x.data,file:!!x.file}))})}
      if(p.action==='upload'){if(s.full)return reply(r,{error:'The online copy is full, so new books stay on this device.',full:true},413);
        const path='/'+Math.random().toString(36).slice(2);return reply(r,{path,url:base+path})}
      if(p.action==='file'){if(row&&!row.file&&!row.data.removed){row.file=p.path;row.cover=p.cover;row.rev=++s.rev}return reply(r,{ok:true})}
      if(p.action==='download')return reply(r,{url:base+row.file,cover:row.cover})})};
  return s}

const expected=/^Failed to load resource|status of 4\d\d|WebGL/;
async function device(browser,info,srv){
  const ctx=await browser.newContext(info.project.use);await srv.attach(ctx);
  /* no 3D shelf and slow animations: this computer would draw it without a graphics card, so slowly that two devices at once starve each other */
  await ctx.addInitScript(()=>{window.requestAnimationFrame=f=>setTimeout(()=>f(performance.now()),120);const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return /webgl/.test(k)?null:g.call(this,k,...a)}});
  const page=await ctx.newPage(),errs=[];
  page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!expected.test(m.text()))errs.push(m.text())});
  await page.goto('/');await expect(page.getByRole('button',{name:/^Walden/})).toBeVisible({timeout:20_000});
  await page.waitForFunction(()=>window.__pl);
  return {ctx,page,errs,
    /* the unzipper is loaded on first use; the installed app has it in its offline cache, which tests switch off */
    offline:async()=>{await page.evaluate(async()=>(await import('/js/books.js')).needZip().then(()=>0));await ctx.setOffline(true)},
    sync:()=>page.evaluate(async()=>(await import('/js/sync.js')).syncNow()),
    books:()=>page.evaluate(async()=>(await (await import('/js/store.js')).Books.all()).map(({cover,...b})=>({...b,hasCover:!!cover}))),
    add:async f=>{await page.locator('#fileIn').setInputFiles(f);await expect(page.getByRole('button',{name:new RegExp('^'+f.name.replace('.epub',''))})).toBeVisible({timeout:20_000})},
    open:async(t='Test Voyage')=>{await page.evaluate(async t=>{const {Books}=await import('/js/store.js');const b=(await Books.all()).find(b=>b.title===t);await window.__pl.openBookById(b.id)},t);
      await expect(page.locator('#read article p').first()).toBeVisible({timeout:20_000});await page.waitForTimeout(600)},
    next:async(n=1)=>{for(let i=0;i<n;i++){await page.keyboard.press('ArrowRight');await page.waitForTimeout(450)}await page.waitForTimeout(500)},
    close:async()=>{await page.evaluate(async()=>{window.__pl.R.closeBook();document.querySelector('#read').hidden=true;document.querySelector('#lib').hidden=false;document.body.classList.remove('reading');await window.__pl.loadLib()})}}}
const settings=async p=>{await p.getByRole('button',{name:'Menu',exact:true}).click();await p.getByRole('navigation',{name:'Menu'}).getByRole('button',{name:/^Settings/}).click();await p.locator('[data-s=sync]').click()};
async function turnOn(d){await settings(d.page);await d.page.getByRole('button',{name:/this is my first device/}).click();
  await expect(d.page.locator('#syncState')).toHaveText('Up to date',{timeout:15_000});
  await d.page.getByRole('button',{name:'Show the code'}).click();const code=await d.page.locator('#syncShown').textContent();await d.page.reload();await d.page.waitForFunction(()=>window.__pl);return code}
async function join(d,code,says='Up to date'){await settings(d.page);await d.page.getByLabel('Sync code').fill(code);await d.page.getByRole('button',{name:'Join with this code'}).click();
  await expect(d.page.locator('#syncState')).toHaveText(says,{timeout:15_000});await d.page.reload();await d.page.waitForFunction(()=>window.__pl)}
const find=async(d,t='Test Voyage')=>(await d.books()).filter(b=>b.title===t);
const until=(d,other,fn,want)=>expect.poll(async()=>{await other?.sync();await d.sync();return fn()},{timeout:20_000,intervals:[300]}).toEqual(want);
const clean=(...ds)=>{for(const d of ds)expect(d.errs,'no errors in the console').toEqual([])};

test('a book added and read on one device opens at the same place on the other, also after reading offline',async({browser},info)=>{
  const srv=await server(),a=await device(browser,info,srv),b=await device(browser,info,srv);
  expect(srv.calls).toBe(0);   // nobody joined: nothing is sent
  const code=await turnOn(a);expect(code).toMatch(/^([a-z0-9]{5}-){5}[a-z0-9]{5}$/);
  await a.add(await epub());await a.open();await a.next(3);
  await a.page.evaluate(()=>window.__pl.R.toggleMark());await a.close();await a.sync();
  const placeA=(await find(a))[0].progress;expect(placeA.pct).toBeGreaterThan(0);
  await join(b,code);
  await until(b,a,async()=>(await find(b)).map(x=>[x.progress.ch,x.progress.pct,x.marks.length]),[[placeA.ch,placeA.pct,1]]);
  for(const d of [a,b])expect((await find(d))[0].hasCover).toBe(true);
  expect((await b.books()).length).toBe(4);   // 3 samples + 1, nothing doubled
  await b.open();expect(await b.page.evaluate(()=>window.__pl.R.position().pct)).toBeCloseTo(placeA.pct,3);
  // the second device reads on without internet, while the first one only opens the book and adds a bookmark
  await b.sync();await b.offline();const calls=b.ctx.calls;await b.next(4);await b.page.evaluate(()=>window.__pl.R.toggleMark());await b.close();await b.sync();
  expect(b.ctx.calls).toBe(calls);
  const placeB=(await find(b))[0].progress;expect(placeB.pct).toBeGreaterThan(placeA.pct);
  await a.open();await a.page.evaluate(async()=>{const {Books}=await import('/js/store.js');const k=window.__pl.R.currentBook();k.feed={likes:{'0.1':{t:'liked',at:5}},notes:{'0.2':[{t:'a note 😀',at:6}]}};await Books.put(k)});await a.close();await a.sync();
  await b.ctx.setOffline(false);
  const all=async d=>(await find(d)).map(x=>[x.progress.pct,x.marks.length,Object.keys(x.feed?.likes||{}).length,x.feed?.notes['0.2']?.[0].t]);
  await until(b,a,()=>all(b),[[placeB.pct,2,1,'a note 😀']]);
  await until(a,b,()=>all(a),[[placeB.pct,2,1,'a note 😀']]);
  // a bookmark deleted on one device goes away on the other and does not come back
  await a.page.evaluate(async()=>{const {Books}=await import('/js/store.js');const k=(await Books.all()).find(x=>x.title==='Test Voyage');await Books.patch(k.id,c=>({...c,marks:c.marks.slice(1)}))});
  await until(b,a,async()=>(await find(b))[0].marks.length,1);await b.sync();await a.sync();expect((await find(a))[0].marks.length).toBe(1);
  // nothing left to say: the two devices do not keep answering each other
  const rev=srv.rev;for(let i=0;i<3;i++){await a.sync();await b.sync()}expect(srv.rev).toBe(rev);
  clean(a,b)});

test('a book left open jumps to the place reached on the other device when you come back to it',async({browser},info)=>{
  const srv=await server(),a=await device(browser,info,srv),b=await device(browser,info,srv);
  const code=await turnOn(a);await a.add(await epub());await join(b,code);await until(b,a,async()=>(await find(b)).length,1);
  await a.open();await b.open();await b.next(4);await b.close();await b.sync();
  const pct=(await find(b))[0].progress.pct;
  await a.page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(()=>a.page.evaluate(()=>window.__pl.R.position().pct),{timeout:15_000}).toBeCloseTo(pct,3);
  await expect(a.page.locator('#toast')).toHaveText('Moved to where you left off on your other device');
  await a.close();await a.sync();await b.sync();expect((await find(b))[0].progress.pct).toBeCloseTo(pct,3);
  clean(a,b)});

test('on a slow connection the newer place still wins when the book is opened with the Read button',async({browser},info)=>{
  const srv=await server(),a=await device(browser,info,srv),b=await device(browser,info,srv);
  const code=await turnOn(a);await a.add(await epub());await join(b,code);await until(b,a,async()=>(await find(b)).length,1);
  await a.open();await a.next(5);await a.close();await a.sync();let pct=(await find(a))[0].progress.pct;
  await b.page.emulateMedia({reducedMotion:'no-preference'});
  for(const slow of [900,2500]){
    /* the old place again on this device, then the answer comes during the Read animation or after the book is open */
    await b.page.evaluate(async()=>{const {Books,KV}=await import('/js/store.js');const k=(await Books.all()).find(x=>x.title==='Test Voyage');
      await Books.patch(k.id,c=>({...c,progress:{ch:0,frac:0,pct:0},placeAt:0}),true);await KV.set('sync',null)});
    b.ctx.slow=slow;await b.page.reload();await b.page.waitForFunction(()=>window.__pl);await expect(b.page.locator('#mrOpen')).toHaveCount(0,{timeout:20_000});
    await b.page.getByRole('button',{name:/^Test Voyage/}).click();await b.page.locator('[data-read]').click();
    await expect.poll(()=>b.page.evaluate(()=>window.__pl.R.position()?.pct||0),{timeout:30_000}).toBeCloseTo(pct,3);
    await expect(b.page.locator('#read article p').first()).toBeVisible({timeout:20_000});await expect(b.page.locator('.mr-enter')).toHaveCount(0,{timeout:20_000});
    await b.next(1);await b.close();b.ctx.slow=0;await b.sync();
    const now=(await find(b))[0].progress.pct;expect(now).toBeGreaterThan(pct);expect(now-pct).toBeLessThan(.05);pct=now}   // one page on, not a chapter
  clean(a,b)});

test('two libraries that both hold the book become one, keeping the latest place',async({browser},info)=>{
  const srv=await server(),a=await device(browser,info,srv),b=await device(browser,info,srv),f=await epub();
  await a.add(f);await a.open();await a.next(2);await a.close();
  await b.add(f);await b.open();await b.next(5);await b.close();
  const pct=(await find(b))[0].progress.pct;
  await join(b,await turnOn(a));
  for(const [d,o] of [[a,b],[b,a]])await until(d,o,async()=>(await find(d)).map(x=>x.progress.pct),[pct]);
  clean(a,b)});

test('removing a book removes it everywhere; a book that only went missing is fetched again; later reading saves it',async({browser},info)=>{
  const srv=await server(),a=await device(browser,info,srv),b=await device(browser,info,srv);
  const code=await turnOn(a);await a.add(await epub());await a.add(await epub('Second Voyage'));await join(b,code);
  await until(b,a,async()=>(await b.books()).length,5);
  const remove=(d,t)=>d.page.evaluate(async t=>{const {Books}=await import('/js/store.js'),m=await import('/js/sync.js');const k=(await Books.all()).find(x=>x.title===t);await m.removing(k);await Books.del(k.id);if(k.sample){window.__pl.S.samplesGone=[k.id]}},t);
  await b.page.evaluate(async()=>{const {Books}=await import('/js/store.js');const k=(await Books.all()).find(x=>x.title==='Second Voyage');await Books.del(k.id)});   // no Remove tap: storage was cleared
  await until(b,a,async()=>(await b.books()).length,5);
  await remove(a,'Test Voyage');await remove(a,'Walden');
  await until(b,a,async()=>(await b.books()).map(x=>x.title).sort(),['Moby-Dick','Second Voyage','The Great Gatsby']);
  await b.page.reload();await b.page.waitForFunction(()=>window.__pl);expect((await find(b,'Walden')).length).toBe(0);   // the sample is not put back
  // removed on one device while the other, offline, reads it afterwards: it stays
  await b.offline();await remove(a,'Second Voyage');await a.sync();
  await b.open('Second Voyage');await b.next(2);await b.close();await b.ctx.setOffline(false);
  await until(a,b,async()=>(await find(a,'Second Voyage')).length,1);expect((await find(b,'Second Voyage')).length).toBe(1);
  // adding a removed book again works
  await a.add(await epub());await until(b,a,async()=>(await find(b)).length,1);
  clean(a,b)});

test('a wrong code is refused, and when the online copy is full the place still syncs',async({browser},info)=>{
  const srv=await server(),a=await device(browser,info,srv),b=await device(browser,info,srv),f=await epub();
  const code=await turnOn(a);
  await settings(b.page);await b.page.getByLabel('Sync code').fill('aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa');await b.page.getByRole('button',{name:'Join with this code'}).click();
  await expect(b.page.locator('#toast')).toHaveText('That sync code isn’t right.');expect(await b.page.evaluate(()=>window.__pl.S.syncCode)).toBeUndefined();
  await b.page.reload();await b.page.waitForFunction(()=>window.__pl);
  srv.full=true;await a.add(f);await b.add(f);await join(b,code,'The online copy is full, so new books stay on this device.');
  await a.open();await a.next(3);await a.close();const pct=(await find(a))[0].progress.pct;
  await until(b,a,async()=>(await find(b)).map(x=>x.progress.pct),[pct]);expect(srv.store.size).toBe(0);
  await settings(a.page);await expect(a.page.locator('#syncState')).toHaveText('The online copy is full, so new books stay on this device.');
  clean(a,b)});
