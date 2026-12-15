import {directories,discover} from './special.mjs';
import {games} from '../extension/src/games.js';
import {pool} from './sources.mjs';
import {currentAndNext,validateGame} from '../extension/src/public-data.js';
import {approve} from './announcements.mjs';
export async function scan(links,get){
 const queue=Object.entries(directories).flatMap(([id,urls])=>urls.map(url=>[url,async()=>({id,links:discover(url,await get(url))})]));
 const results=await pool(queue,2), review=[];
 for(const {key,data,error} of results){
  const id=Object.keys(directories).find(k=>directories[k].includes(key));
  if(error)review.push({id,source:key,status:'index-failed'});
  else {
   links[id]=[...new Set([...(links[id]||[]),...data.links])];
   if(!data.links.length)review.push({id,source:key,status:'no-matching-headline'});
  }
 }
 return review;
}
export async function extras(files,results,now,added,review){
 const items=results.find(r=>r.key==='items/planet')?.data;
 if(items){
  const game=files.planet;
  if(items.missing.length)review.push({id:'planet',status:'missing-locales',languages:items.missing});
  for(const row of items.rows){
   const index=game.pickups.findIndex(p=>p.source===row.source);
   if(index>=0){
    const previous=game.pickups[index];
    if(previous.ends!==row.ends||previous.characters[0].names.en!==row.characters[0].names.en){review.push({id:'planet',status:'changed-period',source:row.source});continue;}
    row.characters[0].names={...previous.characters[0].names,...row.characters[0].names};
    if(previous.observed)row.observed=previous.observed;
    if(JSON.stringify(previous)===JSON.stringify(row))continue;
   }
   validateGame('planet',{...game,pickups:[row]});
   if(index>=0)game.pickups[index]=row;else game.pickups.push(row);
   added.push(...await approve([row],'planet','Petit Planet',new Date(now).toISOString().slice(0,10)));
  }
  game.mode='items';
 }
 for(const {key,data} of results){
  if(!data)continue;
  const id=key.split('/')[1];
  const regions=key==='promi/azur'?{ko:data}:data.regions;
  if(!regions||!files[id])continue;
  const g=files[id];
  for(const [region,value] of Object.entries(regions)){
   const expired=new Set(value.expired.map(x=>x.toUpperCase()));
   g.codes=g.codes.filter(c=>c.region!==region || !expired.has(c.code.toUpperCase()));
   for(const {code,ends,kind} of value.codes){
    if(expired.has(code.toUpperCase()) || g.expired.includes(code.toUpperCase()) || (ends && ends<=now))continue;
    const old=g.codes.find(c=>c.code.toUpperCase()===code.toUpperCase());
    if(old){
     if(old.region && old.region!==region)review.push({id,status:'region-conflict',code});
     else if(old.region && ends && (!old.ends||Date.parse(old.ends)>ends))old.ends=new Date(ends).toISOString();
     continue;
    }
    g.codes.push({code,kind,region,ends:ends?new Date(ends).toISOString():null});
   }
  }
 }
}
export function assess(files,results,review,now){
 const checked=new Date(now).toISOString();
 const summary={};
 for(const {id} of files.catalog){
  const g=files[id], related=results.filter(r=>r.key.split('/')[1]===id);
  const providers=related.filter(r=>/^(feed|fans|kaption|planetCodes|promi)\//.test(r.key));
  const video=related.filter(r=>r.key.startsWith('video/'));
  const groups=currentAndNext(g.pickups,now);
  const pending=review.filter(r=>r.id===id);
  const health=g.health??={};
  const set=(field,state)=>{
   const prev=health[field];
   if(prev?.state==='off')return;
   if(['none','pending'].includes(prev?.state)&&state==='unknown'&&now-Date.parse(prev.checked)<86400000)return;
   if(prev && prev.state===state && now-Date.parse(prev.checked)<21600000 && now>=Date.parse(prev.checked))return;
   const good=state==='ok'?checked:prev?.good;
   health[field]={state,checked,...(good?{good}:{})};
  };
  if(providers.length){
   const names=new Set(g.codes.filter(c=>!c.region&&(!c.ends||Date.parse(c.ends)>now)).map(c=>c.code.toUpperCase()));
   const valid=providers.filter(r=>r.data?.codes?.some(c=>names.has(c.code.toUpperCase())));
   set('codes',valid.length&&g.codes.length?'ok':providers.some(r=>r.error)?'failed':'unknown');
  }
  const matches=(r,e)=>r.data?.events?.some(a=>(a.game===id||a.slug===games.find(c=>c.id===id)?.fans&&a.slug) && a.kind===e.kind&&a.at===Date.parse(e.at));
  if(video.length)set('livestream',g.events.some(e=>e.kind==='livestream'&&Date.parse(e.at)+10800000>now&&results.some(r=>matches(r,e)))?'ok':video.some(r=>r.error)?'failed':'unknown');
  const relevant=results.filter(r=>['calendar','patches','releases','planetNews/'+id,'impactNews/'+id].includes(r.key));
  if(relevant.length){
   const found=g.events.find(e=>e.kind==='version' && Date.parse(e.at)>now && !e.launch && (e.source || results.some(r=>matches(r,e))));
   if(!found||!found.source||health.version?.state!=='ok')set('version',found?'ok':relevant.every(r=>r.error)?'failed':'unknown');
  }
  const unavailable=pending.some(r=>['index-failed','unavailable'].includes(r.status))||related.some(r=>r.key==='items/planet'&&r.error);
  for(const kind of ['current','next']){
   const active=groups[kind];
   if(active.length && !unavailable){
    if(health[kind]?.state!=='ok')set(kind,'ok');
   }else set(kind,unavailable?'failed':'unknown');
  }
  summary[id]={codes:g.codes.length,providers:providers.map(r=>[r.key,r.data?.codes?.length??'failed']),videos:video.map(r=>[r.key,r.data?.events?.length??'failed']),current:groups.current.length,next:groups.next.length,states:Object.fromEntries(Object.entries(health).map(([k,v])=>[k,v.state])),review:pending.length};
 }
 return summary;
}
