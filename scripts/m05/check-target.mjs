import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const expected = 'zzdtiaodcepzrfsiemmm';
const root = resolve(import.meta.dirname, '../..');
const linkFile = resolve(root, 'supabase', '.temp', 'project-ref');
const linked = (await readFile(linkFile, 'utf8').catch(() => '')).trim();
if (linked !== expected) {
  throw new Error(`CLI Supabase não vinculada ao projeto exclusivo Aroldo (${expected}). Nenhuma migration deve ser aplicada.`);
}
console.log(`Destino verificado: ${expected}`);
