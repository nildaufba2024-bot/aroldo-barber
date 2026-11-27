import { createServer } from 'node:http';
import handler from '../../api/index.mjs';

const server=createServer((request,response)=>handler(request,response));
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
const checks=[];
const check=(condition,name)=>{if(!condition)throw new Error(name);checks.push(name)};
try{
  const home=await fetch(base+'/api/index?aroldo_path=');
  check(home.ok&&(await home.text()).includes('Aroldo Barber'),'Home pela função');
  const catalog=await fetch(base+'/api/index?aroldo_path=api/public/catalog');
  const data=await catalog.json();
  check(catalog.ok&&data.services.length===19&&data.styles.length===28,'Catálogo remoto pela função');
  const session=await fetch(base+'/api/index?aroldo_path=api/panel/session');
  const state=await session.json();
  check(session.ok&&state.backend==='supabase'&&!state.authenticated,'Painel anônimo protegido pela função');
  const noBooking=await fetch(base+'/api/index?aroldo_path=agendamento');
  check(noBooking.status===404,'Agendamento ausente pela função');
  console.log(`Adaptador Vercel local: ${checks.length} verificações aprovadas.`);
}finally{await new Promise(resolve=>server.close(resolve));}
