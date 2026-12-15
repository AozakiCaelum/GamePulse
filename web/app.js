import {$,el,icon,label,button,link,tell,toggle,text} from '../extension/src/ui.js';
import {languages} from '../extension/src/i18n.js';
import {resolvePlace,themeAt,dateText,countdown} from '../extension/src/time.js';
import {redeemLink} from '../extension/src/links.js';
import {localData} from '../extension/src/public-data.js';
import {statusLabel,cacheLabel,contactLinks,drawPickups,optionRow} from '../extension/src/features.js';
import {dictionary} from './labels.js';
import {activeCodes,markUsed,ordered,due,validFeed,loadChanged,watchURL,nextSchedule,inWindow} from './data.js';

// Injected at build time. These are reviewed public records and packaged icon paths.
const {seed,redeem,icons}=PUBLIC_ASSETS;
const ns='gamepulse.web.v1.';
function read(k){try{return JSON.parse(localStorage.getItem(ns+k));}catch{return null;}}
function write(k,v){try{localStorage.setItem(ns+k,JSON.stringify(v));}catch{tell(t('storageError'));}}
const platformLang=navigator.language?.split('-')[0];
const prefs={lang:Object.hasOwn(languages,platformLang)?platformLang:'en',theme:'dark',region:'auto',pickups:true,
  saver:navigator.connection?.saveData===true,serverMinutes:480,order:[],hidden:[],collapsed:[],active:'',...read('prefs')};
if(!Object.hasOwn(languages,prefs.lang))prefs.lang='ko';
for(const k of ['hidden','collapsed','order'])if(!Array.isArray(prefs[k]))prefs[k]=[];
const prior=read('public');
let feed=validFeed(prior) && prior.manifest.revision>=seed.manifest.revision ? prior : seed;
const lastCheck=read('lastCheck');
let lastGood=lastCheck?.revision===feed.manifest.revision ? lastCheck.good || (!lastCheck.failed && lastCheck.at) || 0 : 0;
let checked=lastCheck?.revision===feed.manifest.revision?lastCheck.at:0, failed=Boolean(checked && lastCheck.failed), busy=false;
const used=read('used')||{};
const local=location.protocol==='file:' || PREVIEW_ONLY;
let t,place,games,active,timers=[],signature='',navKey='';
const gameTitle=g=>g.names[prefs.lang]||g.names.en;
const rows=(g,now)=>activeCodes(g,used[g.id]||[],now);
function image(g,small=false) {
  if(small && prefs.saver)return el('span','initial',gameTitle(g).slice(0,1));
  const img=el('img','avatar');
  img.alt='';
  img.loading=small?'lazy':'eager';
  img.addEventListener('error',()=>img.replaceWith(el('span','initial',gameTitle(g).slice(0,1))),{once:true});
  img.src=icons[g.icon] || g.icon || icons['assets/pulse128.png'] || 'assets/pulse128.png';
  return img;
}
function updateStatus(){
  $('refresh').disabled=busy||local;
  $('refresh').hidden=local;
  text($('mode'),prefs.saver?t('saving'):'');
  const status=busy?t('syncing'):local?t('local'):failed?t('cache')+' · '+t('failed')+(lastGood?' · '+t('lastGood')+' '+dateText(lastGood,place.zone):''):checked?t('last')+' '+dateText(checked,place.zone):t('local');
  const compact=globalThis.matchMedia?.('(max-width: 480px)').matches;
  text($('status'),compact && !busy && !local && !failed && checked?dateText(checked,place.zone).slice(11,16):status);
  $('status').title=status;label($('status'),status);
}
async function refresh(force=false) {
  if(local || busy)return;
  const now=Date.now();
  if(!due(checked,now,{visible:!document.hidden,online:navigator.onLine!==false,force,saver:prefs.saver,failed,
    live:games.some(g=>inWindow(g.events,now))})){
    if(force)tell(t('networkError'));return;
  }
  busy=true;updateStatus();
  try {
    const next=await loadChanged(new URL('public/',location.href).href,feed);
    if(next!==feed){feed=next;write('public',feed);render();}
    checked=Date.now();lastGood=checked;failed=false;write('checked',checked);
  } catch {checked=Date.now();failed=true;}
  finally {write('lastCheck',{at:checked,failed,good:lastGood,revision:feed.manifest.revision});busy=false;updateStatus();}
}
function save(change) {
  Object.assign(prefs,change);write('prefs',prefs);
  render();
  if(change.saver===false) refresh();
}
function nav(now){
  const counts=games.map(g=>rows(g,now).length);
  const key=JSON.stringify(counts);
  if(key===navKey)return;
  navKey=key;
  const rail=$('rail'),pos=rail.scrollLeft,top=rail.scrollTop;
  const buttons=games.map((g,i)=>{
    const b=button('',()=>{
      save({active:g.id});window.scrollTo({top:0,behavior:'instant'});
    },'jump');
    if(g.id===active.id)b.setAttribute('aria-current','true');
    b.append(image(g,true),el('span','name',gameTitle(g)),el('span','quantity',String(counts[i])));
    return b;
  });
  rail.replaceChildren(...buttons);rail.scrollLeft=pos;rail.scrollTop=top;
  const cur=buttons.find(b=>b.hasAttribute('aria-current'));
  if(cur){
    const r=cur.getBoundingClientRect(),box=rail.getBoundingClientRect();
    if(r.right>box.right)rail.scrollLeft+=r.right-box.right;
    else if(r.left<box.left)rail.scrollLeft+=r.left-box.left;
    if(r.bottom>box.bottom)rail.scrollTop+=r.bottom-box.bottom;
    else if(r.top<box.top)rail.scrollTop+=r.top-box.top;
  }
}
function schedule(kind){
  const live=kind==='livestream',box=el('section','schedule '+kind);
  const title=el('h3'),version=el('span','version'),date=el('p','date'),clock=el('strong','timer');
  const note=el('span','certainty');
  title.append(icon(live?'live':'box'),document.createTextNode(t(live?'special':'update')));
  const watch=link('','','youtube');
  if(live){watch.append(icon('youtube'));label(watch,t('watch'));title.append(watch);}
  title.append(version);
  box.append(title,clock,date,note);
  $('schedules').append(box);
  return now=>{
    box.hidden=active.health?.[kind]?.state==='off';
    const running=live && inWindow(active.events,now);
    const event=running || nextSchedule(active.events,kind,now,place.zone);
    const at=event?Date.parse(event.at):0;
    if(live){
      const url=watchURL(active,place.region,now);
      watch.hidden=!url;if(url && watch.href!==url) watch.href=url;
    }
    text(clock,running?t('live'):event?countdown({at,dateOnly:event.dateOnly},now,place.zone):statusLabel(active,kind,now,t,failed));
    clock.classList.toggle('wait',!event);
    text(version,event && !event.maintenance && event.version!=='LIVE'?'v'+event.version:'');
    text(date,event?(event.dateOnly||dateText(at,place.zone)):'');
    text(note,event?.dateOnly?t('referenceDay'):event?.maintenance?t('maintenance'):(event?.mirror||event?.estimated)?t('estimatedTime'):'');
  };
}
function currentRow(g,c){return rows(g,Date.now()).some(x=>x.code===c.code);}
function mark(g,c,on){
  if(!currentRow(g,c)){tell(t('expired'));return;}
  used[g.id]=markUsed(used[g.id]||[],c.code,on);write('used',used);tick();
}
async function copy(g,c){
  if(!currentRow(g,c)){tell(t('expired'));return false;}
  try {await navigator.clipboard.writeText(c.code);}
  catch {
    const field=el('textarea');field.value=c.code;field.className='clipboard';document.body.append(field);
    try{field.select();if(!document.execCommand('copy'))throw Error();}
    catch{tell(t('copyFailed'));return false;}
    finally{field.remove();}
  }
  mark(g,c,true);tell(t('copied'));return true;
}
function codeRow(g,c,now){
  const li=el('li',c.rank?'used':'');
  const target=redeemLink(g,c.code,prefs.lang,place.region);
  const primary=target?link(target,'','code'):button('',()=>copy(g,c),'code');
  primary.append(el('b',null,c.code));
  if(target){
    primary.append(icon('go'));
    const follow=e=>{
      if(e.type==='auxclick' && e.button!==1)return;
      if(!currentRow(g,c)){e.preventDefault();tell(t('expired'));return;}
      if(!g.redeem){copy(g,c);return;}
      // Keep the native link active until the browser has finished opening it.
      setTimeout(()=>mark(g,c,true),0);
    };
    primary.addEventListener('click',follow);primary.addEventListener('auxclick',follow);
  }
  label(primary,t(target?'open':'copy')+' · '+c.code);
  const info=el('div','code-text');
  const exp=c.ends?Date.parse(c.ends):null;
  info.append(primary,el('small',exp && exp-now<86400000?'soon':'',exp?t('expires')+' '+dateText(exp,place.zone):t('unlimited')));
  li.append(info);
  if(c.rank)li.append(label(button(t('used'),()=>mark(g,c,false),'undo'),t('undoUsed')));
  else if(c.kind==='stream')li.append(el('span','stream-tag',t('broadcast')));
  li.append(button(t('copy')+' · '+c.code,()=>copy(g,c),'square copy','copy'));
  return li;
}
function tick(){
  if(document.hidden)return;
  const now=Date.now();
  document.documentElement.dataset.theme=themeAt(prefs.theme,now,place.zone);
  if(!active)return;
  nav(now);
  for(const fn of timers)fn(now);
  drawPickups($('picks'),active.pickups,now,{...prefs,offline:local,record:active,region:place.region,failed},place.zone,t);
  let warning=$('rc-warning');

  const info=cacheLabel(active,now,place.zone,t,failed);
  text(warning,info);warning.hidden=!info;
  const list=rows(active,now);
  const key=JSON.stringify([failed,active.health?.codes,list.map(c=>[c.code,c.rank,c.ends && Date.parse(c.ends)-now<86400000])]);
  if(key===signature)return;
  signature=key;
  text($('count'),String(list.length));
  const codes=$('codes'),offset=codes.scrollTop;
  codes.replaceChildren(...list.map(c=>codeRow(active,c,now)));
  if(!list.length)codes.append(el('li','none',failed||active.health?.codes?.state==='failed'?t('lookupFailed'):t('noCodes')));
  codes.scrollTop=offset;
}
function render(){
  t=dictionary(prefs.lang);place=resolvePlace();
  const deviceRegion=place.region;
  if(prefs.region!=='auto')place.region=prefs.region;
  document.documentElement.lang=prefs.lang==='zh'?'zh-Hans':prefs.lang;
  document.title=t('brand');
  text($('brand'),t('brand'));text($('rail-title'),t('rail'));
  for(const [id,key] of [['refresh','refresh'],['gear','settings'],['close','close'],['rail','rail'],['codes','codes']])label($(id),t(key));
  contactLinks($('contact'),$('arca'),t,deviceRegion,prefs.lang,'Web 2.4.0 RC3');
  games=ordered(feed.files.catalog,prefs).filter(g=>!prefs.hidden.includes(g.id))
    .map(g=>({...g,...localData(feed.files[g.id],place.region),redeem:redeem[g.id]}));
  active=games.find(g=>g.id===prefs.active)||games[0];
  text($('total'),String(games.length));$('game').hidden=!active;$('empty').hidden=!!active;
  text($('empty'),t('empty'));navKey='';signature='';updateStatus();
  if(active){
    $('portrait').replaceChildren(image(active));
    text($('game-name'),gameTitle(active));
    text($('subtitle'),active.names.en===gameTitle(active)?active.names.ja:active.names.en);
    text($('zone'),place.zone.replaceAll('_',' '));
    $('schedules').replaceChildren();timers=[schedule('livestream'),schedule('version')];
    $('code-panel').hidden=active.health?.codes?.state==='off';
    text($('codes-title'),t('codes'));text($('disclaimer'),t('codeNotice'));
    text($('tip'),['wuwa','hi3','silver','endfield','nte'].includes(active.id) || (active.id==='azur' && place.region==='ko')?t(active.id):t('undoHint'));
    const folded=prefs.collapsed.includes(active.id);
    $('code-body').hidden=folded;
    text($('fold'),t(folded?'expand':'collapse'));$('fold').setAttribute('aria-expanded',String(!folded));
    $('codes').scrollTop=0;
  }else $('rail').replaceChildren();
  if($('settings').open)settings();
  tick();
}
function settings(){
  const root=$('fields'),offset=root.scrollTop,focus=document.activeElement?.id;
  text($('settings-title'),t('settings'));root.replaceChildren();
  function select(key,options,title=key){
    const field=el('label','field'),box=el('select');box.id='choose-'+key;
    for(const [value,name] of Object.entries(options)){const o=el('option',null,name);o.value=value;box.append(o);}
    box.value=prefs[key];
    box.addEventListener('change',()=>save({[key]:key==='serverMinutes'?Number(box.value):box.value}));
    field.append(el('span',null,t(title)),box);root.append(field);
  }
  select('lang',languages,'language');
  select('theme',{dark:t('dark'),light:t('light'),auto:t('auto')});
  if(prefs.theme==='auto')root.append(el('p',null,t('autoHelp')));
  root.append(optionRow('pickups',prefs,t,save));
  if(prefs.pickups)select('serverMinutes',{480:'UTC+8',60:'UTC+1','-300':'UTC−5'});
  root.append(optionRow('saver',prefs,t,save),el('p',null,t('saverHelp')));
  root.append(el('h3',null,t('gameList')),el('p',null,t('orderHint')),el('p',null,t('requestGame')));
  const all=ordered(feed.files.catalog,prefs);
  all.forEach((g,i)=>{
    const row=el('div','order'),name=el('label'),check=el('input');
    check.type='checkbox';check.checked=!prefs.hidden.includes(g.id);check.id='visible-'+g.id;
    check.addEventListener('change',()=>save({hidden:toggle(prefs.hidden,g.id,!check.checked)}));
    name.append(check,document.createTextNode(gameTitle(g)));row.append(name);
    for(const [dir,step] of [['up',-1],['down',1]]){
      const j=i+step,b=button(gameTitle(g)+' · '+t(dir),()=>{
        const order=all.map(x=>x.id);[order[i],order[j]]=[order[j],order[i]];save({order});
      },'square',dir);
      b.disabled=!all[j];b.id=dir+'-'+g.id;row.append(b);
    }
    root.append(row);
  });
  root.append(button(t('releaseOrder'),()=>save({order:[]}),'reset'),el('h3',null,t('syncHeading')),el('p',null,t('policy')),el('h3',null,t('location')));
  select('region',{auto:t('device'),...languages});
  root.append(el('p',null,place.zone),el('p','copyright',t('copyright')));
  root.scrollTop=offset;if(focus)$(focus)?.focus({preventScroll:true});
}
$('fold').addEventListener('click',()=>save({collapsed:toggle(prefs.collapsed,active.id,!prefs.collapsed.includes(active.id))}));
$('gear').addEventListener('click',()=>{settings();$('settings').showModal();$('fields').scrollTop=0;});
$('close').addEventListener('click',()=>$('settings').close());
$('refresh').addEventListener('click',()=>refresh(true));
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();refresh();}});
window.addEventListener('online',()=>refresh());
render();refresh();
setInterval(tick,1000);setInterval(()=>refresh(),60000);
