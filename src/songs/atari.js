// アタリ 2600 の音源（TIA）。同時に鳴るのは2声だけ。声1＝打楽器とベース、声2＝メロディーと速い和音
// 音の高さは分周でしか作れない： 高い音 = 15700 / d、低い音 = 15700 / 3 / d （d = AUDF + 1 = 1〜32）
// ふだんはミの短調、スターはドの長調（ドミソがぴったり合う）。使う音：
//   低： 32 ミ164  27 ソ194（低め）  24 ラ218  20 ド262  18 レ291  16 ミ327  12 ラ436  10 ド523  9 レ581
//   高： 30 ド523  27 レ581  24 ミ654  20 ソ785  18 ラ872  16 シ981  15 ド1047  12 ミ1308  10 ソ1570  9 ラ1744  8 シ1963  6 ミ2617
//   高いレとファは合う分周が無いので使わない
const CLOCK = 31400 / 2, BPM = 132, STAR_TEMPO = 1.2;
const GAP = 0.006; // 次の音と重ならないためのすき間

// r 根  o 上の根  arp ふだんの和音  hi スターの和音
const EM = { r: 32, o: 16, arp: [24, 20, 16, 12], hi: [20, 16, 12, 10] };
const AM = { r: 24, o: 12, arp: [24, 18, 15, 12], hi: [18, 15, 12, 9] };
const C = { r: 20, o: 10, arp: [24, 20, 15, 12], hi: [20, 15, 12, 10] };
const D = { r: 18, o: 9, arp: [27, 20, 18, 9], hi: [27, 20, 18, 9] };
const G = { r: 27, o: 18, arp: [27, 20, 16, 10], hi: [20, 16, 10, 8] }; // 低いソは1つだけなので、上は5度のレ

const LAPS = [ // 満タンになるたびに次へ。melody は1小節8つ（0 は休み）
  { chords: [EM, EM, C, D], bass: 'rrrrorrrrrrrorrr', melody: [
    [24, 0, 20, 24, 16, 0, 18, 20], [24, 0, 20, 24, 12, 0, 16, 18], [20, 0, 15, 20, 12, 0, 15, 16], [18, 0, 20, 18, 27, 0, 20, 18]] },
  { chords: [EM, G, AM, C], bass: 'rrrrrrrorrrrrrro', melody: [
    [12, 12, 0, 16, 20, 0, 16, 12], [16, 16, 0, 20, 27, 0, 20, 16], [15, 15, 0, 18, 24, 0, 18, 15], [20, 20, 0, 24, 30, 0, 24, 20]] },
  { chords: [AM, C, EM, D], bass: 'rrrorrrorrrorroo', melody: [
    [24, 18, 15, 0, 18, 15, 12, 0], [24, 20, 15, 0, 20, 15, 12, 0], [24, 20, 16, 0, 20, 16, 12, 0], [27, 20, 18, 0, 16, 18, 20, 0]] },
  { chords: [C, D, EM, G], bass: 'rrrrrrorrrrrrroo', melody: [
    [15, 0, 12, 0, 15, 16, 20, 0], [18, 0, 9, 0, 18, 16, 18, 0], [16, 0, 12, 0, 16, 18, 20, 0], [16, 0, 10, 0, 16, 20, 27, 0]] },
];
const DRUMS = [ // K 低い雑音  S 中くらい
  'K...S...K...S...', 'K..KS...K..KS...', 'K...S..K..K.S...', 'K...S...K...S.SS', 'K.K.S...K.K.S..S', 'K..KS..K..K.S.KS',
];

// スター：和音は半小節ずつ。hook は1文字が16分音符（- は伸ばす、. は速い和音で埋める）
const NOTE = { c: 30, d: 27, e: 24, g: 20, a: 18, b: 16, C: 15, E: 12, G: 10, A: 9, B: 8 };
const STARS = [
  { chords: [C, C, AM, AM, EM, C, G, G], drums: 'K.S.K.S.K.S.K.S.',
    hook: ['G-.E.C-.E-G-C.E.', 'A-.E.C-.E-A-C.E.', 'B-.G.E-.G-E-C.E.', 'b-.G.B-.A-G-gbGB'] },
  { chords: [C, G, AM, EM, C, G, AM, G], drums: 'K.S.K.SSK.S.K.SS',
    hook: ['C.CE.G-.b.bG.B-.', 'a.CE.A-.b.EG.B-.', 'E.EG.E-.G.GB.G-.', 'A.AE.C-.g.bGB-G-'] },
  { chords: [C, EM, AM, G, C, EM, D, G], drums: 'K.SKK.S.K.SKK.S.',
    hook: ['e.g.C.E-b.E.G-.E', 'a.C.E.A-G.b.G-.B', 'E.C.g.C-b.E.B-.G', 'd.g.a.A-b.G.bGbB'] },
  { chords: [AM, G, C, C, AM, G, C, C], drums: 'K.S.KKS.K.S.KKS.',
    hook: ['.E.CE-.A.G.bG-.B', '.G.EG-.C.E.CE-.G', '.A.EA-.C.B.GB-.b', '.G.EC-E-G-E-CEGE'] },
];
const SWEEP = [30, 24, 20, 15, 12, 10, 30, 24, 20, 15, 12, 10, 24, 20, 15, 12, 10, 6, 20, 15, 12, 10, 6, 10]; // スターの入り

const high = (kit, t, d, dur, peak, cut = 3200) => kit.note({ t, freq: CLOCK / d, type: 'square', dur, peak, attack: 0.002, hold: true, cut });
const low = (kit, t, d, dur, peak, type, cut) => kit.note({ t, freq: CLOCK / 3 / d, type, dur, peak, attack: 0.002, hold: true, cut });
const kick = (kit, t, dur) => kit.noise({ t, dur, peak: 0.9, attack: 0.002, rate: 0.06, cut: 900 });
const snare = (kit, t, dur, peak = 0.5, rate = 0.3) => kit.noise({ t, dur, peak, attack: 0.002, rate, cut: 3500 });

function normal(n, t, s, kit) {
  const half = 60 / BPM / 8, len = half - GAP;
  const i = n % 16, beat = i % 4, bar = s.bar % 4, up = (n % 32) / 31; // up：2小節かけて 0→1
  const lap = LAPS[s.lap % LAPS.length], chord = lap.chords[bar], arp = chord.arp;
  const d = DRUMS[s.lap % DRUMS.length][i], drum = d === 'S' || (d === 'K' && !s.air);

  // 声1：打楽器のすぐ後ろにベースを入れる
  if (drum) (d === 'K' ? kick : snare)(kit, t, 0.05);
  else if (s.build >= 3) snare(kit, t, 0.045, 0.15 + up * 0.35, 0.15 + up * 0.45); // 3：だんだん高くなる連打
  else if (s.build >= 1 && beat % 2) snare(kit, t, 0.03, 0.3, 0.6);                 // 1：裏の刻み
  else low(kit, t, chord[s.dash || lap.bass[i] === 'o' ? 'o' : 'r'], len, 0.2, 'sawtooth', 2400);
  low(kit, t + half, chord[drum && s.build < 3 ? 'r' : 'o'], len, 0.2, 'sawtooth', 2400);

  // 声2：メロディーと和音を1音ずつ入れ替える
  if (s.rise && beat < 2) { // ゲージが増えた合図
    for (const k of [0, 1]) high(kit, t + k * half, arp[beat * 2 + k], len, 0.13);
    return;
  }
  const m = lap.melody[bar][i >> 1];
  high(kit, t, m || arp[3 - beat], len, m ? 0.13 : 0.085);
  if (s.build < 2) high(kit, t + half, arp[(i + s.lap) % 4], len, 0.07);
  else { // 2：間の音が倍に細かくなる。3：ソとシに張りついて、ドへ行きたがる
    const pair = s.build >= 3 ? [10, 8] : [arp[(i + s.lap) % 4], arp[(i + s.lap + 2) % 4]];
    pair.forEach((p, k) => high(kit, t + half * (1 + k / 2), p, half / 2 - 0.003, 0.09 + (s.build >= 3 ? up * 0.04 : 0)));
  }
}

function star(n, t, s, kit) {
  const step = 60 / (BPM * STAR_TEMPO) / 4, half = step / 2, len = half - GAP;
  const i = n % 16, beat = i % 4, bar = s.bar % 4;
  const lap = STARS[s.lap % STARS.length], chord = lap.chords[bar * 2 + (i >> 3)], hook = lap.hook[bar];

  // 声1：倍の速さの打楽器と、1オクターブで跳ねるベース
  if (s.from < 4) {
    if (s.from === 0) kit.noise({ t, dur: step * 4 - 0.02, peak: 0.7, attack: 0.002, rate: 0.45, cut: [4000, 900] }); // 入りの一発
  } else {
    const d = s.from < 8 || (bar === 3 && i >= 12) ? 'S' : lap.drums[i]; // 入りと4小節ごとに連打
    const drum = d === 'S' || (d === 'K' && !s.air);
    if (drum) (d === 'K' ? kick : snare)(kit, t, half - 0.007);
    else low(kit, t, chord[s.dash ? 'o' : 'r'], len, 0.145, 'square', 2600);
    low(kit, t + half, chord[beat === 0 ? 'r' : 'o'], len, 0.145, 'square', 2600);
  }

  // 声2：主旋律のすき間を、1歩に3つの速い和音で埋める
  const fast = (notes, peak) => notes.forEach((p, k) => high(kit, t + step * k / 3, p, step / 3 - 0.004, peak, 4000));
  const c = hook[i];
  if (s.from < 8) fast(SWEEP.slice(s.from * 3, s.from * 3 + 3), 0.145);
  else if (NOTE[c]) high(kit, t, NOTE[c], step * (beat < 3 && hook[i + 1] === '-' ? 2 : 1) - GAP, 0.115, 4000);
  else if (c === '.') fast([0, 1, 2].map((k) => chord.hi[(i * 3 + k) % 4]), 0.095);
}

export const atari = {
  name: 'Atari',
  bpm: BPM,
  starTempo: STAR_TEMPO,
  starKey: 8, // ミ → ド
  key: () => -5, // ミ
  step(n, t, s, kit) { (s.star ? star : normal)(n, t, s, kit); },
};
