import express from 'express';
import { createServer as createHttpServer } from 'node:http';
import { resolve } from 'node:path';
import { createApp } from './app.js';
import { isUnavailable, startupAdvice } from './availability.js';

// Serve the interface even when the database is restoring or temporarily offline.
const host=express();
let backend, repo, vite, retryTimer, stopping=false;
const server=createHttpServer(host);
host.use((req,res,next)=>{
  if(!req.path.startsWith('/api/') && req.path!=='/api' && !req.path.startsWith('/uploads/'))return next();
  if(backend)return backend(req,res,next);
  res.set('Cache-Control','no-store').set('Retry-After','15').status(503).json({error:'We’re having trouble connecting to our service. Please try again shortly.'});
});
if(process.argv.includes('--production') || process.env.NODE_ENV==='production') {
  host.use(express.static(resolve('dist')));
  host.get('/{*path}',(req,res)=>res.sendFile(resolve('dist/index.html')));
} else {
  const {createServer}=await import('vite');
  vite=await createServer({server:{middlewareMode:true,hmr:{server}},appType:'spa'});
  host.use(vite.middlewares);
}
async function connect(){
  try {
    const result=await createApp();
    if(stopping){await result.repo.close();return;}
    backend=result.app;repo=result.repo;console.log('Database connected. Dog Discovery is ready.');
  }catch(error){
    console.error(`Dog Discovery could not connect. ${startupAdvice(error)}`);
    if(!stopping && isUnavailable(error)){
      console.log('The page remains available. Retrying the database connection in 15 seconds.');
      retryTimer=setTimeout(connect,15000);
    }else if(!stopping)console.log('The page remains available. Correct the configuration, then restart npm run dev.');
  }
}
const port=Number(process.env.PORT || 3000);
server.on('error',async error=>{
  console.error(error.code==='EADDRINUSE'?`Port ${port} is already in use. Stop the other Dog Discovery process or choose another PORT in .env.`:'The web server could not start. Check HOST and PORT in .env.');
  stopping=true;clearTimeout(retryTimer);await vite?.close();await repo?.close();process.exitCode=1;
});
server.listen(port,process.env.HOST || '127.0.0.1',()=>{
  console.log(`Dog Discovery is open at http://localhost:${port} — connecting to the database…`);
  void connect();
});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{
  stopping=true;clearTimeout(retryTimer);await vite?.close();
  server.close(async()=>{await repo?.close();process.exit(0);});server.closeAllConnections();
});
