// Chrome-independent data contract. No extension APIs, account identifiers or cookies.
const locales = ['ko','ja','zh','en'];
const fail = why => { throw Error('public data: ' + why); };
function requireThat(condition, field) { if (!condition) fail(field); }
function fields(obj, allowed) {
  requireThat(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).every(k => allowed.split(' ').includes(k)), 'unexpected field');
}
const validDay = d => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
function at(s) {
  requireThat(typeof s === 'string' && validDay(s.slice(0,10)) &&
    /^.{10}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(s) &&
    Number.isFinite(Date.parse(s)), 'timestamp');
  return Date.parse(s);
}
const validId = id => typeof id === 'string' && /^[a-z][a-z0-9-]{1,31}$/.test(id)
  && !(id in Object.prototype) && !['catalog','prototype'].includes(id);
const validName = v => typeof v === 'string' && v.trim() && v.length <= 80 && !/[<>\x00-\x1f\u202a-\u202e]/.test(v);
const validCode = c => typeof c === 'string' && /^[a-z0-9][a-z0-9_-]{2,63}$/i.test(c);
const list = (a, n) => Array.isArray(a) && a.length <= n;
const hash = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);

export function validateCatalog(rows) {
  requireThat(list(rows,64) && rows.length, 'catalog length');
  const ids = new Set();
  for (const row of rows) {
    fields(row,'id names release icon channels');
    requireThat(validId(row.id) && !ids.has(row.id) && validDay(row.release), 'game id/date');
    ids.add(row.id);
    fields(row.names,locales.join(' '));
    requireThat(locales.every(l => validName(row.names[l])), 'translations');
    requireThat(!row.icon || (typeof row.icon === 'string' && /^assets\/[a-z0-9-]+\.png$/.test(row.icon)), 'icon');
    if (row.channels) {
      fields(row.channels,locales.join(' '));
      requireThat(row.channels.en && Object.values(row.channels).every(v =>
        typeof v === 'string' && /^UC[\w-]{22}$/.test(v)), 'channel');
    }
  }
  return rows;
}

// Producer approves the exact article and roster independently before building.
// A shared community domain alone is never evidence of an official announcement.
const publishers = {
  genshin:['www.hoyolab.com','genshin.hoyoverse.com'], starrail:['www.hoyolab.com','hsr.hoyoverse.com'],
  zzz:['www.hoyolab.com','zenless.hoyoverse.com'], planet:['www.hoyolab.com','planet.hoyoverse.com'],
  hi3:['www.hoyolab.com','honkaiimpact3.hoyoverse.com'], wuwa:['wutheringwaves.kurogames.com'],
  endfield:['endfield.gryphline.com'], nte:['nte.perfectworld.com'], azur:['azurpromilia.nexon.com','forum.nexon.com'],
  silver:['silverpalace.elementagames.com']
};
const artHosts = {
  azur:['azurpromilia-web.dn.nexoncdn.co.kr','dszw1qtcnsa5e.cloudfront.net'],
  hoyo:['upload-os-bbs.hoyolab.com','act-webstatic.hoyoverse.com','fastcdn.hoyoverse.com'],
  wuwa:['hw-media-cdn-mingchao.kurogame.com','media-cdn.wutheringwaves.kurogame.cloud'], endfield:['web-static.hg-cdn.com'],
  nte:['static.perfectworld.com','nte.perfectworld.com'], silver:['silverpalace.elementagames.com']
};
function cleanURL(value, hosts) {
  requireThat(typeof value === 'string' && value.length < 1024, 'url length');
  const u = new URL(value);
  requireThat(u.protocol === 'https:' && hosts?.includes(u.hostname) && !u.port && !u.username && !u.password &&
    !u.hash && u.pathname !== '/', 'unapproved host');
  return u;
}
export function officialArticle(id, source) {
  const u = cleanURL(source, publishers[id]);
  if (u.hostname==='forum.nexon.com') requireThat(u.pathname==='/azurpromilia/board_view' && /^\d+$/.test(u.searchParams.get('thread')),'forum article');
  if (u.hostname === 'www.hoyolab.com') requireThat(/^\/article\/\d+$/.test(u.pathname) &&
    (!u.search || /^\?lang=(ko-kr|en-us|ja-jp|zh-cn)$/.test(u.search)), 'HoYoLAB article');
}
function regionOf(o){
  if ('region' in o) requireThat(locales.includes(o.region),'region');
}
export function localData(data,region){
  const keep=x=>!x.region || x.region===region;
  return {...data,codes:data.codes.filter(keep),events:data.events.filter(keep),pickups:data.pickups.filter(keep)};
}
function validatePickup(id,p) {
  regionOf(p);
  fields(p,'source starts observed ends reviewBy server characters startDay globalStart region');
  officialArticle(id,p.source);
  requireThat(typeof p.server === 'boolean' && Boolean(p.starts) !== Boolean(p.observed), 'time basis');
  const start = at(p.starts ?? p.observed);
  if ('globalStart' in p) requireThat(p.globalStart===true && p.server && !!p.starts,'global start');
  if ('startDay' in p) requireThat(validDay(p.startDay) && p.starts?.startsWith(p.startDay) && p.reviewBy && !p.ends, 'day-only');
  requireThat(Boolean(p.ends) !== Boolean(p.reviewBy), 'end or review');
  const end = at(p.ends ?? p.reviewBy);
  requireThat(start < end && end-start <= (p.ends ? 150 : 14)*86400000, 'window');
  requireThat(list(p.characters,80) && p.characters.length, 'roster');
  for (const c of p.characters) {
    fields(c,'names image face');
    if ('face' in c) {
      const f=c.face;
      requireThat(c.image && Array.isArray(f) && f.length===3 && f.every(v=>Number.isFinite(v) && v>0 && v<=1) && f[2]>=0.035 && f[0]>=f[2]/2 && f[0]<=1-f[2]/2, 'face');
    }
    fields(c.names,locales.join(' '));
    requireThat((validName(c.names.en) || (p.region && validName(c.names[p.region])) || (id==='endfield' && validName(c.names.ko))) && Object.values(c.names).every(validName), 'character');
    if ('image' in c) {
      const group = publishers[id].includes('www.hoyolab.com') ? 'hoyo' : id;
      const u = cleanURL(c.image, artHosts[group]);
      if(id==='azur')requireThat(u.hostname==='dszw1qtcnsa5e.cloudfront.net' ? u.pathname.startsWith('/community/') : u.pathname.startsWith('/home_'),'Nexon portrait path');
      requireThat(!u.search && /\.(png|webp|jpeg|jpg|avif)$/i.test(u.pathname), 'art');
    }
  }
}

export function validateGame(id, data) {
  requireThat(validId(id),'id');
  fields(data,'codes expired events pickups snapshot health mode');
  if('mode' in data)requireThat(['characters','items','off'].includes(data.mode),'mode');
  if('health' in data){
    fields(data.health,'current next codes version livestream');
    for(const v of Object.values(data.health)){
      fields(v,'state checked good');
      requireThat(['failed','unknown','pending','none','ok','off'].includes(v.state),'status');
      at(v.checked);
      if(v.good)requireThat(at(v.good)<=at(v.checked),'status time');
    }
  }
  if ('snapshot' in data) at(data.snapshot);
  requireThat(list(data.codes,500) && list(data.expired,2000) && list(data.events,100) && list(data.pickups,100), 'array');
  const seen = new Set();
  for (const c of data.codes) {
    fields(c,'code starts ends kind mirror region');regionOf(c);
    if ('mirror' in c) requireThat(['promi','feed','fans','kaption','planetCodes','game8'].includes(c.mirror) && !!data.snapshot, 'snapshot date');
    requireThat(validCode(c.code) && ['general','stream'].includes(c.kind) && !seen.has(c.code.toUpperCase()), 'code');
    seen.add(c.code.toUpperCase());
    const start = c.starts == null ? 0 : at(c.starts);
    if (c.ends !== null) requireThat(at(c.ends)>start,'deadline');
  }
  for (const c of data.expired) requireThat(validCode(c) && !seen.has(c.toUpperCase()), 'retirement');
  for (const e of data.events) {
    fields(e,'kind version at videos source launch mirror region maintenance dateOnly estimated');regionOf(e);
    if ('estimated' in e)requireThat(e.estimated===true&&e.source&&e.kind==='version','estimate');
    if ('dateOnly' in e)requireThat(e.kind==='version'&&validDay(e.dateOnly)&&e.at.startsWith(e.dateOnly),'calendar day');
    if ('maintenance' in e)requireThat(e.maintenance===true && e.kind==='version' && e.source,'maintenance');
    if ('mirror' in e) requireThat(e.mirror==='calendar' && !!data.snapshot && e.kind==='version','calendar');
    requireThat(['version','livestream'].includes(e.kind) && validName(e.version), 'event');
    at(e.at);
    if ('source' in e) officialArticle(id,e.source);
    if ('launch' in e) requireThat(typeof e.launch === 'boolean' && e.kind === 'version','launch');
    if ('videos' in e) {
      fields(e.videos,locales.join(' '));
      requireThat(e.kind === 'livestream' && Object.values(e.videos).every(v => typeof v === 'string' &&
        /^[\w-]{11}$/.test(v)), 'video');
    }
  }
  for (const p of data.pickups) validatePickup(id,p);
  return data;
}

// server=true uses the Asia reference clock (+08:00). An explicit server
// offset in minutes may be passed independently of UI language and location.
export function currentAndNext(rows, now, serverMinutes=480) {
  const current=[], next=[];
  let earliest=Infinity;
  for (const row of rows || []) {
    const shift = row.server ? (480 - serverMinutes)*60_000 : 0;
    const start = row.starts ? at(row.starts)+(row.globalStart?0:shift) : at(row.observed);
    const end = row.ends ? at(row.ends)+shift : at(row.reviewBy);
    if (now >= end) continue;
    if (row.startDay && start <= now) {
      // Date-only announcements remain pending through that day. Do not invent a start time.
      if(start<earliest){next.length=0;earliest=start;}
      if(start===earliest)next.push(row);
      continue;
    }
    if (start <= now) current.push(row);
    else if (row.starts && start <= earliest) {
      if (start < earliest) next.length=0;
      earliest=start;
      next.push(row);
    }
  }
  return {current,next};
}

export function toResults(feed,region='en') {
  return feed.files.catalog.map(({id}) => {
    const {codes,expired,events} = localData(feed.files[id],region);
    return { key:'public/'+id, data:{
      codes:codes.map(c => ({code:c.code,kind:c.kind,provider:c.mirror || '',mirror:c.mirror ? at(feed.files[id].snapshot) : 0,starts:c.starts ? at(c.starts) : 0,ends:c.ends ? at(c.ends) : null})),
      expired, events:events.map(e => ({game:id,kind:e.kind,version:e.version,at:at(e.at),
        ...(e.region?{region:e.region}:{}),...(e.dateOnly?{dateOnly:e.dateOnly}:{}),launch:Boolean(e.launch),maintenance:!!e.maintenance,certainty:e.mirror || e.estimated ? 'announced' : 'confirmed',
        mirror:e.mirror ? at(feed.files[id].snapshot) : 0,videos:e.videos || {}}))
    }};
  });
}

export async function sha(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return [...digest].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export function validateIndex(index) {
  fields(index,'schema revision files');
  requireThat(index.schema===1 && Number.isSafeInteger(index.revision) && index.revision > 0,'revision');
  const entries = Object.entries(index.files);
  requireThat(entries.length <= 65 && hash(index.files.catalog) &&
    entries.every(([id,h])=>(id==='catalog'||validId(id)) && hash(h)), 'index');
}
async function bytes(url, limit) {
  const result=await fetch(url, {credentials:'omit',cache:'no-cache',redirect:'error',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)});
  requireThat(result.ok && result.body && Number(result.headers.get('content-length')||0)<=limit,'download');
  const reader=result.body.getReader(), pieces=[];
  let length=0;
  for (;;) {
    const {value,done}=await reader.read();
    if(done) break;
    length+=value.length;
    if(length>limit) { await reader.cancel(); fail('size'); }
    pieces.push(value);
  }
  const data=new Uint8Array(length);
  let pos=0;
  for(const piece of pieces) { data.set(piece,pos); pos+=piece.length; }
  return data;
}
const parse = bytes => JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
export async function pull(base, prior) {
  const root=new URL(base);
  const local = root.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(root.hostname);
  requireThat((local || ['https:','chrome-extension:'].includes(root.protocol)) && !root.search && !root.hash &&
    !root.username && !root.password && base.endsWith('/'), 'base');
  const manifest=parse(await bytes(new URL('manifest.json',base),16384));
  validateIndex(manifest);
  if (prior && manifest.revision <= prior.manifest.revision) {
    requireThat(manifest.revision === prior.manifest.revision && JSON.stringify(manifest.files)===
      JSON.stringify(prior.manifest.files),'rollback or reused revision');
    return prior;
  }
  const loaded=new Map();
  const entries=await Promise.all(Object.entries(manifest.files).map(async ([id,h])=>{
    if (prior?.manifest.files[id]===h) return [id,prior.files[id]];
    if (!loaded.has(h)) loaded.set(h,(async()=>{
      const raw=await bytes(new URL('files/'+h+'.json',base),131072);
      requireThat(await sha(raw)===h,'digest');
      return parse(raw);
    })());
    return [id,await loaded.get(h)];
  }));
  const files=Object.fromEntries(entries);
  requireThat(JSON.stringify(files).length <= 800000, 'total size');
  const catalog=validateCatalog(files.catalog);
  requireThat(catalog.length+1===entries.length,'missing file');
  for(const {id} of catalog) validateGame(id,files[id]);
  return {manifest,files};
}

export async function refreshPublic({prior,bundled,remote,now,force=false,live=false}) {
  let feed=prior?.feed;
  const elapsed=now-(prior?.checked || 0);
  if (feed && !force && elapsed>=0 && elapsed < (prior.error ? 900000 : live ? 300000 : 21600000)) return prior;
  if (!feed || force || prior?.origin!=='remote') {
    try { feed=await pull(bundled,feed); } catch { /* Older packages never overwrite an online snapshot. */ }
  }
  if (remote) {
    try { return {feed:await pull(remote,feed),checked:now,origin:'remote',good:now,error:false}; }
    catch { return {feed:feed || null,checked:now,origin:feed?'cache':'none',good:prior?.good || (prior?.origin==='remote'?prior.checked:0),error:true}; }
  }
  return {feed:feed || null,checked:now,origin:feed?'bundle':'none',error:!feed};
}
