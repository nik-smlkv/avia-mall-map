// Проверка имён на карте: каждое имя и логотип целиком лежат на полу своего помещения и не касаются стен и друг друга.
// Независимо от расчёта карты: берём настоящую модель и в точках рамки имени через каждые 1,5 px смотрим, что ближе к камере. Это должен быть пол (или крышка островка) этого магазина.
// Запуск при работающем сайте: node tools/test_names.mjs [адрес]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const base = process.argv[2] || 'http://localhost:8732', exe = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => p && fs.existsSync(p));
if (!exe) { console.log('Не нашёл Chrome. Укажите путь в переменной CHROME'); process.exit(2); }
const port = 9900 + Math.floor(Math.random() * 90), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'names-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ch = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--hide-scrollbars', '--no-first-run', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
let t; for (let i = 0; i < 80 && !t; i++) { await sleep(250); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map(), errs = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)(m.result || m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'ошибка на странице'); return r.result.value; };
await send('Runtime.enable'); await send('Page.enable');

const CHECK = (rest) => `(async () => {
  const T = await import('three'), m = window.__mall, box = m.renderer.domElement.getBoundingClientRect();
  if (${rest}) { for (let i = 0; i < 120 && !m.settled; i++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 400)); } else await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  m.scene.updateMatrixWorld(true);
  // все треугольники модели проецируем на экран и раскладываем по клеткам 16 px; ближайший к камере в точке и есть то, что там видно
  const list = m.names(), bad = [], W = box.width, H = box.height, Q = 16, gx = Math.ceil(W / Q), gy = Math.ceil(H / Q), cells = Array.from({ length: gx * gy }, () => []), tri = [], own = [], v = new T.Vector3(), im = new T.Matrix4();
  const addMesh = (o, mat) => {
    const pos = o.geometry.attributes.position, ix = o.geometry.index, n = pos.count, P = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mat).project(m.camera); P[i * 3] = (v.x + 1) / 2 * W; P[i * 3 + 1] = (1 - v.y) / 2 * H; P[i * 3 + 2] = v.z; }
    const N = ix ? ix.count : n;
    for (let i = 0; i < N; i += 3) {
      const a = (ix ? ix.getX(i) : i) * 3, b = (ix ? ix.getX(i + 1) : i + 1) * 3, c = (ix ? ix.getX(i + 2) : i + 2) * 3;
      if (P[a + 2] > 1 || P[b + 2] > 1 || P[c + 2] > 1) continue;
      const x0 = Math.min(P[a], P[b], P[c]), x1 = Math.max(P[a], P[b], P[c]), y0 = Math.min(P[a + 1], P[b + 1], P[c + 1]), y1 = Math.max(P[a + 1], P[b + 1], P[c + 1]);
      if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) continue;
      const k = tri.length; tri.push([P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]]); own.push(o);
      for (let y = Math.max(0, Math.floor(y0 / Q)); y <= Math.min(gy - 1, Math.floor(y1 / Q)); y++) for (let x = Math.max(0, Math.floor(x0 / Q)); x <= Math.min(gx - 1, Math.floor(x1 / Q)); x++) cells[y * gx + x].push(k);
    }
  };
  m.scene.traverseVisible((o) => { if (!o.isMesh || o.renderOrder > 3) return; if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); addMesh(o, im.premultiply(o.matrixWorld)); } else addMesh(o, o.matrixWorld); });
  const seen = (x, y) => {
    let z = 1e9, r = null;
    for (const k of cells[Math.min(gy - 1, Math.floor(y / Q)) * gx + Math.min(gx - 1, Math.floor(x / Q))]) {
      const t = tri[k], d = (t[4] - t[7]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[1] - t[7]); if (Math.abs(d) < 1e-9) continue;
      const a = ((t[4] - t[7]) * (x - t[6]) + (t[6] - t[3]) * (y - t[7])) / d, b = ((t[7] - t[1]) * (x - t[6]) + (t[0] - t[6]) * (y - t[7])) / d, c = 1 - a - b;
      if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
      const q = a * t[2] + b * t[5] + c * t[8]; if (q < z) { z = q; r = own[k]; }
    }
    return r;
  };
  let pts = 0;
  for (const n of list) {
    const b = n.box, nx = Math.max(4, Math.ceil((b[2] - b[0]) / 1.5)), ny = Math.max(4, Math.ceil((b[3] - b[1]) / 1.5)); let wrong = 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const x = b[0] + (b[2] - b[0]) * i / nx, y = b[1] + (b[3] - b[1]) * j / ny; pts++; if (x < 0 || y < 0 || x >= W || y >= H) { if (${rest}) wrong++; } else if (seen(x, y) !== n.mesh) wrong++; }
    if (wrong) bad.push(n.id + '/' + n.floor + ': ' + wrong + ' из ' + (nx + 1) * (ny + 1));
  }
  // буквы не шире своей рамки: иначе край имени срезается
  let cut = 0; document.querySelectorAll('.unit-sign').forEach((e) => { if (e.style.display === 'none') return; const s = e.querySelector('svg'); if (!s) return; const v = s.viewBox.baseVal, L = s.querySelector('g') ? v.height : v.width; s.querySelectorAll('text').forEach((x) => { if (x.getComputedTextLength() > L + 14) { cut++; bad.push('срезано: ' + x.textContent + ' ' + Math.round(x.getComputedTextLength()) + ' > ' + Math.round(L)); } }); });
  let cross = 0; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i].box, b = list[j].box; if (a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]) cross++; }
  const em = list.filter((n) => n.em).map((n) => n.em).sort((a, b) => a - b);
  return { pts, cost: m.nameCost, n: list.length, logos: list.length - em.length, bad, cross, min: em.length ? +em[0].toFixed(1) : null, mid: em.length ? +em[em.length >> 1].toFixed(1) : null };
})()`;
let total = 0, fails = 0, points = 0, go = 0;
const check = async (name) => { const r = await js(CHECK(true)); total += r.n; points += r.pts; fails += r.bad.length + r.cross; console.log(`${r.bad.length || r.cross ? 'ОШИБКА' : 'ok'}  ${name}: имён ${r.n}, логотипов ${r.logos}, буквы от ${r.min} px, середина ${r.mid} px, расчёт ${r.cost} мс${r.bad.length ? `; вышли: ${r.bad.join(', ')}` : ''}${r.cross ? `; пересечений ${r.cross}` : ''}`); };
const open = async (w, h, url) => {
  const phone = w < 900; await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: phone ? 2 : 1, mobile: phone }); await send('Emulation.setTouchEmulationEnabled', { enabled: phone });
  await send('Page.navigate', { url: base + url.replace('.html#', `.html?t=${++go}#`) }); for (let i = 0; i < 80; i++) { await sleep(250); if (await js('!!(window.__mall && window.__mall.settled)').catch(() => false)) break; } await sleep(1800);
};
const turn = (az, pol, k = 1) => js(`(() => { const m = __mall, t = m.controls.target, c = m.camera.position, r = c.distanceTo(t) * ${k}, a = ${az}, p = ${pol}; c.set(t.x + r * Math.sin(p) * Math.sin(a), t.y + r * Math.cos(p), t.z + r * Math.sin(p) * Math.cos(a)); m.controls.update(); })()`);
const shift = (x, z) => js(`(() => { const m = __mall; m.controls.target.x += ${x}; m.camera.position.x += ${x}; m.controls.target.z += ${z}; m.camera.position.z += ${z}; m.controls.update(); })()`);

for (const [w, h] of [[1440, 900], [1920, 1080], [1024, 768], [768, 1024], [390, 844], [360, 740]]) for (const f of [0, 1, 2]) {
  await open(w, h, `/map.html#floor=${f}`); const tag = `${w}×${h}, этаж ${f}`;
  await check(`${tag}, общий вид`);
  if (f === 2 || w === 1920 || w === 360) continue;
  for (const k of [0.6, 0.6]) { await js(`__mall.zoom(${k})`); await sleep(600); await check(`${tag}, ближе`); }
  await shift(-40, -20); await check(`${tag}, сдвиг`);
  await turn(0.7, 0.9); await check(`${tag}, поворот 40°`);
  await turn(-1.9, 1.1, 1.4); await check(`${tag}, поворот −109°, низкая камера`);
  await js(`__mall.setView('top')`); await sleep(1200); await check(`${tag}, сверху`);
}
for (const [w, h] of [[1440, 900], [390, 844]]) {
  for (const u of ['/map.html#floor=0&cat=fashion', '/map.html#floor=1&cat=fashion', '/map.html#deals=1&floor=0', '/map.html#floor=1&shop=sela', '/map.html#from=entry0&to=green', '/map.html#floor=0&amen=wc']) { await open(w, h, u); await check(`${w}×${h} ${u}`); }
}
// в движении: снимаем карту на ходу, пока камера летит, приближается и поворачивается
let mn = 0, mb = 0; const worst = [];
for (const [w, h] of [[1440, 900], [390, 844]]) {
  await open(w, h, '/map.html#floor=0');
  for (const act of ['__mall.zoom(0.5)', '__mall.zoom(0.6)', '__mall.zoom(2.6)', '__mall.setFloor(1)', `__mall.setView('top')`, `__mall.setView('3d')`, `__mall.select('zarina')`, '__mall.clearSelection(); __mall.setFloor(0)']) { await js(`${act}; 1`); for (let i = 0; i < 6; i++) { await sleep(90); const r = await js(CHECK(false)); mn += r.n; mb += r.bad.length; if (r.bad.length) worst.push(`${w} ${act}: ${r.bad.slice(0, 3).join(', ')}`); } await sleep(700); }
}
console.log(`В движении: имён ${mn}, задели край ${mb}${worst.length ? `\n  ${worst.slice(0, 12).join('\n  ')}` : ''}`);
console.log(`\nПроверено имён: ${total} (${points} точек), нарушений: ${fails}${errs.length ? `, ошибок на странице: ${errs.length}\n${errs.join('\n')}` : ', ошибок на странице нет'}`);
ws.close(); ch.kill(); await sleep(400); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
process.exit(fails || errs.length ? 1 : 0);
