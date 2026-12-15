import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {STORE,CHECKS,PREFS,LOCATION,emptyState} from '../extension/src/model.js';
import {games} from '../extension/src/games.js';
const now=Date.parse('2026-12-14T14:00:00+09:00');
const folder=new URL('../extension/',import.meta.url);
const read=path=>fs.readFile(new URL(path,folder));
test('MV3 worker with in-memory storage, offscreen outage, install cache, hidden badge, migration, restart and code click',async t=>{
  const realNow=Date.now, realFetch=globalThis.fetch;
  Date.now=()=>now;
  t.after(()=>{Date.now=realNow;globalThis.fetch=realFetch;delete globalThis.chrome;});
  const session={ [STORE]:emptyState(), [PREFS]:{lang:'ko',hidden:['silver'],collapsed:['hi3'],order:['silver','hi3']},
    'pulse.view':{id:'planet',codeScroll:27},[LOCATION]:{region:'ko',zone:'Asia/Seoul'},[CHECKS]:{} };
  session[STORE].used.genshin=['PJ2KEBRAYSRM'];
  const paths=[],badges=[],icons=[],opened=[];
  const id='gamepulse';
  const url='chrome-extension://'+id+'/';
  const listeners={};
  const event=name=>({addListener:fn=>{listeners[name]=fn;}});
  let collected=0;
  globalThis.fetch=async (u,opts)=>{
    assert.ok(String(u).startsWith(url+'public/'));
    assert.equal(opts.credentials,'omit');
    paths.push(String(u));
    return new Response(await read(String(u).slice(url.length)));
  };
  globalThis.chrome={
    runtime:{id,getURL:path=>url+path,onMessage:event('message'),onInstalled:event('install'),onStartup:event('startup'),
      getContexts:async()=>[],sendMessage:async m=>{
        assert.equal(m.target,'collector');assert.equal(m.catalog.length,10);assert.equal(m.keys.length,42);
        assert.doesNotMatch(JSON.stringify(m),/pulse.checks|UID|identityUnknown|usedRank/);
        collected++;
        if(collected===1) throw Error('offline');
        return m.keys.map(key=>({key,data:key==='feed/silver'?{codes:[{code:'NEWSILVER'}]}:
          key==='video/silver'?{region:m.region,events:[{game:'silver',kind:'livestream',at:now,observed:now,live:true}]}:{region:m.region,codes:[]}}));
      }},
    storage:{local:{get:async keys=>structuredClone(Object.fromEntries([keys].flat().map(k=>[k,session[k]]))),
      set:async patch=>Object.assign(session,structuredClone(patch))}},
    alarms:{get:async()=>null,create:async (name,cfg)=>assert.equal(cfg.periodInMinutes,1),onAlarm:event('alarm')},
    action:{setIcon:async ({path})=>icons.push(path[16]),setBadgeText:async ({text})=>badges.push(text),setBadgeBackgroundColor:async()=>{}},
    offscreen:{createDocument:async()=>{},closeDocument:async()=>{}},
    tabs:{create:async o=>opened.push(o)}
  };
  const call=(action,rest={})=>new Promise(resolve=>listeners.message({target:'worker',action,...rest},{id},resolve));
  await import('../extension/src/background.js?startup');
  assert.ok(listeners.startup&&listeners.alarm&&listeners.install);
  assert.equal((await call('refresh',{force:true})).ok,true);
  assert.equal(session[STORE].publicData.feed.files.catalog.length,10);
  assert.equal(session[STORE].sources['public/silver'].data.codes[0].code,'SILVERPALACE1214');
  assert.ok(session[STORE].sources['feed/silver'].error);
  assert.deepEqual(session[STORE].used.genshin,['PJ2KEBRAYSRM']);
  assert.deepEqual(session['pulse.view'],{id:'planet',codeScroll:27});
  assert.equal((await call('refresh',{force:true})).ok,true);
  assert.equal(collected,2);
  assert.ok(session[STORE].unread.silver.includes('NEWSILVER'));
  assert.equal(badges.at(-1),'');
  assert.ok(icons.at(-1).endsWith('pulse16.png'));
  await call('prefs',{patch:{hidden:[]}});
  assert.equal(badges.at(-1),'!');
  assert.ok(icons.at(-1).endsWith('play16.png'));
  const n=paths.length;
  await import('../extension/src/background.js?restart');
  await call('refresh',{force:false});
  assert.equal(paths.length,n);
  assert.equal((await call('code',{op:'open',id:'silver',code:'NEWSILVER'})).ok,false);
  assert.equal((await call('code',{op:'copy',id:'silver',code:'NEWSILVER'})).ok,true);
  assert.equal(badges.at(-1),'');
  assert.equal(opened.length,0);
  assert.deepEqual(session[STORE].used.silver,['NEWSILVER']);
  assert.deepEqual(session[PREFS].collapsed,['hi3']);
  assert.equal(games.length,10);
});
test('Extension manifest, icons, module imports, CSP, and no credential-reading permissions',async()=>{
  const m=JSON.parse(await read('manifest.json'));
  assert.deepEqual(m.permissions,['storage','alarms','offscreen']);
  assert.equal(m.manifest_version,3);
  const csp=m.content_security_policy.extension_pages;
  assert.match(csp,/script-src 'self';/);
  assert.doesNotMatch(csp,/unsafe-|eval/);
  for(const host of m.host_permissions)assert.ok(csp.includes(host.slice(0,-2)));
  for(const path of [m.action.default_popup,m.background.service_worker,...Object.values(m.icons),...games.map(g=>g.icon)]) await read(path);
  for(const f of await fs.readdir(new URL('src/',folder))){
    const text=String(await read('src/'+f));
    assert.doesNotMatch(text,/document\.cookie|chrome\.cookies|localStorage\.getItem|\beval\s*\(|new Function/);
    for(const [,p] of text.matchAll(/from '(.\S+?\.js)'/g)) await read('src/'+p);
  }
});
