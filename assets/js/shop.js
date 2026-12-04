/* Страница магазина: shop.html?id=caprice. Всё собирается из data.js и плана, отдельного файла на магазин нет. */
import { createMall, FLOORS } from './mall3d.js?v=i23';
import { createRouter } from './route.js?v=i23';

const A = window.AVIA, I = A.ICON;
const main = document.querySelector('#main');
const q = new URLSearchParams(location.search);
const it = A.items.find((x) => x.id === q.get('id'));

if (!it) {
  main.innerHTML = `<section class="phead"><div class="wrap"><h1>Такого магазина нет</h1><p class="lead">Возможно, он переехал или ссылка устарела.</p><p style="margin-top:28px"><a class="btn btn-signal" href="shops.html">Открыть каталог</a></p></div><div class="phead-runway" aria-hidden="true"></div></section>`;
} else build();

function build() {
  const floors = A.floorsOf(it), group = A.groupOf(it.cat), name = A.esc(it.name);
  let floor = floors.includes(+q.get('floor')) && q.has('floor') ? +q.get('floor') : floors[0];
  document.title = `${it.name}: этаж, часы, как пройти — Avia Mall`;
  const desc = document.querySelector('meta[name="description"]');
  desc.content = `${it.name} в Avia Mall, этаж ${floors.join(' и ')}. ${it.about || A.CATS[it.cat]}`;
  const open = A.openState(it.hours), tel = it.phone ? it.phone.replace(/[^\d+]/g, '').replace(/^(\+375\d{9}).*/, '$1') : '';
  const state = open === null ? '' : `<p class="shop-open${open ? ' is-open' : ''}"><i aria-hidden="true"></i>${open ? `Открыто до ${A.shortHours(it.hours).slice(6)}` : `Закрыто, откроется в ${A.shortHours(it.hours).slice(0, 5)}`}</p>`;
  const offers = A.offers(it.id);
  const same = A.items.filter((x) => x.cat === it.cat && x.id !== it.id).sort((a, b) => b.pos.some((p) => p[0] === floor) - a.pos.some((p) => p[0] === floor) || !!b.about - !!a.about || a.name.localeCompare(b.name, 'ru'));

  main.innerHTML = `
    <section class="shop-top">
      <div class="wrap shop-grid">
        <div class="shop-copy">
          <nav class="crumbs" aria-label="Навигация"><a href="shops.html">Магазины</a><span aria-hidden="true">/</span><a href="shops.html?cat=${group[2].length > 1 ? it.cat : group[0]}">${A.CATS[it.cat]}</a></nav>
          <h1 class="${it.name.length > 13 ? 'is-long' : ''}">${name}</h1>
          <div class="shop-where"><span class="shop-floors" role="group" aria-label="Этаж">${floors.map((f) => (floors.length > 1 ? `<button type="button" data-floor="${f}" aria-pressed="${f === floor}" aria-label="Этаж ${f}"><span class="lvl">${f}</span></button>` : `<span class="lvl">${f}</span>`)).join('')}</span><span id="shop-floor"></span></div>
          ${state}
          <div class="shop-acts">
            <a class="btn btn-signal" data-route>${I.route}Как пройти</a>
            ${tel ? `<a class="btn btn-line" href="tel:${tel}">${I.phone}Позвонить</a>` : ''}
            ${it.url ? `<a class="btn btn-line" href="${A.esc(it.url)}" target="_blank" rel="noopener">Сайт ${I.out}</a>` : ''}
            <button type="button" class="btn btn-line btn-ico" id="shop-share" aria-label="Скопировать ссылку" title="Скопировать ссылку">${I.link}<span></span></button>
          </div>
        </div>
        <div class="shop-map">
          <div class="mall" id="shop-mall" aria-hidden="true"><div class="mall-loading" id="shop-loading"><div><div class="radar"></div>Открываем этаж…</div></div></div>
          <a class="shop-map-link" data-map><span>${I.map}Открыть на карте</span></a>
        </div>
      </div>
      <div class="phead-runway" aria-hidden="true"></div>
    </section>

    <div class="wrap shop-body">
      <div class="shop-main">
        <section aria-labelledby="s-about">
          <h2 id="s-about">${group[0] === 'shops' ? 'О магазине' : 'О месте'}</h2>
          <p class="shop-about">${it.about ? A.esc(it.about) : `Подробного описания пока нет. Что есть в наличии, подскажут ${tel ? 'по телефону магазина' : 'в самом магазине'} или в справочной центра <a href="tel:7675">7675</a>.`}</p>
        </section>
        ${offers.length ? `<section aria-labelledby="s-offers"><h2 id="s-offers">Акции и новости</h2><div class="shop-offers">${offers.map((j) => `
          <a class="shop-offer" href="offers.html#${j.id}"><span class="shop-offer-img">${A.offerImg(j)}</span><span><span class="when${A.isNews(j) ? ' is-news' : ''}">${A.isNews(j) ? 'Новость' : A.esc(A.offerWhen(j))}</span><b>${A.esc(j.title)}</b></span></a>`).join('')}</div></section>` : ''}
        <section aria-labelledby="s-way">
          <h2 id="s-way">Как пройти</h2>
          <div class="ways" id="shop-ways"></div>
        </section>
      </div>
      <aside class="shop-side" aria-label="Часы и контакты">
        <dl class="shop-card">
          <div><dt>Часы работы</dt><dd>${it.hours ? A.esc(it.hours) : 'Уточняйте в магазине<small>Торговый центр открыт 10:00–22:00</small>'}</dd></div>
          <div><dt>Телефон</dt><dd>${tel ? `<a href="tel:${tel}">${A.esc(it.phone)}</a>` : '<a href="tel:7675">7675</a><small>справочная центра</small>'}</dd></div>
          ${it.url ? `<div><dt>Сайт</dt><dd><a href="${A.esc(it.url)}" target="_blank" rel="noopener">${A.esc(new URL(it.url).hostname.replace(/^www\./, ''))}</a></dd></div>` : ''}
          <div><dt>Адрес</dt><dd>Братская, 18<small>этаж ${floors.join(' и ')}</small></dd></div>
        </dl>
      </aside>
    </div>

    <section class="sec shop-more" aria-labelledby="s-near"><div class="wrap">
      <h2 id="s-near">Рядом на этаже</h2><div class="tiles" id="shop-near"></div>
      ${same.length ? `<div class="sec-head" style="margin:clamp(40px,5vw,64px) 0 20px"><h2>${group[0] === 'shops' ? 'Похожие магазины' : 'Ещё в этом разделе'}</h2><a class="more" href="shops.html?cat=${it.cat}">Все: ${A.CATS[it.cat].toLowerCase()} ${I.arrow}</a></div><div class="tiles">${same.slice(0, 4).map((x) => tile(x)).join('')}</div>` : ''}
    </div></section>`;

  function tile(x, note) {
    const h = A.shortHours(x.hours);
    return `<a class="stile" href="${A.shopHref(x)}"><span class="lvls">${A.lvls(x)}</span><b>${A.esc(x.name)}</b><small>${note || [A.CATS[x.cat], h].filter(Boolean).join(', ')}</small></a>`;
  }

  // ── пути считает тот же маршрутизатор, что и карта ──
  const router = createRouter(window.AVIA_GEO, (id) => A.items.find((x) => x.id === id)?.name ?? id, window.AVIA_PARK);
  const keys = (fn) => [...router.places.values()].filter(fn).map((p) => p.key);
  const FROM = [
    ['metro', 'От метро', keys((p) => p.kind === 'entry' && p.t === 'metro'), () => 'Станция «Аэродромная»'],
    ['exit', 'С улицы', keys((p) => p.kind === 'entry' && (p.t === 'main' || p.t === 'exit')), (r) => r.from.name],
    ['parking', 'С паркинга', keys((p) => p.kind === 'park'), (r) => `Ближе всего с уровня ${r.from.key}`],
  ];
  const VIA = { lift: 'лифт', esc: 'эскалатор', trav: 'траволатор', stair: 'лестница' };
  function place() {
    const key = `${it.id}@${floor}`;
    main.querySelector('#shop-floor').textContent = `Этаж ${floor}: ${A.lower1(FLOORS[floor].note)}`;
    main.querySelectorAll('[data-floor]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.floor === floor)));
    main.querySelector('[data-route]').href = A.routeHref(it, floor);
    main.querySelector('[data-map]').href = A.mapHref(it, floor);
    main.querySelector('#shop-ways').innerHTML = FROM.map(([ico, title, from, where]) => {
      const r = router.route(from, key); if (!r) return '';
      const hops = r.legs.filter((l) => l.hop && VIA[l.hop.t]).map((l) => VIA[l.hop.t]);
      return `<a class="way-card" href="map.html#from=${r.from.key}&to=${key}"><span class="ico">${I[ico]}</span><span><b>${title}</b><small>${A.esc(where(r))}</small></span><span class="way-min"><b>${r.min} мин</b><small>${r.meters} м${hops.length ? `, ${hops.join(', ')}` : ''}</small></span></a>`;
    }).join('');
    const near = A.nearby(it, floor, 4);
    main.querySelector('#shop-near').innerHTML = near.map((x) => tile(x.item)).join('');
  }
  place();

  main.querySelector('#shop-share').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(location.href); } catch { window.prompt('Ссылка на магазин', location.href); return; }
    b.querySelector('span').textContent = 'Скопировано'; setTimeout(() => { b.querySelector('span').textContent = ''; }, 2000);
  });

  const box = main.querySelector('#shop-mall');
  let mall = null;
  main.querySelectorAll('[data-floor]').forEach((b) => b.addEventListener('click', () => {
    floor = +b.dataset.floor; place(); mall?.select(it.id, floor);
    history.replaceState(null, '', `?id=${it.id}&floor=${floor}`);
  }));
  createMall(box, { mode: 'hero', blockers: () => [main.querySelector('.shop-map-link span')] }).then((m) => {
    mall = m; m.select(it.id, floor);
    document.querySelector('#shop-loading').classList.add('is-done');
  }).catch((err) => { console.warn(err); box.innerHTML = '<div class="mall-fallback"><p>Объёмная карта не запустилась в этом браузере. Путь описан ниже словами.</p></div>'; });
}
