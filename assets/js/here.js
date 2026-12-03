/* «Где я»: координаты телефона → метры плана. Координаты никуда не отправляются и не сохраняются.
   Привязка плана к местности — по контуру здания в OpenStreetMap, точность 2–8 м. Сам GPS на улице ошибается
   на 5–15 м, внутри здания на 20–60 м, поэтому внутри место уточняет посетитель. */
const LAT0 = 53.86705, LON0 = 27.5489, KY = 111195, KX = 111320 * Math.cos(LAT0 * Math.PI / 180);
export const CENTER = [53.867864, 27.54837];
export function toPlan(lat, lon) {
  const e = (lon - LON0) * KX + 2.4, n = (lat - LAT0) * KY + 101.2;
  return [0.528 * e + 0.849 * n - 79.16, 0.849 * e - 0.528 * n + 70.89];
}
export function toGeo([x, y]) {
  const u = x + 79.16, v = y - 70.89;
  return [LAT0 + (-101.2 + 0.849 * u - 0.528 * v) / KY, LON0 + (-2.4 + 0.528 * u + 0.849 * v) / KX];
}
// сколько метров от точки до прямоугольника здания; 0 — внутри
export const outside = ([x, y], b) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));

// Несколько секунд слушаем датчик и берём самое точное показание
export function locate({ good = 12, wait = 7000, limit = 20000 } = {}) {
  return new Promise((ok, no) => {
    if (!('geolocation' in navigator) || !window.isSecureContext) return no(new Error('none'));
    let best = null, t1 = null;
    const end = (fn, v) => { navigator.geolocation.clearWatch(id); clearTimeout(t1); clearTimeout(t2); fn(v); };
    const id = navigator.geolocation.watchPosition((g) => {
      const c = { lat: g.coords.latitude, lon: g.coords.longitude, acc: g.coords.accuracy };
      if (!best || c.acc < best.acc) best = c;
      if (best.acc <= good) end(ok, best); else t1 ||= setTimeout(() => end(ok, best), wait);
    }, (e) => (best ? null : end(no, new Error(e.code === 1 ? 'denied' : 'weak'))), { enableHighAccuracy: true, timeout: limit, maximumAge: 0 });
    const t2 = setTimeout(() => (best ? end(ok, best) : end(no, new Error('weak'))), limit);
  });
}
