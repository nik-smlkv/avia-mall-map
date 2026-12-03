import { createMall, FLOORS, buildLift } from './mall3d.js?v=i20';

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
      hint.textContent = n === null ? 'Нажмите на этаж, чтобы раскрыть его' : `${f.title}: ${A.lower1(f.note)}`;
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
A.catBar($('#board-filter'), { count: false, onChange: (v) => renderBoard(v, true) });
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
  const list = sorted(A.items.filter((i) => A.inCat(i, cat)));
  body.innerHTML = A.boardRows(list.slice(0, ROWS));
  $('#board-count').textContent = `Показано ${Math.min(ROWS, list.length)} из ${list.length}`;
  if (animate) A.flipIn(body, { stagger: 40, dur: 360 });
}
A.boardClicks(body);
renderBoard('all', false);
A.boardClock($('#board-clock'));
const io = new IntersectionObserver(([en]) => {
  if (en.isIntersecting) { A.flipIn(body, { stagger: 60, dur: 520 }); io.disconnect(); }
}, { threshold: 0.35 });
io.observe($('.board'));

/* ── Акции и новости ── */
const posters = A.offers().slice(0, 4);
$('#home-posters').innerHTML = posters.map(A.posterHTML).join('');
$('#offers').hidden = !posters.length;
