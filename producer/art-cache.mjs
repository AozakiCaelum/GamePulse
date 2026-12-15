// Cache only the reviewed RC artwork for reproducible screenshots.
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validateGame} from '../extension/src/public-data.js';
const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
const allow=new Set();
for(const {id} of await read('data/catalog.json')){
 const game=validateGame(id,await read('data/'+id+'.json'));
 for(const c of game.pickups.flatMap(p=>p.characters))if(c.image)allow.add(c.image);
}
const map={};
await fs.mkdir('build/art',{recursive:true});
for(const {image,sha256} of await read('docs/portraits.json')){
 if(!image||map[image]||!allow.has(image))continue;
 const r=await fetch(image,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(30000)});
 if(!r.ok||Number(r.headers.get('content-length'))>10000000)throw Error('Check artwork '+image);
 const data=Buffer.from(await r.arrayBuffer());
 const hash=createHash('sha256').update(data).digest('hex');
 if(hash!==sha256)throw Error('Review changed artwork before using it '+image);
 map[image]='build/art/'+hash;
 await fs.writeFile(map[image],data);
}
await fs.writeFile('build/art-map.json',JSON.stringify(map));
console.log(Object.keys(map).length,'verified artwork files');
