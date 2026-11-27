(() => {
  const safe = src => src && !src.includes('..') && /^\/(?:assets|media\/public)\/[a-z0-9/_\-.]+\.(?:jpg|jpeg|png|webp|mp4|webm)$/i.test(src) ? src : '';
  fetch('/api/public/content', {cache:'no-store'}).then(response => {
    if (!response.ok) throw new Error('Conteúdo indisponível.');
    if (response.headers.get('X-Aroldo-Offline') === '1') {
      const ribbon = document.querySelector('.preview-note, .v2-preview-banner');
      if (ribbon) ribbon.textContent += ' · CONTEÚDO SALVO OFFLINE';
    }
    return response.json();
  }).then(({business,prosthesis}) => {
    const phone = String(business.whatsapp || '').replace(/\D/g,'');
    window.AROLDO_WHATSAPP = phone;
    if (phone) document.querySelectorAll('a[href^="https://wa.me/"]').forEach(anchor => { const current = new URL(anchor.href); anchor.href = 'https://wa.me/' + phone + current.search; });
    if (/^https:\/\/www\.instagram\.com\//.test(business.instagram || '')) document.querySelectorAll('a[href^="https://www.instagram.com/aroldobarbeirooficial/"]').forEach(anchor => { anchor.href = business.instagram; });
    const home = document.querySelector('.home-hero');
    if (home) {
      if (business.headline) {
        const heading = home.querySelector('h1');
        const parts = business.headline.split(/\.\s+/);
        heading.replaceChildren(document.createTextNode((parts[0] || '') + (parts.length > 1 ? '.' : '')), document.createElement('br'));
        const emphasis = document.createElement('em'); emphasis.textContent = parts.slice(1).join('. ') || '';
        heading.append(emphasis);
      }
      if (business.intro) home.querySelector('.hero-intro').textContent = business.intro;
      const video = document.querySelector('#video-dialog video');
      if (video && safe(business.video)) { video.querySelector('source').src = business.video; if (safe(business.videoPoster)) video.poster = business.videoPoster; video.load(); }
      const cover = document.querySelector('.video-photo img'); if (cover && safe(business.videoPoster)) cover.src = business.videoPoster;
    }
    if (document.body.dataset.page === 'local') {
      const copy = document.querySelector('.internal-hero > div');
      if (business.address) { const text = copy?.querySelectorAll('p')[2]; if (text) text.textContent = business.address; }
      if (/^https:\/\//.test(business.mapUrl || '')) {
        const action = copy?.querySelector('a.button'); if (action) { action.href = business.mapUrl; action.textContent = 'Abrir mapa ↗'; }
      }
    }
    if (document.body.dataset.page === 'protese') {
      const hero = document.querySelector('.internal-hero');
      if (hero) {
        const heading = hero.querySelector('h1'); if (heading && prosthesis.title) heading.textContent = prosthesis.title;
        const copy = hero.querySelector('div > p:not(.eyebrow)'); if (copy && prosthesis.description) copy.textContent = prosthesis.description;
        const photo = hero.querySelector('img'); if (photo && safe(prosthesis.image)) photo.src = prosthesis.image;
      }
      const video = document.querySelector('.internal-video video');
      if (video && safe(prosthesis.video)) { video.querySelector('source').src = prosthesis.video; if (safe(prosthesis.poster)) video.poster = prosthesis.poster; video.load(); }
      const transformations = prosthesis.transformations || [];
      if (transformations.length) {
        const section = document.createElement('section'); section.className = 'transformation-gallery';
        const title = document.createElement('h2'); title.textContent = 'Antes e depois'; section.append(title);
        const grid = document.createElement('div'); grid.className = 'transformation-grid';
        for (const item of transformations) {
          if (!safe(item.before) || !safe(item.after)) continue;
          const card = document.createElement('figure');
          for (const [label,src] of [['Antes',item.before],['Depois',item.after]]) { const wrap = document.createElement('div'); const image = document.createElement('img'); image.src=src; image.alt=label+' — '+(item.caption||'Prótese capilar'); image.loading='lazy'; const caption=document.createElement('small');caption.textContent=label;wrap.append(image,caption);card.append(wrap); }
          if(item.caption){const caption=document.createElement('figcaption');caption.textContent=item.caption;card.append(caption)}grid.append(card);
        }
        section.append(grid); document.querySelector('.internal-video')?.after(section);
      }
    }
  }).catch(() => {});
})();
