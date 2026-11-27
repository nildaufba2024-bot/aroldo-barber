import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const ref='zzdtiaodcepzrfsiemmm';
if((await readFile('supabase/.temp/project-ref','utf8')).trim()!==ref)throw new Error('Projeto divergente.');
const snapshot=JSON.parse(await readFile('data/m05-snapshot.json','utf8'));
const items=[...new Map(snapshot.media.map(item=>[item.target,item])).values()];
if(items.length!==64)throw new Error('Inventário de 64 mídias ausente.');
const root=resolve('data/backups/m05-20261127/storage');
const verified=[];
for(let i=0;i<items.length;i+=4){
  await Promise.all(items.slice(i,i+4).map(async item=>{
    const target=String(item.target||'');
    if(!/^(business|gallery|prosthesis|services|styles)\/[a-f0-9]{64}\.(jpg|png|webp|mp4|webm)$/.test(target))throw new Error('Caminho remoto inesperado.');
    const response=await fetch(`https://${ref}.supabase.co/storage/v1/object/public/aroldo-public/${target}`,{signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw new Error(`Storage recusou ${target}: ${response.status}`);
    const bytes=Buffer.from(await response.arrayBuffer());
    const hash=createHash('sha256').update(bytes).digest('hex');
    if(hash!==item.sha256||bytes.length!==item.bytes)throw new Error(`Arquivo divergente: ${target}`);
    const path=resolve(root,target);
    if(!path.startsWith(root+'\\')&&!path.startsWith(root+'/'))throw new Error('Destino fora do backup.');
    await mkdir(dirname(path),{recursive:true});
    await writeFile(path,bytes);
    verified.push({target,bytes:bytes.length,sha256:hash});
  }));
}
verified.sort((a,b)=>a.target.localeCompare(b.target));
await writeFile(resolve(root,'manifest.json'),JSON.stringify({projectRef:ref,at:new Date().toISOString(),count:verified.length,files:verified},null,2)+'\n');
console.log(`Backup remoto verificado: ${verified.length} arquivos, ${verified.reduce((n,x)=>n+x.bytes,0)} bytes.`);
