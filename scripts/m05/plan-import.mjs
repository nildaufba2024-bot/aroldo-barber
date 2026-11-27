import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root=resolve(import.meta.dirname,'../..');
const snapshotFile=resolve(process.argv[2]||resolve(root,'data','m05-snapshot.json'));
const output=resolve(process.argv[3]||resolve(root,'data','m05-import.sql'));
const snapshot=JSON.parse(await readFile(snapshotFile,'utf8'));
if(snapshot.schemaVersion!==1 || snapshot.counts.services!==19 || snapshot.counts.styles!==28)throw new Error('Snapshot não corresponde ao inventário aprovado.');
const s=value=>value==null?'null':`'${String(value).replace(/'/g,"''")}'`;
const n=value=>{const result=Number(value);if(!Number.isInteger(result))throw new Error('Número inválido.');return String(result)};
const b=value=>value?'true':'false';
const mediaMap=new Map(snapshot.media.map(item=>[item.oldRef,`/media/public/${item.target}`]));
const ref=value=>value ? s(mediaMap.get(value)||(()=>{throw new Error('Mídia sem inventário: '+value)})()) : s('');
const rows=[];
const insert=(table,columns,data,conflict)=>{
  if(!data.length)return;
  rows.push(`insert into public.${table} (${columns.join(',')}) values\n${data.map(row=>'  ('+row.join(',')+')').join(',\n')}\non conflict (${conflict}) do nothing;`);
};
const state=snapshot.state;
for(const [kind,table] of [['services','service_categories'],['styles','style_categories'],['media','gallery_categories']])
  insert(table,['id','label','sort_order','active'],state.categories[kind].map(item=>[s(item.id),s(item.label),n(item.order),b(item.active!==false)]),'id');
insert('services',['id','name','description','price_cents','category_id','image_ref','sort_order','active'],state.services.map(item=>[s(item.id),s(item.name),s(item.description||''),item.priceCents==null?'null':n(item.priceCents),s(item.category),ref(item.image),n(item.order),b(item.active)]),'id');
insert('styles',['id','name','description','category_id','image_ref','sort_order','active'],state.styles.map(item=>[s(item.id),s(item.name),s(item.description||''),s(item.category),ref(item.image),n(item.order),b(item.active)]),'id');
insert('gallery_items',['id','media_type','src_ref','thumb_ref','poster_ref','caption','category_id','source_url','sort_order','active','cover'],state.media.map(item=>[s(item.id),s(item.type),ref(item.src),ref(item.thumb),ref(item.poster),s(item.caption||''),s(item.category),s(item.sourceUrl||''),n(item.order),b(item.active),b(item.cover)]),'id');
const p=state.prosthesis;
insert('prosthesis_content',['id','title','description','image_ref','video_ref','poster_ref'],[[1,s(p.title),s(p.description),ref(p.image),ref(p.video),ref(p.poster)]],'id');
insert('prosthesis_transformations',['id','before_ref','after_ref','caption','sort_order','published'],(p.transformations||[]).map((item,index)=>[s(item.id),ref(item.before),ref(item.after),s(item.caption||''),n(index),b(false)]),'id');
insert('opening_hours',['weekday','opens','closes','break_start','break_end'],state.hours.weekly.map(item=>[n(item.weekday),item.opens?s(item.opens):'null',item.closes?s(item.closes):'null',item.breakStart?s(item.breakStart):'null',item.breakEnd?s(item.breakEnd):'null']),'weekday');
insert('exceptional_hours',['day','closed','opens','closes','break_start','break_end','label'],state.hours.exceptions.map(item=>[s(item.day),b(item.closed),item.opens?s(item.opens):'null',item.closes?s(item.closes):'null',item.breakStart?s(item.breakStart):'null',item.breakEnd?s(item.breakEnd):'null',s(item.label||'')]),'day');
const manual=state.hours.manual;
insert('manual_status',['id','status','until_at'],[[1,s(manual.status),manual.until?s(manual.until):'null']],'id');
const c=state.business;
insert('business_settings',['id','phone','whatsapp','instagram','address','map_url','headline','intro','video_ref','video_poster_ref'],[[1,s(c.phone||''),s(c.whatsapp||''),s(c.instagram||''),s(c.address||''),s(c.mapUrl||''),s(c.headline||''),s(c.intro||''),ref(c.video),ref(c.videoPoster)]],'id');
const sql=['-- Generated from the Aroldo-only snapshot. Apply only to its exclusive homologation project.',
  '-- Repeatable: conflicts are ignored, preserving edits made after the first import.',
  'begin;',...rows,
  "do $$ begin if (select count(*) from public.services) < 19 or (select count(*) from public.styles) < 28 then raise exception 'Contagem de origem incompleta'; end if; end $$;",
  'commit;',''].join('\n\n');
await writeFile(output,sql);
console.log(JSON.stringify({output,statements:rows.length,services:state.services.length,styles:state.styles.length,media:state.media.length},null,2));
