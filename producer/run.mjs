import {verifiedArchive,retire} from './archive.mjs';
// Run from project root. Never logs into a service, publishes or writes to a git repository.
import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {games} from '../extension/src/games.js';
import {validateGame,validateCatalog} from '../extension/src/public-data.js';
import {gather} from './sources.mjs';
import {combine,interval} from './merge.mjs';
import {notices} from './announcements.mjs';
import {scan,extras,assess} from './quality.mjs';
import {renderer} from './render.mjs';
const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
const write=(p,v)=>fs.writeFile(p,JSON.stringify(v,null,2)+'\n');
const exists=async p=>fs.stat(p).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e});
const build=(cwd,tool,...args)=>execFileSync(process.execPath,['tools/'+tool+'.mjs',...args],{cwd,stdio:'inherit'});
export async function inputs(root='.'){
 const catalog=validateCatalog(await read(root+'/data/catalog.json'));
 const files={catalog};
 for(const {id} of catalog)files[id]=validateGame(id,await read(root+'/data/'+id+'.json'));
 return files;
}
export async function update(files,{now,results,links,indexReview=[],fullCheck=false,archive={}},get){
 const changed=[],faults=results.filter(r=>r.error).map(({key,error})=>({key,error}));
 if(!results.some(r=>r.data && !r.key.startsWith('video/')))throw Error('No usable data. Kept last release.');
 const next=structuredClone(files);
 for(const {id} of files.catalog){
  try{next[id]=combine(games.find(g=>g.id===id)||{id},next[id],results,now);}
  catch{faults.push({key:id,error:'invalid response; retained previous data'});}
 }
 const {review,added}=await notices(next,links,now,get,archive);
 review.push(...indexReview);
 await extras(next,results,now,added,review);
 const removed=retire(next,now);
 const coverage=fullCheck?assess(next,results,review,now):{};
 for(const {id} of next.catalog){
  validateGame(id,next[id]);
  if(JSON.stringify(next[id])!==JSON.stringify(files[id]))changed.push(id);
 }
 return {files:next,added,removed,report:{retired:removed.length,at:new Date(now).toISOString(),changed,attempts:results.length,faults,review,coverage}};
}
async function promote(dir){
 // Each path is fully built and validated before the first rename. Roll back on failure.
 const pending=[];
 await fs.mkdir('build/previous',{recursive:true});
 const backup=await fs.mkdtemp('build/previous/run-');
 try{
  for(const [from,to] of [['data','data'],['extension/public','extension/public'],['dist','dist'],['GamePulse_2.4.0_RC3_Preview.html','GamePulse_2.4.0_RC3_Preview.html']]){
   const old=backup+'/'+to.replace('/','-');
   const had=await exists(to);
   if(had)await fs.rename(to,old);
   pending.push({to,old,had});
   await fs.rename(dir+'/'+from,to);
  }
 }catch(error){
  for(const {to,old,had} of pending.reverse()){
   await fs.rm(to,{recursive:true,force:true});
   if(had)await fs.rename(old,to);
  }
  throw error;
 }
 console.log('Private rollback copy:',backup);
}
export async function cycle({capture,articleReader,fast=false,force=false,clock=Date.now(),dry=false}={}){
 await fs.mkdir('build',{recursive:true});
 const lock=await fs.open('build/refresh.lock','wx');
 let dir,browser;
 try{
  const files=await inputs();
  const old=await read('extension/public/manifest.json');
  // Fail before any new approval can be made for edited manual records.
  build('.','build-data','--check');
  const rev=await read('data/revision.json');
  if(rev<old.revision)throw Error('Refusing rollback');
  const recent=games.filter(g=>files[g.id]?.events.some(e=>e.kind==='livestream' &&
    Date.parse(e.at)-600000<=clock && clock<Date.parse(e.at)+10800000));
  fast=fast && !!recent.length;
  const snapshot=capture||{now:clock,...await gather({now:clock,fast,list:fast?recent:games})};
  if(fast)snapshot.links={};
  else if(await exists('data/official-links.json')){
   const extra=await read('data/official-links.json');
   for(const [id,urls] of Object.entries(extra)){
    if(!Array.isArray(urls)||urls.length>12||!Object.hasOwn(files,id)||id==='catalog')throw Error('Invalid list of notices');
    snapshot.links[id]=[...snapshot.links[id]||[],...urls];
   }
  }
  if(!articleReader) {
   try{browser=await renderer(fast?null:process.env.GAMEPULSE_CHROMIUM);}
   catch{browser=await renderer(null);snapshot.results.push({key:'renderer',error:'Static articles only'});}
  }
  if(!capture&&!fast){
   snapshot.fullCheck=true;
   if(process.env.GAMEPULSE_CHROMIUM)snapshot.indexReview=await scan(snapshot.links,articleReader||browser.get);
   else snapshot.indexReview=[{status:'dynamic-index-skipped'}];
  }
  const archived=await exists('data/archive.json')?await read('data/archive.json'):[];
  snapshot.archive=await verifiedArchive(archived,await read('data/reviews.json'));
  const {files:next,added,report,removed}=await update(files,snapshot,articleReader||browser.get);
  const actualChange=report.changed.length>0;
  const revision=actualChange?rev+1:rev;
  const critical=report.faults.length>0;
  const delay=interval(next,clock,critical);
  Object.assign(report,{revision,delay,fast,rendered:!!process.env.GAMEPULSE_CHROMIUM,preview:dry});
  await write('build/review.json',report);
  console.log('Collection',report.at,'changed',report.changed,'failed',report.faults.length,'of',report.attempts);
  if(!dry && (actualChange || force || rev!==old.revision || !await exists('dist/index.html'))){
   dir=await fs.mkdtemp('build/stage-');
   for(const path of ['extension','web','tools','data','package.json'])await fs.cp(path,dir+'/'+path,{recursive:true});
   for(const id of report.changed)await write(dir+'/data/'+id+'.json',next[id]);
   if(removed.length)await write(dir+'/data/archive.json',[...archived,...removed]);
   if(added.length)await write(dir+'/data/reviews.json',[...await read('data/reviews.json'),...added]);
   await write(dir+'/data/revision.json',revision);
   build(dir,'build-data');build(dir,'build-web');
   // Keep the previous generation for clients that already received its index.
   await fs.cp('extension/public/files',dir+'/dist/public/files',{recursive:true});
   await promote(dir);
  }
  return report;
 }finally{
  await browser?.close().catch(()=>{});
  if(dir)await fs.rm(dir,{recursive:true,force:true});
  await lock.close();await fs.unlink('build/refresh.lock');
 }
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
 const watch=process.argv.includes('--watch');
 let full=0;
 do{
  let delay=900000;
  try{
   const now=Date.now();
   const report=await cycle({fast:now-full<21600000,force:process.argv.includes('--rebuild'),dry:process.argv.includes('--dry')});
   const site=process.argv.find(x=>x.startsWith('--site='));
   if(site && !report.preview && (!full || report.changed.length || !await exists('build/pages/index.html')))
    execFileSync(process.execPath,['tools/ready.mjs',site.slice(7)],{stdio:'inherit'});
   if(!report.fast)full=now;
   if(report.fast && report.faults.length)full=0;
   delay=report.delay;
  }catch(e){if(!watch)throw e;console.error(e.message);if(e.code==='EEXIST')throw e;}
  if(watch)await wait(Math.max(30000,Math.min(delay,full?full+21600000-Date.now():delay)));
 }while(watch);
}
