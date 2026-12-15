import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export function localServer({extension=false}={}){
 return createServer(async(req,res)=>{
  const path=(req.url||'').split('?')[0];
  const dev=extension&&path.startsWith('/extension/');
  const file=path==='/'?'index.html':path.slice(dev?11:1);
  const type=file.split('.').at(-1);
  const mime={json:'application/json',html:'text/html',js:'text/javascript',css:'text/css',ttf:'font/ttf',png:'image/png'};
  if(!/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host)||req.method!=='GET'||!Object.hasOwn(mime,type)||
    !/^(index\.html|app\.(js|css)|public\/(files\/[a-f0-9]{64}|manifest)\.json|assets\/[\w-]+\.(png|ttf))$/.test(file) &&
    !(dev && /^(popup\.html|[\w-]+\.css|src\/[\w-]+\.js)$/.test(file))){
   res.writeHead(404);res.end();return;
  }
  try{
   const bytes=await readFile((dev?'extension/':'dist/')+file);
   res.writeHead(200,{'content-type':mime[type], 'cache-control':'no-store','x-content-type-options':'nosniff'});
   res.end(bytes);
  }catch{res.writeHead(404);res.end();}
 });
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 localServer().listen(43173,'127.0.0.1',()=>console.log('GamePulse http://127.0.0.1:43173/'));
