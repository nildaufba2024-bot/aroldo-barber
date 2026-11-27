(() => {
  let categories = [
    ['all', 'Todos', '/assets/corte-perfil-instagram.jpg'],
    ['masculinos', 'Cortes masculinos', '/assets/corte-perfil-instagram.jpg'],
    ['infantis', 'Cortes infantis', '/assets/corte-kids-instagram.jpg'],
    ['barbas', 'Barba', '/assets/destaque-barbas-02.jpg'],
    ['tratamentos', 'Tratamentos', '/assets/atendimento-instagram.jpg'],
    ['coloracao', 'Coloração', '/assets/desondulacao-instagram.jpg'],
    ['combos', 'Combos', '/assets/corte-perfil-instagram.jpg'],
    ['protese', 'Prótese capilar', '/assets/protese-instagram.jpg']
  ];
  const $ = id => document.getElementById(id);
  const money = cents => new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'}).format(cents / 100);
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const safeImage = value => value && !value.includes('..') && /^\/(?:assets|media\/public)\/[a-z0-9/_\-.]+\.(?:jpg|jpeg|png|webp)$/i.test(value) ? value : '/assets/aroldo-logo-oficial.webp';
  const state = {category:'all', kind:new URLSearchParams(location.search).get('tipo') === 'servicos' ? 'service' : 'all', query:'', items:[], offline:false};
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  };
  function open(item) {
    const dialog = $('item-dialog');
    const content = $('dialog-content');
    content.replaceChildren();
    const layout = node('div', 'dialog-layout');
    const photo = node('img');
    photo.src = safeImage(item.image);
    photo.alt = item.name;
    const copy = node('div', 'dialog-copy');
    copy.append(node('p', 'eyebrow', item.kind === 'style' ? 'ESTILO DE REFERÊNCIA' : item.kind === 'service' ? 'SERVIÇO COMERCIAL' : 'ATENDIMENTO ESPECIALIZADO'));
    const heading = node('h2', null, item.name);
    heading.id = 'dialog-title';
    copy.append(heading);
    copy.append(node('p', null, item.kind === 'style' ? 'Esta é uma referência visual. O serviço e o valor serão definidos com a equipe antes do atendimento.' : item.kind === 'info' ? 'Consulte a equipe para avaliação, disponibilidade e valor.' : item.description || 'Valor registrado na tabela de serviços recebida em 26/10/2026.'));
    if (item.kind === 'service') copy.append(node('p', 'dialog-price', item.priceCents == null ? 'Valor sob consulta' : money(item.priceCents)));
    if (item.kind === 'info') copy.append(node('p', 'dialog-price', 'Valor sob consulta'));
    const action = node('a', 'button button-gold', item.kind === 'info' ? 'Conhecer prótese capilar ↗' : 'Falar com a equipe ↗');
    action.href = item.kind === 'info' ? '/protese-capilar' : 'https://wa.me/' + (window.AROLDO_WHATSAPP || '5511948446801');
    if (item.kind !== 'info') { action.target = '_blank'; action.rel = 'noopener noreferrer'; }
    copy.append(action);
    layout.append(photo, copy);
    content.append(layout);
    dialog.showModal();
  }
  function render() {
    const selected = categories.find(entry => entry[0] === state.category);
    $('kind-filter').querySelectorAll('button').forEach((button, index) => button.setAttribute('aria-pressed', String(['all','style','service'][index] === state.kind)));
    $('categories').replaceChildren(...categories.map(([id,label]) => {
      const button = node('button', null, label);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(id === state.category));
      button.addEventListener('click', () => { state.category = id; render(); $('catalog-grid').scrollIntoView({behavior:'smooth', block:'start'}); });
      return button;
    }));
    const filtered = state.items.filter(item => (state.category === 'all' || item.category === state.category) && (state.kind === 'all' || item.kind === state.kind) && normalize(item.name + ' ' + (item.description || '')).includes(normalize(state.query)));
    $('results-heading').textContent = state.category === 'all' ? 'Todos os estilos e serviços' : selected[1];
    $('catalog-count').textContent = filtered.length + (filtered.length === 1 ? ' item encontrado' : ' itens encontrados');
    $('catalog-context').textContent = (state.offline ? 'CATÁLOGO SALVO OFFLINE · Confirme valores com a equipe. ' : '') + (state.category === 'protese' ? 'Avaliação e valor sob consulta.' : 'Estilos e serviços estão identificados em cada card.');
    $('catalog-empty').hidden = filtered.length > 0;
    const grid = $('catalog-grid');
    grid.replaceChildren();
    for (const item of filtered) {
      const card = node('button', 'catalog-card');
      card.type = 'button';
      card.setAttribute('aria-label', 'Ver detalhes de ' + item.name);
      const image = node('img');
      image.src = safeImage(item.image);
      image.alt = '';
      image.loading = 'lazy';
      const copy = node('span', 'catalog-card-copy');
      copy.append(node('small', null, item.kind === 'style' ? 'ESTILO DE REFERÊNCIA' : item.kind === 'service' ? 'SERVIÇO' : 'AVALIAÇÃO'));
      copy.append(node('strong', null, item.name));
      if (item.description) copy.append(node('span', 'description', item.description));
      if (item.kind === 'service') copy.append(node('span', 'price', item.priceCents == null ? 'Valor sob consulta' : money(item.priceCents)));
      if (item.kind === 'info') copy.append(node('span', 'price', 'Valor sob consulta'));
      card.append(image, copy);
      card.addEventListener('click', () => open(item));
      grid.append(card);
    }
  }
  async function init() {
    let styles, services;
    try {
      const response = await fetch('/api/public/catalog', {cache:'no-store'});
      if (!response.ok) throw new Error('Catálogo indisponível.');
      state.offline = response.headers.get('X-Aroldo-Offline') === '1';
      const catalog = await response.json();
      styles = catalog.styles;
      services = catalog.services;
      const labels = new Map(categories.map(([id,label]) => [id,label]));
      const known = new Map(categories.map(([id,,image]) => [id,image]));
      const ids = [...new Set([...catalog.categories.styles,...catalog.categories.services].sort((a,b)=>a.order-b.order).map(item=>item.id))];
      categories = [categories[0],...ids.map(id=>[id,catalog.categories.styles.find(item=>item.id===id)?.label||catalog.categories.services.find(item=>item.id===id)?.label||labels.get(id)||id,known.get(id)||'/assets/aroldo-logo-oficial.webp'])];
      if (!categories.some(item=>item[0]==='protese')) categories.push(['protese','Prótese capilar','/assets/protese-instagram.jpg']);
    } catch {
      state.offline = true;
      const [stylesResponse, servicesResponse] = await Promise.all([fetch('/cortes-catalogo.json'),fetch('/catalogo-servicos.json')]);
      if (!stylesResponse.ok || !servicesResponse.ok) throw new Error('Catálogo indisponível.');
      [styles, services] = await Promise.all([stylesResponse.json(), servicesResponse.json()]);
    }
    state.items = [
      ...styles.map(item => ({kind:'style', name:item.name||item.nome, description:item.description||'', category:item.category||item.categoria, image:(item.image||item.imagem).replace(/^\./,'')})),
      ...services.map(item => ({kind:'service', ...item})),
      {kind:'info', name:'Prótese capilar', category:'protese', image:'/assets/protese-instagram.jpg'}
    ];
    $('kind-filter').replaceChildren(...[['all','Tudo'],['style','Estilos de referência'],['service','Serviços e valores']].map(([id,label]) => {
      const button = node('button', null, label);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(state.kind === id));
      button.addEventListener('click', () => { state.kind = id; render(); });
      return button;
    }));
    $('category-covers').replaceChildren(...categories.slice(1,4).map(([id,label,image]) => {
      const button = node('button');
      button.type = 'button';
      const photo = node('img');
      photo.src = image;
      photo.alt = '';
      photo.loading = 'lazy';
      button.append(photo, node('span', null, label + ' ↗'));
      button.addEventListener('click', () => { state.category = id; render(); $('catalog-grid').scrollIntoView({behavior:'smooth'}); });
      return button;
    }));
    render();
  }
  $('catalog-search').addEventListener('input', event => {
    state.query = event.target.value.trim();
    $('clear-search').hidden = !state.query;
    render();
  });
  $('clear-search').addEventListener('click', () => {
    $('catalog-search').value = '';
    state.query = '';
    $('clear-search').hidden = true;
    render();
    $('catalog-search').focus();
  });
  $('reset-catalog').addEventListener('click', () => {
    state.category = 'all';
    state.kind = 'all';
    state.query = '';
    $('catalog-search').value = '';
    $('clear-search').hidden = true;
    render();
  });
  $('dialog-close').addEventListener('click', () => $('item-dialog').close());
  $('item-dialog').addEventListener('click', event => { if (event.target === $('item-dialog')) $('item-dialog').close(); });
  init().catch(() => { $('catalog-count').textContent = 'Não foi possível carregar o catálogo.'; });
})();
