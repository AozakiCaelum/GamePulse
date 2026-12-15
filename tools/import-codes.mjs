// Optional offline import of local GachaFeed /codes/ snapshots. Regional rows
// remain in the native adapter and are never promoted to the global feed.
import fs from 'node:fs/promises';
import path from 'node:path';
import {games} from '../extension/src/games.js';
import {projectHTML} from '../extension/src/safe-markup.js';
import {parseFeed} from '../extension/src/providers.js';
import {validateGame} from '../extension/src/public-data.js';
import {pathToFileURL} from 'node:url';

export function extract(html, game, captured) {
  const projected=projectHTML(html);
  const entries=[...projected.matchAll(/<div data-gp-json="">([\s\S]*?)<\/div>/g)].map(m=>({
    textContent:m[1].replaceAll('&lt;','<').replaceAll('&amp;','&')
  }));
  const doc={querySelectorAll:selector=>selector==='[data-gp-json]'?entries:[]};
  const {codes}=parseFeed(doc,game,captured,'en');
  return codes.filter(c=>!c.ends || c.ends>captured).map(c=>({
    code:c.code, kind:c.kind, ends:c.ends ? new Date(c.ends).toISOString() : null, mirror:'feed'
  }));
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [, , dir,timestamp]=process.argv;
  if(!dir || !Number.isFinite(Date.parse(timestamp))) throw Error('Expected snapshot directory and ISO capture time');
  for(const game of games.filter(g=>g.feed)){
    const filename='data/'+game.id+'.json';
    const data=JSON.parse(await fs.readFile(filename,'utf8'));
    const html=await fs.readFile(path.join(dir,'gf'+game.feed),'utf8');
    const fixed=data.codes.filter(c=>c.mirror!=='feed');
    const reserved=new Set([...fixed.map(c=>c.code),...data.expired].map(c=>c.toUpperCase()));
    data.codes=[...fixed];
    for(const c of extract(html,game,Date.parse(timestamp))) {
      if(reserved.has(c.code.toUpperCase())) continue;
      reserved.add(c.code.toUpperCase());
      data.codes.push(c);
    }
    data.snapshot=timestamp;
    validateGame(game.id,data);
    await fs.writeFile(filename,JSON.stringify(data,null,2)+'\n');
    console.log(game.id,data.codes.length);
  }
}
