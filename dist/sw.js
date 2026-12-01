const CACHE_PREFIX = 'aroldo-barber-';
const CACHE_NAME = `${CACHE_PREFIX}v152-google-review-reference`;
const MEDIA_CACHE = `${CACHE_PREFIX}v152-google-review-reference-media`;
const DATA_CACHE = `${CACHE_PREFIX}v152-google-review-reference-public-data`;
const MAX_MEDIA_ENTRIES = 48;
const APP_SHELL = './index.html';
const PRECACHE = [
  './',
  './index.html',
  './assets/home-kit/catalogo-cortes-aprovado.jpg',
  './aroldo-home-preview.html',
  './aroldo-home.css',
  './aroldo-home.js',
  './commercial-public.js',
  './google-reviews.css',
  './google-reviews.js',
  './catalogo.html',
  './servicos.html',
  './servicos-interativo.css',
  './servicos-interativo.js',
  './assets/servicos-valores-aprovado.png',
  './assets/cabelo-valores-aprovado.png',
  './assets/combos-valores-aprovado.png',
  './assets/desondulacao-valores-aprovado.png',
  './assets/barba-valores-aprovado.png',
  './compartilhar.html',
  './galeria-v2.html',
  './protese-v2.html',
  './local-v2.html',
  './internal-v2.css',
  './galeria-v2.js',
  './horarios-v2.js',
  './v2.css',
  './v2-nav.css',
  './v2.js',
  './catalogo-v2.js',
  './catalogo-servicos.json',
  './compartilhar.js',
  './vendor/qrcode.js',
  './cortes-catalogo.json',
  './cortes.html',
  './catalogo-original.css',
  './catalogo-original.js',
  './assets/cortes-ferramentas-fundo.webp',
  './assets/categories/masculinos.webp',
  './assets/categories/infantis.webp',
  './assets/categories/barbas.webp',
  './assets/cortes/masculinos/mullet.webp',
  './assets/cortes/masculinos/moicano.webp',
  './assets/cortes/masculinos/taper-fade.webp',
  './assets/cortes/masculinos/militar.webp',
  './assets/cortes/masculinos/high-fade.webp',
  './assets/cortes/masculinos/tradicional.webp',
  './assets/cortes/masculinos/taper-fade-moderno.webp',
  './assets/cortes/masculinos/afro-com-nudred.webp',
  './assets/cortes/masculinos/social-classico.webp',
  './assets/cortes/masculinos/mid-fade.webp',
  './assets/cortes/masculinos/razor-part.webp',
  './assets/cortes/masculinos/low-fade.webp',
  './assets/cortes/masculinos/faux-hawx.webp',
  './assets/cortes/masculinos/buzz-cut.webp',
  './assets/cortes/masculinos/short-fringe.webp',
  './assets/cortes/masculinos/undercut.webp',
  './assets/cortes/masculinos/old-money.webp',
  './assets/cortes/masculinos/pompadour.webp',
  './assets/cortes/infantis/taper-fade-cacheado.webp',
  './assets/cortes/infantis/side-part.webp',
  './assets/cortes/infantis/razor-partiu.webp',
  './assets/cortes/infantis/classico-na-tesoura.webp',
  './assets/cortes/infantis/tigelinha.webp',
  './assets/cortes/barbas/barba-lenhador.webp',
  './assets/cortes/barbas/barba-social.webp',
  './assets/cortes/barbas/barba-cavanhaque.webp',
  './assets/cortes/barbas/barba-espartana.webp',
  './assets/cortes/barbas/barba-italiana.webp',
  './manifest.webmanifest',
  './assets/aroldo-logo-oficial.webp',
  './assets/barbearia-ambiente-fundo.webp',
  './assets/corte-perfil-instagram.jpg',
  './assets/videos/aroldo-barber-mood-poster.jpg',
  './assets/protese-instagram.jpg',
  './assets/espaco-instagram.jpg',
  './assets/destaque-barbas-02.jpg',
  './assets/gallery-covers/artistas.webp',
  './assets/gallery-covers/premiacoes.webp',
  './assets/gallery-covers/barbas.webp',
  './assets/gallery-covers/kids.webp',
  './assets/gallery-covers/nevou.webp',
  './assets/gallery-covers/desenho.webp',
  './assets/gallery-covers/cortes.webp',
  './assets/gallery-covers/visagismo.webp',
  './assets/gallery-covers/proteses.webp',
  './assets/icon.svg',
  './assets/home-kit/hero_referencia.png',
  './assets/home-kit/catalogo.png',
  './assets/home-kit/whatsapp.png',
  './assets/home-kit/instagram.png',
  './assets/home-kit/localizacao.png',
  './assets/home-kit/servicos_e_valores.png',
  './assets/home-kit/protese_capilar.png',
  './assets/home-kit/galeria.png',
  './assets/home-kit/conheca_o_aroldo.png',
  './assets/home-kit/barra_inferior.png',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME && key !== MEDIA_CACHE && key !== DATA_CACHE)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/public/') && /^\/api\/public\/(catalog|config|content|gallery)$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(DATA_CACHE);
      try {
        const fresh = await fetch(request, { cache: 'no-store' });
        if (fresh.ok) await cache.put(request, fresh.clone());
        return fresh;
      } catch {
        const saved = await cache.match(request);
        if (!saved) return Response.error();
        const headers = new Headers(saved.headers);
        headers.set('X-Aroldo-Offline', '1');
        headers.set('Cache-Control', 'no-store');
        return new Response(await saved.blob(), { status: saved.status, headers });
      }
    })());
    return;
  }
  if (url.pathname.includes('/api/') || /\/(admin|team|reception|painel)\.(html|js|css)$/.test(url.pathname) || url.pathname === '/painel') return;
  if (url.pathname.startsWith('/assets/videos/') && url.pathname.endsWith('.mp4')) return;
  if (url.pathname.startsWith('/media/public/') && /\.(mp4|webm)$/.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(request, { ignoreSearch: true })) || (url.pathname === '/cortes' ? await caches.match('./cortes.html') : url.pathname === '/servicos' ? await caches.match('./servicos.html') : null) || (await caches.match(APP_SHELL));
      }
    })());
    return;
  }

  event.respondWith((async () => {
    try {
      const response = await fetch(request, { cache: 'no-cache' });
      if (response.ok) {
        const isMedia = (url.pathname.startsWith('/assets/') && !/\/icon(?:-|\.)/.test(url.pathname)) || url.pathname.startsWith('/media/public/');
        const cache = await caches.open(isMedia ? MEDIA_CACHE : CACHE_NAME);
        await cache.put(request, response.clone());
        if (isMedia) {
          const keys = await cache.keys();
          await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_MEDIA_ENTRIES)).map(key => cache.delete(key)));
        }
      }
      return response;
    } catch {
      return (await caches.match(request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
