import test from 'node:test';
import assert from 'node:assert/strict';
import {inputs} from './run.mjs';
import {readNotice,notices} from './announcements.mjs';
import {localize} from './localize.mjs';
import {honkaiBanner,zenBanner,discover,planetItems} from './special.mjs';
import {assess,extras} from './quality.mjs';
import {localData,currentAndNext,toResults,validateGame} from '../extension/src/public-data.js';
import {statusLabel,cacheLabel,lineup} from '../extension/src/features.js';
import {trans} from '../extension/src/i18n.js';
import {activeCodes,watchURL} from '../web/data.js';
const now=Date.parse('2026-12-14T21:50:00+09:00'),files=await inputs();
const ko=trans('ko');
test('Health: no publication, inactive, outage, stale and unverified are different',()=>{
 const data={health:{current:{state:'pending',checked:new Date(now).toISOString()}}};
 const label=()=>statusLabel(data,'current',now,ko);
 assert.equal(label(),'발표 대기');
 data.health.current.state='none';assert.equal(label(),'진행 중인 픽업 없음');
 data.health.current.state='failed';assert.equal(label(),'정보 조회 실패');
 data.health.current.good=new Date(now-1000).toISOString();
 assert.match(cacheLabel(data,now,'Asia/Seoul',ko,false),/정보 조회 실패.*2026-12-14 21:49/);
 data.health.current.state='unknown';assert.equal(label(),'확인 필요');
 assert.equal(statusLabel(data,'current',now,ko,true),'정보 조회 실패');
 data.health.current.state='pending';
 assert.equal(statusLabel(data,'current',now+86401000,ko),'확인 필요');
});
test('No information is promoted from successful empty provider responses or empty schedules',()=>{
 const c=structuredClone(files);
 const rows=[{key:'feed/hi3',data:{codes:[]}},{key:'video/hi3/ko',data:{events:[]}}];
 const r=assess(c,rows,[],now);
 assert.equal(r.hi3.states.codes,'unknown');assert.equal(r.hi3.states.livestream,'unknown');
 assert.equal(r.hi3.states.current,'unknown');
 const f=assess(c,[{key:'feed/hi3',error:'outage'}],[{id:'hi3',status:'index-failed'}],now+1);
 assert.equal(f.hi3.states.current,'failed');assert.equal(f.hi3.states.codes,'failed');
 assert.deepEqual(c.hi3.codes,files.hi3.codes);
});
test('Ten game snapshots, all four languages, official image coverage, no expired code',()=>{
 let images=0;
 assert.equal(files.catalog.length,10);
 for(const {id} of files.catalog){
  const g=validateGame(id,files[id]);
  assert.equal(activeCodes(g,[],now).length,g.codes.length);
  if(id==='planet'||id==='azur')continue;
  for(const c of g.pickups.flatMap(p=>p.characters)){
   assert.deepEqual(Object.keys(c.names).sort(),['en','ja','ko','zh']);assert.ok(c.image);images++;
  }
 }
 assert.equal(images,28);
 assert.deepEqual(lineup(files.wuwa.pickups,now,'ko')[0].entries.map(c=>c.name),['양양 · 현령','수수','히유키']);
 const row=structuredClone(files.wuwa.pickups[0]);delete row.characters[0].names.ko;
 assert.equal(lineup([row],now,'ko')[0].entries[0].name,row.characters[0].names.en);
});
test('Nexon Korean notice and Japanese coupon are isolated, no midnight launch or fabricated translations',()=>{
 const k=localData(files.azur,'ko'),j=localData(files.azur,'ja');
 assert.ok(k.events[0].maintenance);assert.equal(k.codes.length,0);assert.equal(j.codes.length,1);
 assert.equal(j.events.length+j.pickups.length,0);assert.equal(k.pickups[0].characters.length,3);
 assert.equal(lineup(k.pickups,now,'en')[1].entries.length,0);
 assert.equal(toResults({files},'ko').find(r=>r.key==='public/azur').data.codes.length,0);
 const day=currentAndNext(k.pickups,Date.parse('2026-12-17T09:00:00+09:00'));
 assert.equal(day.current.length,0);assert.equal(day.next.length,1);
 assert.equal(currentAndNext(k.pickups,Date.parse(k.pickups[0].reviewBy)).next.length,0);
});
test('Only same-origin publisher links are discovered, official forum impersonation is ignored',()=>{
 const url='https://azurpromilia.nexon.com/news/notice';
 assert.deepEqual(discover(url,'<a href="/news/notice/99">서버 점검</a><a href="https://other.invalid/news/notice/10">관측</a>'),[url+'/99']);
 assert.throws(()=>discover(url,'<a href="/help">news</a>'));
 assert.throws(()=>readNotice('azur','https://forum.nexon.com/unrelated?thread=12','',files.azur));
 assert.equal(readNotice('hi3','https://www.hoyolab.com/article/1','<div>Battlesuit Supply</div>',files.hi3).unverified,true);
});
test('HI3 accepts dated battlesuits only, uncertain dates enter review',()=>{
 const u='https://honkaiimpact3.hoyoverse.com/global/en-us/news/166943?cate=514';
 const range='2026/12/10 12:00 ~ 2026/12/22 12:00 (server time)';
 assert.equal(honkaiBanner('Battlesuit Supply '+range+' Featured Battlesuit: [A]',u).length,1);
 assert.equal(honkaiBanner('Equipment Supply '+range+' Featured Battlesuit: [B]',u).length,0);
 const r=readNotice('hi3',u,'<html><body><div class="new-text">The featured S-rank battlesuit Herrscher of Time is guaranteed within 90 drops</div></body></html>',files.hi3,now);
 assert.deepEqual(r.candidates,['Herrscher of Time']);assert.equal(r.rows.length,0);
});
test('Zenless dates and official localization: no engines, ambiguous names or predicted start',async()=>{
 const src=files.zzz.pickups[0].source;
 const range='Agent and W-Engine Signal Search Event period is as follows: 2026/12/02 11:00 – 2027/01/12 14:59 (server time)';
 const agent=' reception rate for the limited S-Rank Agent Robin (Ether - Defense) is significantly boosted!';
 const row=zenBanner(range+agent+agent.replace('Agent','W-Engine'),src,now)[0];assert.equal(row.characters.length,1);
 assert.equal(row.ends,'2027-01-12T07:00:00.000Z');
 const read=async u=>'<div class="news-detail__content">'+(u.includes('/ko-kr/')?'2027/01/12 15:59(KST) 한정 S급 에이전트 [로빈(에테르·방어)]의 변조 획득 확률이 대폭 증가':'2027/01/12 15:59（JST）限定S級エージェント「ロビン（エーテル・防護）」の変調受信確率が大幅にアップ')+'</div>';
 await localize('zzz',row,read,[]);assert.deepEqual(row.characters[0].names,{en:'Robin',ko:'로빈',ja:'ロビン'});
 const multiple=structuredClone(row);multiple.characters=[{names:{en:'A'}},{names:{en:'B'}}];const review=[];
 await localize('zzz',multiple,read,review);assert.equal(review.length,2);assert.equal(multiple.characters[0].names.ko,undefined);
 assert.equal(zenBanner(range.replace('2026/12/02 11:00','After the Version 3.4 Update')+agent,src,now).length,0);
});
test('Planet is item-based. Join by official ID and do not cross-assign a nonmatching translation',async()=>{
 const read=async url=>JSON.stringify({data:{list:[{iInfoId:url.includes('ja-jp')?2:1,sTitle:url.includes('en-us')?'Limited-Time Starsea Call: The Floradise furniture set now available for a limited time!':'「플로라 보금자리」',sContent:'Event Period⭐2026/12/01 10:00:00 – 2027/01/05 05:59:59 (Server Time)'}]}});
 const a=await planetItems(read,now);
 assert.equal(a.rows.length,1);assert.equal(a.rows[0].characters[0].names.ja,undefined);
 assert.equal(files.planet.mode,'items');assert.equal(files.planet.pickups.length,4);
 assert.equal((await planetItems(read,Date.parse('2027-03-01'))).rows.length,0);
});
test('Regional expiration invalidates only matching codes. Explicit off removes UI data',async()=>{
 const tmp=structuredClone(files);
 const key='feed/azur',code=tmp.azur.codes[0].code;
 const result=region=>[{key,data:{regions:{[region]:{codes:[],expired:[code]}}}}];
 await extras(tmp,result('ko'),now,[],[]);assert.equal(tmp.azur.codes.length,1);
 await extras(tmp,result('ja'),now,[],[]);assert.equal(tmp.azur.codes.length,0);
 tmp.silver.health.codes.state='off';assert.equal(activeCodes(tmp.silver,[],now).length,0);
});
test('All configured regional channels route to the announced video or relevant fallback',()=>{
 for(const g of files.catalog)for(const region of ['ko','ja','zh','en']){
  assert.equal(watchURL({...g,events:[]},region,now),'https://www.youtube.com/channel/'+g.channels[region]+'/streams');
 }
});
test('Operator names require a unique official key and codename. No automatic cropping on a new portrait',async()=>{
 const row={source:files.endfield.pickups[0].source,characters:[{names:{ko:'질베르타'}}]},review=[];
 const read=async url=>'<div><div class="OperatorItem_image" data-key="gilberta" style="background-image:url(https://web-static.hg-cdn.com/endfield/image.png)"></div><span class="OperatorItem_nameText">'+(url.includes('ko-kr')?'질베르타':url.includes('ja-jp')?'ギルベルタ':'Gilberta')+'</span><div class="OperatorItem_codename">// '+(url.includes('hypergryph')?'Other':'Gilberta')+'</div></div>';
 await localize('endfield',row,read,review);
 assert.deepEqual(row.characters[0].names,{ko:'질베르타',en:'Gilberta',ja:'ギルベルタ'});
 assert.equal(row.characters[0].image,undefined);assert.equal(review[0].status,'verify-face');
});
test('HI3 public calendar is market-specific and never claims a clock time',()=>{
 const local=r=>localData(files.hi3,r).events;
 assert.equal(local('ko').length,1);assert.equal(local('zh').length,1);
 assert.notEqual(local('ko')[0].dateOnly,local('zh')[0].dateOnly);
 assert.equal(toResults({files},'ko').find(e=>e.key==='public/hi3').data.events[0].dateOnly,local('ko')[0].dateOnly);
});
import {retire,verifiedArchive} from './archive.mjs';
import fs from 'node:fs';
test('Purge after all regions end, preserve reviewed metadata, reject a modified historical name',async()=>{
 const tmp=structuredClone(files);
 const end=Date.parse(tmp.wuwa.pickups[0].ends);
 retire(tmp,end);assert.equal(tmp.wuwa.pickups.length,1);
 const gone=retire(tmp,end+13*3600000);
 assert.equal(tmp.wuwa.pickups.length,0);
 const reviews=JSON.parse(fs.readFileSync('data/reviews.json'));
 assert.equal((await verifiedArchive(gone,reviews)).wuwa[0].names.ko,'양양 · 현령');
 gone[0].row.characters[0].names.ko='modified';
 await assert.rejects(verifiedArchive(gone,reviews),/Unreviewed/);
});
test('Only an authenticated Genshin publisher maintenance notice gives the estimated end of maintenance',()=>{
 const u='https://www.hoyolab.com/article/47787792';
 const html='<html><body><div class="mhy-page-header__left"><div class="mhy-user-card__name"><a href="/accountCenter?id=1015537">Genshin Impact Official</a></div></div><h1>Version 7.3 Update Maintenance Preview</h1><div class="mhy-article-page__content"><div class="ql-editor">Update maintenance begins 2026/12/16 06:00 (UTC+8) and is estimated to take 5 hours.</div></div></body></html>';
 const a=readNotice('genshin',u,html,files.genshin,now);
 assert.deepEqual(a.events,files.genshin.events);
 assert.equal(readNotice('genshin',u,html.replace('1015537','1212'),files.genshin,now).unverified,true);
});
