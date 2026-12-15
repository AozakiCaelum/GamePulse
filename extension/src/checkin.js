import { games, locales } from './games.js';
import { migrateBetaChecks } from './accounts.js';
import { CHECKS, PREFS, browserLanguage } from './model.js';
import { HOUR, MINUTE } from './time.js';

export const rewardDay = now => new Date(now + 8 * HOUR).toISOString().slice(0, 10);
export const eligible = games.filter(game => game.check);

export function checkPage(game, lang) {
  const { path, act, signGame } = game.check;
  const url = new URL('https://act.hoyolab.com/' + path);
  url.searchParams.set('lang', locales[lang] || locales.ko);
  url.searchParams.set('hyl_auth_required', 'true');
  if (signGame === 'hyg') url.hash = '/pages/index?act_id=' + act + '&biz=planet';
  else url.searchParams.set('act_id', act);
  return url.href;
}

export function checkStatus(record, now) {
  if (!record?.enabled) return record?.status === 'relink' ? 'relink' : 'unlinked';
  if (record.status === 'switching') return 'switching';
  if (Object.hasOwn(record, 'slots')) return 'pending';
  if (record.status === 'done' && record.day !== rewardDay(now)) return 'pending';
  return record.status || 'pending';
}

async function request(config, method, lang) {
  const info = method === 'GET';
  const url = new URL('https://' + config.api + (info ? '/info' : '/sign'));
  const headers = {};
  if (config.signGame) headers['x-rpc-signgame'] = config.signGame;
  url.searchParams.set('lang', locales[lang] || locales.ko);
  url.searchParams.set('act_id', config.act);
  if (!info) {
    headers['Content-Type'] = 'application/json';
  }
  const result = await fetch(url, {
    method, headers, credentials: 'include', cache: 'no-store', redirect: 'error',
    body: info ? undefined : JSON.stringify({ act_id: config.act }),
    signal: AbortSignal.timeout(8500)
  });
  if (!result.ok) return { status: 'http', code: result.status };
  const json = await result.json();
  const code = json.retcode;
  if (!Number.isInteger(code)) return { status: 'format' };
  if (code === -100 || code === -10001 || code === -101) return { status: 'login' };
  if (code === -10002 || code === -5005 || /no character|no game account|not linked/i.test(json.message)) return { status: 'character' };
  if (code === -5003) return { status: 'done' };
  if (json.data?.is_risk || json.data?.gt_result?.is_risk || code === -3101 ||
      /captcha|verification required/i.test(json.message)) return { status: 'verify' };
  if (code !== 0) return { status: 'rejected', code };
  if (info) {
    if (typeof json.data?.is_sign !== 'boolean') return { status: 'format' };
    return { status: json.data.is_sign ? 'done' : 'available' };
  }
  return { status: 'submitted' };
}

// A successful sign-in is confirmed by HoYoLAB, including manually claimed days.
export async function performCheck(game, stillLinked = () => true, lang = 'ko') {
  try {
    const before = await request(game.check, 'GET', lang);
    if (before.status !== 'available') return before;
    // A user can unlink or pause an account while the initial lookup is in flight.
    if (!await stillLinked()) return null;
    const claim = await request(game.check, 'POST', lang);
    if (claim.status !== 'submitted') return claim;
    const after = await request(game.check, 'GET', lang);
    return after.status === 'available' ? { status: 'unconfirmed' } : after;
  } catch {
    return { status: 'network' };
  }
}

export function needsCheck(record, now, reason) {
  if (!record?.enabled || record.status === 'switching' || Object.hasOwn(record, 'slots')) return false;
  if (reason === 'retry') return true;
  if (record.status === 'verify') return false;
  if (record.day !== rewardDay(now) || record.status === 'pending') return true;
  const elapsed = now - (record.attempt || 0);
  if (record.status === 'done') return false;
  if (reason === 'open' || reason === 'startup') return elapsed > 4500;
  if (record.status === 'login') return now < (record.linkUntil || 0) && elapsed >= 45_000;
  if (['http', 'network', 'unconfirmed'].includes(record.status)) return elapsed >= 15 * MINUTE;
  return false;
}

// One browser session shared by all games. "token" is a random local revision
// for cancelling obsolete tasks, never a login credential.
const getRecords = async () => (await chrome.storage.local.get(CHECKS))[CHECKS] || {};
const paused = records => eligible.some(g => records[g.id]?.status === 'switching');
const pending = () => ({
  enabled:true, token:crypto.randomUUID(), status:'pending', linkUntil:Date.now() + 15 * MINUTE
});

let writing = Promise.resolve();
function change(fn) {
  const job = writing.then(async () => {
    const records = await getRecords();
    const before = JSON.stringify(records);
    await fn(records);
    if (JSON.stringify(records) !== before) await chrome.storage.local.set({[CHECKS]:records});
    return records;
  });
  writing = job.catch(() => {});
  return job;
}

// Only the retired beta layout needs a migration. Re-read before committing so
// that an unlink or a pause always wins over a slow one-time role lookup.
let migration;
async function readChecks() {
  const records = await getRecords();
  if (!eligible.some(g => Object.hasOwn(records[g.id] || {}, 'slots'))) return records;
  if (!migration) {
    migration = (async () => {
      const original = JSON.stringify(records);
      await migrateBetaChecks(records);
      return change(current => {
        if (JSON.stringify(current) !== original) return;
        for (const {id} of eligible) {
          if (records[id]) current[id] = records[id];
          else delete current[id];
        }
      });
    })().finally(() => { migration = null; });
  }
  return migration;
}

const running = new Map();
function runOne(game, reason, lang) {
  const {id} = game;
  if (running.has(id)) return running.get(id);
  const job = (async () => {
    const initial = await getRecords();
    const record = initial[id];
    const now = Date.now();
    if (paused(initial) || !needsCheck(record, now, reason)) return;
    const day = rewardDay(now);
    const valid = records => !paused(records) && records[id]?.enabled &&
      records[id].token === record.token && rewardDay(Date.now()) === day;
    const result = await performCheck(game, async () => valid(await getRecords()), lang);
    if (!result) return;
    await change(records => {
      if (!valid(records)) return;
      records[id] = {enabled:true, token:record.token, ...result, day, attempt:Date.now(),
        linkUntil:result.status === 'login' ? record.linkUntil || 0 : 0};
    });
  })().finally(() => running.delete(id));
  running.set(id, job);
  return job;
}

export async function checkAll(reason, only) {
  const records = await readChecks();
  if (paused(records)) return;
  const todo = eligible.filter(g => (!only || only === g.id) && needsCheck(records[g.id], Date.now(), reason));
  if (!todo.length) return;
  const lang = (await chrome.storage.local.get(PREFS))[PREFS]?.lang || browserLanguage();
  await Promise.all(todo.map(game => runOne(game, reason, lang)));
}

export async function checkAction(action, id, lang) {
  const game = eligible.find(entry => entry.id === id);
  if (action === 'unlinkAll') {
    await change(records => { for (const g of eligible) delete records[g.id]; });
    return;
  }
  if (action === 'unlink' && game) {
    await change(records => { delete records[id]; });
    return;
  }
  if (action === 'switch') {
    await change(records => {
      for (const g of eligible) {
        const r = records[g.id];
        if (!r?.enabled) continue;
        if (Array.isArray(r.slots) && !r.slots.length) delete records[g.id];
        else records[g.id] = {enabled:true, token:crypto.randomUUID(), status:'switching'};
      }
    });
    await Promise.allSettled([...running.values()]);
    await chrome.tabs.create({url:'https://www.hoyolab.com/home'});
    return;
  }
  if (action === 'resume') {
    await Promise.allSettled([...running.values()]);
    await change(records => {
      for (const g of eligible) {
        if (records[g.id]?.status === 'switching') records[g.id] = pending();
      }
    });
    await checkAll('resume');
    return;
  }
  if (!game) throw Error('Unknown game');
  if (action === 'retry') return checkAll('retry', id);
  if (action !== 'link') throw Error('Unknown action');
  if (paused(await readChecks())) throw Error('Check-in paused');
  await chrome.tabs.create({url:checkPage(game, lang)});
  await change(records => {
    if (paused(records)) return;
    // A CAPTCHA is resolved on the official page, then the user clicks Retry.
    if (records[id]?.status !== 'verify') records[id] = pending();
  });
  if (running.has(id)) await running.get(id);
  await checkAll('open', id);
}
