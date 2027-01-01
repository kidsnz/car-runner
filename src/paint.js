// 車の色：見本（PRESETS）と、部品ごとの自由な色。ブラウザーに保存する。

export const PARTS = [
  { id: 'body', label: '車体' },
  { id: 'roof', label: '屋根' },
  { id: 'wheels', label: 'ホイール' },
];

// 仮の見本。ここを書き換えるだけで一覧が変わる。
export const PRESETS = [
  { name: '朱と白', body: '#e8432e', roof: '#f6f1e7', wheels: '#f6f1e7' },
  { name: '黄と黒', body: '#f7c325', roof: '#1d1d1f', wheels: '#1d1d1f' },
  { name: '空と紺', body: '#58b8ea', roof: '#1f3266', wheels: '#f2f4f7' },
  { name: '若葉と桃', body: '#58b368', roof: '#ffb3c1', wheels: '#ffe9a8' },
  { name: '桃と赤', body: '#ff8fab', roof: '#c1121f', wheels: '#fff0f3' },
  { name: '紫と橙', body: '#6a4bc4', roof: '#ff8a1f', wheels: '#ffd166' },
  { name: '白と青', body: '#f4f4f0', roof: '#2456d6', wheels: '#2456d6' },
  { name: '黒と緑', body: '#26272b', roof: '#3ddc84', wheels: '#3ddc84' },
];

const KEY = 'car-runner:paint';
const HEX = /^#[0-9a-f]{6}$/i;

export const pick = ({ body, roof, wheels }) => ({ body, roof, wheels });

export function loadPaint(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    // 塗る場所が増えても、選んだ色は残す。足りない場所だけ見本の色にする
    if (saved && PARTS.some((p) => HEX.test(saved[p.id]))) return pick(Object.fromEntries(PARTS.map((p) => [p.id, HEX.test(saved[p.id]) ? saved[p.id] : PRESETS[0][p.id]])));
  } catch { /* 保存が壊れている・使えないときは見本の1つ目 */ }
  return pick(PRESETS[0]);
}

export function savePaint(paint, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(pick(paint))); } catch { /* 保存できなくても遊べる */ }
}

// 色相 0-360 / 鮮やかさ 0-100 / 明るさ 0-100
export function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  if (!d) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: s * 100, l: l * 100 };
}
