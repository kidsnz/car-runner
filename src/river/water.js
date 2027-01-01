import { FISH } from '../river-run.js';

// 画面にかかる水しぶき（SVG）。透き通った水の粒と、垂れていく筋。道の先は水ごしに見える。ルールは river-run.js の wet
const rnd = (() => { let a = 23; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
const r = (a, b) => a + (b - a) * rnd();
const smooth = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
const f = (v) => v.toFixed(1);

const P = (a, d) => `${f(Math.cos(a) * d)} ${f(Math.sin(a) * d)}`;
function blob(n, wob, sx = 1, sy = 1) { // 丸っこい水の粒
  const p = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, d = 46 * r(1 - wob, 1); return [Math.cos(a) * d * sx, Math.sin(a) * d * sy]; });
  const mid = (a, b) => `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`;
  return `M${mid(p.at(-1), p[0])}${p.map((q, i) => `Q${f(q[0])} ${f(q[1])} ${mid(q, p[(i + 1) % n])}`).join('')}Z`;
}
// ガラスに当たった水：芯のまわりに、長さも太さもばらばらの舌が伸びる。to の向き（画面の内側）へ長く、反対側は短い
function splash(to) {
  const n = 17, a = Array.from({ length: n }, (_, i) => (i + r(-0.36, 0.36)) / n * Math.PI * 2);
  let d = '', far = '';
  a.forEach((at, i) => {
    const next = a[(i + 1) % n] + (i === n - 1 ? Math.PI * 2 : 0), lean = 0.5 + 0.5 * Math.cos(at - to), long = rnd() < 0.55;
    const tip = (long ? r(28, 50) : r(20, 29)) * (0.62 + 0.5 * lean), pit = r(15, 21) * (0.8 + 0.25 * lean), w = (long ? 0.05 : 0.11) * r(0.8, 1.3);
    if (!i) d += `M${P(at - w * 2.4, tip * 0.72)}`;
    d += `Q${P(at - w, tip * 1.02)} ${P(at, tip)}Q${P(at + w, tip * 1.02)} ${P(at + w * 2, tip * 0.7)}Q${P((at + next) / 2, pit * 0.82)} ${i === n - 1 ? P(a[0] + Math.PI * 2 - 0.12, 28) : P(next - 0.1, pit * 1.25)}`;
    if (long && lean > 0.35) for (let k = 0, q = tip + r(4, 8); k < 2; k++, q += r(5, 11)) { const s = r(0.9, 2.6) / (k + 1); far += `<ellipse cx="${f(Math.cos(at) * q)}" cy="${f(Math.sin(at) * q)}" rx="${f(s * 1.9)}" ry="${f(s)}" transform="rotate(${f(at * 57.3)} ${f(Math.cos(at) * q)} ${f(Math.sin(at) * q)})"/>`; }
  });
  d += 'Z';
  return `<g fill="#f4ffff" fill-opacity=".62">${far}</g><path d="${d}" fill="#0b7f97" fill-opacity=".2" transform="translate(1 1.8)"/><path d="${d}" fill="url(#wet)"/>`
    + `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width=".9" stroke-dasharray="14 9 30 16 6 12"/>`
    + '<path d="M-13 -9Q-9 -16 0 -17" fill="none" stroke="#fff" stroke-opacity=".95" stroke-width="2.2" stroke-linecap="round"/>';
}
const drop = (d) => `<path d="${d}" fill="#0b6c86" fill-opacity=".28" transform="translate(2 5)"/><path d="${d}" fill="url(#wet)"/><path d="M-24 -14Q-18 -29 -2 -30" fill="none" stroke="#fff" stroke-opacity=".95" stroke-width="7" stroke-linecap="round"/><path d="M6 33Q24 29 29 12" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>`;
const DEFS = '<defs><radialGradient id="wet" cx=".42" cy=".4" r=".62"><stop offset="0" stop-color="#f6ffff" stop-opacity=".22"/><stop offset=".55" stop-color="#c9f7f8" stop-opacity=".4"/><stop offset="1" stop-color="#eaffff" stop-opacity=".78"/></radialGradient></defs>';

/** layer = 画面に重ねる要素 */
export function createWater(layer) {
  const bits = [];
  const add = (html, o) => { const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); el.setAttribute('viewBox', '-50 -50 100 100'); el.innerHTML = (bits.length ? '' : DEFS) + html; layer.append(el); bits.push({ el, ...o }); };
  // x は「水が来た側」を 1 とした横位置（-1〜1）。大きい順に並べ、量が少ないときは後ろから出さない
  const big = [[0.74, 44, 0.66, 2.9], [0.2, 20, 0.34, 2.6], [0.9, 80, 0.46, 3.6]];
  big.forEach(([x, y, size, to], i) => add(splash(to), { x, y, size, need: [0, 0.4, 0.4, 0.75, 0.75][i], wait: i * 0.03, fall: r(2, 5), turn: 0, run: 0.06, flip: true }));
  for (let i = 0; i < 54; i++) { const k = rnd() ** 2.2; add(drop(blob(8, 0.2)), { x: 1 - rnd() ** 0.85 * 1.95, y: r(3, 97), size: 0.012 + k * 0.075, need: i / 62, wait: r(0.02, 0.22), fall: k > 0.25 ? r(12, 46) : 0, turn: 0, run: 1.5 }); }
  let shown = false;
  const hide = () => { if (shown || !layer.hidden) { layer.hidden = true; shown = false; } };
  hide();
  return {
    hide,
    sync(run) {
      const w = run?.wet, left = run?.wetness || 0;
      if (!w || left <= 0) return hide();
      layer.hidden = false; shown = true;
      const t = run.t - w.t, W = innerWidth, H = innerHeight, base = Math.sqrt(W * H), side = w.side || (w.n % 2 ? 1 : -1), mid = w.side ? 1 : 0.9;
      for (const b of bits) {
        const on = w.k >= b.need;
        b.el.style.display = on ? '' : 'none'; if (!on) continue;
        const k = Math.min(1, Math.max(0, (t - b.wait) / 0.1)), slide = Math.max(0, t - 0.35) ** 1.6, px = b.size * base * (0.6 + 0.4 * w.k);
        const dry = smooth((1 - t / FISH.dry) / 0.55), s = (0.55 + 0.45 * k) * (1 + 0.2 * Math.sin(k * Math.PI)) * (0.7 + 0.3 * dry);
        b.el.style.width = b.el.style.height = `${f(px)}px`; b.el.style.opacity = (k * dry * 0.96).toFixed(3);
        const x = (0.5 + side * b.x * 0.5 * mid) * W - px / 2, y = (b.y + slide * b.fall) / 100 * H - px / 2;
        b.el.style.transform = `translate(${f(x)}px,${f(y)}px) rotate(${f(b.turn)}deg) scale(${(b.flip && side < 0 ? -s : s).toFixed(3)},${(s * (1 + Math.min(1.1, slide * 0.5) * (b.fall ? b.run : 0))).toFixed(3)})`;
      }
    },
  };
}
