import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateGame} from '../extension/src/public-data.js';
import {lineup} from '../extension/src/features.js';
import {languages,trans} from '../extension/src/i18n.js';
import {redeemLink} from '../extension/src/links.js';
const read=p=>JSON.parse(fs.readFileSync(p));
test('Face frames must be numeric, bounded, and paired with approved artwork',()=>{
 const g={"codes":[],"expired":[],"events":[],"pickups":[{"source":"https://www.hoyolab.com/article/47494924?lang=ko-kr","server":true,"characters":[{"names":{"en":"Zibai","ko":"자백"},"image":"https://upload-os-bbs.hoyolab.com/upload/2026/11/17/0/a06592a47306122bfc36ea1e7b0c285c_4464159053584953054.jpeg","face":[0.486,0.168,0.14]}],"starts":"2026-11-24T18:00:00+08:00","ends":"2026-12-15T15:00:00+08:00"}],"snapshot":"2026-12-14T07:25:24.359Z"};
 const c=g.pickups[0].characters[0];
 validateGame('genshin',g);
 const image=c.image;
 const face=c.face;
 const current=lineup(g.pickups,Date.parse('2026-12-14T07:40:00Z'),'en')[0];
 assert.deepEqual(current.entries[0].face,face);
 for(const bad of [null,[],[0,0,0],['1',.2,.2],[.2,1.1,.2],[.98,.6,.2],[.5,.5,.001]]){
  c.face=bad;assert.throws(()=>validateGame('genshin',g));
 }
 c.face=face;delete c.image;assert.throws(()=>validateGame('genshin',g));
 c.image=image.replace('upload-os-bbs.hoyolab.com','unapproved.invalid');assert.throws(()=>validateGame('genshin',g));
});
test('Four localized packages and in-game Silver Palace redemption',()=>{
 const manifest=read('extension/manifest.json');
 assert.deepEqual(manifest.optional_host_permissions,['https://ipwho.is/*']);
 assert.ok(!manifest.host_permissions.includes(manifest.optional_host_permissions[0]));
 for(const lang of Object.keys(languages)){
  const m=read('extension/_locales/'+(lang==='zh'?'zh_CN':lang)+'/messages.json');
  assert.equal(m.brand.message,trans(lang)('brand'));
  assert.ok(m.appName.message.length<=75&&m.summary.message.length<=132);
  assert.match(trans(lang)('silver'),/→.*→/);
  assert.equal(redeemLink({id:'silver',redeem:'https://example.invalid/'},'TEST',lang,lang),null);
 }
});
test('Every extension label has four nonempty translations',()=>{
 const src=fs.readFileSync('extension/src/i18n.js','utf8');
 const keys=Array.from(src.matchAll(/^  (\w+):\s*\[/gm),m=>m[1]);
 assert.ok(keys.length>90);
 for(const key of keys)for(const lang of Object.keys(languages))assert.ok(trans(lang)(key)?.trim()&&trans(lang)(key)!==key,key);
});
