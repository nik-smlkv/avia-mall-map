import { createMall, FLOORS, DECKS, PARK, isPark, levelOf, colorOf, buildLift } from './mall3d.js?v=i23';
import { createRouter } from './route.js?v=i23';
import { toPlan, outside, locate, CENTER } from './here.js?v=i23';

const A = window.AVIA;
const $ = (s) => document.querySelector(s);
const mobile = () => window.innerWidth <= 900;
const VIA = 3;                                                        // остановок на маршруте, не считая начала и конца
const byId = (id) => A.items.find((i) => i.id === id);

const state = { floor: null, cat: 'all', q: '', sel: null, amen: new Set(), mode: 'browse', from: 'entry0', via: [], to: null, lift: false, deals: false, route: null, leg: 0, bay: null, car: null, here: null, ask: false };
const router = createRouter(window.AVIA_GEO, (id) => byId(id)?.name ?? id, window.AVIA_PARK);
const codeOf = (n) => levelOf(n).code;
const store = { get: () => { try { return localStorage.getItem('avia-car'); } catch { return null; } }, set: (k) => { try { k ? localStorage.setItem('avia-car', k) : localStorage.removeItem('avia-car'); } catch { /* без хранилища машина помнится до закрытия страницы */ } } };
{ const k = store.get(); if (k && router.bayBox(k)) state.car = k; }

/* ── Хэш: #shop=id&floor=n&cat=x&amen=wc,lift или #from=entry0&to=mts@0&lift=1; паркинг: #floor=P, #floor=P3; #at=entry0 — «вы здесь», адрес с QR-кода ── */
const floorOf = (v) => (/^[0-3]$/.test(v) ? +v : /^p$/i.test(v) ? PARK : /^p[1-6]$/i.test(v) ? PARK + +v[1] : null);
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  return { shop: p.get('shop'), floor: p.has('floor') ? floorOf(p.get('floor')) : null, cat: p.get('cat'), amen: (p.get('amen') || '').split(',').filter(Boolean), from: p.get('from'), to: p.get('to'), via: (p.get('via') || '').split(',').filter(Boolean).slice(0, VIA), deals: p.get('deals') === '1', at: p.get('at'), lift: p.get('lift') === '1' };
}
function writeHash() {
  const p = new URLSearchParams();
  if (state.here && state.mode !== 'route') p.set('at', state.here.key);
  if (state.mode === 'route') {
    if (state.from) p.set('from', state.from);
    if (state.via.some(Boolean)) p.set('via', state.via.filter(Boolean).join(','));
    if (state.to) p.set('to', state.to);
    if (state.lift) p.set('lift', '1');
  } else {
    if (state.sel) p.set('shop', state.sel.item.id);
    if (state.floor !== null) p.set('floor', codeOf(state.floor));
    if (state.cat !== 'all') p.set('cat', state.cat);
    if (state.deals) p.set('deals', '1');
    if (state.amen.size) p.set('amen', [...state.amen].join(','));
  }
  const h = p.toString().replace(/%40/g, '@').replace(/%3A/gi, ':').replace(/%2C/gi, ',');
  history.replaceState(null, '', h ? `#${h}` : location.pathname);
}

/* ── Категории, легенда ── */
const cats = A.catBar($('#side-cats'), { count: false, short: true, color: (c) => `#${colorOf(c).toString(16).padStart(6, '0')}`, onChange: (v) => pickCat(v) });
// «Магазины» — это почти весь центр: список сужается, но карта остаётся спокойной, цвет даёт только категория внутри
const tint = () => state.deals || (state.cat !== 'all' && state.cat !== 'shops');
// акции, которые действуют сегодня: магазин → список
const DEALS = new Map(A.items.map((it) => [it.id, A.offers(it.id).filter((j) => !A.isNews(j))]).filter(([, d]) => d.length));
const dealNote = (it) => { const d = DEALS.get(it.id); return `${A.esc(d[0].title)}, ${A.esc(A.lower1(A.offerWhen(d[0])))}${d.length > 1 ? ` и ещё ${d.length - 1}` : ''}`; };

let pickCat = (v) => { state.cat = v; renderList(); };                  // без карты работает хотя бы список

/* ── Список ── */
const list = $('#side-list');
function visibleItems() {
  let items = state.q ? A.search(state.q) : [...A.items].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  if (state.deals) items = items.filter((i) => DEALS.has(i.id));
  if (state.cat !== 'all') items = items.filter((i) => A.inCat(i, state.cat));
  return items;
}
const onFloor = (items, f) => items.filter((i) => i.pos.some((p) => p[0] === f)).length;
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
// список для паркинга: машина, уровни и как с уровня попасть в центр
const WAY_IN = { 11: 'Обе двери ведут прямо на этаж 1.', 13: 'Обе двери ведут прямо на этаж 2.', 12: 'За дверями лифты и лестницы: этаж 1 ниже, этаж 2 выше.', 14: 'За дверями лифты и лестницы: этаж 2 ниже.', 15: 'За дверями лифты и лестницы: этаж 2 ниже.', 16: 'За дверями лифты и лестницы: этаж 2 ниже.' };
const carRow = () => (state.car
  ? `<li class="park-car"><button type="button" data-car="show"><span class="amen-ico">${A.ICON.car}</span><b>Моя машина</b><small>Уровень ${codeOf(router.get(state.car).f)}, дверь ${router.doorOf(state.car)?.name ?? 'рядом'}</small></button><button type="button" class="btn btn-signal" data-car="to">${A.ICON.route}К машине</button></li>`
  : `<li class="park-hint">${A.ICON.car}<span>${state.floor > PARK ? 'Нажмите на своё место. Карта запомнит его и проведёт обратно к машине.' : 'Откройте свой уровень и нажмите на место. Карта запомнит его и проведёт обратно к машине.'}</span></li>`);
function renderPark() {
  const deck = state.floor > PARK ? levelOf(state.floor) : null;
  $('#side-title').textContent = deck ? deck.title : 'Паркинг';
  $('#side-count').textContent = '';
  gripText();
  list.innerHTML = carRow() + (deck ? `<li class="park-way">${WAY_IN[state.floor]}</li>` : '') + '<li class="grp">Уровни</li>' +
    [...DECKS].reverse().map((d) => `<li><button type="button" data-deck="${d.n}" aria-current="${d.n === state.floor}"><b>${d.title}</b><small>${d.note}</small><span class="lvls"><span class="lvl is-mute">${d.code}</span></span></button></li>`).join('');
}
function renderList() {
  const inPark = isPark(state.floor) && !state.q && state.cat === 'all' && !state.deals;
  if (inPark) return renderPark();
  const all = state.floor === null || isPark(state.floor);
  const items = visibleItems();
  const groups = [];
  for (const f of all ? [0, 1, 2, 3] : [state.floor]) {
    const inF = items.filter((i) => i.pos.some((p) => p[0] === f));
    if (inF.length) groups.push([f, inF]);
  }
  const total = groups.reduce((s, g) => s + g[1].length, 0);
  $('#side-title').textContent = all ? 'Все этажи' : `Этаж ${state.floor}`;
  $('#side-count').textContent = total ? `${total} ${plural(total, 'место', 'места', 'мест')}` : '';
  gripText();
  const amenHits = state.q ? A.searchAmen(state.q) : [];
  let amenHTML = '';
  if (amenHits.length) {
    const rows = [];
    for (const g of amenHits) for (const a of A.amen) if (a.group === g.group && a.key && (all || a.floor === state.floor)) {
      rows.push(`<li class="side-amen"><button type="button" data-amen="${a.id}"><span class="amen-ico is-${a.group}">${A.ICON[a.ico]}</span><b>${a.name}</b><small>Показать на карте</small><span class="lvls"><span class="lvl is-mute">${a.floor}</span></span></button></li>`);
    }
    if (rows.length) amenHTML = `<li class="grp">Входы и удобства</li>${rows.join('')}`;
  }
  if (A.isParkQuery(state.q)) amenHTML = `${state.car ? carRow() : ''}<li class="grp">Паркинг</li><li class="side-amen"><button type="button" data-deck="${PARK}"><span class="amen-ico is-exit">${A.ICON.parking}</span><b>Паркинг, 6 уровней</b><small>Показать на карте</small><span class="lvls"><span class="lvl is-mute">P</span></span></button></li>${amenHTML}`;
  if (!total && amenHTML) { list.innerHTML = amenHTML; return; }
  if (!total) {
    list.innerHTML = `<li class="side-empty">${state.floor >= 2 && !state.q && state.cat === 'all'
      ? 'На этом этаже пока нет магазинов.'
      : items.length ? 'На этом этаже нет. Откройте другой:' : 'Ничего не нашли. Сбросьте категорию или попробуйте другое слово.'}</li>` +
      [0, 1, 2, 3].map((f) => [f, onFloor(items, f)]).filter(([, n]) => n && items.length < A.items.length).map(([f, n]) => `<li><button type="button" data-deck="${f}" data-keep><b>Этаж ${f}</b><small>${n} ${plural(n, 'место', 'места', 'мест')}</small><span class="lvls"><span class="lvl is-mute">${f}</span></span></button></li>`).join('');
    return;
  }
  list.innerHTML = amenHTML + groups.map(([f, its]) =>
    `<li class="grp"><span class="lvl">${f}</span>${FLOORS[f].note}</li>` +
    its.map((it) => `<li><button type="button" data-id="${it.id}" data-floor="${f}" aria-current="${!!state.sel && state.sel.item.id === it.id && state.sel.floor === f}">
      <b>${A.esc(it.name)}</b><small>${state.deals ? dealNote(it) : A.CATS[it.cat]}</small><span class="lvls">${A.lvls(it, 'is-mute')}</span></button></li>`).join('')
  ).join('');
}
function renderStageFloor() {
  const f = state.floor === null ? null : levelOf(state.floor), way = state.mode === 'route' && state.route;
  $('#sf-lvl').textContent = f ? f.code : way ? [...new Set([way.legs[0].f, way.legs[way.legs.length - 1].f])].map(codeOf).join(' → ') : '0–3';
  $('#sf-title').textContent = f ? f.title : way ? 'Весь путь' : 'Весь центр';
  $('#sf-note').textContent = f ? f.note : way ? 'Все этажи на пути' : 'Нажмите на этаж, чтобы открыть его';
  if (state.mode === 'route' && !matchMedia('(prefers-reduced-motion: reduce)').matches) $('#sf-lvl').animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.7,.2,1)' });
}

/* ── Шторка на телефоне ── */
const side = $('#side'), grip = $('#side-grip');
const sheet = (on) => { side.classList.toggle('is-open', on); grip.setAttribute('aria-expanded', String(on)); if (on) cats.reveal(); if (mall) pad(); };
grip.addEventListener('click', () => { sheet(!side.classList.contains('is-open')); if (mall) mall.reframe(); });
function gripText() {
  $('#side-grip-text').textContent = state.mode === 'route'
    ? (state.route ? `${side.classList.contains('is-open') ? 'Показать на карте' : `${state.route.min} мин, ${state.route.meters} м: изменить, шаги`}` : 'Маршрут')
    : (state.cat !== 'all' || state.deals) && !state.q && onFloor(visibleItems(), state.floor) ? `Этаж ${state.floor}: ${onFloor(visibleItems(), state.floor)} ${plural(onFloor(visibleItems(), state.floor), 'место', 'места', 'мест')}, список`
    : state.floor === null ? 'Список мест' : isPark(state.floor) ? (state.car ? 'Паркинг: моя машина и уровни' : 'Паркинг: уровни') : `Этаж ${state.floor}: список мест`;
}
new MutationObserver(gripText).observe(side, { attributes: true, attributeFilter: ['class'] });

/* ── Сцена ── */
const passBox = $('#map-pass');
let mall = null;
const setLift = buildLift($('#map-lift'), (n) => { if (!mall) return; mall.pauseWalk(); if (state.mode === 'browse') { mall.clearSelection(); closeBay(); } passBox.innerHTML = ''; mall.setFloor(n); pad(); }, { park: !!window.AVIA_PARK });

function pad() {
  if (mobile()) {
    const sheetH = side.offsetHeight, passH = passBox.firstElementChild ? Math.min(passBox.offsetHeight, window.innerHeight * 0.6) : 0;
    const open = side.classList.contains('is-open');
    if (!player.hidden && !open) { mall.setPadding(0, sheetH + player.offsetHeight + 4); return; }
    mall.setPadding(0, Math.max(passH, Math.min(sheetH, window.innerHeight * 0.64) + (open || passH ? 0 : 64)) - 10);
  } else mall.setPadding(passBox.firstElementChild && window.innerWidth > 1180 ? 400 : 0, player.hidden ? 0 : player.offsetHeight + 16);
}
function showPass(sel) {
  if (sel) closeBay();
  state.sel = sel;
  passBox.innerHTML = '';
  if (state.mode === 'route') return;
  if (sel) {
    passBox.appendChild(A.pass(sel.item, sel.floor, {
      onClose: () => mall.clearSelection(),
      onFloor: (f) => mall.select(sel.item.id, f),
      onPick: (id, f) => mall.select(id, f),
      onRoute: (dir, f) => openRoute(dir === 'to' ? { to: `${sel.item.id}@${f}` } : { from: `${sel.item.id}@${f}`, to: null }),
      near: sel.near,
      share: true,
    }));
    if (mobile()) sheet(false);
  }
  pad();
  renderList();
  writeHash();
  const cur = list.querySelector('[aria-current="true"]');
  if (cur) reveal(cur);
}
// прокрутка только внутри панели: scrollIntoView сдвигает и саму страницу
function reveal(el, behavior = 'auto') {
  let p = el.parentElement;
  while (p && p !== document.body && !(p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
  if (!p || p === document.body) return;
  const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
  const d = a.top < b.top + 8 ? a.top - b.top - 8 : a.bottom > b.bottom - 8 ? a.bottom - b.bottom + 8 : 0;
  if (d) p.scrollBy({ top: d, behavior });
}
// карточка входа, лифта или туалета
function showAmen(a) {
  if (state.mode === 'route' || !a.key) { if (a.key && !state.to) openRoute({ to: a.key }); return; }
  closeBay(); mall.clearSelection({ silent: true }); state.sel = null;
  passBox.innerHTML = `<article class="pass pass-mini" aria-label="${a.name}"><div class="pass-main"><div class="pass-head"><span class="amen-ico is-${a.group}">${A.ICON[a.ico]}</span><div><div class="pass-cat">Этаж ${a.floor}</div><h3>${a.name}</h3></div><button class="pass-close" type="button" aria-label="Закрыть карточку">${A.ICON.close}</button></div></div>
    <div class="pass-actions"><button type="button" class="btn btn-signal" data-r="to">${A.ICON.route}Маршрут сюда</button><button type="button" class="btn btn-line" data-r="from">Отсюда</button></div></article>`;
  passBox.querySelector('.pass-close').addEventListener('click', () => { passBox.innerHTML = ''; pad(); });
  passBox.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => openRoute(b.dataset.r === 'to' ? { to: a.key } : { from: a.key, to: null })));
  if (mobile()) sheet(false);
  pad(); renderList(); writeHash();
}
// карточка места на паркинге: запомнить машину, дойти до неё или от неё
function closeBay() { if (!state.bay) return; state.bay = null; mall.setBay(null); passBox.innerHTML = ''; }
function setCar(key) { state.car = key; store.set(key); mall.setCar(key); }
function showBay(key) {
  const b = router.get(key); if (!b) return;
  if (state.mode === 'route') { if (!state.to) openRoute({ to: key }); return; }
  mall.clearSelection({ silent: true }); state.sel = null;
  state.bay = key;
  const mine = key === state.car, door = router.doorOf(key), code = codeOf(b.f);
  passBox.innerHTML = `<article class="pass pass-mini" aria-label="${mine ? 'Моя машина' : 'Место на паркинге'}"><div class="pass-main"><div class="pass-head"><span class="amen-ico is-exit">${mine ? A.ICON.car : A.ICON.parking}</span><div><div class="pass-cat">Паркинг, уровень ${code}</div><h3>${mine ? 'Моя машина' : 'Ваше место?'}</h3></div><button class="pass-close" type="button" aria-label="Закрыть карточку">${A.ICON.close}</button></div>
    ${door ? `<p class="pass-about">Ближайшая дверь в центр ${door.name}, ${door.meters} м.</p>` : ''}</div>
    <div class="pass-actions">${mine
      ? `<button type="button" class="btn btn-signal" data-b="to">${A.ICON.route}К машине</button><button type="button" class="btn btn-line" data-b="from">От машины</button><button type="button" class="btn btn-line" data-b="drop">Убрать</button>`
      : `<button type="button" class="btn btn-signal" data-b="save">${A.ICON.car}${state.car ? 'Машина теперь здесь' : 'Машина стоит здесь'}</button><button type="button" class="btn btn-line" data-b="from">Маршрут отсюда</button>`}</div></article>`;
  passBox.querySelector('.pass-close').addEventListener('click', () => { closeBay(); pad(); renderList(); });
  passBox.querySelectorAll('[data-b]').forEach((x) => x.addEventListener('click', () => {
    const a = x.dataset.b;
    if (a === 'to') openRoute({ to: key });
    if (a === 'from') openRoute({ from: key, to: null });
    if (a === 'save') { setCar(key); showBay(key); }
    if (a === 'drop') { setCar(null); closeBay(); pad(); renderList(); }
  }));
  if (mobile()) sheet(false);
  mall.setBay(key, 'Выбрано');
  pad(); mall.showBay(key); renderList(); writeHash();
}
// сколько подходящих магазинов на каждом этаже: цифра на кнопке этажа
function countFloors() {
  const on = state.mode !== 'route' && (tint() || state.q), items = on ? visibleItems() : [];
  for (const b of document.querySelectorAll('#map-lift > [data-f]')) {
    const n = on && +b.dataset.f <= 3 ? onFloor(items, +b.dataset.f) : 0;
    if (n) b.dataset.n = n; else delete b.dataset.n;
    if (+b.dataset.f <= 3) b.setAttribute('aria-label', `Этаж ${b.dataset.f}${n ? `: ${n} ${plural(n, 'место', 'места', 'мест')}` : ''}`);
  }
}
function applyFilter() {
  const hits = state.q ? new Set(A.search(state.q).map((i) => i.id)) : null;
  mall?.setFilter(state.mode !== 'route' && (tint() || hits) ? (it) => A.inCat(it, state.cat) && (!hits || hits.has(it.id)) && (!state.deals || DEALS.has(it.id)) : null, state.deals ? '%\u00a0' : '');
  countFloors();
  renderList();
  writeHash();
}

/* ── Маршрут ── */
const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[’'«»"&.,–—-]/g, ' ').replace(/\s+/g, ' ').trim();
const OPTIONS = [...router.places.values()].map((p) => {
  const it = p.id && byId(p.id);
  const two = it && it.pos.length > 1;
  const name = it ? it.name : p.name.replace(/, этаж \d$/, '');
  if (p.kind === 'park') return { key: p.key, f: p.f, kind: 'park', name, label: name, ico: 'parking', idx: norm(`${name} парковка стоянка`), item: null };
  return { key: p.key, f: p.f, kind: p.kind, name, label: two || p.kind === 'wc' || p.kind === 'lift' ? `${name}, этаж ${p.f}` : name, ico: p.kind === 'entry' ? (p.t === 'main' ? 'exit' : p.t) : p.kind === 'unit' ? null : p.t, idx: norm(`${name} ${p.kind === 'entry' ? 'вход выход' : ''}`), item: it };
});
const ORDER = { entry: 0, park: 1, wc: 2, lift: 3, unit: 4 };
const bayOpt = (key) => { const b = key && router.get(key); if (!b || b.kind !== 'bay') return null; const mine = key === state.car; return { key, f: b.f, kind: 'bay', car: mine, name: mine ? 'Моя машина' : 'Место на паркинге', label: `${mine ? 'Моя машина' : 'Место на паркинге'}, уровень ${codeOf(b.f)}`, ico: 'parking', idx: 'моя машина паркинг парковка', item: null }; };
const hereOpt = () => { const h = state.here; return h && { key: h.key, f: h.f, kind: 'here', name: `Вы здесь: ${h.name}`, label: `Вы здесь: ${h.name}`, ico: 'here', idx: 'я здесь где', item: null }; };
const ASK = { key: 'ask', act: true, f: null, kind: 'here', name: 'Где я сейчас?', ico: 'here', idx: 'где я сейчас здесь' };
const optOf = (key) => (state.here && key === state.here.key && hereOpt()) || bayOpt(key) || OPTIONS.find((o) => o.key === key) || (key && OPTIONS.find((o) => o.item && o.item.id === key));
function findOptions(q, which) {
  const n = norm(q), car = bayOpt(state.car), me = which === 'from' ? [hereOpt(), { ...ASK, name: state.here ? 'Я уже в другом месте' : ASK.name }].filter(Boolean) : [];
  if (!n) return [...me, ...(car ? [car] : []), ...OPTIONS.slice().sort((a, b) => (which === 'from' ? ORDER[a.kind] - ORDER[b.kind] : (a.kind !== 'unit') - (b.kind !== 'unit') || ORDER[a.kind] - ORDER[b.kind]) || (a.kind === 'unit' ? a.name.localeCompare(b.name, 'ru') : 0))];
  const hit = A.search(q);
  const units = hit.flatMap((it) => OPTIONS.filter((o) => o.item === it));
  return [...(car && car.idx.includes(n) ? [car] : []), ...OPTIONS.filter((o) => o.kind !== 'unit' && o.idx.includes(n)), ...units];
}
// «via0», «via1»… — остановки по пути
const valOf = (w) => (w.startsWith('via') ? state.via[+w[3]] : state[w]);
const setVal = (w, k) => { if (w.startsWith('via')) state.via[+w[3]] = k; else state[w] = k; };
function picker(which) {
  const input = $(`#route-${which}`), box = $(`#route-${which}-list`);
  let res = [], act = -1;
  box.setAttribute('role', 'listbox');
  Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': box.id, 'aria-expanded': 'false' }).forEach(([k, v]) => input.setAttribute(k, v));
  const close = (restore = true) => { box.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); if (restore) input.value = optOf(valOf(which))?.label ?? ''; };
  const draw = (q) => {
    res = findOptions(q, which); act = q && res.length ? 0 : -1;
    box.innerHTML = res.length ? res.map((o, i) => `<li role="option" id="${box.id}-${i}" data-i="${i}" aria-selected="${i === act}"><span class="opt-ico${o.ico === 'here' ? ' is-lift' : o.ico ? ` is-${A.AMEN_TYPES[o.ico].group}` : ''}">${o.ico === 'here' ? A.ICON.here : o.car ? A.ICON.car : o.ico ? A.ICON[A.AMEN_TYPES[o.ico].ico] : ''}</span><span>${A.esc(o.name)}</span>${o.act ? '' : `<span class="lvl is-mute">${codeOf(o.f)}</span>`}</li>`).join('') : '<li class="opt-empty">Ничего не нашли</li>';
    box.hidden = false; box.scrollTop = 0; input.setAttribute('aria-expanded', 'true');
  };
  const pick = (o) => { if (!o) return; if (o.act) { close(); input.blur(); return askHere(true); } setVal(which, o.key); close(); input.blur(); build(); };
  input.addEventListener('focus', () => { input.select(); draw(''); });
  input.addEventListener('input', () => draw(input.value));
  input.addEventListener('blur', () => setTimeout(() => close(), 120));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (box.hidden) draw(input.value); if (!res.length) return;
      act = (act + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % res.length;
      [...box.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === act)));
      input.setAttribute('aria-activedescendant', `${box.id}-${act}`); box.children[act].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { e.preventDefault(); pick(res[Math.max(0, act)]); } else if (e.key === 'Escape') { e.stopPropagation(); close(); input.blur(); }
  });
  box.addEventListener('pointerdown', (e) => { e.preventDefault(); });
  box.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) pick(res[+li.dataset.i]); });
  return { sync: () => { if (document.activeElement !== input) input.value = optOf(valOf(which))?.label ?? ''; }, focus: () => input.focus() };
}
const pickFrom = picker('from'), pickTo = picker('to'), pickVia = Array.from({ length: VIA }, (_, i) => picker(`via${i}`));
function syncForm() {
  pickFrom.sync(); pickTo.sync(); pickVia.forEach((p) => p.sync());
  document.querySelectorAll('[data-via]').forEach((el) => { el.hidden = +el.dataset.via >= state.via.length; });
  $('.way-form').classList.toggle('has-via', !!state.via.length);
  $('#route-add').hidden = !state.to || state.via.length >= VIA || state.via.some((k) => !k);
}

function setMode(mode) {
  state.mode = mode;
  $('#browse').hidden = mode === 'route'; $('#route').hidden = mode !== 'route';
  side.classList.toggle('is-route', mode === 'route');
  document.body.classList.toggle('in-route', mode === 'route');
  applyFilter();          // на маршруте видны все магазины-ориентиры, фильтр категории вернётся после выхода
}
function openRoute(o = {}) {
  if ('via' in o) state.via = o.via; else if ('to' in o) state.via = [];                       // новая цель — новый маршрут
  if ('to' in o) state.to = o.to;
  if ('from' in o) state.from = o.from;
  if ('lift' in o) state.lift = o.lift;
  if (!state.from) state.from = 'entry0';
  if (state.here && !('from' in o) && (state.from === 'entry0' || state.from === state.was)) state.from = state.here.key;   // знаем, где человек, — ведём оттуда
  if (state.to === state.from && !state.via.length) state.from = state.to === 'entry0' ? 'entry3' : 'entry0';
  stopAsk(); closeBay(); passBox.innerHTML = '';
  setMode('route');
  $('#route-lift').checked = state.lift;
  if (mobile()) sheet(true);
  build();
  if (!state.to && !mobile()) pickTo.focus();
}
function closeRoute() {
  const to = optOf(state.to);
  setMode('browse');
  state.route = null;
  setPlayer(null); mall.setRoute(null);
  if (mobile()) sheet(false);
  mall.setBay(null); state.via = state.via.filter(Boolean); passBox.innerHTML = '';
  if (to && to.item) mall.select(to.item.id, to.f); else if (to && to.kind === 'bay') showBay(to.key); else { mall.clearSelection({ silent: true }); state.sel = null; pad(); renderList(); writeHash(); }
}
function build() {
  syncForm(); passBox.innerHTML = '';
  const out = $('#route-result');
  const ready = optOf(state.from) && optOf(state.to);
  // одно и то же место подряд — не участок; круг «машина → Green → машина» годится
  const keys = [state.from, ...state.via.filter(optOf), state.to].filter((k, i, a) => !i || k !== a[i - 1]);
  const r = ready && keys.length > 1 ? router.trip(keys.map(keysOf), { lift: state.lift }) : null;
  state.route = r; state.leg = 0;
  const spot = [state.from, state.to].find((k) => k !== state.car && bayOpt(k));
  mall.setBay(spot || null, 'Место');
  if (!r) {
    setPlayer(null); mall.setRoute(null); mall.clearSelection({ silent: true });
    out.innerHTML = `<p class="way-hint">${!ready ? 'Выберите, откуда и куда идти. Покажем путь по галереям до двери магазина.' : keys.length < 2 ? 'Начало и конец совпадают. Выберите другое место.' : 'Такой путь построить не удалось. Попробуйте убрать «Без эскалаторов» или другой вход.'}</p>`;
    pad(); gripText(); writeHash(); return;
  }
  const t = r.to;
  markTo();
  renderSteps(); setPlayer(r);
  if (mobile()) sheet(false);                                        // на телефоне сразу видно карту, шаги остаются в шторке
  pad();
  mall.setRoute(r); measureSteps(); pressLeg(); showStep(0);
  mall.playWalk();
  gripText(); writeHash();
  if (r.stops?.length > 1) bestOrder(keys, r);
}
const keysOf = (k) => (router.get(k) ? k : [...router.places.values()].filter((p) => p.id === k).map((p) => p.key));
let marking = false;                                                   // выбираем цель сами, а не посетитель нажал на магазин
function markTo() {
  const t = state.route?.to; marking = true;
  if (t && t.kind === 'unit') mall.select(t.id, t.f, { quiet: true }); else mall.clearSelection({ silent: true });
  marking = false;
}
// остановки могли добавить не в том порядке, в котором их удобно обходить. Считаем по одному участку, чтобы не дёргать показ
let bestJob = 0;
async function bestOrder(keys, r) {
  const job = ++bestJob, mid = keys.slice(1, -1), cost = new Map();
  const sec = async (a, b) => { const k = `${a}>${b}`; if (!cost.has(k)) { await new Promise((ok) => setTimeout(ok, 30)); cost.set(k, router.route(keysOf(a), keysOf(b), { lift: state.lift })?.sec ?? 1e9); } return cost.get(k); };
  const perms = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
  let best = null;
  for (const p of perms(mid)) { let s = 0; const path = [keys[0], ...p, keys[keys.length - 1]]; for (let i = 1; i < path.length; i++) { s += await sec(path[i - 1], path[i]); if (job !== bestJob || state.route !== r) return; } if (!best || s < best.s) best = { s, p }; }
  const save = r.min - Math.max(1, Math.round(best.s / 60)), box = $('#route-best');
  if (save < 1 || !box) return;
  box.innerHTML = `<button type="button"><b>Короче на ${save} мин</b><span>${best.p.map((k) => A.esc(optOf(k).name)).join(' → ')}</span></button>`;
  box.firstElementChild.addEventListener('click', () => { state.via = best.p; build(); });
}
// на маршруте нажали на магазин: зайти в него по пути или идти только туда
function stopCard(sel) {
  const key = `${sel.item.id}@${sel.floor}`, has = state.via.indexOf(key);
  if (!state.to) return openRoute({ to: key });
  if (key === state.to) { passBox.innerHTML = ''; return pad(); }
  const full = state.via.filter(Boolean).length >= VIA;
  passBox.innerHTML = `<article class="pass pass-mini" aria-label="${A.esc(sel.item.name)}"><div class="pass-main"><div class="pass-head"><div><div class="pass-cat">${A.CATS[sel.item.cat]}, этаж ${sel.floor}</div><h3>${A.esc(sel.item.name)}</h3></div><button class="pass-close" type="button" data-s="close" aria-label="Закрыть карточку">${A.ICON.close}</button></div></div>
    <div class="pass-actions">${has >= 0 ? '<button type="button" class="btn btn-line" data-s="drop">Убрать из маршрута</button>' : full ? '' : `<button type="button" class="btn btn-signal" data-s="via">${A.ICON.plus}Зайти по пути</button>`}<button type="button" class="btn btn-line" data-s="to">Идти только сюда</button></div></article>`;
  passBox.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => ({
    close: () => { passBox.innerHTML = ''; markTo(); pad(); },
    via: () => { state.via = [...state.via.filter(Boolean), key]; build(); },
    drop: () => { state.via.splice(has, 1); build(); },
    to: () => openRoute({ to: key }),
  })[b.dataset.s]()));
  if (mobile()) sheet(false);
  pad();
}
function renderSteps() {
  const r = state.route, out = $('#route-result');
  out.innerHTML = `<div class="way-sum"><b>${r.min} мин</b><span>${r.meters} м пешком${[...new Set(r.legs.filter((l) => l.hop && l.hop.t !== 'door').map((l) => l.hop.t))].map((t) => `, ${{ lift: 'лифт', esc: 'эскалатор', trav: 'траволатор', stair: 'лестница' }[t]}`).join('')}</span>
      <button type="button" class="way-share" id="route-share" aria-label="Скопировать ссылку на маршрут">${A.ICON.link}<span>Ссылка</span></button></div>
    ${r.stops ? `<p class="way-note">${r.stops.length} ${plural(r.stops.length, 'остановка', 'остановки', 'остановок')} по пути. Время в магазинах не считаем.</p>` : ''}
    <div class="way-best" id="route-best"></div>
    <ol class="way-steps">${r.steps.map((s, i) => `<li><button type="button" data-step="${i}"><span class="st-ico is-${s.ico}">${A.ICON[s.ico]}</span><span>${A.esc(s.t)}</span>${i === 0 || r.steps[i - 1].f !== s.f ? `<span class="lvl">${codeOf(s.f)}</span>` : ''}</button></li>`).join('')}</ol>`;
}
/* ── «Где я»: GPS, магазин рядом, нажатие на карту или QR-код ── */
const BOX = [-86, -74, 88, 121.5];                                     // весь центр вместе с паркингом, метры плана
const CTR = [0, 22];
const meters = (d) => (d < 1000 ? `${Math.max(10, Math.round(d / 10) * 10)} м` : `${(d / 1000).toFixed(d < 10000 ? 1 : 0).replace('.', ',')} км`);
const nameAt = (f, p) => { const u = router.around(f, p, 1)[0]; return u && u.away < 45 ? `у «${u.name}»` : isPark(f) ? `на уровне ${codeOf(f)}` : `на этаже ${f}`; };
let backToRoute = false;
function setHere(key, o = {}) {
  let pl = router.get(key); if (!pl) return false;
  if (pl.kind === 'here' && !router.route(key, ['entry0', 'entry1', 'entry2', 'entry3', 'P1', 'P3'])) { const u = router.around(pl.f, pl.c, 1)[0]; if (!u) return false; pl = router.get(u.key); }   // нажали внутрь закрытого помещения
  const p = pl.kind === 'here' || pl.kind === 'unit' ? pl.d[0] : pl.c;
  state.was = state.here ? state.here.key : state.was;
  state.here = { key: pl.key, f: pl.f, p, acc: o.acc || 0, name: pl.kind === 'unit' ? `у «${pl.name}»` : pl.kind === 'here' ? nameAt(pl.f, p) : A.lower1(pl.name) };
  if (state.from === state.was) state.from = pl.key;
  mall.setHere(state.here);
  return true;
}
function hereCard(html, title, sub = 'Ваше место') {
  passBox.innerHTML = `<article class="pass pass-mini pass-here" aria-label="${title}"><div class="pass-main"><div class="pass-head"><span class="amen-ico is-lift">${A.ICON.here}</span><div><div class="pass-cat">${sub}</div><h3>${title}</h3></div><button class="pass-close" type="button" data-h="close" aria-label="Закрыть карточку">${A.ICON.close}</button></div></div>${html}</article>`;
  if (mobile()) sheet(false);
  pad();
}
const stopAsk = () => { state.ask = false; document.body.classList.remove('is-asking'); };
function askHere(fromRoute = false, note = '') {
  backToRoute = fromRoute === true;
  if (state.mode === 'route') { const t = state.to; closeRoute(); state.to = t; }
  mall.clearSelection({ silent: true }); state.sel = null; closeBay();
  state.ask = true; document.body.classList.add('is-asking');
  hereCard(`${note ? `<p class="pass-about here-note">${note}</p>` : ''}
    <div class="here-ways">
      <button type="button" class="btn btn-signal" data-h="gps">${A.ICON.here}Определить по GPS</button>
      <p>Или нажмите на карте туда, где стоите: на магазин рядом, в галерею, на место паркинга.</p>
      <form data-h-form><label class="sr-only" for="here-q">Магазин, который вы видите</label><input id="here-q" type="text" autocomplete="off" placeholder="Какой магазин перед вами?"></form>
      <div class="here-hits" id="here-hits"></div>
      <small class="here-osm">Привязка к местности: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></small>
    </div>`, 'Где вы сейчас?');
  const q = $('#here-q'), hits = $('#here-hits');
  const found = () => (q.value.trim() ? A.search(q.value).flatMap((it) => it.pos.map((x) => [it, x[0]])).slice(0, 4) : []);
  q.addEventListener('input', () => { hits.innerHTML = found().map(([it, f]) => `<button type="button" data-h="at" data-key="${it.id}@${f}">${A.esc(it.name)}<span class="lvl is-mute">${f}</span></button>`).join('') || (q.value.trim() ? '<span>Такого магазина нет</span>' : ''); pad(); });
  passBox.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const h = found()[0]; if (h) doneHere(`${h[0].id}@${h[1]}`); });
  if (state.floor === null || state.floor === PARK) mall.setFloor(0);
}
function doneHere(key, o = {}) {
  if (!setHere(key, o)) return askHere(backToRoute, 'Здесь не пройти. Выберите место рядом.');
  stopAsk();
  if (backToRoute) { backToRoute = false; return openRoute({ from: state.here.key }); }
  showHere(true);
}
function showHere(move) {
  const h = state.here; if (!h) return askHere();
  if (state.mode === 'route') return;
  mall.clearSelection({ silent: true }); state.sel = null; closeBay(); stopAsk();
  hereCard(`<div class="pass-actions"><button type="button" class="btn btn-signal" data-h="go">${A.ICON.route}Куда идём?</button><button type="button" class="btn btn-line" data-h="wc">${A.ICON.wc}Туалет</button>${state.car ? `<button type="button" class="btn btn-line" data-h="car">${A.ICON.car}К машине</button>` : ''}<button type="button" class="btn btn-line" data-h="ask">Изменить</button></div>`,
    `Вы здесь: ${A.esc(h.name)}`, isPark(h.f) ? `Паркинг, уровень ${codeOf(h.f)}` : `Этаж ${h.f}`);
  if (move) mall.showPoint(h.f, h.p);
  renderList(); writeHash();
}
async function gps() {
  hereCard('<div class="here-ways"><p class="here-wait"><i></i>Слушаем спутники, это занимает до 10 секунд. Координаты остаются в вашем телефоне.</p></div>', 'Определяем место');
  stopAsk();
  let g; try { g = await locate(); } catch (e) {
    if (!passBox.querySelector('.here-wait')) return;                    // карточку уже закрыли
    return askHere(backToRoute, { denied: 'Доступ к геопозиции закрыт. Его можно включить в настройках браузера, а пока укажите место сами.', none: 'Этот браузер не даёт геопозицию. Укажите место сами.' }[e.message] || 'Спутники не ловятся, внутри здания так бывает. Укажите место сами.');
  }
  if (!passBox.querySelector('.here-wait')) return;
  const p = toPlan(g.lat, g.lon), out = outside(p, BOX), slack = Math.min(25, g.acc * 0.6);
  if (out > slack) {                                                     // снаружи: от какого входа вести
    const near = out < 600, e = [...router.places.values()].filter((x) => x.kind === 'entry' && x.t !== 'parking').map((x) => [Math.hypot(x.c[0] - p[0], x.c[1] - p[1]), x]).sort((a, b) => a[0] - b[0])[0];
    const key = near ? e[1].key : 'entry0';
    hereCard(`<p class="pass-about here-note">${near ? `Ближе всего ${A.lower1(e[1].name)}, до него около ${meters(e[0])} по прямой.` : 'Постройте дорогу до центра, а внутри поведёт эта карта.'}</p><div class="pass-actions">${near
      ? `<button type="button" class="btn btn-signal" data-h="at" data-key="${key}">Начать от этого входа</button>`
      : `<a class="btn btn-signal" href="https://yandex.by/maps/?rtext=~${CENTER.join(',')}&rtt=mt" target="_blank" rel="noopener">Дорога в Яндекс Картах ${A.ICON.out}</a>`}<button type="button" class="btn btn-line" data-h="ask">Указать самому</button></div>`,
      `До центра ${meters(near ? out : Math.hypot(p[0] - CTR[0], p[1] - CTR[1]))}`, 'Вы снаружи');
    return;
  }
  insideAt(p, Math.round(g.acc));
}
// внутри спутники не знают этажа и ошибаются на десятки метров: показываем круг и просим уточнить
function insideAt(p, acc, floor = null) {
  const deck = p[1] > 70.9, fs = deck ? [0, 11, 12, 13, 14, 15, 16] : [0, 1, 2];
  if (floor !== null) { mall.setHere({ f: floor, p, acc }); mall.setFloor(floor); }
  const near = floor === null || isPark(floor) ? [] : router.around(floor, p, 5).filter((u) => u.away < Math.max(60, acc * 1.5));
  hereCard(`<div class="here-ways"><p>${floor === null ? 'Спутники не различают этажи. На каком вы?' : isPark(floor) ? 'Нажмите на своё место на карте.' : near.length ? `GPS ошибается здесь примерно на ${Math.max(10, acc)} м. Какой магазин ближе к вам?` : 'Нажмите на карте туда, где стоите.'}</p>
    <div class="here-floors" role="group" aria-label="Этаж">${fs.map((f) => `<button type="button" data-h="floor" data-f="${f}" aria-pressed="${f === floor}" aria-label="${levelOf(f).title}">${codeOf(f)}</button>`).join('')}</div>
    ${near.length ? `<div class="here-hits">${near.map((u) => `<button type="button" data-h="at" data-key="${u.key}">${A.esc(u.name)}</button>`).join('')}</div>` : ''}
    ${floor !== null && !isPark(floor) ? `<button type="button" class="here-approx" data-h="at" data-key="at${floor}:${p.map((v) => v.toFixed(1)).join(':')}" data-acc="${acc}">Оставить точку по GPS</button>` : ''}</div>`, floor === null ? 'Вы в центре' : 'Уточните место');
  passBox.firstElementChild.dataset.p = p.join(','); passBox.firstElementChild.dataset.acc = acc;
  state.ask = floor !== null; document.body.classList.toggle('is-asking', state.ask);
}
passBox.addEventListener('click', (e) => {
  const b = e.target.closest('[data-h]'); if (!b) return;
  const box = passBox.firstElementChild;
  ({
    close: () => { stopAsk(); backToRoute = false; passBox.innerHTML = ''; mall.setHere(state.here); pad(); },
    gps, ask: () => askHere(backToRoute), at: () => doneHere(b.dataset.key, { acc: +b.dataset.acc || 0 }),
    floor: () => insideAt(box.dataset.p.split(',').map(Number), +box.dataset.acc, +b.dataset.f),
    go: () => openRoute({ from: state.here.key, to: null }),
    wc: () => { const r = router.route(state.here.key, [...router.places.values()].filter((x) => x.kind === 'wc').map((x) => x.key), { lift: state.lift }); openRoute({ from: state.here.key, to: r ? r.to.key : null }); },
    car: () => openRoute({ from: state.here.key, to: state.car }),
  })[b.dataset.h]?.();
});
const onTap = ({ f, p, id, bay }) => {
  if (!state.ask) return false;
  if (id) doneHere(`${id}@${f}`); else if (bay) doneHere(bay); else if (p && outside(p, [-112, -74, 88, 121.5]) < 6) doneHere(`at${f}:${p[0].toFixed(1)}:${p[1].toFixed(1)}`);
  return true;
};

/* ── Показ маршрута: карта сама ведёт метку и переключает этажи ── */
const player = $('#player'), playerText = $('#player-text'), playerIco = $('#player-ico'), playerLegs = $('#player-legs'), playBtn = player.querySelector('[data-play="toggle"]');
let walk = null, stepNow = -1;
function setPlayer(r) {
  player.hidden = !r; walk = null; stepNow = -1;
  if (!r) return;
  const short = r.legs.length > 2 || mobile();
  playerLegs.hidden = r.legs.length < 2;
  playerLegs.classList.toggle('is-trip', !!r.stops);
  if (r.stops) {                                                       // с остановками кнопки ведут к ним, а не к этажам
    const ends = [...r.stops.map((s) => [s.leg, s.pl.name, s.n]), [r.legs.length - 1, r.to.name, '']]; let a = 0;
    playerLegs.innerHTML = ends.map(([end, name, n]) => { const t = A.esc(name.replace(/, этаж \d$/, '').replace('Место на паркинге, уровень ', 'Место на ')), h = `<button type="button" data-leg="${a}" data-end="${end}" aria-pressed="false" aria-label="Путь до: ${t}">${mobile() ? n || A.ICON.end : `<b>${n || A.ICON.end}</b><span>${t}</span>`}</button>`; a = end + 1; return h; }).join('<i aria-hidden="true"></i>') + `<button type="button" class="is-all" data-leg="all" aria-pressed="false" aria-label="Весь путь">${mobile() ? 'Все' : 'Весь путь'}</button>`;
    return;
  }
  playerLegs.innerHTML = r.legs.map((l, i) => `<button type="button" data-leg="${i}" aria-pressed="false" aria-label="${levelOf(l.f).title}">${short ? codeOf(l.f) : levelOf(l.f).title}</button>`).join('<i aria-hidden="true"></i>') + '<button type="button" class="is-all" data-leg="all" aria-pressed="false" aria-label="Весь путь">' + (mobile() ? 'Все' : 'Весь путь') + '</button>';
}
function measureSteps() {                                              // где на участке начинается каждый шаг
  const r = state.route; let sum = 0;
  r.legs.forEach((l, i) => { l.at0 = sum; l.full = mall.legLength(i); sum += l.full; });
  r.total = sum || 1;
  r.steps.forEach((s) => { s.d = s.hop || s.ico === 'end' ? r.legs[s.leg].full : mall.along(s.leg, s.p); });
}
const pressLeg = () => playerLegs.querySelectorAll('[data-leg]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.leg === 'all' ? state.leg === null : state.leg !== null && state.leg >= +b.dataset.leg && state.leg <= +(b.dataset.end ?? b.dataset.leg)))) || playerLegs.scrollTo({ left: (playerLegs.querySelector('[aria-pressed="true"]')?.offsetLeft ?? 0) - playerLegs.offsetLeft - 46, behavior: 'smooth' });
function showStep(i) {
  if (i === stepNow) return;
  stepNow = i; const s = state.route.steps[i];
  playerText.textContent = s.t; playerIco.className = `st-ico is-${s.ico}`; playerIco.innerHTML = A.ICON[s.ico];
  document.querySelectorAll('[data-step]').forEach((b) => { const on = +b.dataset.step === i; b.setAttribute('aria-current', String(on)); if (on && !mobile()) reveal(b, 'smooth'); });
}
function onWalk(w) {
  const r = state.route; if (!r || player.hidden) return;
  if (!walk || walk.play !== w.play || walk.done !== w.done) { playBtn.innerHTML = A.ICON[w.play ? 'pause' : w.done ? 'again' : 'play']; playBtn.setAttribute('aria-label', w.play ? 'Пауза' : w.done ? 'Показать ещё раз' : 'Показать путь'); }
  walk = w;
  if (w.play && state.leg !== w.leg) { state.leg = w.leg; pressLeg(); }
  const hop = ['out', 'ride', 'gate', 'halt'].includes(w.phase), mine = r.steps.map((s, i) => [s, i]).filter(([s]) => s.leg === w.leg);
  const cur = w.done ? mine[mine.length - 1] : hop ? mine.find(([s]) => s.hop) : [...mine].reverse().find(([s]) => (!s.hop && s.ico !== 'end') && s.d <= w.d + 0.6) || mine[0];
  showStep(cur[1]);
  // пока едем между этажами, заголовок говорит куда
  const h = r.legs[w.leg].hop;
  if ((w.phase === 'out' || w.phase === 'ride') && w.play && h) {
    const t = isPark(h.to) ? `На уровень ${codeOf(h.to)}` : `На этаж ${h.to}`;
    if ($('#sf-title').textContent !== t) { $('#sf-lvl').textContent = `${codeOf(h.from)} → ${codeOf(h.to)}`; $('#sf-title').textContent = t; $('#sf-note').textContent = { lift: 'На лифте', esc: 'На эскалаторе', trav: 'На траволаторе', stair: 'По лестнице' }[h.t] || ''; }
  }
  const part = w.done ? 1 : Math.min(1, (r.legs[w.leg].at0 + w.d) / r.total);
  $('#player-bar').style.transform = `scaleX(${part})`; $('#player-plane').style.left = `${part * 100}%`;
}
function goStep(i) {
  const s = state.route.steps[i]; if (!s) return;
  mall.seekWalk(s.leg, s.d); state.leg = s.leg; pressLeg(); showStep(i);
}
player.addEventListener('click', (e) => {
  const b = e.target.closest('[data-play]'), leg = e.target.closest('[data-leg]');
  if (b) ({ prev: () => goStep(Math.max(0, stepNow - 1)), next: () => goStep(Math.min(state.route.steps.length - 1, stepNow + 1)), toggle: () => (walk && walk.play ? mall.pauseWalk() : mall.playWalk()), close: closeRoute })[b.dataset.play]();
  if (leg) { if (leg.dataset.leg === 'all') { mall.pauseWalk(); state.leg = null; mall.showLeg(null); } else { state.leg = +leg.dataset.leg; mall.seekLeg(state.leg); } pressLeg(); }
});
$('#route-result').addEventListener('click', async (e) => {
  const st = e.target.closest('[data-step]'), sh = e.target.closest('#route-share');
  if (st) goStep(+st.dataset.step);
  if (sh) {
    writeHash();
    try { await navigator.clipboard.writeText(location.href); } catch { window.prompt('Ссылка на маршрут', location.href); return; }
    sh.querySelector('span').textContent = 'Скопировано'; setTimeout(() => { const q = $('#route-share span'); if (q) q.textContent = 'Ссылка'; }, 2000);
  }
});

try {
  mall = await createMall($('#map-mall'), { mode: 'full', onTap, bays: { at: router.bayAt, box: router.bayBox }, blockers: () => [...document.querySelectorAll('.stage-floor, .stage-tools, .stage-layers, .stage-right .lift, .lift-sub, .stage-right .zoom, #player, #map-pass, .stage-help')].concat(mobile() ? side : []) });
  mall.setCar(state.car);
  $('#map-loading').classList.add('is-done');
} catch (err) {
  console.warn(err);
  $('#map-mall').innerHTML = `<div class="mall-fallback"><div><p>Объёмная карта не запустилась в этом браузере. Откройте официальные планы:</p>
    <p style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">${[0, 1, 2].map((n) => `<a class="btn btn-signal" href="assets/plans/floor${n}.jpg" target="_blank">Этаж ${n}</a>`).join('')}</p></div></div>`;
}

if (mall) {
  mall.on('floor', (n) => { state.floor = n; setLift(n); renderStageFloor(); renderList(); writeHash(); });
  mall.on('select', (s) => { if (s && state.ask) return doneHere(`${s.item.id}@${s.floor}`); if (s && state.mode === 'route' && !marking) return stopCard(s); showPass(s); });
  mall.on('walk', onWalk);
  mall.on('amen', showAmen);
  mall.on('bay', (k) => (state.ask ? doneHere(k) : showBay(k)));
  mall.on('here', () => showHere(true));
  mall.on('empty', () => { if (state.bay) { closeBay(); pad(); renderList(); } });

  const dealBtn = $('#side-deals'), dealSum = [...DEALS.values()].flat().length;
  const syncDeals = () => document.querySelectorAll('.js-deals').forEach((b) => b.setAttribute('aria-pressed', String(state.deals)));
  dealBtn.hidden = !dealSum; dealBtn.classList.add('js-deals'); dealBtn.querySelector('small').textContent = dealSum;
  const setDeals = (on) => { if (on && state.cat !== 'all') cats.set('all'); state.deals = on; syncDeals(); applyFilter(); if (on) showHits(); };
  dealBtn.addEventListener('click', () => setDeals(!state.deals));

  pickCat = (v) => {
    state.cat = v;
    if (state.deals && v !== 'all') { state.deals = false; syncDeals(); }
    applyFilter();
    if (tint()) showHits();
  };
  function showHits() {
    // цвет должен быть виден сразу: открываем этаж, где таких магазинов больше
    if (state.sel && !visibleItems().includes(state.sel.item)) mall.clearSelection();
    if (mobile()) sheet(false);
    const items = visibleItems();
    if (state.floor !== null && onFloor(items, state.floor)) return mall.reframe();
    const best = [0, 1, 2, 3].map((f) => [onFloor(items, f), f]).sort((a, b) => b[0] - a[0] || a[1] - b[1])[0];
    if (best[0]) { closeBay(); mall.setFloor(best[1]); pad(); }
  }
  const showA = (id) => { const a = A.amen.find((x) => x.id === id); mall.clearSelection({ silent: true }); state.sel = null; state.amen.add(a.group); syncLayers(); mall.showPoint(a.floor, a.p); showAmen(a); };
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (b) mall.select(b.dataset.id, +b.dataset.floor);
    const am = e.target.closest('button[data-amen]');
    if (am) showA(am.dataset.amen);
    const dk = e.target.closest('button[data-deck]');
    if (dk) { if (!('keep' in dk.dataset)) clearQuery(); closeBay(); mall.setFloor(+dk.dataset.deck); pad(); if (mobile()) sheet(false); }
    const cr = e.target.closest('button[data-car]');
    if (cr) { clearQuery(); cr.dataset.car === 'to' ? openRoute({ to: state.car }) : showBay(state.car); }
  });

  const layersEl = $('#map-layers');
  layersEl.innerHTML = (dealSum ? `<button type="button" class="layer-btn is-deals js-deals" aria-pressed="false"><span class="amen-ico is-exit">${A.ICON.deal}</span>Акции</button>` : '') + A.AMEN_GROUPS.map(([g, label, ico]) =>
    `<button type="button" class="layer-btn" data-layer="${g}" aria-pressed="false"><span class="amen-ico is-${g}">${A.ICON[ico]}</span>${label}</button>`).join('');
  function syncLayers() {
    layersEl.querySelectorAll('[data-layer]').forEach((b) => b.setAttribute('aria-pressed', String(state.amen.has(b.dataset.layer))));
    mall.setAmenities([...state.amen]);
    writeHash();
  }
  layersEl.addEventListener('click', (e) => {
    if (e.target.closest('.js-deals')) return setDeals(!state.deals);
    const b = e.target.closest('[data-layer]');
    if (!b) return;
    const g = b.dataset.layer;
    state.amen.has(g) ? state.amen.delete(g) : state.amen.add(g);
    if (state.amen.has(g) && state.floor === null) mall.setFloor(0);
    syncLayers();
  });
  const q = $('#map-q');
  const clearQuery = () => { if (state.q) { q.value = ''; state.q = ''; applyFilter(); } };
  q.addEventListener('input', () => { state.q = q.value.trim(); applyFilter(); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const am = list.querySelector('[data-deck], [data-amen]'); const first = visibleItems()[0]; if (am) { am.click(); q.blur(); } else if (first) { mall.select(first.id); q.blur(); } }
    if (e.key === 'Escape') { q.value = ''; state.q = ''; applyFilter(); }
  });
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    mall.setView(b.dataset.view);
  }));
  $('#z-in').addEventListener('click', () => mall.zoom(0.7));
  $('#z-out').addEventListener('click', () => mall.zoom(1.43));
  $('#z-reset').addEventListener('click', () => {
    document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.view === 'tilt')));
    if (state.mode === 'route') { mall.pauseWalk(); state.leg = null; mall.setFloor(null); pressLeg(); } else { closeBay(); passBox.innerHTML = ''; mall.reset(); pad(); }
  });
  $('#here-open').addEventListener('click', () => (passBox.querySelector('.pass-here') && state.ask ? null : state.here ? showHere(true) : askHere()));
  $('#route-open').addEventListener('click', () => (state.mode === 'route' ? closeRoute() : openRoute({ to: state.sel ? `${state.sel.item.id}@${state.sel.floor}` : state.to })));
  $('#route-close').addEventListener('click', closeRoute);
  $('#route-swap').addEventListener('click', () => { [state.from, state.to] = [state.to, state.from]; state.via.reverse(); build(); });
  $('#route-add').addEventListener('click', () => { state.via.push(null); syncForm(); pickVia[state.via.length - 1].focus(); });
  document.querySelectorAll('[data-drop]').forEach((b) => b.addEventListener('click', () => { state.via.splice(+b.dataset.drop, 1); build(); }));
  $('#route-lift').addEventListener('change', (e) => { state.lift = e.target.checked; build(); });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea')) return;
    if (e.key === 'Escape') { if (state.mode === 'route') closeRoute(); else if (state.ask) passBox.querySelector('[data-h="close"]')?.click(); else if (state.sel) mall.clearSelection(); else if (state.bay) { closeBay(); pad(); renderList(); } else { passBox.innerHTML = ''; pad(); } }
    if (/^[0-3pз]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { if (state.mode === 'browse') { mall.clearSelection(); closeBay(); } mall.setFloor(/\d/.test(e.key) ? +e.key : PARK); }
    if (e.key === ' ' && !player.hidden && !e.target.closest('button, a')) { e.preventDefault(); playBtn.click(); }
    if (e.key === '+' || e.key === '=') mall.zoom(0.7);
    if (e.key === '-') mall.zoom(1.43);
  });
  window.addEventListener('resize', pad);

  const open = (h) => {
    if (h.at && setHere(h.at) && !h.to && !h.shop) { showHere(true); return true; }
    if (h.to && optOf(h.to)) { if (h.from && /^at\d/.test(h.from)) setHere(h.from); openRoute({ ...(h.from && optOf(h.from) ? { from: h.from } : {}), via: h.via.filter(optOf), to: h.to, lift: h.lift }); return true; }
    if (h.shop && byId(h.shop)) { if (state.mode === 'route') closeRoute(); mall.select(h.shop, h.floor); return true; }
    return false;
  };
  const h = readHash();
  h.amen.filter((g) => A.AMEN_GROUPS.some(([x]) => x === g)).forEach((g) => state.amen.add(g));
  if (state.amen.size) syncLayers();
  if (h.cat) cats.set(h.cat);
  if (h.deals && dealSum) setDeals(true);
  pad();
  if (!open(h) && h.floor !== null) mall.setFloor(h.floor);
  window.addEventListener('hashchange', () => { const x = readHash(); if (!open(x) && x.floor !== null) { if (state.mode === 'route') closeRoute(); mall.clearSelection(); closeBay(); mall.setFloor(x.floor); } });
  window.__mall = mall; window.__state = state;
}
renderStageFloor();
renderList();
