import { createServer } from '../app-server.mjs';

if (process.env.AROLDO_DATA_MODE !== 'supabase') {
  throw new Error('A função Vercel exige o Supabase exclusivo do Aroldo.');
}

const server=createServer();

export default function handler(request,response){
  const url=new URL(request.url,'http://127.0.0.1');
  const route=url.searchParams.get('aroldo_path');
  if(route!==null){
    url.searchParams.delete('aroldo_path');
    request.url='/'+route.replace(/^\/+/, '')+(url.search||'');
  }
  return new Promise(resolve=>{
    response.once('finish',resolve);
    response.once('close',resolve);
    server.emit('request',request,response);
  });
}
