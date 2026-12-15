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
 const map=JSON.parse(process.env.GAMEPULSE_TEST_IMAGES||'{}');
 const state=applyResults(emptyState(),toResults(feed),now);state.publicData={feed};
 const uri=x=>'data:image/png;base64,'+x.toString('base64');
 const icon=uri(await fs.readFile('extension/assets/pulse128.png'));
 const studio=await browser.newPage();
 const titles={
 ko:['게임펄스','픽업과 일정을<br>한눈에','코드는 복사하고<br>게임에서 입력','언어와 테마를<br>내 취향대로'],
 ja:['ゲームパルス','ピックアップと<br>予定を一覧で','コードをコピーして<br>ゲーム内で入力','言語とテーマを<br>自分好みに'],
 zh:['游戏脉搏','掌握卡池与<br>版本日程','复制兑换码<br>在游戏内使用','自由选择<br>语言和主题'],
 en:['GamePulse','Track banners<br>and updates','Copy a code.<br>Use it in game.','Choose your<br>language & theme']
 };
 const design=async(width,height,file,body)=>{
  await studio.setViewportSize({width,height});
  await studio.setContent('<style>*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 74% 25%,#1c5257,transparent 60%),linear-gradient(128deg,#091422,#112c37);color:#f6fbff;font:bold 28px system-ui;overflow:hidden}svg{position:absolute;width:100%;height:100%}</style>'+body);
  await studio.evaluate(()=>document.fonts.ready); await studio.screenshot({path:out+'/'+file+'.png'});
 };
 await fs.mkdir(out,{recursive:true});
 await fs.copyFile('extension/assets/pulse128.png',out+'/icon128.png');
 for(const [w,h] of [[440,280],[1400,560]]){
  await design(w,h,'promo'+w,'<svg viewBox="-350 -140 700 280" preserveAspectRatio="xMidYMid slice">'+
  [74,98,125,166,215,278].map(r=>'<circle r="'+r+'" stroke="#91ffe0" fill="none" opacity=".14"/>').join('')+
  '<path d="M-360 0H-168l18 -28 15 58 19 -87 19 57H97l19 -57 19 87 15 -58 18 28H360" stroke="#86f4db" fill="none" stroke-linejoin="round" stroke-width="5" style="filter:drop-shadow(0 0 7px #71e5d2)"/>'+
  [[-82,-71],[85,64],[135,-76],[-130,83]].map(([x,y])=>'<path transform="translate('+x+' '+y+')" fill="#c4fff1" d="M0 -9Q1 -1 9 0Q1 1 0 9Q-1 1 -9 0Q-1 -1 0 -9"/>').join('')+
  '<image x="-64" y="-64" width="128" height="128" href="'+icon+'"/></svg>');
 }
 for(const [lang,title] of Object.entries(titles)){
 const dir=lang==='zh'?'zh_CN':lang;
 await fs.mkdir(out+'/'+dir,{recursive:true});
 const page=await browser.newPage({viewport:{width:615,height:598},timezoneId:({ko:'Asia/Seoul',ja:'Asia/Tokyo',zh:'Asia/Shanghai',en:'America/New_York'})[lang]});
 page.setDefaultTimeout(4500);
 await page.clock.setFixedTime(new Date(now));
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
  const u=r.request().url();
  return u.startsWith(origin)?r.continue():map[u]?r.fulfill({path:map[u],contentType:u.endsWith('png')?'image/png':'image/jpeg'}):r.abort();
 });
 await page.addInitScript(({state,lang})=>{
  const store={'gamepulse.v1':state,'pulse.settings':{lang},'pulse.view':{id:'genshin'}};
  window.chrome=window.chrome||{};
  window.ops=[];
  Object.assign(window.chrome,{runtime:{getManifest:()=>({version:'2.4.0'}),sendMessage:async m=>({ok:true})},
   permissions:{request:async g=>(ops.push(g.origins[0]),ops.length>1),remove:async()=>ops.push('remove')},
   storage:{local:{get:async()=>store,set:async s=>Object.assign(store,s)},onChanged:{addListener:()=>{}}}});
 },{state,lang});
 await page.goto(origin+'extension/popup.html');
 for(let i=1;i<=3;i++){
 if(i===2)await page.locator('#index .jump').last().click();
 if(i===3)await page.click('#gear');
 await page.waitForTimeout(450);
 assert.equal(await page.locator('html').getAttribute('lang'),lang==='zh'?'zh-Hans':lang);
 if(i===3){await page.selectOption('#choose-theme','light');assert.equal(await page.locator('html').getAttribute('data-theme'),'light');}
 await page.evaluate(()=>document.fonts.ready);const shot=uri(await page.screenshot());
 await design(1280,800,dir+'/0'+i,'<div style="position:absolute;left:70px;top:114px;display:flex;align-items:center;gap:16px"><img width="56" src="'+icon+'">'+title[0]+'</div><div style="position:absolute;left:70px;top:307px;font-size:54px;line-height:1.28;letter-spacing:-2px">'+title[i]+'</div><div style="position:absolute;left:70px;bottom:113px;color:#83ead3;font-size:20px;letter-spacing:4px">0'+i+'  /  03</div><img style="position:absolute;right:68px;top:101px;box-shadow:0 24px 56px #0006;border-radius:14px;outline:1px solid #ffffff30" src="'+shot+'">');
 }
 const ip=page.locator('#choose-ipRegion');
 await ip.click();assert.equal(await ip.isChecked(),false);await ip.click();await ip.click();
 assert.deepEqual(await page.evaluate(()=>window.ops),['https://ipwho.is/*','https://ipwho.is/*','remove']);
 console.log(lang,'3 views, simulated permission denied, granted and removed');
 if(lang==='ko'){
 const rows=Object.entries(feed.files).filter(([id])=>id!=='planet').flatMap(([,g])=>g.pickups||[]);
 await page.evaluate(async({rows,now})=>{
 const {drawPickups}=await import('/extension/src/features.js');
 document.body.innerHTML='<div id="all" style="padding:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;width:720px;background:#14212d;color:white"></div>';
 const all=document.querySelector('#all');
 for(const c of rows.flatMap(p=>p.characters)){
 const box=document.createElement('div');
 drawPickups(box,[{starts:'2026-12-01T00:00:00Z',ends:'2026-12-29T00:00:00Z',characters:[c]}],now,{lang:'ko',pickups:true},'Asia/Seoul',()=> '');
 const chip=box.querySelector('.pick-chip');chip.querySelectorAll('small').forEach(x=>x.remove());all.append(chip);
 }
 const css=document.createElement('style');css.textContent='.portrait-crop{width:56px;height:56px}.pick-chip{font-size:12px;flex-wrap:nowrap;color:#f4fcff;background:#213242}body,html{width:720px;height:auto}';document.head.append(css);
 },{rows,now});
 await page.setViewportSize({width:720,height:740});await page.waitForTimeout(650);
 await page.locator('#all').screenshot({path:out+'/faces.png'});
 console.log('portraits',await page.locator('#all img').count());
 }
 await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.close()}
