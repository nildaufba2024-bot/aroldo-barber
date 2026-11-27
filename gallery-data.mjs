const asset = (name, caption, url) => ({ src: `./assets/${name}.jpg`, thumb: `./assets/gallery-thumbs/${name}.webp`, caption, url, type: 'image', poster: null, published: true, featured: false });
const instagram = {
  perfil: 'https://www.instagram.com/aroldobarbeirooficial/',
  artistas: 'https://www.instagram.com/stories/highlights/17912568753117277/',
  premiacoes: 'https://www.instagram.com/stories/highlights/17969838071171142/',
  barbas: 'https://www.instagram.com/stories/highlights/17962977680653535/',
  kids: 'https://www.instagram.com/stories/highlights/17998904341653498/',
  nevou: 'https://www.instagram.com/stories/highlights/17966296571269322/',
  desenho: 'https://www.instagram.com/stories/highlights/17956278125249781/'
};

export const defaultGallery = {
  version: 2,
  intro: 'Uma nova versão de você começa aqui.',
  description: 'Soluções de prótese capilar desenvolvidas com cuidado, técnica e atenção ao seu estilo.',
  transformations: [],
  covers: {},
  works: {
    artistas: [asset('destaque-artistas-01', 'Encontro e bastidores', instagram.artistas), asset('destaque-artistas-02', 'Bastidores', instagram.artistas)],
    premiacoes: [asset('destaque-premiacoes-01', 'Certificado', instagram.premiacoes), asset('destaque-premiacoes-02', 'Reconhecimento', instagram.premiacoes)],
    barbas: [asset('destaque-barbas-01', 'Acabamento de barba', instagram.barbas), asset('destaque-barbas-02', 'Barba', instagram.barbas)],
    kids: [asset('corte-kids-instagram', 'Corte infantil', instagram.kids), asset('destaque-kids-02', 'Corte Kids', instagram.kids)],
    nevou: [asset('destaque-nevou-01', 'Nevou', instagram.nevou), asset('destaque-nevou-02', 'Descoloração', instagram.nevou)],
    desenho: [asset('destaque-desenhos-01', 'Desenho no cabelo', instagram.desenho), asset('destaque-desenhos-02', 'Arte no cabelo', instagram.desenho)],
    cortes: [asset('corte-perfil-instagram', 'Corte masculino', instagram.perfil), asset('corte-classico-instagram', 'Corte clássico', instagram.perfil)],
    visagismo: [],
    proteses: [asset('protese-instagram', 'Preparação para prótese capilar', 'https://www.instagram.com/aroldobarbeirooficial/reel/Da8t6IGR1Lg/')]
  }
};

export const galleryCategories = ['artistas', 'premiacoes', 'barbas', 'kids', 'nevou', 'desenho', 'cortes', 'visagismo', 'proteses'];

export function normalizeGallery(saved) {
  if (!saved || typeof saved !== 'object') return defaultGallery;
  if (saved.version === 2) return saved;
  const works = Object.fromEntries(galleryCategories.map(category => [category,
    [...(defaultGallery.works[category] || []), ...(saved.works?.[category] || [])]]));
  return { ...defaultGallery, ...saved, version: 2, works };
}

export function galleryPublicView(gallery, category) {
  if (category) {
    if (!galleryCategories.includes(category)) throw Object.assign(new Error('Categoria desconhecida.'), { status: 404 });
    return { category, works: (gallery.works?.[category] || []).filter(item => item.published !== false),
      transformations: category === 'proteses' ? gallery.transformations || [] : [] };
  }
  return { covers: gallery.covers || {}, categories: galleryCategories };
}

export function validateGallery(input, allowedPhoto) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.transformations) || input.transformations.length > 12)
    throw Object.assign(new Error('Dados da galeria inválidos.'), { status: 400 });
  const intro = String(input.intro || '').trim();
  const description = String(input.description || '').trim();
  if (!intro || intro.length > 120 || !description || description.length > 360)
    throw Object.assign(new Error('Revise os textos da prótese capilar.'), { status: 400 });
  const transformations = input.transformations.map((item, index) => {
    const caption = String(item.caption || '').trim();
    const before = String(item.before || '');
    const after = String(item.after || '');
    if (!caption || caption.length > 90 || !allowedPhoto(before, 'image', 'work') || !allowedPhoto(after, 'image', 'work') || before === after)
      throw Object.assign(new Error(`Revise o antes e depois ${index + 1}. Use fotografias reais autorizadas.`), { status: 400 });
    return { caption, before, after };
  });
  const covers = {};
  const works = {};
  for (const category of galleryCategories) {
    const cover = input.covers?.[category];
    if (cover) {
      if (!allowedPhoto(cover, 'image', 'cover')) throw Object.assign(new Error(`Capa inválida: ${category}.`), { status: 400 });
      covers[category] = cover;
    }
    const entries = input.works?.[category] || [];
    if (!Array.isArray(entries) || entries.length > 200) throw Object.assign(new Error(`Trabalhos inválidos: ${category}.`), { status: 400 });
    works[category] = entries.map(item => {
      const caption = String(item.caption || '').trim();
      const src = String(item.src || '');
      const type = item.type === 'video' ? 'video' : 'image';
      const poster = String(item.poster || '');
      const thumb = String(item.thumb || '');
      const url = String(item.url || '');
      if (url && !Object.values(instagram).includes(url) && url !== 'https://www.instagram.com/aroldobarbeirooficial/reel/Da8t6IGR1Lg/')
        throw Object.assign(new Error('Fonte externa da galeria inválida.'), { status: 400 });
      if (!caption || caption.length > 90 || !allowedPhoto(src, type, 'work') || (poster && !allowedPhoto(poster, 'image', 'support')) || (thumb && !allowedPhoto(thumb, 'image', 'support')))
        throw Object.assign(new Error(`Revise as fotografias reais de ${category}.`), { status: 400 });
      return { src, caption, type, poster: poster || null, thumb: thumb || null, url: url || null, published: item.published !== false, featured: item.featured === true };
    });
  }
  return { version: 2, intro, description, transformations, covers, works };
}
