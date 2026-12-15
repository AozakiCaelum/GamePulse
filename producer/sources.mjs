// Private collector. No extension state, credentials, account lookups or location.
import {parseHTML} from 'linkedom';
import {planetItems} from './special.mjs';
import {games,IMPACT_NEWS,PROMI,FEED,FANS,KAPTION,PLANET_NEWS,PLANET_CODES,PICKUP} from '../extension/src/games.js';
import {parseImpactNews,parsePromi,parseFeed,parsePlanetNews,parsePlanetCodes,parsePickup} from '../extension/src/providers.js';
import {parseFansCodes,parseKaption,parseCalendar,parseReleases,inertHTML} from '../extension/src/parsers.js';
import {inspectChannel} from '../extension/src/video.js';
import {officialArticle} from '../extension/src/public-data.js';
const {document}=parseHTML('<html></html>');
globalThis.document=document;
// Linkedom's generic time element does not reflect the datetime attribute.
const proto=Object.getPrototypeOf(document.createElement('time'));
if(!('dateTime' in document.createElement('time')))Object.defineProperty(proto,'dateTime',{get(){return this.getAttribute('datetime')}});
export async function download(url){
 const u=new URL(url);
 if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('URL');
 const r=await fetch(u,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(18000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 let n=0;const parts=[];
 for await(const b of r.body){
  if((n+=b.length)>6000000)throw Error('size');
  parts.push(b);
 }
 if(!n)throw Error('empty');
 return Buffer.concat(parts).toString('utf8');
}
export function officialLinks(html,game){
 const links=new Set();
 for(const a of inertHTML(html).querySelectorAll('a[data-gp-href]')){
  const url=a.getAttribute('data-gp-href');
  if(!/\/(?:article|newsDetail|news|main\/news\/detail|news-detail|news-detail-page)(?:[/?]|$)/.test(url))continue;
  try{officialArticle(game.id,url);links.add(url)}catch{}
 }
 return [...links].slice(0,10);
}
export async function pool(jobs,limit=5){
 const results=[];let index=0;
 async function worker(){
  while(index<jobs.length){
   const i=index++, [key,fn]=jobs[i];
   try{results[i]={key,data:await fn()};}
   catch(e){results[i]={key,error:String(e.cause?.code||e.message||e).slice(0,95)};}
  }
 }
 await Promise.all(Array.from({length:limit},worker));return results;
}
export async function gather({read=download,now=Date.now(),list=games,fast=false,video=true}={}){
 const jobs=[],links={};
 const cache=new Map(),request=read;
 read=url=>{if(!cache.has(url))cache.set(url,request(url));return cache.get(url)};
 const add=(key,fn)=>jobs.push([key,fn]);
 if(!fast){
  add('calendar',async()=>parseCalendar(inertHTML(await read(FANS+'/calendar'))));
  add('releases',async()=>parseReleases(inertHTML(await read(FANS+'/releases'))));
  add('patches',async()=>{
   const doc=inertHTML(await read(PICKUP));
   return {events:list.filter(g=>g.pickup).flatMap(g=>parsePickup(doc,g,now,'en').events)};
  });
 }
 for(const g of list){
  const id=g.id;
  if(g.feed)add('feed/'+id,async()=>{
   const html=await read(FEED+g.feed+'/codes/');
   links[id]=officialLinks(html,g);
   const doc=inertHTML(html);
   const global=parseFeed(doc,g,now,'en');
   const regions={};
   for(const region of ['ko','ja','zh']){
    const all=parseFeed(doc,g,now,region);
    const codes=all.codes.filter(c=>!global.codes.some(v=>v.code===c.code));
    const expired=all.expired.filter(c=>!global.expired.includes(c));
    if(codes.length||expired.length)regions[region]={codes,expired};
   }
   return {...global,regions};
  });
  if(g.fans)add('fans/'+id,async()=>parseFansCodes(inertHTML(await read(FANS+'/'+g.fans+'/codes')),g,now));
  if(g.kaption)add('kaption/'+id,async()=>parseKaption(JSON.parse(await read(KAPTION+'?game='+g.kaption)),g));
  if(!fast && id==='hi3')add('impactNews/hi3',async()=>{
   const doc=inertHTML(await read(IMPACT_NEWS));
   const events=['ko','ja','en','zh'].flatMap(region=>parseImpactNews(doc,now,region).events.map(e=>({...e,region})));
   if(!events.length)throw Error('No dated version in calendar');
   return {events};
  });
  if(id==='azur')add('promi/azur',async()=>parsePromi(inertHTML(await read(PROMI)),now,'ko'));
  if(id==='planet'){
   if(!fast)add('items/planet',async()=>planetItems(read,now));
   add('planetCodes/planet',async()=>parsePlanetCodes(inertHTML(await read(PLANET_CODES)),now));
   if(!fast)add('planetNews/planet',async()=>parsePlanetNews(JSON.parse(await read(PLANET_NEWS))));
  }
 }
 // Limit concurrent channel checks. No API key, player sign-in, cookies or retries on a challenge.
 const results=await pool(jobs);
 if(video&&!fast){
  const videos=[];
  for(const region of ['en','ko','ja','zh'])for(const game of list){
   if(!game.channels?.[region])continue;
   videos.push(['video/'+game.id+'/'+region,async()=>{
    try{return await inspectChannel(game,region,null,read);}
    catch(e){
     if(!/metadata unavailable|TIMEOUT|timed out|Timeout|network|fetch failed/.test(e.message))throw e;
     await new Promise(resolve=>setTimeout(resolve,1200));
     return inspectChannel(game,region,null,request);
    }
   }]);
  }
  results.push(...await pool(videos,3));
 }
 return {results,links};
}
