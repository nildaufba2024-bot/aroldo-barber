(() => {
  const labels = {artistas:'Artistas',premiacoes:'Premiações',barbas:'Barbas',kids:'Corte kids',nevou:'Nevou',desenho:'Desenhos',cortes:'Cortes',visagismo:'Visagismo',proteses:'Prótese capilar'};
  const safeImage = value => value && !value.includes('..') && /^\.?\/(?:assets|media\/public)\/[a-z0-9/_\-.]+\.(?:jpg|png|webp)$/i.test(value) ? value.replace(/^\./,'') : '';
  const safeVideo = value => value && !value.includes('..') && /^\.?\/(?:assets|media\/public)\/[a-z0-9/_\-.]+\.(?:mp4|webm)$/i.test(value) ? value.replace(/^\./,'') : '';
  const safeLink = value => /^https:\/\/www\.instagram\.com\//i.test(value || '') ? value : '';
  const grid = document.getElementById('gallery-grid');
  const rail = document.getElementById('gallery-categories');
  const status = document.getElementById('gallery-status');
  let entries = [];
  let selected = 'all';
  let offline = false;
  function render() {
    rail.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.category === selected)));
    grid.replaceChildren();
    const shown = selected === 'all' ? entries : entries.filter(entry => entry.category === selected);
    for (const item of shown) {
      const link = document.createElement(item.url && item.type !== 'video' ? 'a' : 'div');
      link.className = 'gallery-card';
      if (item.url) { link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; }
      const image = document.createElement(item.type === 'video' ? 'video' : 'img');
      if (item.type === 'video') { image.src = item.video; image.poster = item.image; image.controls = true; image.preload = 'none'; image.playsInline = true; }
      else { image.src = item.image; image.alt = item.caption; image.loading = 'lazy'; }
      const caption = document.createElement('span');
      caption.textContent = item.caption;
      link.append(image,caption);
      grid.append(link);
    }
    status.textContent = (offline ? 'GALERIA SALVA OFFLINE · ' : '') + shown.length + (shown.length === 1 ? ' trabalho' : ' trabalhos');
  }
  async function init() {
    const response = await fetch('/api/public/gallery',{cache:'no-store'});
    if (!response.ok) throw new Error('Galeria indisponível');
    offline = response.headers.get('X-Aroldo-Offline') === '1';
    const index = await response.json();
    Object.assign(labels,index.labels||{});
    const categories = (index.categories || []).filter(category => labels[category]);
    const results = await Promise.all(categories.map(async category => {
      const result = await fetch('/api/public/gallery?category=' + encodeURIComponent(category),{cache:'no-store'});
      if (!result.ok) throw new Error('Galeria indisponível');
      return {category, works:(await result.json()).works || []};
    }));
    entries = results.flatMap(group => group.works.map(work => ({category:group.category,type:work.type,image:safeImage(work.thumb) || safeImage(work.poster) || safeImage(work.src),video:safeVideo(work.src),caption:work.caption,url:safeLink(work.url)})).filter(item => item.type === 'video' ? item.video : item.image));
    const filters = [['all','Todos'], ...results.filter(group => group.works.length).map(group => [group.category,labels[group.category]])];
    rail.replaceChildren(...filters.map(([id,label]) => {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.category = id; button.textContent = label;
      button.addEventListener('click', () => { selected = id; render(); });
      return button;
    }));
    render();
  }
  init().catch(() => { status.textContent = 'Não foi possível carregar a galeria local.'; });
})();
