import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomUUID, randomBytes, createHash, scryptSync, timingSafeEqual } from 'node:crypto';
import { extname, resolve, sep } from 'node:path';
import { createBookingApi, openBookingDb } from './booking-api.mjs';
import { defaultGallery, galleryPublicView, normalizeGallery, validateGallery } from './gallery-data.mjs';
import { openCommercialStore } from './commercial-store.mjs';
import { createSupabaseGateway } from './supabase-gateway.mjs';
import { handleSupabaseRequest } from './supabase-routes.mjs';

const root = resolve('dist');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.svg': 'image/svg+xml' };
const send = (response, status, value, headers = {}) => response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }).end(JSON.stringify(value));
const body = async (request, maxLength = 12000) => {
  let raw = '';
  for await (const chunk of request) { raw += chunk; if (raw.length > maxLength) throw Object.assign(new Error('Dados muito grandes.'), { status: 413 }); }
  try { return JSON.parse(raw || '{}'); } catch { throw Object.assign(new Error('JSON inválido.'), { status: 400 }); }
};
const token = request => /(?:^|;\s*)aroldo_admin=([^;]+)/.exec(request.headers.cookie || '')?.[1];
const secure = request => request.socket.encrypted || request.headers['x-forwarded-proto'] === 'https';
const cookie = (request, value, maxAge) => `aroldo_admin=${value}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${maxAge}${secure(request) ? '; Secure' : ''}`;
const failedLogins = new Map();
const publicRequests = new Map();
const panelSessions = new Map();
const panelFailures = new Map();
const panelSalt = randomBytes(24);
const panelPassword = process.env.AROLDO_PANEL_PASSWORD || '';
const panelHash = panelPassword.length >= 12 ? scryptSync(panelPassword, panelSalt, 64) : null;
const panelToken = request => /(?:^|;\s*)aroldo_panel=([^;]+)/.exec(request.headers.cookie || '')?.[1] || '';
const panelCookie = (request, value, age) => `aroldo_panel=${value}; HttpOnly; SameSite=Strict; Path=/api/panel; Max-Age=${age}${secure(request) ? '; Secure' : ''}`;
const panelAuth = request => {
  const id = createHash('sha256').update(panelToken(request)).digest('hex');
  const entry = panelSessions.get(id);
  if (!entry || entry.expires <= Date.now()) return null;
  return { id, role: entry.role };
};
const localMedia = value => String(value || '').replace(/^\./, '');
const publicGallery = (state, selected) => {
  const categories = state.categories.media.slice().sort((a,b) => a.order-b.order).map(item => item.id);
  if (selected && !categories.includes(selected)) throw Object.assign(new Error('Categoria desconhecida.'), { status: 404 });
  const works = category => state.media.filter(item => item.active && item.category === category).sort((a,b) => a.order-b.order).map(item => ({ src: item.src, thumb: item.thumb || item.src, poster: item.poster || null, caption: item.caption, url: item.sourceUrl || null, type: item.type, published: true, featured: item.cover }));
  if (selected) return { category: selected, works: works(selected), transformations: selected === 'proteses' ? state.prosthesis.transformations : [] };
  return { categories, labels: Object.fromEntries(state.categories.media.map(item => [item.id, item.label])), covers: Object.fromEntries(state.media.filter(item => item.active && item.cover && item.type === 'image').map(item => [item.category, item.src])) };
};

export function createServer(dbPath = process.env.AROLDO_DB_PATH || resolve('data', 'bookings.sqlite'), options = {}) {
  const gateway = options.gateway || (process.env.AROLDO_DATA_MODE === 'supabase' ? createSupabaseGateway() : null);
  const db = gateway ? null : openBookingDb(dbPath);
  const api = db ? createBookingApi(db) : null;
  const commercial = db ? openCommercialStore(process.env.AROLDO_CONTENT_PATH || resolve('data', 'commercial.json'), api.publicConfig()) : null;
  const readGallery = () => {
    const saved = db.prepare("SELECT value FROM settings WHERE key='gallery_protese'").get()?.value;
    return saved ? normalizeGallery(JSON.parse(saved)) : defaultGallery;
  };
  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const path = url.pathname;
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('X-Frame-Options', 'DENY');
      response.setHeader('Referrer-Policy', 'no-referrer');
      if (gateway && (path.startsWith('/api/') || path.startsWith('/media/'))) {
        if (['/api/public/agenda','/api/public/slots','/api/public/open-slots','/api/public/appointments'].includes(path)) return send(response,410,{error:'Agendamento não está disponível neste projeto.'});
        if (path.startsWith('/api/admin/')) return send(response,410,{error:'Painel legado desativado.'});
        if (!['GET','HEAD'].includes(request.method)) {
          const origin=request.headers.origin;
          if (origin && (!/^https?:\/\//.test(origin) || new URL(origin).host !== request.headers.host)) return send(response,403,{error:'Origem não autorizada.'});
          if (path !== '/api/panel/media-upload' && !String(request.headers['content-type']||'').startsWith('application/json')) return send(response,415,{error:'Envie JSON.'});
        }
        return handleSupabaseRequest(gateway,request,response,url);
      }
      if (path.startsWith('/api/')) {
        if (['/api/public/agenda','/api/public/slots','/api/public/open-slots','/api/public/appointments'].includes(path)) return send(response, 410, { error: 'Agendamento não está disponível neste projeto.' });
        if (path.startsWith('/api/admin/')) return send(response, 410, { error: 'Painel legado de agendamento desativado.' });
        if (!['GET', 'HEAD'].includes(request.method)) {
          const origin = request.headers.origin;
          if (origin && new URL(origin).host !== request.headers.host) return send(response, 403, { error: 'Origem não autorizada.' });
          if (!['/api/admin/service-photo', '/api/admin/gallery-media', '/api/panel/media-upload'].includes(path) && !String(request.headers['content-type'] || '').startsWith('application/json')) return send(response, 415, { error: 'Envie JSON.' });
        }
        if (path === '/api/public/config' && request.method === 'GET') {
          const state = (await commercial).snapshot();
          const manual = state.hours.manual;
          return send(response, 200, { hours: state.hours.weekly, specialHours: state.hours.exceptions.filter(item => !item.closed), daysOff: state.hours.exceptions.filter(item => item.closed).map(item => item.day), manualStatus: manual.until && Date.parse(manual.until) > Date.now() ? manual.status : 'auto', serverNow: new Date().toISOString(), timeZone: 'America/Bahia' });
        }
        if (path === '/api/public/catalog' && request.method === 'GET') {
          const state = (await commercial).snapshot();
          return send(response, 200, { services: state.services.filter(item => item.active).sort((a,b) => a.order-b.order), styles: state.styles.filter(item => item.active).sort((a,b) => a.order-b.order), categories: state.categories });
        }
        if (path === '/api/public/content' && request.method === 'GET') {
          const state = (await commercial).snapshot();
          return send(response, 200, { business: state.business, prosthesis: state.prosthesis });
        }
        if (path === '/api/public/gallery' && request.method === 'GET') {
          return send(response, 200, publicGallery((await commercial).snapshot(), url.searchParams.get('category')));
        }
        if (path === '/api/panel/session' && request.method === 'GET') return send(response, 200, { authenticated: Boolean(panelAuth(request)), configured: Boolean(panelHash) });
        if (path === '/api/panel/login' && request.method === 'POST') {
          if (!panelHash) return send(response, 503, { error: 'Defina AROLDO_PANEL_PASSWORD no ambiente local (mínimo 12 caracteres).' });
          const key = request.socket.remoteAddress || 'local';
          const record = panelFailures.get(key) || { count: 0, until: 0 };
          if (record.until > Date.now() && record.count >= 5) return send(response, 429, { error: 'Tente novamente em 15 minutos.' });
          const supplied = scryptSync(String((await body(request)).password || ''), panelSalt, 64);
          if (!timingSafeEqual(supplied, panelHash)) {
            panelFailures.set(key, { count: record.until > Date.now() ? record.count + 1 : 1, until: Date.now() + 900000 });
            return send(response, 401, { error: 'Senha incorreta.' });
          }
          panelFailures.delete(key);
          const value = randomBytes(32).toString('base64url');
          panelSessions.set(createHash('sha256').update(value).digest('hex'), { role: 'owner', expires: Date.now() + 43200000 });
          return send(response, 200, { ok: true }, { 'Set-Cookie': panelCookie(request, value, 43200) });
        }
        if (path.startsWith('/api/panel/')) {
          const session = panelAuth(request);
          if (!session) return send(response, 401, { error: 'Entre no painel.' });
          if (path === '/api/panel/logout' && request.method === 'POST') {
            panelSessions.delete(session.id);
            return send(response, 200, { ok: true }, { 'Set-Cookie': panelCookie(request, '', 0) });
          }
          if (path === '/api/panel/state' && request.method === 'GET') return send(response, 200, (await commercial).snapshot());
          if (path === '/api/panel/media-upload' && request.method === 'POST') {
            const type = String(request.headers['content-type'] || '');
            const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm' }[type];
            if (!ext) return send(response, 415, { error: 'Use JPG, PNG, WebP, MP4 ou WebM.' });
            const chunks = []; let size = 0;
            for await (const chunk of request) { size += chunk.length; if (size > 25 * 1048576) return send(response, 413, { error: 'Arquivo maior que 25 MB.' }); chunks.push(chunk); }
            const bytes = Buffer.concat(chunks);
            const valid = type === 'image/jpeg' ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff :
              type === 'image/png' ? bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) :
              type === 'image/webp' ? bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP' :
              type === 'video/mp4' ? bytes.toString('ascii',4,8) === 'ftyp' :
              bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
            if (!size || !valid) return send(response, 400, { error: 'Mídia inválida.' });
            const filename = `client-${randomUUID()}.${ext}`;
            await mkdir(resolve(root, 'assets', 'uploads'), { recursive: true });
            await writeFile(resolve(root, 'assets', 'uploads', filename), bytes, { flag: 'wx' });
            return send(response, 201, { url: `/assets/uploads/${filename}`, type: type.startsWith('video/') ? 'video' : 'image' });
          }
          const match = /^\/api\/panel\/(services|styles|media|categories|hours|business|prosthesis)$/.exec(path);
          if (match && request.method === 'POST') {
            const input = await body(request, 80000);
            const result = await (await commercial).save(match[1], input.action, input.data || {});
            return send(response, 200, result);
          }
          return send(response, 404, { error: 'Rota não encontrada.' });
        }
        if (path === '/api/public/agenda' && request.method === 'GET') return send(response, 200, { slots: api.agenda(url.searchParams.get('day')) });
        if (path === '/api/public/slots' && request.method === 'GET') return send(response, 200, { slots: api.slots(url.searchParams.get('day'), url.searchParams.get('serviceId')) });
        if (path === '/api/public/open-slots' && request.method === 'GET') return send(response, 200, { slots: api.openSlots(url.searchParams.get('day')) });
        if (path === '/api/public/appointments' && request.method === 'POST') {
          const key = request.socket.remoteAddress || 'unknown';
          let record = publicRequests.get(key);
          if (!record || record.until <= Date.now()) record = { count: 0, until: Date.now() + 15 * 60 * 1000 };
          if (++record.count > 20) return send(response, 429, { error: 'Muitas solicitações. Tente mais tarde.' });
          publicRequests.set(key, record);
          return send(response, 201, api.request(await body(request)));
        }
        if (path === '/api/admin/login' && request.method === 'POST') {
          const key = request.socket.remoteAddress || 'unknown';
          let record = failedLogins.get(key) || { count: 0, until: 0 };
          if (record.until <= Date.now()) record = { count: 0, until: 0 };
          if (record.count >= 5 && record.until > Date.now()) return send(response, 429, { error: 'Tente novamente em 15 minutos.' });
          try {
            const session = api.login((await body(request)).password);
            failedLogins.delete(key);
            return send(response, 200, { ok: true }, { 'Set-Cookie': cookie(request, session, 43200) });
          } catch (cause) {
            if (cause.status === 401) {
              record.count += 1; record.until = Date.now() + 15 * 60 * 1000;
              failedLogins.set(key, record);
            }
            throw cause;
          }
        }
        const session = token(request);
        if (!path.startsWith('/api/admin/') || !api.authenticated(session)) return send(response, 401, { error: 'Entre no painel administrativo.' });
        if (path === '/api/admin/logout' && request.method === 'POST') { api.logout(session); return send(response, 200, { ok: true }, { 'Set-Cookie': cookie(request, '', 0) }); }
        if ((path === '/api/admin/settings' && request.method !== 'GET') ||
            path === '/api/admin/gallery' || path === '/api/admin/gallery-media' ||
            path === '/api/admin/service-photo')
          return send(response, 403, { error: 'Conteúdo e expediente são mantidos pela equipe técnica.' });
        if (path === '/api/admin/settings' && request.method === 'GET') return send(response, 200, api.settings());
        if (path === '/api/admin/settings' && request.method === 'PUT') return send(response, 200, api.updateSettings(await body(request)));
        if (path === '/api/admin/gallery' && request.method === 'GET') return send(response, 200, readGallery());
        if (path === '/api/admin/gallery' && request.method === 'PUT') {
          const library = new Set(Object.values(defaultGallery.works).flat().flatMap(item => [item.src, item.thumb]));
          const covers = new Set(Object.keys(defaultGallery.works).map(category => `./assets/gallery-covers/${category}.webp`));
          const gallery = validateGallery(await body(request, 250000), (media, type = 'image', role = 'work') => {
            if (role === 'cover') return type === 'image' && covers.has(media);
            if (type === 'image') return library.has(media) || /^\.\/assets\/(?:gallery|service)-[a-f0-9-]+\.(?:jpg|png|webp)$/.test(media);
            return role === 'work' && type === 'video' && /^\.\/assets\/gallery-[a-f0-9-]+\.(?:mp4|webm)$/.test(media);
          });
          db.prepare("UPDATE settings SET value=? WHERE key='gallery_protese'").run(JSON.stringify(gallery));
          return send(response, 200, gallery);
        }
        if (path === '/api/admin/gallery-media' && request.method === 'POST') {
          const type = String(request.headers['content-type'] || '');
          const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm' };
          const ext = extensions[type];
          if (!ext) return send(response, 415, { error: 'Escolha uma foto JPG, PNG ou WebP, ou um vídeo MP4 ou WebM.' });
          const chunks = []; let size = 0;
          for await (const chunk of request) {
            size += chunk.length;
            if (size > 4194304) return send(response, 413, { error: 'Arquivo maior que 4 MB.' });
            chunks.push(chunk);
          }
          const bytes = Buffer.concat(chunks);
          const valid = type === 'image/jpeg' ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff :
            type === 'image/png' ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) :
            type === 'image/webp' ? bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' :
            type === 'video/mp4' ? bytes.toString('ascii', 4, 8) === 'ftyp' :
            bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
          if (!size || !valid) return send(response, 400, { error: 'Arquivo de mídia inválido.' });
          const filename = `gallery-${randomUUID()}.${ext}`;
          await writeFile(resolve(root, 'assets', filename), bytes);
          return send(response, 201, { mediaUrl: `./assets/${filename}`, type: type.startsWith('video/') ? 'video' : 'image' });
        }
        if (path === '/api/admin/service-photo' && request.method === 'POST') {
          const type = request.headers['content-type'];
          const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type];
          if (!ext) return send(response, 415, { error: 'Escolha uma foto JPG, PNG ou WebP.' });
          const chunks = []; let size = 0;
          for await (const chunk of request) {
            size += chunk.length;
            if (size > 3145728) return send(response, 413, { error: 'Foto maior que 3 MB.' });
            chunks.push(chunk);
          }
          const bytes = Buffer.concat(chunks);
          const valid = type === 'image/jpeg' ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff :
            type === 'image/png' ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) :
            bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
          if (!valid) return send(response, 400, { error: 'Arquivo de imagem inválido.' });
          const filename = `service-${randomUUID()}.${ext}`;
          await writeFile(resolve(root, 'assets', filename), bytes);
          return send(response, 201, { photoUrl: `./assets/${filename}` });
        }
        if (path === '/api/admin/appointments' && request.method === 'GET') return send(response, 200, { appointments: api.appointments(url.searchParams.get('from'), url.searchParams.get('to')) });
        if (path === '/api/admin/blocks' && request.method === 'POST') { const input = await body(request); return send(response, 201, api.block(input.day, input.time, Number(input.duration))); }
        const action = /^\/api\/admin\/appointments\/(\d+)\/(confirm|cancel)$/.exec(path);
        if (action && request.method === 'POST') return send(response, 200, api.decide(action[1], action[2]));
        const assignService = /^\/api\/admin\/appointments\/(\d+)\/service$/.exec(path);
        if (assignService && request.method === 'POST') return send(response, 200, api.assignService(assignService[1], (await body(request)).serviceId));
        const unblock = /^\/api\/admin\/blocks\/(\d+)$/.exec(path);
        if (unblock && request.method === 'DELETE') return send(response, 200, api.unblock(unblock[1]));
        return send(response, 404, { error: 'Rota não encontrada.' });
      }
      if (path === '/agendamento' || path.startsWith('/routes/')) { response.writeHead(404).end(); return; }
      if (path === '/cortes' || path === '/servicos-precos') { response.writeHead(302, { Location: path === '/cortes' ? '/catalogo.html' : '/catalogo.html?tipo=servicos' }).end(); return; }
      const screens = { '/protese-capilar':'/protese-v2.html', '/galeria':'/galeria-v2.html', '/contato':'/local-v2.html', '/local':'/local-v2.html' };
      const screenPath = screens[path] || (path === '/painel' ? '/painel.html' : path);
      const file = resolve(root, '.' + decodeURIComponent(screenPath.replace(/\/$/, '/index.html')));
      if (file !== root && !file.startsWith(root + sep)) { response.writeHead(403).end(); return; }
      const content = await readFile(file);
      response.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': /painel\.(html|js|css)$/.test(file) ? 'no-store' : file.endsWith('.html') || file.endsWith('.js') ? 'no-cache' : 'public, max-age=3600' }).end(content);
    } catch (cause) {
      const status = cause.status || (cause.code === 'ENOENT' ? 404 : 500);
      if (status === 500) console.error('Erro interno na prévia Aroldo.', { name: cause?.name || 'Error', code: cause?.code || null });
      send(response, status, { error: status === 500 ? 'Erro interno.' : cause.message });
    }
  });
  server.on('close', () => db?.close());
  return server;
}
