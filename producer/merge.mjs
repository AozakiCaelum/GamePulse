import {validateGame} from '../extension/src/public-data.js';
const iso=n=>new Date(n).toISOString();
const key=c=>c.toUpperCase();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const publicProviders=new Set(['feed','kaption','fans','planetCodes']);
function mergeCode(row,provider,now,active,retired){
 const id=key(row.code);
 if(retired.has(id))return;
 const prior=active.get(id);
 const end=Math.min(row.ends||Infinity,prior?.ends?Date.parse(prior.ends):Infinity);
 if(end<=now){retired.add(id);return;}
 if(prior && !prior.mirror){
  if(Number.isFinite(end) && (!prior.ends || Date.parse(prior.ends)>end))prior.ends=iso(end);
  return;
 }
 active.set(id,{code:prior?.code||row.code,kind:row.kind==='stream'||prior?.kind==='stream'?'stream':'general',
  ends:Number.isFinite(end)?iso(end):null,mirror:prior?.mirror||provider});
}
export function combine(game,before,results,now){
 const doc=structuredClone(before);
 const active=new Map(doc.codes.map(c=>[key(c.code),c]));
 const retired=new Set(doc.expired.map(key));
 let ok=false;
 const schedules=new Map();
 const priority={impactNews:1,calendar:2,releases:1,patches:1,kaption:2,planetNews:3,video:4};
 for(const {key:source,data} of results){
  if(!data)continue;
  const [provider,id,region]=source.split('/');
  if(id && id!==game.id)continue;
  if(publicProviders.has(provider) && id===game.id){
   if(!Array.isArray(data.codes))throw Error('Invalid code list');
   ok=true;
   for(const name of data.expired||[])retired.add(key(name));
   for(const c of data.codes)mergeCode(c,provider,now,active,retired);
  }
  for(const e of data.events||[]){
   if(!(e.game===game.id || (game.fans && e.slug===game.fans)))continue;
   if(!priority[provider] || !['confirmed','announced'].includes(e.certainty) || (e.dateOnly && provider!=='impactNews') ||
     !Number.isFinite(e.at) || e.at>now+180*86400000 || e.end && e.end<=now)continue;
   const live=e.kind==='livestream';
   if(!live && (e.kind!=='version'||!e.version||e.launch))continue;
   if(e.at+(live?10800000:0)<=now)continue;
   if(provider==='video' && (!region||!e.videoId||e.region!==region))continue;
   const version=e.version || 'LIVE';
   const k=e.kind+':'+version+(e.dateOnly?':'+e.region:'')+(live?':'+Math.round(e.at/3600000):'');
   const prev=schedules.get(k);
   if(prev && priority[provider]<prev.rank)continue;
   const item={kind:e.kind,version,at:iso(e.at)};
   if(e.dateOnly){item.dateOnly=e.dateOnly;item.region=e.region;}
   if(live && region)item.videos={...prev?.item.videos,[region]:e.videoId};
   if(!live && provider!=='planetNews')item.mirror='calendar';
   if(provider==='planetNews')item.source=e.url;
   schedules.set(k,{rank:priority[provider],item});
   ok=true;
  }
 }
 if(!ok)return before;
 for(const [id,c] of active)if(c.ends && Date.parse(c.ends)<=now)retired.add(id);
 doc.codes=[...active].filter(([id])=>!retired.has(id)).map(([,c])=>c);
 doc.expired=[...retired].sort();
 doc.events=doc.events.filter(e=>e.launch||Date.parse(e.at)+(e.kind==='livestream'?10800000:e.dateOnly?129600000:0)>now);
 for(const {item} of schedules.values()){
  const live=item.kind==='livestream';
  const i=doc.events.findIndex(e=>!e.launch && e.kind===item.kind && (live?
    Math.abs(Date.parse(e.at)-Date.parse(item.at))<1800000 || (item.videos && Object.values(item.videos).some(v=>Object.values(e.videos||{}).includes(v))) :
    e.version===item.version && e.region===item.region));
  const old=doc.events[i];
  if(!old)doc.events.push(item);
  else if(old.source && !item.source)continue;
  else if(!live || !old.videos || item.videos){
   if(live && old.videos)item.videos={...old.videos,...item.videos};
   doc.events[i]=item;
  }
 }
 // A repeated successful poll with identical public facts costs no new revision.
 if(same(before,doc))return before;
 doc.snapshot=iso(now);
 return validateGame(game.id,doc);
}
export function interval(files,now,partial=false){
 const live=files.catalog.some(({id})=>files[id].events.some(e=>e.kind==='livestream' &&
   Date.parse(e.at)-600000<=now && now<Date.parse(e.at)+10800000));
 const soonest=Math.min(...files.catalog.flatMap(({id})=>files[id].events
   .filter(e=>e.kind==='livestream').map(e=>Date.parse(e.at)-600000-now).filter(ms=>ms>0)));
 return Math.min(live?300000:partial?900000:21600000,soonest);
}
