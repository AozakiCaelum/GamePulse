import test, {beforeEach, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {pull,sha,refreshPublic,currentAndNext,validateCatalog,validateGame,toResults} from '../extension/src/public-data.js';
import {games,useCatalog,redeemLink} from '../extension/src/games.js';
import {applyResults,emptyState,preferences,visibleCodes,eventsFor,nextEvent,unseen,setCodeUsed} from '../extension/src/model.js';
const base='chrome-extension://abcdefghijklmnop/public/';
const remote='https://example.test/games/';
const now=Date.parse('2026-12-14T13:00:00+09:00');
const original=globalThis.fetch;
let web,requests;
const read=file=>fs.readFile(new URL('../extension/public/'+file,import.meta.url));
beforeEach(async()=>{
  requests=[];
  web=new Map([['manifest.json',await read('manifest.json')]]);
  globalThis.fetch=async (request,opts)=>{
    const url=String(request);requests.push(url);
    assert.ok(url.startsWith(base)||url.startsWith(remote));
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(opts.redirect,'error');
    const file=url.slice(url.startsWith(base)?base.length:remote.length);
    if(url.startsWith(remote)&&web.has(file)) {
      const v=web.get(file);
      if(v===null)throw Error('Offline');
      return new Response(v);
    }
    return new Response(await read(file));
  };
});
afterEach(()=>{globalThis.fetch=original;useCatalog();});
async function publish(prior,patch={}){
  const manifest=structuredClone(prior.manifest);
  manifest.revision+=1;
  for(const [id,value] of Object.entries(patch)){
    const body=new TextEncoder().encode(JSON.stringify(value));
    const key=await sha(body);
    web.set('files/'+key+'.json',body);
    manifest.files[id]=key;
  }
  web.set('manifest.json',JSON.stringify(manifest));
  return manifest;
}
const ctx={bundled:base,remote,now};
test('Cold start offline uses bundle, keeps Silver Palace code until deadline and hides outdated launch',async()=>{
  web.set('manifest.json',null);
  const {feed,error}=await refreshPublic(ctx);
  assert.ok(error);assert.equal(feed.files.catalog.length,10);
  feed.files.silver.codes=feed.files.silver.codes.filter(c=>c.code==='SILVERPALACE1214');
  const state=applyResults(emptyState(),toResults(feed),now);
  const silver=games.find(g=>g.id==='silver');
  assert.deepEqual(unseen(state,silver,now),[]);
  const launch=Date.parse('2026-12-14T12:00:00+09:00');
  const end=Date.parse('2026-12-22T00:59:00+09:00');
  assert.equal(visibleCodes(state,silver,launch-1).length,0);
  assert.equal(visibleCodes(state,silver,launch)[0].code,'SILVERPALACE1214');
  assert.equal(visibleCodes(state,silver,end-1).length,1);
  assert.equal(visibleCodes(state,silver,end).length,0);
  assert.equal(nextEvent(eventsFor(state,silver),'version',now),null);
  assert.equal(redeemLink(silver,'SILVERPALACE1214','ko','ko'),null);
});
test('Unchanged index costs one request. Change to one game downloads just that file',async()=>{
  const a=await pull(base);
  requests=[];
  assert.equal(await pull(remote,a),a);
  assert.equal(requests.length,1);
  const silver=structuredClone(a.files.silver);
  silver.codes.push({code:'TESTABC',kind:'stream',ends:null});
  await publish(a,{silver});
  requests=[];
  const b=await pull(remote,a);
  assert.equal(requests.length,2);
  assert.equal(a.files.genshin,b.files.genshin);
  const state=applyResults(emptyState(),toResults(a),now);
  const g=games.at(-1);
  setCodeUsed(state,g,'SILVERPALACE1214',true);
  applyResults(state,toResults(b),now);
  assert.deepEqual(unseen(state,g,now),['TESTABC']);
  assert.equal(visibleCodes(state,g,now).at(-1).usedRank,1);
});
test('Stale, truncated, corrupted or partially missing revisions preserve last good state',async()=>{
  const a=await pull(base);
  const prior={feed:a,checked:now-30000000,origin:'remote',error:false};
  const changed=await publish(a,{silver:{...a.files.silver,codes:[]}});
  const key='files/'+changed.files.silver+'.json';
  for(const body of ['{}',null,'a'.repeat(131073)]){
    web.set(key,body);
    const result=await refreshPublic({...ctx,prior});
    assert.equal(result.feed,a);assert.ok(result.error);
  }
  for(const revision of [a.manifest.revision-1,a.manifest.revision]){
    web.set('manifest.json',JSON.stringify({...changed,revision}));
    await assert.rejects(pull(remote,a),/rollback/);
  }
  web.set('manifest.json','{"schema":1');
  await assert.rejects(pull(remote,a));
});
test('Polling observes normal 6h / live 5m / error 15m windows without background downloads between checks',async()=>{
  const prior=await refreshPublic(ctx);
  for(const [ms,opts] of [[21600000,{}],[300000,{live:true}],[900000,{error:true}]]){
    const before={...prior,error:!!opts.error};
    requests=[];
    assert.equal(await refreshPublic({...ctx,...opts,prior:before,now:now+ms-1}),before);
    assert.equal(requests.length,0);
    await refreshPublic({...ctx,...opts,prior:before,now:now+ms});
    assert.deepEqual(requests,[remote+'manifest.json']);
  }
});
test('New game via data, preserved preferences, no privileged endpoint override',async()=>{
  const a=await pull(base);
  const info={id:'demo',release:'2025-12-11',names:{ko:'예시',en:'Demo',ja:'例',zh:'例'}};
  const data={codes:[],expired:[],pickups:[],events:[{kind:'livestream',version:'1.0',at:'2026-12-16T12:00:00+09:00',videos:{ko:'1abcdeABC01',en:'1abcdeABC02'}}]};
  await publish(a,{catalog:[...a.files.catalog,info],demo:data});
  const b=await pull(remote,a);
  useCatalog(b.files.catalog);
  const g=games.find(x=>x.id==='demo');
  const state=applyResults(emptyState(),toResults(b),now);
  assert.equal(nextEvent(eventsFor(state,g),'livestream',now).videos.ko,'1abcdeABC01');
  assert.equal(g.check,undefined);
  assert.equal(g.icon,'assets/pulse128.png');
  const prefs=preferences({hidden:['hi3'],order:['zzz','hi3'],collapsed:['planet']});
  assert.deepEqual(prefs.order.slice(0,2),['zzz','hi3']);
  assert.deepEqual(prefs.hidden,['hi3']);
  assert.deepEqual(prefs.collapsed,['planet']);
  assert.ok(prefs.order.includes('demo'));
  assert.ok(games.find(x=>x.id==='genshin').check);
  for(const prop of [{check:{}},{redeem:'https://example.test'},{icon:'../bad.png'},{id:'constructor'},{id:'__proto__'},{channels:{en:'javascript:bad'}}])
    assert.throws(()=>validateCatalog([{...info,...prop}]));
});
test('Reject unapproved hosts, invalid dates, code collisions, credentials and script-bearing fields',async()=>{
  const a=await pull(base);
  const x=a.files.silver;
  for(const patch of [{credentials:{}},{events:[{kind:'version',at:'2026-02-30T03:00:00Z',version:'1.1'}]},
    {codes:[{code:'XSS',kind:'general',ends:'2026-12-16'}]},{codes:[...x.codes,...x.codes]},
    {codes:[{code:'XSS',kind:'general',ends:null,email:'test@example.test'}]},
    {events:[{kind:'livestream',version:'2.0',at:'2026-12-20T00:00:00Z',videos:{en:'javascript:abc'}}]}])
    assert.throws(()=>validateGame('silver',{...x,...patch}));
  const row=a.files.genshin.pickups[0];
  for(const source of ['https://www.hoyolab.com.evil.test/article/1','https://www.hoyolab.com/@creator','http://www.hoyolab.com/article/47494924','https://evil.test@www.hoyolab.com/article/47494924']){
    assert.throws(()=>validateGame('genshin',{...x,events:[],pickups:[{...row,source}]}));
  }
  for(const image of ['data:text/html,bad','https://unofficial.test/name.png','https://upload-os-bbs.hoyolab.com/pic.svg']){
    assert.throws(()=>validateGame('genshin',{...a.files.genshin,pickups:[{...row,characters:[{names:{en:'X'},image}]}]}));
  }
  await assert.rejects(pull('http://example.test/'));
});
test('Concurrent pickup groups above five, next, exclusive end, explicit server offset and review timeout',async()=>{
  const {files}=await pull(base);
  const names=group=>group.flatMap(x=>x.characters.map(c=>c.names.en));
  assert.equal(names(currentAndNext(files.genshin.pickups,now).current).length,7);
  const end=Date.parse('2026-12-15T16:00:00+09:00');
  assert.equal(currentAndNext(files.genshin.pickups,end).current.length,0);
  assert.equal(currentAndNext(files.genshin.pickups,end,-300).current.length,3);
  const ef=files.endfield.pickups;
  assert.deepEqual(names(currentAndNext(ef,now).next),['Rossi']);
  assert.deepEqual(names(currentAndNext(ef,Date.parse('2026-12-16T12:00:00+08:00')).current),['Kay','Rossi']);
  assert.deepEqual(currentAndNext(ef,Date.parse('2027-01-01T00:00:00Z')),{current:[],next:[]});
  assert.deepEqual(names(currentAndNext(files.silver.pickups,now).current),['Cinderella','Bentham','Argos','Firtho']);
  assert.deepEqual(names(currentAndNext(files.silver.pickups,now).next),['Red Rose']);
  assert.deepEqual(names(currentAndNext(files.genshin.pickups,now).next),['Anastasya','Danica']);
});
test('Stale code mirrors yield to a fresh direct response, confirmed expiration stays retired',async()=>{
  const a=await pull(base);
  const g=games.find(x=>x.id==='starrail');
  const now=Date.parse(a.files.starrail.snapshot)+1000;
  const s=applyResults(emptyState(),toResults(a),now);
  assert.ok(visibleCodes(s,g,now).length);
  applyResults(s,['feed','kaption','fans'].map(p=>({key:p+'/starrail',data:{codes:[]}})),now+100);
  assert.equal(visibleCodes(s,g,now+100).length,0);
  const silver=games.at(-1);
  applyResults(s,[{key:'feed/silver',data:{codes:[],expired:['SILVERPALACE1214']}}],now);
  applyResults(s,toResults(a),now+1);
  assert.equal(visibleCodes(s,silver,now+1).some(c=>c.code==='SILVERPALACE1214'),false);
});
test('Silver Palace ignores an unnamed event-end date left in the old local cache', async()=>{
  const a=await pull(base);
  const silver=games.at(-1);
  const s=applyResults(emptyState(),toResults(a),now);
  const event={game:'silver',kind:'version',version:'',dateOnly:'2027-01-25',at:Date.parse('2027-01-25T00:00:00+09:00'),certainty:'announced'};
  applyResults(s,[{key:'pickup/silver',data:{events:[event]}}],now);
  assert.equal(nextEvent(eventsFor(s,silver),'version',now),null);
  applyResults(s,[{key:'pickup/silver',data:{events:[{...event,version:'1.1'}]}}],now);
  assert.equal(nextEvent(eventsFor(s,silver),'version',now).version,'1.1');
});
test('Bundled source deadlines and retirement entries override an undated native listing',async()=>{
  const a=await pull(base);
  const s=applyResults(emptyState(),toResults(a),now);
  for(const g of games){
    const old=a.files[g.id].expired[0];
    if(!old)continue;
    applyResults(s,[{key:'feed/'+g.id,data:{codes:[{code:old,ends:null}]}}],now+60);
    assert.ok(!visibleCodes(s,g,now+60).some(c=>c.code.toUpperCase()===old.toUpperCase()));
  }
});
test('RC3: recover a failed delta after 15 min without moving the last successful time',async()=>{
 const a=await refreshPublic(ctx);
 const changed=await publish(a.feed,{silver:{...a.feed.files.silver,codes:[]}});
 const key='files/'+changed.files.silver+'.json';
 const ok=web.get(key);web.set(key,null);
 const stale=await refreshPublic({...ctx,now:now+1,force:true,prior:a});
 assert.equal(stale.good,a.good);assert.equal(stale.feed,a.feed);assert.equal(stale.error,true);
 web.set(key,ok);
 assert.equal(await refreshPublic({...ctx,now:now+900000,prior:stale}),stale);
 const recovered=await refreshPublic({...ctx,now:now+900001,prior:stale});
 assert.equal(recovered.error,false);assert.equal(recovered.good,now+900001);
 assert.equal(recovered.feed.manifest.revision,changed.revision);
 assert.deepEqual(recovered.feed.files.silver.codes,[]);
});
