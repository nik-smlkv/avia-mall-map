/* Avia Mall — общие компоненты: шапка, подвал, поиск, табло, посадочный талон */
(function () {
  const A = (window.AVIA = window.AVIA || {});
  const root = document.documentElement.dataset.root || '';

  A.CATS = {
    fashion: 'Одежда', shoes: 'Обувь', accessories: 'Аксессуары', jewelry: 'Украшения', beauty: 'Красота',
    health: 'Здоровье', groceries: 'Продукты', electronics: 'Техника и связь', home: 'Товары для дома', pets: 'Зоотовары',
    other: 'Другие места', food: 'Кафе и напитки', services: 'Услуги',
  };
  // Верхний уровень — как в каталоге avia-mall.by, внутри «Магазинов» — категории прежнего варианта сайта
  A.CAT_GROUPS = [
    ['shops', 'Магазины', ['fashion', 'shoes', 'accessories', 'jewelry', 'beauty', 'health', 'groceries', 'electronics', 'home', 'pets', 'other']],
    ['food', 'Кафе и рестораны', ['food']],
    ['services', 'Услуги и сервисы', ['services']],
  ];
  A.CAT_WORDS = { beauty: 'косметика парфюмерия духи', health: 'аптека оптика лекарства очки', accessories: 'сумки ремни рюкзаки', jewelry: 'ювелирный золото кольца', pets: 'для животных зоомагазин ветаптека', services: 'банк обмен валют касса страховка турагентство ремонт', food: 'кофе кафе ресторан', other: 'подарки цветы', electronics: 'телефон мобильная связь', home: 'для дома', groceries: 'еда продукты' };
  A.groupOf = (cat) => A.CAT_GROUPS.find((g) => g[2].includes(cat)) || A.CAT_GROUPS[0];
  A.inCat = (it, v) => v === 'all' || it.cat === v || (v === 'shops' && A.CAT_GROUPS[0][2].includes(it.cat));
  // Выбор категории в два шага: раздел, затем категория внутри него. Один и тот же на главной, в каталоге и на карте
  A.catBar = function (el, { items = A.items, color, count = true, short = false, onChange }) {
    let value = 'all';
    const num = (v) => items.filter((i) => A.inCat(i, v)).length;
    const n = (v) => (count ? ` <small>${num(v)}</small>` : '');
    el.classList.add('cats');
    const draw = () => {
      const group = value === 'all' ? null : value === 'shops' ? A.CAT_GROUPS[0] : A.groupOf(value);
      const subs = group && group[2].length > 1 ? group[2].filter((c) => num(c)) : [];
      el.innerHTML = `<div class="cats-top" role="group" aria-label="Раздел">${[['all', 'Все'], ...A.CAT_GROUPS].map(([k, l]) =>
        `<button type="button" data-cat="${k}" aria-pressed="${k === (group ? group[0] : 'all')}">${short ? l.split(' ')[0] : l}${n(k)}</button>`).join('')}</div>` +
        (subs.length ? `<div class="cats-sub" role="group" aria-label="Категория">${subs.map((c) =>
          `<button type="button" class="chip" data-cat="${c}" data-sub aria-pressed="${c === value}"${color ? ` style="--c:${color(c)}"` : ''}>${A.CATS[c]}${n(c)}</button>`).join('')}</div>` : '');
      reveal();
    };
    const reveal = () => { const on = el.querySelector('.cats-sub [aria-pressed="true"]'); if (on) on.parentElement.scrollLeft = on.offsetLeft - on.parentElement.offsetLeft - 40; };
    const set = (v, quiet) => {
      if (v !== 'all' && v !== 'shops' && !A.CATS[v]) return;
      const top = el.querySelector('.cats-sub')?.scrollLeft || 0;
      value = v; draw();
      const sub = el.querySelector('.cats-sub'); if (sub && !sub.querySelector('[aria-pressed="true"]')) sub.scrollLeft = top;
      if (!quiet) onChange(value);
    };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      const v = b.dataset.cat, sub = 'sub' in b.dataset;
      set(sub && v === value ? 'shops' : v);                          // повторное нажатие снимает категорию
      el.querySelector(sub ? `[data-sub][data-cat="${v}"]` : `.cats-top [data-cat="${v}"]`)?.focus({ preventScroll: true });
    });
    draw();
    return { set, reveal, get value() { return value; } };
  };

  const I = (A.ICON = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M9 7h8v8"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    deal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18"/><circle cx="7.5" cy="7.5" r="2.6"/><circle cx="16.5" cy="16.5" r="2.6"/></svg>',
    bus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="13" rx="2.5"/><path d="M4 11h16M7 17v3M17 17v3M8 14h.01M16 14h.01"/></svg>',
    metro: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 18 8.2 6h1.6L12 12.4 14.2 6h1.6L20 18h-2.6l-2.6-7.6L12.9 16h-1.8l-1.9-5.6L6.6 18H4Z"/></svg>',
    parking: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4h6a5 5 0 0 1 0 10h-3v6H7V4Zm3 3v4h3a2 2 0 0 0 0-4h-3Z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/></svg>',
    wc: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="7" cy="4.5" r="2"/><circle cx="17" cy="4.5" r="2"/><path d="M5 8h4l1 7H8.5v6h-3v-6H4l1-7Zm10 0h4l2.5 8H19v5h-4v-5h-2.5L15 8Z"/></svg>',
    access: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="4.5" r="1.8" fill="currentColor"/><path d="M11 8v6h6l2 5M11 11h5"/><path d="M8 11.5a5 5 0 1 0 6.5 6.5"/></svg>',
    baby: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="4.5" r="1.8" fill="currentColor"/><path d="M9 8v7l-3 5M9 11l5 2M13 18h7M15 15h4"/></svg>',
    lift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M12 3v18M7.5 10l1.5-2 1.5 2M13.5 14l1.5 2 1.5-2"/></svg>',
    esc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 19h4l9-11h5"/><circle cx="10" cy="6" r="1.6" fill="currentColor"/><path d="M10 9v4"/></svg>',
    trav: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="5" r="1.8" fill="currentColor"/><path d="M12 8v6M8 11h8"/><rect x="3" y="16" width="18" height="4" rx="2"/></svg>',
    exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h9"/></svg>',
    route: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="18" r="2.4"/><circle cx="18" cy="6" r="2.4"/><path d="M8.4 18H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.6"/></svg>',
    door: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H5v16h5M9 12h11M16 8l4 4-4 4"/></svg>',
    stair: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h5v-5h5v-5h5V5h3"/></svg>',
    plane: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22.500 12c0-.9-1.600-1.700-3.400-1.700h-4.300L9.600 2H7.400l2.500 8.300H5.700L3.900 7.800H2.200L3.300 12l-1.100 4.200h1.700l1.800-2.500h4.200L7.400 22h2.200l5.200-8.300h4.300c1.800 0 3.400-.8 3.400-1.700Z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2.6v14H6zM19 5v14L9.5 12z"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.4 5H18v14h-2.6zM5 5v14l9.500-7z"/></svg>',
    again: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12a7 7 0 1 0 2.200-5.100M5 4v4h4"/></svg>',
    swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4v15M4 15l4 4 4-4M16 20V5M12 9l4-4 4 4"/></svg>',
    go: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5M6 11l6-6 6 6"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 20v-7a4 4 0 0 0-4-4H5M10 4 5 9l5 5"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20v-7a4 4 0 0 1 4-4h9M14 4l5 5-5 5"/></svg>',
    end: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s6.5-6 6.5-11A6.5 6.5 0 0 0 5.500 10c0 5 6.500 11 6.500 11Z"/><circle cx="12" cy="10" r="2.200"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    pano: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="12" rx="9" ry="4"/><path d="M12 3v18" stroke-dasharray="2 3"/></svg>',
    here: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2v3.500M12 18.500V22M2 12h3.500M18.500 12H22"/></svg>',
    car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 16V12l2-5h12l2 5v4H4Z"/><circle cx="7.5" cy="16.5" r="1.8" fill="currentColor"/><circle cx="16.5" cy="16.5" r="1.8" fill="currentColor"/></svg>',
  });

  const NAV = [
    ['map', 'map.html', 'Карта'],
    ['shops', 'shops.html', 'Магазины'],
    ['visit', 'visit.html', 'Посетителям'],
    ['offers', 'offers.html', 'Акции и новости'],
    ['business', 'business.html', 'Бизнесу'],
  ];

  // ── Время в Минске ──
  A.minskNow = function () {
    const parts = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Minsk', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    const h = +parts.find((p) => p.type === 'hour').value;
    const m = +parts.find((p) => p.type === 'minute').value;
    return { h, m, mins: h * 60 + m, text: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` };
  };
  // Часы центра и гипермаркета разные, поэтому в шапке стоят оба графика
  A.HOURS = [['ТЦ', 'Торговый центр', '10:00–22:00'], ['Green', 'Гипермаркет Green', '08:00–23:00']];
  const hoursHTML = () => A.HOURS.map(([short, full, h]) => {
    const on = A.openState(h);
    return `<span class="${on ? 'is-open' : ''}"><i aria-hidden="true"></i><b title="${full}">${short}</b><em>${h}</em><span class="sr-only">${on ? 'сейчас открыто' : 'сейчас закрыто'}</span></span>`;
  }).join('');

  function header() {
    const page = document.body.dataset.page;
    const el = document.querySelector('[data-site-header]');
    if (!el) return;
    const links = NAV.map(([id, href, label]) => `<a href="${root}${href}"${id === page ? ' aria-current="page"' : ''}>${label}</a>`).join('');
    el.className = 'top';
    el.innerHTML = `
      <a class="skip" href="#main">К содержанию</a>
      <div class="wrap top-in">
        <a class="logo" href="${root}index.html" aria-label="Avia Mall — на главную"><img src="${root}assets/img/logo.png" alt="Avia Mall" width="140" height="32"></a>
        <nav class="nav" aria-label="Разделы">${links}</nav>
        <a class="top-hours" href="${root}visit.html#hours" aria-label="Время работы">${hoursHTML()}</a>
        <a class="btn btn-signal top-map" href="${root}map.html">${I.map}Карта центра</a>
        <button class="burger" aria-expanded="false" aria-controls="drawer" aria-label="Меню"><span></span><span></span><span></span></button>
      </div>
      <div class="drawer" id="drawer">
        ${NAV.map(([id, href, label]) => `<a class="dl" href="${root}${href}"${id === page ? ' aria-current="page"' : ''}>${label}${I.arrow.replace('<svg', '<svg width="22" height="22"')}</a>`).join('')}
        <div class="drawer-foot">
          <a href="https://www.instagram.com/theaviamall/" target="_blank" rel="noopener">Instagram @theaviamall</a>
          <a href="tel:7675">Справочная 7675</a>
          <span>Минск, ул. Братская, 18</span>
        </div>
      </div>`;
    const burger = el.querySelector('.burger');
    const drawer = el.querySelector('.drawer');
    burger.addEventListener('click', () => {
      const on = burger.getAttribute('aria-expanded') !== 'true';
      burger.setAttribute('aria-expanded', on);
      drawer.classList.toggle('is-open', on);
      document.body.style.overflow = on ? 'hidden' : '';
    });
    setInterval(() => { el.querySelector('.top-hours').innerHTML = hoursHTML(); }, 60000);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawer.classList.contains('is-open')) burger.click(); });
  }

  function footer() {
    const el = document.querySelector('[data-site-footer]');
    if (!el) return;
    el.className = 'foot';
    el.innerHTML = `
      <div class="wrap">
        <div class="foot-grid">
          <div>
            <img src="${root}assets/img/logo.png" alt="Avia Mall" width="150" height="34" style="height:30px;width:auto">
            <a class="foot-phone" href="tel:7675">7675</a>
            <p>Короткий номер справочной.<br>Минск, ул. Братская, 18, у метро «Аэродромная»</p>
          </div>
          <div>
            <h4>Время работы</h4>
            <ul><li>Торговый центр: 10:00–22:00</li><li>Гипермаркет Green: 08:00–23:00</li><li>Паркинг: круглосуточно</li></ul>
          </div>
          <div>
            <h4>Разделы</h4>
            <ul>${NAV.map(([, href, label]) => `<li><a href="${root}${href}">${label}</a></li>`).join('')}</ul>
          </div>
          <div>
            <h4>Связаться</h4>
            <ul>
              <li><a href="tel:+375173440380">+375 17 344-03-80</a></li>
              <li><a href="tel:+375339168168">Паркинг: +375 33 916-81-68</a></li>
              <li><a href="mailto:info@avia-mall.by">info@avia-mall.by</a></li>
              <li><a href="https://www.instagram.com/theaviamall/" target="_blank" rel="noopener">Instagram</a> · <a href="https://www.tiktok.com/@theaviamall" target="_blank" rel="noopener">TikTok</a></li>
            </ul>
          </div>
        </div>
        <div class="foot-legal">
          <span>ООО «Гранд Атриум Девелопмент», УНП 193544048</span>
          <span>Демоверсия редизайна. Данные о магазинах сверены 1 декабря 2026 года по официальным планам и сайтам операторов.</span>
        </div>
      </div>`;
  }

  // ── Поиск ──
  const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
  const norm = (s) => (s || '').toLowerCase().replace(/ё/g, 'е').replace(/[’'«»"&.,\-–—]/g, ' ').replace(/\s+/g, ' ').trim();
  const translit = (s) => s.replace(/[а-я]/g, (c) => TR[c] ?? c);
  A.searchIndex = function (item) {
    if (item._idx) return item._idx;
    const parts = [item.name, ...(item.aka || []), A.CATS[item.cat], A.CAT_WORDS[item.cat], item.about].map(norm);
    item._idx = { name: norm(item.name), names: [item.name, ...(item.aka || [])].map(norm), full: parts.join(' '), lat: translit(parts.join(' ')) };
    return item._idx;
  };
  A.search = function (q, list) {
    const items = list || A.items;
    const n = norm(q);
    if (!n) return [];
    const nl = translit(n);
    const scored = [];
    for (const it of items) {
      const ix = A.searchIndex(it);
      let s = 0;
      if (ix.names.some((x) => x.startsWith(n))) s = 100;
      else if (ix.names.some((x) => x.includes(n))) s = 80;
      else if (ix.lat.includes(nl) && translit(ix.names.join(' ')).includes(nl)) s = 70;
      else if (ix.full.includes(n)) s = 40;
      else if (ix.lat.includes(nl)) s = 30;
      if (s) scored.push([s, it]);
    }
    return scored.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name, 'ru')).map((x) => x[1]);
  };
  A.floorsOf = (it) => [...new Set(it.pos.map((p) => p[0]))];
  A.lvls = (it, cls = '') => A.floorsOf(it).map((f) => `<span class="lvl ${cls}" title="Этаж ${f}">${f}</span>`).join('');
  A.shortHours = (h) => { const m = (h || '').match(/(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})/); return m ? `${m[1]}–${m[2]}` : ''; };
  A.lower1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);                     // «Выход к метро, Green» → «выход к метро, Green»
  A.esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Комбобокс поиска: input + список
  A.finder = function (input, list, onPick) {
    let res = [];
    let active = -1;
    const render = () => {
      const q = input.value;
      res = A.search(q).slice(0, 8);
      // удобства: «туалет», «лифт», «паркинг» → слой на карте
      if (A.searchAmen && q.trim().length > 2) res = A.searchAmen(q).slice(0, 2).map((g) => ({ amen: g })).concat(res).slice(0, 8);
      if (A.isParkQuery && A.isParkQuery(q)) res = [{ amen: { label: 'Паркинг', floors: ['P'], href: 'map.html#floor=P' } }, ...res].slice(0, 8);
      active = res.length ? 0 : -1;
      if (!q.trim()) { list.hidden = true; input.setAttribute('aria-expanded', 'false'); return; }
      list.innerHTML = res.length
        ? res.map((it, i) => it.amen
          ? `<li role="option" id="${list.id}-${i}" aria-selected="${i === active}" data-i="${i}" class="is-amen"><span class="lvls">${it.amen.floors.map((f) => `<span class="lvl is-mute">${f}</span>`).join('')}</span><span class="nm">${it.amen.label}</span><span class="ct">Показать на карте</span></li>`
          : `<li role="option" id="${list.id}-${i}" aria-selected="${i === active}" data-i="${i}" data-id="${it.id}"><span class="lvls">${A.lvls(it)}</span><span class="nm">${A.esc(it.name)}</span><span class="ct">${A.CATS[it.cat] || ''}</span></li>`).join('')
        : `<li class="finder-empty" role="option" aria-disabled="true">Ничего не нашли. Попробуйте название бренда или «аптека», «обувь», «банк».</li>`;
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      input.setAttribute('aria-activedescendant', active >= 0 ? `${list.id}-${active}` : '');
    };
    const move = (d) => {
      if (!res.length) return;
      active = (active + d + res.length) % res.length;
      [...list.children].forEach((li, i) => li.setAttribute('aria-selected', i === active));
      input.setAttribute('aria-activedescendant', `${list.id}-${active}`);
      list.children[active].scrollIntoView({ block: 'nearest' });
    };
    const pick = (it) => {
      if (!it) return;
      if (it.amen) { location.href = it.amen.href ? root + it.amen.href : `${root}map.html#floor=${it.amen.floors[0]}&amen=${it.amen.group}`; return; }
      list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.value = it.name; onPick(it); };
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-expanded', 'false');
    list.setAttribute('role', 'listbox');
    input.addEventListener('input', render);
    input.addEventListener('focus', () => { if (input.value.trim()) render(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(res[active]); }
      else if (e.key === 'Escape') { list.hidden = true; input.setAttribute('aria-expanded', 'false'); }
    });
    list.addEventListener('mousedown', (e) => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pick(res[+li.dataset.i]); } });
    document.addEventListener('click', (e) => { if (!list.contains(e.target) && e.target !== input) list.hidden = true; });
  };

  // ── Перекидное табло ──
  const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ0123456789';
  A.flap = function (text, cls = '') {
    return `<span class="flap ${cls}" data-t="${A.esc(text)}" aria-label="${A.esc(text)}">${text.split(' ').map((w) => `<span class="fw" aria-hidden="true">${[...w].map((c) => `<span class="fc">${A.esc(c)}</span>`).join('')}</span>`).join('')}</span>`;
  };
  A.flipIn = function (scope, { stagger = 28, dur = 420 } = {}) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cells = [...scope.querySelectorAll('.fc')];
    const jobs = [];
    cells.forEach((cell, i) => {
      const target = cell.dataset.c ?? (cell.dataset.c = cell.innerHTML);
      if (target === '&nbsp;') return;
      const row = cell.closest('tr');
      const ri = row ? [...row.parentNode.children].indexOf(row) : 0;
      jobs.push({ cell, target, start: ri * stagger + (i % 14) * 18 });
    });
    if (!jobs.length) return;
    const t0 = performance.now();
    const end = Math.max(...jobs.map((j) => j.start)) + dur;
    const finish = () => jobs.forEach((j) => { j.cell.innerHTML = j.target; j.cell.classList.remove('is-flip'); });
    const timer = setTimeout(finish, end + 200); // страховка, если вкладка в фоне
    const step = (ts) => {
      const el = ts - t0;
      for (const j of jobs) {
        if (el >= j.start && el < j.start + dur) {
          j.cell.classList.add('is-flip');
          j.cell.textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0];
        } else if (el >= j.start + dur && j.cell.classList.contains('is-flip')) {
          j.cell.innerHTML = j.target; j.cell.classList.remove('is-flip');
        }
      }
      if (el < end) requestAnimationFrame(step);
      else { clearTimeout(timer); finish(); }
    };
    requestAnimationFrame(step);
  };
  // Открыто ли сейчас — только для простых ежедневных графиков, остальное не угадываем
  A.openState = function (hours) {
    const m = (hours || '').trim().match(/^(?:Ежедневно\s+)?(\d{2}):(\d{2})\s*[–-]\s*(\d{2}):(\d{2})$/);
    if (!m) return null;
    const now = A.minskNow().mins, a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
    return now >= a && now < b;
  };
  A.boardRows = function (items, href) {
    return items.map((it) => {
      const h = A.shortHours(it.hours);
      const st = A.openState(it.hours);
      const stCls = st === true ? ' is-on' : st === false ? ' is-off' : '';
      return `<tr class="row" data-id="${it.id}">
        <td class="c-name"><a href="${(href || A.shopHref)(it)}">${A.flap(it.name.toUpperCase())}</a></td>
        <td class="c-cat">${A.flap((A.CATS[it.cat] || '').toUpperCase(), 'is-cat')}</td>
        <td class="c-lvl"><span class="board-lvls">${A.lvls(it)}</span></td>
        <td class="c-time">${A.flap(h || '—', 'is-time' + stCls)}${st === true ? '<span class="sr-only">, сейчас открыто</span>' : st === false ? '<span class="sr-only">, сейчас закрыто</span>' : ''}</td>
        <td class="c-go"><span class="board-go">${I.arrow}</span></td>
      </tr>`;
    }).join('');
  };
  A.boardClicks = (body) => body.addEventListener('click', (e) => {           // нажимается вся строка, а не только название
    const tr = e.target.closest('tr[data-id]'); if (tr && !e.target.closest('a')) tr.querySelector('a').click();
  });
  A.boardClock = function (el) {
    const tick = () => { el.textContent = A.minskNow().text; };
    tick();
    setInterval(tick, 15000);
  };

  // ── Посадочный талон ──
  A.pass = function (it, floor, opt = {}) {
    const floors = A.floorsOf(it);
    const cur = floor ?? floors[0];
    const div = document.createElement('article');
    div.className = 'pass';
    div.setAttribute('aria-label', `Карточка: ${it.name}`);
    const val = (v, empty) => (v ? A.esc(v) : `<span class="empty-val">${empty}</span>`);
    const phone = it.phone ? `<a href="tel:${it.phone.replace(/[^\d+]/g, '').replace(/^(\+?\d+).*/, '$1')}">${A.esc(it.phone)}</a>` : '';
    div.innerHTML = `
      <div class="pass-main">
        <div class="pass-head">
          <div><div class="pass-cat">${A.CATS[it.cat] || ''}</div><h3>${A.esc(it.name)}</h3></div>
          ${opt.onClose ? `<button class="pass-close" type="button" aria-label="Закрыть карточку">${I.close}</button>` : ''}
        </div>
        ${it.about ? `<p class="pass-about">${A.esc(it.about)}</p>` : ''}
        ${dealHTML(it)}
      </div>
      <div class="pass-cut" aria-hidden="true"></div>
      <dl class="pass-stub">
        <div class="pass-floor"><dt>Этаж</dt><dd class="pass-floors">${floors.map((f) => `<button type="button" aria-pressed="${f === cur}" data-floor="${f}" aria-label="Этаж ${f}"><span class="lvl">${f}</span></button>`).join('')}</dd></div>
        <div><dt>Часы</dt><dd>${val(it.hours, 'Уточняйте в магазине')}</dd></div>
        <div><dt>Телефон</dt><dd>${phone || '<span class="empty-val">Через справочную 7675</span>'}</dd></div>
      </dl>
      ${opt.near && opt.near.length ? `<p class="pass-hint">${opt.near.map((a) => `<i title="${A.esc(a.label)}">${I[a.ico] || ''}</i>`).join('')}<span>На карте отмечены ближайшие ${listNear(opt.near)}.</span></p>` : ''}
      <div class="pass-actions">
        ${opt.onRoute ? `<button type="button" class="btn btn-signal" data-route="to">${I.route}Маршрут сюда</button><button type="button" class="btn btn-line" data-route="from">Отсюда</button>` : ''}
        ${opt.mapHref ? `<a class="btn btn-ink" href="${opt.mapHref(it, cur)}">${I.map}Показать на карте</a>` : ''}
        ${opt.mapHref ? `<a class="btn btn-line" data-to href="${A.routeHref(it, cur)}">${I.route}Маршрут</a>` : ''}
        <a class="btn btn-line" href="${A.shopHref(it)}">О магазине</a>
        ${opt.share ? `<button type="button" class="btn btn-line btn-copy" aria-label="Скопировать ссылку на это место">${I.link}<span>Ссылка</span></button>` : ''}
      </div>
      ${opt.onPick ? nearbyHTML(it, cur) : ''}
      ${floors.length > 1 ? '<p class="pass-note">Магазин есть на двух этажах — переключайте этаж в карточке.</p>' : ''}`;
    const copy = div.querySelector('.btn-copy');
    if (copy) copy.addEventListener('click', async () => {
      const f = +div.querySelector('.pass-floors [aria-pressed="true"]').dataset.floor;
      const url = new URL(A.mapHref(it, f), location.href).href;
      try { await navigator.clipboard.writeText(url); } catch { window.prompt('Ссылка на место', url); return; }
      copy.classList.add('is-done');
      copy.querySelector('span').textContent = 'Скопировано';
      setTimeout(() => { copy.classList.remove('is-done'); copy.querySelector('span').textContent = 'Ссылка'; }, 2000);
    });
    div.querySelectorAll('[data-route]').forEach((b) => b.addEventListener('click', () => opt.onRoute(b.dataset.route, +div.querySelector('.pass-floors [aria-pressed="true"]').dataset.floor)));
    div.querySelectorAll('[data-near]').forEach((b) => b.addEventListener('click', () => opt.onPick(b.dataset.near, +b.dataset.floor)));
    if (opt.onClose) div.querySelector('.pass-close').addEventListener('click', opt.onClose);
    div.querySelectorAll('.pass-floors button').forEach((b) => b.addEventListener('click', () => {
      div.querySelectorAll('.pass-floors button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      const map = div.querySelector('.pass-actions a.btn-ink');
      if (map && opt.mapHref) { map.href = opt.mapHref(it, +b.dataset.floor); div.querySelector('[data-to]').href = A.routeHref(it, +b.dataset.floor); }
      opt.onFloor && opt.onFloor(+b.dataset.floor);
    }));
    return div;
  };
  // ближайшая по сроку акция прямо в карточке, остальные — на странице магазина
  function dealHTML(it) {
    const d = A.offers(it.id).filter((j) => !A.isNews(j)); if (!d.length) return '';
    return `<a class="pass-deal" href="${d.length > 1 ? `${A.shopHref(it)}#offers` : `offers.html#${d[0].id}`}">${I.deal}<span><b>${A.esc(d[0].title)}</b><small>${A.esc(A.offerWhen(d[0]))}${d.length > 1 ? `, и ещё ${d.length - 1}` : ''}</small></span></a>`;
  }
  function listNear(near) {
    const w = { wc: 'туалет', lift: 'лифт', esc: 'эскалатор' };
    const words = near.map((a) => w[a.group]).filter(Boolean);
    return words.length > 1 ? `${words.slice(0, -1).join(', ')} и ${words[words.length - 1]}` : words[0] || 'удобства';
  }
  // Ближайшие места на том же этаже — по координатам на плане
  A.nearby = function (it, floor, n = 4) {
    const at = (o) => (o.geo && it.geo ? o.geo : o.pos);
    const me = at(it).find((p) => p[0] === floor);
    if (!me) return [];
    const out = [];
    for (const o of A.items) {
      if (o.id === it.id) continue;
      for (const p of at(o)) if (p[0] === floor) out.push({ item: o, floor, d: Math.hypot(p[1] - me[1], p[2] - me[2]) });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, n);
  };
  function nearbyHTML(it, floor) {
    const list = A.nearby(it, floor);
    if (!list.length) return '';
    return `<div class="pass-near"><h4>Рядом на этаже ${floor}</h4><div class="pass-near-list">${list.map((x) =>
      `<button type="button" data-near="${x.item.id}" data-floor="${x.floor}">${A.esc(x.item.name)}</button>`).join('')}</div></div>`;
  }
  A.shopHref = (it) => `${root}shop.html?id=${encodeURIComponent(it.id)}`;
  A.routeHref = (it, f) => `${root}map.html#to=${encodeURIComponent(it.id)}${f != null ? `@${f}` : ''}`;
  A.mapHref = (it, f) => `${root}map.html#shop=${encodeURIComponent(it.id)}${f != null ? `&floor=${f}` : ''}`;

  // ── Акции и новости: что показывать, решает дата ──
  A.TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Minsk', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); // ГГГГ-ММ-ДД по Минску
  A.NEWS_DAYS = 90;                                                           // столько дней новость остаётся на сайте
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const dm = (d) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d));
  A.isNews = (j) => j.kind === 'news';
  A.offerShown = (j) => (A.isNews(j) ? !!j.posted && days(j.posted, A.TODAY) <= A.NEWS_DAYS : !!j.end && j.end >= A.TODAY);
  A.offers = (tenant) => A.journal.filter((j) => A.offerShown(j) && (!tenant || j.tenant === tenant))
    .sort((a, b) => A.isNews(a) - A.isNews(b) || (A.isNews(a) ? b.posted.localeCompare(a.posted) : a.end.localeCompare(b.end)));
  A.offerWhen = function (j) {
    if (A.isNews(j)) return j.date;
    if (j.start > A.TODAY) return j.start.slice(0, 7) === j.end.slice(0, 7) ? `${+j.start.slice(8)}–${dm(j.end)}` : `с ${dm(j.start)} по ${dm(j.end)}`;
    const left = days(A.TODAY, j.end);
    return left === 0 ? 'последний день' : left === 1 ? 'до завтра' : `до ${dm(j.end)}`;
  };
  A.offerImg = (j) => (j.image ? `<img src="${root}assets/img/journal/${j.image}" alt="${A.esc(j.alt || j.title)}" loading="lazy">` : `<div class="poster-type">${j.cover || A.esc(j.title)}</div>`);
  A.posterHTML = (j) => `<a class="poster" href="${root}offers.html#${j.id}">
      <div class="poster-img">${A.offerImg(j)}</div>
      <div class="poster-body">
        <div class="poster-when"><span>${A.esc(j.brand)}</span><span class="when${A.isNews(j) ? ' is-news' : ''}">${A.isNews(j) ? 'Новость' : A.esc(A.offerWhen(j))}</span></div>
        <h3>${A.esc(j.title)}</h3>
      </div></a>`;

  // ── Instagram: официальная вставка профиля, обновляется сама ──
  A.INSTA = 'https://www.instagram.com/theaviamall/';
  function insta() {
    document.querySelectorAll('[data-insta]').forEach((el) => {
      el.innerHTML = `
        <div class="insta-copy">
          <p class="insta-at">@theaviamall</p>
          <h2>Центр в Instagram</h2>
          <p class="lead">Новые магазины, события и розыгрыши появляются там первыми.</p>
          <div class="insta-acts"><a class="btn btn-signal" href="${A.INSTA}" target="_blank" rel="noopener">Открыть Instagram ${I.out}</a><a class="btn btn-line" href="https://www.tiktok.com/@theaviamall" target="_blank" rel="noopener">TikTok ${I.out}</a></div>
        </div>
        <div class="insta-feed"><a class="insta-still" href="${A.INSTA}" target="_blank" rel="noopener" aria-label="Профиль Avia Mall в Instagram">${['photos/live-columns', 'photos/live-metro', 'hero', 'photos/live-stairs', 'photos/live-pano', 'photos/live-lifts'].map((n) => `<img src="${root}assets/img/${n}.webp" alt="" loading="lazy">`).join('')}</a></div>`;
      const box = el.querySelector('.insta-feed');
      const load = () => {
        const f = document.createElement('iframe');
        f.src = `${A.INSTA}embed/`; f.title = 'Последние публикации Avia Mall в Instagram'; f.loading = 'lazy'; f.setAttribute('scrolling', 'no'); f.referrerPolicy = 'strict-origin-when-cross-origin';
        // Instagram сам сообщает высоту ленты. Нет сообщения (лента недоступна) — остаются наши фотографии со ссылкой на профиль
        window.addEventListener('message', (e) => {
          if (e.source !== f.contentWindow || e.origin !== 'https://www.instagram.com') return;
          let m = e.data; try { if (typeof m === 'string') m = JSON.parse(m); } catch { return; }
          const h = m && m.type === 'MEASURE' && m.details ? m.details.height : 0;
          if (h > 200) { box.style.height = `${Math.min(h, 760)}px`; box.classList.add('is-on'); }
        });
        box.appendChild(f);
      };
      new IntersectionObserver(([en], io) => { if (en.isIntersecting) { io.disconnect(); load(); } }, { rootMargin: '600px' }).observe(box);
    });
  }

  A.icons = (scope = document) => scope.querySelectorAll('[data-ico]').forEach((el) => {
    if (!el.firstElementChild) el.innerHTML = I[el.dataset.ico] || '';
    el.style.display = 'inline-flex';
  });

  header();
  footer();
  insta();
  A.icons();
})();
