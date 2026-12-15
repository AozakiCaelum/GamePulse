import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateGame} from '../extension/src/public-data.js';
import {inputs} from './run.mjs';
import {assess} from './quality.mjs';
const files=await inputs();
test('Nexon portraits match reviewed notice, name and crop, CDN limited to approved paths',()=>{
 const docs=JSON.parse(fs.readFileSync('docs/portraits.json')).filter(x=>x.game==='azur');
 const g=structuredClone(files.azur);
 const p=g.pickups.find(x=>x.source.endsWith('/3604485'));
 assert.equal(p.characters.length,3);
 const csp=JSON.parse(fs.readFileSync('extension/manifest.json')).content_security_policy.extension_pages.split('img-src ')[1].split(';')[0];
 for(const c of p.characters){
  const proof=docs.find(x=>x.name===c.names.ko&&x.announcement===p.source);
  assert.equal(c.image,proof.image);
  assert.ok(csp.includes(new URL(c.image).origin));
  assert.deepEqual(c.face,proof.face);
  assert.match(proof.sha256,/^[a-f0-9]{64}$/);
 }
 for(const url of ['https://dszw1qtcnsa5e.cloudfront.net/private/file.png','https://unrelated.cloudfront.net/community/file.png']){
  p.characters[0].image=url;assert.throws(()=>validateGame('azur',g));
 }
});
test('Cache cannot certify a failed source, partial broadcast failures do not invent a broadcast',()=>{
 const g=structuredClone(files);
 const rows=[{key:'video/hi3/ko',error:'offline'},{key:'video/hi3/en',data:{events:[]}}];
 const res=assess(g,rows,[],Date.parse('2026-12-15T03:00:00Z'));
 assert.equal(res.hi3.states.livestream,'failed');
 assert.deepEqual(files.hi3.events,g.hi3.events);
});
import {gather} from './sources.mjs';
test('Channel retry issues a fresh request even after a cached transient rejection',async()=>{
 let attempts=0;
 const list=[{id:'mock',channels:{ko:'UC0123456789012345678901'}}];
 const {results}=await gather({list,now:Date.now(),read:async u=>{
  if(u.endsWith('/streams')){attempts++;throw Error('network');}
  throw Error('unavailable');
 }});
 assert.equal(attempts,2);
 assert.equal(results.find(r=>r.key==='video/mock/ko').error,'network');
});
