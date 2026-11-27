(() => {
  const groups = {
    masculinos: { title: 'CORTES MASCULINOS' },
    infantis: { title: 'CORTES INFANTIS' },
    barbas: { title: 'ESTILOS DE BARBA' }
  };
  const choices = document.getElementById('cut-category-choices');
  const detail = document.getElementById('cut-category-detail');
  const grid = document.getElementById('cut-catalog-grid');
  const status = document.getElementById('showcase-status');
  const title = document.getElementById('cut-category-title');
  const heading = document.getElementById('cut-category-heading');
  let items = [];
  let selected = null;

  const imagePath = value => {
    let path = String(value || '').trim();
    if (path.startsWith('./assets/')) path = path.slice(1);
    else if (path.startsWith('assets/')) path = '/' + path;
    else if (path.startsWith('./media/public/')) path = path.slice(1);
    return /^(\/assets\/|\/media\/public\/)[a-z0-9/_\-.]+\.(?:jpg|jpeg|png|webp|svg)$/i.test(path)
      ? path : '/assets/aroldo-logo-oficial.webp';
  };
  const normalize = item => ({
    name: String(item.name || item.nome || ''),
    category: String(item.category || item.categoria || ''),
    image: imagePath(item.image || item.imagem)
  });
  function render() {
    grid.replaceChildren();
    if (!selected) return;
    const visible = items.filter(item => item.category === selected);
    status.textContent = visible.length
      ? visible.length + (visible.length === 1 ? ' opção disponível' : ' opções disponíveis')
      : 'Não há imagens cadastradas nesta categoria.';
    for (const item of visible) {
      const card = document.createElement('article');
      card.className = 'cut-card';
      const media = document.createElement('div');
      media.className = 'cut-card-media';
      const photo = document.createElement('img');
      photo.src = item.image;
      photo.alt = item.name;
      photo.loading = 'lazy';
      photo.decoding = 'async';
      const label = document.createElement('h3');
      label.textContent = item.name;
      media.append(photo, label);
      card.append(media);
      grid.append(card);
    }
  }
  function showCategory(category, updateUrl = true) {
    if (!groups[category]) return showCategories(updateUrl);
    selected = category;
    choices.hidden = true;
    detail.hidden = false;
    heading.hidden = true;
    title.textContent = groups[category].title;
    render();
    if (updateUrl) history.pushState({ category }, '', '/cortes?categoria=' + category);
    window.scrollTo({ top: 0, behavior: 'instant' });
    title.focus({ preventScroll: true });
  }
  function showCategories(updateUrl = true) {
    selected = null;
    detail.hidden = true;
    choices.hidden = false;
    heading.hidden = false;
    grid.replaceChildren();
    if (updateUrl) history.pushState({}, '', '/cortes');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  document.querySelectorAll('[data-category-choice]').forEach(button => {
    button.addEventListener('click', () => showCategory(button.dataset.categoryChoice));
  });
  document.getElementById('cut-category-back').addEventListener('click', () => showCategories());
  window.addEventListener('popstate', () => {
    const category = new URLSearchParams(location.search).get('categoria');
    if (groups[category]) showCategory(category, false);
    else showCategories(false);
  });
  async function init() {
    try {
      const response = await fetch('/api/public/catalog', { cache: 'no-store' });
      if (!response.ok) throw new Error('Catálogo indisponível');
      const catalog = await response.json();
      items = (Array.isArray(catalog.styles) ? catalog.styles : []).map(normalize);
    } catch {
      const response = await fetch('/cortes-catalogo.json');
      if (!response.ok) throw new Error('Catálogo indisponível');
      items = (await response.json()).map(normalize);
    }
    const initial = new URLSearchParams(location.search).get('categoria');
    if (groups[initial]) showCategory(initial, false);
  }
  init().catch(() => {
    status.textContent = 'Não foi possível carregar o catálogo. Tente novamente quando houver conexão.';
  });
})();