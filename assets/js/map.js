import { createMall, FLOORS, buildLift } from './mall3d.js';

const A = window.AVIA;
const $ = (s) => document.querySelector(s);

const state = { floor: null, cat: 'all', q: '', sel: null, amen: new Set() };

/* ── Хэш: #shop=id&floor=n&cat=x&amen=wc,lift ── */
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  return { shop: p.get('shop'), floor: p.has('floor') ? +p.get('floor') : null, cat: p.get('cat'), amen: (p.get('amen') || '').split(',').filter(Boolean) };
}
function writeHash() {
  const p = new URLSearchParams();
  if (state.sel) p.set('shop', state.sel.item.id);
  if (state.floor !== null) p.set('floor', state.floor);
  if (state.cat !== 'all') p.set('cat', state.cat);
  if (state.amen.size) p.set('amen', [...state.amen].join(','));
  const h = p.toString();
  history.replaceState(null, '', h ? `#${h}` : location.pathname);
}

/* ── Категории ── */
const cats = $('#side-cats');
const present = A.CAT_ORDER.filter((c) => A.items.some((i) => i.cat === c));
cats.innerHTML = `<button class="chip" type="button" data-cat="all" aria-pressed="true">Все</button>` +
  present.map((c) => `<button class="chip" type="button" data-cat="${c}" aria-pressed="false">${A.CATS[c]}</button>`).join('');

/* ── Список ── */
const list = $('#side-list');
function visibleItems() {
  let items = state.q ? A.search(state.q) : [...A.items].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  if (state.cat !== 'all') items = items.filter((i) => i.cat === state.cat);
  return items;
}
function renderList() {
  const items = visibleItems();
  const groups = [];
  const floors = state.floor === null ? [0, 1, 2, 3] : [state.floor];
  for (const f of floors) {
    const inF = items.filter((i) => i.pos.some((p) => p[0] === f));
    if (inF.length) groups.push([f, inF]);
  }
  const total = groups.reduce((s, g) => s + g[1].length, 0);
  $('#side-title').textContent = state.floor === null ? 'Все этажи' : `Этаж ${state.floor}`;
  $('#side-count').textContent = total ? `${total} ${plural(total, 'место', 'места', 'мест')}` : '';
  $('#side-grip-text').textContent = state.floor === null ? 'Список мест' : `Этаж ${state.floor}: список мест`;
  // удобства в поиске: «туалет», «лифт», «метро», «паркинг»…
  const amenHits = state.q ? A.searchAmen(state.q) : [];
  let amenHTML = '';
  if (amenHits.length) {
    const rows = [];
    for (const g of amenHits) for (const f of g.floors) {
      if (state.floor !== null && f !== state.floor) continue;
      const n = A.amen.filter((a) => a.group === g.group && a.floor === f).length;
      rows.push(`<li class="side-amen"><button type="button" data-amen="${g.group}" data-floor="${f}"><span class="amen-ico is-${g.group}">${A.ICON[g.ico]}</span><b>${g.label}</b><small>${n} на плане</small><span class="lvls"><span class="lvl is-mute">${f}</span></span></button></li>`);
    }
    if (rows.length) amenHTML = `<li class="grp">Удобства</li>${rows.join('')}`;
  }
  if (!total && amenHTML) { list.innerHTML = amenHTML; return; }
  if (!total) {
    const f = FLOORS.find((x) => x.n === state.floor);
    list.innerHTML = `<li class="side-empty">${f && state.floor >= 2 && !state.q && state.cat === 'all'
      ? `На официальном плане этажа ${state.floor} пока нет подписей арендаторов. ${f.ghost ? 'Сам план ещё не опубликован.' : 'На схеме видны контуры помещений, лифты и паркинг.'}`
      : 'Ничего не нашли. Сбросьте категорию или попробуйте другое слово.'}</li>`;
    return;
  }
  list.innerHTML = amenHTML + groups.map(([f, its]) =>
    `<li class="grp"><span class="lvl">${f}</span>${FLOORS[f].note}</li>` +
    its.map((it) => `<li><button type="button" data-id="${it.id}" data-floor="${f}" aria-current="${!!state.sel && state.sel.item.id === it.id && state.sel.floor === f}">
      <b>${A.esc(it.name)}</b><small>${A.CATS[it.cat]}</small><span class="lvls">${A.lvls(it, 'is-mute')}</span></button></li>`).join('')
  ).join('');
}
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/* ── Шапка сцены ── */
function renderStageFloor() {
  const f = FLOORS.find((x) => x.n === state.floor);
  $('#sf-lvl').textContent = f ? f.n : '0–3';
  $('#sf-lvl').className = f && f.ghost ? 'lvl is-mute' : 'lvl';
  $('#sf-title').textContent = f ? f.title : 'Весь центр';
  $('#sf-note').textContent = f ? f.note : 'Нажмите на этаж в стопке или на панели';
}

/* ── Мобильная шторка ── */
const side = $('#side');
const grip = $('#side-grip');
grip.addEventListener('click', () => {
  const on = !side.classList.contains('is-open');
  side.classList.toggle('is-open', on);
  grip.setAttribute('aria-expanded', String(on));
});
const mobile = () => window.innerWidth <= 760;

/* ── Сцена ── */
const passBox = $('#map-pass');
let mall;
const setLift = buildLift($('#map-lift'), (n) => { mall.clearSelection(); mall.setFloor(n); });

function showPass(sel) {
  state.sel = sel;
  passBox.innerHTML = '';
  if (sel) {
    passBox.appendChild(A.pass(sel.item, sel.floor, {
      onClose: () => mall.clearSelection(),
      onFloor: (f) => mall.select(sel.item.id, f),
      onPick: (id, f) => mall.select(id, f),
      near: sel.near,
      share: true,
    }));
    if (mobile()) { side.classList.remove('is-open'); grip.setAttribute('aria-expanded', 'false'); }
  }
  if (!sel) mall.setPadding(0, 0);
  else if (mobile()) mall.setPadding(0, Math.min(passBox.offsetHeight, window.innerHeight * 0.6) - 40);
  else mall.setPadding(400, 0);
  renderList();
  writeHash();
  const cur = list.querySelector('[aria-current="true"]');
  if (cur) cur.scrollIntoView({ block: 'nearest' });
}

function applyFilter() {
  const q = state.q;
  const hits = q ? new Set(A.search(q).map((i) => i.id)) : null;
  const active = state.cat !== 'all' || hits;
  mall.setFilter(active ? (it) => (state.cat === 'all' || it.cat === state.cat) && (!hits || hits.has(it.id)) : null);
  renderList();
  writeHash();
}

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

  cats.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    state.cat = b.dataset.cat;
    cats.querySelectorAll('[data-cat]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    applyFilter();
  });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (b) mall.select(b.dataset.id, +b.dataset.floor);
    const am = e.target.closest('button[data-amen]');
    if (am) {
      state.amen.add(am.dataset.amen);
      syncLayers();
      mall.clearSelection();
      mall.setFloor(+am.dataset.floor);
      if (mobile()) { side.classList.remove('is-open'); grip.setAttribute('aria-expanded', 'false'); }
    }
  });

  // Слои удобств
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
  $('#z-in').addEventListener('click', () => mall.zoom(0.75));
  $('#z-out').addEventListener('click', () => mall.zoom(1.33));
  $('#z-reset').addEventListener('click', () => {
    document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.view === 'tilt')));
    mall.reset();
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea')) return;
    if (e.key === 'Escape' && state.sel) mall.clearSelection();
    if (/^[0-3]$/.test(e.key)) { mall.clearSelection(); mall.setFloor(+e.key); }
    if (e.key === '+' || e.key === '=') mall.zoom(0.75);
    if (e.key === '-') mall.zoom(1.33);
  });

  // начальное состояние из ссылки
  const h = readHash();
  h.amen.filter((g) => A.AMEN_GROUPS.some(([x]) => x === g)).forEach((g) => state.amen.add(g));
  if (state.amen.size) syncLayers();
  if (h.cat && A.CATS[h.cat]) cats.querySelector(`[data-cat="${h.cat}"]`)?.click();
  if (h.shop && A.items.some((i) => i.id === h.shop)) mall.select(h.shop, h.floor);
  else if (h.floor !== null && h.floor >= 0 && h.floor <= 3) mall.setFloor(h.floor);
  window.addEventListener('hashchange', () => {
    const n = readHash();
    if (n.shop && (!state.sel || state.sel.item.id !== n.shop)) mall.select(n.shop, n.floor);
  });
}
renderStageFloor();
renderList();
