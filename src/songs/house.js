import { hexToHsl } from '../paint.js';

// ハウス。色が曲になる：車体の色合い → 調、屋根 → 主旋律の音色、ホイール → ハイハットの刻み
const I = [0, 4, 7, 11], II = [2, 5, 9, 12], III = [4, 7, 11, 14], IV = [5, 9, 12, 16], V = [7, 11, 14, 17], VI = [9, 12, 16, 19];
const LAPS = [ // 満タンになるたびに次の進行へ
  [VI, IV, I, V],
  [IV, V, III, VI],
  [II, V, I, VI],
  [IV, III, II, V],
];
const STAB = [0, 3, 6, 10, 13];
const HATS = ['..x...x...x...x.', '..x..xx...x..xx.', 'x.x.x.x.x.x.x.x.', 'xxx.xxx.xxx.xxx.'];
const LEADS = [ // 五音の並び（null は休み）。1小節8つ
  [12, null, 16, 19, null, 21, 19, null], [24, null, 21, null, 19, 16, null, 14],
  [19, 21, null, 24, null, 21, 19, 16], [14, null, 16, null, 19, null, 12, null],
];
const VOICES = [['triangle', 5200], ['square', 1900], ['sawtooth', 2600], ['sine', 9000]];
const hue = (hex, parts) => Math.floor(hexToHsl(hex).h / 360 * parts) % parts;

// スター：明るい三和音だけで、半小節ごとに上へのぼる
const T = (r) => [r, r + 4, r + 7, r + 12];
const STAR = [ // [コードの根, …] 半小節ずつ8つ
  [0, 5, 7, 5, 0, 5, 10, 7], [0, 7, 5, 7, 0, 7, 10, 12],
  [5, 7, 0, 0, 5, 7, 10, 12], [0, 10, 5, 0, 0, 10, 5, 7],
];
const HOOK = [ // コードの何番目の音か（4 = 1オクターブ上の根）。1小節16
  '3.3.2.34..3.2...', '4..4..4.3.2.3.4.',
];

function normal(n, t, s, kit) {
  const i = n % 16, bar = s.bar % 4, chord = LAPS[s.lap % LAPS.length][bar];
  const root = 57 + s.key; // ラ3
  const { hz } = kit;

  if (i % 4 === 0 && !s.air) { kit.kick(t); kit.duck(t); }
  if (HATS[hue(s.paint.wheels, 4)][i] === 'x' || s.dash) kit.hat(t, i % 4 === 2 ? 0.17 : 0.1, i % 4 === 2 ? 0.09 : 0.04);
  if (i === 4 || i === 12) kit.clap(t);
  if (i % 4 === 2 || i === 15) {
    const f = hz(root - 24 + (chord[0] > 7 ? chord[0] - 12 : chord[0]));
    kit.note({ t, freq: f, type: 'sawtooth', dur: 0.2, peak: 0.34, cut: [900, 220], q: 3, duck: true });
    kit.note({ t, freq: f * 2, type: 'square', dur: 0.12, peak: 0.07, cut: 1400, duck: true });
  }
  if (STAB.includes(i)) {
    chord.forEach((c, k) => {
      for (const d of [-7, 7]) kit.note({ t, freq: hz(root + c), detune: d, dur: 0.26, peak: 0.08, cut: [2600 + s.build * 500, 600], q: 1.5, pan: (k - 1.5) * 0.35, duck: true });
    });
  }
  const c = chord[[0, 2, 1, 3][n % 4]] + 12;
  kit.note({ t, freq: hz(root + c), type: 'square', dur: 0.11, peak: i % 4 === 0 ? 0.13 : 0.09, cut: [3200, 1200], pan: n % 2 ? 0.45 : -0.45, duck: true });
  if (i % 2 === 0) {
    const p = LEADS[(bar + s.lap) % 4][i / 2];
    if (p !== null) {
      const [type, cut] = VOICES[hue(s.paint.roof, 4)];
      kit.note({ t, freq: hz(root + 12 + p), type, dur: 0.34, peak: 0.22, attack: 0.008, cut });
      kit.note({ t: t + 0.37, freq: hz(root + 12 + p), type, dur: 0.2, peak: 0.06, cut, pan: 0.6 }); // こだま
    }
  }
  // ゲージで煽る：1 = 裏のハット、2 = 高いベル、3 = 上がっていくスネア
  if (s.rise) kit.noise({ t, dur: 0.7, peak: 0.14, attack: 0.01, cut: [9000, 1500], kind: 'bandpass' });
  if (s.build >= 1 && i % 2 === 1) kit.hat(t, 0.08, 0.03);
  if (s.build >= 2 && i % 4 === 2) kit.note({ t, freq: hz(root + 24 + chord[(n >> 2) % 4]), type: 'sine', dur: 0.4, peak: 0.1, pan: -0.5 });
  if (s.build >= 3) {
    const up = n % 32;
    if (up % (up < 16 ? 2 : 1) === 0) kit.noise({ t, dur: 0.07, peak: 0.07 + up * 0.005, cut: 1200 + up * 130, kind: 'bandpass', q: 1.2 });
  }
}

function star(n, t, s, kit) {
  const i = n % 16, bar = s.bar % 4, half = bar * 2 + (i >> 3);
  const chord = T(STAR[s.lap % 4][half]);
  const root = 57 + s.key;
  const { hz } = kit;

  if (s.from === 0) { // 入り：大きなシンバルと、かけ上がる音
    kit.noise({ t, dur: 1.6, peak: 0.34, cut: [9000, 3000], kind: 'highpass' });
    for (let k = 0; k < 8; k++) kit.note({ t: t + k * 0.045, freq: hz(root + 12 + T(0)[k % 4] + 12 * (k >> 2)), type: 'square', dur: 0.16, peak: 0.16, cut: 6000, pan: k / 4 - 0.9 });
  }
  // 倍の速さで跳ねるドラム
  if (i % 4 === 0 && !s.air) { kit.kick(t, 0.85); kit.duck(t, 0.45, 0.13); }
  if (i % 4 === 2) { kit.clap(t, 0.2); kit.hat(t, 0.2, 0.1); }
  kit.hat(t, i % 2 ? 0.07 : 0.12, 0.03);
  if (bar === 3 && i >= 12) kit.clap(t, 0.22 + (i - 12) * 0.03); // 4小節ごとの合いの手
  // 1オクターブで跳ねるベース
  if (i % 2 === 0) {
    const f = hz(root - 24 + (chord[0] > 7 ? chord[0] - 12 : chord[0]) + (i % 4 ? 12 : 0));
    kit.note({ t, freq: f, dur: 0.13, peak: 0.36, cut: [1600, 400], q: 2, duck: true });
    kit.note({ t, freq: f * 2, type: 'square', dur: 0.1, peak: 0.08, cut: 2200 });
  }
  // 裏を突く厚いコード
  if (i % 4 === 2 || i % 8 === 5) for (let k = 0; k < 3; k++) {
    for (const d of [-12, 12]) kit.note({ t, freq: hz(root + 12 + chord[k]), detune: d, dur: 0.15, peak: 0.085, cut: [6500, 1800], pan: d / 20 });
  }
  // きらきら：上って下りる
  const up = [0, 1, 2, 3, 2, 1, 2, 3][n % 8];
  kit.note({ t, freq: hz(root + 24 + chord[up] + (n % 16 > 7 ? 12 : 0)), type: 'square', dur: 0.08, peak: 0.075, cut: 8000, pan: n % 2 ? 0.7 : -0.7 });
  // 主旋律：屋根の色の音色に、1オクターブ上を重ねて太く
  const h = HOOK[(bar + s.lap) % 2][i];
  if (h !== '.') {
    const p = h === '4' ? chord[1] + 12 : chord[h];
    const [type] = VOICES[hue(s.paint.roof, 4)];
    kit.note({ t, freq: hz(root + 12 + p), type, dur: 0.24, peak: 0.24, attack: 0.006, cut: 6500 });
    kit.note({ t, freq: hz(root + 24 + p), type: 'triangle', dur: 0.2, peak: 0.12, attack: 0.006 });
  }
}

export const house = {
  name: 'ハウス',
  bpm: 122,
  swing: 0.12,
  key: (paint) => (paint ? ((hue(paint.body, 12) + 6) % 12) - 6 : 0), // ラを中心に上下
  step(n, t, s, kit) { (s.star ? star : normal)(n, t, s, kit); },
};
