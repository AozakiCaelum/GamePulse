// Prepare an isolated test build. Never publish or mutate the source manifest.
import fs from 'node:fs/promises';
const local=process.argv[2]==='--local';
const base = new URL(local?'http://127.0.0.1:43173/public/':process.argv[2]);
if ((!local && (base.protocol!=='https:' || base.port)) || base.username || base.password || base.search || base.hash ||
  !base.pathname.endsWith('/') || !/^\/[a-zA-Z0-9_./-]*$/.test(base.pathname)) throw Error('Use https://your-domain/path/');
const dest=local?'build/local-extension':'build/remote-extension';
await fs.mkdir('build',{recursive:true});
await fs.mkdir(dest);
await fs.cp('extension',dest,{recursive:true});
const path=dest+'/manifest.json';
const manifest=JSON.parse(await fs.readFile(path,'utf8'));
const host=base.protocol+'//'+base.hostname+'/*';
if(!manifest.host_permissions.includes(host)){
  manifest.host_permissions.push(host);
  const csp=manifest.content_security_policy;
  csp.extension_pages=csp.extension_pages.replace("connect-src 'self'", "connect-src 'self' "+base.origin);
}
await fs.writeFile(path,JSON.stringify(manifest,null,2)+'\n');
await fs.writeFile(dest+'/src/feed-config.js','export const feedURL = '+JSON.stringify(base.href)+';\n');
console.log('Prepared',dest,'for',base.href);
