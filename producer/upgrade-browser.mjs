// Runs both popup implementations against one synthetic local store. No user profile or login.
import {chromium} from 'playwright-core';
import {execFileSync} from 'node:child_process';
import {readFile,rm,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const file='backup/GamePulse_Store_2.3.1.zip';
assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),'59339d23a6c2a2a032cb78d3af854f4925cb54125f853ac8291afeb7dbc82625');
const dir=await mkdtemp(join(tmpdir(),'gp-old-'));
const b=await chromium.launch({executablePath:process.env.GAMEPULSE_CHROMIUM,headless:true,args:['--disable-gpu']});
try{
 execFileSync(process.platform==='win32'?'python':'python3',['-m','zipfile','-e',file,dir]);
 const page=await b.newPage({viewport:{width:615,height:598},timezoneId:'Asia/Seoul'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
 await page.clock.setFixedTime(new Date('2026-12-15T12:00:00+09:00'));
 const origin='https://test.invalid/';
 let root=dir;
 await page.route('**/*',async r=>{
  if(!r.request().url().startsWith(origin))return r.abort();
  const f=new URL(r.request().url()).pathname.slice(1);
  if(!/^(?:popup\.html|[\w-]+\.css|src\/[\w-]+\.js|assets\/[\w-]+\.(?:ttf|png))$/.test(f))return r.abort();
  return r.fulfill({path:join(root,f)});
 });
 await page.addInitScript(()=>{
  const get=()=>JSON.parse(localStorage.getItem('fixture')||'{}');
  const set=async patch=>localStorage.setItem('fixture',JSON.stringify({...get(),...patch}));
  window.chrome=window.chrome||{};
  Object.assign(window.chrome,{runtime:{getManifest:()=>({version:'2.4.0'}),sendMessage:async m=>{
   if(m.action==='prefs')await set({'pulse.settings':{...get()['pulse.settings'],...m.patch}});
   if(m.action==='code') {
    const model=await import('/src/model.js');
    const state=get()[model.STORE];model.setCodeUsed(state,{id:m.id},m.code,m.op!=='undo');await set({[model.STORE]:state});
   }
   return {ok:true,labels:{}};
  }},storage:{local:{get:async()=>get(),set},onChanged:{addListener(){}}}});
 });
 await page.goto(origin+'popup.html');
 await page.evaluate(async()=>{
  const m=await import('/src/model.js');
  const a=m.emptyState();const now=Date.now();
  m.applyResults(a,[{key:'feed/genshin',data:{codes:[{code:'TESTKEEP'},{code:'TESTOPEN'}],expired:[]}}],now);
  m.setCodeUsed(a,{id:'genshin'},'TESTKEEP',true);
  const pref=m.preferences({lang:'ja',theme:'light',hidden:['planet','silver'],order:['wuwa','genshin','hi3']});
  await chrome.storage.local.set({[m.STORE]:a,[m.PREFS]:pref,[m.CHECKS]:{genshin:{enabled:true,status:'done',day:'2026-12-15',token:'fixture'}}});
 });
 await page.reload();
 await page.click('#index .jump[data-game="genshin"]');
 await page.waitForTimeout(200);
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.fixture));
 const before=await read();assert.equal(before['pulse.view'].id,'genshin');
 root='extension';
 await page.reload();
 await page.waitForSelector('#index .jump[data-game="genshin"][aria-current="true"]');
 assert.equal(await page.getAttribute('html','lang'),'ja');
 assert.equal(await page.getAttribute('html','data-theme'),'light');
 assert.equal(await page.isVisible('#arca'),false);
 const ids=await page.locator('#index .jump').evaluateAll(arr=>arr.map(x=>x.dataset.game));
 assert.deepEqual(ids,before['pulse.settings'].order.filter(x=>!['silver','planet'].includes(x)));
 assert.equal(await page.locator('#game-genshin .used-tag').count(),1);
 await page.click('#gear');
 assert.match(await page.innerText('#account-genshin'),/連携解除/);
 const after=await read();
 for(const k of ['pulse.settings','pulse.checks','gamepulse.v1'])assert.deepEqual(after[k],before[k]);
 assert.deepEqual(errors,[]);console.log('2.3.1 popup -> RC3 popup: order, hidden, used, linked flag, theme, language, active view OK. Mock browser storage and worker. No real login.');
}finally{await b.close();await rm(dir,{recursive:true,force:true})}
