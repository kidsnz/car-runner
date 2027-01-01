// 音は全部その場で作る（音声ファイルなし）。音が出せない環境でも、ゲームは止めない。
const KEY = 'car-runner:muted';
const A4 = 440;
const PENTA = [0, 2, 4, 7, 9]; // 長調の五音。どの順で鳴っても濁らない
const LEVEL = 0.7;             // 全体の音量
const HUM = { alone: 0.09, withMusic: 0.028 }; // エンジンの音量。曲があるときは奥へ下げる

let key = 0;                   // 曲の調（半音）。効果音も同じ調で鳴らす
const semi = (n) => A4 * 2 ** ((n + key) / 12);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || 0));

function loadMuted() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

/** music を渡すと、同じ出口（音量・消音）につなぐ */
export function createSound(music) {
  let ctx = null, bus, master, noise, hum;
  let muted = loadMuted();
  let backing = false;  // 曲が鳴っているか
  let awake = false;    // 鳴らしていたいか（suspend の完了前に unlock が来ても分かるように）
  let cutUntil = 0;     // クラッシュ直後はエンジンを戻さない

  // --- 土台 ---
  function build() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    const c = new AC();
    bus = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.2;
    master = c.createGain();
    master.gain.value = muted ? 0 : LEVEL;
    const guard = c.createDynamicsCompressor(); // 曲と効果音が重なっても割れないように、最後でおさえる
    guard.threshold.value = -5; guard.ratio.value = 12; guard.knee.value = 4;
    guard.attack.value = 0.002; guard.release.value = 0.12;
    bus.connect(comp); comp.connect(master); master.connect(guard); guard.connect(c.destination);
    music?.attach(c, master);

    noise = c.createBuffer(1, c.sampleRate, c.sampleRate); // 1秒を使い回す
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    hum = makeHum(c);
    cutUntil = 0; // 作り直すと時計が 0 に戻る
    ctx = c;
  }

  function makeHum(c) {
    const filter = c.createBiquadFilter(), gain = c.createGain();
    filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 0.5;
    gain.gain.value = 0;
    filter.connect(gain); gain.connect(bus);
    // 少しずらした2つで、うなりを出す。三角波は小さいスピーカー用の1オクターブ上
    const oscs = [['sawtooth', 1], ['sawtooth', 1.008], ['triangle', 4]].map(([type, ratio]) => {
      const o = c.createOscillator();
      o.type = type; o.frequency.value = 52 * ratio;
      o.connect(filter); o.start();
      return { o, ratio };
    });
    return { filter, gain, oscs, pitch: 0, level: 0 };
  }

  // --- 部品 ---
  // 止まっている間に予約すると、戻ったとき一度に鳴るので捨てる
  const ready = () => ctx && awake && !muted && ctx.state === 'running';

  // 音源 → （フィルター）→ 音量 → （左右）→ bus。終わったら全部外す
  function play(src, { at = 0, dur, peak, attack = 0.005, filter, pan }) {
    const t = ctx.currentTime + at;
    const nodes = [src];
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = filter.type; f.Q.value = filter.q ?? 0.7;
      sweep(f.frequency, filter.freq, t, dur);
      nodes.push(f);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.01);
    nodes.push(g);
    if (pan && ctx.createStereoPanner) { // 古い Safari には無い
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(pan * 0.35, t);
      p.pan.linearRampToValueAtTime(pan * 0.95, t + dur * 0.5);
      nodes.push(p);
    }
    nodes.forEach((n, i) => n.connect(nodes[i + 1] ?? bus));
    src.onended = () => nodes.forEach((n) => n.disconnect());
    return t;
  }

  // freq は [始め, 終わり] か [始め, 山, 終わり]
  function sweep(param, freq, t, dur) {
    param.setValueAtTime(freq[0], t);
    freq.slice(1).forEach((f, i, rest) =>
      param.exponentialRampToValueAtTime(f, t + (dur * (i + 1)) / rest.length));
  }

  function hiss(opt) {
    const s = ctx.createBufferSource();
    s.buffer = noise; s.loop = true;
    const t = play(s, opt);
    s.start(t, Math.random() * 0.9); // 毎回ちがう所から
    s.stop(t + opt.dur + 0.02);
  }

  function tone(type, freq, opt) {
    const o = ctx.createOscillator();
    o.type = type;
    const t = play(o, opt);
    sweep(o.frequency, freq, t, opt.dur);
    o.start(t);
    o.stop(t + opt.dur + 0.02);
  }

  // --- 効果音 ---
  const fx = {
    lane() {
      hiss({ dur: 0.15, peak: 0.24, attack: 0.02, filter: { type: 'bandpass', freq: [1400, 2400], q: 1.2 } });
    },
    near(chain, side) {
      const n = Math.round(clamp(chain, 1, 10)) - 1;
      const pan = clamp(side, -1, 1);
      hiss({ dur: 0.32, peak: 0.5, attack: 0.07, pan, filter: { type: 'bandpass', freq: [500, 2000, 350], q: 1.1 } });
      const f = semi(PENTA[n % 5] + 12 * Math.floor(n / 5));
      tone('triangle', [f, f], { at: 0.03, dur: 0.32, peak: 0.34, pan: pan * 0.4 });
      tone('sine', [f * 2, f * 2], { at: 0.03, dur: 0.16, peak: 0.05, pan: pan * 0.4 });
    },
    hop(dir) { // 月で、ふわっと上下する
      const f = semi(dir > 0 ? 0 : 7), g = semi(dir > 0 ? 12 : -5);
      tone('sine', [f, g], { dur: 0.26, peak: 0.26, attack: 0.02 }); tone('triangle', [f * 2, g * 2], { dur: 0.16, peak: 0.07 });
    },
    moonLand() { tone('sine', [150, 60], { dur: 0.22, peak: 0.38 }); hiss({ dur: 0.3, peak: 0.16, attack: 0.02, filter: { type: 'bandpass', freq: [900, 260], q: 0.7 } }); },
    boing() { tone('triangle', [180, 620, 330], { dur: 0.42, peak: 0.34 }); tone('sine', [360, 1240, 660], { at: 0.03, dur: 0.36, peak: 0.1 }); },
    twinkle() { [12, 16, 19, 24, 28].forEach((n, i) => tone('sine', [semi(n), semi(n)], { at: i * 0.055, dur: 0.3, peak: 0.13 })); },
    radio() { // 無線の「ピピッ」と、ざらっとした声
      for (const at of [0, 0.13]) tone('square', [1180, 1180], { at, dur: 0.08, peak: 0.1 });
      hiss({ at: 0.26, dur: 0.34, peak: 0.2, filter: { type: 'bandpass', freq: [1900, 1300], q: 5 } });
    },
    coin() { // 5枚続くので、短く小さく
      tone('sine', [semi(19), semi(19)], { dur: 0.06, peak: 0.16 });
      tone('sine', [semi(24), semi(24)], { at: 0.045, dur: 0.14, peak: 0.16 });
    },
    bank() { // 属和音 → 主和音で「落ち着いた」感じ
      for (const n of [7, 11]) tone('triangle', [semi(n), semi(n)], { dur: 0.16, peak: 0.1 });
      for (const n of [0, 4, 12]) tone('triangle', [semi(n), semi(n)], { at: 0.13, dur: 0.6, peak: 0.12, attack: 0.012 });
    },
    bump() {
      tone('sine', [170, 65], { dur: 0.2, peak: 0.5 });
      tone('triangle', [330, 150], { dur: 0.09, peak: 0.18 }); // スマホでも聞こえる高さ
      hiss({ dur: 0.08, peak: 0.25, filter: { type: 'lowpass', freq: [900, 300] } });
    },
    crash() {
      cutUntil = ctx.currentTime + 1.5;
      setHum(0, 0.03);
      hiss({ dur: 0.9, peak: 0.6, filter: { type: 'lowpass', freq: [5000, 220] } });
      tone('sine', [120, 36], { dur: 0.6, peak: 0.7 });
      tone('triangle', [280, 90], { dur: 0.25, peak: 0.25 });
    },
    jump() { // 上がる途中で一度しずんで、ばねらしく
      tone('triangle', [240, 560, 460, 980], { dur: 0.5, peak: 0.2, attack: 0.12 }); // 尻すぼみなので、聞こえるのは約0.3秒
      hiss({ dur: 0.25, peak: 0.08, attack: 0.05, filter: { type: 'bandpass', freq: [600, 1800], q: 1 } });
    },
    stomp(chain) { // へこんで、はね返る。続くほど高い
      const n = Math.round(clamp(chain, 1, 10)) - 1;
      const f = semi(PENTA[n % 5] + 12 * Math.floor(n / 5));
      tone('sine', [190, 80], { dur: 0.13, peak: 0.35 });
      tone('triangle', [f, f * 0.6, f * 1.2], { dur: 0.28, peak: 0.24, attack: 0.02 });
    },
    land() {
      tone('sine', [120, 60], { dur: 0.15, peak: 0.2, attack: 0.01 });
      hiss({ dur: 0.12, peak: 0.14, attack: 0.012, filter: { type: 'lowpass', freq: [700, 200] } });
    },
    item() { // コインより低く始まる3音
      [12, 16, 19].forEach((n, i) =>
        tone('triangle', [semi(n), semi(n)], { at: i * 0.05, dur: i < 2 ? 0.1 : 0.24, peak: 0.11 }));
    },
    dash() { // かけ上がる風 → 押し出される風。高い音は足さない
      hiss({ dur: 0.6, peak: 0.4, attack: 0.3, filter: { type: 'bandpass', freq: [250, 2200], q: 1 } });
      hiss({ at: 0.2, dur: 1.6, peak: 0.6, attack: 0.6, filter: { type: 'bandpass', freq: [600, 1700, 450], q: 0.6 } });
      tone('triangle', [80, 190, 90], { dur: 1.7, peak: 0.3, attack: 0.6 });
    },
    smash() { // 続けて鳴るので短く。最後に上がる音で、相手が飛ぶ感じ（クラッシュは下がるだけ）
      tone('sine', [220, 75], { dur: 0.18, peak: 0.5 });
      hiss({ dur: 0.14, peak: 0.45, filter: { type: 'bandpass', freq: [2000, 700], q: 0.8 } });
      for (const f of [523, 787]) tone('triangle', [f, f * 0.9], { dur: 0.15, peak: 0.12 }); // 板金
      tone('triangle', [330, 990], { at: 0.05, dur: 0.24, peak: 0.12, attack: 0.04 });
    },
    horn() { // 敵が来た：低い警笛
      for (const f of [98, 123]) tone('sawtooth', [f, f * 0.97], { dur: 0.75, peak: 0.24, attack: 0.03, filter: { type: 'lowpass', freq: [1500, 700] } });
    },
    wok() { // 中華鍋をお玉で「カンカン!」→ 油がはぜる
      for (const at of [0, 0.13]) for (const [f, k] of [[620, 1], [1487, 0.6], [2310, 0.35]]) tone('triangle', [f, f * 0.985], { at, dur: 0.42 * k + 0.1, peak: 0.2 * k });
      hiss({ at: 0.12, dur: 0.9, peak: 0.3, attack: 0.08, filter: { type: 'highpass', freq: [3200, 5200] } });
    },
    // --- 川くだり ---
    fishy(kind) { // 水の下に影：ぽこぽこと泡、ヌシは低いうなり
      for (let i = 0; i < 5; i++) tone('sine', [260 + i * 60, 620 + i * 90], { at: i * 0.07, dur: 0.07, peak: 0.16 });
      if (kind === 'namazu') { tone('sawtooth', [52, 88, 46], { dur: 1.3, peak: 0.3, attack: 0.2, filter: { type: 'lowpass', freq: [300, 160] } }); tone('sine', [60, 40], { dur: 1.2, peak: 0.4, attack: 0.1 }); }
    },
    bubble() { for (let i = 0; i < 3; i++) tone('sine', [330 + i * 110, 760 + i * 120], { at: i * 0.05, dur: 0.06, peak: 0.13 }); },
    leapOut(kind) { // 水から飛び出す
      hiss({ dur: kind === 'namazu' ? 0.7 : 0.3, peak: kind === 'namazu' ? 0.5 : 0.26, attack: 0.02, filter: { type: 'bandpass', freq: [700, 2800], q: 0.7 } });
      if (kind === 'flyer') for (let i = 0; i < 6; i++) hiss({ at: i * 0.05, dur: 0.03, peak: 0.16, filter: { type: 'bandpass', freq: [1800, 2600], q: 3 } });
      else tone('sine', [kind === 'namazu' ? 90 : 200, kind === 'namazu' ? 190 : 520], { dur: 0.3, peak: 0.22 });
    },
    plop(kind) { // 水へ落ちる：どぼん、ばしゃっ
      const big = kind === 'namazu', k = big ? 1 : kind === 'salmon' ? 0.6 : 0.4;
      tone('sine', [big ? 120 : 240, big ? 34 : 70], { dur: big ? 0.6 : 0.24, peak: 0.6 * k });
      hiss({ at: 0.02, dur: big ? 1.1 : 0.5, peak: 0.62 * k, attack: 0.01, filter: { type: 'bandpass', freq: [2600, 600], q: 0.5 } });
      for (let i = 0; i < 4; i++) tone('sine', [900 + i * 170, 1500 + i * 150], { at: 0.2 + i * 0.07, dur: 0.05, peak: 0.07 }); // しずく
    },
    swirl() { hiss({ dur: 2.6, peak: 0.42, attack: 0.8, filter: { type: 'bandpass', freq: [260, 900, 340], q: 1.4 } }); tone('sine', [196, 110, 165], { dur: 1.6, peak: 0.16, attack: 0.3 }); },
    gulp() { tone('sine', [520, 90], { dur: 0.7, peak: 0.4, attack: 0.03 }); hiss({ dur: 0.9, peak: 0.4, attack: 0.1, filter: { type: 'lowpass', freq: [2400, 180] } }); },
    sub() { // 潜水艦：ハッチが閉まり、ソナーが鳴る
      tone('square', [150, 96], { dur: 0.09, peak: 0.16 }); tone('sine', [70, 46], { dur: 0.5, peak: 0.45 });
      for (let i = 0; i < 3; i++) tone('sine', [1318, 1310], { at: 0.28 + i * 0.5, dur: 0.9, peak: 0.13 / (i + 1), attack: 0.004 });
      for (let i = 0; i < 9; i++) tone('sine', [300 + (i % 4) * 90, 800 + (i % 3) * 140], { at: 0.1 + i * 0.06, dur: 0.06, peak: 0.1 });
    },
    splat() { // 山が落ちる：重い「どさっ」と、粒のざらつき
      tone('sine', [130, 42], { dur: 0.4, peak: 0.6 });
      hiss({ dur: 0.5, peak: 0.42, filter: { type: 'lowpass', freq: [2600, 260] } });
      for (let i = 0; i < 5; i++) hiss({ at: 0.05 + i * 0.05, dur: 0.05, peak: 0.12, filter: { type: 'bandpass', freq: [3000, 2200], q: 2 } });
    },
    whistle() { // 小籠包爆弾が落ちてくる：下がる口笛
      tone('sine', [1900, 1500, 620], { dur: 1.5, peak: 0.1, attack: 0.15 });
      hiss({ dur: 0.35, peak: 0.16, filter: { type: 'highpass', freq: [2500, 4200] } }); // 投げる腕の風
    },
    lock() { // 照準が止まった：「ピピッ」
      for (const at of [0, 0.09]) tone('square', [1320, 1320], { at, dur: 0.06, peak: 0.09, filter: { type: 'lowpass', freq: [3000, 3000] } });
    },
    soup() { // びちゃっ
      tone('sine', [420, 70], { dur: 0.22, peak: 0.45 });
      hiss({ dur: 0.35, peak: 0.45, filter: { type: 'bandpass', freq: [1900, 380], q: 1.4 } });
      for (const [at, f] of [[0.1, 520], [0.19, 390], [0.31, 610]]) tone('sine', [f, f * 1.8], { at, dur: 0.07, peak: 0.14 }); // 泡
    },
    rumble(big) { // 山が唸って噴き上がる
      hiss({ dur: big ? 2.6 : 1.7, peak: big ? 0.75 : 0.5, attack: 0.35, filter: { type: 'lowpass', freq: [120, big ? 700 : 480, 140] } });
      tone('sine', [44, 62, 34], { dur: big ? 2.4 : 1.6, peak: 0.42, attack: 0.25 });
      tone('triangle', [92, 138, 70], { dur: big ? 1.8 : 1.2, peak: 0.16, attack: 0.2 }); // 小さなスピーカーでも聞こえる高さ
    },
    fall() { // 落ちてくる：下がる笛のような風切り
      tone('triangle', [1500, 420], { dur: 0.9, peak: 0.07, attack: 0.2 });
    },
    thud() { // 岩が落ちた
      tone('sine', [130, 42], { dur: 0.4, peak: 0.6 });
      hiss({ dur: 0.32, peak: 0.42, filter: { type: 'lowpass', freq: [2400, 300] } });
    },
    // --- 学校 ---
    chime() { // キーンコーンカーンコーン
      [[9, 0], [5, 0.34], [7, 0.68], [0, 1.02]].forEach(([n, at]) => { tone('sine', [semi(n + 5), semi(n + 5)], { at, dur: 1.1, peak: 0.13, attack: 0.005 }); tone('triangle', [semi(n + 17), semi(n + 17)], { at, dur: 0.5, peak: 0.05, attack: 0.005 }); });
    },
    rattle() { // ドアがガタガタ
      for (let i = 0; i < 5; i++) { hiss({ at: i * 0.07, dur: 0.045, peak: 0.3, filter: { type: 'bandpass', freq: [900, 600], q: 2 } }); tone('square', [150, 110], { at: i * 0.07, dur: 0.035, peak: 0.07 }); }
    },
    slide() { // ガラッ!
      hiss({ dur: 0.2, peak: 0.6, attack: 0.02, filter: { type: 'bandpass', freq: [700, 2200], q: 0.9 } });
      tone('sine', [190, 70], { at: 0.13, dur: 0.16, peak: 0.5 }); tone('square', [240, 160], { at: 0.13, dur: 0.05, peak: 0.12 });
    },
    whistle2() { // 体育教師の笛
      for (let i = 0; i < 2; i++) tone('square', [2350, 2300], { at: i * 0.13, dur: i ? 0.22 : 0.09, peak: 0.05, attack: 0.01 });
    },
    chalk(fast) { hiss({ dur: fast ? 0.22 : 0.4, peak: 0.34, attack: 0.02, filter: { type: 'bandpass', freq: fast ? [3600, 1100] : [1300, 700], q: 1.4 } }); },
    paper() { // 紙の束が落ちる
      for (let i = 0; i < 4; i++) hiss({ at: i * 0.05, dur: 0.12, peak: 0.24, filter: { type: 'highpass', freq: [2600, 1600] } });
      tone('sine', [140, 60], { dur: 0.22, peak: 0.4 });
    },
    popOut() { tone('sine', [320, 980], { dur: 0.12, peak: 0.3 }); hiss({ dur: 0.05, peak: 0.2, filter: { type: 'highpass', freq: [1800, 3000] } }); }, // カツラが飛び出す「ポンッ」
    slip() { // つるっ：滑り笛が上がって落ちる
      tone('sine', [520, 1900], { dur: 0.32, peak: 0.24, attack: 0.02 }); tone('sine', [1700, 260], { at: 0.36, dur: 0.5, peak: 0.2 });
      tone('sine', [150, 50], { at: 0.4, dur: 0.2, peak: 0.45 });
    },
    correct() { // ピンポンピンポン! 100点
      [0, 0.13, 0.26, 0.39].forEach((at, i) => { const n = i % 2 ? 12 : 16; tone('triangle', [semi(n + 5), semi(n + 5)], { at, dur: i === 3 ? 0.6 : 0.16, peak: 0.17, attack: 0.004 }); });
    },
    wrong() { for (const at of [0, 0.16]) tone('sawtooth', [150, 146], { at, dur: at ? 0.4 : 0.12, peak: 0.12 }); }, // ブブー
    night() { // 蛍光灯が切れて、真っ暗になる。遠くで鐘
      for (const at of [0, 0.13, 0.3, 0.42]) { hiss({ at, dur: 0.05, peak: 0.4, filter: { type: 'highpass', freq: [3200, 5200] } }); tone('square', [118, 112], { at, dur: 0.06, peak: 0.08 }); }
      tone('sawtooth', [330, 28], { at: 0.5, dur: 1.5, peak: 0.13 }); tone('sine', [70, 34], { at: 0.5, dur: 1.2, peak: 0.55 });
      for (const [f, p] of [[164, 0.2], [247, 0.1], [411, 0.06]]) tone('sine', [f, f * 0.995], { at: 1.5, dur: 2.6, peak: p, attack: 0.01 });
    },
    wonder() { // 題名が出る：ひゅうう…という、ずれた和音
      for (const f of [311, 330, 466]) tone('sine', [f * 1.04, f * 0.97], { dur: 1.9, peak: 0.07, attack: 0.5 });
      hiss({ dur: 1.5, peak: 0.16, attack: 0.7, filter: { type: 'bandpass', freq: [500, 1500], q: 5 } });
    },
    /** 七不思議ごとの音。when … 0 題名が出た・1 気づく合図・2 道に出た */
    mystery(id, when) {
      const wood = (at, f) => tone('triangle', [f, f * 0.7], { at, dur: 0.05, peak: 0.3 });
      if (id === 'hanako') { if (when === 0) for (let i = 0; i < 3; i++) { wood(0.5 + i * 0.3, 260); tone('sine', [150, 80], { at: 0.5 + i * 0.3, dur: 0.1, peak: 0.4 }); } else if (when === 2) tone('sine', [620, 940], { dur: 0.4, peak: 0.1, attack: 0.05 }); } // コン、コン、コン
      if (id === 'jintai') { if (when === 0) for (let i = 0; i < 14; i++) wood(0.5 + i * 0.075, [900, 1200, 760][i % 3]); else if (when === 2) for (let i = 0; i < 4; i++) wood(i * 0.05, 900 + i * 130); }
      if (id === 'eyes') { if (when === 0) [[7, 0], [7, 0.17], [7, 0.34], [3, 0.51]].forEach(([n, at]) => { for (const o of [-12, 0]) tone('sawtooth', [semi(n + o), semi(n + o)], { at: 0.4 + at, dur: n === 3 ? 0.9 : 0.14, peak: 0.09, attack: 0.01 }); }); else if (when === 1) tone('sine', [900, 1700], { dur: 0.5, peak: 0.05, attack: 0.2 }); else { tone('sawtooth', [1500, 200], { dur: 0.25, peak: 0.1 }); hiss({ dur: 0.2, peak: 0.25, filter: { type: 'bandpass', freq: [3000, 700], q: 1 } }); } } // ジャジャジャジャーン
      if (id === 'piano') { for (const n of when === 0 ? [-12, -11, -6] : when === 1 ? [0, 1, 6] : [-17, -16]) tone('triangle', [semi(n), semi(n)], { at: when === 0 ? 0.5 : 0, dur: 0.8, peak: 0.16, attack: 0.004 }); if (when === 1) hiss({ dur: 0.5, peak: 0.2, filter: { type: 'bandpass', freq: [300, 180], q: 2 } }); }
      if (id === 'paper') { if (when === 1) hiss({ dur: 0.35, peak: 0.2, filter: { type: 'highpass', freq: [1500, 2600] } }); else if (when === 2) { hiss({ dur: 0.3, peak: 0.45, attack: 0.02, filter: { type: 'bandpass', freq: [250, 1400], q: 1 } }); tone('sine', [70, 160], { dur: 0.25, peak: 0.45 }); } }
      if (id === 'kinjiro') for (let i = 0; i < (when === 0 ? 4 : 1); i++) { const at = when === 0 ? 0.5 + i * 0.26 : 0; tone('sine', [95, 42], { at, dur: 0.18, peak: 0.55 }); hiss({ at, dur: 0.08, peak: 0.25, filter: { type: 'lowpass', freq: [700, 200] } }); } // ズシン、ズシン
      if (id === 'mirror') { if (when === 0) [0, 7, 12, 19, 24].forEach((n, i) => tone('sine', [semi(n + 12), semi(n + 11.6)], { at: 0.4 + i * 0.09, dur: 1, peak: 0.06, attack: 0.005 })); else if (when === 2) for (let i = 0; i < 5; i++) tone('sine', [2200 + i * 430, 2100 + i * 430], { at: i * 0.02, dur: 0.16, peak: 0.05 }); }
    },
    stampede() { // 大勢の上ばきの足音と、ざわめき
      for (let i = 0; i < 26; i++) { const at = i * 0.055 + (i % 3) * 0.013, k = Math.min(1, 0.3 + i / 18); hiss({ at, dur: 0.05, peak: 0.16 * k, filter: { type: 'bandpass', freq: [[900, 1250, 1050][i % 3], 420], q: 1.1 } }); }
      tone('sine', [62, 84], { dur: 1.5, peak: 0.3, attack: 0.5 });
      [[520, 640], [610, 560], [700, 820]].forEach((f, i) => tone('triangle', f, { at: 0.12 * i, dur: 1.1, peak: 0.035, attack: 0.35 }));
    },
    step(k) { hiss({ dur: 0.05, peak: 0.1, filter: { type: 'bandpass', freq: [k ? 1000 : 1250, 500], q: 1.2 } }); tone('sine', [k ? 180 : 210, 90], { dur: 0.05, peak: 0.12 }); }, // 上ばきの足音
    sizzle() { // マグマが広がる：「べしゃっ、じゅうう」
      tone('sine', [210, 60], { dur: 0.25, peak: 0.4 });
      hiss({ dur: 1.1, peak: 0.26, filter: { type: 'highpass', freq: [1800, 4200] } });
    },
    swell() { // 沖で波が立ち上がる：遠くから近づくうなり
      hiss({ dur: 3.4, peak: 0.5, attack: 2.2, filter: { type: 'lowpass', freq: [180, 900] } });
      tone('sine', [48, 74], { dur: 3.2, peak: 0.3, attack: 2 });
    },
    surge() { // 道に乗り上げる
      hiss({ dur: 1.3, peak: 0.45, attack: 0.12, filter: { type: 'bandpass', freq: [900, 2600, 700], q: 0.6 } });
    },
    tube() { // サーファーが止まって、トンネルが開く：上がる2音
      [7, 14].forEach((n, i) => tone('triangle', [semi(n), semi(n)], { at: i * 0.07, dur: 0.22, peak: 0.16 }));
    },
    crest() { // 頭の上を水が通りすぎる
      hiss({ dur: 1.0, peak: 0.55, attack: 0.03, filter: { type: 'bandpass', freq: [3200, 500], q: 0.5 } });
      tone('sine', [110, 48], { dur: 0.5, peak: 0.35 });
    },
    screech() { // 敵が横にずれる：タイヤの鳴き
      tone('sawtooth', [900, 1250, 760], { dur: 0.42, peak: 0.13, attack: 0.05, filter: { type: 'bandpass', freq: [1500, 1100], q: 3 } });
      hiss({ dur: 0.4, peak: 0.28, attack: 0.05, filter: { type: 'bandpass', freq: [2200, 1300], q: 2 } });
    },
    beat() { // 倒した：重い一撃 → 上がる和音
      tone('sine', [150, 38], { dur: 0.5, peak: 0.7 });
      hiss({ dur: 0.5, peak: 0.5, filter: { type: 'lowpass', freq: [4200, 300] } });
      [0, 4, 7, 12].forEach((n, i) => tone('triangle', [semi(n), semi(n)], { at: 0.1 + i * 0.07, dur: 0.5, peak: 0.2 }));
    },
    guard() { // 割れる音 → 合わない高さの破片
      hiss({ dur: 0.12, peak: 0.16, filter: { type: 'highpass', freq: [2500, 4500] } });
      [2090, 3310, 2770, 4180].forEach((f, i) =>
        tone('sine', [f, f * 0.97], { at: i * 0.035, dur: 0.36 - i * 0.04, peak: 0.08 }));
    },
  };

  function setHum(level, smooth) {
    if (level === hum.level) return; // 毎コマ同じ予約を積まない
    hum.level = level;
    hum.gain.gain.setTargetAtTime(level, ctx.currentTime, smooth);
  }

  // --- 外から呼ぶもの ---
  // 音の失敗でゲームを止めない
  const safe = (fn) => (...args) => { try { fn(...args); } catch { /* 音なしで続ける */ } };
  const shot = (fn) => safe((...args) => { if (ready()) fn(...args); });
  const quiet = (promise) => promise?.catch?.(() => {}); // 断られても、次のタップでまた試す

  const unlock = safe(() => {
    if (muted) return; // 消音中は、聴いている音楽などのじゃまをしない
    if (ctx?.state === 'closed') ctx = null;
    if (!ctx) build();
    if (!ctx) return;
    const wasAwake = awake;
    awake = true;
    // iOS は裏から戻ると 'interrupted' や 'suspended' のまま
    if (!wasAwake || ctx.state !== 'running') quiet(ctx.resume());
  });

  return {
    unlock,
    setKey(k) { key = k; },
    setBacking(on) { backing = on; },
    engine: safe((speed01, on) => {
      if (!ctx || !awake || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (!on) { cutUntil = 0; setHum(0, 0.12); return; }
      if (t < cutUntil) return;
      const s = clamp(speed01, 0, 1), pitch = 58 + 80 * s;
      if (Math.abs(pitch - hum.pitch) > 0.1) {
        hum.pitch = pitch;
        for (const { o, ratio } of hum.oscs) o.frequency.setTargetAtTime(pitch * ratio, t, 0.1);
        hum.filter.frequency.setTargetAtTime(420 + 700 * s, t, 0.1);
      }
      setHum(backing ? HUM.withMusic : HUM.alone, 0.25);
    }),
    lane: shot(fx.lane),
    ...Object.fromEntries(['chime', 'rattle', 'slide', 'whistle2', 'chalk', 'paper', 'popOut', 'slip', 'correct', 'wrong', 'step', 'stampede', 'night', 'wonder', 'mystery', 'fishy', 'bubble', 'leapOut', 'plop', 'swirl', 'gulp', 'sub', 'hop', 'moonLand', 'boing', 'twinkle', 'radio'].map((k) => [k, shot(fx[k])])),
    near: shot(fx.near),
    coin: shot(fx.coin),
    bank: shot(fx.bank),
    bump: shot(fx.bump),
    crash: shot(fx.crash),
    jump: shot(fx.jump),
    stomp: shot(fx.stomp),
    land: shot(fx.land),
    item: shot(fx.item),
    dash: shot(fx.dash),
    smash: shot(fx.smash),
    guard: shot(fx.guard),
    horn: shot(fx.horn),
    whistle: shot(fx.whistle),
    lock: shot(fx.lock),
    soup: shot(fx.soup),
    rumble: shot(fx.rumble), fall: shot(fx.fall), thud: shot(fx.thud), sizzle: shot(fx.sizzle),
    swell: shot(fx.swell),
    surge: shot(fx.surge),
    tube: shot(fx.tube),
    crest: shot(fx.crest),
    wok: shot(fx.wok),
    splat: shot(fx.splat),
    screech: shot(fx.screech),
    beat: shot(fx.beat),
    get muted() { return muted; },
    setMuted(value) {
      muted = Boolean(value);
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* 保存できなくても動く */ }
      safe(() => { if (ctx) master.gain.setTargetAtTime(muted ? 0 : LEVEL, ctx.currentTime, 0.02); })();
      if (!muted) unlock();
    },
    suspend: safe(() => {
      awake = false;
      if (ctx && ctx.state !== 'closed') quiet(ctx.suspend());
    }),
  };
}
