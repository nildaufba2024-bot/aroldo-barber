import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, realpath } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const snapshot = JSON.parse(await readFile(resolve(root, 'data', 'm05-snapshot.json'), 'utf8'));
if (snapshot.schemaVersion !== 1 || snapshot.counts.services !== 19 || snapshot.counts.styles !== 28) {
  throw new Error('Inventário Aroldo inesperado.');
}
const sourceRoot = (await realpath(resolve(root, 'dist', 'assets'))) + sep;
const stageRoot = resolve(root, 'data', 'm05-storage-stage');
const unique = new Map(snapshot.media.map(item => [item.target, item]));
for (const [target, item] of unique) {
  if (!/^(services|styles|gallery|prosthesis|business)\/[a-f0-9]{64}\.(jpg|png|webp|mp4|webm)$/.test(target)) {
    throw new Error('Destino de mídia inválido.');
  }
  const source = await realpath(item.file);
  if (!source.startsWith(sourceRoot)) throw new Error('Arquivo fora do acervo Aroldo.');
  const bytes = await readFile(source);
  if (bytes.length > 25 * 1048576 || createHash('sha256').update(bytes).digest('hex') !== item.sha256) {
    throw new Error(`Integridade da mídia não confirmada: ${target}`);
  }
  const dest = resolve(stageRoot, target);
  if (!dest.startsWith(stageRoot + sep)) throw new Error('Destino fora da pasta de estágio.');
  await mkdir(dirname(dest), { recursive: true });
  await copyFile(source, dest);
}
console.log(JSON.stringify({ stageRoot, files: unique.size, bytes: [...unique.values()].reduce((sum, item) => sum + item.bytes, 0) }));
