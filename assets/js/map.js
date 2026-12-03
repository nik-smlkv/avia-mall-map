import { createMall, FLOORS, GROUPS, buildLift } from './mall3d.js?v=d5';
import { createRouter } from './route.js?v=d5';

const A = window.AVIA;
const $ = (s) => document.querySelector(s);
const mobile = () => window.innerWidth <= 900;
const byId = (id) => A.items.find((i) => i.id === id);

const state = { floor: null, cat: 'all', q: '', sel: null, amen: new Set(), mode: 'browse', from: 'entry0', to: null, lift: false, route: null, leg: 0 };
const router = createRouter(window.AVIA_GEO, (id) => byId(id)?.name ?? id);

/* ── Хэш: #shop=id&floor=n&cat=x&amen=wc,lift или #from=entry0&to=mts@0&lift=1 ── */
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  return { shop: p.get('shop'), floor: p.has('floor') ? +p.get('floor') : null, cat: p.get('cat'), amen: (p.get('amen') || '').split(',').filter(Boolean), from: p.get('from'), to: p.get('to'), lift: p.get('lift') === '1' };
}
function writeHash() {
  const p = new URLSearchParams();
  if (state.mode === 'route') {
    if (state.from) p.set('from', state.from);
    if (state.to) p.set('to', state.to);
    if (state.lift) p.set('lift', '1');
  } else {
    if (state.sel) p.set('shop', state.sel.item.id);
    if (state.floor !== null) p.set('floor', state.floor);
    if (state.cat !== 'all') p.set('cat', state.cat);
    if (state.amen.size) p.set('amen', [...state.amen].join(','));
  }
  const h = p.toString().replace(/%40/g, '@');
  history.replaceState(null, '', h ? `#${h}` : location.pathname);
}

/* ── Категории, легенда ── */
const cats = $('#side-cats');
const present = A.CAT_ORDER.filter((c) => A.items.some((i) => i.cat === c));
cats.innerHTML = `<button class="chip" type="button" data-cat="all" aria-pressed="true">Все</button>` +
  present.map((c) => `<button class="chip" type="button" data-cat="${c}" aria-pressed="false">${A.CATS[c]}</button>`).join('');
$('#map-legend').innerHTML = GROUPS.map((g) => `<li><i style="background:#${g.color.toString(16).padStart(6, '0')}"></i>${g.label}</li>`).join('');

/* ── Список ── */
const list = $('#side-list');
function visibleItems() {
  let items = state.q ? A.search(state.q) : [...A.items].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  if (state.cat !== 'all') items = items.filter((i) => i.cat === state.cat);
  return items;
}
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
function renderList() {
  const items = visibleItems();
  const groups = [];
  for (const f of state.floor === null ? [0, 1, 2, 3] : [state.floor]) {
    const inF = items.filter((i) => i.pos.some((p) => p[0] === f));
    if (inF.length) groups.push([f, inF]);
  }
  const total = groups.reduce((s, g) => s + g[1].length, 0);
  $('#side-title').textContent = state.floor === null ? 'Все этажи' : `Этаж ${state.floor}`;
  $('#side-count').textContent = total ? `${total} ${plural(total, 'место', 'места', 'мест')}` : '';
  gripText();
  const amenHits = state.q ? A.searchAmen(state.q) : [];
  let amenHTML = '';
  if (amenHits.length) {
    const rows = [];
    for (const g of amenHits) for (const a of A.amen) if (a.group === g.group && a.key && (state.floor === null || a.floor === state.floor)) {
      rows.push(`<li class="side-amen"><button type="button" data-amen="${a.id}"><span class="amen-ico is-${a.group}">${A.ICON[a.ico]}</span><b>${a.name}</b><small>Показать на карте</small><span class="lvls"><span class="lvl is-mute">${a.floor}</span></span></button></li>`);
    }
    if (rows.length) amenHTML = `<li class="grp">Входы и удобства</li>${rows.join('')}`;
  }
  if (!total && amenHTML) { list.innerHTML = amenHTML; return; }
  if (!total) {
    list.innerHTML = `<li class="side-empty">${state.floor >= 2 && !state.q && state.cat === 'all'
      ? 'На этом этаже пока нет магазинов.'
      : 'Ничего не нашли. Сбросьте категорию или попробуйте другое слово.'}</li>`;
    return;
  }
  list.innerHTML = amenHTML + groups.map(([f, its]) =>
    `<li class="grp"><span class="lvl">${f}</span>${FLOORS[f].note}</li>` +
    its.map((it) => `<li><button type="button" data-id="${it.id}" data-floor="${f}" aria-current="${!!state.sel && state.sel.item.id === it.id && state.sel.floor === f}">
      <b>${A.esc(it.name)}</b><small>${A.CATS[it.cat]}</small><span class="lvls">${A.lvls(it, 'is-mute')}</span></button></li>`).join('')
  ).join('');
}
function renderStageFloor() {
  const f = FLOORS.find((x) => x.n === state.floor);
  $('#sf-lvl').textContent = f ? f.n : '0–3';
  $('#sf-title').textContent = f ? f.title : 'Весь центр';
  $('#sf-note').textContent = f ? f.note : 'Нажмите на этаж, чтобы открыть его';
}

/* ── Шторка на телефоне ── */
const side = $('#side'), grip = $('#side-grip');
const sheet = (on) => { side.classList.toggle('is-open', on); grip.setAttribute('aria-expanded', String(on)); if (mall) pad(); };
grip.addEventListener('click', () => sheet(!side.classList.contains('is-open')));
function gripText() {
  $('#side-grip-text').textContent = state.mode === 'route'
    ? (state.route ? `${state.route.min} мин, ${state.route.meters} м: ${side.classList.contains('is-open') ? 'свернуть' : 'шаги маршрута'}` : 'Маршрут')
    : state.floor === null ? 'Список мест' : `Этаж ${state.floor}: список мест`;
}
new MutationObserver(gripText).observe(side, { attributes: true, attributeFilter: ['class'] });

/* ── Сцена ── */
const passBox = $('#map-pass');
let mall = null;
const setLift = buildLift($('#map-lift'), (n) => { if (!mall) return; if (state.mode === 'browse') mall.clearSelection(); passBox.innerHTML = ''; mall.setFloor(n); });

function pad() {
  if (mobile()) {
    const sheetH = side.offsetHeight, passH = passBox.firstElementChild ? Math.min(passBox.offsetHeight, window.innerHeight * 0.6) : 0;
    const open = side.classList.contains('is-open');
    mall.setPadding(0, Math.max(passH, Math.min(sheetH, window.innerHeight * 0.64) + (open || passH ? 0 : 64)) - 10);
  } else mall.setPadding(passBox.firstElementChild && window.innerWidth > 1180 ? 400 : 0, 0);
}
function showPass(sel) {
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
  if (cur) cur.scrollIntoView({ block: 'nearest' });
}
// карточка входа, лифта или туалета
function showAmen(a) {
  if (state.mode === 'route' || !a.key) { if (a.key && !state.to) openRoute({ to: a.key }); return; }
  mall.clearSelection({ silent: true }); state.sel = null;
  passBox.innerHTML = `<article class="pass pass-mini" aria-label="${a.name}"><div class="pass-main"><div class="pass-head"><span class="amen-ico is-${a.group}">${A.ICON[a.ico]}</span><div><div class="pass-cat">Этаж ${a.floor}</div><h3>${a.name}</h3></div><button class="pass-close" type="button" aria-label="Закрыть карточку">${A.ICON.close}</button></div></div>
    <div class="pass-actions"><button type="button" class="btn btn-signal" data-r="to">${A.ICON.route}Маршрут сюда</button><button type="button" class="btn btn-line" data-r="from">Отсюда</button></div></article>`;
  passBox.querySelector('.pass-close').addEventListener('click', () => { passBox.innerHTML = ''; pad(); });
  passBox.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => openRoute(b.dataset.r === 'to' ? { to: a.key } : { from: a.key, to: null })));
  if (mobile()) sheet(false);
  pad(); renderList(); writeHash();
}
function applyFilter() {
  const hits = state.q ? new Set(A.search(state.q).map((i) => i.id)) : null;
  mall?.setFilter(state.mode !== 'route' && (state.cat !== 'all' || hits) ? (it) => (state.cat === 'all' || it.cat === state.cat) && (!hits || hits.has(it.id)) : null);
  renderList();
  writeHash();
}

/* ── Маршрут ── */
const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[’'«»"&.,–—-]/g, ' ').replace(/\s+/g, ' ').trim();
const OPTIONS = [...router.places.values()].map((p) => {
  const it = p.id && byId(p.id);
  const two = it && it.pos.length > 1;
  const name = it ? it.name : p.name.replace(/, этаж \d$/, '');
  return { key: p.key, f: p.f, kind: p.kind, name, label: two || p.kind === 'wc' || p.kind === 'lift' ? `${name}, этаж ${p.f}` : name, ico: p.kind === 'entry' ? (p.t === 'main' ? 'exit' : p.t) : p.kind === 'unit' ? null : p.t, idx: norm(`${name} ${p.kind === 'entry' ? 'вход выход' : ''}`), item: it };
});
const ORDER = { entry: 0, wc: 1, lift: 2, unit: 3 };
const optOf = (key) => OPTIONS.find((o) => o.key === key) || (key && OPTIONS.find((o) => o.item && o.item.id === key));
function findOptions(q, which) {
  const n = norm(q);
  if (!n) return OPTIONS.slice().sort((a, b) => (which === 'from' ? ORDER[a.kind] - ORDER[b.kind] : (a.kind !== 'unit') - (b.kind !== 'unit') || ORDER[a.kind] - ORDER[b.kind]) || (a.kind === 'unit' ? a.name.localeCompare(b.name, 'ru') : 0));
  const hit = A.search(q);
  const units = hit.flatMap((it) => OPTIONS.filter((o) => o.item === it));
  return [...OPTIONS.filter((o) => o.kind !== 'unit' && o.idx.includes(n)), ...units];
}
function picker(which) {
  const input = $(`#route-${which}`), box = $(`#route-${which}-list`);
  let res = [], act = -1;
  box.setAttribute('role', 'listbox');
  Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': box.id, 'aria-expanded': 'false' }).forEach(([k, v]) => input.setAttribute(k, v));
  const close = (restore = true) => { box.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); if (restore) input.value = optOf(state[which])?.label ?? ''; };
  const draw = (q) => {
    res = findOptions(q, which); act = q && res.length ? 0 : -1;
    box.innerHTML = res.length ? res.map((o, i) => `<li role="option" id="${box.id}-${i}" data-i="${i}" aria-selected="${i === act}"><span class="opt-ico${o.ico ? ` is-${A.AMEN_TYPES[o.ico].group}` : ''}">${o.ico ? A.ICON[A.AMEN_TYPES[o.ico].ico] : ''}</span><span>${A.esc(o.name)}</span><span class="lvl is-mute">${o.f}</span></li>`).join('') : '<li class="opt-empty">Ничего не нашли</li>';
    box.hidden = false; box.scrollTop = 0; input.setAttribute('aria-expanded', 'true');
  };
  const pick = (o) => { if (!o) return; state[which] = o.key; close(); input.blur(); build(); };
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
  return { sync: () => { if (document.activeElement !== input) input.value = optOf(state[which])?.label ?? ''; }, focus: () => input.focus() };
}
const pickFrom = picker('from'), pickTo = picker('to');

function setMode(mode) {
  state.mode = mode;
  $('#browse').hidden = mode === 'route'; $('#route').hidden = mode !== 'route';
  side.classList.toggle('is-route', mode === 'route');
  document.body.classList.toggle('in-route', mode === 'route');
  applyFilter();          // на маршруте видны все магазины-ориентиры, фильтр категории вернётся после выхода
}
function openRoute(o = {}) {
  if ('to' in o) state.to = o.to;
  if ('from' in o) state.from = o.from;
  if ('lift' in o) state.lift = o.lift;
  if (!state.from) state.from = 'entry0';
  if (state.to === state.from) state.from = state.to === 'entry0' ? 'entry3' : 'entry0';
  passBox.innerHTML = '';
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
  mall.setRoute(null);
  if (mobile()) sheet(false);
  if (to && to.item) mall.select(to.item.id, to.f); else { mall.clearSelection({ silent: true }); state.sel = null; pad(); renderList(); writeHash(); }
}
function build() {
  pickFrom.sync(); pickTo.sync();
  const out = $('#route-result');
  const keysOf = (k) => (router.places.has(k) ? k : [...router.places.values()].filter((p) => p.id === k).map((p) => p.key));
  const ready = optOf(state.from) && optOf(state.to);
  const r = ready && state.from !== state.to ? router.route(keysOf(state.from), keysOf(state.to), { lift: state.lift }) : null;
  state.route = r; state.leg = 0;
  if (!r) {
    mall.setRoute(null); mall.clearSelection({ silent: true });
    out.innerHTML = `<p class="way-hint">${!ready ? 'Выберите, откуда и куда идти. Покажем путь по галереям до двери магазина.' : state.from === state.to ? 'Начало и конец совпадают. Выберите другое место.' : 'Такой путь построить не удалось. Попробуйте убрать «Без эскалаторов» или другой вход.'}</p>`;
    pad(); gripText(); writeHash(); return;
  }
  const t = r.to;
  if (t.kind === 'unit') mall.select(t.id, t.f); else mall.clearSelection({ silent: true });
  renderSteps();
  pad();
  mall.setRoute(r);
  gripText(); writeHash();
}
function renderSteps() {
  const r = state.route, out = $('#route-result');
  const multi = r.legs.length > 1;
  const tabs = multi ? `<div class="way-legs" role="group" aria-label="Участки пути">${r.legs.map((l, i) => `<button type="button" data-leg="${i}" aria-pressed="${state.leg === i}">Этаж ${l.f}</button>`).join('')}<button type="button" data-leg="all" aria-pressed="${state.leg === null}">Весь путь</button></div>` : '';
  out.innerHTML = `<div class="way-sum"><b>${r.min} мин</b><span>${r.meters} м пешком${r.legs.filter((l) => l.hop).map((l) => `, ${{ lift: 'лифт', esc: 'эскалатор', trav: 'траволатор' }[l.hop.t]}`).join('')}</span>
      <button type="button" class="way-share" id="route-share" aria-label="Скопировать ссылку на маршрут">${A.ICON.link}<span>Ссылка</span></button></div>${tabs}
    <ol class="way-steps">${r.steps.map((s, i) => `<li><button type="button" data-step="${i}"><span class="st-ico is-${s.ico}">${A.ICON[s.ico]}</span><span>${A.esc(s.t)}</span>${i === 0 || r.steps[i - 1].f !== s.f ? `<span class="lvl">${s.f}</span>` : ''}</button></li>`).join('')}</ol>`;
}
$('#route-result').addEventListener('click', async (e) => {
  const leg = e.target.closest('[data-leg]'), st = e.target.closest('[data-step]'), sh = e.target.closest('#route-share');
  const press = () => document.querySelectorAll('[data-leg]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.leg === (state.leg === null ? 'all' : String(state.leg)))));
  if (leg) { state.leg = leg.dataset.leg === 'all' ? null : +leg.dataset.leg; mall.showLeg(state.leg); press(); }
  if (st) { const s = state.route.steps[+st.dataset.step]; state.leg = s.leg; mall.showPoint(s.f, s.p); press(); document.querySelectorAll('[data-step]').forEach((b) => b.setAttribute('aria-current', String(b === st))); }
  if (sh) {
    writeHash();
    try { await navigator.clipboard.writeText(location.href); } catch { window.prompt('Ссылка на маршрут', location.href); return; }
    sh.querySelector('span').textContent = 'Скопировано'; setTimeout(() => { const q = $('#route-share span'); if (q) q.textContent = 'Ссылка'; }, 2000);
  }
});

try {
  mall = await createMall($('#map-mall'), { mode: 'full' });
  $('#map-loading').classList.add('is-done');
} catch (err) {
  console.warn(err);
  $('#map-mall').innerHTML = `<div class="mall-fallback"><div><p>Объёмная карта не запустилась в этом браузере. Откройте официальные планы:</p>
    <p style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">${[0, 1, 2].map((n) => `<a class="btn btn-signal" href="assets/plans/floor${n}.jpg" target="_blank">Этаж ${n}</a>`).join('')}</p></div></div>`;
}

if (mall) {
  mall.on('floor', (n) => { state.floor = n; setLift(n); renderStageFloor(); renderList(); writeHash(); });
  mall.on('select', showPass);
  mall.on('amen', showAmen);

  cats.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    state.cat = b.dataset.cat;
    cats.querySelectorAll('[data-cat]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    applyFilter();
  });
  const showA = (id) => { const a = A.amen.find((x) => x.id === id); mall.clearSelection({ silent: true }); state.sel = null; state.amen.add(a.group); syncLayers(); mall.showPoint(a.floor, a.p); showAmen(a); };
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (b) mall.select(b.dataset.id, +b.dataset.floor);
    const am = e.target.closest('button[data-amen]');
    if (am) showA(am.dataset.amen);
  });

  const layersEl = $('#map-layers');
  layersEl.innerHTML = A.AMEN_GROUPS.map(([g, label, ico]) =>
    `<button type="button" class="layer-btn" data-layer="${g}" aria-pressed="false"><span class="amen-ico is-${g}">${A.ICON[ico]}</span>${label}</button>`).join('');
  function syncLayers() {
    layersEl.querySelectorAll('[data-layer]').forEach((b) => b.setAttribute('aria-pressed', String(state.amen.has(b.dataset.layer))));
    mall.setAmenities([...state.amen]);
    writeHash();
  }
  layersEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-layer]');
    if (!b) return;
    const g = b.dataset.layer;
    state.amen.has(g) ? state.amen.delete(g) : state.amen.add(g);
    if (state.amen.has(g) && state.floor === null) mall.setFloor(0);
    syncLayers();
  });
  const q = $('#map-q');
  q.addEventListener('input', () => { state.q = q.value.trim(); applyFilter(); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const am = list.querySelector('[data-amen]'); const first = visibleItems()[0]; if (am) { am.click(); q.blur(); } else if (first) { mall.select(first.id); q.blur(); } }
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
    if (state.mode === 'route') { state.leg = null; mall.setFloor(null); } else { passBox.innerHTML = ''; mall.reset(); pad(); }
  });
  $('#route-open').addEventListener('click', () => (state.mode === 'route' ? closeRoute() : openRoute({ to: state.sel ? `${state.sel.item.id}@${state.sel.floor}` : state.to })));
  $('#route-close').addEventListener('click', closeRoute);
  $('#route-swap').addEventListener('click', () => { [state.from, state.to] = [state.to, state.from]; build(); });
  $('#route-lift').addEventListener('change', (e) => { state.lift = e.target.checked; build(); });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea')) return;
    if (e.key === 'Escape') { if (state.mode === 'route') closeRoute(); else if (state.sel) mall.clearSelection(); else { passBox.innerHTML = ''; pad(); } }
    if (/^[0-3]$/.test(e.key)) { if (state.mode === 'browse') mall.clearSelection(); mall.setFloor(+e.key); }
    if (e.key === '+' || e.key === '=') mall.zoom(0.7);
    if (e.key === '-') mall.zoom(1.43);
  });
  window.addEventListener('resize', pad);

  const open = (h) => {
    if (h.to && optOf(h.to)) { openRoute({ to: h.to, from: h.from && optOf(h.from) ? h.from : 'entry0', lift: h.lift }); return true; }
    if (h.shop && byId(h.shop)) { if (state.mode === 'route') closeRoute(); mall.select(h.shop, h.floor); return true; }
    return false;
  };
  const h = readHash();
  h.amen.filter((g) => A.AMEN_GROUPS.some(([x]) => x === g)).forEach((g) => state.amen.add(g));
  if (state.amen.size) syncLayers();
  if (h.cat && A.CATS[h.cat]) cats.querySelector(`[data-cat="${h.cat}"]`)?.click();
  pad();
  if (!open(h) && h.floor !== null && h.floor >= 0 && h.floor <= 3) mall.setFloor(h.floor);
  window.addEventListener('hashchange', () => open(readHash()));
  window.__mall = mall; window.__state = state;
}
renderStageFloor();
renderList();
