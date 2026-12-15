// Only read public collector rows. Never serialize state, preferences, histories,
// locations, account data, private URLs, or arbitrary response text.
import fs from 'node:fs/promises';
import {games,sourcesFor} from '../extension/src/games.js';
import {validateGame} from '../extension/src/public-data.js';
const [,,input,asOf]=process.argv;
const now=Date.parse(asOf);
if (!input || !Number.isFinite(now)) throw Error('Expected collector JSON path and ISO as-of date');
const {sources}=JSON.parse(await fs.readFile(input,'utf8'));
const iso=n=>new Date(n).toISOString();
const staged=[];
for(const g of games){
  const filename='data/'+g.id+'.json';
  const doc=JSON.parse(await fs.readFile(filename,'utf8'));
  const known=new Set(doc.codes.filter(c=>!c.mirror).map(c=>c.code.toUpperCase()));
  const expired=new Set(doc.expired);
  const rows=new Map();
  const times=[];
  for(const key of sourcesFor(g)){
    const [provider]=key.split('/');
    if(!['feed','fans','kaption','game8','planetCodes'].includes(provider))continue;
    const source=sources[key];
    if(!source?.success || !Array.isArray(source.data?.codes))continue;
    times.push(source.success);
    for(const code of source.data.expired||[])expired.add(code.toUpperCase());
    for(const item of source.data.codes){
      const id=item.code.toUpperCase();
      if(item.ends && item.ends<=now)expired.add(id);
      const old=rows.get(id);
      const earliest=Math.min(item.ends || Infinity,old?.ends?Date.parse(old.ends):Infinity);
      rows.set(id,{code:item.code,kind:item.kind==='stream'||old?.kind==='stream'?'stream':'general',
        ends:Number.isFinite(earliest)?iso(earliest):null,mirror:provider});
    }
  }
  if(!times.length)continue;
  doc.snapshot=iso(Math.min(...times));
  doc.expired=[...expired].sort();
  doc.codes=doc.codes.filter(c=>!c.mirror && !expired.has(c.code.toUpperCase()));
  for(const [id,c] of rows)if(!expired.has(id)&&!known.has(id))doc.codes.push(c);
  doc.events=doc.events.filter(e=>!e.mirror);
  if(g.fans)for(const e of sources.calendar?.data?.events || []){
    if(e.slug!==g.fans||e.kind!=='version'||e.at<=now||!e.version||e.certainty==='estimated'||
      doc.events.some(x=>x.version===e.version && x.kind===e.kind))continue;
    doc.events.push({kind:'version',version:e.version,at:iso(e.at),mirror:'calendar'});
  }
  staged.push([filename,validateGame(g.id,doc)]);
}
for(const [name,data] of staged)await fs.writeFile(name,JSON.stringify(data,null,2)+'\n');
