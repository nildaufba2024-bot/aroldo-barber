(() => {
  const page = document.body.dataset.page || '';
  const path = location.pathname.replace(/\/$/, '') || '/';
  const isServicesPage = page === 'services' || page === 'servicos' || ['/servicos','/servicos.html'].includes(path) || new URLSearchParams(location.search).get('tipo') === 'servicos';
  const current = isServicesPage ? 'services' : ['catalogo','cortes'].includes(page) ? 'catalog' : ['gallery','protese','share','local'].includes(page) ? 'more' : 'home';
  const icons = {
    home:'<path d="m3 10 9-7 9 7v10H3zM9 20v-7h6v7"/>',
    catalog:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 8.5l4.5 4.5M8.1 8.1 12 12"/>',
    services:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 11h6M9 15h3M8 2v3M16 2v3"/>',
    whatsapp:'<path d="M12 2a10 10 0 0 0-8 16L2 22l5-2A10 10 0 1 0 12 2Z"/><path d="M8 8c3 6 5 8 9 9"/>',
    more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
  };
  const entries = [
    ['home','Início','/'],
    ['catalog','Catálogo','/cortes'],
    ['services','Serviços\ne valores','/servicos'],
    ['whatsapp','WhatsApp','https://wa.me/5511948446801'],
    ['more','Mais',null]
  ];
  const dock = document.createElement('nav');
  dock.className = 'v2-dock';
  dock.setAttribute('aria-label','Navegação principal');
  for (const [id,label,href] of entries) {
    const item = document.createElement(href ? 'a' : 'button');
    if (href) item.href = href;
    else { item.type = 'button'; item.id = 'v2-more-open'; }
    if (id === 'whatsapp') { item.target = '_blank'; item.rel = 'noopener noreferrer'; }
    if (id === current) item.setAttribute('aria-current','page');
    item.setAttribute('aria-label',label.replace(/\s+/g,' '));
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.innerHTML = icons[id];
    const caption = document.createElement('span');
    if (id === 'services') caption.className = 'services-label';
    caption.textContent = label;
    item.append(svg,caption);
    dock.append(item);
  }
  document.body.append(dock);
  document.body.classList.add('v2-dock-on');
  const dialog = document.createElement('dialog');
  dialog.className = 'v2-more-dialog';
  dialog.setAttribute('aria-label','Mais opções');
  const close = document.createElement('button');
  close.type = 'button'; close.className = 'v2-more-close'; close.setAttribute('aria-label','Fechar'); close.textContent = '×';
  const kicker = document.createElement('p'); kicker.textContent = 'AROLDO BARBER';
  const title = document.createElement('h2'); title.textContent = 'Mais opções';
  dialog.append(close,kicker,title);
  for (const [label,href,external] of [
    ['Serviços e valores','/servicos',false],
    ['Prótese capilar','/protese-capilar',false],
    ['Galeria de trabalhos','/galeria',false],
    ['Compartilhar','/compartilhar.html',false],
    ['Horário de funcionamento','/local#horarios',false],
    ['Instagram','https://www.instagram.com/aroldobarbeirooficial/',true]
  ]) {
    const link = document.createElement('a'); link.href = href; link.textContent = label + ' ↗';
    if (external) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    dialog.append(link);
  }
  document.body.append(dialog);
  document.getElementById('v2-more-open').addEventListener('click', () => dialog.showModal());
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    let refreshingForWorkerUpdate = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshingForWorkerUpdate) return;
      refreshingForWorkerUpdate = true;
      location.reload();
    });
    window.addEventListener('load', async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
        await registration.update();
      } catch {}
    });
  }
})();
