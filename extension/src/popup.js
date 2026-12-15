import {statusLabel,cacheLabel} from './features.js';
import { drawPickups, contactLinks } from './features.js';
import { useCatalog, channelUrl, redeemLink, sourcesFor } from './games.js';
import { STORE, PREFS, CHECKS, LOCATION, emptyState, preferences, shownGames, isCodeSource,
  eventsFor, nextEvent, visibleCodes, unseen } from './model.js';
import { DAY } from './parsers.js';
import { liveEvent } from './video.js';
import { resolvePlace, dateText, countdown, themeAt } from './time.js';
import { checkStatus, eligible } from './checkin.js';
import { $, el, icon, text, picture, label, button, link, tell, statusText, toggle } from './ui.js';
import { trans } from './i18n.js';
import { drawSettings } from './settings.js';

let prefs = preferences();
let state = emptyState();
let records = {};
let place = resolvePlace();
let t = trans(prefs.lang);
let busy = false;
let refreshError = '';
let timer;
let inSettings = false;
const VIEW = 'pulse.view';
let restored = false;
let lastView = '';
let innerOffset = 0;
let activeId;
const scrolls = new Map();
const cards = new Map();
const sessionMarks = new Map();
const reading = new Map();
let labels = {};
let selection = '';
let revision = 0;

// A separate key avoids rebuilding the popup during a scroll or a link click.
function remember(id = activeId) {
  const view = cards.get(id);
  if (inSettings || !view) return Promise.resolve();
  const data = { id, codeScroll: view.codes.scrollTop };
  if (lastView === JSON.stringify(data)) return Promise.resolve();
  lastView = JSON.stringify(data);
  return chrome.storage.local.set({ [VIEW]: data }).catch(() => { lastView = ''; });
}

function updateLabels(force = false) {
  const linked = eligible.filter(g => records[g.id]?.enabled);
  const key = !inSettings || document.hidden || linked.some(g => records[g.id].status === 'switching') ? '' :
    linked.map(({ id }) => {
      const r = records[id];
      return [id, r.token, r.status === 'login' ? 'login' : 'ready'].join('/');
    }).join('|');
  if (!force && key === selection) return;
  selection = key;
  const request = ++revision;
  labels = key ? null : {};
  if (!key) return;
  // Discard late responses after closing Settings, unlinking, or switching accounts.
  chrome.runtime.sendMessage({ target: 'worker', action: 'accounts' })
    .catch(() => null)
    .then(result => {
      if (!inSettings || revision !== request) return;
      labels = result?.ok && result.labels ? result.labels : {};
      render();
    });
}

function reloadLabels() {
  updateLabels(true);
  render();
}

async function send(message) {
  try {
    const result = await chrome.runtime.sendMessage({ target: 'worker', ...message });
    if (!result?.ok) throw Error(result?.error || 'No response');
    return true;
  } catch (error) {
    if (message.action === 'refresh') refreshError = String(error.message || error).slice(0, 160);
    else tell(t('failed'));
    return false;
  }
}

function save(patch) {
  prefs = preferences({ ...prefs, ...patch });
  render();
  send({ action: 'prefs', patch }).then(ok => { if (!ok) load(); });
}

async function check(op, id) {
  const ok = await send({ action: 'check', op, id, lang: prefs.lang });
  if (!ok && inSettings) reloadLabels();
}

async function refresh(force) {
  if (busy) return;
  busy = true;
  refreshError = '';
  header();
  await send({ action: 'refresh', force });
  busy = false;
  await load();
}

function header() {
  const now = Date.now();
  document.documentElement.lang = prefs.lang === 'zh' ? 'zh-Hans' : prefs.lang;
  document.documentElement.dataset.theme = themeAt(prefs.theme, now, place.zone);
  text($('brand'), t(inSettings ? 'settings' : 'brand'));
  $('gear').hidden = $('refresh').hidden = $('logo').hidden = inSettings;
  $('status').hidden = inSettings;
  $('back').hidden = !inSettings;
  $('refresh').disabled = busy;
  label($('refresh'), t('refresh'));
  label($('gear'), t('settings'));
  label($('back'), t('back'));
  const shown = shownGames(prefs);
  const keys = new Set(shown.flatMap(sourcesFor));
  const feeds = [...keys].map(key => state.sources[key]).filter(Boolean);
  const last = Math.max(0, ...feeds.filter(source => source.data?.codes).map(source => source.success || 0));
  const errors = [...keys].filter(key => state.sources[key]?.error);
  const reasons = errors.map(key => state.sources[key].error);
  const status = $('status');
  status.classList.toggle('warning', !busy && Boolean(refreshError || errors.length || state.publicData?.error));
  let message = last ? t('last') + ' ' + dateText(last, place.zone) : place.zone;
  if (errors.length === feeds.length && errors.length) {
    if (reasons.every(s => /^collector:|receiving end does not exist|collector unavailable/i.test(s))) message = t('collectorError');
    else if (reasons.every(s => /timeout|timed out/i.test(s))) message = t('timeoutError');
    else if (reasons.every(s => /failed to fetch|networkerror|network error/i.test(s))) message = t('networkError');
    else message = t('sourcesError');
  } else if (errors.length) message = t('stale') + ' (' + errors.length + ') · ' + message;
  if (state.publicData?.error) message=t('feedError')+' · '+message;
  if (refreshError) message = t('workerError');
  const details = errors.slice(0, 5).map(key => key + ' · ' + state.sources[key].error);
  status.title = busy ? '' : [message, refreshError, ...details].filter(Boolean).join('\n');
  text(status, busy ? t('syncing') : message);
  contactLinks($('contact'), $('arca'), t, place.region, prefs.lang, chrome.runtime.getManifest().version_name || chrome.runtime.getManifest().version);
}

// Read only codes actually in view. Collapsed games and off-screen rows retain the alert.
// Keep the marker visible for the rest of this visit so opening the popup explains “!”.
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const row = entry.target;
    clearTimeout(reading.get(row));
    reading.delete(row);
    if (entry.intersectionRatio < 0.65 || !entry.isIntersecting || document.hidden || inSettings) continue;
    const handle = setTimeout(() => {
      reading.delete(row);
      if (!row.isConnected || inSettings || document.hidden || row.closest('[hidden]')) return;
      observer.unobserve(row);
      send({ action: 'read', id: row.dataset.game, codes: [row.dataset.code] });
    }, 1100);
    reading.set(row, handle);
  }
}, { threshold: [0, 0.65, 1] });

function clearObserver() {
  observer.disconnect();
  for (const handle of reading.values()) clearTimeout(handle);
  reading.clear();
}

function markAll(game) {
  const codes = [...(sessionMarks.get(game.id) || [])];
  send({ action: 'read', id: game.id, codes }).then(ok => {
    if (!ok) return;
    sessionMarks.delete(game.id);
    render();
  });
}

function isValid(game, row) {
  if (visibleCodes(state, game, Date.now()).some(item => item.code === row.code)) return true;
  tell(t('expired'));
  tick();
  return false;
}

async function copyCode(game, row, control) {
  if (!isValid(game, row)) return false;
  remember(game.id);
  try {
    await navigator.clipboard.writeText(row.code);
  } catch {
    const selection = window.getSelection();
    try {
      const range = document.createRange();
      range.selectNodeContents(control.closest('li').querySelector('.code b'));
      selection.removeAllRanges();
      selection.addRange(range);
      if (!document.execCommand('copy')) throw Error('Copy failed');
    } catch {
      tell(t('copyFailed'));
      return false;
    } finally {
      selection?.removeAllRanges();
    }
  }
  if (!await send({ action: 'code', op: 'copy', id: game.id, code: row.code.toUpperCase() })) return false;
  tell(t('copied'));
  control.replaceChildren(icon('check'));
  control.classList.add('copy-ok');
  setTimeout(() => {
    control.replaceChildren(icon('copy'));
    control.classList.remove('copy-ok');
  }, 1300);
  return true;
}

function codeItem(game, row, now) {
  const id = row.code.toUpperCase();
  const li = el('li', 'code-item');
  li.dataset.game = game.id;
  li.dataset.code = id;
  const data = el('div', 'code-data');
  const url = redeemLink(game, row.code, prefs.lang, place.region);
  const copy = button(t('copy') + ' · ' + row.code, () => copyCode(game, row, copy), 'square', 'copy');
  const action = url ? link(url, '', 'code') : button('', () => copyCode(game, row, copy), 'code');
  label(action, row.code + ' · ' + t(url ? 'redeem' : 'copy'));
  action.append(el('b', null, row.code));
  if (url) {
    action.append(icon('go'));
    const open = async event => {
      if (event.type === 'auxclick' && event.button !== 1) return;
      event.preventDefault();
      if (!isValid(game, row)) return;
      const saved = remember(game.id);
      if (!game.redeem && !await copyCode(game, row, copy)) return;
      await saved;
      if (isValid(game, row)) await send({ action: 'code', op: 'open', id: game.id, code: id,
        background: event.ctrlKey || event.metaKey || event.button === 1,
        newWindow: event.shiftKey && !event.ctrlKey && !event.metaKey });
    };
    action.addEventListener('click', open);
    action.addEventListener('auxclick', open);
  }
  const expiry = el('span', 'expiry', row.ends ? t('expires') + ' ' + dateText(row.ends, place.zone, true) : t('unlimited'));
  expiry.classList.toggle('soon', Boolean(row.ends && row.ends - now < DAY));
  data.append(action, expiry);
  li.append(data);
  if (row.kind === 'stream') li.append(el('span', 'stream-tag', t('broadcast')));
  if (row.usedRank) {
    li.classList.add('used');
    const undo = button(t('used'), () => send({ action: 'code', op: 'undo', id: game.id, code: id }), 'used-tag');
    undo.prepend(icon('check'));
    label(undo, t('used') + ' · ' + t('undoUsed') + ' · ' + row.code);
    li.append(undo);
  }
  li.append(copy);
  if (!row.usedRank && sessionMarks.get(game.id)?.has(id)) {
    li.classList.add('unread');
    if (state.unread?.[game.id]?.includes(id)) observer.observe(li);
  }
  return li;
}

function checkPanel(game, status, reason) {
  const group = el('div', 'sign');
  if (['unlinked', 'relink'].includes(status) && Object.values(records).some(record => record.status === 'switching')) {
    status = 'switching';
    reason = t('switching');
  }
  const open = () => status === 'switching' ? showSettings(true) : check('link', game.id);
  const sign = button('', open, 'connect');
  sign.disabled = status === 'pending';
  sign.append(icon('link'), document.createTextNode(reason), icon('go'));
  group.append(sign);
  if (!['pending', 'unlinked', 'switching', 'relink'].includes(status)) {
    group.append(button(t('retry'), () => check('retry', game.id), 'retry'));
  }
  return group;
}

function schedule(kind) {
  const box = el('div', 'schedule');
  const heading = el('h3');
  const version = el('span', 'version');
  heading.append(icon(kind === 'livestream' ? 'live' : 'box'), document.createTextNode(t(kind === 'livestream' ? 'special' : 'update')), version);
  const date = el('span', 'date');
  const timer = el('strong', 'timer');
  const certainty = el('span', 'certainty');
  box.append(heading, date, timer, certainty);
  return { box, heading, version, date, timer, certainty };
}

function gameCalendar(event){return event.game==='hi3' && event.certainty!=='confirmed';}

function scheduleText(view, event, now, active, error) {
  view.box.classList.toggle('active', active);
  view.timer.classList.toggle('wait', !event);
  text(view.version, event?.version && !event.maintenance && event.version!=='LIVE' ? 'v' + event.version : '');
  view.date.hidden = !event || Boolean(event.unknownStart);
  let note = '';
  if (event) {
    text(view.date, event.dateOnly || dateText(event.at, place.zone));
    text(view.timer, active ? t('live') : countdown(event, now, place.zone));
    if (event.maintenance) note=t('maintenance');
    else if (event.dateOnly) note = t(gameCalendar(event) ? 'referenceDay' : 'dateOnly');
    else if (event.certainty === 'estimated') note = t('expected');
    else if (event.certainty === 'announced') note = t('estimatedTime');
  } else {
    text(view.timer, t(error ? 'noData' : busy ? 'loading' : 'pendingDate'));
  }
  view.certainty.hidden = !note;
  text(view.certainty, note);
}

function highlight(id) {
  activeId = id;
  const jump = cards.get(id)?.jump;
  if (jump) {
    const rail = $('index');
    const d = jump.getBoundingClientRect(), area = rail.getBoundingClientRect();
    if (d.top < area.top) rail.scrollTop += d.top - area.top;
    else if (d.bottom > area.bottom) rail.scrollTop += d.bottom - area.bottom;
  }
  for (const view of cards.values()) {
    if (view.game.id === id) view.jump.setAttribute('aria-current', 'true');
    else view.jump.removeAttribute('aria-current');
  }
}

function fitLastGame() {
  const main = $('games'), last = main.lastElementChild;
  if (!last || inSettings) return;
  const room = Math.max(0, main.clientHeight - 18 - last.offsetHeight);
  const value = room + 'px';
  if (main.style.getPropertyValue('--tail') !== value) main.style.setProperty('--tail', value);
}
const tailObserver = new ResizeObserver(fitLastGame);

function goToGame(id) {
  innerOffset = 0;
  if (prefs.collapsed.includes(id)) save({ collapsed: toggle(prefs.collapsed, id, false) });
  const card = cards.get(id);
  if (!card) return;
  const main = $('games');
  fitLastGame();
  main.scrollTop = card.section.offsetTop - 9;
  highlight(id);
  remember();
}

function highlightAtScroll() {
  const main = $('games');
  if (inSettings || !cards.size || main.scrollHeight <= main.clientHeight) return;
  const atBottom = main.scrollTop + main.clientHeight >= main.scrollHeight - 1;
  const current = cards.get(activeId);
  if (atBottom && current && current.section.offsetTop >= main.scrollTop - 10) return;
  const top = [...cards.values()].find(v => v.section.offsetTop + v.section.offsetHeight > main.scrollTop + 32);
  if (top && top.game.id !== activeId) {
    highlight(top.game.id);
    remember();
  }
}

function createCard(game) {
  const section = el('section', 'game');
  section.dataset.game = game.id;
  section.id = 'game-' + game.id;
  const collapsed = prefs.collapsed.includes(game.id);
  const toggleBtn = button('', () => {
    activeId = game.id;
    remember(game.id);
    save({ collapsed: toggle(prefs.collapsed, game.id, !collapsed) });
    if (collapsed) goToGame(game.id);
    cards.get(game.id).section.querySelector('.game-toggle').focus({ preventScroll: true });
  }, 'game-toggle');
  toggleBtn.setAttribute('aria-expanded', String(!collapsed));
  toggleBtn.setAttribute('aria-controls', 'panel-' + game.id);
  const jump = button('', () => goToGame(game.id), 'jump');
  jump.dataset.game = game.id;
  jump.setAttribute('aria-controls', section.id);
  const avatar = el('span', 'avatar');
  avatar.append(picture(game));
  const play = el('span', 'play');
  play.title = t('live');
  play.append(icon('play'));
  avatar.append(play);
  const attention = el('span', 'attention', '!');
  label(attention, t('newCodes'));
  avatar.append(attention);
  const title = el('span', 'game-title', game.names[prefs.lang] || game.names.en);
  const summary = el('span', 'jump-info');
  const sub = el('small');
  summary.append(el('span', null, title.textContent), sub);
  jump.append(avatar, summary);
  $('index').append(jump);
  toggleBtn.append(title);
  const record = records[game.id];
  const status = checkStatus(record, Date.now());
  const reason = statusText(record, status, t);
  if (game.check) {
    avatar.title = reason;
    avatar.setAttribute('aria-label', reason);
    avatar.classList.add(status === 'done' ? 'done' : 'error');
    if (status === 'done') {
      const complete = el('span', 'success');
      complete.append(icon('check'), document.createTextNode(reason));
      toggleBtn.append(complete);
    }
  }
  toggleBtn.append(icon('down'));
  const body = el('div', 'game-body');
  body.id = 'panel-' + game.id;
  body.hidden = collapsed;
  if (game.check && status !== 'done') body.append(checkPanel(game, status, reason));
  const pair = el('div', 'pair');
  const live = schedule('livestream');
  const version = schedule('version');
  pair.append(live.box, version.box);
  const watch = game.channels ? link(channelUrl(game, place.region) + '/streams', '', 'youtube') : null;
  if (watch) {
    watch.append(icon('youtube'));
    label(watch, title.textContent + ' · ' + t('watch'));
    live.heading.insertBefore(watch, live.version);
  }
  const codeHead = el('div', 'code-head');
  const count = el('span', 'count');
  const read = button(t('mark'), () => markAll(game), 'read');
  codeHead.append(el('h3', null, t('codes')), count, el('small', 'code-notice', t('codeNotice')), read);
  const codes = el('ul', 'codes');
  codes.tabIndex = 0;
  codes.addEventListener('scroll', () => {
    if (!codes.isConnected || !codes.clientHeight || inSettings) return;
    if (scrolls.get(game.id) === codes.scrollTop) return;
    scrolls.set(game.id, codes.scrollTop);
    remember(game.id);
  }, { passive: true });
  codes.setAttribute('aria-label', title.textContent + ' · ' + t('codes'));
  const empty = el('p', 'empty');
  const picks = el('div', 'picks');
  const cache=el('p','pick-time');
  body.append(pair, cache, picks, codeHead, codes, empty);
  if (game.id === 'azur' && place.region === 'ko') body.append(el('p', 'short-note', t('azur')));
  if (['wuwa', 'hi3', 'silver', 'endfield', 'nte'].includes(game.id)) body.append(el('p', 'short-note', t(game.id)));
  section.append(toggleBtn, body);
  cards.set(game.id, { game, status, section, jump, sub, collapsed, play, attention, live, version, watch, cache, picks, codeHead, count, read, codes, empty, signature: null });
  return section;
}

function updateCard(view, now) {
  const { game, codes } = view;
  const record=state.publicData?.feed?.files[game.id];
  const failed=!!state.publicData?.error;
  if (!view.collapsed) drawPickups(view.picks, record?.pickups, now, {...prefs,record,region:place.region,failed}, place.zone, t);

  const note=cacheLabel(record,now,place.zone,t,failed);
  text(view.cache,note);view.cache.hidden=!note;
  const live = liveEvent(state, game, place, now);
  view.play.hidden = !live;
  const events = eventsFor(state, game).filter(event => !event.region || event.region === place.region);
  if (view.watch) {
    const video = state.sources['video/' + game.id]?.data;
    const upcoming = video?.region === place.region && video.events?.find(e =>
      e.kind === 'livestream' && e.at > now && !e.end && e.url);
    const clips = nextEvent(events, 'livestream', now, place.zone)?.videos;
    const clip = clips?.[place.region] || clips?.en;
    const url = live?.url || upcoming?.url || (clip ? 'https://www.youtube.com/watch?v=' + clip : channelUrl(game, place.region) + '/streams');
    if (view.watch.href !== url) view.watch.href = url;
  }
  const fail = key => Boolean(state.sources[key]?.error);
  const videoError = fail('video/' + game.id);
  const schedules = sourcesFor(game).filter(k => /^(calendar$|releases$|impactNews\/|planetNews\/|pickup\/)/.test(k));
  const patchError = schedules.length > 0 && schedules.every(fail);
  scheduleText(view.live, live || nextEvent(events, 'livestream', now, place.zone), now, Boolean(live), videoError && (!game.fans || fail('calendar')));
  scheduleText(view.version, nextEvent(events, 'version', now, place.zone), now, false, patchError);
  for(const [box,key,err] of [[view.live,'livestream',videoError && (!game.fans || fail('calendar'))],[view.version,'version',patchError]]){
    box.box.hidden=record?.health?.[key]?.state==='off';
    if(!busy && box.timer.classList.contains('wait'))text(box.timer,statusLabel(record,key,now,t,err||failed));
  }
  view.codeHead.hidden=record?.health?.codes?.state==='off';
  const list = view.codeHead.hidden?[]:visibleCodes(state, game, now);
  const marks = sessionMarks.get(game.id) || new Set();
  for (const row of list) if (row.usedRank) marks.delete(row.code.toUpperCase());
  const hasNew = list.some(row => marks.has(row.code.toUpperCase()));
  view.attention.hidden = view.read.hidden = !hasNew;
  view.jump.classList.toggle('on-air', Boolean(live));
  view.jump.classList.toggle('with-news', hasNew);
  text(view.sub, live ? t('live') : hasNew ? t('newCodes') : view.collapsed ? t('folded') : t('codes') + ' ' + list.length);
  view.empty.hidden = view.codeHead.hidden || Boolean(list.length);
  const unavailable = sourcesFor(game).filter(isCodeSource).some(fail);
  text(view.empty, t(unavailable || failed || record?.health?.codes?.state==='failed' ? 'lookupFailed' : busy ? 'loading' : 'noCodes'));
  codes.hidden = !list.length;
  text(view.count, String(list.length));
  const signature = JSON.stringify(list.map(row => [row.code, row.kind, row.ends, row.usedRank, row.ends && row.ends - now < DAY]));
  if (signature === view.signature) return;
  const offset = view.signature ? codes.scrollTop : scrolls.get(game.id) || 0;
  view.signature = signature;
  for (const old of codes.children) {
    observer.unobserve(old);
    clearTimeout(reading.get(old));
    reading.delete(old);
  }
  codes.replaceChildren(...list.map(row => codeItem(game, row, now)));
  codes.scrollTop = offset;
  if (codes.clientHeight) scrolls.set(game.id, codes.scrollTop);
}

function tick() {
  clearTimeout(timer);
  const now = Date.now();
  document.documentElement.dataset.theme = themeAt(prefs.theme, now, place.zone);
  if (!inSettings) {
    for (const view of cards.values()) {
      if (view.game.check && view.status !== checkStatus(records[view.game.id], now)) return render();
      updateCard(view, now);
    }
  }
  timer = setTimeout(tick, 1000 - Date.now() % 1000);
}

function render() {
  t = trans(prefs.lang);
  header();
  clearObserver();
  const main = $('games');
  const anchor = cards.get(activeId);
  if (anchor && !$('dashboard').hidden) {
    innerOffset = Math.max(0, main.scrollTop - anchor.section.offsetTop + 9);
  }
  for (const [id, view] of cards) {
    if (view.codes.clientHeight) scrolls.set(id, view.codes.scrollTop);
  }
  $('dashboard').hidden = inSettings;
  $('settings').hidden = !inSettings;
  cards.clear();
  updateLabels();
  if (inSettings) {
    drawSettings({ prefs, t, place, records, save, check, labels, reloadLabels });
  } else {
    $('settings').replaceChildren();
    const games = shownGames(prefs);
    $('index').replaceChildren();
    $('index').setAttribute('aria-label', t('gameList'));
    $('rail').hidden = !games.length;
    const folded = games.every(g => prefs.collapsed.includes(g.id));
    text($('fold'), t(folded ? 'expandAll' : 'collapseAll'));
    for (const game of games) {
      const marks = sessionMarks.get(game.id) || new Set();
      for (const id of unseen(state, game, Date.now())) marks.add(id);
      sessionMarks.set(game.id, marks);
    }
    tailObserver.disconnect();
    main.replaceChildren(...games.map(createCard));
    if (main.lastElementChild) tailObserver.observe(main.lastElementChild);
    if (!cards.has(activeId)) {
      activeId = games[0]?.id;
      innerOffset = 0;
    }
    highlight(activeId);
    if (!games.length) main.append(el('p', 'empty', t('empty')));
  }
  tick();
  if (!inSettings) {
    fitLastGame();
    const target = cards.get(activeId)?.section;
    if (target) {
      innerOffset = Math.min(innerOffset, Math.max(0, target.offsetHeight - 40));
      main.scrollTop = target.offsetTop - 9 + innerOffset;
      remember();
    }
  }
}

function showSettings(next) {
  inSettings = next;
  render();
  if (next) $('settings').scrollTop = 0;
}

async function load() {
  const saved = await chrome.storage.local.get([STORE, PREFS, CHECKS, LOCATION, VIEW]);
  if (!restored) {
    restored = true;
    const previous = saved[VIEW];
    activeId = previous?.id;
    if (activeId && Number.isFinite(previous.codeScroll)) scrolls.set(activeId, previous.codeScroll);
  }
  state = saved[STORE]?.version === 1 ? saved[STORE] : emptyState();
  useCatalog(state.publicData?.feed?.files.catalog);
  prefs = preferences(saved[PREFS]);
  records = saved[CHECKS] || {};
  place = saved[LOCATION] || resolvePlace();
  render();
}

$('gear').addEventListener('click', () => showSettings(true));
$('games').addEventListener('click', event => {
  const id = event.target.closest('section.game')?.dataset.game;
  if (id && event.target.closest('a:not(.code), .connect')) remember(id);
}, true);
$('games').addEventListener('scroll', highlightAtScroll, { passive: true });
$('fold').addEventListener('click', () => {
  const ids = shownGames(prefs).map(g => g.id);
  const collapse = ids.some(id => !prefs.collapsed.includes(id));
  const hiddenFolded = prefs.collapsed.filter(id => !ids.includes(id));
  activeId = ids[0];
  save({ collapsed: collapse ? [...hiddenFolded, ...ids] : hiddenFolded });
  $('games').scrollTop = 0;
});
$('back').addEventListener('click', () => showSettings(false));
$('refresh').addEventListener('click', () => refresh(true));
document.addEventListener('keydown', e => {
  if (inSettings && e.key === 'Escape') {
    e.preventDefault();
    showSettings(false);
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && inSettings) {
    ++revision;
    selection = '';
    labels = {};
    $('settings').replaceChildren();
  } else if (!document.hidden) render();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (!restored || area !== 'local' || ![STORE, PREFS, CHECKS, LOCATION].some(key => changes[key])) return;
  if (changes[STORE]) {
    const after = changes[STORE].newValue;
    const before = changes[STORE].oldValue;
    state = after || emptyState();
    const catalogChanged = before?.publicData?.feed?.manifest.files.catalog !== after?.publicData?.feed?.manifest.files.catalog;
    if (catalogChanged) {
      useCatalog(state.publicData?.feed?.files.catalog);
      prefs = preferences(prefs);
    }
    if (before?.publicData?.error===after?.publicData?.error && !catalogChanged && Object.keys(changes).length === 1 && before && after &&
        JSON.stringify(before.sources) === JSON.stringify(after.sources)) {
      if (JSON.stringify(before.used) !== JSON.stringify(after.used)) tick();
      return;
    }
  }
  if (changes[PREFS]) prefs = preferences(changes[PREFS].newValue);
  if (changes[CHECKS]) records = changes[CHECKS].newValue || {};
  if (changes[LOCATION]) place = changes[LOCATION].newValue || resolvePlace();
  render();
});
await load();
refresh(false);
