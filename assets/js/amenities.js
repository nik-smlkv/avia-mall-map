/* Удобства, входы и связи между этажами — сняты с пиктограмм официальных планов
   (координаты в той же системе 800×722, что и магазины). */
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
    parking: { group: 'exit', label: 'Выход на паркинг', ico: 'parking' },
  };
  A.AMEN_GROUPS = [
    ['exit', 'Входы', 'exit'],
    ['wc', 'Туалеты', 'wc'],
    ['lift', 'Лифты', 'lift'],
    ['esc', 'Эскалаторы', 'esc'],
  ];
  // [тип, этаж, x, y]
  A.amen = [
    ['metro', 0, 84, 39], ['exit', 0, 652, 404], ['exit', 0, 107, 680],
    ['esc', 0, 499, 178], ['esc', 0, 239, 308], ['esc', 0, 345, 298], ['esc', 0, 478, 514], ['trav', 0, 311, 406],
    ['lift', 0, 560, 183], ['lift', 0, 564, 404], ['lift', 0, 102, 438],
    ['wc', 0, 560, 152], ['wc', 0, 600, 383], ['access', 0, 560, 132], ['access', 0, 584, 383], ['baby', 0, 618, 383],

    ['parking', 1, 343, 74], ['parking', 1, 133, 533], ['parking', 1, 627, 533],
    ['esc', 1, 498, 183], ['esc', 1, 239, 310], ['esc', 1, 348, 298], ['esc', 1, 366, 406], ['esc', 1, 482, 518], ['trav', 1, 328, 406],
    ['lift', 1, 559, 185], ['lift', 1, 563, 404], ['lift', 1, 102, 437], ['lift', 1, 102, 469],
    ['wc', 1, 559, 149], ['wc', 1, 600, 384], ['access', 1, 559, 131], ['access', 1, 584, 384], ['baby', 1, 617, 384],

    ['parking', 2, 625, 515],
    ['esc', 2, 500, 178], ['esc', 2, 368, 402],
    ['lift', 2, 561, 181], ['lift', 2, 565, 400],
    ['wc', 2, 561, 145], ['wc', 2, 603, 380], ['access', 2, 561, 127], ['access', 2, 586, 380], ['baby', 2, 619, 380],
  ].map(([type, floor, x, y], i) => ({ id: `${type}-${floor}-${i}`, type, floor, x, y, ...A.AMEN_TYPES[type] }));

  // Вертикальные связи: лифты и эскалаторы, которые стоят друг над другом
  A.links = [
    { kind: 'lift', x: 560, y: 183, from: 0, to: 2 },
    { kind: 'lift', x: 564, y: 404, from: 0, to: 2 },
    { kind: 'lift', x: 102, y: 438, from: 0, to: 1 },
    { kind: 'esc', x: 239, y: 309, from: 0, to: 1 },
    { kind: 'esc', x: 346, y: 298, from: 0, to: 1 },
    { kind: 'esc', x: 499, y: 180, from: 0, to: 2 },
    { kind: 'esc', x: 480, y: 516, from: 0, to: 1 },
    { kind: 'esc', x: 367, y: 404, from: 1, to: 2 },
  ];

  const KEYS = {
    wc: ['туалет', 'уборн', 'санузел', 'wc', 'комната матери', 'пеленал', 'мать и ребен', 'матери'],
    lift: ['лифт'],
    esc: ['эскалатор', 'траволатор', 'лестниц', 'подняться'],
    exit: ['выход', 'вход', 'метро', 'аэродромн', 'паркинг', 'парковк', 'стоянк'],
  };
  A.searchAmen = function (q) {
    const n = (q || '').toLowerCase().replace(/ё/g, 'е').trim();
    if (n.length < 3) return [];
    return A.AMEN_GROUPS.filter(([g]) => KEYS[g].some((k) => k.startsWith(n) || n.startsWith(k) || k.includes(n)))
      .map(([g, label, ico]) => ({ group: g, label, ico, floors: [...new Set(A.amen.filter((a) => a.group === g).map((a) => a.floor))].sort() }));
  };
})();
