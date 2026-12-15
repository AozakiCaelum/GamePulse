// Build a static directory and a self-contained local HTML preview with Node only.
// Each browser module uses named imports/exports. Reject unsupported module syntax.
import fs from 'node:fs/promises';
import path from 'node:path';
import {games} from '../extension/src/games.js';
import {DAY} from '../extension/src/parsers.js';
import {languages,trans} from '../extension/src/i18n.js';
import {sha,validateCatalog,validateGame} from '../extension/src/public-data.js';
const read=file=>fs.readFile(file,'utf8');
const write=fs.writeFile;
const base='dist';
await fs.mkdir(base+'/assets',{recursive:true});
const manifest=JSON.parse(await read('extension/public/manifest.json'));
const files={};
for(const [id,digest] of Object.entries(manifest.files)){
  const bytes=await fs.readFile('extension/public/files/'+digest+'.json');
  if(await sha(bytes)!==digest)throw Error('Digest mismatch '+id);
  files[id]=JSON.parse(bytes);
}
for(const g of validateCatalog(files.catalog))validateGame(g.id,files[g.id]);
const seed={manifest,files};
const redeem=Object.fromEntries(games.filter(g=>g.redeem).map(g=>[g.id,g.redeem]));
const assetNames=[...new Set(['assets/pulse128.png','assets/pulse48.png',...files.catalog.map(g=>g.icon).filter(Boolean)])];
const icons={};
for(const name of assetNames){
  const bytes=await fs.readFile('extension/'+name);
  await write(base+'/'+name,bytes);
  icons[name]='data:image/png;base64,'+bytes.toString('base64');
}
for(const f of ['BarlowCondensed-Bold.ttf','BarlowCondensed-OFL.txt'])await fs.copyFile('extension/assets/'+f,base+'/assets/'+f);
await fs.mkdir(base+'/public/files',{recursive:true});
for(const h of Object.values(manifest.files))await fs.copyFile('extension/public/files/'+h+'.json',base+'/public/files/'+h+'.json');
await fs.copyFile('extension/public/manifest.json',base+'/public/manifest.json');
const sprites=(await read('extension/popup.html')).match(/<svg class="symbols"[\s\S]*?<\/svg>/)[0];
const page=(await read('web/index.html')).replace('<!--symbols-->',sprites);
const css=(await read('extension/features.css'))+'\n'+(await read('web/style.css'));
const literal=v=>JSON.stringify(v).replaceAll('<','\\u003c');
const keys=('unchecked noActive lookupFailed lastGood itemNow itemNext maintenance afterPatch live brand settings refresh syncing last failed networkError empty watch special update estimatedTime pendingDate codes broadcast noCodes copy copied copyFailed expired expires syncHeading codeNotice used undoUsed requestGame releaseOrder silver azur endfield nte unlimited wuwa hi3 contact mailSubject mailBody language theme dark light auto autoHelp gameList orderHint up down location pickups serverMinutes pickNow pickNext pickStart pickEnd pickAll pickLess copyright').split(' ');
const messages=Object.fromEntries(Object.keys(languages).map(l=>[l,Object.fromEntries(keys.map(k=>[k,trans(l)(k)]))]));
const parts=[
  'const modules = {};',
  'modules["parsers.js"]={DAY:'+DAY+'};',
  'const messages='+literal(messages)+';modules["i18n.js"]={languages:'+literal(languages)+',trans:lang=>key=>messages[lang][key]??key};'
];
const list=['extension/src/public-data.js','extension/src/time.js','extension/src/ui.js','extension/src/links.js',
  'extension/src/features.js','web/labels.js','web/data.js','web/app.js'];
const known=new Set(['parsers.js','i18n.js']);
for(const f of list){
  const name=path.basename(f);
  const exports=[];
  const code=(await read(f)).replace(/^import\s+\{([^}]+)\}\s+from\s+'([^']+)';/gm,(_,names,file)=>{
    const dep=path.basename(file);
    if(!known.has(dep))throw Error('Unlisted dependency '+file);
    return 'const {'+names+'}=modules['+literal(dep)+'];';
  }).replace(/^export ((?:async )?(?:function|const) ([\w$]+))/gm,(_,decl,n)=>{exports.push(n);return decl;});
  if(/^(?:import|export)\s/m.test(code))throw Error('Unsupported module '+f);
  parts.push('modules['+literal(name)+']=(()=>{\n'+code+'\nreturn {'+exports.join(',')+'};\n})();');
  known.add(name);
}
function build(preview){
  const code='(()=>{\n"use strict";\nconst PREVIEW_ONLY='+preview+';\nconst PUBLIC_ASSETS='+
    literal({seed,redeem,icons:preview?icons:{}})+';\n'+parts.join('\n')+'\n})();';
  if(/chrome\.|gamepulse\.checks|pulse\.checks|\/sign\b|\/info\b|getUserGameRoles|HoYoLAB 자동|act_id|checkAction|performCheck|credentials:\s*['"]include/i.test(code))throw Error('Unexpected extension feature in web build');
  return code;
}
await write(base+'/index.html',page);
await write(base+'/app.css',css);
await write(base+'/app.js',build(false));
const font=await fs.readFile('extension/assets/BarlowCondensed-Bold.ttf');
const previewCSS=css.replace('assets/BarlowCondensed-Bold.ttf','data:font/ttf;base64,'+font.toString('base64'));
const preview=page.replaceAll('assets/pulse48.png',icons['assets/pulse48.png'])
 .replace('<link rel="stylesheet" href="app.css">',()=>'<style>'+previewCSS+'</style>')
 .replace('<script defer src="app.js"></script>',()=>'<script>'+build(true).replaceAll('</script','<\\/script')+'</script>');
await write('GamePulse_2.4.0_RC3_Preview.html',preview);
console.log('Web build verified:',files.catalog.length,'games. Static directory and offline preview ready.');
