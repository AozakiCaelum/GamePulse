import { optionRow } from './features.js';
import { games } from './games.js';
import { eligible, checkStatus } from './checkin.js';
import { languages } from './i18n.js';
import { $, el, picture, button, statusText, toggle } from './ui.js';

function accountDetail(t, record, entry, loading) {
  const detail = el('div', 'account-detail');
  if (!record?.enabled || record.status === 'switching') {
    detail.append(el('span', 'muted', t(record?.enabled ? 'accountPaused' : record?.status === 'relink' ? 'relink' : 'notLinked')));
    return detail;
  }
  if (loading) {
    detail.append(el('span', 'muted', t('readingAccount')));
    return detail;
  }
  if (!entry || (!entry.account && !entry.items.length)) {
    const login = entry?.accountState === 'login' || entry?.gameState === 'login';
    const message = login ? 'signInNeeded' : entry?.gameState === 'empty' ? 'noGameId' : 'accountUnavailable';
    detail.append(el('span', 'identity-warning', t(message)));
    return detail;
  }
  const profile = el('div', 'account-number');
  profile.append(el('span', 'muted', 'HoYoLAB ID'));
  profile.append(entry.account ? el('bdi', 'masked', entry.account) : el('span', 'muted', t('noData')));
  const uids = el('div', 'game-numbers');
  for (const item of entry.items) {
    const line = el('div', 'game-number');
    line.append(el('span', 'muted', item.region ? t(item.region) + ' · UID' : 'UID'),
      el('bdi', 'masked', item.uid));
    uids.append(line);
  }
  if (!entry.items.length) {
    uids.append(el('span', 'identity-warning', t(entry.gameState === 'empty' ? 'noGameId' : 'gameIdUnavailable')));
  }
  detail.append(profile, uids);
  return detail;
}

export function drawSettings({ prefs, t, place, records, save, check, labels, reloadLabels }) {
  const root = $('settings');
  const previous = root.scrollTop;
  const focus = root.contains(document.activeElement) ? document.activeElement.id : null;
  const lang = prefs.lang;
  const names = game => game.names[lang] || game.names.en;
  const appearance = el('section', 'setting-panel');

  function field(key, options) {
    const row = el('label', 'field');
    const select = el('select');
    select.id = 'choose-' + key;
    for (const [value, title] of Object.entries(options)) {
      const option = el('option', null, title);
      option.value = value;
      select.append(option);
    }
    select.value = prefs[key];
    select.addEventListener('change', () => save({ [key]: key === 'serverMinutes' ? Number(select.value) : select.value }));
    row.append(el('span', null, t(key === 'lang' ? 'language' : key)), select);
    appearance.append(row);
  }

  field('lang', languages);
  field('theme', { dark: t('dark'), light: t('light'), auto: t('auto') });
  if (prefs.theme === 'auto') appearance.append(el('p', null, t('autoHelp')));

  appearance.append(optionRow('pickups',prefs,t,save));
  if (prefs.pickups) field('serverMinutes', {480:'UTC+8',60:'UTC+1','-300':'UTC−5'});

  const accounts = el('section', 'setting-panel');
  const linked = eligible.filter(g => records[g.id]?.enabled);
  const switching = linked.some(g => records[g.id].status === 'switching');
  const heading = el('div', 'accounts-heading');
  heading.append(el('h2', null, t('accounts')));
  if (linked.length && !switching) {
    const reload = button(t('readAgain'), reloadLabels, 'square', 'refresh');
    reload.id = 'reload-accounts';
    reload.disabled = labels === null;
    heading.append(reload);
  }
  accounts.append(heading, el('p', null, t('accountHelp')));
  if (switching) accounts.append(el('p', null, t('switchHelp')));
  if (linked.length) {
    const group = el('div', 'buttons');
    group.append(button(t('switch'), () => check('switch')));
    if (switching) group.append(button(t('resume'), () => check('resume'), 'text-action primary'));
    group.append(button(t('unlinkAll'), () => check('unlinkAll')));
    accounts.append(group);
  }
  const checkList = el('ul');
  for (const game of eligible) {
    const li = el('li', 'account');
    const info = el('span', 'account-name', names(game));
    const record = records[game.id];
    const status = checkStatus(record, Date.now());
    if (record?.enabled) {
      const small = el('small', status === 'done' ? 'done' : 'error', statusText(record, status, t));
      info.append(small);
    }
    const action = record?.enabled ? 'unlink' : 'link';
    const b = button(t(action), () => check(action, game.id));
    b.id = 'account-' + game.id;
    b.disabled = switching && action === 'link';
    li.append(picture(game), info, accountDetail(t, record, labels?.[game.id], labels === null), b);
    checkList.append(li);
  }
  accounts.append(checkList);

  const manage = el('section', 'setting-panel');
  manage.append(el('h2', null, t('gameList')), el('p', null, t('orderHint')),
    el('p', 'request-game', t('requestGame')));
  const list = el('ul');
  prefs.order.forEach((id, index) => {
    const game = games.find(entry => entry.id === id);
    const li = el('li', 'order-line');
    const name = el('label');
    const visible = el('input');
    visible.type = 'checkbox';
    visible.id = 'show-' + id;
    visible.checked = !prefs.hidden.includes(id);
    visible.addEventListener('change', () => save({ hidden: toggle(prefs.hidden, id, !visible.checked) }));
    name.append(visible, picture(game), document.createTextNode(names(game)));
    li.append(name);
    for (const [symbol, step] of [['up', -1], ['down', 1]]) {
      const target = index + step;
      const move = button(names(game) + ' · ' + t(symbol), () => {
        const order = prefs.order.slice();
        [order[index], order[target]] = [order[target], order[index]];
        save({ order });
      }, 'square', symbol);
      move.id = symbol + '-' + id;
      move.disabled = target < 0 || target >= prefs.order.length;
      li.append(move);
    }
    list.append(li);
  });
  const reset = button(t('releaseOrder'), () => save({ order: games.map(g => g.id) }), 'text-action primary');
  reset.id = 'release-order';
  manage.append(reset, list);

  const geo = el('section', 'setting-panel');
  geo.append(el('h2', null, t('location')), el('p', null, languages[place.region] + ' · ' + place.zone),
    el('p', null, t('geoInfo')));
  const ipRow = el('label', 'field');
  const ip = el('input');
  ip.type = 'checkbox';
  ip.checked = prefs.ipRegion;
  ip.id='choose-ipRegion';
  ip.addEventListener('change',async()=>{
    const grant={origins:['https://ipwho.is/*']};
    const enable=ip.checked;
    ip.disabled=true;
    try{
      if(enable && !await chrome.permissions.request(grant)){ip.checked=false;return;}
      if(!enable)await chrome.permissions.remove(grant);
      save({ipRegion:enable});
    }catch{ip.checked=prefs.ipRegion;}
    finally{ip.disabled=false;}
  });
  ipRow.append(ip, document.createTextNode(t('ipRegion')));
  geo.append(ipRow);
  const data = el('section', 'setting-panel');
  data.append(el('h2', null, t('syncHeading')), el('p', null, t('syncHelp')), el('p', 'expiry-help', t('expiryHelp')));
  root.replaceChildren(appearance, accounts, manage, data, geo, el('p','copyright',t('copyright')));
  root.scrollTop = previous;
  if (focus) $(focus)?.focus({ preventScroll: true });
}
