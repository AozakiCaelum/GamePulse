import { codeText, instant, DAY, inertHTML } from './parsers.js';
import { IMPACT_NEWS, PICKUP } from './games.js';

export function parseFeed(doc, game, now, region) {
  const data = [...doc.querySelectorAll('[data-gp-json]')].map(el => {
    try { return JSON.parse(el.textContent); } catch { return null; }
  }).find(rows => Array.isArray(rows) && rows.some(r => r.game === game.feed));
  if (!data) throw Error('Unrecognized GachaFeed data');
  const codes = [];
  const expired = [];
  for (const row of data) {
    if (row.game !== game.feed) continue;
    const country = { ko: 'KR', ja: 'JP', zh: 'CN' }[region];
    if (row.region && !['GLOBAL', 'ALL', country].includes(String(row.region).toUpperCase())) continue;
    const code = codeText(row.code);
    if (!code) continue;
    if (row.status === 'expired') expired.push(code);
    if (!['active', 'unverified'].includes(row.status)) continue;
    const ends = instant(row.expiresAt);
    if (row.expiresAt && !ends) continue;
    const kind = /livestream|special.program|preview.broadcast/i.test(
      [row.type, row.kind, ...(Array.isArray(row.sources) ? row.sources : [])].join(' ')) ? 'stream' : 'general';
    codes.push({ code, kind, ends, checked: instant(row.lastSeenAt) || now, first: instant(row.firstSeenAt) });
  }
  return { codes, expired };
}

export function parsePlanetCodes(doc, now) {
  const lists = doc.querySelectorAll('section.gift-codes[data-scope^="global"]');
  if (!lists.length) throw Error('Petit Planet code list unavailable');
  const codes = [];
  const expired = [];
  for (const list of lists) {
    for (const card of list.querySelectorAll('.gift-ticket')) {
      const code = codeText(card.querySelector('[data-copy-code]')?.dataset.copyCode);
      if (!code) continue;
      const deadline = card.querySelector('[data-deadline]');
      const ends = instant(deadline?.dataset.deadline);
      if ((ends && ends <= now) || card.querySelector('[data-expired-label]:not([hidden])')) {
        expired.push(code);
        continue;
      }
      if (deadline?.dataset.deadline && !ends) continue;
      const meta = card.querySelector('.gift-code-meta')?.textContent || '';
      const stream = /special program|livestream|special broadcast/i.test(meta);
      const day = meta.match(/\b([A-Z][a-z]{2}) (\d{1,2}) (?:in-game )?verif/i);
      const year = new Date(now).getUTCFullYear();
      const checked = day && [year, year - 1].map(y => Date.parse(day[2] + ' ' + day[1] + ' ' + y + ' 00:00:00 GMT'))
        .find(at => Number.isFinite(at) && at <= now + DAY);
      codes.push({ code, kind: stream ? 'stream' : 'general', ends, checked: checked || now });
    }
  }
  return { codes, expired };
}

// Only parse dates attached to an announcement of a new version or program.
// Article publication, gacha, pass and reward expiry dates are not patch dates.
export function parsePlanetNews(data) {
  if (!Array.isArray(data?.data?.list)) throw Error('Petit Planet announcement feed unavailable');
  const events = [];
  for (const row of data.data.list) {
    const title = row.sTitle || '';
    const version = title.match(/(?:v(?:er(?:sion)?)?\.?)\s*(\d+\.\d+)/i)?.[1];
    const special = /special program|preview broadcast|livestream/i.test(title);
    if (!special && (!version || !/update|maintenance|release date|launches/i.test(title))) continue;
    const text = inertHTML(row.sContent || '').textContent;
    const match = text.match(/(20\d\d)[/.-](\d{1,2})[/.-](\d{1,2})\s+(?:at\s+)?(\d{1,2}):(\d\d)(?::\d\d)?\s*\(UTC([+-]\d{1,2})\)/i);
    if (!match) continue;
    const [, y, m, d, h, min, offset] = match;
    let at = Date.UTC(+y, +m - 1, +d, +h - Number(offset), +min);
    if (!special && /maintenance/i.test(title + text.slice(0, match.index))) {
      const hours = text.match(/(?:last|take|approximately|about)\D{0,24}(\d+(?:\.\d+)?)\s*hours/i);
      if (!hours) continue;
      at += Number(hours[1]) * 3_600_000;
    }
    if (!Number.isSafeInteger(Number(row.iInfoId))) continue;
    events.push({ game: 'planet', kind: special ? 'livestream' : 'version', at, version: version || '',
      certainty: special ? 'confirmed' : 'announced', url: 'https://planet.hoyoverse.com/en-us/news/' + row.iInfoId });
  }
  return { events };
}

export function parseImpactNews(doc, now, region) {
  const heading = region === 'zh' ? 'CN SERVER' : 'REGIONAL SERVERS';
  const section = [...doc.querySelectorAll('div')].find(el => el.childElementCount === 0 && el.textContent.trim() === heading);
  if (!section) throw Error('Impact calendar unavailable');
  const events = [];
  for (const li of section.parentElement.querySelectorAll('li')) {
    const match = li.textContent.match(/v(\d+\.\d+)\s+update\s+(?:is\s+)?(?:on\s+)?(\d{1,2})\s+([A-Za-z]{3,9})/i);
    if (!match) continue;
    const [, version, day, month] = match;
    const year = new Date(now).getUTCFullYear();
    const choices = [year - 1, year, year + 1].map(y => Date.parse(day + ' ' + month + ' ' + y + ' 00:00:00 GMT'))
      .filter(Number.isFinite).sort((a, b) => Math.abs(now - a) - Math.abs(now - b));
    const at = choices[0];
    if (!at || Math.abs(now - at) > 130 * DAY) continue;
    events.push({ game: 'hi3', kind: 'version', version, at, dateOnly: new Date(at).toISOString().slice(0, 10),
      certainty: 'announced', url: IMPACT_NEWS });
  }
  return { events };
}

// Match only explicitly tagged version launches, broadcasts and dated code
// entries. Banner/event dates and article dates must never become patch dates.
export function parsePickup(doc, game, now, region) {
  const rows = doc.querySelectorAll('#seo-prerender-data li');
  if (!rows.length) throw Error('Pickup Calendar format');
  const events = [], codes = [], expired = [];
  for (const li of rows) {
    const text = li.textContent.trim();
    if (!text.startsWith('[' + game.pickup + ']')) continue;
    const title = li.querySelector('a[data-gp-href^="/events/"]')?.textContent.trim() || '';
    const range = text.match(/\(기간\s*·\s*한국 시간:\s*(?:시작:\s*)?(20\d\d-\d\d-\d\d)(?: (\d\d:\d\d))?(?:\s*~\s*(20\d\d-\d\d-\d\d)(?: (\d\d:\d\d))?)?\)/);
    const [, date, clock, last, endClock] = range || [];
    const at = date ? instant(date + 'T' + (clock || '00:00') + ':00+09:00') : null;
    if (title.startsWith('[리딤코드]')) {
      if (region !== 'ko') continue;
      const code = codeText(title.split(' - ').at(-1));
      if (!code) continue;
      const ends = last ? instant(last + 'T' + (endClock ? endClock + ':00' : '23:59:59.999') + '+09:00') : null;
      if ((ends && ends <= now) || /기간 종료|사용 종료|만료됨/.test(text)) expired.push(code);
      else if ((!range && text.includes('기간 · 한국 시간:')) || (last && !ends)) continue;
      else codes.push({ code, ends, starts: at, first: at, kind: /특별 방송|프리뷰 방송/.test(text) ? 'stream' : 'general' });
      continue;
    }
    if (!at) continue;
    const launch = /\(출시 버전 /.test(text);
    const stream = title.startsWith('[공식방송]') || /프리뷰 특별 방송$/.test(title);
    if (stream ? (region !== 'ko' || !clock) : !launch && !title.startsWith('[버전]')) continue;
    const version = title.match(/(\d+\.\d+)\s*버전/)?.[1] || (launch ? '1.0' : '');
    events.push({ game: game.id, kind: stream ? 'livestream' : 'version', at, version, launch,
      ...(stream ? { region: 'ko' } : {}), ...(!clock ? { dateOnly: date } : {}),
      certainty: 'announced', url: PICKUP });
  }
  return { codes, events, expired };
}

// Public Korean codes only. Exclude individually issued Nexon event coupons.
export function parsePromi(doc, now, region) {
  const list = doc.querySelector('section[aria-labelledby="cp-list"]');
  if (!list) throw Error('Promi public coupon section unavailable');
  const codes = [], expired = [];
  if (region !== 'ko') return { codes, expired };
  for (const button of list.querySelectorAll('button[data-copy]')) {
    const code = codeText(button.dataset.copy);
    if (!code) continue;
    const parent = button.closest('[data-until], li, article');
    const raw = button.closest('[data-until]')?.dataset.until;
    const ends = instant(raw);
    if (raw && !ends) continue;
    if ((ends && ends <= now) || /기간 종료|사용 종료|만료됨/.test(parent?.textContent || '')) expired.push(code);
    else codes.push({ code, ends, kind: 'general' });
  }
  return { codes, expired };
}
