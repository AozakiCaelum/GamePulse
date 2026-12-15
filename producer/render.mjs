// Optional rendering of JS-only official notices in temporary anonymous contexts.
import {chromium} from 'playwright-core';
import {download} from './sources.mjs';
export async function renderer(executablePath){
 if(!executablePath)return {get:download,close:async()=>{}};
 const browser=await chromium.launch({executablePath,headless:true,...(process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 const get=async url=>{
  const host=new URL(url).hostname;
  if(!['silverpalace.elementagames.com','www.hoyolab.com','wutheringwaves.kurogames.com','zenless.hoyoverse.com','honkaiimpact3.hoyoverse.com','azurpromilia.nexon.com','nte.perfectworld.com'].includes(host))return download(url);
  const context=await browser.newContext({acceptDownloads:false,serviceWorkers:'block',permissions:[]});
  try{
   await context.route('**/*',r=>{
    const req=r.request(), u=new URL(req.url());
    const allowed=u.protocol==='https:' && !u.port && !u.username && !u.password &&
     /(^|\.)(elementagames\.com|happyelements\.com|hoyolab\.com|hoyoverse\.com|hoyoverse\.io|kurogames\.com|kurogame\.cloud|nexon\.com|nexoncdn\.co\.kr|perfectworld\.com)$/.test(u.hostname);
    const unwanted=!['GET','HEAD'].includes(req.method()) || !['document','stylesheet','script','xhr','fetch'].includes(req.resourceType()) ||
     /(?:^|[./_-])(?:analytics|track|tracking|log|logs|logger|beacon|report|telemetry|log-upload|collect|metric|metrics|sentry|stat)(?:[./_-]|$)/i.test(u.host+u.pathname);
    if(!allowed||unwanted||req.isNavigationRequest() && req.url()!==url && !(url==='https://honkaiimpact3.hoyoverse.com/global/en-us/news' && req.url().startsWith(url+'/'))||['image','font','media'].includes(req.resourceType()))return r.abort();
    return r.continue({headers:Object.fromEntries(Object.entries(req.headers()).filter(([k])=>!['authorization','referer'].includes(k)))});
   });
   await context.routeWebSocket('**/*',ws=>ws.close());
   const page=await context.newPage();
   const response=await page.goto(url,{timeout:30000,waitUntil:'domcontentloaded'});
   if(!response?.ok()||page.url()!==url)throw Error('official page');
   if(host==='www.hoyolab.com' && url.includes('/accountCenter/postList')){
    await page.waitForSelector('a[href*="/article/"]:not([href*="?"])',{state:'attached',timeout:25000});
   }else if(host==='azurpromilia.nexon.com' && /^https:\/\/azurpromilia\.nexon\.com\/news\/(event|notice|update)$/.test(url)){
    await page.waitForSelector('a[href^="'+new URL(url).pathname+'/"]',{state:'attached',timeout:25000});
   }else await page.waitForFunction(()=>document.body.innerText.length>520 || document.querySelector('.thread_content__body,.mhy-article-page__content .ql-editor,.news-detail__title'),null,{timeout:32000});
   if(host==='zenless.hoyoverse.com' && url.endsWith('/en-us/news')){
    const seen=new Set();
    for(let i=1;i<=4;i++){
     for(const a of await page.locator('a[href*="/news/"]').evaluateAll(links=>links.map(a=>[a.href,a.textContent]))){
      if(/limited.time channels|version .*update|character avatars/i.test(a[1]))seen.add(a[0]);
     }
     if(seen.size || i===4)break;
     const more=page.getByText(String(i+1),{exact:true}).last();
     if(!await more.isVisible())break;
     await more.click({timeout:3000});
     await page.waitForTimeout(1800);
    }
   }
   if(host==='honkaiimpact3.hoyoverse.com' && url.endsWith('/news')){
    const title=page.locator('.rt-top_title').filter({hasText:/supply|update announcement/i}).first();
    if(await title.count()){
     const text=await title.innerText();
     const follow=page.waitForURL(/^https:\/\/honkaiimpact3\.hoyoverse\.com\/global\/en-us\/news\/\d+(\?cate=\d+)?$/,{timeout:8000,waitUntil:'commit'}).catch(()=>null);
     await title.click({timeout:4500});await follow;
     if(page.url()!==url)return await page.evaluate(t=>{const a=document.createElement('a');a.href=location.href;a.textContent=t;return a.outerHTML;},text);
    }
   }
   if(page.url()!==url)throw Error('redirect');
   return await page.content();
  }finally{await context.close();}
 };
 return {get,close:()=>browser.close()};
}
