(() => {
  const status = document.getElementById('home-status');
  const schedule = document.getElementById('schedule-copy');
  const zone = 'America/Bahia';
  const shortTime = value => value ? value.replace(':', 'h') : '';
  async function refreshHours() {
    status.dataset.tone = 'unavailable';
    try {
      const response = await fetch('/api/public/config', {cache:'no-store'});
      if (!response.ok) throw new Error('Horários indisponíveis');
      if (response.headers.get('X-Aroldo-Offline') === '1') {
        status.textContent = 'HORÁRIO SALVO OFFLINE';
        schedule.textContent = 'Confirme o funcionamento atual com a equipe';
        return;
      }
      const config = await response.json();
      const now = config.serverNow ? new Date(config.serverNow) : new Date();
      const parts = new Intl.DateTimeFormat('en-CA', {timeZone:zone, year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
      const part = key => parts.find(item => item.type === key)?.value || '';
      const day = `${part('year')}-${part('month')}-${part('day')}`;
      const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
      const rule = (config.specialHours || []).find(item => item.day === day) || (config.hours || []).find(item => item.weekday === weekday);
      const off = (config.daysOff || []).includes(day) || !rule?.opens || !rule?.closes;
      const time = `${part('hour')}:${part('minute')}`;
      const breakTime = rule?.breakStart && rule?.breakEnd && time >= rule.breakStart && time < rule.breakEnd;
      const open = config.manualStatus === 'open' || (config.manualStatus !== 'closed' && !off && time >= rule.opens && time < rule.closes && !breakTime);
      status.dataset.tone = open ? 'open' : 'closed';
      status.textContent = open ? 'ABERTO AGORA' : 'FECHADO AGORA';
      schedule.replaceChildren();
      if (config.manualStatus === 'closed') schedule.textContent = 'Fechamento temporário';
      else if (config.manualStatus === 'open') schedule.textContent = 'Aberto temporariamente';
      else if (off) schedule.textContent = 'Sem expediente hoje';
      else {
        const label = document.createElement('span');
        const time = document.createElement('strong');
        label.textContent = open ? 'Atendimento até ' : 'Expediente ';
        time.className = 'schedule-time';
        time.textContent = open ? shortTime(rule.closes) : `${shortTime(rule.opens)}–${shortTime(rule.closes)}`;
        schedule.append(label, time);
      }
    } catch {
      status.dataset.tone = 'unavailable';
      status.textContent = 'HORÁRIO INDISPONÍVEL';
      schedule.textContent = 'Não foi possível consultar o expediente';
    }
  }
  const more = document.getElementById('more-dialog');
  document.getElementById('more-open').addEventListener('click', () => more.showModal());
  document.getElementById('more-close').addEventListener('click', () => more.close());
  more.addEventListener('click', event => { if (event.target === more) more.close(); });
  const video = document.getElementById('video-dialog');
  document.getElementById('video-open').addEventListener('click', () => video.showModal());
  document.getElementById('video-close').addEventListener('click', () => { video.querySelector('video').pause(); video.close(); });
  video.addEventListener('click', event => { if (event.target === video) { video.querySelector('video').pause(); video.close(); } });
  refreshHours();
  setInterval(() => { if (!document.hidden) refreshHours(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshHours(); });
  window.addEventListener('online', refreshHours);
  window.addEventListener('offline', refreshHours);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
})();
