import {localServer} from './serve.mjs';
import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
if(!existsSync('dist/index.html'))execFileSync(process.execPath,['tools/build-web.mjs'],{stdio:'inherit'});
const dir='build/local-extension';
if(!existsSync(dir))execFileSync(process.execPath,['tools/prepare-remote.mjs','--local'],{stdio:'inherit'});
else if(JSON.parse(readFileSync(dir+'/manifest.json')).version!==JSON.parse(readFileSync('extension/manifest.json')).version)throw Error('Move old build/local-extension aside first.');
localServer().listen(43173,'127.0.0.1',()=>console.log('Test only: http://127.0.0.1:43173/ and '+dir));
