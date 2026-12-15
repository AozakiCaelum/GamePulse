import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {localServer} from '../tools/serve.mjs';
import {pull,toResults} from '../extension/src/public-data.js';
import {applyResults,emptyState} from '../extension/src/model.js';
const server=localServer({extension:true});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({executablePath:process.env.GAMEPULSE_CHROMIUM,headless:true,args:['--disable-gpu']});
const errors=[],out=process.env.GAMEPULSE_SCREENSHOTS;
const now=Date.parse('2026-12-15T12:00:00+09:00');
try{
 const feed=await pull(origin+'public/');
 for(const width of [360,390,768,1280,615]){
  const ext=width===615,saver=width===360;
  const ctx=await browser.newContext({viewport:{width,height:ext?598:840},isMobile:width<500,hasTouch:width<500,
   locale:'ko-KR',timezoneId:'Asia/Seoul',permissions:['clipboard-read','clipboard-write']});
  const page=await ctx.newPage();
  await page.clock.setFixedTime(new Date(now));
  page.setDefaultTimeout(4500);
  const calls=[],images=[];let breakImages=false;
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await page.route('**/*',async r=>{
   const u=r.request().url();
   if(!u.startsWith(origin)){
    images.push(u);
    const map=JSON.parse(process.env.GAMEPULSE_TEST_IMAGES||'{}');
    if(!breakImages && map[u])return r.fulfill({path:map[u],contentType:u.endsWith('png')?'image/png':'image/jpeg'});
    return r.abort();
   }
   if(u.includes('/public/'))calls.push(u);
   await r.continue();
  });
  if(saver)await page.addInitScript(()=>localStorage.setItem('gamepulse.web.v1.prefs',JSON.stringify({saver:true,active:'silver'})));
  if(ext){
   const snapshot=applyResults(emptyState(),toResults(feed),now);
   snapshot.publicData={feed};
   await page.addInitScript(state=>{
    const store={'gamepulse.v1':state,'pulse.settings':{lang:'ko'},'pulse.view':{id:'wuwa',codeScroll:0}};
    window.chrome=window.chrome||{};
    Object.assign(window.chrome,{runtime:{getManifest:()=>({version:'2.4.0'}),sendMessage:async m=>({ok:true})},
      storage:{local:{get:async()=>store,set:async s=>Object.assign(store,s)},onChanged:{addListener:()=>{}}}});
   },snapshot);
   await page.goto(origin+'extension/popup.html');
   await page.waitForSelector('#index .jump[data-game="wuwa"][aria-current="true"]');
   await page.locator('#index .jump').last().click();
   await page.waitForTimeout(270);
   const diff=await page.evaluate(()=>document.querySelector('#game-silver').getBoundingClientRect().top-document.querySelector('#games').getBoundingClientRect().top);
   assert.ok(Math.abs(diff-9)<2,'last card top '+diff);
   assert.match(await page.locator('#game-silver').innerText(),/신데렐라/);
   assert.match(await page.innerText('#game-silver'),/설정 → 계정 → 리딤코드/);
   await page.locator('#game-silver button.code').filter({hasText:'SILVERPALACE1214'}).click();
   assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'SILVERPALACE1214');
   assert.equal(ctx.pages().length,1);
   assert.ok(await page.isVisible('#arca'));
   await page.click('#gear');
   await page.selectOption('#choose-lang','ja');
   await page.click('#back');assert.equal(await page.isVisible('#arca'),false);
   await page.click('#gear');await page.selectOption('#choose-lang','ko');await page.locator('#choose-pickups').uncheck();
   await page.click('#back');assert.equal(await page.locator('.picks:visible').count(),0);
   console.log('615x598 popup in Chromium with simulated chrome APIs, last card offset',diff);
  }else{
   await page.goto(origin);
   await page.locator('#rail .jump').last().click();
   await page.waitForTimeout(350);
   assert.match(await page.innerText('#game'),/붉은 장미/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(saver){
    assert.equal(calls.length,0);assert.equal(images.length,0);
    await page.click('#refresh');await page.waitForTimeout(250);
    assert.equal(calls.length,1);assert.equal(images.length,0);
   }else assert.ok(images.length>0);
   if(out)await page.screenshot({path:out+'/'+width+'.png',fullPage:true});
   assert.equal(await page.locator('#codes a.code').count(),0);
   await page.locator('#codes button.code').filter({hasText:'SILVERPALACE1214'}).click();assert.equal(ctx.pages().length,1);await page.locator('#codes li.used').waitFor();
   assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'SILVERPALACE1214');
   await page.reload();await page.locator('#codes .undo').click();
   await page.click('#gear');
   await page.selectOption('#choose-lang','ja');await page.selectOption('#choose-theme','light');
   await page.click('#close');
   assert.equal(await page.getAttribute('html','lang'),'ja');assert.equal(await page.isVisible('#arca'),false);
   assert.equal(await page.getAttribute('html','data-theme'),'light');
   for(const lang of ['zh','en','ko']){
    await page.click('#gear');
    await page.selectOption('#choose-lang',lang);
    await page.click('#close');
    assert.ok((await page.getAttribute('html','lang')).startsWith(lang));assert.equal(await page.isVisible('#arca'),lang==='ko');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   }
   await page.locator('#rail .jump').nth(1).click();
   await page.waitForTimeout(300);
   if(saver)assert.equal(images.length,0);
   else if(process.env.GAMEPULSE_TEST_IMAGES){
    const portrait=page.locator('#picks .portrait-crop img').first();
    await portrait.scrollIntoViewIfNeeded();
    await portrait.evaluate(img=>img.decode());
    assert.ok(await portrait.evaluate(img=>img.naturalWidth>0 && img.width>img.parentNode.clientWidth));
   }
   const cards=page.locator('#rail .jump');
   for(let i=0;i<10;i++){
    await cards.nth(i).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const names=await page.innerText('#picks');
    if(i===3){assert.match(names,/양양 · 현령/);assert.match(names,/수수/);assert.doesNotMatch(names,/Yangyang/);}
    if(i===7){assert.match(names,/미나모토 치요/);assert.match(names,/점검 후/);assert.doesNotMatch(await page.innerText('#codes'),/AZPR1126/);}
    if(i===7 && !saver && process.env.GAMEPULSE_TEST_IMAGES){
     const portraits=page.locator('#picks .portrait-crop img');
     assert.equal(await portraits.count(),3);
     await portraits.evaluateAll(imgs=>Promise.all(imgs.map(img=>{img.loading='eager';return img.decode()})));
     if(out)await page.locator('#picks').screenshot({path:out+'/azur-'+width+'.png'});
    }
    if(i===8){assert.match(names,/한정 의상/);assert.doesNotMatch(names,/현재 픽업/);}
   }
   if(saver)assert.equal(images.length,0);
   if(width===390){
    await page.click('#gear');await page.selectOption('#choose-region','ja');await page.click('#close');
    await cards.nth(7).click();
    assert.match(await page.innerText('#codes'),/AZPR1126/);assert.doesNotMatch(await page.innerText('#picks'),/미나모토 치요/);
    breakImages=true;
    await cards.nth(4).click();
    await page.locator('#picks img').evaluateAll(items=>items.forEach(img=>img.loading='eager'));
    await page.waitForFunction(()=>document.querySelectorAll('#picks .portrait-crop').length===0);
    assert.match(await page.innerText('#picks'),/로빈/);
   }
   await cards.last().click();
   await ctx.setOffline(true);await page.click('#refresh');await page.waitForTimeout(120);
   assert.match(await page.innerText('#game'),/SILVERPALACE1214/);
   console.log(width,'web, 10 games, clipboard, reload, offline, ko ja zh en, light, portrait policy; feed calls',calls.length,'saver',saver);
  }
  await ctx.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
