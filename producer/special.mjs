// Only official articles can supply a roster. Never derive a window from a version cycle.
import {parseHTML} from 'linkedom';
import {PLANET_NEWS} from '../extension/src/games.js';
const compact=s=>s.replace(/\s+/g,' ').trim();
const day=86400000;
const iso=t=>new Date(t).toISOString();
function time(date,hour,offset=8,extra=0){
 const s=date.replace(/[/.]/g,'-')+'T'+hour+(hour.length===5?':00':'')+'+0'+offset+':00';
 const n=Date.parse(s);
 if(!Number.isFinite(n)||iso(n+offset*3600000).slice(0,19)!==s.slice(0,19))throw Error('Calendar date');
 return iso(n+extra);
}
export function zenBanner(text,source,now,events=[],previous=[]){
 const span=text.match(/Agent and W-Engine Signal Search Event period is as follows: (?:After the Version (\d+\.\d+) Update|(\d{4}\/\d\d\/\d\d) (\d\d:\d\d)) [–—-] (\d{4}\/\d\d\/\d\d) (\d\d:\d\d) \(server time\)/i);
 if(!span)return [];
 const names=[...text.matchAll(/reception rate for the limited S-Rank Agent ([^()<>]{1,48}?) \([^()]{1,55}\) is significantly boosted!/g)].map(m=>m[1]);
 const ends=time(span[4],span[5],8,60000);
 const date=span[2]?{starts:time(span[2],span[3])}:{};
 if(!span[2]){
  const patch=events.find(e=>e.kind==='version' && e.version===span[1] && e.source && !e.mirror);
  if(!patch){
   const known=previous.find(p=>p.source===source && p.observed && Date.parse(p.ends)===Date.parse(ends) && names.every(n=>p.characters.some(c=>c.names.en===n)));
   if(!known)return [];
   date.observed=known.observed;
  }else if(Date.parse(patch.at)>=Date.parse(ends))return [];else {
  date.starts=patch.at;date.globalStart=true;}
 }
 return names.length?[{source,server:true,...date,ends,characters:[...new Set(names)].map(en=>({names:{en}}))}]:[];
}
export function honkaiBanner(text,source){
 const rows=[];
 // Accept only year-qualified, dated supply blocks. Equipment and outfit supplies are separate.
 for(const block of compact(text).split(/(?=Battlesuit Supply\b|캐릭터 보급|발키리 보급)/)){
  if(!/^(?:Battlesuit Supply\b|캐릭터 보급|발키리 보급)/.test(block))continue;
  const segment=block.split(/Equipment Supply|장비 보급|Outfit Supply|코스튬 보급/)[0].slice(0,540);
  const span=segment.match(/(20\d\d[./-]\d\d[./-]\d\d) (\d\d:\d\d) [~–—-] (20\d\d[./-]\d\d[./-]\d\d) (\d\d:\d\d) \((server time|UTC\+8|KST|한국 시간)\)/i);
  const featured=segment.match(/(?:UP Battlesuit|Featured Battlesuit|S-rank battlesuit|확률 UP 캐릭터|UP 발키리)\s*[:：]?\s*[\[「“"]([^\]」”"<>]{1,55})[\]」”"]/i);
  if(!span||!featured)continue;
  const ko=/[가-힣]/.test(featured[1]),zone=/KST|한국/.test(span[5])?9:8;
  rows.push({source,server:/server time/i.test(span[5]),starts:time(span[1],span[2],zone),ends:time(span[3],span[4],zone),...(ko?{region:'ko'}:{}),characters:[{names:{[ko?'ko':'en']:featured[1]}}]});
 }
 return rows;
}
export function azurNotice(doc,source,now){
 if(!/^https:\/\/azurpromilia\.nexon\.com\/news\/(notice|event|update)\/\d+$/.test(source))return {rows:[],events:[]};
 const body=doc.querySelector('.thread_content__body');
 if(!body)return {rows:[],events:[]};
 const text=compact(body.textContent);
 const title=compact(doc.body.textContent.split('점검 일시')[0]);
 const m=title.match(/(\d{1,2})\/(\d{1,2})\([월화수목금토일]\) 업데이트 서버 점검 안내 \(\d\d:\d\d[~–-](\d\d:\d\d)\)/);
 const year=text.match(/점검 일시\s*:\s*(20\d\d)년\s*(\d+)월\s*(\d+)일/);
 const events=[],rows=[];
 const date=m&&year&&+m[1]===+year[2]&&+m[2]===+year[3]?[year[1],m[1].padStart(2,'0'),m[2].padStart(2,'0')].join('-'):null;
 if(date&&/점검 내용\s*:\s*콘텐츠 업데이트/.test(text))events.push({source,region:'ko',kind:'version',version:'maintenance',at:time(date,m[3],9),maintenance:true});
 for(const match of text.matchAll(/「([^」]{1,40})」 관측으로 이번 한정 5성 캐릭터 「([^「」(]{1,40})(?:\([^)]*\))?」/g)){
  const area=text.slice(Math.max(0,match.index-145),match.index+210);
  if(!area.includes('「'+match[1]+'」 운명 관측'))continue;
  const full=area.match(/관측 기간\s*[:：]?\s*(20\d\d[./-]\d\d[./-]\d\d) (\d\d:\d\d) [~–-] (20\d\d[./-]\d\d[./-]\d\d) (\d\d:\d\d)/);
  const window=full?{starts:time(full[1],full[2],9),ends:time(full[3],full[4],9)}:date&&events.length?
   {starts:date+'T00:00:00+09:00',startDay:date,reviewBy:iso(Date.parse(time(date,'00:00',9))+day)}:null;
  if(window && Date.parse(window.ends||window.reviewBy)>now){
   const characters=[{names:{ko:match[2].trim()}}];
   const following=text.slice(match.index+match[0].length,match.index+450);
   const marker='「'+match[1]+'」 관측에서 4성 캐릭터 ';
   const line=following.split(marker)[1]?.match(/^([^。.!]{1,170})의 획득 확률이 대폭 증가/);
   if(line)for(const m of line[1].matchAll(/「([^「」(]{1,36})(?:\([^)]*\))?」/g))characters.push({names:{ko:m[1].trim()}});
   rows.push({source,server:false,region:'ko',...window,characters});
  }
 }
 return {rows,events};
}
export async function planetItems(read,now){
 const catalog=await Promise.all(['en-us','ko-kr','ja-jp','zh-cn'].map(async lang=>{
  try{
   const list=JSON.parse(await read(PLANET_NEWS.replace('en-us',lang))).data.list;
   if(!Array.isArray(list)||!list.length)throw Error();
   return new Map(list.map(a=>[String(a.iInfoId),a]));
  }catch{return null;}
 }));
 if(!catalog[0])throw Error('Starsea index');
 const rows=[];
 for(const [id,p] of catalog[0]){
  if(!/^\d+$/.test(id))continue;
  const m=p.sTitle?.match(/^Limited-Time Starsea Call: (?:The )?(.+?) (outfits|furniture set) (?:are )?now available for a limited time!/);
  if(!m)continue;
  const text=compact(parseHTML('<html><body>'+p.sContent+'</body></html>').document.body.textContent);
  const span=text.match(/Event Period⭐\s*(?:After launch on (20\d\d\/\d\d\/\d\d)|(20\d\d\/\d\d\/\d\d) (\d\d:\d\d:\d\d)) [–-] (20\d\d\/\d\d\/\d\d) (\d\d:\d\d:\d\d) \((Server Time|UTC\+8)\)/i);
  if(!span)continue;
  const ends=time(span[4],span[5],8,1000);
  if(Date.parse(ends)<=now)continue;
  const start=span[1]?Date.parse(time(span[1],'00:00')):0;
  if(start && now<start+day)continue;
  const names={en:m[1]};
  for(const [i,lang] of ['en','ko','ja','zh'].entries()){
   if(!i)continue;
   const title=catalog[i]?.get(id)?.sTitle||'';
   const items=[...title.matchAll(/「([^」]+)」/g)].map(x=>x[1]).filter(x=>!['별바다를 부르는 배','星海の呼び舟','星海唤舟'].includes(x));
   if(items.length===(m[2]==='outfits'?2:1))names[lang]=items.join(' · ');
  }
  rows.push({source:'https://planet.hoyoverse.com/en-us/news/detail/'+id,server:span[6].toLowerCase()==='server time',
    ...(start?{observed:iso(now)}:{starts:time(span[2],span[3])}),ends,characters:[{names}]});
 }
 return {rows,missing:catalog.flatMap((m,i)=>m?[]:[['en','ko','ja','zh'][i]])};
}
export const directories={
 hi3:['https://www.hoyolab.com/accountCenter/postList?id=147839994','https://honkaiimpact3.hoyoverse.com/global/en-us/news'],
 zzz:['https://zenless.hoyoverse.com/en-us/news','https://www.hoyolab.com/accountCenter/postList?id=219270333'],
 azur:['https://azurpromilia.nexon.com/news/notice','https://azurpromilia.nexon.com/news/event','https://azurpromilia.nexon.com/news/update'],
 genshin:['https://www.hoyolab.com/accountCenter/postList?id=1015537'],
 starrail:['https://www.hoyolab.com/accountCenter/postList?id=172534910'],
 nte:['https://nte.perfectworld.com/en/article/news/gamenews/'],
 silver:['https://silverpalace.elementagames.com/en-us/news'],
 endfield:['https://endfield.gryphline.com/ko-kr/news'],
 wuwa:['https://wutheringwaves.kurogames.com/en/main/news']
};
export function discover(url,html){
 const doc=parseHTML(html).document;
 const links=new Set();
 let count=0;
 for(const a of doc.querySelectorAll('a[href]')){
  let u;
  try{u=new URL(a.getAttribute('href'),url);}catch{continue;}
  if(u.origin===new URL(url).origin&&u.hostname==='honkaiimpact3.hoyoverse.com'&&/^\/global\/en-us\/news\/\d+$/.test(u.pathname)&&/^\?cate=\d+$/.test(u.search))u.search='';
  if(u.origin!==new URL(url).origin||u.search&&u.hostname!=='silverpalace.elementagames.com'||u.hash)continue;
  if(!/\/(?:article\/\d+|news\/(?:notice\/|event\/|update\/|detail\/)?\d+|newsDetail\?id=\d+|article\/news\/gamenews\/\d+\/\d+\.html)$/.test(u.pathname+u.search))continue;
  count++;
  if(/관측|서버 점검|보급|supply|signal search|limited.time channels|update maintenance preview|update announcement|event wish|warp|convene|maintenance|repertoire|헤드헌팅|한정|version .*update/i.test(compact(a.textContent)))links.add(u.href);
 }
 if(!count)throw Error('Unrecognized news list');
 return [...links].slice(0,6);
}
