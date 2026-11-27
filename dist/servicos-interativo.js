(() => {
  const $ = id => document.getElementById(id);
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const categories = {
    cabelo: {title:'Cabelo', description:'Cortes e tratamentos'},
    barba: {title:'Barba', description:'Cuidados e estilo'},
    desondulacao: {title:'Desondulação', description:'Realce o seu estilo'},
    combos: {title:'Combos', description:'Mais estilo por um valor especial'}
  };
  const money = cents => new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'}).format(cents / 100);
  const safeImage = value => typeof value === 'string' && /^\/(?:assets|media\/public)\/[a-z0-9/_\-.]+\.(?:jpg|jpeg|png|webp)$/i.test(value) ? value : '/assets/aroldo-logo-oficial.webp';
  const node = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text != null) el.textContent = text; return el; };
  let services = [];
  let offline = false;
  let localFallback = false;
  const categorize = item => {
    const category = normalize(item.category || item.categoria);
    const name = normalize(item.name || item.nome);
    if (category === 'combos') return 'combos';
    if (category === 'barbas' || name === 'pigmentar barba') return 'barba';
    if (category === 'coloracao' || name === 'relaxamento capilar') return 'desondulacao';
    if (['masculinos','infantis','tratamentos'].includes(category)) return 'cabelo';
    return null;
  };
  const artScreens = {cabelo:'service-hair-art',barba:'service-beard-art',desondulacao:'service-relax-art',combos:'service-combos-art'};
  const showCategory = id => {
    const group = categories[id];
    if (!group) return;
    $('service-stage').hidden = true;
    $('service-detail').hidden = true;
    document.querySelectorAll('.service-category-art').forEach(screen => { screen.hidden = screen.id !== artScreens[id]; });
    document.body.classList.add('service-category-art-open');
    document.body.classList.remove('service-detail-open','service-hair-open');
    if (artScreens[id]) {
      window.scrollTo({top:0,behavior:'smooth'});
      history.replaceState({serviceCategory:id},'',`/servicos?categoria=${encodeURIComponent(id)}`);
      return;
    }
    document.body.classList.remove('service-category-art-open');
    document.body.classList.add('service-detail-open');
    $('service-detail').hidden = false;
    $('service-detail-title').textContent = group.title;
    const items = services.filter(item => categorize(item) === id);
    $('service-status').textContent = offline ? 'Exibindo catálogo salvo offline.' : localFallback ? 'Exibindo cópia local; sincronização online indisponível.' : `${items.length} ${items.length === 1 ? 'serviço disponível' : 'serviços disponíveis'}`;
    $('service-empty').hidden = items.length !== 0;
    const list = $('service-list');
    list.replaceChildren();
    for (const item of items) {
      const card = node('article','service-item');
      const image = node('img'); image.src = safeImage(item.image || item.imagem); image.alt = ''; image.loading = 'lazy';
      const copy = node('div','service-item-copy');
      copy.append(node('strong',null,item.name || item.nome));
      if (item.description || item.descricao) copy.append(node('p',null,item.description || item.descricao));
      const cents = Number(item.priceCents ?? item.price_cents);
      copy.append(node('span','service-item-price',Number.isFinite(cents) ? money(cents) : 'Valor não informado'));
      card.append(image,copy); list.append(card);
    }
    window.scrollTo({top:0,behavior:'smooth'});
    history.replaceState({serviceCategory:id},'',`/servicos?categoria=${encodeURIComponent(id)}`);
  };
  const showCategories = () => {
    $('service-detail').hidden = true;
    $('service-stage').hidden = false;
    document.querySelectorAll('.service-category-art').forEach(screen => { screen.hidden = true; });
    document.body.classList.remove('service-detail-open','service-hair-open','service-category-art-open');
    history.replaceState({},'','/servicos');
    window.scrollTo({top:0,behavior:'smooth'});
  };
  async function load() {
    try {
      const response = await fetch('/api/public/catalog',{cache:'no-store'});
      if (!response.ok) throw new Error('Catálogo indisponível.');
      offline = response.headers.get('X-Aroldo-Offline') === '1';
      const payload = await response.json();
      services = Array.isArray(payload.services) ? payload.services.filter(item => item.active !== false) : [];
    } catch {
      localFallback = true;
      const response = await fetch('/catalogo-servicos.json');
      if (!response.ok) throw new Error('Catálogo indisponível.');
      services = (await response.json()).filter(item => item.active !== false);
    }
    const requested = new URLSearchParams(location.search).get('categoria');
    if (categories[requested]) showCategory(requested);
    else $('service-status').textContent = 'Consulte a lista atualizada pelo catálogo oficial.';
  }
  document.querySelectorAll('.v2-more-dialog a').forEach(link => { if (/serviços e valores/i.test(link.textContent)) link.href = '/servicos'; });
  document.querySelectorAll('[data-service-category]').forEach(button => button.addEventListener('click',() => showCategory(button.dataset.serviceCategory)));
  $('service-back').addEventListener('click',showCategories);
  document.querySelectorAll('.service-art-back-hit').forEach(button => button.addEventListener('click',showCategories));
  document.querySelectorAll('.service-art-menu-hit').forEach(button => button.addEventListener('click',() => document.getElementById('v2-more-open')?.click()));
  window.addEventListener('popstate',() => { const selected = new URLSearchParams(location.search).get('categoria'); categories[selected] ? showCategory(selected) : showCategories(); });
  load().catch(() => { $('service-status').textContent = 'Não foi possível carregar os serviços agora.'; });
})();

