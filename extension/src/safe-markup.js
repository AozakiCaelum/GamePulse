// Strictly project untrusted pages onto the small vocabulary used by collectors.
// Only reconstructed tags reach the browser parser. Dropped input never becomes
// a DOM attribute, even for malformed tags, SVG, quoted ">" or event handlers.
const tags = new Set(('a article aside b br button code dd details div dl dt em footer h1 h2 h3 h4 header i ' +
  'input label li link main nav ol p section small span strong summary table tbody td tfoot th thead time tr ul').split(' '));
const attrs = new Set(('aria-labelledby class datetime hidden href id itemprop readonly rel scope title value ' +
  'data-copy data-copy-code data-deadline data-expired-label data-g data-game data-kind data-kind-section ' +
  'data-label data-layer data-conf data-scope data-status data-until data-when').split(' '));
const raw = new Set(['style','script','iframe','textarea','title','noscript','xmp']);
const escape = value => value.replaceAll('<','&lt;').replaceAll('"','&quot;');

export function projectHTML(source) {
  if (typeof source !== 'string' || source.length > 6_000_000) throw Error('Page too large');
  const result = [], tag = /<(\/?)([a-z][a-z0-9:-]*)/iy;
  const attr = /[^\s=/>"'<]+/y, unquoted = /[^\s>]+/y;
  let i = 0;
  while (i < source.length) {
    const next = source.indexOf('<', i);
    if (next < 0) { result.push(source.slice(i)); break; }
    result.push(source.slice(i, next));
    if (source.startsWith('<!--', next)) {
      const end = source.indexOf('-->', next + 4);
      if (end < 0) break;
      i = end + 3;
      continue;
    }
    tag.lastIndex = next;
    const hit = tag.exec(source);
    if (!hit) { result.push('&lt;'); i = next + 1; continue; }
    const name = hit[2].toLowerCase(), allowed = new Map();
    i = tag.lastIndex;
    let json = false;
    while (i < source.length && source[i] !== '>') {
      attr.lastIndex = i;
      const m = attr.exec(source);
      if (!m) { ++i; continue; }
      const key = m[0].toLowerCase();
      i = attr.lastIndex;
      while (i < source.length && /\s/.test(source[i])) ++i;
      let value = '';
      if (source[i] === '=') {
        ++i;
        while (i < source.length && /\s/.test(source[i])) ++i;
        const q = source[i];
        if (q === '"' || q === "'") {
          const end = source.indexOf(q, i+1);
          if (end < 0) { i = source.length; break; }
          value = source.slice(i + 1, end);
          i = end + 1;
        } else {
          unquoted.lastIndex = i;
          value = unquoted.exec(source)?.[0] || '';
          i += value.length;
        }
      }
      if (key === 'type' && value.toLowerCase() === 'application/json') json = true;
      if (attrs.has(key) && !allowed.has(key) && value.length <= 4096) allowed.set(key, value);
    }
    if (i++ >= source.length) break;
    if (hit[1]) {
      if (tags.has(name)) result.push('</' + name + '>');
      continue;
    }
    if (raw.has(name)) {
      const closing = new RegExp('</' + name + '\\s*>','ig');
      closing.lastIndex = i;
      const end = closing.exec(source);
      if (!end) break;
      if (name === 'script' && json) {
        const body = source.slice(i, end.index);
        result.push('<div data-gp-json="">', body.replaceAll('&','&amp;').replaceAll('<','&lt;'), '</div>');
      }
      i = closing.lastIndex;
      continue;
    }
    if (!tags.has(name)) continue;
    result.push('<' + name);
    for (const [key,value] of allowed) {
      result.push(' ' + (key === 'href' ? 'data-gp-href' : key) + '="' + escape(value) + '"');
    }
    result.push('>');
  }
  return result.join('');
}
