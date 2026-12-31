import { hexToHsl } from '../paint.js';

// D&B。ふだん：暗い和音とうなるベース。満タン（スター）：同じ音のまま長調に開けて、明るい合唱に。車体の色合い → 調
const BPM = 172, STAR_TEMPO = 1.08; // もともと速いので、スターでも少しだけ上げる
const LEN = 60 / BPM / 4, STAR_LEN = LEN / STAR_TEMPO; // 16分音符の秒数
const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11];
const deg = (scale, d) => scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7); // 音階の何番目か → 半音
const fold = (midi, low) => low + ((((midi - low) % 12) + 12) % 12); // low から1オクターブの中へ
const power = (row, i) => (row[i] === '.' ? 0 : +row[i] / 9);
const pick = (list, k) => list[k % list.length];

// ── ふだん ──
// 満タンになるたびに次の進行へ（音階の番号。1つの和音で2小節）
const LAPS = [[0, 5, 3, 4], [3, 0, 5, 6], [5, 6, 0, 2], [0, 6, 5, 4]];
// ベースの2小節：[位置, 和音の根音から音階で何段, 長さ]
const BASS = [
  [[0, 0, 6], [6, 0, 2], [10, 0, 4], [14, 4, 2], [16, 0, 6], [22, 7, 2], [26, 6, 3], [29, 4, 3]],
  [[0, 0, 3], [3, 0, 3], [6, 7, 4], [10, 4, 6], [16, 0, 3], [19, 0, 3], [22, 2, 4], [26, -1, 6]],
  [[0, 0, 10], [10, 4, 2], [12, 6, 4], [16, 7, 6], [22, 4, 4], [26, 0, 6]],
  [[0, 0, 2], [4, 7, 2], [6, 0, 4], [10, 6, 2], [12, 4, 4], [16, 0, 2], [20, 7, 2], [22, 0, 4], [26, 4, 3], [29, -1, 3]],
];
// ドラム。数字は強さ（9 が最大）。キックは偶数の位置だけ（duck が重ならないように）
const KICKS = ['9.........8.....', '9.6.......8.....', '9.........8...5.', '9.....6...8.....'];
const SNARES = ['....9..2.2..9..2', '....9..2.3..9.2.', '....9....2.29..3'];
const FILLS = ['....9..2.4..9467', '....9..3.5.59.78']; // 4小節目の終わり
const HATS = ['6.4.7.436.4.7.43', '6.537.4.6.537.45', '5.7.5.735.735.73'];
// 細かいリフ：拍の頭を避ける。[位置, 和音の中の段]
const RIFFS = [[[2, 4], [5, 7], [7, 6], [10, 4], [13, 2]], [[3, 7], [6, 4], [9, 8], [11, 7], [14, 4]]];
// 主旋律の4小節：[位置, 主音からの半音, 長さ]。短調の五音だけなので、どの和音にも乗る
const HOOK = [
  [[0, 12, 6], [6, 10, 4], [10, 7, 6]],
  [[0, 10, 6], [6, 7, 8]],
  [[0, 12, 6], [6, 15, 4], [10, 17, 6]],
  [[0, 19, 8], [8, 17, 4], [12, 15, 4]],
];
const ORDER = [[0, 1, 2, 3], [0, 1, 0, 3], [2, 1, 2, 3], [0, 3, 2, 1]]; // 主旋律の小節の順（スターも同じ）

// ── スター ──
const STAR_LAPS = [[0, 4, 5, 3], [3, 0, 4, 5], [0, 2, 3, 4], [0, 3, 1, 4]]; // 1つの和音で1小節
const STAR_BASS = [
  [[0, 0, 3], [3, 0, 3], [6, 7, 2], [8, 0, 2], [10, 4, 4], [14, 7, 2]],
  [[0, 0, 2], [2, 7, 2], [6, 0, 4], [10, 0, 2], [12, 7, 2], [14, 4, 2]],
  [[0, 0, 4], [4, 7, 2], [6, 4, 2], [8, 0, 3], [11, 0, 3], [14, 7, 2]],
  [[0, 0, 3], [3, 7, 3], [6, 0, 4], [10, 7, 2], [12, 4, 2], [14, 2, 2]],
];
const STAR_KICKS = ['9.....7...9...5.', '9.6.......9.6...', '9.....7.6.9.....', '9.6...7...9.....'];
const STAR_SNARES = ['....9.32.4..9.34', '....9..4.3.39..5'];
const STAR_FILLS = ['....9.4.6.7.9789', '....9..67.679.99'];
const STABS = [[0, 6, 8, 14], [0, 3, 8, 11, 14], [0, 6, 9, 14], [0, 5, 8, 11, 14]];
const ARPS = [[0, 2, 4, 7, 9, 7, 4, 2], [7, 4, 9, 4, 7, 2, 4, 0]]; // 和音の中の段
// 合唱の4小節：長調の五音だけ
const ANTHEM = [
  [[0, 12, 4], [4, 7, 2], [6, 16, 4], [10, 14, 6]],
  [[0, 12, 2], [2, 14, 2], [4, 9, 8], [12, 7, 4]],
  [[0, 12, 4], [4, 7, 2], [6, 16, 4], [10, 19, 6]],
  [[0, 21, 6], [6, 19, 4], [10, 16, 2], [12, 14, 4]],
];

function snareHit(kit, t, p) {
  kit.note({ t, freq: 230, to: 150, type: 'triangle', dur: 0.11, peak: p * 0.26 });
  kit.noise({ t, dur: 0.17, peak: p * 0.28, attack: 0.002, cut: [3800, 1700], kind: 'bandpass', q: 0.5 });
}
const ghost = (kit, t, p) => kit.noise({ t, dur: 0.05, peak: p * 0.22, cut: 2300, kind: 'bandpass' }); // かすかな連打

function normal(n, t, s, kit) {
  const { hz } = kit, { build, lap, air, dash } = s;
  const i = n % 16, bar = s.bar % 4, arrive = s.rise && i % 4 === 0;
  // 効果音は key の長調の五音。その平行短調（3半音下）を主音にすると、同じ音だけなので必ず合う
  const tonic = 57 + s.key - 3;
  const chord = pick(LAPS, lap)[Math.floor(s.bar / 2) % 4];
  const root = tonic + deg(MINOR, chord), low = fold(root, 29), mid = fold(root, 48);
  const up = (d) => deg(MINOR, chord + d) - deg(MINOR, chord); // 和音の根音から音階で d 段上
  const cap = (steps) => (build === 3 ? Math.min(steps, 6) : steps); // スターの前は、長い音を残さない

  // ドラム
  const kick = air ? 0 : power(pick(KICKS, bar + lap), i);
  const snare = power(bar === 3 ? pick(FILLS, Math.floor(s.bar / 4) + lap) : pick(SNARES, bar + lap), i);
  if (kick) kit.kick(t, kick * 0.65);
  if (kick || snare === 1) kit.duck(t, kick ? 0.35 : 0.55, 0.15);
  if (snare > 0.4) snareHit(kit, t, snare * 0.9);
  else if (snare && !air) ghost(kit, t, snare);
  const hat = air && !dash ? (i % 4 === 2 ? 0.5 : 0) : power(pick(HATS, lap), i) || (dash ? 0.45 : 0);
  if (hat) kit.hat(t, hat * 0.11, i % 4 === 0 ? 0.06 : 0.035);
  if (dash && i % 4 === 3) kit.hat(t + LEN / 2, 0.045, 0.025);

  // ベース：低いサインと、ずらした2つのノコギリ波のうなり
  if (!air) {
    const phrase = pick(BASS, lap), k = phrase.findIndex(([at]) => at === (s.bar % 2) * 16 + i);
    if (k >= 0) {
      const f = hz(low + up(phrase[k][1])), dur = cap(phrase[k][2]) * LEN * 0.95;
      const open = 1900 + build * 300, cut = k % 2 ? [350, open] : [open, 350];
      kit.note({ t, freq: f, type: 'sine', dur, peak: 0.15, attack: 0.006, hold: true, duck: true });
      for (const side of [-1, 1]) kit.note({ t, freq: f * 2, detune: side * 14, dur, peak: 0.07, attack: 0.008, hold: true, cut, q: 3, pan: side * 0.3, duck: true });
    }
  }
  // 長い和音（3度・5度・7度・9度。根音はベース）。build 3 では1拍ずつ脈打つ
  const every = build === 3 ? 4 : 16;
  if (i % every === 0) {
    [2, 4, 6, chord === 4 ? 7 : 8].forEach((d, k) => { // 5番目の和音は 9度が濁るので根音に
      kit.note({ t, freq: hz(mid + up(d)), detune: k % 2 ? 6 : -6, dur: every * LEN, peak: 0.038, attack: build === 3 ? 0.03 : 0.09, hold: true, cut: [600, 2400], pan: (k - 1.5) * 0.4, duck: true });
    });
  }
  // 食い気味のリフ
  const r = pick(RIFFS, bar + lap).find(([at]) => at === i);
  if (r) kit.note({ t, freq: hz(mid + 12 + up(r[1])), type: 'square', dur: 0.16, peak: 0.063, cut: [3400, 600], q: 3, pan: i % 2 ? 0.4 : -0.4, duck: true });
  // 主旋律と、3つ遅れのこだま
  const line = HOOK[pick(ORDER, lap)[bar]], base = fold(tonic, 57);
  const lead = line.find(([at]) => at === i), echo = line.find(([at]) => at + 3 === i);
  if (lead) kit.note({ t, freq: hz(base + lead[1]), dur: cap(lead[2]) * LEN * 0.92, peak: 0.077, attack: 0.012, hold: true, cut: [3600, 1800], q: 1.2 });
  if (echo) kit.note({ t, freq: hz(base + echo[1]), dur: 0.22, peak: 0.03, cut: 1800, pan: 0.6 });

  // ゲージで煽る：1 = 裏で開くハット、2 = 高いベル、3 = 2小節かけて高くなるスネアの連打と風
  if (arrive) kit.noise({ t, dur: 0.4, peak: 0.11, attack: 0.2, cut: [900, 8000], kind: 'bandpass' });
  if (build >= 1 && i % 4 === 2) kit.hat(t, 0.085, 0.12);
  if (build >= 2 && i % 4 === 2) kit.note({ t, freq: hz(mid + 24 + up([4, 7, 6, 8][i >> 2])), type: 'triangle', dur: 0.3, peak: 0.06, pan: i % 8 === 2 ? -0.6 : 0.6 });
  if (build >= 3) {
    const climb = (n % 32) / 32;
    if (i % 4 === 0 && !arrive) kit.noise({ t, dur: 4 * LEN, peak: 0.03 + climb * 0.05, attack: 0.05, hold: true, cut: [1000 + climb * 4000, 2000 + climb * 5000], kind: 'bandpass', q: 1.5 });
    if (i % 4 && (climb >= 0.5 || i % 2 === 0)) kit.noise({ t, dur: 0.06, peak: 0.06 + climb * 0.12, cut: 1300 + climb * 3200, kind: 'bandpass', q: 1.2 });
  }
}

function star(n, t, s, kit) {
  const { hz } = kit, { lap, air, dash } = s;
  const i = n % 16, bar = s.bar % 4, again = Math.floor(s.bar / 4), impact = s.from === 0;
  const tonic = 57 + s.key; // 効果音と同じ長調の主音
  const chord = pick(STAR_LAPS, lap)[bar];
  const root = tonic + deg(MAJOR, chord), low = fold(root, 29), mid = fold(root, 55);
  const up = (d) => deg(MAJOR, chord + d) - deg(MAJOR, chord);

  // 忙しいドラム
  const kick = air ? 0 : power(pick(STAR_KICKS, bar + lap), i);
  const snare = power(bar === 3 ? pick(STAR_FILLS, again + lap) : pick(STAR_SNARES, bar + lap), i);
  if (kick) kit.kick(t, kick * (impact || snare > 0.5 ? 0.3 : 0.47)); // 入りは落ちる低音に、重なる所はスネアに譲る
  if (kick || snare === 1 && i % 2 === 0) kit.duck(t, kick ? 0.35 : 0.55, 0.12);
  if (snare > 0.5) snareHit(kit, t, snare * 0.7);
  else if (snare && !air) ghost(kit, t, snare);
  if (i % 4 === 2) kit.hat(t, 0.12, 0.13);
  else if (!air || dash) kit.hat(t, i % 2 ? 0.05 : 0.08, 0.035);
  if (dash && i % 2) kit.hat(t + STAR_LEN / 2, 0.05, 0.025);

  // 入り：大きなシンバルと、落ちる低音
  if (impact) {
    kit.noise({ t, dur: 1.8, peak: 0.2, attack: 0.003, cut: [10000, 4000], kind: 'highpass' });
    if (!air) kit.note({ t, freq: hz(low + 12), to: hz(low), type: 'sine', dur: 0.6, peak: 0.22 });
  }
  // 跳ねるベース
  const b = !air && pick(STAR_BASS, lap).find(([at]) => at === i);
  if (b) {
    const f = hz(low + up(b[1])), dur = b[2] * STAR_LEN * 0.9;
    if (!impact) kit.note({ t, freq: f, type: 'sine', dur, peak: 0.21, attack: 0.006, hold: true, duck: true });
    kit.note({ t, freq: f * 2, dur, peak: 0.12, hold: true, cut: [2600, 700], q: 2, duck: true });
  }
  // ずらしたノコギリ波を重ねた、厚くて明るい和音
  if (pick(STABS, bar + lap).includes(i)) {
    [0, 2, 4].forEach((d, k) => {
      for (const side of [-1, 1]) kit.note({ t, freq: hz(mid + up(d)), detune: side * (10 + k * 4), dur: i === 0 ? 0.65 : 0.45, peak: impact ? 0.065 : 0.086, attack: 0.012, cut: [8000, 2200], pan: side * (0.3 + k * 0.2), duck: true });
    });
  }
  // きらきら：入りの1小節は五音で上へかけ上がり、あとは和音を上下する
  const spark = s.from < 16
    ? fold(tonic, 60) + [0, 2, 4, 7, 9][s.from % 5] + 12 * Math.floor(s.from / 5)
    : fold(root, 72) + up(pick(ARPS, bar + again)[n % 8]);
  kit.note({ t, freq: hz(spark), type: 'square', dur: 0.11, peak: s.from < 16 ? 0.075 : 0.05, cut: 7000, pan: n % 2 ? 0.7 : -0.7 });
  // 合唱：2つのノコギリ波と1オクターブ上。3つ遅れのこだま
  const line = ANTHEM[pick(ORDER, lap)[bar]], base = fold(tonic, 57);
  const lead = line.find(([at]) => at === i), echo = line.find(([at]) => at + 3 === i);
  if (lead) {
    const f = hz(base + lead[1]), dur = lead[2] * STAR_LEN * 0.92;
    for (const side of [-1, 1]) kit.note({ t, freq: f, detune: side * 8, dur, peak: 0.086, attack: 0.008, hold: true, cut: [6500, 3500], pan: side * 0.2 });
    kit.note({ t, freq: f * 2, type: 'triangle', dur, peak: 0.055, attack: 0.008, hold: true });
  }
  if (echo) kit.note({ t, freq: hz(base + echo[1]), dur: 0.22, peak: 0.035, cut: 3000, pan: 0.6 });
}

export const dnb = {
  name: 'D&B',
  bpm: BPM,
  swing: 0.14,
  starTempo: STAR_TEMPO,
  key: (paint) => (paint ? ((Math.floor(hexToHsl(paint.body).h / 360 * 12) + 6) % 12) - 6 : 0), // ラを中心に上下
  step(n, t, s, kit) { (s.star ? star : normal)(n, t, s, kit); },
};
