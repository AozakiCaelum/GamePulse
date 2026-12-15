// Produce a private extension and a sibling public web folder, never a deployment.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import {sha} from '../extension/src/public-data.js';
const request=new URL(process.argv[2]);
if(request.protocol!=='https:'||request.port||request.username||request.password||request.search||request.hash||
 !/^\/[a-zA-Z0-9_.\/-]*$/.test(request.pathname)||!request.pathname.endsWith('/'))throw Error('Expected a static site HTTPS root ending in /');
const run=(tool,...args)=>execFileSync(process.execPath,['tools/'+tool+'.mjs',...args],{stdio:'inherit'});
run('build-data');run('build-web');
const folder='build/pages';
const manifest=JSON.parse(await fs.readFile('extension/public/manifest.json'));
const files=['app.js','app.css','index.html','public/manifest.json'];
for(const key of Object.values(manifest.files)){
 const file='public/files/'+key+'.json';
 if(await sha(await fs.readFile('dist/'+file))!==key)throw Error('bad public file');
 files.push(file);
}
const catalog=JSON.parse(await fs.readFile('data/catalog.json'));
files.push('assets/BarlowCondensed-Bold.ttf','assets/BarlowCondensed-OFL.txt','assets/pulse48.png','assets/pulse128.png',
 ...catalog.map(g=>g.icon).filter(Boolean));
const base=new URL('public/',request).href;
await fs.mkdir('build',{recursive:true});
const stage=await fs.mkdtemp('build/public-');
try{
 for(const file of new Set(files)){
  const path='dist/'+file;
  if(!(await fs.lstat(path)).isFile())throw Error('unexpected file');
  await fs.cp(path,stage+'/'+file);
 }
 const cfg='build/remote-extension/src/feed-config.js';
 const existing=await fs.readFile(cfg,'utf8').catch(()=>null);
 if(existing===null)run('prepare-remote',base);
 else if(JSON.parse(await fs.readFile('build/remote-extension/manifest.json')).version_name!==JSON.parse(await fs.readFile('extension/manifest.json')).version_name || existing!=='export const feedURL = '+JSON.stringify(base)+';\n' ||
  JSON.parse(await fs.readFile('build/remote-extension/manifest.json')).version!==JSON.parse(await fs.readFile('extension/manifest.json')).version)
  throw Error('Move existing build/remote-extension aside before changing origin or package.');
 const old=await fs.readFile(folder+'/public/manifest.json','utf8').catch(()=>null);
 if(old){
  const prev=JSON.parse(old);
  if(prev.revision===manifest.revision && JSON.stringify(prev.files)!==JSON.stringify(manifest.files))throw Error('refusing changed files under same revision');
  if(prev.revision>manifest.revision)throw Error('refusing rollback');
  for(const key of Object.values(prev.files)){
   if(!/^[0-9a-f]{64}$/.test(key))throw Error('invalid prior manifest');
   const rel='/public/files/'+key+'.json';
   const bytes=await fs.readFile(folder+rel);
   if(await sha(bytes)!==key)throw Error('invalid prior hash');
   await fs.writeFile(stage+rel,bytes);
  }
  await fs.mkdir('build/previous',{recursive:true});
  const backup='build/previous/pages-'+Date.now();
  await fs.rename(folder,backup);
  try{await fs.rename(stage,folder);}
  catch(error){await fs.rename(backup,folder);throw error;}
 }else await fs.rename(stage,folder);
 console.log('Local preparation only:',folder,'and build/remote-extension, feed',base);
}finally{await fs.rm(stage,{recursive:true,force:true});}
