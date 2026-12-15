export { NEXON, locales, redeemLink } from './links.js';
// 한국 출시일 기준. 같은 날이면 배열 순서를 사용합니다. id는 업그레이드 시 유지하세요.
export const games = [
  {
    id: 'genshin', release: '2020-09-28', icon: 'assets/genshin.png', fans: 'genshin', kaption: 'genshin', feed: 'genshin',
    names: { ko: '원신', ja: '原神', zh: '原神', en: 'Genshin Impact' },
    channels: { ko: 'UCcum1rCJ5GJeQ_xv0xrohqg', ja: 'UCAVR6Q0YgYa8xwz8rdg9Mrg', zh: 'UCapD-I9_3ujAA1mvk_uLmGA', en: 'UCiS882YPwZt1NfaM0gR0D9Q' },
    redeem: 'https://genshin.hoyoverse.com/en/gift',
    check: { biz: 'hk4e_global', act: 'e202102251931481', api: 'sg-hk4e-api.hoyolab.com/event/sol', path: 'ys/event/signin-sea-v3/index.html' }
  },
  {
    id: 'starrail', release: '2023-04-26', icon: 'assets/starrail.png', fans: 'hsr', kaption: 'starrail', feed: 'hsr',
    names: { ko: '붕괴: 스타레일', ja: '崩壊：スターレイル', zh: '崩坏：星穹铁道', en: 'Honkai: Star Rail' },
    channels: { ko: 'UCH33CJMcI0XZUpIhWRHiUuw', ja: 'UCrzCIt5o0X88G9bCdrdbv6g', zh: 'UCzuIcjh24KYVZBhYhcFYCrQ', en: 'UC2PeMPA8PAOp-bynLoCeMLA' },
    redeem: 'https://hsr.hoyoverse.com/gift',
    check: { biz: 'hkrpg_global', act: 'e202303301540311', api: 'sg-public-api.hoyolab.com/event/luna/os', path: 'bbs/event/signin/hkrpg/index.html' }
  },
  {
    id: 'zzz', release: '2024-07-04', icon: 'assets/zzz.png', fans: 'zzz', kaption: 'zzz', feed: 'zzz',
    names: { ko: '젠레스 존 제로', ja: 'ゼンレスゾーンゼロ', zh: '绝区零', en: 'Zenless Zone Zero' },
    channels: { ko: 'UCmry1hfaRHI_iTfxUMhC8mA', ja: 'UCt09C9DPSuOGpHoitbcyCIQ', zh: 'UCrKGzTQagpv70TP7f25itzw', en: 'UC2SpC8rL9LaeQriE4YNdyzA' },
    redeem: 'https://zenless.hoyoverse.com/redemption',
    check: { biz: 'nap_global', act: 'e202406031448091', api: 'sg-public-api.hoyolab.com/event/luna/zzz/os', signGame: 'zzz', path: 'bbs/event/signin/zzz/e202406031448091.html' }
  },
  {
    id: 'wuwa', release: '2024-05-23', icon: 'assets/wuwa.png', fans: 'wuwa', kaption: 'wuwa', feed: 'wuwa',
    names: { ko: '명조', ja: '鳴潮', zh: '鸣潮', en: 'Wuthering Waves' },
    channels: { ko: 'UCKuq0c-RXYaulECSuu5hFug', ja: 'UCGc93NguHRwzv1Rw9MyIcxQ', zh: 'UCVZqteUtWfSnwQ0ShjHixVw', en: 'UC0Bi5KMcECRVYis5Gb_ZYZQ' },
    game8: 'https://game8.jp/meicho/610907'
  },
  {
    id: 'planet', release: '2026-12-04', icon: 'assets/planet.png', extra: ['planetCodes', 'planetNews'], feed: 'petitplanet',
    names: { ko: '쁘띠플래닛', ja: 'プチプラネット', zh: '星布谷地', en: 'Petit Planet' },
    channels: { ko: 'UCAkONo_z82XtSbVtNiARhmg', ja: 'UCsmdTIghmSa00bGpfoZEyxw', zh: 'UCFy0JbffEpKQ5yn6YYF7VeA', en: 'UC5Qv07LfJfNHQGDfSjalw2Q' },
    redeem: 'https://planet.hoyoverse.com/en-us/redeem',
    check: { biz: 'hyg_global', act: 'e202611201450041', api: 'sg-act-public-api.hoyolab.com/event/luna/hyg/os', signGame: 'hyg', path: 'planet/mx-community/signin/index.html' }
  },
  {
    id: 'hi3', release: '2017-10-17', icon: 'assets/hi3.png', extra: ['impactNews'], feed: 'hi3',
    names: { ko: '붕괴3rd', ja: '崩壊3rd', zh: '崩坏3', en: 'Honkai Impact 3rd' },
    channels: { ko: 'UCHnxdu0qphnV3vrERNtCqpw', ja: 'UCRmYt_U1lxTwMVQsDl_MFcA', zh: 'UCe5a9ylIQ4xT8PvQPlroWeA', en: 'UCko6H6LokKM__B03i5_vBQQ' },
    check: { biz: 'bh3_os', act: 'e202110291205111', api: 'sg-public-api.hoyolab.com/event/mani', path: 'bbs/event/signin-bh3/index.html' }
  },
  {
    id: 'endfield', release: '2026-01-22', icon: 'assets/endfield.png',
    feed: 'endfield', fans: 'endfield', kaption: 'endfield', pickup: '명일방주: 엔드필드',
    names: { ko: '엔드필드', ja: 'エンドフィールド', zh: '明日方舟：终末地', en: 'Arknights: Endfield' },
    channels: { ko: 'UCIf9gYpmmIJV7flBhUhuqYQ', ja: 'UCGVCAOZvDH7_fmuRVxkusFQ', zh: 'UCHgbMCAmdjqCQy38-_KlODg', en: 'UCowPaVRBzg8CE6K4CB6LJfw' }
  },
  {
    id: 'nte', release: '2026-04-29', icon: 'assets/nte.png', feed: 'nte', fans: 'nte', pickup: '이환',
    names: { ko: '이환', ja: 'NTE', zh: '异环', en: 'Neverness to Everness' },
    channels: { ko: 'UC0042GfGERAl0AzXR0j8TPA', ja: 'UClKUii0-uZwx6QOFIEJ1foA', zh: 'UCP363wgDiNGwXynMKNWAF8Q', en: 'UCIc-uir_VVR8D2RlUyP29Aw' }
  },
  {
    id: 'azur', release: '2026-11-26', icon: 'assets/azur.png', feed: 'azurpromilia',
    pickup: '아주르 프로밀리아', extra: ['promi'],
    names: { ko: '아주르 프로밀리아', ja: 'アズールプロミリア', zh: '蓝色星原：旅谣', en: 'Azur Promilia' },
    channels: { ko: 'UC-oeDuoqDPpQ_OmgVP2Rh2Q', ja: 'UC8Y1ecushe-u55Ggte9NS-w', zh: 'UClvx9tI9765ChDFcpB4eIYA', en: 'UCZDQuug3gZfGE5LP6_dqJkg' }
  },
  {
    id: 'silver', release: '2026-12-14', icon: 'assets/silver.png', feed: 'silverpalace', pickup: '실버 팰리스',
    names: { ko: '실버팰리스', ja: '白銀の城', zh: '白银之城', en: 'Silver Palace' },
    channels: { ko: 'UC2_90rY9bL2-aAK1Ttox6Pw', ja: 'UCPExL9t6aDyF7rT4NEtiPZw', zh: 'UChR2SBWD_jIPe0TL6D6Luxg', en: 'UC53zdVfeiX0CSqm-pwol-3A' }
  }
].sort((a, b) => (a.release || '9999').localeCompare(b.release || '9999'));

export const PICKUP = 'https://www.pickupcal.com/';
export const PROMI = 'https://promi.gg/coupons/';
export const FANS = 'https://gachafans.com';
export const KAPTION = 'https://api.kaption.one/api/app/codes';
export const FEED = 'https://gachafeed.moe/';
export const PLANET_NEWS = 'https://sg-public-api-static.hoyoverse.com/content_v2_user/app/907f8382b1f64f32/getContentList?isPreview=0&iChanId=1280&iPage=1&iPageSize=12&sLangKey=en-us';
export const PLANET_CODES = 'https://askpetitplanet.com/codes';
export const IMPACT_NEWS = 'https://marisaimpact.com/';
export const YOUTUBE = 'https://www.youtube.com';

export function sourcesFor(game) {
  return [
    ...(game.fans ? ['calendar', 'releases', 'fans/' + game.id] : []),
    ...(game.kaption ? ['kaption/' + game.id] : []),
    ...(game.game8 ? ['game8/' + game.id] : []),
    ...(game.feed ? ['feed/' + game.id] : []),
    ...(game.pickup ? ['pickup/' + game.id] : []),
    ...(game.extra || []).map(provider => provider + '/' + game.id),
    ...(game.channels ? ['video/' + game.id] : [])
  ];
}

export function allSources() {
  return [...new Set(games.flatMap(sourcesFor))];
}

export function channelUrl(game, region) {
  return YOUTUBE + '/channel/' + (game.channels[region] || game.channels.en);
}

// JSON can change public metadata, never a credential-bearing endpoint.
const builtins = new Map(games.map(g => [g.id, g]));
export function useCatalog(catalog) {
  const list = new Map(builtins);
  for (const entry of catalog || []) {
    const {id, release, names, icon, channels} = entry;
    const original = builtins.get(id);
    list.set(id, {...original, id, release, names, icon:icon || original?.icon || 'assets/pulse128.png',
      channels:channels || original?.channels});
  }
  games.splice(0, games.length, ...[...list.values()].sort((a,b) => a.release.localeCompare(b.release)));
}
