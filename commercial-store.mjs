import { readFile, writeFile, rename, mkdir, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { defaultGallery } from './gallery-data.mjs';

const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const text = (value, max = 240) => {
  const result = String(value ?? '').trim();
  if (result.length > max) fail('Texto muito longo.');
  return result;
};
const asset = value => {
  const result = String(value || '');
  if (result && (result.includes('..') || !/^\.?\/assets\/[a-z0-9/_\-.]+\.(?:jpg|jpeg|png|webp|mp4|webm)$/i.test(result))) fail('Arquivo de mídia inválido.');
  return result;
};
const link = value => {
  const result = text(value, 300);
  if (result && !/^https:\/\//i.test(result)) fail('Use um link HTTPS.');
  return result;
};
const clock = value => {
  const result = text(value, 5);
  if (result && !/^([01]\d|2[0-3]):[0-5]\d$/.test(result)) fail('Horário inválido.');
  return result;
};
const date = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !Number.isNaN(Date.parse(value + 'T12:00:00Z'));
const category = value => {
  const result = text(value, 40).toLowerCase();
  if (!/^[a-z0-9_-]{2,40}$/.test(result)) fail('Categoria inválida.');
  return result;
};
const order = value => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 9999) fail('Ordem inválida.');
  return n;
};
const itemId = value => {
  const result = String(value || '');
  if (!/^[a-f0-9-]{36}$/.test(result)) fail('Identificador inválido.');
  return result;
};
const normalizeService = (input, previous) => {
  const name = text(input.name, 100);
  if (!name) fail('Informe o nome do serviço.');
  const priceCents = input.priceCents === '' || input.priceCents == null ? null : Number(input.priceCents);
  if (priceCents !== null && (!Number.isInteger(priceCents) || priceCents < 0 || priceCents > 10000000)) fail('Preço inválido.');
  return { id: previous?.id || randomUUID(), name, description: text(input.description, 600), priceCents, category: category(input.category), image: asset(input.image), order: order(input.order), active: input.active !== false };
};
const normalizeStyle = (input, previous) => {
  const name = text(input.name, 100);
  if (!name) fail('Informe o nome do estilo.');
  return { id: previous?.id || randomUUID(), name, description: text(input.description, 600), category: category(input.category), image: asset(input.image), order: order(input.order), active: input.active !== false };
};
const normalizeMedia = (input, previous) => {
  const src = asset(input.src);
  if (!src) fail('Escolha uma foto ou vídeo.');
  const type = /\.(mp4|webm)$/i.test(src) ? 'video' : 'image';
  return { id: previous?.id || randomUUID(), src, type, thumb: asset(input.thumb), poster: asset(input.poster), caption: text(input.caption, 100), category: category(input.category), sourceUrl: link(input.sourceUrl), order: order(input.order), active: input.active !== false, cover: input.cover === true };
};
const normalizeHours = input => {
  if (!Array.isArray(input.weekly) || input.weekly.length !== 7) fail('Configure os sete dias da semana.');
  const weekly = input.weekly.map((item, weekday) => {
    const opens = clock(item.opens), closes = clock(item.closes), breakStart = clock(item.breakStart), breakEnd = clock(item.breakEnd);
    if ((opens || closes) && (!opens || !closes || opens >= closes)) fail('Revise abertura e fechamento.');
    if ((breakStart || breakEnd) && (!breakStart || !breakEnd || !opens || !closes || breakStart >= breakEnd || breakStart < opens || breakEnd > closes)) fail('Revise o intervalo.');
    return { weekday, opens, closes, breakStart, breakEnd };
  });
  if (!Array.isArray(input.exceptions) || input.exceptions.length > 120) fail('Datas especiais inválidas.');
  const exceptions = input.exceptions.map(item => {
    const day = String(item.day || '');
    if (!date(day)) fail('Data especial inválida.');
    const closed = item.closed === true;
    const opens = closed ? '' : clock(item.opens), closes = closed ? '' : clock(item.closes);
    if (!closed && (!opens || !closes || opens >= closes)) fail('Revise a data especial.');
    const breakStart = closed ? '' : clock(item.breakStart), breakEnd = closed ? '' : clock(item.breakEnd);
    if ((breakStart || breakEnd) && (!breakStart || !breakEnd || breakStart >= breakEnd || breakStart < opens || breakEnd > closes)) fail('Revise o intervalo especial.');
    return { day, closed, opens, closes, breakStart, breakEnd, label: text(item.label, 80) };
  });
  if (new Set(exceptions.map(item => item.day)).size !== exceptions.length) fail('Há datas especiais repetidas.');
  const manual = input.manual || { status: 'auto', until: '' };
  if (!['auto','open','closed'].includes(manual.status)) fail('Status manual inválido.');
  const until = manual.status === 'auto' ? '' : String(manual.until || '');
  if (until && (Number.isNaN(Date.parse(until)) || Date.parse(until) <= Date.now() || Date.parse(until) > Date.now() + 7 * 86400000)) fail('Prazo do status manual inválido.');
  if (manual.status !== 'auto' && !until) fail('Defina quando o status manual termina.');
  return { weekly, exceptions, manual: { status: manual.status, until } };
};
const normalizeBusiness = input => ({
  phone: text(input.phone, 30), whatsapp: text(input.whatsapp, 30), instagram: link(input.instagram),
  address: text(input.address, 250), mapUrl: link(input.mapUrl),
  headline: text(input.headline, 160), intro: text(input.intro, 400),
  video: asset(input.video), videoPoster: asset(input.videoPoster)
});
const normalizeProsthesis = input => {
  if (!Array.isArray(input.transformations) || input.transformations.length > 30) fail('Antes e depois inválidos.');
  return { title: text(input.title, 120), description: text(input.description, 900), video: asset(input.video), poster: asset(input.poster), image: asset(input.image),
    transformations: input.transformations.map(item => {
      const before = asset(item.before), after = asset(item.after);
      if (!before || !after || before === after) fail('Antes e depois precisam de duas fotos distintas e autorizadas.');
      return { id: item.id && itemId(item.id) || randomUUID(), before, after, caption: text(item.caption, 120) };
    }) };
};

export async function openCommercialStore(file, seedConfig) {
  const path = resolve(file);
  let state;
  try { state = JSON.parse(await readFile(path, 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const [services, styles] = await Promise.all([
      readFile(resolve('dist/catalogo-servicos.json'), 'utf8').then(JSON.parse),
      readFile(resolve('dist/cortes-catalogo.json'), 'utf8').then(JSON.parse)
    ]);
    const now = new Date().toISOString();
    state = {
      version: 1, revision: 0,
      services: services.map((item, index) => ({ id: randomUUID(), name: item.name, description: '', priceCents: item.priceCents, category: item.category, image: item.image, order: index, active: true })),
      styles: styles.map((item, index) => ({ id: randomUUID(), name: item.nome, description: '', category: item.categoria, image: item.imagem.replace(/^\./, ''), order: index, active: true })),
      media: Object.entries(defaultGallery.works).flatMap(([cat, items]) => items.map((item, index) => ({ id: randomUUID(), src: item.src, type: item.type, thumb: item.thumb || '', poster: item.poster || '', caption: item.caption, category: cat, sourceUrl: item.url || '', order: index, active: item.published !== false, cover: false }))),
      categories: { services: [...new Set(services.map(item => item.category))].map((id, index) => ({ id, label: id, order: index })), styles: [...new Set(styles.map(item => item.categoria))].map((id, index) => ({ id, label: id, order: index })), media: Object.keys(defaultGallery.works).map((id, index) => ({ id, label: id, order: index })) },
      hours: { weekly: (seedConfig.hours || []).map(item => ({ weekday: item.weekday, opens: item.opens || '', closes: item.closes || '', breakStart: item.breakStart || '', breakEnd: item.breakEnd || '' })), exceptions: [...(seedConfig.daysOff || []).map(day => ({ day, closed: true, opens: '', closes: '', breakStart: '', breakEnd: '', label: '' })), ...(seedConfig.specialHours || []).map(item => ({ day: item.day, closed: false, opens: item.opens, closes: item.closes, breakStart: item.breakStart || '', breakEnd: item.breakEnd || '', label: '' }))], manual: { status: 'auto', until: '' } },
      business: { phone: '55 11 94844-6801', whatsapp: '5511948446801', instagram: 'https://www.instagram.com/aroldobarbeirooficial/', address: '', mapUrl: '', headline: 'Corte de elite. Estilo sem limite.', intro: 'Seu estilo em boas mãos, do primeiro detalhe ao acabamento.', video: '/assets/videos/aroldo-barber-mood.mp4', videoPoster: '/assets/videos/aroldo-barber-mood-poster.jpg' },
      prosthesis: { title: 'Prótese capilar', description: defaultGallery.description, video: '/assets/videos/protese-capilar.mp4', poster: '/assets/videos/protese-poster.webp', image: '/assets/protese-instagram.jpg', transformations: [] },
      audit: [{ at: now, action: 'initial_import', section: 'content', summary: 'Importação local dos dados aprovados' }]
    };
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(state, null, 2));
  }
  let queue = Promise.resolve();
  const clone = () => structuredClone(state);
  const save = (section, action, input) => {
    const job = queue.then(async () => {
      const next = clone();
      let result;
      if (['services','styles','media'].includes(section)) {
        if (!['upsert','remove'].includes(action)) fail('Ação inválida.');
        const collection = next[section];
        const previous = input.id ? collection.find(item => item.id === itemId(input.id)) : null;
        if (action === 'remove') {
          if (section !== 'media') fail('Serviços e estilos devem ser ocultados, sem excluir o acervo existente.', 403);
          if (!previous) fail('Item não encontrado.', 404);
          collection.splice(collection.indexOf(previous), 1);
          result = { removed: previous.id };
        } else {
          const normalize = { services: normalizeService, styles: normalizeStyle, media: normalizeMedia }[section];
          result = normalize(input, previous);
          if (!next.categories[section].some(item => item.id === result.category)) fail('Cadastre primeiro a categoria.');
          if (previous) collection[collection.indexOf(previous)] = result; else collection.push(result);
        }
      } else if (section === 'categories') {
        if (!['services','styles','media'].includes(input.kind)) fail('Tipo de categoria inválido.');
        const list = next.categories[input.kind];
        const id = category(input.id), label = text(input.label, 60);
        if (!label) fail('Informe o nome da categoria.');
        if (action === 'remove') {
          if (next[input.kind].some(item => item.category === id)) fail('Mova os itens antes de excluir a categoria.');
          const index = list.findIndex(item => item.id === id);
          if (index < 0) fail('Categoria não encontrada.', 404);
          list.splice(index, 1); result = { removed: id };
        } else {
          result = { id, label, order: order(input.order) };
          const index = list.findIndex(item => item.id === id);
          if (index < 0) list.push(result); else list[index] = result;
        }
      } else if (action === 'replace' && section === 'hours') result = next.hours = normalizeHours(input);
      else if (action === 'replace' && section === 'business') result = next.business = normalizeBusiness(input);
      else if (action === 'replace' && section === 'prosthesis') result = next.prosthesis = normalizeProsthesis(input);
      else fail('Seção inválida.', 404);
      const mediaPaths = section === 'services' || section === 'styles' ? [result.image] : section === 'media' ? [result.src,result.thumb,result.poster] : section === 'business' ? [result.video,result.videoPoster] : section === 'prosthesis' ? [result.image,result.video,result.poster,...result.transformations.flatMap(item=>[item.before,item.after])] : [];
      if (action !== 'remove') for (const media of mediaPaths.filter(Boolean)) {
        try { await stat(resolve('dist', '.' + media.replace(/^\./,''))); }
        catch { fail('Arquivo de mídia não encontrado: ' + media); }
      }
      next.revision += 1;
      next.audit.unshift({ at: new Date().toISOString(), actor: 'local-owner', action, section, summary: section === 'categories' ? result.id || result.removed : result.name || result.caption || result.removed || 'Configuração atualizada' });
      next.audit = next.audit.slice(0, 100);
      const temp = `${path}.${randomUUID()}.tmp`;
      await writeFile(temp, JSON.stringify(next, null, 2));
      await rename(temp, path);
      state = next;
      return { revision: state.revision, result };
    });
    queue = job.catch(() => {});
    return job;
  };
  return { snapshot: clone, save, path };
}
