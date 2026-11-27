import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';

const root=resolve(import.meta.dirname,'../..');
const snapshot=JSON.parse(await readFile(resolve(process.argv[2]||resolve(root,'data','m05-snapshot.json')),'utf8'));
if(snapshot.schemaVersion!==1)throw new Error('Snapshot desconhecido.');
const unique=new Map(snapshot.media.map(item=>[item.target,item]));
const bytes=[...unique.values()].reduce((sum,item)=>sum+item.bytes,0);
const apply=process.argv.includes('--apply');
if(!apply){console.log(JSON.stringify({mode:'dry-run',files:unique.size,bytes,warning:'Nenhum acesso remoto realizado.'},null,2));process.exit(0)}
const base=String(process.env.AROLDO_SUPABASE_URL||'').replace(/\/$/,'');
const expected=String(process.env.AROLDO_EXPECTED_PROJECT_REF||'');
const key=String(process.env.AROLDO_SUPABASE_PUBLISHABLE_KEY||'');
const jwt=String(process.env.AROLDO_IMPORT_ACCESS_TOKEN||'');
if(!/^[a-z0-9]{20}$/.test(expected)||base!==`https://${expected}.supabase.co`||!key.startsWith('sb_publishable_')||!jwt||process.env.AROLDO_CONFIRMED_HOMOLOGATION!=='1')
  throw new Error('Projeto de homologação não confirmado. Exija URL, ref, chave publicável, token técnico e confirmação explícita no ambiente.');
const headers={apikey:key,Authorization:`Bearer ${jwt}`};
const user=await fetch(base+'/auth/v1/user',{headers});
if(!user.ok)throw new Error('Token técnico inválido ou expirado.');
const identity=await user.json();
const roleUrl=new URL(base+'/rest/v1/admin_profiles');
roleUrl.searchParams.set('user_id','eq.'+identity.id);roleUrl.searchParams.set('select','role');
const profile=await fetch(roleUrl,{headers});
if(!profile.ok || (await profile.json())[0]?.role!=='technical')throw new Error('Somente o administrador técnico do projeto confirmado pode importar mídias.');
const mime={'.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4','.webm':'video/webm'};
let uploaded=0,reused=0;
const assetRoot=resolve(root,'dist','assets')+sep;
for(const [target,item] of unique){
  const ext=target.slice(target.lastIndexOf('.'));
  const type=mime[ext];
  if(!type||item.bytes>25*1048576)throw new Error('Formato ou tamanho fora do limite: '+target);
  const file=resolve(item.file);
  if(!file.startsWith(assetRoot))throw new Error('Arquivo fora do acervo exclusivo Aroldo.');
  const body=await readFile(file);
  if(createHash('sha256').update(body).digest('hex')!==item.sha256)throw new Error('Arquivo alterado depois do inventário: '+item.oldRef);
  const url=base+'/storage/v1/object/aroldo-public/'+target;
  const response=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':type,'x-upsert':'false','cache-control':'public, max-age=3600'},body});
  if(response.ok){uploaded++;continue}
  if(response.status===400||response.status===409){
    const existing=await fetch(base+'/storage/v1/object/public/aroldo-public/'+target);
    if(existing.ok){reused++;continue}
  }
  throw new Error('Falha no upload de '+target+': HTTP '+response.status);
}
console.log(JSON.stringify({mode:'apply',projectRef:expected,files:unique.size,uploaded,reused},null,2));
