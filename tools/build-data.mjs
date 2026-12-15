import fs from 'node:fs/promises';
import {sha,validateCatalog,validateGame} from '../extension/src/public-data.js';
import {games} from '../extension/src/games.js';
const read=async path=>JSON.parse(await fs.readFile(path,'utf8'));
const records=await read('data/reviews.json');
const catalog=validateCatalog(await read('data/catalog.json'));
const manifest={schema:1,revision:await read('data/revision.json'),files:{}};
if(!Number.isSafeInteger(manifest.revision) || manifest.revision<=0) throw Error('Invalid revision');
const output=new Map();
const encode=x=>new TextEncoder().encode(JSON.stringify(x)+'\n');
async function add(id,body){
  const raw=encode(body);
  if(raw.length>131072) throw Error('Oversize '+id);
  const digest=await sha(raw);
  manifest.files[id]=digest;
  output.set(digest,raw);
}
await add('catalog',catalog);
for (const g of games) if (!catalog.find(item=>item.id===g.id)) throw Error('Missing built-in '+g.id);
for (const g of catalog){
  const id=g.id;
  if(g.icon) await fs.access('extension/'+g.icon);
  const data=validateGame(id,await read('data/'+id+'.json'));
  for (const row of data.pickups) {
    const digest=await sha(encode(row));
    if (!records.some(r=>r.game===id && r.source===row.source && r.approved===digest && r.publisher && r.date)) {
      throw Error('Official announcement must be checked before release: '+id+' '+row.source+' '+digest);
    }
  }
  await add(id,data);
}
const folder='extension/public';
const old=await read(folder+'/manifest.json').catch(()=>null);
if (old && (manifest.revision<old.revision || manifest.revision===old.revision &&
  JSON.stringify(manifest.files)!==JSON.stringify(old.files))) throw Error('Increase data/revision.json');
if(process.argv.includes('--check')){
 console.log('Validated without writing',catalog.length,'games');
 process.exit(0);
}
await fs.mkdir(folder+'/files',{recursive:true});
for(const [key,body] of output) await fs.writeFile(folder+'/files/'+key+'.json',body);
await fs.writeFile(folder+'/manifest.json',encode(manifest));
for(const f of await fs.readdir(folder+'/files')) {
  if(/^[a-f0-9]{64}\.json$/.test(f) && !output.has(f.slice(0,-5))) await fs.unlink(folder+'/files/'+f);
}
console.log('Verified',catalog.length,'games,',output.size,'distinct files, revision',manifest.revision);
