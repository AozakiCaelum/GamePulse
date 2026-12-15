// The web client only consumes static public files. No authenticated requests.
import {localDay} from '../extension/src/time.js';
import {pull,validateIndex,validateGame,validateCatalog} from '../extension/src/public-data.js';
export function validFeed(feed) {
  try {
    validateIndex(feed.manifest);
    if(Object.keys(feed.manifest.files).length!==feed.files.catalog.length+1 ||
      !feed.files.catalog.every(g=>Object.hasOwn(feed.manifest.files,g.id)))return false;
    for(const g of validateCatalog(feed.files.catalog)) validateGame(g.id,feed.files[g.id]);
    return true;
  } catch { return false; }
}
export function due(last,now,{saver,visible,online,force=false,failed=false,live=false}){
  if(!visible || !online) return false;
  if(force) return true;
  if(saver) return false;
  const period=failed?900000:live?300000:21600000;
  return !last || now<last || now-last>=period;
}
export function activeCodes(data,used,now){
  if(data.health?.codes?.state==='off')return [];
  const ranks=new Map(used.map((key,i)=>[key,i+1]));
  const expired=new Set(data.expired.map(c=>c.toUpperCase()));
  return data.codes.filter(c=>!expired.has(c.code.toUpperCase()) && (!c.starts || Date.parse(c.starts)<=now) &&
    (!c.ends || Date.parse(c.ends)>now)).map(c=>({...c,rank:ranks.get(c.code.toUpperCase())||0}))
    .sort((a,b)=> (a.rank&&b.rank ? b.rank-a.rank : Number(!!a.rank)-Number(!!b.rank)) ||
      Number(b.kind==='stream')-Number(a.kind==='stream') || (Date.parse(a.ends)||Infinity)-(Date.parse(b.ends)||Infinity) ||
      a.code.localeCompare(b.code,'en'));
}
export function markUsed(history,code,used) {
  const k=code.toUpperCase();
  return used ? [...new Set([...history,k])] : history.filter(x=>x!==k);
}
export function ordered(catalog,prefs){
  const index=new Map(catalog.map(g=>[g.id,g]));
  const ids=[...new Set([...prefs.order,...[...catalog].sort((a,b)=>a.release.localeCompare(b.release)).map(g=>g.id)])];
  return ids.map(id=>index.get(id)).filter(Boolean);
}
export function nextSchedule(events,kind,now,zone){
  return events.filter(e=>e.kind===kind && (e.dateOnly?Date.parse(e.dateOnly)/86400000>=localDay(now,zone):Date.parse(e.at)>now)).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))[0];
}
export function inWindow(events,now){
  return events.find(e=>e.kind==='livestream' && Date.parse(e.at)<=now && now<Date.parse(e.at)+10800000);
}
export function watchURL(game,region,now){
  const e=inWindow(game.events,now)||nextSchedule(game.events,'livestream',now);
  const id=e?.videos?.[region]||e?.videos?.en;
  const channel=game.channels?.[region]||game.channels?.en;
  return id?'https://www.youtube.com/watch?v='+id:channel?'https://www.youtube.com/channel/'+channel+'/streams':'';
}
export async function loadChanged(base,prior) {
  const updated=await pull(base,prior);
  if(!validFeed(updated))throw Error('Invalid feed');
  return updated;
}
