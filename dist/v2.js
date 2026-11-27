(() => {
  const page = document.body.dataset.page || '';
  const current = ['catalogo','cortes'].includes(page) ? 'catalog' : page === 'local' ? 'local' : ['gallery','protese','share'].includes(page) ? 'more' : 'home';
  const icons = {
    home:'<path d="m3 10 9-7 9 7v10H3zM9 20v-7h6v7"/>',
    catalog:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    local:'<path d="M12 22S20 14 20 9a8 8 0 0 0-16 0c0 5 8 13 8 13Z"/><circle cx="12" cy="9" r="2.5"/>',
    whatsapp:'<path d="M12 2a10 10 0 0 0-8 16L2 22l5-2A10 10 0 1 0 12 2Z"/><path d="M8 8c3 6 5 8 9 9"/>',
    more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
  };
  const entries = [
    ['home','Início','/'],
    ['catalog','Catálogo','/cortes'],
    ['local','Local','/local'],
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
    item.setAttribute('aria-label',label);
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.innerHTML = icons[id];
    const caption = document.createElement('span');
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
    ['Serviços e valores','/catalogo.html?tipo=servicos',false],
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
  if (!document.querySelector('.preview-ribbon')) {
    const ribbon = document.createElement('div');
    ribbon.className = 'v2-preview-banner';
    ribbon.textContent = 'PRÉVIA LOCAL · SEM PUBLICAÇÃO';
    document.body.prepend(ribbon);
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
})();
