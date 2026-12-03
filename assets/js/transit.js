/* Автобусы и троллейбус у центра. Сверено с «Виртуальным табло» Минсктранса; меняются маршруты — правьте здесь и дату CHECKED.
   Площадки названы буквами А–Г нами, на столбах этих букв нет. */
(function () {
  const A = (window.AVIA = window.AVIA || {});
  const CHECKED = '3 декабря 2026';
  const TABLO = 'https://minsktrans.by/lookout_yard/Home/Index/minsk#/routes/';
  // p — точка на схеме, t — где подписать номера; go — что отсюда уезжает и куда
  const STOPS = [
    { id: 'А', p: [-2, -23], t: [16, -18, 'start'], where: 'ул. Николы Теслы, на стороне центра', go: [['100', 'к Минску-Южному'], ['172', 'к ДС «Серова»']], walk: '2 мин до входа с улицы у Chronokey', from: 'entry1', live: 'bus/100/stops/3115800/0' },
    { id: 'Б', p: [-121, -22], t: [-139, -17, 'end'], where: 'проспект Мира, напротив центра', go: [['73', 'к ДС «Серова»']], walk: '3–4 мин до главного входа, переход под проспектом', from: 'entry3', live: 'bus/73/stops/3118089/1' },
    { id: 'В', p: [-133, -127], t: [-143, -146, 'middle'], where: 'ул. Николы Теслы, за проспектом', go: [['53', 'к Ландера'], ['73', 'к Лебяжьему'], ['100', 'к ДС «Славинского»'], ['82', 'к Корженевского']], walk: '4 мин до главного входа, подземный переход', from: 'entry3', live: 'bus/73/stops/3115846/0' },
    { id: 'Г', p: [-21, -145], t: [-3, -140, 'start'], where: 'проспект Мира, за ул. Николы Теслы', go: [['53', 'к ДС «Дружная»'], ['172', 'к Воронянского'], ['82', 'к ДС «Серебрянка»']], walk: '3–4 мин до главного входа, подземный переход', from: 'entry3', live: 'bus/53/stops/3143946/1' },
  ];
  // у каждого конца маршрута: откуда едут, что по пути, с какой площадки уезжать обратно туда же
  const ROUTES = [
    { n: '53', ends: [['ДС «Дружная»', 'вокзал, Ковальская Слобода', 'Г'], ['Ландера', 'Курасовщина, Слуцкий Гостинец, Неморшанский сад', 'В']] },
    { n: '73', ends: [['Лебяжий', 'Веснянка, Комсомольское озеро, Юбилейная, Академия управления', 'В'], ['ДС «Серова»', 'Неморшанский сад, Лейтенанта Кижеватова', 'Б']] },
    { n: '100', ends: [['ДС «Славинского»', 'Московская, площадь Победы, Октябрьская, площадь Независимости', 'В'], ['Минск-Южный', 'железнодорожная станция', 'А']] },
    { n: '172', week: 1, ends: [['Воронянского', 'Левкова, Ковальская Слобода', 'Г'], ['ДС «Серова»', 'Неморшанский сад, Жореса Алфёрова', 'А']] },
    { n: '82', tr: 1, week: 1, ends: [['ДС «Серебрянка»', 'проспект Рокоссовского, Маяковского', 'Г'], ['Корженевского', 'Казинца, Старый аэропорт', 'В']] },
  ];
  A.BUS = { STOPS, ROUTES };
  const num = (n, tag = 'span') => { const r = ROUTES.find((x) => x.n === n); return `<${tag} class="bus-n${r.tr ? ' is-tr' : ''}">${n}</${tag}>`; };
  const P = (id) => `<b class="bus-p">${id}</b>`;

  function scheme() {
    const S = A.BUS_SCHEME; if (!S) return '';
    const metro = [[-78, 2], [-121, -60], [-25, -116], [-83, -139], [-173, 128]].map(([x, y]) => `<g transform="translate(${x} ${y})"><rect x="-7" y="-7" width="14" height="14" rx="3" class="bs-m"/><text y="4" class="bs-mt">М</text></g>`).join('');
    const doors = [[-77, 67, 'Главный вход', -66, 71, 'start'], [52, 40, 'Вход', 46, 56, 'end'], [-128, 130, '', 0, 0, '']].map(([x, y, n, tx, ty, a]) => `<circle cx="${x}" cy="${y}" r="4.5" class="bs-d"/>${n ? `<text x="${tx}" y="${ty}" text-anchor="${a}" class="bs-dt">${n}</text>` : ''}`).join('');
    const stops = STOPS.map((s) => `<g class="bs-s" data-p="${s.id}"><circle cx="${s.p[0]}" cy="${s.p[1]}" r="12"/><text x="${s.p[0]}" y="${s.p[1] + 5}" class="bs-l">${s.id}</text><text x="${s.t[0]}" y="${s.t[1]}" text-anchor="${s.t[2]}" class="bs-n">${s.go.map((g) => `<tspan data-n="${g[0]}">${g[0]}</tspan>`).join(' · ')}</text></g>`).join('');
    return `<svg class="bus-scheme" viewBox="${S.box.join(' ')}" role="img" aria-label="Схема: четыре площадки остановки вокруг перекрёстка проспекта Мира и улицы Николы Теслы, рядом с Avia Mall">
      <path d="${S.house}" class="bs-h"/><path d="${S.road}" class="bs-r"/><path d="${S.park}" class="bs-k"/><path d="${S.mall}" class="bs-c"/><path d="${S.under}" class="bs-u"/>
      <text transform="translate(100 13) rotate(26)" class="bs-st">Николы Теслы</text><text transform="translate(-150 66) rotate(-52)" class="bs-st">проспект Мира</text>
      <text x="0" y="92" class="bs-name">AVIA MALL</text>${metro}${doors}${stops}</svg>`;
  }

  document.querySelectorAll('[data-bus-mini]').forEach((el) => {
    el.innerHTML = `<div><h3><span class="lvl is-ink" aria-hidden="true">${A.ICON.bus}</span>На автобусе и троллейбусе</h3><p>Остановка <b>«Станция метро „Аэродромная“»</b>, от неё до входа 2–4 минуты.</p></div>
      <div class="bus-nums" aria-label="Маршруты">${ROUTES.map((r) => num(r.n)).join('')}</div><a class="btn btn-line" href="visit.html#bus">Откуда едут и где выходить</a>`;
  });

  document.querySelectorAll('[data-bus]').forEach((el) => {
    el.innerHTML = `<h3><span class="lvl is-ink" aria-hidden="true">${A.ICON.bus}</span>На автобусе и троллейбусе</h3>
      <p>Выходите на остановке <b>«Станция метро „Аэродромная“»</b>. Она стоит у перекрёстка рядом с центром, площадок четыре. Нажмите на свой маршрут — покажем, где выйти и откуда ехать обратно.</p>
      <div class="bus-grid"><ul class="bus-routes">${ROUTES.map((r, i) => `<li><button type="button" aria-expanded="false" aria-controls="bus-${r.n}" data-i="${i}">${num(r.n)}<span class="bus-ends"><b>${r.ends.map((e) => e[0]).join(' — ')}</b><small>${r.tr ? 'троллейбус' : 'автобус'}, ${r.week ? 'только по будням' : 'ежедневно'}</small></span><i aria-hidden="true"></i></button>
        <div class="bus-way" id="bus-${r.n}" hidden>${r.ends.map((e, k) => `<p><b>${e[0]}</b><small>${e[1]}</small><span>Сюда: выйти на ${P(r.ends[1 - k][2])}</span><span>Обратно: сесть на ${P(e[2])}</span></p>`).join('')}</div></li>`).join('')}</ul>
      <div class="bus-map">${scheme()}<p class="bus-legend"><span><i class="k-u"></i>подземный переход</span><span><i class="k-d"></i>вход в центр</span></p></div></div>
      <ul class="bus-stops">${STOPS.map((s) => `<li data-p="${s.id}">${P(s.id)}<div><b>${s.where}</b><span>${s.go.map((g) => `<span class="bus-go">${num(g[0])} ${g[1]}</span>`).join('')}</span><small>${s.walk}</small></div><a href="${TABLO}${s.live}" target="_blank" rel="noopener">Когда приедет<span class="sr-only">: площадка ${s.id}, табло Минсктранса</span> ${A.ICON.out}</a></li>`).join('')}</ul>
      <p class="note">Буквы площадок наши, на столбах их нет. Маршруты сверены с табло Минсктранса ${CHECKED} года. Время пешком посчитано по длине дорожек. Схема: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>.</p>`;
    const pick = (i) => {
      const r = ROUTES[i];
      el.querySelectorAll('.bus-routes button').forEach((b, k) => { const on = k === i; b.setAttribute('aria-expanded', on); b.nextElementSibling.hidden = !on; });
      el.classList.toggle('is-picked', !!r);
      el.querySelectorAll('[data-p]').forEach((s) => s.classList.toggle('is-on', !!r && r.ends.some((e) => e[2] === s.dataset.p)));
      el.querySelectorAll('[data-n]').forEach((t) => t.classList.toggle('is-on', !!r && t.dataset.n === r.n));
    };
    el.addEventListener('click', (e) => { const b = e.target.closest('.bus-routes button'); if (b) pick(b.getAttribute('aria-expanded') === 'true' ? -1 : +b.dataset.i); });
  });
})();
