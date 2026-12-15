import { validateCatalog } from './public-data.js';
import { useCatalog, games, FANS, PICKUP, PROMI, KAPTION, FEED, IMPACT_NEWS, PLANET_NEWS, PLANET_CODES } from './games.js';
import { parseCalendar, parseReleases, parseFansCodes, parseKaption, parseGame8, inertHTML } from './parsers.js';
import { parsePickup, parsePromi, parseFeed, parsePlanetCodes, parsePlanetNews, parseImpactNews } from './providers.js';
import { inspectChannel } from './video.js';

async function readText(url, timeout = 12_000) {
  const response = await fetch(url, {
    credentials: 'omit', cache: 'no-cache', referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(timeout)
  });
  if (!response.ok) throw Error('HTTP ' + response.status);
  const body = await response.text();
  if (!body || body.length > 6_000_000) throw Error('unexpected response size');
  return body;
}

async function read(url) {
  return inertHTML(await readText(url));
}

async function collect(key, message, shared) {
  if (key === 'calendar') return parseCalendar(await read(FANS + '/calendar'));
  if (key === 'releases') return parseReleases(await read(FANS + '/releases'));
  const [provider, id] = key.split('/');
  const game = games.find(entry => entry.id === id);
  if (!game) throw Error('unknown game');
  switch (provider) {
    case 'kaption':
      return parseKaption(JSON.parse(await readText(KAPTION + '?game=' + encodeURIComponent(game.kaption))), game);
    case 'fans':
      return parseFansCodes(await read(FANS + '/' + game.fans + '/codes'), game, Date.now());
    case 'feed':
      return parseFeed(await read(FEED + game.feed + '/codes/'), game, Date.now(), message.region);
    case 'pickup':
      shared.calendar ??= read(PICKUP);
      return parsePickup(await shared.calendar, game, Date.now(), message.region);
    case 'promi':
      return parsePromi(await read(PROMI), Date.now(), message.region);
    case 'game8':
      return parseGame8(await read(game.game8));
    case 'planetCodes':
      return parsePlanetCodes(await read(PLANET_CODES), Date.now());
    case 'planetNews':
      return parsePlanetNews(JSON.parse(await readText(PLANET_NEWS)));
    case 'impactNews':
      return parseImpactNews(await read(IMPACT_NEWS), Date.now(), message.region);
    case 'video': {
      const limit = Date.now() + 21_000;
      return inspectChannel(game, message.region, message.previous?.[id], url =>
        readText(url, Math.max(1, Math.min(7500, limit - Date.now()))));
    }
    default:
      throw Error('unknown source');
  }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message?.target !== 'collector' || !Array.isArray(message.keys)) return;
  useCatalog(message.catalog ? validateCatalog(message.catalog) : null);
  const shared = {};
  Promise.all(message.keys.map(async key => {
    try {
      return { key, data: await collect(key, message, shared) };
    } catch (error) {
      return { key, error: String(error.message || error).slice(0, 100) };
    }
  })).then(reply);
  return true;
});
