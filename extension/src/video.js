import { channelUrl, YOUTUBE } from './games.js';
import { instant } from './parsers.js';
import { HOUR, MINUTE } from './time.js';

const specialTitle = /특별\s*(?:생?방송|프로그램)|스페셜\s*프로그램|프리뷰\s*방송|정식 출시 프리뷰|リリース直前(?:生放送|スペシャル|特別番組)|予告(?:特別番組|番組|特別通信|生放送)|公式生放送|特別生放送|スペシャルプログラム|前瞻(?:直播|特[别別][节節]目|特[别別]通[訊讯]|[节節]目)|預覽特別節目|特别直播|特別直播|special (?:preview|program|broadcast|livestream)|preview (?:livestream|broadcast)|version [\d.]+ (?:preview|livestream)|hyperion lounge|dev(?:eloper)? livestream/i;
const videoId = /^[a-zA-Z0-9_-]{11}$/;
const channelIdFor = (game, region) => game.channels[region] || game.channels.en;
const versionOf = title => title.match(/(?:\bver(?:sion)?\.?\s*|\bv\s*|^|[^\d])(\d+\.\d+)(?!\d)/i)?.[1] || '';
const startTime = seconds => /^\d{10}$/.test(String(seconds)) ? Number(seconds) * 1000 : null;

function embedded(text, name) {
  const marker = 'var ' + name + ' = ';
  const pos = text.indexOf(marker);
  if (pos < 0) return null;
  const start = pos + marker.length;
  const end = text.indexOf('</script>', start);
  if (end < 0) return null;
  try {
    return JSON.parse(text.slice(start, end).trim().replace(/;\s*$/, ''));
  } catch {
    return null;
  }
}

function *videos(node) {
  if (!node || typeof node !== 'object') return;
  if (node.lockupViewModel) {
    const v = node.lockupViewModel;
    const meta = v.metadata?.lockupMetadataViewModel;
    yield { id: v.contentId, title: meta?.title?.content, badges: v.contentImage, info: meta?.metadata };
  } else if (node.videoRenderer) {
    const v = node.videoRenderer;
    yield { id: v.videoId, title: v.title?.runs?.map(run => run.text).join(''), badges: [v.upcomingEventData, v.badges, v.thumbnailOverlays], info: v.publishedTimeText };
  } else {
    for (const child of Object.values(node)) yield* videos(child);
  }
}

export function candidate(html, channelId) {
  const data = embedded(html, 'ytInitialData');
  if (!data?.contents || data.metadata?.channelMetadataRenderer?.externalId !== channelId) {
    throw Error('YouTube channel metadata unavailable');
  }
  let first;
  let count = 0;
  for (const row of videos(data.contents)) {
    if (++count > 28) break;
    if (!videoId.test(row.id) || !specialTitle.test(row.title)) continue;
    const badges = JSON.stringify(row.badges || {});
    const onAir = /"(?:BADGE_STYLE_TYPE_LIVE_NOW|THUMBNAIL_(?:OVERLAY_)?BADGE_STYLE_LIVE|LIVE_NOW|LIVE)"/.test(badges);
    const item = { id: row.id, title: row.title, onAir, at: startTime(badges.match(/"startTime":"?(\d{10})/)?.[1]) };
    if (onAir) return item;
    if (/UPCOMING|upcomingEventData|"startTime"/i.test(badges)) {
      if (!first?.upcoming) first = { ...item, upcoming: true };
      continue;
    }
    const past = /스트리밍 시간:|Streamed .* ago|配信済み|前にライブ配信|前直播|前串流|直播時間|BADGE_STYLE_TYPE_SIMPLE|"text":"\d+:\d+/i.test(JSON.stringify(row.info || '') + badges);
    if (!past) first ??= item;
  }
  return first;
}

export function parseWatch(html, game, region, now) {
  const player = embedded(html, 'ytInitialPlayerResponse');
  const video = player?.videoDetails;
  const meta = player?.microformat?.playerMicroformatRenderer;
  const live = meta?.liveBroadcastDetails;
  if (!video || video.channelId !== channelIdFor(game, region) || !videoId.test(video.videoId)) throw Error('No matching YouTube video');
  if (!specialTitle.test(video.title)) return null;
  const offline = player.playabilityStatus?.liveStreamability?.liveStreamabilityRenderer?.offlineSlate?.liveStreamOfflineSlateRenderer;
  const at = instant(live?.startTimestamp) || startTime(offline?.scheduledStartTime);
  const finish = instant(live?.endTimestamp);
  const running = live?.isLiveNow === true || video.isLive === true;
  if (!at && !running) return null;
  const start = at || now;
  if (finish && finish < now - 4 * HOUR) return null;
  if (!running && !finish && start < now - 3 * HOUR) return null;
  const url = YOUTUBE + '/watch?v=' + video.videoId;
  const version = versionOf(video.title);
  return { game: game.id, at: start, end: finish, kind: 'livestream', certainty: 'confirmed', version, url,
    live: running && (!finish || finish > now), unknownStart: !at, region, videoId: video.videoId, observed: now };
}

export async function inspectChannel(game, region, previous, readText) {
  const now = Date.now();
  const channel = channelUrl(game, region);
  const watch = async id => {
    const html = await readText(YOUTUBE + '/watch?v=' + id);
    return parseWatch(html, game, region, now);
  };
  const current = previous?.region === region && previous?.events?.[0];
  let unavailable;
  if (current && !current.end && current.at > now - 3 * HOUR && videoId.test(current.videoId)) {
    try {
      const event = await watch(current.videoId);
      if (event) return { region, events: [event] };
    } catch (error) { unavailable = error; }
  }
  const id = channelIdFor(game, region);
  let item = candidate(await readText(channel + '/streams'), id);
  if (!item && (game.pickup || ['planet', 'hi3', 'zzz'].includes(game.id))) {
    item = candidate(await readText(channel + '/videos'), id);
  }
  if (!item) return { region, events: [] };
  try {
    if (unavailable && current.videoId === item.id) throw unavailable;
    const event = await watch(item.id);
    return { region, events: event ? [event] : [] };
  } catch (error) {
    // The official channel may still expose a LIVE badge or an exact premiere
    // time even if the player is unavailable to signed-out viewers.
    if (!item.onAir && !(item.at > now)) throw error;
    const known = current?.videoId === item.id && !current.unknownStart ? current.at : null;
    const at = item.at || known;
    return { region, events: [{ game: game.id, at: at || now, unknownStart: !at, region,
      videoId: item.id, url: YOUTUBE + '/watch?v=' + item.id, observed: now, live: item.onAir,
      certainty: 'confirmed', kind: 'livestream', version: versionOf(item.title) }] };
  }
}

export function liveEvent(state, game, place, now) {
  const data = state.sources['video/' + game.id]?.data;
  if (data?.region !== place.region) return null;
  return data.events?.find(e => e.live && now >= e.observed && now - e.observed < 4 * MINUTE && (!e.end || now < e.end)) || null;
}
