(() => {
  const categories = [
    ['Artistas', 'artistas.webp', 'https://www.instagram.com/stories/highlights/17912568753117277/'],
    ['Premiações', 'premiacoes.webp', 'https://www.instagram.com/stories/highlights/17969838071171142/'],
    ['Barbas', 'barbas.webp', 'https://www.instagram.com/stories/highlights/17962977680653535/'],
    ['Corte Kids', 'kids.webp', 'https://www.instagram.com/stories/highlights/17998904341653498/'],
    ['Nevou', 'nevou.webp', 'https://www.instagram.com/stories/highlights/17966296571269322/'],
    ['Desenho Animado', 'desenho.webp', 'https://www.instagram.com/stories/highlights/17956278125249781/'],
    ['Cortes', 'cortes.webp', 'https://www.instagram.com/aroldobarbeirooficial/'],
    ['Visagismo', 'visagismo.webp', 'https://www.instagram.com/aroldobarbeirooficial/'],
    ['Prótese Capilar', 'proteses.webp', 'https://www.instagram.com/aroldobarbeirooficial/']
  ];
  const root = document.getElementById('gallery-categories');
  root.replaceChildren(...categories.map(([label, imageFile, url]) => {
    const link = document.createElement('a');
    link.className = 'gallery-category';
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', `Ver ${label} no Instagram`);
    const image = document.createElement('img');
    image.src = `/assets/gallery-covers/${imageFile}`;
    image.alt = '';
    image.loading = 'lazy';
    const caption = document.createElement('span');
    caption.textContent = label;
    const arrow = document.createElement('i');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    link.append(image, caption, arrow);
    return link;
  }));
})();
