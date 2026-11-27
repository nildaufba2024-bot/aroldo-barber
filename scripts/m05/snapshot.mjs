import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, extname, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { defaultGallery } from '../../gallery-data.mjs';

const root = resolve(import.meta.dirname, '../..');
const output = resolve(process.argv[2] || resolve(root, 'data', 'm05-snapshot.json'));
const deterministicId = value => {
  const hex = createHash('sha256').update('aroldo-barber:m05:' + value).digest('hex').slice(0,32);
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-5${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
};
const fileJson = async path => JSON.parse(await readFile(path,'utf8'));
const local = resolve(root,'data','commercial.json');
let state, source;
if (existsSync(local)) {
  state = await fileJson(local);
  source = 'data/commercial.json';
} else {
  const [services,styles] = await Promise.all([
    fileJson(resolve(root,'dist','catalogo-servicos.json')),
    fileJson(resolve(root,'dist','cortes-catalogo.json'))
  ]);
  const dbFile = resolve(root,'data','bookings.sqlite');
  if (!existsSync(dbFile)) throw new Error('Não há expediente local para exportar. Nenhum dado foi criado.');
  const db = new DatabaseSync(dbFile,{readOnly:true});
  let weekly, daysOff, special;
  try {
    weekly = db.prepare('select weekday,opens,closes,break_start as breakStart,break_end as breakEnd from hours order by weekday').all();
    daysOff = db.prepare('select day from days_off order by day').all().map(item=>item.day);
    special = db.prepare('select day,opens,closes,break_start as breakStart,break_end as breakEnd from special_hours order by day').all();
  } finally { db.close(); }
  state = {
    version:1, revision:0,
    services:services.map((item,index)=>({id:deterministicId('service:'+item.name),name:item.name,description:'',priceCents:item.priceCents,category:item.category,image:item.image,order:index,active:true})),
    styles:styles.map((item,index)=>({id:deterministicId('style:'+item.categoria+':'+item.nome),name:item.nome,description:'',category:item.categoria,image:item.imagem.replace(/^\./,''),order:index,active:true})),
    media:Object.entries(defaultGallery.works).flatMap(([category,items])=>items.map((item,index)=>({id:deterministicId('media:'+category+':'+item.src),src:item.src,type:item.type,thumb:item.thumb||'',poster:item.poster||'',caption:item.caption,category,sourceUrl:item.url||'',order:index,active:item.published!==false,cover:false}))),
    categories:{services:[...new Set(services.map(item=>item.category))].map((id,order)=>({id,label:id,order})),styles:[...new Set(styles.map(item=>item.categoria))].map((id,order)=>({id,label:id,order})),media:Object.keys(defaultGallery.works).map((id,order)=>({id,label:id,order}))},
    hours:{weekly:weekly.map(item=>({...item,opens:item.opens||'',closes:item.closes||'',breakStart:item.breakStart||'',breakEnd:item.breakEnd||''})),exceptions:[...daysOff.map(day=>({day,closed:true,opens:'',closes:'',breakStart:'',breakEnd:'',label:''})),...special.map(item=>({...item,closed:false,label:''}))],manual:{status:'auto',until:''}},
    business:{phone:'55 11 94844-6801',whatsapp:'5511948446801',instagram:'https://www.instagram.com/aroldobarbeirooficial/',address:'',mapUrl:'',headline:'Corte de elite. Estilo sem limite.',intro:'Seu estilo em boas mãos, do primeiro detalhe ao acabamento.',video:'/assets/videos/aroldo-barber-mood.mp4',videoPoster:'/assets/videos/aroldo-barber-mood-poster.jpg'},
    prosthesis:{title:'Prótese capilar',description:defaultGallery.description,video:'/assets/videos/protese-capilar.mp4',poster:'/assets/videos/protese-poster.webp',image:'/assets/protese-instagram.jpg',transformations:[]},
    audit:[]
  };
  source = 'catálogos aprovados + galeria existente + expediente SQLite somente leitura';
}
if (state.services.length!==19 || state.styles.length!==28) throw new Error('Contagem de serviços ou estilos diverge do inventário da Missão 04.');
if (!Array.isArray(state.hours.weekly) || state.hours.weekly.length!==7) throw new Error('Expediente semanal incompleto.');
const refs = new Map();
const add = (value,group) => {
  if (!value) return;
  if (!/^\.?\/assets\/[a-z0-9/_\-.]+$/i.test(value) || value.includes('..')) throw new Error('Referência de mídia inesperada: '+value);
  if (!refs.has(value)) refs.set(value,group);
};
for(const item of state.services)add(item.image,'services');
for(const item of state.styles)add(item.image,'styles');
for(const item of state.media){add(item.src,'gallery');add(item.thumb,'gallery');add(item.poster,'gallery')}
for(const key of ['image','video','poster'])add(state.prosthesis[key],'prosthesis');
for(const item of state.prosthesis.transformations||[]){add(item.before,'prosthesis');add(item.after,'prosthesis')}
for(const key of ['video','videoPoster'])add(state.business[key],'business');
const media=[];
const dedupe=new Map();
for(const [oldRef,group] of refs){
  const file=resolve(root,'dist','.'+oldRef.replace(/^\./,''));
  if (!file.startsWith(resolve(root,'dist','assets')+sep)) throw new Error('Mídia fora do acervo: '+oldRef);
  const info=await stat(file);
  const hash=createHash('sha256').update(await readFile(file)).digest('hex');
  const ext=extname(file).toLowerCase();
  const identity=hash+ext;
  const target=dedupe.get(identity)||`${group}/${hash}${ext}`;
  dedupe.set(identity,target);
  media.push({oldRef,file,target,bytes:info.size,sha256:hash});
}
const payload={schemaVersion:1,source,sourceRevision:state.revision,exportedAt:new Date().toISOString(),counts:{services:state.services.length,styles:state.styles.length,media:state.media.length,files:dedupe.size},state,media};
await mkdir(dirname(output),{recursive:true});
await writeFile(output,JSON.stringify(payload,null,2));
console.log(JSON.stringify({output,source,counts:payload.counts,sha256:createHash('sha256').update(await readFile(output)).digest('hex')},null,2));
