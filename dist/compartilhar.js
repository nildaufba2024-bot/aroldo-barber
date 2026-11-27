(() => {
  const target = new URL('/catalogo.html', location.origin).href;
  const feedback = document.getElementById('share-feedback');
  const message = 'Conheça o catálogo da Aroldo Barber: ' + target;
  const localOnly = ['localhost','127.0.0.1'].includes(location.hostname);
  document.getElementById('qr-target').textContent = target;
  const whatsapp = document.getElementById('whatsapp-share');
  if (localOnly) {
    whatsapp.setAttribute('aria-disabled','true');
    whatsapp.addEventListener('click', event => { event.preventDefault(); feedback.textContent = 'O link local não pode ser enviado a outras pessoas. Aguarde a publicação autorizada.'; });
  } else whatsapp.href = 'https://wa.me/?text=' + encodeURIComponent(message);
  document.getElementById('copy-link').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(target); feedback.textContent = localOnly ? 'Link local copiado apenas para teste neste dispositivo.' : 'Link copiado.'; }
    catch { feedback.textContent = 'Seu navegador não permitiu copiar. Selecione o endereço abaixo do QR.'; }
  });
  document.getElementById('native-share').addEventListener('click', async () => {
    if (localOnly) { feedback.textContent = 'O compartilhamento público ficará disponível após publicação autorizada.'; return; }
    if (!navigator.share) { feedback.textContent = 'Compartilhamento nativo indisponível neste navegador.'; return; }
    try { await navigator.share({title:'Aroldo Barber · Catálogo', text:'Conheça o catálogo de estilos e serviços.', url:target}); }
    catch { /* cancelamento do usuário */ }
  });
  if (window.QRCode?.toString) {
    window.QRCode.toString(target,{type:'svg',width:240,margin:3,color:{dark:'#080909',light:'#ffffff'},errorCorrectionLevel:'H'})
      .then(svg => { document.getElementById('qr-preview').innerHTML = svg; })
      .catch(() => { document.getElementById('qr-preview').textContent = 'QR indisponível'; });
  } else document.getElementById('qr-preview').textContent = 'QR indisponível';
})();
