(() => {
  // Link direto da ficha Barbearia Aroldo Barber no Google.
  // Para trocar o destino, edite somente esta constante.
  const GOOGLE_REVIEW_URL = 'https://search.google.com/local/writereview?placeid=ChIJ05Wkr-zwEQcRleLh29S1lPI';

  const homeActions = document.querySelector('.home-shell .actions');
  const link = document.createElement('a');
  link.className = 'google-review-fab';
  link.href = GOOGLE_REVIEW_URL;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', 'Avalie a Barbearia Aroldo Barber no Google. Sua opinião é importante! Abre em nova aba.');
  link.innerHTML = `
    <svg class="google-review-logo" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M21.35 11.1H12v3.8h5.35c-.23 1.22-.92 2.26-1.96 2.96v2.46h3.17c1.85-1.7 2.92-4.2 2.92-7.17 0-.7-.06-1.37-.13-2.05Z"/>
      <path fill="#34A853" d="M12 22c2.65 0 4.87-.88 6.56-2.38l-3.17-2.46c-.88.59-2.01.94-3.39.94-2.56 0-4.73-1.73-5.5-4.05H3.23v2.54C4.85 19.81 8.17 22 12 22Z"/>
      <path fill="#FBBC05" d="M6.5 14.05A6.02 6.02 0 0 1 6.2 12c0-.71.1-1.4.3-2.05V7.41H3.23A9.96 9.96 0 0 0 2 12c0 1.61.39 3.13 1.23 4.59l3.27-2.54Z"/>
      <path fill="#EA4335" d="M12 5.9c1.44 0 2.72.5 3.74 1.47l2.8-2.8C16.86 2.98 14.65 2 12 2 8.17 2 4.85 4.19 3.23 7.41L6.5 9.95C7.27 7.63 9.44 5.9 12 5.9Z"/>
    </svg>
    <span class="google-review-copy">
      <span class="google-review-stars" aria-hidden="true">★★★★★</span>
      <strong>AVALIE-NOS</strong>
      <span>Sua opinião é importante!</span>
    </span>`;

  if (homeActions) {
    link.classList.add('google-review-home');
    link.querySelector('.google-review-copy strong').innerHTML = '<span>AVALIE-NOS</span> NO GOOGLE';
    const logo = link.querySelector('.google-review-logo');
    const logoTile = document.createElement('span');
    logoTile.className = 'google-review-logo-tile';
    logo.replaceWith(logoTile);
    logoTile.append(logo);
    link.insertAdjacentHTML('afterbegin', '<span class="google-review-sparks" aria-hidden="true"><i></i><i></i><i></i></span><span class="google-review-sheen" aria-hidden="true"></span>');
    link.insertAdjacentHTML('beforeend', '<span class="google-review-arrow" aria-hidden="true"><svg class="google-review-chevron" viewBox="0 0 24 24" focusable="false"><path d="m8 3 9 9-9 9"/></svg></span>');
    homeActions.append(link);
    return;
  }

  document.body.append(link);

  const navs = [...document.querySelectorAll('.app-nav, .v2-dock, .app-bottom-nav')];
  const positionAboveNavigation = () => {
    const visibleTops = navs
      .filter(nav => {
        const style = getComputedStyle(nav);
        return style.display !== 'none' && style.visibility !== 'hidden' && nav.getBoundingClientRect().height > 0;
      })
      .map(nav => nav.getBoundingClientRect().top);
    const offset = visibleTops.length ? Math.max(0, window.innerHeight - Math.min(...visibleTops)) : 0;
    link.style.setProperty('--google-review-nav-offset', `${Math.ceil(offset)}px`);
  };
  positionAboveNavigation();
  window.addEventListener('resize', positionAboveNavigation, {passive:true});
  window.visualViewport?.addEventListener('resize', positionAboveNavigation, {passive:true});
  window.addEventListener('load', positionAboveNavigation, {once:true});
})();
