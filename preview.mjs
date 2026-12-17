// Local demo only: serves the actual public source with an isolated mock configuration.
// Never changes public/firebase-config.js, never contacts Firestore, never deploys.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('./public/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
http.createServer((req,res)=>{
  try{
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
    if(pathname==='/firebase-config.js'){res.writeHead(200,{...headers,'Content-Type':types['.js']});return res.end(req.method==='HEAD'?'':'export const firebaseConfig={}; export const allowDemo=true;');}
    if(pathname==='/sw.js'){res.writeHead(404,headers);return res.end();}
    const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(path.resolve(root)+path.sep)||!fs.statSync(file).isFile())throw Error('Not found');
    res.writeHead(200,{...headers,'Content-Type':types[path.extname(file)]||'application/octet-stream'});
    if(req.method==='HEAD')return res.end();
    if(pathname==='/'||pathname==='/index.html')return res.end(fs.readFileSync(file,'utf8').replace('<head>','<head><script>window.allowDemo=true;</script>'));
    fs.createReadStream(file).pipe(res);
  }catch{res.writeHead(404);res.end('Not found');}
}).listen(5174,'127.0.0.1',()=>console.log('CerePresence DEMO — http://127.0.0.1:5174 (data simulasi lokal)'));
