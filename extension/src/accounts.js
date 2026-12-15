import { games } from './games.js';
import { CHECKS } from './model.js';
const eligible = games.filter(game => game.check);

// Read-only, current-session endpoints. No user id or login token in either URL.
const USER_URL = 'https://bbs-api-os.hoyolab.com/community/painter/wapi/user/full';
const ROLES_URL = 'https://sg-public-api.hoyolab.com/binding/api/getUserGameRolesByCookie';

export function maskedId(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return '';
  const id = String(value).trim();
  if (!/^\d{1,20}$/.test(id) || /^0+$/.test(id)) return '';
  if (id.length < 5) return '****';
  const keep = id.length >= 8 ? 2 : 1;
  return id.slice(0, keep) + '*'.repeat(id.length - 2 * keep) + id.slice(-keep);
}

// Return only known server labels. Never forward nickname, email or arbitrary response text.
function regionKey(role) {
  const code = String(role.region || '').toLowerCase().split('_').at(-1);
  const name = String(role.region_name || '').trim().toLowerCase();
  for (const key of [name, code]) {
    switch (key) {
      case 'asia': case '아시아': case 'アジア': case '亚洲': case '亞洲': return 'serverAsia';
      case 'us': case 'usa': case 'america': case 'americas': case '아메리카': return 'serverUS';
      case 'eu': case 'eur': case 'euro': case 'europe': case '유럽': return 'serverEU';
      case 'cht': case 'tw': case 'tw, hk, mo': case 'tw/hk/mo': return 'serverTW';
      case 'jp': return role.region === 'prod_gf_jp' ? 'serverAsia' : 'serverJP';
      case 'japan': case '일본': case '日本': return 'serverJP';
      case 'sg': return role.region === 'prod_gf_sg' ? 'serverTW' : '';
      case 'ko': case 'kr': case 'korea': case '한국': case '韓国': return 'serverKR';
      case 'sea': case 'southeast asia': case '동남아시아': return 'serverSEA';
    }
  }
  return '';
}

async function readAccount(url, project) {
  try {
    const response = await fetch(url, {
      method: 'GET', credentials: 'include', cache: 'no-store', redirect: 'error',
      referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return { state: 'unavailable' };
    const body = await response.json();
    if ([-100, -101, -10001].includes(body?.retcode)) return { state: 'login' };
    if (body?.retcode === 0 && body.data) return project(body.data);
  } catch { /* Do not log the response or expose the original account data. */ }
  return { state: 'unavailable' };
}

function profileLabel(data) {
  const label = maskedId(data.user_info?.uid);
  return label ? { state: 'ok', label } : { state: 'unavailable' };
}

function roleLabels(data, linked) {
  if (!Array.isArray(data.list)) return { state: 'unavailable' };
  const rows = Object.fromEntries(linked.map(g => [g.id, []]));
  const seen = new Set();
  for (const role of data.list) {
    const game = linked.find(g => g.check.biz && g.check.biz === role?.game_biz);
    if (!game) continue;
    const uid = String(role.game_uid ?? '').trim();
    if (!/^[1-9]\d{0,19}$/.test(uid)) continue;
    const region = regionKey(role);
    const key = [game.id, region, role.game_uid].join('/');
    if (seen.has(key)) continue;
    seen.add(key);
    rows[game.id].push({ uid, region });
  }
  return { state: 'ok', rows };
}

async function currentChecks() {
  return (await chrome.storage.local.get(CHECKS))[CHECKS] || {};
}

// One-time upgrade from the first 2.4 beta. Never carry account-specific
// permissions over to a different login. No identifiers survive this conversion.
export async function migrateBetaChecks(records) {
  const former = eligible.filter(g => Object.hasOwn(records[g.id] || {}, 'slots'));
  if (!former.length) return;
  const paused = eligible.some(g => records[g.id]?.status === 'switching');
  const linked = former.filter(g => records[g.id].enabled && Array.isArray(records[g.id].slots) && records[g.id].slots.length);
  const roles = !paused && linked.length
    ? await readAccount(ROLES_URL, data => roleLabels(data, linked)) : {};
  for (const game of former) {
    const old = records[game.id];
    if (!linked.includes(game)) {
      delete records[game.id];
      continue;
    }
    let status = paused ? 'switching' : 'relink';
    for (const {uid} of roles.rows?.[game.id] || []) {
      if (!old.salt) break;
      const data = new TextEncoder().encode([old.salt, game.check.biz, uid].join('/'));
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
      const key = [...digest].map(n => n.toString(16).padStart(2,'0')).join('');
      const previous = old.slots.find(s => s?.key === key);
      if (!previous) continue;
      status = previous.status === 'verify' ? 'verify' : 'pending';
      break;
    }
    records[game.id] = status === 'relink' ? {enabled:false, status}
      : {enabled:true, status, token:crypto.randomUUID()};
  }
}

// The HoYoLAB ID is masked, game UIDs are displayed in full.
// No identifiers are written to storage, including masked ones.
export async function accountLabels() {
  const before = await currentChecks();
  const linked = eligible.filter(g => before[g.id]?.enabled);
  if (!linked.length || linked.some(g => before[g.id].status === 'switching')) return {};
  const [user, roles] = await Promise.all([
    readAccount(USER_URL, profileLabel),
    readAccount(ROLES_URL, data => roleLabels(data, linked))
  ]);
  const current = await currentChecks();
  const result = {};
  for (const { id } of linked) {
    const record = current[id];
    if (!record?.enabled || record.status === 'switching' || record.token !== before[id].token) continue;
    const items = roles.rows?.[id] || [];
    result[id] = {
      account: user.label || '',
      accountState: user.state,
      items,
      gameState: roles.state === 'ok' && !items.length ? 'empty' : roles.state
    };
  }
  return result;
}
