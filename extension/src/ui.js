export const $ = id => document.getElementById(id);

export function el(tag, className, text) {
  const out = document.createElement(tag);
  if (className) out.className = className;
  if (text != null) out.textContent = text;
  return out;
}

export function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'glyph');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

export function picture(game) {
  const img = el('img');
  img.addEventListener('error', () => { img.src = 'assets/pulse128.png'; }, { once:true });
  img.src = game.icon;
  img.alt = '';
  img.draggable = false;
  return img;
}

export function label(node, title) {
  node.title = title;
  node.setAttribute('aria-label', title);
  return node;
}

export function button(title, handler, className = 'text-action', symbol) {
  const b = el('button', className);
  b.type = 'button';
  if (symbol) {
    label(b, title);
    b.append(icon(symbol));
  } else {
    b.textContent = title;
  }
  b.addEventListener('click', handler);
  return b;
}

export function link(url, name, className) {
  const a = el('a', className, name);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

let noticeTimer;
export function tell(msg) {
  clearTimeout(noticeTimer);
  $('notice').textContent = msg;
  $('notice').hidden = false;
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 1950);
}

export function statusText(record, status, t) {
  return t(status) + (record?.status === status && Number.isInteger(record.code) ? ' (' + record.code + ')' : '');
}

export function toggle(list, id, include) {
  const next = new Set(list);
  if (include) next.add(id);
  else next.delete(id);
  return [...next];
}
