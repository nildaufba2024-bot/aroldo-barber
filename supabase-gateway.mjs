import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';

const error=(status,message)=>Object.assign(new Error(message),{status});
const send=(res,status,value,headers={})=>res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}).end(JSON.stringify(value));
const readJson=async(req,max=80000)=>{let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>max)throw error(413,'Dados muito grandes.');chunks.push(chunk)}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{throw error(400,'JSON inválido.')}};
const mediaType={jpg:'image/jpeg',png:'image/png',webp:'image/webp',mp4:'video/mp4',webm:'video/webm'};
const mediaRef=value=>{const result=String(value||'');if(result&&(result.includes('..')||!/^\/(?:assets|media\/public|api\/panel\/media\/private)\/[a-z0-9/_\-.]+\.(?:jpg|png|webp|mp4|webm)$/i.test(result)))throw error(400,'Referência de mídia inválida.');return result};
const tables=['service_categories','style_categories','gallery_categories','services','styles','gallery_items','prosthesis_content','prosthesis_transformations','opening_hours','exceptional_hours','manual_status','business_settings'];
const mapCategory=row=>({id:row.id,label:row.label,order:row.sort_order,active:row.active});
const mapService=row=>({id:row.id,name:row.name,description:row.description,priceCents:row.price_cents,category:row.category_id,image:row.image_ref,order:row.sort_order,active:row.active});
const mapStyle=row=>({id:row.id,name:row.name,description:row.description,category:row.category_id,image:row.image_ref,order:row.sort_order,active:row.active});
const mapMedia=row=>({id:row.id,src:row.src_ref,type:row.media_type,thumb:row.thumb_ref,poster:row.poster_ref,caption:row.caption,category:row.category_id,sourceUrl:row.source_url,order:row.sort_order,active:row.active,cover:row.cover});
const mapHour=row=>({weekday:row.weekday,opens:row.opens?.slice(0,5)||'',closes:row.closes?.slice(0,5)||'',breakStart:row.break_start?.slice(0,5)||'',breakEnd:row.break_end?.slice(0,5)||''});
const mapException=row=>({day:row.day,closed:row.closed,opens:row.opens?.slice(0,5)||'',closes:row.closes?.slice(0,5)||'',breakStart:row.break_start?.slice(0,5)||'',breakEnd:row.break_end?.slice(0,5)||'',label:row.label});
const mapBusiness=row=>({phone:row?.phone||'',whatsapp:row?.whatsapp||'',instagram:row?.instagram||'',address:row?.address||'',mapUrl:row?.map_url||'',headline:row?.headline||'',intro:row?.intro||'',video:row?.video_ref||'',videoPoster:row?.video_poster_ref||''});
const mapProsthesis=(row,pairs)=>({title:row?.title||'',description:row?.description||'',image:row?.image_ref||'',video:row?.video_ref||'',poster:row?.poster_ref||'',transformations:pairs.map(x=>({id:x.id,before:x.before_ref,after:x.after_ref,caption:x.caption,order:x.sort_order,published:x.published}))});

export function createSupabaseGateway(env=process.env,transport=fetch){
  const ref=String(env.AROLDO_EXPECTED_PROJECT_REF||'');
  const base=String(env.AROLDO_SUPABASE_URL||'').replace(/\/$/,'');
  const key=String(env.AROLDO_SUPABASE_PUBLISHABLE_KEY||'');
  const secret=String(env.AROLDO_SESSION_SECRET||'');
  if(!/^[a-z0-9]{20}$/.test(ref)||base!==`https://${ref}.supabase.co`||!key.startsWith('sb_publishable_')||secret.length<32)
    throw new Error('Configuração Supabase Aroldo incompleta ou projeto divergente.');
  const cipherKey=createHash('sha256').update(secret).digest();
  const cookieName='aroldo_sb_session';
  const loginFailures=new Map();
  const recoveryRequests=new Map();
  const requestHeaders=jwt=>({apikey:key,...(jwt?{Authorization:`Bearer ${jwt}`}:{})});
  const remote=async(path,{method='GET',jwt,body,headers={},raw=false}={})=>{
    let response;
    try{response=await transport(base+path,{method,headers:{...requestHeaders(jwt),...headers},body,signal:AbortSignal.timeout(20000),redirect:'error'})}
    catch{throw error(503,'Conexão com o banco indisponível. Tente novamente.');}
    if(raw)return response;
    const value=await response.json().catch(()=>null);
    if(!response.ok){
      const status=response.status>=500?503:response.status;
      throw error(status,status===503?'Serviço temporariamente indisponível.':value?.message||value?.error_description||value?.error||'Operação recusada.');
    }
    return value;
  };
  const db=async(table,{jwt,query='',method='GET',data,prefer}={})=>remote('/rest/v1/'+table+query,{method,jwt,headers:{...(data?{'Content-Type':'application/json'}:{}),...(prefer?{Prefer:prefer}:{})},body:data?JSON.stringify(data):undefined});
  const encrypt=value=>{const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',cipherKey,iv);cipher.setAAD(Buffer.from(ref));const data=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64url')};
  const decrypt=value=>{try{const all=Buffer.from(value,'base64url');const decipher=createDecipheriv('aes-256-gcm',cipherKey,all.subarray(0,12));decipher.setAAD(Buffer.from(ref));decipher.setAuthTag(all.subarray(12,28));return JSON.parse(Buffer.concat([decipher.update(all.subarray(28)),decipher.final()]).toString())}catch{return null}};
  const cookie=(req,value,age)=>`${cookieName}=${value}; HttpOnly; SameSite=Strict; Path=/api/panel; Max-Age=${age}${req.socket.encrypted||req.headers['x-forwarded-proto']==='https'?'; Secure':''}`;
  const cookieValue=req=>new RegExp('(?:^|;\\s*)'+cookieName+'=([^;]+)').exec(req.headers.cookie||'')?.[1]||'';
  const profile=async(jwt,userId)=>{
    const rows=await db('admin_profiles',{jwt,query:`?user_id=eq.${encodeURIComponent(userId)}&select=user_id,role`});
    if(!rows?.[0]||!['technical','commercial'].includes(rows[0].role))throw error(403,'Acesso administrativo não autorizado.');
    return rows[0];
  };
  const verify=async(jwt)=>{
    const user=await remote('/auth/v1/user',{jwt});
    if(!user?.id)throw error(401,'Sessão inválida.');
    return {user,profile:await profile(jwt,user.id)};
  };
  const session=async(req,res)=>{
    const saved=decrypt(cookieValue(req));
    if(!saved?.access_token||!saved?.refresh_token)return null;
    let current=saved;
    if(Number(saved.expires_at||0)*1000<Date.now()+60000){
      try{current=await remote('/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refresh_token:saved.refresh_token})});}
      catch{res.setHeader('Set-Cookie',cookie(req,'',0));return null}
      if(!current?.access_token||!current?.refresh_token)return null;
      res.setHeader('Set-Cookie',cookie(req,encrypt(current),43200));
    }
    try{return {...await verify(current.access_token),tokens:current}}
    catch(cause){if([401,403].includes(cause.status)){res.setHeader('Set-Cookie',cookie(req,'',0));return null}throw cause}
  };
  const load=async(jwt,includeAudit=false)=>{
    const result=Object.fromEntries(await Promise.all(tables.map(async table=>[table,await db(table,{jwt,query:'?select=*'})])));
    const categories={services:result.service_categories.map(mapCategory),styles:result.style_categories.map(mapCategory),media:result.gallery_categories.map(mapCategory)};
    const manual=result.manual_status[0]||{status:'auto',until_at:null};
    const audit=includeAudit?(await db('audit_log',{jwt,query:'?select=id,actor_id,table_name,row_key,action,at&order=at.desc&limit=20'})).map(x=>({at:x.at,actor:x.actor_id,section:x.table_name,action:x.action,summary:x.row_key})):[];
    return {backend:'supabase',revision:null,services:result.services.map(mapService),styles:result.styles.map(mapStyle),media:result.gallery_items.map(mapMedia),categories,
      hours:{weekly:result.opening_hours.map(mapHour).sort((a,b)=>a.weekday-b.weekday),exceptions:result.exceptional_hours.map(mapException),manual:{status:manual.status,until:manual.until_at||''}},
      business:mapBusiness(result.business_settings[0]),prosthesis:mapProsthesis(result.prosthesis_content[0],result.prosthesis_transformations),audit};
  };
  const toRow=(kind,item)=>{
    if(kind==='services')return {id:item.id,name:item.name,description:item.description||'',price_cents:item.priceCents??null,category_id:item.category,image_ref:mediaRef(item.image),sort_order:Number(item.order),active:item.active!==false};
    if(kind==='styles')return {id:item.id,name:item.name,description:item.description||'',category_id:item.category,image_ref:mediaRef(item.image),sort_order:Number(item.order),active:item.active!==false};
    return {id:item.id,media_type:item.type||(/\.(mp4|webm)$/i.test(item.src||'')?'video':'image'),src_ref:mediaRef(item.src),thumb_ref:mediaRef(item.thumb),poster_ref:mediaRef(item.poster),caption:item.caption||'',category_id:item.category,source_url:item.sourceUrl||'',sort_order:Number(item.order),active:item.active!==false,cover:item.cover===true};
  };
  const upsert=async(table,row,jwt,keyField='id')=>{
    const id=row[keyField];
    const exists=id?await db(table,{jwt,query:`?${keyField}=eq.${encodeURIComponent(id)}&select=${keyField}`}):[];
    const method=exists?.length?'PATCH':'POST';
    if(!id)throw error(400,'Identificador necessário.');
    const data=await db(table,{jwt,method,query:method==='PATCH'?`?${keyField}=eq.${encodeURIComponent(id)}`:'',data:method==='PATCH'?Object.fromEntries(Object.entries(row).filter(([key])=>key!==keyField)):row,prefer:'return=representation'});
    if(!data?.length)throw error(409,'Gravação não confirmada. Recarregue e tente novamente.');
    return data[0];
  };
  const publishMedia=async(value,jwt)=>{
    const source=mediaRef(value);
    const match=/^\/api\/panel\/media\/private\/(prosthesis\/[a-f0-9]{64}\.(jpg|png|webp|mp4|webm))$/.exec(source);
    if(!match)return source;
    const file=await remote(`/storage/v1/object/authenticated/aroldo-private/${match[1]}`,{jwt,raw:true});
    if(!file.ok)throw error(503,'Mídia privada indisponível para publicação.');
    const bytes=Buffer.from(await file.arrayBuffer());
    if(!bytes.length||bytes.length>25*1048576||createHash('sha256').update(bytes).digest('hex')!==match[1].split('/')[1].split('.')[0])
      throw error(400,'Integridade da mídia privada não confirmada.');
    const path=`/storage/v1/object/aroldo-public/${match[1]}`;
    const upload=await remote(path,{method:'POST',jwt,headers:{'Content-Type':mediaType[match[2]],'x-upsert':'false'},body:bytes,raw:true});
    if(!upload.ok){
      if(![400,409].includes(upload.status))throw error(503,'Storage não confirmou a publicação da mídia.');
      const existing=await remote(`/storage/v1/object/public/aroldo-public/${match[1]}`,{jwt,raw:true});
      if(!existing.ok)throw error(503,'Mídia pública existente não confirmada.');
    }
    return `/media/public/${match[1]}`;
  };
  const save=async(kind,action,input,jwt)=>{
    if(['services','styles','media'].includes(kind)){
      const table=kind==='media'?'gallery_items':kind;
      if(action==='remove'){
        if(kind!=='media')throw error(403,'Ocultar o item em vez de excluir o acervo.');
        const rows=await db(table,{jwt,method:'DELETE',query:`?id=eq.${encodeURIComponent(input.id)}&select=id`,prefer:'return=representation'});
        if(!rows?.length)throw error(404,'Item não encontrado.');
        return {result:{removed:input.id}};
      }
      if(action!=='upsert')throw error(400,'Ação inválida.');
      const row=toRow(kind,{...input,id:input.id||randomUUID()});
      return {result:await upsert(table,row,jwt)};
    }
    if(kind==='categories'){
      const table={services:'service_categories',styles:'style_categories',media:'gallery_categories'}[input.kind];
      if(!table)throw error(400,'Categoria inválida.');
      if(action==='remove'){
        const rows=await db(table,{jwt,method:'DELETE',query:`?id=eq.${encodeURIComponent(input.id)}&select=id`,prefer:'return=representation'});
        if(!rows?.length)throw error(404,'Categoria não encontrada ou em uso.');
        return {result:{removed:input.id}};
      }
      return {result:await upsert(table,{id:input.id,label:input.label,sort_order:Number(input.order),active:true},jwt)};
    }
    if(kind==='business'&&action==='replace'){
      const row={id:1,phone:input.phone||'',whatsapp:input.whatsapp||'',instagram:input.instagram||'',address:input.address||'',map_url:input.mapUrl||'',headline:input.headline||'',intro:input.intro||'',video_ref:mediaRef(input.video),video_poster_ref:mediaRef(input.videoPoster)};
      return {result:await upsert('business_settings',row,jwt)};
    }
    if(['hours','prosthesis'].includes(kind)&&action==='replace'){
      let payload=input;
      if(kind==='prosthesis'){
        const transformations=await Promise.all((input.transformations||[]).map(async item=>{
          const before=mediaRef(item.before),after=mediaRef(item.after);
          if(!item.published)return {...item,before,after,published:false};
          return {...item,before:await publishMedia(before,jwt),after:await publishMedia(after,jwt),published:true};
        }));
        payload={...input,transformations};
      }
      const data=await remote(`/rest/v1/rpc/aroldo_save_${kind}`,{method:'POST',jwt,headers:{'Content-Type':'application/json'},body:JSON.stringify({payload})});
      return {result:data};
    }
    throw error(404,'Seção inválida.');
  };

  return {ref,base,load,save,remote,session,verify,encrypt,cookie,send,readJson,requestHeaders,mediaType,loginFailures,recoveryRequests,cookieValue,profile};
}
