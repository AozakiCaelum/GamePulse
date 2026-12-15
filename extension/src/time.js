import { DAY } from './parsers.js';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const LOCAL = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const formats = new Map();
const regions = new Map([
  ['Asia/Tokyo', 'ja'], ['Asia/Seoul', 'ko'], ['Asia/Shanghai', 'zh'], ['Asia/Urumqi', 'zh']
]);
const labels = { 'Asia/Seoul': 'KST', 'Asia/Tokyo': 'JST', 'Asia/Shanghai': 'CST', 'Asia/Urumqi': 'UTC+6' };

export function resolvePlace(country, zone) {
  let tz = zone || LOCAL;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
  } catch {
    tz = LOCAL;
  }
  const region = country ? ({ KR: 'ko', JP: 'ja', CN: 'zh' }[country] || 'en') : (regions.get(tz) || 'en');
  return { zone: tz, region };
}

function partsAt(time, zone) {
  if (!formats.has(zone)) formats.set(zone, new Intl.DateTimeFormat('en-US', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23', minute: '2-digit', second: '2-digit', timeZoneName: 'short'
  }));
  return Object.fromEntries(formats.get(zone).formatToParts(time).map(p => [p.type, p.value]));
}

export function dateText(time, zone = LOCAL, seconds = false) {
  const p = partsAt(time, zone);
  return p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute +
    (seconds && p.second !== '00' ? ':' + p.second : '') + ' (' + (labels[zone] || p.timeZoneName) + ')';
}

export function localDay(time, zone = LOCAL) {
  const p = partsAt(time, zone);
  return Date.UTC(+p.year, +p.month - 1, +p.day) / DAY;
}

export function themeAt(theme, now, zone) {
  if (theme !== 'auto') return theme;
  const hour = Number(partsAt(now, zone).hour);
  return hour >= 7 && hour < 19 ? 'light' : 'dark';
}

export function countdown(event, now, zone) {
  const delta = event.at - now;
  if (event.dateOnly) {
    const days = Math.round((Date.parse(event.dateOnly + 'T00:00:00Z') / DAY) - localDay(now, zone));
    return days > 0 ? 'D-' + days : 'D-DAY';
  }
  if (delta <= 0) return '00:00:00';
  if (delta >= DAY) return 'D-' + Math.max(1, localDay(event.at, zone) - localDay(now, zone));
  const seconds = Math.floor(delta / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}
