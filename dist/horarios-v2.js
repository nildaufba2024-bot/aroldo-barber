(() => {
  const list = document.getElementById('weekly-hours-list');
  const names = ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
  const display = value => value ? value.replace(':','h') : '';
  fetch('/api/public/config',{cache:'no-store'}).then(response => {
    if (!response.ok) throw new Error('Horários indisponíveis');
    return response.json();
  }).then(config => {
    list.replaceChildren(...names.map((name,weekday) => {
      const row = document.createElement('div');
      const label = document.createElement('strong'); label.textContent = name;
      const value = document.createElement('span');
      const hours = (config.hours || []).find(item => item.weekday === weekday);
      value.textContent = hours?.opens && hours?.closes ? display(hours.opens) + ' às ' + display(hours.closes) : 'Fechado';
      row.append(label,value);
      return row;
    }));
  }).catch(() => { list.textContent = 'Horários temporariamente indisponíveis. Confirme com a equipe.'; });
})();
