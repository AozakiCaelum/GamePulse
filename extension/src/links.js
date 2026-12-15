export const NEXON = 'https://coupon.nexon.com/azurpromilia';
export const locales = { ko: 'ko-kr', ja: 'ja-jp', zh: 'zh-cn', en: 'en-us' };

export function redeemLink(game, code, lang, region) {
  if (game.id === 'azur' && region === 'ko') return NEXON;
  if (game.id === 'silver') return null;
  if (!game.redeem) return null;
  const url = new URL(game.redeem);
  if (game.id === 'genshin') url.pathname = '/' + lang + '/gift';
  if (game.id === 'planet') url.pathname = '/' + locales[lang] + '/redeem';
  url.searchParams.set('code', code);
  return url.href;
}

