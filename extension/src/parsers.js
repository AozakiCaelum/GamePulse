import { projectHTML } from './safe-markup.js';
import { FANS } from './games.js';

export const DAY = 86_400_000;
export const KST = 9 * 3_600_000;

// Never attach public HTML to a live document. Template contents are inert,
// including remote images, inline styles and scripts.
export function inertHTML(html) {
  const template = document.createElement('template');
  template.innerHTML = projectHTML(html);
  return template.content;
}

export function instant(value) {
  if (typeof value !== 'string' || !/T\d\d:\d\d.*(?:Z|[+-]\d\d:\d\d)$/i.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

export function codeText(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return /^[A-Z0-9][A-Z0-9_-]{2,63}$/i.test(text) ? text : null;
}

function versionIn(title) {
  return (title || '').match(/(?:version|ver\.?)\s+(\d+\.\d+(?:\.\d+)?|Luna\s+[IVX]+)/i)?.[1] || '';
}

function confidence(value) {
  const tag = (value || '').trim().toLowerCase();
  if (tag.startsWith('confirmed')) return 'confirmed';
  if (tag.startsWith('announced')) return 'announced';
  return 'estimated';
}

function fansLink(value, fallback) {
  try {
    const url = new URL(value || fallback, FANS);
    return url.origin === FANS ? url.href : FANS + fallback;
  } catch {
    return FANS + fallback;
  }
}

function event(slug, kind, at, certainty, title, path) {
  return { slug, kind, at, certainty, version: versionIn(title), url: fansLink(path, '/calendar') };
}

// Only calendar entries explicitly tagged as version releases or livestreams qualify.
export function parseCalendar(doc) {
  if (!doc.querySelector('#upcoming-h, [data-g] [data-when][data-layer]')) throw Error('calendar format');
  const events = [];
  for (const point of doc.querySelectorAll('a[data-layer][data-when]')) {
    const kind = point.dataset.layer;
    const slug = point.closest('[data-g]')?.dataset.g;
    const at = instant(point.dataset.when);
    if (!slug || !at || !['livestream', 'version'].includes(kind)) continue;
    events.push(event(slug, kind, at, confidence(point.dataset.conf), point.title, point.getAttribute('data-gp-href')));
  }
  // The upcoming table also contains entries outside the visual calendar's date range.
  for (const row of doc.querySelectorAll('tr[data-g][data-layer]')) {
    const { g: slug, layer: kind } = row.dataset;
    const at = instant(row.querySelector('[data-label="When"] time')?.dateTime);
    if (!at || !['livestream', 'version'].includes(kind)) continue;
    const conf = row.querySelector('[data-label="Status"]')?.textContent;
    events.push(event(slug, kind, at, confidence(conf), row.querySelector('th[scope="row"]')?.textContent));
  }
  return { events };
}

export function parseReleases(doc) {
  if (!doc.querySelector('section[aria-labelledby^="radar-"], li[data-game][data-kind]')) throw Error('release format');
  const events = [];
  for (const row of doc.querySelectorAll('li[data-kind="version"], li[data-kind="forecast"]')) {
    const link = row.querySelector('a[data-gp-href*="/versions"]');
    const slug = link?.getAttribute('data-gp-href')?.match(/^\/([^/]+)\/versions(?:\/|$)/)?.[1];
    const at = instant(row.querySelector('[class*="_when"] time[datetime]')?.dateTime);
    if (!slug || !at) continue;
    const forecast = row.dataset.kind === 'forecast';
    const badge = row.querySelector('[class*="_meta"] [title]')?.textContent;
    events.push(event(slug, 'version', at, forecast ? 'estimated' : confidence(badge),
      forecast ? '' : link.textContent, link.getAttribute('data-gp-href')));
  }
  return { events };
}

export function parseKaption(json, game) {
  const checked = instant(json?.checkedAt);
  if (json?.game !== game.kaption || !Array.isArray(json.active) || !Array.isArray(json.expired) || !checked) {
    throw Error('code API format');
  }
  const codes = [];
  for (const row of json.active) {
    const code = codeText(row?.code);
    const ends = instant(row?.expiresAt);
    if (!code || (row.expiresAt && !ends)) continue;
    const kind = /livestream|special.program/i.test([row.kind, row.source].join(' ')) ? 'stream' : 'general';
    codes.push({ code, kind, ends, checked, first: instant(row.firstSeen) });
  }
  const expired = json.expired.map(row => codeText(row?.code)).filter(Boolean);
  const events = [];
  const at = instant(json.program?.startsAt);
  if (at) {
    events.push({ game: game.id, kind: 'livestream', at, certainty: 'announced',
      version: versionIn(json.program?.title), url: 'https://kaption.one/codes/' });
  }
  return { codes, expired, events, checked };
}

export function parseFansCodes(doc, game, fetchedAt) {
  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('data-gp-href');
  const articles = doc.querySelectorAll('article[data-status][id^="code-"]');
  const headings = [...doc.querySelectorAll('main h2, h2[id]')];
  if ((canonical && new URL(canonical, FANS).pathname.replace(/\/$/, '') !== '/' + game.fans + '/codes') ||
      (!articles.length && !headings.some(el => /working codes|livestream codes|expired codes/i.test(el.textContent)))) {
    throw Error('code page format');
  }
  const expired = [...doc.querySelectorAll('details [class*="_expiredCode"]')].map(el => codeText(el.textContent)).filter(Boolean);
  const codes = [];
  for (const el of articles) {
    const code = codeText(el.id.slice(5));
    if (!code) continue;
    if (el.dataset.status === 'expired') expired.push(code);
    if (!['active', 'unverified'].includes(el.dataset.status)) continue;
    const expiry = el.querySelector('[class*="_expiry"]');
    const time = expiry?.querySelector('time[datetime]');
    const ends = instant(time?.dateTime);
    // Do not reinterpret an unreadable published deadline as an open-ended code.
    if (!ends && expiry?.textContent.trim() &&
        !/no expiry|no (?:end )?date|not announced|unknown|permanent|not set|unspecified|^[-–—]$/i.test(expiry.textContent)) continue;
    const checkedLabel = [...el.querySelectorAll('dt')].find(node => /checked/i.test(node.textContent));
    const checked = instant(checkedLabel?.nextElementSibling?.querySelector('time')?.dateTime) || fetchedAt;
    const kind = el.dataset.kind === 'livestream' || el.closest('[data-kind-section="livestream"]') ? 'stream' : 'general';
    codes.push({ code, kind, ends, checked });
  }
  return { codes, expired };
}

// Japanese editorial dates frequently omit the year. Anchor them to the article's
// modification date, including December/January rollover, never to the reader's year.
export function japaneseDeadline(text, edited) {
  if (!edited) return null;
  const m = text.normalize('NFKC').match(/(?:(20\d\d)\s*年\s*)?(\d{1,2})\s*[月/]\s*(\d{1,2})\s*日?\s*(?:\([日月火水木金土]\))?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  const [, year, month, day, hour, minute, second] = m;
  const refYear = new Date(edited + KST).getUTCFullYear();
  const years = year ? [+year] : [refYear - 1, refYear, refYear + 1];
  const choices = [];
  for (const y of years) {
    const local = new Date(Date.UTC(y, +month - 1, +day, +hour, +minute, Number(second || 0)));
    if (local.getUTCMonth() !== +month - 1 || local.getUTCDate() !== +day || +hour > 23 || +minute > 59 || Number(second || 0) > 59) continue;
    choices.push(local.getTime() - KST);
  }
  choices.sort((a, b) => Math.abs(a - edited) - Math.abs(b - edited));
  return choices[0] ?? null;
}

export function parseGame8(doc) {
  const edited = instant(doc.querySelector('time[itemprop="dateModified"]')?.dateTime);
  const headings = [...doc.querySelectorAll('h2, h3')];
  if (!edited || !headings.some(el => /コード一覧|引き換えコード/.test(el.textContent))) throw Error('Game8 format');
  const codes = [], expired = [];
  let recognized = false;
  for (const heading of headings.filter(el => el.tagName === 'H3' && /コード/.test(el.textContent))) {
    const closed = /期限切れ|期限終了|配布終了|使用不可/.test(heading.textContent);
    if (!closed && (!/最新|現在|利用可能|使用可能|予告番組|生放送|常設|無期限/.test(heading.textContent) ||
        /過去|終了/.test(heading.textContent))) continue;
    if (!closed) recognized = true;
    const section = [];
    for (let node = heading.nextElementSibling; node && !/^H[123]$/.test(node.tagName); node = node.nextElementSibling) section.push(node);
    const context = [heading.textContent, ...section.filter(el => el.tagName === 'P').map(el => el.textContent)].join(' ');
    const kind = /予告番組|予告特別通信|特別放送|生放送/.test(context) ? 'stream' : 'general';
    for (const table of section.filter(el => el.tagName === 'TABLE')) {
      for (const row of table.rows) {
        const code = codeText(row.cells[0]?.querySelector('input[readonly]')?.value);
        if (!code) continue;
        const cell = row.cells[0].textContent;
        if (closed || /期限切れ|期限終了|使用不可/.test(cell)) {
          expired.push(code);
          continue;
        }
        const ends = japaneseDeadline(cell, edited) ?? japaneseDeadline(heading.textContent, edited);
        if (ends || !/\d{1,2}\s*[月/]\s*\d{1,2}/.test(cell + heading.textContent)) {
          codes.push({ code, kind, ends, checked: edited });
        }
      }
    }
  }
  if (!recognized) throw Error('Game8 section unavailable');
  return { codes, expired };
}
