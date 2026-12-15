import test, {beforeEach,after} from 'node:test';
import assert from 'node:assert/strict';
import {checkAll,checkAction,checkStatus,performCheck,rewardDay,eligible} from '../extension/src/checkin.js';
import {accountLabels} from '../extension/src/accounts.js';
import {PREFS,CHECKS} from '../extension/src/model.js';
import {locales} from '../extension/src/games.js';
import {trans} from '../extension/src/i18n.js';
const realNow=Date.now, realFetch=globalThis.fetch;
let account, store, now, signed, calls, tabs, hook, rolesState;
const genshin=eligible.find(g=>g.id==='genshin');
const uid={A:'813456789',B:'891234567'};
const claims=()=>calls.filter(c=>c.method==='POST');
const records=()=>store[CHECKS];
globalThis.chrome={
  storage:{local:{
    get:async key=>structuredClone({[key]:store[key]}),
    set:async patch=>Object.assign(store,structuredClone(patch))}},
  tabs:{create:async o=>tabs.push(o)}
};
Date.now=()=>now;
globalThis.fetch=async (url,opts)=>{
  const u=new URL(url);
  assert.equal(opts.credentials,'include');
  assert.equal(opts.redirect,'error');
  assert.ok(u.hostname.endsWith('.hoyolab.com'));
  const call={url:u,method:opts.method,who:account,body:opts.body};
  calls.push(call);
  const response=(data,retcode=0)=>Response.json({retcode,data});
  if(u.pathname.endsWith('/full'))return account ? response({user_info:{uid:account==='A'?'67895555':'14567431'}}) : response(null,-100);
  if(u.pathname.endsWith('/getUserGameRolesByCookie')){
    if(rolesState==='fail') throw Error('network');
    if(!account) return response(null,-100);
    return response({list:eligible.map(g=>({game_biz:g.check.biz,game_uid:uid[account],region:'os_asia',nickname:'not-stored'}))});
  }
  if(!account) return response(null,-100);
  const key=[account,u.searchParams.get('act_id'),rewardDay(now)].join('/');
  const custom=await hook?.(call);
  if(custom) return custom;
  if(opts.method==='POST'){
    assert.equal(JSON.parse(opts.body).act_id,u.searchParams.get('act_id'));
    signed.add(key);
    return response({});
  }
  return response({is_sign:signed.has(key)});
};
beforeEach(()=>{
  store={[PREFS]:{lang:'ko'},[CHECKS]:{}};
  now=Date.parse('2026-12-14T00:59:59+09:00');
  account='A'; calls=[]; tabs=[]; signed=new Set();hook=null;rolesState='ok';
});
after(()=>{Date.now=realNow;globalThis.fetch=realFetch;delete globalThis.chrome;});
const link = (id='genshin')=>checkAction('link',id,'ko');
const status = (id='genshin')=>checkStatus(records()[id],now);
const roleCalls = ()=>calls.filter(c=>c.url.pathname.endsWith('/getUserGameRolesByCookie'));
const stored = ()=>JSON.stringify(store[CHECKS]);
const assertNoAccounts = ()=>assert.doesNotMatch(stored(),
  /813456789|891234567|67895555|14567431|not-stored|cookie|password|access_token|salt|slots|label|current|candidate|game_uid|issue|legacy-hash/i);
async function oldBeta(id, users, state='done'){
  const salt='legacy-hash';
  const game=eligible.find(g=>g.id===id);
  const slots=[];
  for(const a of users){
    const bytes=new TextEncoder().encode([salt,game.check.biz,uid[a]].join('/'));
    const key=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
    slots.push({key,label:'81*****89',day:rewardDay(now),status:state,attempt:now});
  }
  records()[id]={enabled:true,token:crypto.randomUUID(),status:'pending',salt,slots,current:slots[0]?.key || ''};
}
test('Single login links immediately, no account registry, display identifiers stay transient',async()=>{
  await link();
  assert.equal(new URL(tabs[0].url).hostname,'act.hoyolab.com');
  assert.equal(new URL(tabs[0].url).searchParams.get('lang'),'ko-kr');
  assert.equal(status(),'done');
  assert.equal(claims().length,1);
  assert.equal(roleCalls().length,0);
  const labels=await accountLabels();
  assert.deepEqual(Object.keys(labels),['genshin']);
  assert.deepEqual(labels.genshin,{items:[{uid:uid.A,region:'serverAsia'}],account:'67****55',accountState:'ok',gameState:'ok'});
  assertNoAccounts();
  await assert.rejects(checkAction('bind','genshin','ko','x'),/Unknown action/);
  await assert.rejects(checkAction('remove','genshin','ko','x'),/Unknown action/);
  assert.equal(claims().length,1);
});
test('All linked games share the current HoYoLAB login. Global change pauses and replaces it everywhere',async()=>{
  await link();await link('hi3');
  assert.deepEqual(claims().map(c=>c.who),['A','A']);
  await checkAction('switch');
  assert.equal(tabs.at(-1).url,'https://www.hoyolab.com/home');
  assert.equal(status(),'switching');assert.equal(status('hi3'),'switching');
  account='B';
  const n=calls.length;
  await checkAll('startup');await checkAction('retry','hi3');
  await assert.rejects(link('zzz'),/paused/);
  assert.deepEqual(await accountLabels(),{});
  assert.equal(calls.length,n);
  await checkAction('resume');
  assert.deepEqual(claims().map(c=>c.who),['A','A','B','B']);
  const labels=await accountLabels();
  for(const id of ['genshin','hi3']){
    assert.equal(status(id),'done');
    assert.equal(labels[id].account,'14****31');
    assert.equal(labels[id].items[0].uid,uid.B);
  }
  assertNoAccounts();
  now+=1000;
  await checkAll('alarm');
  assert.deepEqual(claims().map(c=>c.who),['A','A','B','B','B','B']);
});
test('Per-game unlink and unlink-all stop subsequent automation',async()=>{
  await link();await link('hi3');
  await checkAction('unlink','hi3');
  now+=2000;await checkAll('alarm');
  assert.equal(status('hi3'),'unlinked');
  assert.equal(claims().length,3);
  assert.equal(claims().at(-1).url.searchParams.get('act_id'),genshin.check.act);
  await checkAction('unlinkAll');
  now+=86400000;await checkAll('startup');
  assert.deepEqual(records(),{});
  assert.equal(claims().length,3);
});
test('After official login, Chrome can finish linking without an extra registration step',async()=>{
  account=null;now+=2000;await link();
  assert.equal(status(),'login');
  assert.equal(claims().length,0);
  account='A';now+=60000;
  await checkAll('alarm');
  assert.equal(status(),'done');assert.equal(claims().length,1);
  assertNoAccounts();
});
test('Alarm, startup and popup share one claim at 01:00 KST',async()=>{
  await link();
  await checkAll('alarm');assert.equal(claims().length,1);
  now+=1000;
  assert.equal(rewardDay(now),'2026-12-14');
  await Promise.all(['alarm','startup','open','alarm'].map(reason=>checkAll(reason)));
  assert.equal(claims().length,2);
  assert.equal(status(),'done');
  await checkAction('retry','genshin');
  assert.equal(claims().length,2);
});
test('All five games use the selected language on both info and sign',async()=>{
  assert.equal(eligible.length,5);
  for(const g of eligible)for(const lang of Object.keys(locales)){
    signed.clear();calls=[];
    const r=await performCheck(g,()=>true,lang);
    assert.equal(r.status,'done');
    assert.deepEqual(calls.map(c=>c.method),['GET','POST','GET']);
    assert.ok(calls.every(c=>c.url.searchParams.get('lang')===locales[lang]));
    for(const k of ['accountHelp','relink','switch','resume','unlink','unlinkAll'])assert.notEqual(trans(lang)(k),k);
  }
});
test('Saved preference drives the automatic check even if Settings is closed',async()=>{
  store[PREFS].lang='ja';
  records().genshin={enabled:true,token:'existing',day:'2026-12-09',status:'done'};
  await checkAll('startup');
  assert.ok(calls.length===3 && calls.every(c=>c.url.searchParams.get('lang')==='ja-jp'));
  assert.equal(status(),'done');
});
test('Settings lookup errors never block ordinary single-session check-in',async()=>{
  rolesState='fail';await link();
  assert.equal((await accountLabels()).genshin.gameState,'unavailable');
  now+=2000;await checkAll('alarm');
  assert.equal(status(),'done');
  assert.equal(roleCalls().length,1);
  assert.equal(claims().length,2);
});
test('Unlink during a status request prevents both POST and late write',async()=>{
  await link();
  now+=2000;
  hook=()=>checkAction('unlink','genshin');
  await checkAll('startup');
  assert.equal(claims().length,1);
  assert.equal(records().genshin,undefined);
});
test('A global login change cancels in-flight work before opening HoYoLAB',async()=>{
  await link();now+=2000;
  const started=Promise.withResolvers(), unblock=Promise.withResolvers();
  hook=()=>{started.resolve();return unblock.promise;};
  const check=checkAll('alarm');
  await started.promise;
  const changing=checkAction('switch');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(status(),'switching');
  assert.equal(tabs.length,1);
  unblock.resolve();
  await Promise.all([check,changing]);
  assert.equal(status(),'switching');assert.equal(tabs.length,2);
  assert.equal(claims().length,1);
});
test('Crossing reset during the initial GET does not claim or credit a different day',async()=>{
  hook=()=>{now+=1000;};
  await link();
  assert.equal(claims().length,0);
  assert.equal(status(),'pending');
  hook=null;
  await checkAll('alarm');
  assert.equal(status(),'done');
  assert.equal(claims().length,1);
});
test('Verification holds automatic attempts until explicit retry, including after a day change',async()=>{
  hook=call=>call.method==='POST'?Response.json({retcode:0,data:{is_risk:true}}):null;
  await link();assert.equal(status(),'verify');
  now+=2*3600000;
  await checkAll('alarm');await checkAll('startup');await link();
  assert.equal(claims().length,1);
  hook=null;await checkAction('retry','genshin');
  assert.equal(status(),'done');
});
test('2.3.1 opt-in and today’s completed status survive without a role or ID lookup',async()=>{
  records().genshin={enabled:true,status:'done',day:rewardDay(now),token:'old'};
  const before=structuredClone(store);
  await checkAll('install');
  assert.deepEqual(store,before);
  assert.equal(calls.length,0);
  now+=2000;
  await checkAll('alarm');
  assert.equal(claims().length,1);assert.equal(roleCalls().length,0);
  assert.equal(status(),'done');
  assertNoAccounts();
});
test('First beta migration keeps matching opt-ins and rechecks the server, drops the rest of the registry',async()=>{
  await oldBeta('genshin',['B','A']);await oldBeta('hi3',['B']);await oldBeta('zzz',[]);
  await oldBeta('starrail',['A']);
  store['pulse.view']={id:'planet',codeScroll:25};
  store[PREFS]={lang:'ko',hidden:['hi3'],collapsed:['zzz'],order:['hi3','zzz']};
  store['gamepulse.v1']={used:{genshin:['TESTCODE']}};
  const before=structuredClone(store);
  signed.add(['A',genshin.check.act,rewardDay(now)].join('/'));
  await Promise.all(['install','startup','open'].map(r=>checkAll(r)));
  assert.equal(roleCalls().length,1);
  assert.equal(status(),'done');assert.equal(status('starrail'),'done');
  assert.equal(claims().length,1);
  assert.equal(claims()[0].url.searchParams.get('act_id'),eligible.find(g=>g.id==='starrail').check.act);
  assert.equal(status('hi3'),'relink');assert.equal(status('zzz'),'unlinked');
  assertNoAccounts();
  for(const k of ['pulse.view',PREFS,'gamepulse.v1'])assert.deepEqual(store[k],before[k]);
  now+=2000;
  await checkAll('alarm');
  assert.equal(roleCalls().length,1);
  assert.equal(status('hi3'),'relink');
  await link('hi3');assert.equal(status('hi3'),'done');
});
test('Offline migration requires relinking, never attempts a claim on an unknown account',async()=>{
  await oldBeta('hi3',['A']);
  rolesState='fail';await checkAll('install');
  assert.equal(status('hi3'),'relink');assertNoAccounts();
  await checkAll('startup');assert.equal(claims().length,0);
  assert.equal(roleCalls().length,1);
});
test('Paused and challenged beta records stay on hold during migration',async()=>{
  await oldBeta('hi3',['A'],'verify');
  await checkAll('install');assert.equal(status('hi3'),'verify');
  assert.equal(claims().length,0);assertNoAccounts();
  await oldBeta('genshin',['A']);records().genshin.status='switching';
  await checkAll('startup');assert.equal(status(),'switching');
  assert.equal(claims().length,0);assertNoAccounts();
});
