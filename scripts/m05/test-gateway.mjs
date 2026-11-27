import { existsSync, mkdtempSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createSupabaseGateway } from '../../supabase-gateway.mjs';
import { createServer } from '../../app-server.mjs';

const root=resolve(import.meta.dirname,'../..');
const snapshot=JSON.parse(await readFile(resolve(root,'data','m05-snapshot.json'),'utf8'));
const source=snapshot.state;
const id='11111111-1111-4111-8111-111111111111';
const rows={
  admin_profiles:[{user_id:id,role:'technical'}],audit_log:[],
  service_categories:source.categories.services.map(x=>({id:x.id,label:x.label,sort_order:x.order,active:true})),
  style_categories:source.categories.styles.map(x=>({id:x.id,label:x.label,sort_order:x.order,active:true})),
  gallery_categories:source.categories.media.map(x=>({id:x.id,label:x.label,sort_order:x.order,active:true})),
  services:source.services.map(x=>({id:x.id,name:x.name,description:x.description,price_cents:x.priceCents,category_id:x.category,image_ref:x.image,sort_order:x.order,active:x.active})),
  styles:source.styles.map(x=>({id:x.id,name:x.name,description:x.description,category_id:x.category,image_ref:x.image,sort_order:x.order,active:x.active})),
  gallery_items:source.media.map(x=>({id:x.id,media_type:x.type,src_ref:x.src,thumb_ref:x.thumb,poster_ref:x.poster,caption:x.caption,category_id:x.category,source_url:x.sourceUrl,sort_order:x.order,active:x.active,cover:x.cover})),
  prosthesis_content:[{id:1,title:source.prosthesis.title,description:source.prosthesis.description,image_ref:source.prosthesis.image,video_ref:source.prosthesis.video,poster_ref:source.prosthesis.poster}],
  prosthesis_transformations:[],
  opening_hours:source.hours.weekly.map(x=>({weekday:x.weekday,opens:x.opens,closes:x.closes,break_start:x.breakStart,break_end:x.breakEnd})),
  exceptional_hours:[],manual_status:[{id:1,status:'auto',until_at:null}],
  business_settings:[{id:1,phone:source.business.phone,whatsapp:source.business.whatsapp,instagram:source.business.instagram,address:source.business.address,map_url:source.business.mapUrl,headline:source.business.headline,intro:source.business.intro,video_ref:source.business.video,video_poster_ref:source.business.videoPoster}]
};
let allowProfile=true,offline=false;
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const transport=async(input,options={})=>{
  if(offline)throw new Error('mock connection failure');
  const url=new URL(input),path=url.pathname,method=options.method||'GET';
  if(path==='/auth/v1/user')return options.headers.Authorization==='Bearer mock-jwt'?json({id,email:'teste@aroldo.invalid'}):json({error:'invalid token'},401);
  if(path==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password'){
    const body=JSON.parse(options.body);
    return body.email==='teste@aroldo.invalid'&&body.password==='senha-teste-mock'?json({access_token:'mock-jwt',refresh_token:'mock-refresh',expires_at:Math.floor(Date.now()/1000)+3600}):json({error:'invalid credentials'},400);
  }
  if(path==='/auth/v1/token'&&url.searchParams.get('grant_type')==='refresh_token')return json({access_token:'mock-jwt',refresh_token:'mock-refresh-2',expires_at:Math.floor(Date.now()/1000)+3600});
  if(path==='/auth/v1/logout')return new Response(null,{status:204});
  if(path==='/auth/v1/recover')return json({});
  if(path==='/auth/v1/user'&&method==='PUT')return json({id});
  if(path.startsWith('/rest/v1/')){
    const table=path.slice('/rest/v1/'.length);
    if(!Object.hasOwn(rows,table))return json({error:'table missing'},404);
    if(table==='admin_profiles'&&!allowProfile)return json([]);
    const collection=rows[table];
    const filter=[...url.searchParams.entries()].find(([key])=>['id','user_id','weekday','day'].includes(key));
    const selected=filter?collection.filter(row=>String(row[filter[0]])===filter[1].replace(/^eq\./,'')):collection;
    if(method==='GET')return json(selected);
    if(method==='PATCH'){
      const patch=JSON.parse(options.body);
      for(const row of selected)Object.assign(row,patch);
      return json(selected);
    }
    if(method==='POST'){
      const body=JSON.parse(options.body);collection.push(body);return json([body],201);
    }
    if(method==='DELETE'){for(const row of selected)collection.splice(collection.indexOf(row),1);return json(selected)}
  }
  return json({error:'unmocked '+path},404);
};
const env={AROLDO_EXPECTED_PROJECT_REF:'zzdtiaodcepzrfsiemmm',AROLDO_SUPABASE_URL:'https://zzdtiaodcepzrfsiemmm.supabase.co',AROLDO_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_mock',AROLDO_SESSION_SECRET:'local-mock-secret-only-'.repeat(3)};
const gateway=createSupabaseGateway(env,transport);
const temp=mkdtempSync(join(tmpdir(),'aroldo-m05-gateway-'));
const dbFile=join(temp,'no-booking-db.sqlite');
const server=createServer(dbFile,{gateway});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const checks=[];
const check=(name,value)=>{checks.push({name,pass:Boolean(value)});if(!value)throw new Error(name)};
const call=async(path,options={})=>{const response=await fetch(origin+path,options);return {response,data:await response.json()}};
try{
  check('Nenhum SQLite aberto no modo Supabase',!existsSync(dbFile));
  const catalog=await call('/api/public/catalog');
  check('Catálogo remoto mapeado',catalog.response.ok&&catalog.data.services.length===19&&catalog.data.styles.length===28);
  check('Painel exige autenticação',(await call('/api/panel/state')).response.status===401);
  const bad=await call('/api/panel/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'teste@aroldo.invalid',password:'errada'})});
  check('Credenciais inválidas recusadas',bad.response.status===401);
  const login=await call('/api/panel/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'teste@aroldo.invalid',password:'senha-teste-mock'})});
  const cookie=login.response.headers.get('set-cookie')?.split(';')[0];
  check('Login usa Auth e cookie cifrado',login.response.ok&&cookie?.startsWith('aroldo_sb_session=')&&login.response.headers.get('set-cookie')?.includes('HttpOnly'));
  const state=await call('/api/panel/state',{headers:{Cookie:cookie}});
  check('Perfil técnico habilita painel',state.response.ok&&state.data.role==='technical'&&state.data.backend==='supabase');
  const item=state.data.services[0];
  const saved=await call('/api/panel/services',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({action:'upsert',data:{...item,description:'Gravação simulada'}})});
  const afterSave=await call('/api/public/catalog');
  check('Atualização direcionada recebe confirmação',saved.response.ok&&saved.data.result?.description==='Gravação simulada'&&afterSave.data.services[0].description==='Gravação simulada');
  check('Cookie adulterado recusado',(await call('/api/panel/state',{headers:{Cookie:cookie+'a'}})).response.status===401);
  const unauthorized=await call('/api/panel/services',{method:'POST',headers:{Cookie:cookie,Origin:'https://outro.invalid','Content-Type':'application/json'},body:'{}'});
  check('Origem externa recusada',unauthorized.response.status===403);
  const invalidMedia=await call('/api/panel/media-upload',{method:'POST',headers:{Cookie:cookie,'Content-Type':'image/png'},body:Buffer.from('invalid')});
  check('Upload inválido recusado',invalidMedia.response.status===400);
  offline=true;
  const failed=await call('/api/panel/services',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({action:'upsert',data:{...item,description:'Não gravar'}})});
  check('Falha de conexão não confirma gravação',failed.response.status===503&&rows.services[0].description==='Gravação simulada');
  offline=false;allowProfile=false;
  const noRole=await call('/api/panel/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'teste@aroldo.invalid',password:'senha-teste-mock'})});
  check('Usuário sem perfil não entra',noRole.response.status===401);
  allowProfile=true;
  const logout=await call('/api/panel/logout',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:'{}'});
  check('Logout remoto confirma revogação',logout.response.ok&&logout.response.headers.get('set-cookie')?.includes('Max-Age=0'));
  console.log(JSON.stringify({passed:checks.length,mode:'API Supabase simulada localmente',realSupabase:false,checks},null,2));
}finally{await new Promise(resolve=>server.close(resolve))}
