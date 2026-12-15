import { games, allSources, sourcesFor } from './games.js';
import { DAY } from './parsers.js';
import { MINUTE, HOUR, localDay, LOCAL } from './time.js';
import { liveEvent } from './video.js';

export const STORE = 'gamepulse.v1';
export const PREFS = 'pulse.settings';
export const LOCATION = 'pulse.place';
export const CHECKS = 'pulse.checks';
export const emptyState = () => ({ version: 1, sources: {}, facts: {}, known: {}, unread: {}, used: {} });

export function browserLanguage(){
  const lang=globalThis.chrome?.i18n?.getUILanguage?.()?.split('-')[0] || 'ko';
  return ['ko','ja','zh','en'].includes(lang)?lang:'en';
}
export function preferences(raw = {}, language = browserLanguage()) {
  const ids = games.map(g => g.id);
  const legacy = ['genshin', 'starrail', 'zzz', 'wuwa', 'planet', 'hi3'];
  const custom = Array.isArray(raw.order) && raw.order.join(',') !== legacy.join(',');
  const order = [...new Set([...(custom ? raw.order : []), ...ids])].filter(id => ids.includes(id));
  const lang = ['ko', 'ja', 'zh', 'en'].includes(raw.lang) ? raw.lang : language;
  return { lang, pickups: raw.pickups !== false, serverMinutes: [480,60,-300].includes(raw.serverMinutes) ? raw.serverMinutes : 480, ipRegion: raw.ipRegion === true, theme: raw.theme || 'dark', hidden: raw.hidden || [], collapsed: raw.collapsed || [], order };
}

export function shownGames(prefs) {
  return prefs.order.filter(id => !prefs.hidden.includes(id)).map(id => games.find(g => g.id === id)).filter(Boolean);
}

export function isCodeSource(key) {
  return key.includes('/') && !/^(?:video|impactNews|planetNews)\//.test(key);
}

export function eventsFor(state, game) {
  const events = ['public/'+game.id,...sourcesFor(game)].flatMap(key =>
    (state.sources[key]?.data?.events || []).filter(event =>
      event.game === game.id || (game.fans && event.slug === game.fans)));
  if (game.opens && !events.some(e => e.launch)) {
    events.push({ game: game.id, kind: 'version', launch: true, version: '1.0',
      at: Date.parse(game.opens), certainty: 'announced' });
  }
  return events.filter(e => {
    if (e.mirror && e.mirror <= (state.sources[e.dateOnly?'impactNews/'+game.id:'calendar']?.success || 0)) return false;
    // Some archives record the end of a launch event as an unnamed new patch.
    if (game.id === 'silver' && e.kind === 'version') return !!e.version && (!e.launch || e.certainty === 'confirmed');
    return true;
  });
}

export function dueSources(state, now, force, place, open = false) {
  const recent = new Set();
  const monitor = new Set();
  for (const game of games) {
    const live = liveEvent(state, game, place, now);
    const times = eventsFor(state, game).filter(e => e.kind === 'livestream' && e.certainty !== 'estimated'
      && (!e.region || e.region === place.region));
    const finished = times.filter(e => e.end && e.end <= now);
    if (live || times.some(e => e.at <= now && now < e.at + 3 * HOUR)) recent.add(game.id);
    if (live || times.some(e => e.at - 12 * MINUTE <= now && now < e.at + 3 * HOUR &&
        !finished.some(done => Math.abs(done.at - e.at) < HOUR))) monitor.add(game.id);
  }
  return allSources().filter(key => {
    const last = state.sources[key];
    if (force || !last?.attempt || localDay(last.attempt, place.zone) !== localDay(now, place.zone) || last.attempt > now + MINUTE) return true;
    const elapsed = now - last.attempt;
    const [provider, id] = key.split('/');
    if (provider === 'video') {
      if (last.data && last.data.region !== place.region && !last.error) return true;
      if (monitor.has(id)) return elapsed >= 50_000;
      if (!last.error) return elapsed >= (open ? 10 * MINUTE : 6 * HOUR);
    }
    if (last.error) return elapsed >= 15 * MINUTE;
    if (isCodeSource(key) && recent.has(id)) return elapsed >= 5 * MINUTE;
    return elapsed >= 6 * HOUR;
  });
}

function codeFeeds(state, game) {
  const feeds = sourcesFor(game).filter(isCodeSource).map(key => state.sources[key]).filter(source => source?.data);
  const shared = state.sources['public/'+game.id];
  if (shared?.data) {
    const codes = shared.data.codes.filter(c => !c.mirror ||
      c.mirror > (state.sources[c.provider+'/'+game.id]?.success || 0));
    if (codes.length || shared.data.expired.length || !feeds.length && !game.feed) {
      feeds.push({...shared,data:{codes,expired:shared.data.expired}});
    }
  }
  return feeds;
}

// Remember published deadlines when a second listing omits them, including across
// worker restarts. An explicitly expired code also overrides older active listings.
export function applyResults(state, results, now) {
  state.known ??= {};
  state.unread ??= {};
  const legacy = !state.used;
  state.used ??= {};
  // On upgrade, the old cache is the baseline. New installs start without alerts.
  for (const game of games) {
    if ((legacy || !state.known[game.id]) && codeFeeds(state, game).length) {
      const known = state.known[game.id] ??= {};
      // Undated codes already in an older installation are not new arrivals.
      for (const row of visibleCodes(state, game, now)) known[row.code.toUpperCase()] = now;
    }
  }
  for (const item of results) {
    const old = state.sources[item.key] || {};
    state.sources[item.key] = item.data
      ? { data: item.data, success: now, attempt: now, error: null }
      : { ...old, attempt: now, error: item.error || 'unavailable' };
  }
  for (const game of games) {
    const old = state.facts[game.id] || {};
    const facts = {};
    for (const [id, item] of Object.entries(old)) {
      if (item.retired || item.ends || item.seen > now - 32 * DAY) facts[id] = item;
    }
    const ends = new Map();
    for (const feed of codeFeeds(state, game)) {
      for (const row of feed.data.codes || []) {
        const id = row.code.toUpperCase();
        const info = facts[id] || {};
        if (row.ends) ends.set(id, Math.min(ends.get(id) ?? Infinity, row.ends));
        // A repeated download is not a new publication or a successful redemption.
        const first = Math.min(info.first || Infinity, row.first || Infinity, row.checked || Infinity,
          state.known[game.id]?.[id] || Infinity, feed.success);
        facts[id] = { ...info, first, stream: Boolean(info.stream || row.kind === 'stream'), seen: Math.max(info.seen || 0, feed.success) };
      }
      for (const code of feed.data.expired || []) {
        const id = code.toUpperCase();
        const info = facts[id] || {};
        facts[id] = { ...info, retired: feed.success, seen: Math.max(info.seen || 0, feed.success) };
      }
    }
    for (const [id, at] of ends) {
      const previous = facts[id].ends;
      facts[id].ends = Math.min(previous ?? Infinity, at);
    }
    state.facts[game.id] = facts;
    if (!codeFeeds(state, game).length) continue;
    const known = state.known[game.id];
    const seen = Object.fromEntries(Object.entries(known || {}).filter(([, ts]) => ts > now - 90 * DAY));
    const unread = new Set(state.unread[game.id] || []);
    const active = visibleCodes(state, game, now).map(row => row.code.toUpperCase());
    const used = new Set(state.used[game.id] || []);
    for (const id of active) {
      if (known && !Object.hasOwn(known, id)) unread.add(id);
      seen[id] = now;
    }
    state.known[game.id] = seen;
    state.unread[game.id] = active.filter(id => !used.has(id) && unread.has(id));
  }
  return state;
}

// Kept only in this Chrome profile. Array order records first use, without
// timestamps or account identifiers. Clicking the same code again is idempotent.
export function setCodeUsed(state, game, code, used) {
  const key = code.toUpperCase();
  state.used ??= {};
  const history = state.used[game.id] ??= [];
  const index = history.indexOf(key);
  if (used && index < 0) history.push(key);
  if (!used && index >= 0) history.splice(index, 1);
  if (used && state.unread?.[game.id]) {
    state.unread[game.id] = state.unread[game.id].filter(id => id !== key);
  }
}

export function visibleCodes(state, game, now) {
  if(state.publicData?.feed?.files?.[game.id]?.health?.codes?.state==='off')return [];
  const facts = state.facts[game.id] || {};
  const listed = new Map();
  if (game.opens && Date.parse(game.opens) > now) return [];
  const ranks = new Map((state.used?.[game.id] || []).map((id, i) => [id, i + 1]));
  for (const feed of codeFeeds(state, game)) {
    for (const row of feed.data.codes || []) {
      const id = row.code.toUpperCase();
      const fact = facts[id] || {};
      if (fact.retired) continue;
      const prior = listed.get(id);
      const ends = Math.min(prior?.ends ?? Infinity, row.ends ?? Infinity, fact.ends ?? Infinity);
      listed.set(id, {
        code: prior?.code || row.code, ends: Number.isFinite(ends) ? ends : null,
        kind: fact.stream || prior?.kind === 'stream' || row.kind === 'stream' ? 'stream' : 'general',
        starts: Math.max(prior?.starts || 0, row.starts || 0),
        usedRank: ranks.get(id) || 0
      });
    }
  }
  return [...listed.values()]
    .filter(row => row.starts <= now && (row.ends == null || row.ends > now))
    .sort((a, b) => {
      if (a.usedRank && b.usedRank) return b.usedRank - a.usedRank;
      if (a.usedRank || b.usedRank) return a.usedRank ? 1 : -1;
      return Number(b.kind === 'stream') - Number(a.kind === 'stream') ||
        (a.ends ?? Infinity) - (b.ends ?? Infinity) || a.code.localeCompare(b.code, 'en');
    });
}

export function nextEvent(events, kind, now, zone = LOCAL) {
  const rank = { confirmed: 0, announced: 1, estimated: 2 };
  const versions = new Map();
  for (const event of events) {
    if (event.kind !== kind || event.end && event.end <= now) continue;
    if (kind === 'livestream' && event.at <= now) continue;
    const key = event.version || event.at;
    const other = versions.get(key);
    if (!other || rank[event.certainty] < rank[other.certainty] ||
        (rank[event.certainty] === rank[other.certainty] && other.dateOnly && !event.dateOnly)) versions.set(key, event);
  }
  const relevant = [...versions.values()].filter(event => event.dateOnly
    ? Date.parse(event.dateOnly + 'T00:00:00Z') / DAY >= localDay(now, zone)
    : event.at > now);
  const announced = relevant.filter(event => event.certainty !== 'estimated');
  const chosen = announced.length ? announced : relevant;
  chosen.sort((a, b) => a.at - b.at || rank[a.certainty] - rank[b.certainty]);
  return chosen[0] || null;
}

export function unseen(state, game, now) {
  const active = new Set(visibleCodes(state, game, now).filter(row => !row.usedRank).map(row => row.code.toUpperCase()));
  return (state.unread?.[game.id] || []).filter(code => active.has(code));
}
