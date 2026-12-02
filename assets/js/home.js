import { createMall, FLOORS, buildLift } from './mall3d.js';

const A = window.AVIA;
const $ = (s) => document.querySelector(s);

/* ── Герой ── */
const stage = $('#hero-mall');
const passBox = $('#hero-pass');
const hint = $('#hero-hint');
let mall = null;
const pending = [];
const whenMall = (fn) => (mall ? fn(mall) : pending.push(fn));

const setLift = buildLift($('#hero-lift'), (n) => whenMall((m) => { m.clearSelection(); m.setFloor(n); }));

function showPass(sel) {
  passBox.innerHTML = '';
  mall.setPadding(sel && window.innerWidth > 900 ? 380 : 0);
  if (!sel) return;
  passBox.appendChild(A.pass(sel.item, sel.floor, {
    mapHref: A.mapHref,
    onClose: () => mall.clearSelection(),
    onFloor: (f) => mall.select(sel.item.id, f),
    onPick: (id, f) => mall.select(id, f),
    near: sel.near,
    share: true,
  }));
}

createMall(stage, { mode: 'hero' })
  .then((m) => {
    mall = m;
    $('#hero-loading').classList.add('is-done');
    m.on('floor', (n) => {
      setLift(n);
      const f = FLOORS.find((x) => x.n === n);
      hint.textContent = n === null ? 'Нажмите на этаж, чтобы раскрыть его' : `${f.title}: ${f.note.toLowerCase()}`;
    });
    m.on('select', showPass);
    pending.splice(0).forEach((fn) => fn(m));
  })
  .catch((err) => {
    console.warn(err);
    stage.innerHTML = `<div class="mall-fallback"><div><p>Объёмная карта не запустилась в этом браузере.</p><p style="margin-top:12px"><a class="btn btn-signal" href="map.html">Открыть планы этажей</a></p></div></div>`;
  });

const pick = (it) => whenMall((m) => {
  m.select(it.id);
  if (window.innerWidth < 900) stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
A.finder($('#hero-q'), $('#hero-list'), pick);
document.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
  const it = A.items.find((x) => x.id === b.dataset.pick);
  if (it) { $('#hero-q').value = it.name; pick(it); }
}));

/* ── Табло ── */
const FILTERS = [['all', 'Все'], ['fashion', 'Одежда'], ['shoes', 'Обувь'], ['beauty', 'Косметика'], ['groceries', 'Продукты'], ['health', 'Аптеки и оптика'], ['services', 'Банки и услуги']];
const fEl = $('#board-filter');
fEl.innerHTML = FILTERS.map(([k, l], i) => `<button type="button" class="chip" data-cat="${k}" aria-pressed="${i === 0}">${l}</button>`).join('');
const body = $('#board-body');
const ROWS = 10;
// крупные и узнаваемые — первыми
const FEATURED = ['green', 'sela', 'd-and-f', 'megatop', 'befree', 'love-republic', 'zarina', 'inlek', 'mts', 'caprice', 'xistore', 'pizhon'];
function sorted(list) {
  return [...list].sort((a, b) => {
    const ia = FEATURED.indexOf(a.id), ib = FEATURED.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.name.localeCompare(b.name, 'ru');
  });
}
function renderBoard(cat, animate) {
  const list = sorted(cat === 'all' ? A.items : A.items.filter((i) => i.cat === cat));
  body.innerHTML = A.boardRows(list.slice(0, ROWS));
  $('#board-count').textContent = `Показано ${Math.min(ROWS, list.length)} из ${list.length}`;
  if (animate) A.flipIn(body, { stagger: 40, dur: 360 });
}
fEl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  fEl.querySelectorAll('[data-cat]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  renderBoard(b.dataset.cat, true);
});
body.addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-id]');
  if (tr) location.href = A.mapHref(A.items.find((x) => x.id === tr.dataset.id));
});
body.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { const tr = e.target.closest('tr[data-id]'); if (tr) { e.preventDefault(); tr.click(); } }
});
renderBoard('all', false);
A.boardClock($('#board-clock'));
const io = new IntersectionObserver(([en]) => {
  if (en.isIntersecting) { A.flipIn(body, { stagger: 60, dur: 520 }); io.disconnect(); }
}, { threshold: 0.35 });
io.observe($('.board'));

/* ── Журнал ── */
const order = { live: 0, soon: 1, news: 2, past: 3 };
const posters = [...A.journal].sort((a, b) => order[A.offerStatus(a)[0]] - order[A.offerStatus(b)[0]]).slice(0, 4);
$('#home-posters').innerHTML = posters.map((j) => A.posterHTML(j, `journal.html#${j.id}`)).join('');
