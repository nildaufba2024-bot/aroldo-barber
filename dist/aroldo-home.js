(() => {
  const status = document.getElementById('home-status');
  const statusCopy = document.getElementById('status-copy');
  const scheduleCopy = document.getElementById('schedule-copy');
  const scheduleSource = document.getElementById('schedule-source');
  const zone = 'America/Bahia';
  const cacheKey = 'aroldo-hours-last-valid-v1';
  const fallback = {
    hours: [
      {weekday:0,opens:'',closes:''},
      {weekday:1,opens:'08:00',closes:'19:00'},
      {weekday:2,opens:'08:00',closes:'19:00'},
      {weekday:3,opens:'08:00',closes:'19:00'},
      {weekday:4,opens:'08:00',closes:'19:00'},
      {weekday:5,opens:'08:00',closes:'19:00'},
      {weekday:6,opens:'08:00',closes:'17:00'}
    ], specialHours: [], daysOff: [], manualStatus: 'auto'
  };
  const shortTime = value => value ? value.replace(':', 'h') : '';
  const minutesOf = value => /^\d{2}:\d{2}$/.test(value || '') ? Number(value.slice(0,2)) * 60 + Number(value.slice(3,5)) : null;
  const dateParts = date => {
    const parts = new Intl.DateTimeFormat('en-CA', {timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
    const value = key => parts.find(part => part.type === key)?.value || '';
    const day = `${value('year')}-${value('month')}-${value('day')}`;
    return {day,weekday:new Date(`${day}T12:00:00Z`).getUTCDay(),minute:Number(value('hour')) * 60 + Number(value('minute'))};
  };
  const validConfig = config => Array.isArray(config?.hours) && config.hours.length === 7 && config.hours.every(row => Number.isInteger(row.weekday) && row.weekday >= 0 && row.weekday <= 6 && (!row.opens || minutesOf(row.opens) !== null) && (!row.closes || minutesOf(row.closes) !== null));
  const ruleFor = (config, day, weekday) => (config.specialHours || []).find(rule => rule.day === day) || (config.hours || []).find(rule => rule.weekday === weekday);
  const isOff = (config, day, rule) => (config.daysOff || []).includes(day) || !rule?.opens || !rule?.closes;
  const nextOpening = (config, today, minute) => {
    const base = new Date(`${today}T12:00:00Z`);
    for (let offset = 0; offset <= 7; offset += 1) {
      const date = new Date(base);
      date.setUTCDate(date.getUTCDate() + offset);
      const day = date.toISOString().slice(0,10);
      const weekday = date.getUTCDay();
      const rule = ruleFor(config, day, weekday);
      const opens = minutesOf(rule?.opens);
      if (isOff(config, day, rule) || opens === null || (offset === 0 && opens <= minute)) continue;
      const label = offset === 0 ? 'hoje' : offset === 1 ? 'amanhã' : `na ${new Intl.DateTimeFormat('pt-BR',{weekday:'long',timeZone:'UTC'}).format(date)}`;
      return {label,time:rule.opens};
    }
    return null;
  };
  function renderSchedule(prefix, value = '') {
    scheduleCopy.replaceChildren(document.createTextNode(prefix));
    if (value) {
      const time = document.createElement('strong');
      time.className = 'schedule-time';
      time.textContent = value;
      scheduleCopy.append(time);
    }
  }
  function showState(config, now, isReference) {
    const local = dateParts(now);
    const rule = ruleFor(config, local.day, local.weekday);
    const openAt = minutesOf(rule?.opens);
    const closeAt = minutesOf(rule?.closes);
    const next = nextOpening(config, local.day, local.minute);
    scheduleSource.hidden = !isReference;
    const state = (tone, label, prefix, value = '') => {
      status.dataset.tone = tone;
      statusCopy.textContent = label;
      renderSchedule(prefix, value);
    };

    if (config.manualStatus === 'open') {
      state('open','ABERTO AGORA','Atendimento aberto temporariamente');
      return;
    }
    if (config.manualStatus === 'closed') {
      const value = next ? `${next.label}, ${shortTime(next.time)}` : '';
      state('closed','FECHADO AGORA','Fechamento temporário',value);
      return;
    }

    if (!isOff(config,local.day,rule) && rule?.breakStart && rule?.breakEnd) {
      const pauseStart = minutesOf(rule.breakStart);
      const pauseEnd = minutesOf(rule.breakEnd);
      if (pauseStart !== null && pauseEnd !== null && local.minute >= pauseStart && local.minute < pauseEnd) {
        state('closed','FECHADO AGORA','Retorno às',shortTime(rule.breakEnd));
        return;
      }
    }

    if (!isOff(config,local.day,rule) && openAt !== null && closeAt !== null && local.minute < openAt) {
      const wait = openAt - local.minute;
      if (wait <= 30) state('opening','ABRINDO EM BREVE','Abrimos em',`${wait} min · ${shortTime(rule.opens)}`);
      else state('closed','FECHADO AGORA','Abrimos às',shortTime(rule.opens));
      return;
    }

    if (!isOff(config,local.day,rule) && openAt !== null && closeAt !== null && local.minute >= openAt && local.minute < closeAt) {
      const remaining = closeAt - local.minute;
      if (remaining <= 30) state('closing','FECHANDO EM BREVE','Fechamos em',`${remaining} min · ${shortTime(rule.closes)}`);
      else state('open','ABERTO AGORA','Estamos abertos até',shortTime(rule.closes));
      return;
    }

    const value = next ? `${next.label}, ${shortTime(next.time)}` : '';
    state('closed','FECHADO AGORA','Próxima abertura',value);
  }
  function savedConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      return validConfig(saved) ? saved : null;
    } catch { return null; }
  }
  async function refreshHours() {
    try {
      const response = await fetch('/api/public/config', {cache:'no-store'});
      if (!response.ok) throw new Error('Horários indisponíveis');
      const config = await response.json();
      if (!validConfig(config)) throw new Error('Configuração de horários inválida');
      const reference = response.headers.get('X-Aroldo-Offline') === '1';
      if (!reference) {
        try { localStorage.setItem(cacheKey,JSON.stringify(config)); } catch {}
      }
      showState(config,reference ? new Date() : (config.serverNow ? new Date(config.serverNow) : new Date()),reference);
    } catch {
      const config = savedConfig() || fallback;
      showState(config,new Date(),true);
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
    let refreshingForWorkerUpdate = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshingForWorkerUpdate) return;
      refreshingForWorkerUpdate = true;
      location.reload();
    });
    window.addEventListener('load', async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
        await registration.update();
      } catch {}
    });
  }
})();
