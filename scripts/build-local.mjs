import { cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { mkdtempSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { officialServices } from '../official-services.mjs';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const services = JSON.parse(await readFile(join(dist, 'catalogo-servicos.json'), 'utf8'));
const styles = JSON.parse(await readFile(join(dist, 'cortes-catalogo.json'), 'utf8'));
const manifest = JSON.parse(await readFile(join(dist, 'manifest.webmanifest'), 'utf8'));
const precache = [...(await readFile(join(dist, 'sw.js'), 'utf8')).matchAll(/^\s*'\.\/(.*?)',?$/gm)].map(match => match[1]);
if (styles.length !== 28 || services.length !== 19) throw new Error('Quantidade do catálogo diferente da fonte aprovada.');
const prices = new Map(officialServices.map(item => [item.name, item.priceCents]));
for (const item of services) {
  if (!prices.has(item.name) || prices.get(item.name) !== item.priceCents) throw new Error('Preço ou serviço divergente: ' + item.name);
}
const referenced = [
  ...precache,
  ...styles.map(item => item.imagem.replace(/^\.\//, '')),
  ...services.map(item => item.image.replace(/^\//, '')),
  ...manifest.icons.map(item => item.src.replace(/^\.\//, ''))
];
for (const entry of new Set(referenced)) await stat(join(dist, entry));
const html = await readFile(join(dist, 'index.html'), 'utf8');
if (!html.includes('Aroldo Barber') || /oxente/i.test(html)) throw new Error('Identidade da home inválida.');
const output = mkdtempSync(join(tmpdir(), 'aroldo-build-local-'));
await mkdir(join(output, 'dist'), { recursive: true });
await cp(dist, join(output, 'dist'), { recursive: true });
for (const name of ['package.json','dev.mjs','serve.mjs','app-server.mjs','commercial-store.mjs','supabase-gateway.mjs','supabase-routes.mjs','booking-api.mjs','gallery-data.mjs','official-services.mjs','README.md','vercel.json','.env.example']) {
  await cp(join(root, name), join(output, name));
}
await mkdir(join(output,'api'),{recursive:true});
await cp(join(root,'api','index.mjs'),join(output,'api','index.mjs'));
const digest = createHash('sha256').update(html).digest('hex');
const result = {output,styles:styles.length,services:services.length,precache:precache.length,referencedFiles:new Set(referenced).size,homeSha256:digest,databaseIncluded:false};
await writeFile(join(output, 'build-info.json'), JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
