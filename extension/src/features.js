import { currentAndNext } from './public-data.js';
import { dateText } from './time.js';
import { el, button } from './ui.js';

export function contactLinks(email, arca) {
  email.hidden = arca.hidden = true;
}
export function optionRow(key, prefs, t, save) {
  const row = el('label','field');
  const input = el('input','toggle');
  input.type = 'checkbox';
  input.id = 'choose-'+key;
  input.checked = prefs[key];
  input.addEventListener('change',()=>save({[key]:input.checked}));
  row.append(el('span',null,t(key)),input);
  return row;
}
export function statusLabel(data,field,now,t,failed=false){
  const entry=data?.health?.[field];
  if(failed || entry?.state==='failed')return t('lookupFailed');
  if(!entry || now-Date.parse(entry.checked)>86400000)return t('unchecked');
  if(field==='current' && entry.state==='none')return t('noActive');
  return t(entry.state==='pending'?'pendingDate':'unchecked');
}
export function cacheLabel(data,now,zone,t,failure){
  const values=Object.values(data?.health||{});
  const old=values.filter(v=>v.state==='failed'||now-Date.parse(v.checked)>86400000);
  if(!failure && !old.length)return '';
  const times=(failure?values:old).map(v=>v.good).filter(Boolean).map(Date.parse);
  const stamp=times.length?Math.min(...times):Date.parse(data?.snapshot);
  return [failure||old.some(v=>v.state==='failed')?t('lookupFailed'):'',stamp?t('lastGood')+' '+dateText(stamp,zone):''].filter(Boolean).join(' · ');
}
export function lineup(rows, now, lang, offset=480) {
  const groups=currentAndNext(rows,now,offset);
  return ['current','next'].map(kind=>{
    const seen=new Set(), entries=[];
    for (const p of groups[kind]) {
      const shift=p.server ? (480-offset)*60000 : 0;
      const date=kind==='current' ? p.ends : p.starts;
      const at=date && !p.startDay ? Date.parse(date)+(kind==='next' && p.globalStart?0:shift) : null;
      for(const c of p.characters){
        const name=c.names[lang] || c.names.en;
        if(!name)continue;
        if(seen.has(c.names.en||name)) continue;
        seen.add(c.names.en||name);
        entries.push({name,image:c.image,face:c.face,at,day:p.startDay,after:!!p.globalStart&&kind==='next'});
      }
    }
    return {kind,entries};
  });
}
export function drawPickups(root, rows, now, prefs, zone, t) {
  const data=prefs.record;
  root.hidden = !prefs.pickups || data?.mode==='off';
  if(root.hidden){if(root._lineup){root.replaceChildren();root._lineup=null;}return;}
  const groups=lineup(rows?.filter(p=>!p.region || p.region===prefs.region),now,prefs.lang,prefs.serverMinutes);
  const key=JSON.stringify([groups,prefs.lang,zone,prefs.saver,prefs.offline,data?.mode,data?.health,prefs.failed,['current','next'].map(k=>statusLabel(data,k,now,t,prefs.failed))]);
  if(root._lineup===key) return;
  root._lineup=key;
  root.replaceChildren();
  for(const {kind,entries} of groups){
    if(data?.health?.[kind]?.state==='off')continue;
    const row=el('div','pick-line '+kind);
    const title=el('strong','pick-title',t(data?.mode==='items'?(kind==='current'?'itemNow':'itemNext'):(kind==='current'?'pickNow':'pickNext')));
    const list=el('div','pick-list');
    row.append(title,list);
    if(!entries.length) list.append(el('span','pick-empty',statusLabel(data,kind,now,t,prefs.failed)));
    const dateLabel=t(kind==='current'?'pickEnd':entries.length&&entries.every(x=>x.after)&&!data?.events?.some(e=>e.launch&&Date.parse(e.at)===entries[0]?.at)?'estimatedStart':'pickStart');
    const common=entries.length && entries[0].at && entries.every(x=>x.at===entries[0].at);
    const chips=entries.map(({name,image,face,at,day},i)=>{
      const chip=el('span','pick-chip');
      if(image && !prefs.saver && !prefs.offline){
        const img=el('img');
        img.alt=''; img.loading='lazy'; img.referrerPolicy='no-referrer';
        const crop=el('span','portrait-crop');
        if(face){
          const [x,y,side]=face;
          img.style.width=100/side+'%';
          img.style.height='auto';
          img.style.left=(50-100*x/side)+'%';
          img.style.top='50%';
          img.style.transform='translateY(-'+100*y+'%)';
        }
        img.addEventListener('error',()=>crop.remove(),{once:true});
        crop.append(img);
        img.src=image;
        chip.append(crop);
      }
      chip.append(el('span',null,name));
      if(day)chip.append(el('small',null,dateLabel+' '+day+(data?.events?.some(e=>e.maintenance)?' '+t('afterPatch'):'')));
      if(at) {
        chip.title=dateLabel+' '+dateText(at,zone);
        if(!common) chip.append(el('small',null,chip.title));
      }
      chip.hidden=i>=5;
      list.append(chip);
      return chip;
    });
    if(chips.length>5){
      const more=button('+'+(chips.length-5),()=>{
        const expand=more.getAttribute('aria-expanded')!=='true';
        for(const chip of chips.slice(5)) chip.hidden=!expand;
        more.textContent=expand?t('pickLess'):'+'+(chips.length-5);
        more.setAttribute('aria-expanded',String(expand));
      },'pick-more');
      more.setAttribute('aria-expanded','false');
      more.title=t('pickAll')+' · '+entries.length;
      list.append(more);
    }
    if(common) list.append(el('small','pick-time',dateLabel+' '+dateText(entries[0].at,zone)));
    root.append(row);
  }
}
