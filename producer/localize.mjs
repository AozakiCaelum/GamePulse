// Only join translations published under the SAME article ID, locale and period.
// Matching a list by article order alone can assign one character's name to another.
import {parseHTML} from 'linkedom';
export function translatedAgents(html,locale,end){
 const body=parseHTML(html).document.querySelector('.news-detail__content');
 if(!body)return [];
 const text=body.textContent.replace(/\s+/g,' ');
 const local=new Date(Date.parse(end)-60000+9*3600000).toISOString().slice(0,16).replace('T',' ').replaceAll('-','/');
 if(!text.includes(local)||!text.includes(locale==='ko'?'KST':'JST'))return [];
 const pattern=locale==='ko'?/한정 S급 에이전트\s*\[([^()[\]<>]{1,44})\([^)]+\)\]의 변조 획득 확률이 대폭 증가/g:/限定S級エージェント「([^「」（）<>]{1,44})（[^）]+）」の変調受信確率が大幅にアップ/g;
 return [...new Set([...text.matchAll(pattern)].map(m=>m[1].trim()))];
}
export async function localize(id,row,read,review){
 if(id==='endfield' && row.characters.some(c=>Object.keys(c.names).length<4))return enrichOperator(row,read,review);
 if(id!=='zzz'||!/^https:\/\/zenless\.hoyoverse\.com\/en-us\/news\/\d+$/.test(row.source))return;
 for(const [lang,path] of [['ko','ko-kr'],['ja','ja-jp']]){
  if(row.characters.every(c=>c.names[lang]))continue;
  const source=row.source.replace('/en-us/','/'+path+'/');
  let choices=[];
  try{choices=translatedAgents(await read(source),lang,row.ends)}catch{}
  const missing=row.characters.filter(c=>!c.names[lang]);
  const known=row.characters.flatMap(c=>c.names[lang]?[c.names[lang]]:[]);
  const rest=choices.filter(n=>!known.includes(n));
  if(choices.length===row.characters.length && known.every(n=>choices.includes(n)) && missing.length===1 && rest.length===1){
   missing[0].names[lang]=rest[0];
  }else review.push({id,source,status:'verify-name',lang,choices});
 }
}

// The four published operator pages share a stable key AND a displayed English codename.
// Never promote a roster entry to a banner. Only enrich a separately announced operator.
export function operatorIndex(html){
 const doc=parseHTML(html).document;
 const byKey=new Map();
 for(const tile of doc.querySelectorAll('[data-key][class*="OperatorItem_image"]')){
  const id=tile.getAttribute('data-key'),root=tile.parentElement;
  const name=root.querySelector('[class*="OperatorItem_nameText"]')?.textContent.trim();
  const codename=root.querySelector('[class*="OperatorItem_codename"]')?.textContent.replace(/^\s*\/\/\s*/,'').trim();
  if(!name||!codename||!/^[A-Za-z0-9_-]+$/.test(id))continue;
  const image=tile.getAttribute('style')?.match(/url\(["']?(https:\/\/web-static\.hg-cdn\.com\/endfield\/[a-zA-Z0-9_.\/-]+\.(?:png|webp))["']?\)/)?.[1];
  byKey.set(id,byKey.has(id)?null:{name,codename,image});
 }
 if(!byKey.size)throw Error('Missing operator directory');
 return byKey;
}
export const operators={
 en:'https://endfield.gryphline.com/en-us/operator',ko:'https://endfield.gryphline.com/ko-kr/operator',
 ja:'https://endfield.gryphline.com/ja-jp/operator',zh:'https://endfield.hypergryph.com/operator'
};
export async function enrichOperator(row,read,review){
 const id='endfield',source=row.source;
 const indices={};
 await Promise.all(Object.entries(operators).map(async ([lang,url])=>{
  try{indices[lang]=operatorIndex(await read(url));}
  catch{review.push({id,source:url,lang,status:'operator-index-failed'});}
 }));
 if(!indices.en||!indices.ko)return;
 for(const c of row.characters){
  const matches=[...indices.ko].filter(([,v])=>v&&v.name===c.names.ko);
  if(matches.length!==1)continue;
  const [key,ref]=matches[0];
  const canonical=indices.en.get(key);
  if(!canonical||canonical.codename!==ref.codename||canonical.name!==ref.codename)continue;
  for(const lang of ['en','ja','zh']){
   const v=indices[lang]?.get(key);
   if(v?.codename===canonical.codename && !c.names[lang])c.names[lang]=v.name;
  }
  if(!c.image&&canonical.image)review.push({id,source,status:'verify-face',key,artwork:[canonical.image]});
 }
}
