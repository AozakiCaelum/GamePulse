import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {currentAndNext,pull,refreshPublic,sha} from '../extension/src/public-data.js';
import {loadChanged,validFeed} from '../web/data.js';
import {localServer} from '../tools/serve.mjs';
import {inputs,update,cycle} from './run.mjs';
import {interval,combine} from './merge.mjs';
import {gather,officialLinks} from './sources.mjs';
import {readNotice} from './announcements.mjs';
import {games} from '../extension/src/games.js';
const now=Date.parse('2026-12-14T16:50:00+09:00');
const files=await inputs();
// Isolate the launch-code lifecycle from additional undated codes in the live snapshot.
files.silver.codes=files.silver.codes.filter(c=>c.code==='SILVERPALACE1214');
const sp=files.silver.pickups[0].source;
const silver=games.find(g=>g.id==='silver');
const capture={now,results:[{key:'feed/silver',data:{codes:[{code:'TESTONLY1',kind:'stream',ends:null}],expired:[]}}],links:{}};
test('public feed collector accepts global rows only, keeps active undated and removes retired',async()=>{
 const source=[{game:'silverpalace',code:'OPEN123',status:'active'},{game:'silverpalace',code:'JP123',status:'active',region:'JP'},
 {game:'silverpalace',code:'SILVERPALACE1214',status:'expired'}];
 const {results}=await gather({now,fast:true,list:[silver],read:async url=>{
  assert.equal(url,'https://gachafeed.moe/silverpalace/codes/');
  return '<script type="application/json">'+JSON.stringify(source)+'</script>';}});
 const next=combine(silver,files.silver,results,now);
 assert.deepEqual(next.codes.map(c=>c.code),['OPEN123']);
 assert.equal(next.codes[0].ends,null);assert.ok(next.expired.includes('SILVERPALACE1214'));
 assert.deepEqual(combine(silver,next,results,now+10000),next);
});
test('partial outage and bad provider rows retain known-good records; full outage blocks release',async()=>{
 const fail={key:'feed/hi3',error:'timeout'};
 await assert.rejects(update(files,{now,results:[fail],links:{}}),/No usable/);
 const a=await update(files,{...capture,results:[...capture.results,fail,{key:'feed/planet',data:{codes:[{code:'<a>'}]}}]});
 assert.deepEqual(a.files.hi3,files.hi3);assert.deepEqual(a.files.planet,files.planet);
 assert.deepEqual(a.report.changed,['silver']);assert.equal(a.report.faults.length,2);
});
test('earliest expiry wins and explicitly expired code cannot be resurrected',()=>{
 const edit=ends=>[{key:'feed/silver',data:{codes:[{code:'SILVERPALACE1214',ends}]}}];
 const a=combine(silver,files.silver,edit(now+30),now);
 assert.equal(Date.parse(a.codes[0].ends),now+30);
 const b=combine(silver,a,edit(null),now+31);
 assert.equal(b.codes.length,0);assert.equal(combine(silver,b,edit(now+50000),now+100).codes.length,0);
});
test('confirmed version, official multilingual streams, no generic estimates or launch event-end date',()=>{
 const at=now+600000;
 const evt={game:'silver',kind:'livestream',version:'1.1',at,certainty:'confirmed'};
 const results=['en','ko'].map(region=>({key:'video/silver/'+region,data:{events:[{...evt,region,videoId:region+'123456789'}]}}));
 results.push({key:'patches',data:{events:[{...evt,kind:'version',version:''},{...evt,kind:'version',certainty:'estimated'},{...evt,kind:'version',at:at+99999}]}});
 const doc=combine(silver,files.silver,results,now);
 assert.equal(doc.events.length,3);
 assert.deepEqual(doc.events.find(e=>e.kind==='livestream').videos,{en:'en123456789',ko:'ko123456789'});
 assert.equal(interval({...files,silver:doc},now),300000);
 assert.equal(interval(files,now),21600000);assert.equal(interval(files,now,true),900000);
});
test('official anchors only; weapons, unknown hosts and community impersonators fail closed',()=>{
 assert.deepEqual(officialLinks('<a href="'+sp+'">a</a><a href="https://evil.example/news/17">x</a>',silver),[sp]);
 assert.throws(()=>readNotice('silver','https://www.hoyolab.com/article/1','',files.silver));
 const notice='<html><body>Limited-Time Repertoire "A" Now Open The limited 5-star character "Alice" makes her debut. ◇ Event Duration ◆ From server launch until 2027/01/04 11:59:59 (server time). ◇ Rate-Up Characters ◆ Limited 5-star character "Alice" and 4-star characters "Bob" ◇ Revelation Details</body></html>';
 assert.equal(readNotice('silver',sp,notice,files.silver).rows[0].characters[0].names.en,'Alice');
 assert.equal(readNotice('silver',sp,notice.replace('Repertoire','Monologue'),files.silver).rows.length,0);
 const page='<html><body><div class="mhy-page-header__left"><div class="mhy-user-card__name"><a href="/accountCenter?id=1015537">Genshin Impact Official</a></div></div><h1>Version 7.3 Event Wishes Notice - Phase I</h1><div class="mhy-article-page__content"><div class="ql-editor"><p>Event Wish "A" - Boosted Drop Rate for "x" Alice (Cryo)! Event Wish Duration〓 After the Version 7.3 update—2027/01/05 17:59 event-exclusive 5-star character Alice will receive a huge drop-rate boost</p></div></div></body></html>';
 const parse=body=>readNotice('genshin','https://www.hoyolab.com/article/123',body,files.genshin).rows;
 assert.equal(parse(page).length,1);assert.equal(parse(page.replace('1015537','666')).length,0);
});
test('date-only pickup does not turn into a current character without confirmed hours',()=>{
 const rows=files.silver.pickups;
 assert.equal(currentAndNext(rows,now,-300).current[0].characters[0].names.en,'Cinderella');
 assert.equal(currentAndNext(rows,Date.parse(rows[0].ends)).current.length,0);
});
test('avoids malformed cache and rolled-back public feed',()=>{
 assert.equal(validFeed({files,manifest:{schema:1,revision:9000000000,files:{}}}),false);
});
test('private staging, paired localhost builds, isolated hosting output, shared incremental update and rollback',async t=>{
 const cwd=process.cwd(),dir=await fs.mkdtemp(join(tmpdir(),'pulse-'));
 t.after(async()=>{process.chdir(cwd);await fs.rm(dir,{force:true,recursive:true});});
 for(const s of ['web','extension','tools','package.json','data'])await fs.cp(s,join(dir,s),{recursive:true});
 process.chdir(dir);
 const run=(name,...args)=>execFileSync(process.execPath,['tools/'+name+'.mjs',...args],{stdio:'pipe'});
 run('build-web');run('prepare-remote','--local');
 assert.match(await fs.readFile('build/local-extension/src/feed-config.js','utf8'),/127\.0\.0\.1:43173\/public/);
 const server=localServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const root='http://127.0.0.1:'+server.address().port+'/';
 for(const p of ['data/reviews.json','extension/manifest.json','backup/info','producer/run.mjs'])assert.equal((await fetch(root+p)).status,404);
 const remote=root+'public/';
 const feed=await pull(remote);
 const prior={feed,checked:0};
 await cycle({capture:structuredClone(capture),articleReader:async()=>'',clock:now});
 const requests=[];server.on('request',req=>requests.push(req.url));
 const b=await loadChanged(remote,feed);
 assert.equal(requests.length,2);
 assert.equal(b.files.silver.codes.at(-1).code,'TESTONLY1');
 const chrome=await refreshPublic({prior,remote,bundled:'chrome-extension://abc/public/',now});
 assert.deepEqual(chrome.feed,b);assert.equal(chrome.error,false);
 const old=await fs.readFile('dist/public/manifest.json');
 await fs.writeFile('dist/public/manifest.json','{');
 await assert.rejects(loadChanged(remote,b));
 const fail=await refreshPublic({prior:chrome,remote,now:now+22000000});
 assert.equal(fail.origin,'cache');assert.deepEqual(fail.feed,b);
 await fs.writeFile('dist/public/manifest.json',old);
 await fs.writeFile('dist/secret.txt','private');
 run('ready','https://example.test/gamepulse/');
 await assert.rejects(fs.access('build/pages/secret.txt'));
 assert.match(await fs.readFile('build/remote-extension/src/feed-config.js','utf8'),/example.test\/gamepulse\/public\//);
 assert.deepEqual(await fs.readFile('build/pages/public/manifest.json'),old);
 const digest=await sha(old);
 await assert.rejects(cycle({capture:{now,results:[],links:{}},articleReader:async()=>''}));
 assert.equal(await sha(await fs.readFile('dist/public/manifest.json')),digest);
 await fs.writeFile('build/refresh.lock','test');
 await assert.rejects(cycle(),{code:'EEXIST'});
});
