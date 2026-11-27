import { createHash } from 'node:crypto';

const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const mediaPattern=/^\/(?:media\/public|api\/panel\/media\/private)\/(services|styles|gallery|prosthesis|business)\/([a-f0-9]{64})\.(jpg|png|webp|mp4|webm)$/;
const publicGallery=(state,selected)=>{
  const categories=state.categories.media.filter(x=>x.active).sort((a,b)=>a.order-b.order).map(x=>x.id);
  if(selected&&!categories.includes(selected))fail(404,'Categoria desconhecida.');
  const works=category=>state.media.filter(x=>x.active&&x.category===category).sort((a,b)=>a.order-b.order).map(x=>({src:x.src,thumb:x.thumb||x.src,poster:x.poster||null,caption:x.caption,url:x.sourceUrl||null,type:x.type,published:true,featured:x.cover}));
  if(selected)return {category:selected,works:works(selected),transformations:selected==='proteses'?state.prosthesis.transformations:[]};
  return {categories,labels:Object.fromEntries(state.categories.media.map(x=>[x.id,x.label])),covers:Object.fromEntries(state.media.filter(x=>x.cover&&x.active&&x.type==='image').map(x=>[x.category,x.src]))};
};

export async function handleSupabaseRequest(g,req,res,url){
  const path=url.pathname;
  const send=g.send;
  const reply=async(fn)=>{try{return await fn()}catch(cause){return send(res,cause.status||500,{error:cause.status?cause.message:'Erro interno.'})}};
  const media=mediaPattern.exec(path);
  if(media){return reply(async()=>{
    const privateFile=path.startsWith('/api/panel/');
    const session=privateFile?await g.session(req,res):null;
    if(privateFile&&!session)return send(res,401,{error:'Entre no painel.'});
    const target=`${media[1]}/${media[2]}.${media[3]}`;
    const bucket=privateFile?'aroldo-private':'aroldo-public';
    const objectPath=privateFile?`/storage/v1/object/authenticated/${bucket}/${target}`:`/storage/v1/object/public/${bucket}/${target}`;
    const upstream=await g.remote(objectPath,{jwt:session?.tokens.access_token,raw:true});
    if(!upstream.ok)return send(res,upstream.status===404?404:503,{error:'Mídia indisponível.'});
    const body=Buffer.from(await upstream.arrayBuffer());
    if(body.length>25*1048576)return send(res,413,{error:'Mídia fora do limite.'});
    res.writeHead(200,{'Content-Type':g.mediaType[media[3]],'X-Content-Type-Options':'nosniff','Cache-Control':privateFile?'no-store':'public,max-age=86400,immutable'}).end(body);
  })}
  if(path.startsWith('/media/')||path.startsWith('/api/panel/media/private/'))return send(res,404,{error:'Mídia não encontrada.'});
  if(path==='/api/public/catalog'&&req.method==='GET')return reply(async()=>{
    const state=await g.load();
    return send(res,200,{services:state.services.filter(x=>x.active).sort((a,b)=>a.order-b.order),styles:state.styles.filter(x=>x.active).sort((a,b)=>a.order-b.order),categories:state.categories});
  });
  if(path==='/api/public/gallery'&&req.method==='GET')return reply(async()=>send(res,200,publicGallery(await g.load(),url.searchParams.get('category'))));
  if(path==='/api/public/content'&&req.method==='GET')return reply(async()=>{const state=await g.load();return send(res,200,{business:state.business,prosthesis:state.prosthesis})});
  if(path==='/api/public/config'&&req.method==='GET')return reply(async()=>{
    const hours=(await g.load()).hours,manual=hours.manual;
    return send(res,200,{hours:hours.weekly,specialHours:hours.exceptions.filter(x=>!x.closed),daysOff:hours.exceptions.filter(x=>x.closed).map(x=>x.day),manualStatus:manual.until&&Date.parse(manual.until)>Date.now()?manual.status:'auto',serverNow:new Date().toISOString(),timeZone:'America/Bahia'});
  });
  if(path==='/api/panel/session'&&req.method==='GET')return reply(async()=>{const session=await g.session(req,res);return send(res,200,{authenticated:Boolean(session),configured:true,backend:'supabase',role:session?.profile.role||null})});
  if(path==='/api/panel/login'&&req.method==='POST')return reply(async()=>{
    const key=req.socket.remoteAddress||'local',record=g.loginFailures.get(key)||{count:0,until:0};
    if(record.count>=5&&record.until>Date.now())return send(res,429,{error:'Tente novamente em 15 minutos.'});
    const input=await g.readJson(req,5000);
    const email=String(input.email||'').trim(),password=String(input.password||'');
    if(!/^\S+@\S+\.\S+$/.test(email)||!password)return send(res,400,{error:'Informe e-mail e senha.'});
    try{
      const tokens=await g.remote('/auth/v1/token?grant_type=password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});
      if(!tokens?.access_token||!tokens?.refresh_token)fail(401,'Credenciais inválidas.');
      const identity=await g.verify(tokens.access_token);
      g.loginFailures.delete(key);
      return send(res,200,{ok:true,role:identity.profile.role},{'Set-Cookie':g.cookie(req,g.encrypt(tokens),43200)});
    }catch(cause){if([400,401,403].includes(cause.status)){g.loginFailures.set(key,{count:record.until>Date.now()?record.count+1:1,until:Date.now()+900000});return send(res,401,{error:'Credenciais inválidas ou acesso não autorizado.'})}throw cause}
  });
  if(path==='/api/panel/recover'&&req.method==='POST')return reply(async()=>{
    const address=req.socket.remoteAddress||'local';
    const recent=(g.recoveryRequests.get(address)||[]).filter(at=>at>Date.now()-900000);
    if(recent.length>=3)return send(res,429,{error:'Limite de recuperação atingido. Tente em 15 minutos.'});
    const input=await g.readJson(req,5000);
    const email=String(input.email||'').trim();
    if(!/^\S+@\S+\.\S+$/.test(email))return send(res,400,{error:'Informe um e-mail válido.'});
    const redirect=process.env.AROLDO_AUTH_REDIRECT_URL||'http://127.0.0.1:5182/painel';
    if(!/^https:\/\//.test(redirect)&&!/^http:\/\/127\.0\.0\.1:\d+\/painel$/.test(redirect))fail(500,'Redirecionamento de recuperação inválido.');
    g.recoveryRequests.set(address,[...recent,Date.now()]);
    await g.remote('/auth/v1/recover?redirect_to='+encodeURIComponent(redirect),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})});
    return send(res,200,{ok:true,message:'Se houver uma conta administrativa, a recuperação será enviada.'});
  });
  if(path==='/api/panel/reset-password'&&req.method==='POST')return reply(async()=>{
    const input=await g.readJson(req,8000);
    const access=String(input.accessToken||''),refresh=String(input.refreshToken||''),password=String(input.password||'');
    if(!access||!refresh||password.length<12)return send(res,400,{error:'Dados de recuperação inválidos.'});
    await g.verify(access);
    await g.remote('/auth/v1/user',{method:'PUT',jwt:access,headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});
    const tokens=await g.remote('/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refresh_token:refresh})});
    return send(res,200,{ok:true},{'Set-Cookie':g.cookie(req,g.encrypt(tokens),43200)});
  });
  if(path.startsWith('/api/panel/'))return reply(async()=>{
    const session=await g.session(req,res);
    if(!session)return send(res,401,{error:'Entre no painel.'});
    const jwt=session.tokens.access_token;
    if(path==='/api/panel/logout'&&req.method==='POST'){
      const logout=await g.remote('/auth/v1/logout?scope=local',{method:'POST',jwt,raw:true});
      res.setHeader('Set-Cookie',g.cookie(req,'',0));
      if(!logout.ok)return send(res,503,{error:'Sessão local encerrada; não foi possível confirmar a revogação remota.'});
      return send(res,200,{ok:true});
    }
    if(path==='/api/panel/state'&&req.method==='GET')return send(res,200,{...await g.load(jwt,session.profile.role==='technical'),role:session.profile.role});
    if(path==='/api/panel/media-upload'&&req.method==='POST'){
      const type=String(req.headers['content-type']||'');
      const ext=Object.entries(g.mediaType).find(([,value])=>value===type)?.[0];
      if(!ext)return send(res,415,{error:'Use JPG, PNG, WebP, MP4 ou WebM.'});
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>25*1048576)return send(res,413,{error:'Arquivo maior que 25 MB.'});chunks.push(chunk)}
      const bytes=Buffer.concat(chunks);
      const valid=type==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:
        type==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):
        type==='image/webp'?bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP':
        type==='video/mp4'?bytes.toString('ascii',4,8)==='ftyp':bytes.subarray(0,4).equals(Buffer.from([26,69,223,163]));
      if(!size||!valid)return send(res,400,{error:'Arquivo inválido.'});
      const hash=createHash('sha256').update(bytes).digest('hex');
      const privateFile=url.searchParams.get('private')==='1';
      const group=privateFile?'prosthesis':(['services','styles','gallery','prosthesis','business'].includes(url.searchParams.get('group'))?url.searchParams.get('group'):'gallery');
      const bucket=privateFile?'aroldo-private':'aroldo-public';
      const target=`${group}/${hash}.${ext}`;
      const upstream=await g.remote(`/storage/v1/object/${bucket}/${target}`,{method:'POST',jwt,headers:{'Content-Type':type,'x-upsert':'false'},body:bytes,raw:true});
      if(!upstream.ok){
        if(![400,409].includes(upstream.status))return send(res,503,{error:'Storage não confirmou o upload.'});
        const found=await g.remote(`/storage/v1/object/${privateFile?'authenticated':'public'}/${bucket}/${target}`,{jwt,raw:true});
        if(!found.ok)return send(res,503,{error:'Não foi possível confirmar o arquivo existente.'});
      }
      return send(res,201,{url:`/${privateFile?'api/panel/media/private':'media/public'}/${target}`,type:type.startsWith('video/')?'video':'image'});
    }
    if(path==='/api/panel/roles'&&req.method==='GET'){
      if(session.profile.role!=='technical')return send(res,403,{error:'Acesso técnico necessário.'});
      return send(res,200,await g.remote('/rest/v1/admin_profiles?select=user_id,role,created_at,updated_at',{jwt}));
    }
    if(path==='/api/panel/roles'&&req.method==='POST'){
      if(session.profile.role!=='technical')return send(res,403,{error:'Acesso técnico necessário.'});
      const input=await g.readJson(req,5000);
      await g.remote('/rest/v1/rpc/set_admin_role',{method:'POST',jwt,headers:{'Content-Type':'application/json'},body:JSON.stringify({target_user:input.userId,new_role:input.role})});
      return send(res,200,{ok:true});
    }
    const match=/^\/api\/panel\/(services|styles|media|categories|hours|business|prosthesis)$/.exec(path);
    if(match&&req.method==='POST'){
      const input=await g.readJson(req);
      const saved=await g.save(match[1],input.action,input.data||{},jwt);
      return send(res,200,saved);
    }
    return send(res,404,{error:'Rota não encontrada.'});
  });
  return send(res,404,{error:'Rota não encontrada.'});
}
