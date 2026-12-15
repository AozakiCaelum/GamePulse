import test from 'node:test';
import assert from 'node:assert/strict';
import {drawSettings} from '../extension/src/settings.js';
import {preferences} from '../extension/src/model.js';
import {trans,languages} from '../extension/src/i18n.js';
import {rewardDay} from '../extension/src/checkin.js';
class Element {
  constructor(tag,text=''){ this.tag=tag; this.children=[]; this.textContent=text; this.listeners={}; }
  append(...kids){this.children.push(...kids);}
  replaceChildren(...kids){this.children=kids;}
  get childElementCount(){return this.children.length;}
  contains(){return false;}
  addEventListener(event,callback){this.listeners[event]=callback;}
  setAttribute(){}
  all(){return [this,...this.children.flatMap(c=>c.all())];}
}
test('Only one shared account control and per-game opt-ins in all four languages',t=>{
  const root=new Element('main');
  globalThis.document={getElementById:()=>root,createElement:n=>new Element(n),
    createElementNS:(_,n)=>new Element(n),createTextNode:text=>new Element('text',text)};
  t.after(()=>{delete globalThis.document;});
  for(const lang of Object.keys(languages)){
    const translate=trans(lang);
    const calls=[];
    const state={prefs:preferences({lang}),t:translate,place:{region:'ko',zone:'Asia/Seoul'},
      records:{genshin:{enabled:true,day:rewardDay(Date.now()),status:'done'}},
      labels:{genshin:{account:'95****42',items:[{uid:'898987654',region:'serverAsia'}]}},
      check:(...args)=>calls.push(args),save:patch=>{state.prefs=preferences({...state.prefs,...patch});},reloadLabels:()=>{}};
    drawSettings(state);
    const byText=s=>root.all().find(n=>n.textContent===s);
    const byId=s=>root.all().find(n=>n.id===s);
    assert.equal(byId('choose-pickups').checked,true);
    assert.equal(byId('choose-serverMinutes').value,480);
    byId('choose-serverMinutes').value='-300';
    byId('choose-serverMinutes').listeners.change();
    assert.equal(state.prefs.serverMinutes,-300);
    byId('choose-pickups').checked=false;
    byId('choose-pickups').listeners.change();drawSettings(state);
    assert.equal(byId('choose-pickups').checked,false);
    assert.equal(byId('choose-serverMinutes'),undefined);
    assert.ok(byText(translate('copyright')));
    assert.ok(byText('898987654'));assert.ok(byText('95****42'));
    assert.ok(byText(translate('accountHelp')));
    assert.equal(root.all().filter(n=>n.textContent===translate('switch')).length,1);
    assert.equal(root.all().filter(n=>n.className==='linked-role').length,0);
    assert.ok(!byText(translate('resume')));
    assert.equal(byId('account-genshin').textContent,translate('unlink'));
    assert.equal(byId('account-hi3').textContent,translate('link'));
    byId('account-genshin').listeners.click();
    byId('account-hi3').listeners.click();
    byText(translate('switch')).listeners.click();
    assert.deepEqual(calls,[['unlink','genshin'],['link','hi3'],['switch']]);
    state.records.genshin.status='switching';
    drawSettings(state);
    assert.ok(!byText('898987654'));assert.ok(!byText('95****42'));
    assert.equal(byId('account-hi3').disabled,true);
    byText(translate('resume')).listeners.click();
    assert.deepEqual(calls.at(-1),['resume']);
    state.records.hi3={enabled:false,status:'relink'};
    state.records.genshin.status='done';
    drawSettings(state);
    assert.ok(byText(translate('relink')));assert.equal(byId('account-hi3').disabled,false);
  }
});
