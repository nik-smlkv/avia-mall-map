/* Удобства, входы и связи между этажами. Что где есть — по пиктограммам официальных планов. */
(function () {
  const A = (window.AVIA = window.AVIA || {});
  A.AMEN_TYPES = {
    wc: { group: 'wc', label: 'Туалет', ico: 'wc' },
    access: { group: 'wc', label: 'Туалет для людей с инвалидностью', ico: 'access' },
    baby: { group: 'wc', label: 'Комната матери и ребёнка', ico: 'baby' },
    lift: { group: 'lift', label: 'Лифт', ico: 'lift' },
    esc: { group: 'esc', label: 'Эскалатор', ico: 'esc' },
    trav: { group: 'esc', label: 'Траволатор', ico: 'trav' },
    metro: { group: 'exit', label: 'Выход к метро «Аэродромная»', ico: 'metro' },
    exit: { group: 'exit', label: 'Выход на улицу', ico: 'exit' },
    parking: { group: 'exit', label: 'Вход с паркинга', ico: 'parking' },
  };
  A.AMEN_GROUPS = [
    ['exit', 'Входы', 'exit'],
    ['wc', 'Туалеты', 'wc'],
    ['lift', 'Лифты', 'lift'],
    ['esc', 'Эскалаторы', 'esc'],
  ];
  // Положения берутся из geo.js (планы БТИ, метры). На страницах без карты geo.js не подключён:
  // там хватает списка «что на каком этаже есть», чтобы работал поиск по словам «туалет», «лифт», «метро».
  const G = window.AVIA_GEO;
  const list = [];
  if (G) {
    G.entries.forEach((e, i) => list.push({ type: e.t === 'main' ? 'exit' : e.t, floor: e.f, p: e.p, name: e.name, key: `entry${i}` }));
    G.amen.forEach((a, i) => list.push({ type: 'wc', floor: a.f, p: a.c, name: a.baby ? 'Туалет, комната матери и ребёнка' : 'Туалет', key: `wc${i}` }));
    G.links.forEach((l, i) => Object.entries(l.at).forEach(([f, p]) => list.push({ type: l.t, floor: +f, p, name: l.name, key: l.t === 'lift' ? `lift${i}@${f}` : null })));
  } else {
    [['metro', 0], ['exit', 0], ['exit', 1], ['parking', 1], ['parking', 2], ['wc', 0], ['wc', 1], ['wc', 2], ['lift', 0], ['lift', 1], ['lift', 2], ['esc', 0], ['esc', 1], ['esc', 2], ['trav', 0], ['trav', 1]]
      .forEach(([type, floor]) => list.push({ type, floor }));
  }
  A.amen = list.map((a, i) => ({ ...A.AMEN_TYPES[a.type], id: `${a.type}-${a.floor}-${i}`, ...a }));

  const KEYS = {
    wc: ['туалет', 'уборн', 'санузел', 'wc', 'комната матери', 'пеленал', 'мать и ребен', 'матери'],
    lift: ['лифт'],
    esc: ['эскалатор', 'траволатор', 'лестниц', 'подняться'],
    exit: ['выход', 'вход', 'метро', 'аэродромн', 'паркинг', 'парковк', 'стоянк'],
  };
  const PARK_KEYS = ['паркинг', 'парковк', 'стоянк', 'машин', 'автомоб', 'припарк'];
  A.isParkQuery = (q) => { const n = (q || '').toLowerCase().trim(); return n.length >= 3 && PARK_KEYS.some((k) => k.startsWith(n) || n.startsWith(k)); };
  A.searchAmen = function (q) {
    const n = (q || '').toLowerCase().replace(/ё/g, 'е').trim();
    if (n.length < 3) return [];
    return A.AMEN_GROUPS.filter(([g]) => KEYS[g].some((k) => k.startsWith(n) || n.startsWith(k) || k.includes(n)))
      .map(([g, label, ico]) => ({ group: g, label, ico, floors: [...new Set(A.amen.filter((a) => a.group === g).map((a) => a.floor))].sort() }));
  };
})();
