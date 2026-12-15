import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {activeCodes,markUsed,due,watchURL} from '../web/data.js';
import {contactLinks} from '../extension/src/features.js';
import {trans} from '../extension/src/i18n.js';
const read=p=>readFileSync(p,'utf8');
const now=Date.parse('2026-12-14T14:00:00+09:00');
class Clock extends Date {static now(){return now;}}
class Element {
  constructor(tag){
    this.tag=tag; this.children=[];this.listeners={};this.attrs={};this.dataset={};this.scrollTop=this.scrollLeft=0;
    this.classList={toggle:()=>{}};
  }
  set textContent(s){this.s=s;this.children=[];}
  get textContent(){return (this.s||'')+this.children.map(n=>n.textContent).join('');}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.s='';this.children=nodes;}
  all(){return [this,...this.children.flatMap(n=>n.all())];}
  querySelector(tag){return this.all().find(n=>n.tag===tag);}
  setAttribute(k,v){this.attrs[k]=v;}
  getAttribute(k){return this.attrs[k];}
  hasAttribute(k){return Object.hasOwn(this.attrs,k);}
  getBoundingClientRect(){return {left:0,right:200,bottom:500,top:0};}
  addEventListener(k,f){this.listeners[k]=f;}
  click(){return this.listeners.click({type:'click'});}
  change(v){this[this.type==='checkbox'?'checked':'value']=v;this.listeners.change();}
  showModal(){this.open=true;}
  close(){this.open=false;}
}
function launch(preview=true,storage=new Map(),saver=false){
 const page=read(preview?'GamePulse_2.4.0_RC3_Preview.html':'dist/index.html');
 const code=preview?page.match(/<script>([\s\S]*)<\/script>/)[1]:read('dist/app.js');
 const ids=Object.fromEntries([...page.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element('div')]));
 const get=id=>ids[id]||ids.fields.all().find(n=>n.id===id);
 ids.contact.append(new Element('span'));
 const document={documentElement:new Element('html'),getElementById:get,createElement:t=>new Element(t),
   createElementNS:(_,t)=>new Element(t),createTextNode:s=>Object.assign(new Element('text'),{textContent:s}),addEventListener(){}};
 const calls=[],copies=[],timers={};
 const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 const fetch=async(url,options)=>{
   calls.push({url:String(url),options});
   return new Response(read('dist/public/manifest.json'));
 };
 const ctx={document,window:{addEventListener(){},scrollTo(){}},localStorage,location:new URL('https://example.test/dashboard/'),
   navigator:{language:'ko-KR',onLine:true,connection:{saveData:saver},clipboard:{writeText:async v=>copies.push(v)}},
   setInterval:(fn,t)=>{timers[t]=fn;},setTimeout(){},clearTimeout(){},Intl,Date:Clock,URL,URLSearchParams,TextEncoder,TextDecoder,crypto,AbortSignal,fetch};
 vm.runInNewContext(code,ctx,{filename:'web-bundle',displayErrors:false,timeout:3000});
 return {get,storage,calls,copies,timers,document};
}
test('offline HTML boots, selects a game, expands and collapses concurrent banners',()=>{
 const {get,calls,timers}=launch();
 assert.equal(get('rail').children.length,10);
 get('rail').children[1].click();
 assert.equal(get('game-name').textContent,'원신');
 const all=get('picks').children[0].all(),chips=all.filter(x=>x.className==='pick-chip');
 assert.equal(chips.length,7);assert.equal(chips.filter(x=>!x.hidden).length,5);
 const more=all.find(x=>x.className==='pick-more');
 assert.equal(more.textContent,'+2');more.click();timers[1000]();assert.ok(chips.every(c=>!c.hidden));
 more.click();assert.ok(chips.at(-1).hidden);assert.equal(calls.length,0);
});
test('copy and undo persist for this browser and selected game only',async()=>{
 const {get,storage,copies}=launch(); get('rail').children[1].click();
 const row=get('codes').children[0];await row.children.at(-1).click();
 assert.equal(copies[0],row.querySelector('b').textContent);
 const b=launch(true,storage).get;
 assert.equal(b('game-name').textContent,'원신');
 const last=b('codes').children.at(-1);
 assert.equal(last.className,'used');last.children[1].click();
 assert.equal(b('codes').children.filter(x=>x.className==='used').length,0);
 assert.notEqual(launch().get('game-name').textContent,'원신');
});
test('four locales, pickup switch, collapse, visibility, order and theme survive redraw',()=>{
 const {get,storage,document}=launch();
 get('gear').click();
 for(const lang of ['ja','zh','en','ko']){
  get('choose-lang').change(lang);assert.ok(get('settings-title').textContent);
  assert.doesNotMatch(get('fields').textContent,/undefined/);
 }
 get('choose-pickups').change(false);get('choose-theme').change('light');
 assert.equal(document.documentElement.dataset.theme,'light');
 get('up-genshin').click();assert.equal(get('game-name').textContent,'원신');
 get('visible-genshin').change(false);get('close').click();get('fold').click();
 const b=launch(true,storage).get;
 assert.equal(b('rail').children.length,9);assert.ok(b('picks').hidden && b('code-body').hidden);
});
test('web saver suspends polling; explicit refresh only checks the unchanged public index',async()=>{
 const {get,calls,timers,storage}=launch(false,new Map(),true);
 timers[60000]();assert.equal(calls.length,0);
 assert.equal(get('rail').querySelector('img'),undefined);
 await get('refresh').click();
 assert.equal(calls.length,1);assert.equal(calls[0].options.credentials,'omit');
 assert.equal(calls[0].url,'https://example.test/dashboard/public/manifest.json');
 assert.ok(storage.has('gamepulse.web.v1.checked'));
});
test('web bundle excludes check-in and mobile layout uses responsive breakpoints',()=>{
 for(const f of ['dist/app.js','GamePulse_2.4.0_RC3_Preview.html'])assert.doesNotMatch(read(f),/chrome\.storage|act_id|getUserGameRoles|performCheck|HoYoLAB 자동|\/event\/bbs_sign_reward/);
 assert.match(read('dist/app.css'),/@media[^{]*760px/);
 assert.match(read('dist/index.html'),/width=device-width/);
});
test('expiry boundary, unknown expiry and first-used-last sorting',()=>{
 const data={expired:['gone'],codes:[{code:'GONE'},{code:'X',ends:new Date(now).toISOString()},{code:'Y',starts:new Date(now+1).toISOString()},{code:'A'},{code:'B'},{code:'C'}]};
 const records=markUsed(markUsed(['A'],'b',true),'a',true);
 assert.deepEqual(activeCodes(data,records,now).map(x=>x.code),['C','B','A']);
});
test('refresh periods and regional stream fallback',()=>{
 const opts={online:true,visible:true};
 assert.equal(due(1,21600000,opts),false);assert.equal(due(1,21600001,opts),true);
 assert.equal(due(1,300001,{...opts,live:true}),true);assert.equal(due(1,now,{...opts,visible:false}),false);
 assert.equal(due(1,now,{...opts,online:false,force:true}),false);
 const g={events:[{kind:'livestream',at:new Date(now).toISOString(),videos:{ko:'K',en:'E'}}]};
 assert.match(watchURL(g,'ko',now),/v=K$/);assert.match(watchURL(g,'ja',now),/v=E$/);
});
test('public build hides private contacts and aligns last card',()=>{
 const mail=new Element('a'),arca=new Element('a');
 contactLinks(mail,arca);
 assert.ok(mail.hidden && arca.hidden && !mail.href && !arca.href);
 const fn=read('extension/src/popup.js').match(/function fitLastGame\(\) {[\s\S]*?\n}/)[0];
 const box={clientHeight:500,lastElementChild:{offsetHeight:200},style:{getPropertyValue(){},setProperty(k,v){this[k]=v;}}};
 const fit=vm.runInNewContext('('+fn+')',{$:()=>box,inSettings:false});
 fit();assert.equal(box.style['--tail'],'282px');box.lastElementChild.offsetHeight=700;fit();assert.equal(box.style['--tail'],'0px');
});
