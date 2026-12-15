import { refreshPublic, toResults } from './public-data.js';
import { feedURL } from './feed-config.js';
import { useCatalog, games, allSources, redeemLink } from './games.js';
import { STORE, PREFS, LOCATION, applyResults, dueSources, eventsFor, emptyState, preferences, shownGames, unseen, visibleCodes, setCodeUsed } from './model.js';
import { resolvePlace, HOUR, localDay } from './time.js';
import { liveEvent } from './video.js';
import { checkAll, checkAction } from './checkin.js';
import { accountLabels } from './accounts.js';

const ALARM = 'gamepulse-check';
const collectorUrl = chrome.runtime.getURL('offscreen.html');
let pending;
let mutations = Promise.resolve();

async function ensureAlarm() {
  const alarm = await chrome.alarms.get(ALARM);
  if (alarm?.periodInMinutes !== 1) await chrome.alarms.create(ALARM, { periodInMinutes: 1 });
}

async function getState() {
  const store = await chrome.storage.local.get([STORE, PREFS, LOCATION]);
  useCatalog(store[STORE]?.publicData?.feed?.files.catalog);
  return {
    state: store[STORE]?.version === 1 ? store[STORE] : emptyState(),
    prefs: preferences(store[PREFS]), place: store[LOCATION] || resolvePlace()
  };
}

async function showBadge({ state, prefs, place }) {
  const now = Date.now();
  const visible = shownGames(prefs);
  const playing = visible.some(g => liveEvent(state, g, place, now));
  const unread = visible.some(g => unseen(state, g, now).length);
  const name = playing ? 'play' : 'pulse';
  // The worker lives under src/. Relative paths would resolve under src/assets/.
  const path = Object.fromEntries([16, 32, 48, 128].map(n =>
    [n, chrome.runtime.getURL('assets/' + name + n + '.png')]));
  await Promise.all([
    chrome.action.setIcon({ path }),
    chrome.action.setBadgeBackgroundColor({ color: '#d33d38' }),
    chrome.action.setBadgeText({ text: unread ? '!' : '' })
  ]);
}

// Merge UI actions into the newest cache even when a slow online refresh is in flight.
function change(fn) {
  const job = mutations.then(async () => {
    const snapshot = await getState();
    const updates = await fn(snapshot);
    if (updates) await chrome.storage.local.set(updates);
    // A toolbar drawing failure must not turn a completed sync or preference
    // write into an error, or roll back the popup's optimistic state.
    await showBadge(snapshot).catch(error => console.warn('GamePulse toolbar', error.message));
  });
  mutations = job.catch(() => {});
  return job;
}

async function locate(previous, force) {
  if(!await chrome.permissions.contains({origins:['https://ipwho.is/*']}))return resolvePlace();
  const now = Date.now();
  if (!force && previous.checked && now - previous.checked < (previous.fallback ? HOUR : 6 * HOUR) &&
      localDay(now, previous.zone) === localDay(previous.checked, previous.zone)) return previous;
  try {
    const response = await fetch('https://ipwho.is/?fields=success,country_code,timezone.id', {
      credentials: 'omit', redirect:'error', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5500)
    });
    const info = await response.json();
    if (response.ok && info?.success && /^[A-Z]{2}$/.test(info.country_code) && info.timezone?.id) {
      return { ...resolvePlace(info.country_code, info.timezone.id), checked: now };
    }
  } catch { /* The OS time zone remains available offline. */ }
  return { ...resolvePlace(), checked: now, fallback: true };
}

async function collect(keys, state, place, catalog) {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [collectorUrl]
  });
  if (!contexts.length) {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html', reasons: ['DOM_PARSER'],
      justification: '공개 게임 공지와 리딤코드, 공식 유튜브 방송 정보를 읽습니다.'
    });
  }
  try {
    const previous = Object.fromEntries(games.map(g => [g.id, state.sources['video/' + g.id]?.data || null]));
    const request = { target: 'collector', catalog, keys, region: place.region, previous };
    let results;
    try {
      results = await chrome.runtime.sendMessage(request);
    } catch (error) {
      // The offscreen module may not have registered its listener yet.
      if (!/receiving end does not exist|could not establish connection/i.test(error.message)) throw error;
      await new Promise(resolve => setTimeout(resolve, 250));
      results = await chrome.runtime.sendMessage(request);
    }
    if (!Array.isArray(results) || results.length !== keys.length) throw Error('collector unavailable');
    return results;
  } finally {
    await chrome.offscreen.closeDocument().catch(() => {});
  }
}

async function update(reason) {
  const { state, prefs, place: oldPlace } = await getState();
  const force = reason === 'manual' || reason === 'install';
  const place = prefs.ipRegion ? await locate(oldPlace, force || reason === 'startup') : resolvePlace();
  if (place.checked !== oldPlace.checked || place.zone !== oldPlace.zone || place.region !== oldPlace.region) await chrome.storage.local.set({ [LOCATION]: place });
  const changedRegion = place.region !== (state.dataRegion || oldPlace.region);
  const now = Date.now();
  const live = games.some(g => liveEvent(state,g,place,now) || eventsFor(state,g).some(e =>
    e.kind === 'livestream' && (!e.region || e.region === place.region) && e.certainty !== 'estimated' &&
    e.at <= now && now < e.at + 3 * HOUR));
  const publicData = await refreshPublic({prior:state.publicData, bundled:chrome.runtime.getURL('public/'),
    remote:feedURL, now, force, live});
  const catalog = publicData.feed?.files.catalog;
  useCatalog(catalog);
  const keys = dueSources(state, now, force || changedRegion, place, reason === 'open');
  const changed = publicData !== state.publicData;
  const dataChanged = publicData.feed !== state.publicData?.feed;
  let results = [];
  if (keys.length) {
    try { results = await collect(keys, state, place, catalog); }
    catch (error) {
      results = keys.map(key => ({ key, error: 'collector: ' + String(error.message || error).slice(0,100) }));
    }
  }
  await change(snapshot => {
    if (!keys.length && !changed && !changedRegion) return;
    if(changedRegion){
      // Region-bound state must never leak into a different market on an outage.
      for(const k of Object.keys(snapshot.state.sources))if(/^(feed|pickup|promi|impactNews|video|public)\//.test(k))delete snapshot.state.sources[k];
      snapshot.state.regionFacts??={};
      snapshot.state.regionFacts[snapshot.state.dataRegion||oldPlace.region]=snapshot.state.facts;
      snapshot.state.facts=snapshot.state.regionFacts[place.region]||{};
      delete snapshot.state.regionFacts[place.region];
    }
    snapshot.state.dataRegion=place.region;
    if (changed) snapshot.state.publicData = publicData;
    if ((dataChanged || changedRegion) && publicData.feed) {
      useCatalog(catalog);
      snapshot.prefs = preferences(snapshot.prefs);
      for (const k of Object.keys(snapshot.state.sources)) {
        if (k.startsWith('public/') && !catalog.some(g => k === 'public/'+g.id)) delete snapshot.state.sources[k];
      }
      results.push(...toResults(publicData.feed,place.region));
    }
    if (results.length) applyResults(snapshot.state, results, Date.now());
    return { [STORE]: snapshot.state };
  });
  return { all: keys.length === allSources().length };
}

function refresh(reason) {
  if (pending) {
    return pending.then(last => reason === 'manual' && !last.all ? refresh('manual') : last);
  }
  pending = update(reason).finally(() => { pending = null; });
  return pending;
}

async function sync(reason) {
  await Promise.all([refresh(reason), checkAll(reason).catch(error => console.warn('GamePulse check-in', error.message))]);
}

function run(reason) {
  sync(reason).catch(error => console.warn('GamePulse sync', error.message));
}

async function handle(message) {
  switch (message.action) {
    case 'accounts':
      return { labels: await accountLabels() };
    case 'refresh':
      return sync(message.force ? 'manual' : 'open');
    case 'check':
      return checkAction(message.op, message.id, message.lang);
    case 'code':
      // A successful foreground tab immediately closes the popup. Finish the
      // write here, in the same queue as refresh and read/unread mutations.
      return change(async ({ state, prefs, place }) => {
        const game = games.find(g => g.id === message.id);
        if (!game || !['copy', 'open', 'undo'].includes(message.op)) throw Error('Unknown code action');
        const row = visibleCodes(state, game, Date.now()).find(r => r.code.toUpperCase() === message.code);
        if (!row) throw Error('Code expired or removed');
        if (message.op === 'open') {
          const url = redeemLink(game, row.code, prefs.lang, place.region);
          if (!url) throw Error('No redemption page');
          if (message.newWindow) await chrome.windows.create({ url });
          else await chrome.tabs.create({ url, active: !message.background });
        }
        setCodeUsed(state, game, row.code, message.op !== 'undo');
        return { [STORE]: state };
      });
    case 'prefs':
      await change(snapshot => {
        snapshot.prefs = preferences({ ...snapshot.prefs, ...message.patch });
        return { [PREFS]: snapshot.prefs };
      });
      if ('ipRegion' in message.patch) {
        if (pending) await pending.catch(() => {});
        await refresh('open');
      }
      return;
    case 'read':
      return change(({ state }) => {
        if (!Array.isArray(state.unread?.[message.id])) return;
        const ids = new Set(message.codes);
        state.unread[message.id] = state.unread[message.id].filter(code => !ids.has(code));
        return { [STORE]: state };
      });
    default:
      throw Error('Unknown request');
  }
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm().catch(console.warn);
  run('install');
});
chrome.permissions?.onRemoved?.addListener(removed=>{
  if(removed.origins?.includes('https://ipwho.is/*'))change(async ({prefs})=>{
    if(prefs.ipRegion)return {[PREFS]:{...prefs,ipRegion:false},[LOCATION]:resolvePlace()};
  });
});
chrome.runtime.onStartup.addListener(() => {
  ensureAlarm().catch(console.warn);
  run('startup');
});
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === ALARM) run('alarm');
});
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message?.target !== 'worker') return;
  handle(message).then(result => reply({ ok: true, ...result }), error => {
    if (message.action === 'accounts') return reply({ ok: false });
    console.warn('GamePulse', message.action, error.message);
    reply({ ok: false, error: String(error.message || error).slice(0, 140) });
  });
  return true;
});
ensureAlarm().catch(console.warn);
