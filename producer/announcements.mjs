import {localize} from './localize.mjs';
import {azurNotice,honkaiBanner,zenBanner} from './special.mjs';
import {officialArticle,validateGame,sha} from '../extension/src/public-data.js';
import {parseHTML} from 'linkedom';
import {download,pool} from './sources.mjs';
const digest=x=>sha(new TextEncoder().encode(JSON.stringify(x)+'\n'));
// Verified official account links from the author header, never a comment or an outbound link.
const authors={genshin:['1015537','Genshin Impact Official'],starrail:['172534910','Honkai: Star Rail'],
 hi3:['147839994','Honkai Impact 3rd'],zzz:['219270333','Zenless Zone Zero'],planet:['471710364','Petit Planet']};
const normalize=s=>s.replace(/\s+/g,' ').trim();
const stamp=(s,plus=0)=>{
 const m=s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d\d)(?::(\d\d))?$/);
 if(!m)throw Error('date');
 const [,y,mo,d,h,mi,sec='0']=m;
 const n=Date.UTC(+y,mo-1,+d,+h,+mi,+sec);
 const t=new Date(n);
 if(t.getUTCFullYear()!=y || t.getUTCMonth()+1!=mo || t.getUTCDate()!=d || +h>23 || +mi>59 || +sec>59)throw Error('date');
 return new Date(n-8*3600000+plus).toISOString();
};
export function silverBanner(text,source,launch){
 if(!/^https:\/\/silverpalace\.elementagames\.com\/en-us\/newsDetail\?id=\d+$/.test(source))return [];
 const plain=normalize(text);
 if(!/Limited-Time Repertoire "[^"]+" Now Open/.test(plain))return [];
 const duration=plain.match(/Event Duration ◆ (From server launch|From \d{4}\/\d{1,2}\/\d{1,2} \d\d?:\d\d:\d\d) until (\d{4}\/\d{1,2}\/\d{1,2} \d\d?:\d\d:\d\d) \(server time\)/);
 const lineup=plain.match(/Rate-Up Characters ◆ Limited 5-star character ("[^"]+" and 4-star characters .{1,200}?) ◇ Revelation Details/);
 if(!duration||!lineup)return [];
 const names=[...lineup[1].matchAll(/"([^"]{1,60})"/g)].map(m=>m[1]);
 if(!names.length||!plain.includes('limited 5-star character "'+names[0]+'" makes'))return [];
 const atLaunch=duration[1]==='From server launch';
 if(atLaunch && !launch)return [];
 return [{source,server:true,...(atLaunch?{globalStart:true}:{}),starts:atLaunch?launch:stamp(duration[1].slice(5)),
   ends:stamp(duration[2],1000),characters:names.map(en=>({names:{en}}))}];
}
export function genshinBanner(doc,source,events){
 if(!/^https:\/\/www.hoyolab.com\/article\/\d+$/.test(source))return [];
 const author=doc.querySelector('.mhy-page-header__left .mhy-user-card__name a');
 if(author?.getAttribute('href')!=='/accountCenter?id=1015537'||normalize(author.textContent)!=='Genshin Impact Official')return [];
 const version=normalize(doc.querySelector('h1')?.textContent||'').match(/^Version (\d+\.\d+) Event Wishes Notice - Phase [IV]+$/)?.[1];
 if(!version)return [];
 const content=doc.querySelector('.mhy-article-page__content .ql-editor');
 if(!content)return [];
 const text=normalize([...content.querySelectorAll('p,h1,h2,h3,h4,h5,h6')].map(p=>p.textContent).join(' '));
 const groups=[];
 for(const block of text.split(/Event Wish "/).slice(1)){
  const headline=block.match(/^[^"]+" - Boosted Drop Rate for "[^"]+" ([^()"]{1,45}) \([A-Za-z]+\)!/);
  const match=block.match(/Event Wish Duration〓\s*(After the Version [\d.]+ update|\d{4}\/\d\d\/\d\d \d\d:\d\d)\s*[—~–]\s*(\d{4}\/\d\d\/\d\d \d\d:\d\d)/);
  if(!headline||!match || !block.includes('event-exclusive 5-star character') || !block.includes('will receive a huge drop-rate boost'))continue;
  const global=match[1].startsWith('After');
  if(global && match[1]!=='After the Version '+version+' update')continue;
  const starts=global?events.find(e=>e.kind==='version'&&e.version===version&&e.source&&!e.mirror)?.at:stamp(match[1]);
  if(!starts)continue;
  groups.push({source,server:true,...(global?{globalStart:true}:{}),starts,ends:stamp(match[2],60000),characters:[{names:{en:headline[1]}}]});
 }
 return groups;
}
function rail(doc,source,game,now){
 const a=doc.querySelector('.mhy-page-header__left .mhy-user-card__name a');
 if(!/^https:\/\/www.hoyolab.com\/article\/\d+$/.test(source)||a?.getAttribute('href')!=='/accountCenter?id=172534910'||
  normalize(a.textContent)!=='Honkai: Star Rail'||!/^Version [\d.]+ Event Warp: Phase [IV]+$/.test(normalize(doc.querySelector('h1')?.textContent||'')))return [];
 const text=normalize(doc.querySelector('.mhy-article-page__content .ql-editor')?.textContent||'');
 const rows=[];
 for(const m of text.matchAll(/limited 5-star characters? (.{1,240}?) (?:and|, and) the limited 5-star Light Cones? .{0,800}?The Warp period is from (?:after the Version ([\d.]+) update on )?(20\d\d\/\d\d\/\d\d)( \d\d:\d\d)? [–—-] (20\d\d\/\d\d\/\d\d \d\d:\d\d) \(server time\)/gi)){
  const names=m[1].split(/, (?:and )?/).map(x=>x.trim().match(/^([^(),]{1,55}) \([^)]+\),?$/)?.[1]);
  if(!names.length||names.some(x=>!x))continue;
  const row={source,server:true,ends:stamp(m[5]),characters:names.map(en=>({names:{en}}))};
  if(m[4])row.starts=stamp(m[3]+m[4]);
  else {
   const event=game.events.find(e=>e.kind==='version'&&e.version===m[2]&&e.source&&!e.mirror);
   if(event){row.starts=event.at;row.globalStart=true;}
   else if(stamp(m[3]+' 00:00')<new Date(now-86400000).toISOString() && Date.parse(row.ends)>now)row.observed=new Date(now).toISOString();
   else continue;
  }
  rows.push(row);
 }
 return rows;
}
function convene(text,source){
 if(!/^https:\/\/wutheringwaves\.kurogames\.com\/en\/main\/news\/detail\/\d+$/.test(source))return [];
 const rows=[];
 for(const m of text.matchAll(/During the event,\s*5-Star Resonator: ([^,]{1,45}), 4-Star Resonators:.{1,180}?receive boosted drop rates!.{0,60}?Duration.{0,12}?(20\d\d-\d\d-\d\d \d\d:\d\d) - (20\d\d-\d\d-\d\d \d\d:\d\d) \(server time\)/gi)){
  rows.push({source,server:true,starts:stamp(m[2].replaceAll('-','/')),ends:stamp(m[3].replaceAll('-','/'),60000),characters:[{names:{en:m[1]}}]});
 }
 return rows;
}
function boards(text,source,now){
 const year=source.match(/^https:\/\/nte\.perfectworld\.com\/en\/article\/news\/gamenews\/(20\d\d)\d{4}\/\d+\.html$/)?.[1];
 if(!year)return [];
 const rows=[];
 for(const m of text.matchAll(/Limited S-Class Character(?: Rerun)?:\s*([A-Za-z .-]{1,45}?)\s*Available: ([A-Za-z]+ \d{1,2}) \(after update\) [–—-] ([A-Za-z]+ \d{1,2}), (\d\d:\d\d) \(UTC\+8\)/gi)){
  const begin=Date.parse(m[2]+', '+year+' 00:00 GMT+0800');
  let end=Date.parse(m[3]+', '+year+' '+m[4]+' GMT+0800')+60000;
  if(end<begin)end=Date.parse(m[3]+', '+(+year+1)+' '+m[4]+' GMT+0800')+60000;
  if(!(now>begin+86400000 && now<end && end-begin<90*86400000))continue;
  rows.push({source,server:false,observed:new Date(now).toISOString(),ends:new Date(end).toISOString(),characters:[{names:{en:m[1]}}]});
 }
 return rows;
}
export function readNotice(id,source,html,game,now=Date.now()){
 officialArticle(id,source);
 const doc=parseHTML(html).document;
 if(source.startsWith('https://www.hoyolab.com/')){
  const author=doc.querySelector('.mhy-page-header__left .mhy-user-card__name a');
  const approved=authors[id];
  if(!approved||author?.getAttribute('href')!=='/accountCenter?id='+approved[0]||normalize(author.textContent)!==approved[1])
   return {rows:[],artwork:[],review:true,unverified:true};
 }
 for(const el of doc.querySelectorAll('script,style,noscript,template,iframe'))el.remove();
 for(const e of doc.querySelectorAll('br,p,div,li'))e.append(' ');
 const text=normalize(doc.body?.textContent||'');
 let rows=[],events=[],candidates=[];
 if(id==='hi3' && (source.includes('www.hoyolab.com/')||/^https:\/\/honkaiimpact3\.hoyoverse\.com\/(?:global\/en-us|kr\/ko-kr)\/news\/\d+(?:\?cate=\d+)?$/.test(source))){
  const article=doc.querySelector('.mhy-article-page__content .ql-editor,article,.news-detail__content,.new-text');
  if(article){
   const body=normalize(article.textContent);
   rows=honkaiBanner(body,source);
   for(const m of body.matchAll(/The featured S-rank battlesuit ([^<>.]{1,55}?) is guaranteed within \d+ drops/gi)){
    if(!rows.some(r=>r.characters.some(c=>c.names.en===m[1])))candidates.push(m[1]);
   }
  }
 }
 if(id==='azur')({rows,events}=azurNotice(doc,source,now));
 if(id==='zzz' && /^https:\/\/zenless\.hoyoverse\.com\/en-us\/news\/\d+$/.test(source)){
   rows=zenBanner(text,source,now,game.events,game.pickups);
 }
 if(id==='silver')rows=silverBanner(text,source,game.events.find(e=>e.launch)?.at);
 if(id==='genshin'){
  rows=genshinBanner(doc,source,game.events);
  const title=normalize(doc.querySelector('h1')?.textContent||'');
  const version=title.match(/^Version (\d+\.\d+) Update Maintenance Preview$/)?.[1];
  const m=normalize(doc.querySelector('.mhy-article-page__content .ql-editor')?.textContent||'').match(/Update maintenance begins (20\d\d\/\d\d\/\d\d \d\d:\d\d) \(UTC\+8\) and is estimated to take (\d{1,2}) hours\./);
  if(version&&m&&+m[2]>0&&+m[2]<24&&new URL(source).hostname==='www.hoyolab.com')
    events.push({kind:'version',version,source,at:stamp(m[1],Number(m[2])*3600000),estimated:true});
 }
 if(id==='starrail')rows=rail(doc,source,game,now);
 if(id==='wuwa')rows=convene(text,source);
 if(id==='nte')rows=boards(text,source,now);
 // Endfield publishes exact ranges for returning operators. No inferred dates.
 if(id==='endfield' && /^https:\/\/endfield\.gryphline\.com\/ko-kr\/news\/\d+$/.test(source)){
  const m=text.match(/특별 허가 헤드헌팅 안내.{0,25}개방 시간:\s*(20\d\d\/\d+\/\d+ \d+:\d+) ~ (20\d\d\/\d+\/\d+ \d+:\d+)\s*\(서버 시간\).{1,360}?확률 증가 6성 오퍼레이터:\s*\[([가-힣· ]{1,24})\]/);
  if(m)rows=[{source,server:true,starts:stamp(m[1]),ends:stamp(m[2],60000),characters:[{names:{ko:m[3]}}]}];
 }
 validateGame(id,{...game,pickups:rows});
 const images=[...doc.querySelectorAll(source.startsWith('https://www.hoyolab.com/')?'.mhy-article-page__content .ql-editor img':'article img,.ql-editor img,main img,.news-detail__content img,.new-text img,.thread_content__body img')].map(e=>e.getAttribute('data-src')||e.getAttribute('src')).filter(Boolean);
 const artwork=[];
 for(const url of images.slice(0,40)){
  try{
   const image=url.split('?')[0];
   const p={source,server:false,starts:'2026-01-01T00:00:00Z',ends:'2026-01-02T00:00:00Z',characters:[{names:{en:'check'},image}]};
   validateGame(id,{codes:[],events:[],expired:[],pickups:[p]});
   artwork.push(image);
  }catch{}
 }
 return {rows,events,candidates,artwork:[...new Set(artwork)],review:!rows.length && /Event Wish|Event Warp|Head[hH]unting|Limited Board|Repertoire|Convene|Signal Search|확률 증가|기간 한정 공연/i.test(text)};
}
export async function approve(rows,game,publisher,date){
 return Promise.all(rows.map(async row=>({game,publisher,date,source:row.source,approved:await digest(row)})));
}
export async function notices(files,links,now,get=download,archive={}){
 const jobs=[],review=[],added=[];
 const cache=new Map();
 const read=url=>{if(!cache.has(url))cache.set(url,get(url));return cache.get(url);};
 for(const {id} of files.catalog){
  const game=files[id];
  const urls=[...new Set(links[id]||[])];
  if(id==='endfield')for(const u of [...urls])if(u.includes('/en-us/news/'))urls.push(u.replace('/en-us/','/ko-kr/'));
  for(const source of new Set(urls)){
   if(!['azur','zzz','hi3'].includes(id)&&game.pickups.some(p=>p.source===source && !p.startDay))continue;
   try{officialArticle(id,source);}catch{continue;}
   // A link on a feed can nominate an article but cannot authenticate its author.
   if(source.includes('www.hoyolab.com/')&&!authors[id]){review.push({id,source,status:'publisher-check'});continue;}
   jobs.push([source,async()=>({id,source,...readNotice(id,source,await get(source),game,now)})]);
  }
 }
 const out=await pool(jobs,3);
 for(const {key:source,data,error} of out){
  if(error){review.push({id:files.catalog.find(g=>links[g.id]?.includes(source)||links[g.id]?.includes(source.replace('/ko-kr/','/en-us/')))?.id,source,status:'unavailable'});continue;}
  const {id,rows,artwork}=data;
  if(data.unverified){review.push({id,source,status:'publisher-check'});continue;}
  if(data.candidates?.length)review.push({id,source,status:'missing-dates',candidates:data.candidates});
  if(artwork.length||data.review||!rows.length)review.push({id,source,artwork,status:rows.length?'image-check':'manual-check'});
  const game=files[id];
  for(const event of data.events||[]){
   if(Date.parse(event.at)>now){
    game.events=game.events.filter(e=>e.kind!==event.kind || (e.source!==event.source && !(e.mirror && e.version===event.version)));
    game.events.push(event);
   }
  }
  for(const row of rows){
   // Reuse verified localized names and portraits only for the same game and exact official name.
   const library=[...game.pickups.flatMap(p=>p.characters),...(archive[id]||[])];
   for(const c of row.characters){
    const matches=library.filter(k=>Object.entries(c.names).some(([l,n])=>n===k.names[l]) &&
     Object.entries(c.names).every(([l,n])=>!k.names[l]||k.names[l]===n));
    const known=[...new Map(matches.map(k=>[JSON.stringify(k),k])).values()];
    if(known.length===1)Object.assign(c,structuredClone(known[0]),{names:{...known[0].names,...c.names}});
   }
   await localize(id,row,read,review);
   try{validateGame(id,{...game,pickups:[row]})}catch{review.push({id,source,status:'invalid-locale'});continue;}
   if(row.characters.some(c=>!c.image || Object.keys(c.names).length<4))review.push({id,source,status:'name-art-check'});

   if(Date.parse(row.ends||row.reviewBy)<=now||Date.parse(row.starts)>now+120*86400000)continue;
   const existing=game.pickups.find(p=>p.source===source && p.region===row.region && p.characters.length===row.characters.length &&
    p.characters.every(c=>row.characters.some(d=>Object.keys(d.names).some(l=>d.names[l]===c.names[l]))));
   if(existing){
    if(Date.parse(existing.ends||existing.reviewBy)===Date.parse(row.ends||row.reviewBy) &&
      Date.parse(existing.starts||existing.observed)===Date.parse(row.starts||row.observed) &&
      existing.characters.every(c=>row.characters.some(d=>Object.keys(d.names).every(k=>d.names[k]===c.names[k]))))continue;
    if(existing.startDay && row.ends || existing.starts && row.starts && existing.ends && row.ends)
     game.pickups=game.pickups.filter(p=>p!==existing);
    else {review.push({id,source,status:'changed-window'});continue;}
   }
   if(row.ends)game.pickups=game.pickups.filter(p=>!(p.startDay&&p.region===row.region&&p.characters.some(c=>row.characters.some(d=>d.names.ko && d.names.ko===c.names.ko))));
   if(game.pickups.some(p=>p.characters.some(c=>row.characters.some(d=>Object.keys(d.names).some(l=>d.names[l]===c.names[l]))) &&
      Date.parse(p.ends||p.reviewBy)>Date.parse(row.starts||row.observed) && Date.parse(p.starts||p.observed)<Date.parse(row.ends||row.reviewBy)))continue;
   game.pickups.push(row);
   added.push(...await approve([row],id,'official-template/'+id,new Date(now).toISOString().slice(0,10)));
  }
 }
 return {review,added};
}
