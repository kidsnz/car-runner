// BGM の土台：拍を数えて、曲（songs/）に「この16分音符で何を鳴らすか」を聞く。音声ファイルは使わない。
//
// 曲の約束： export const xxx = { name, bpm, swing?, key?(paint), step(n, t, s, kit) }
//   n … 曲の頭から数えた16分音符（16 で1小節）   t … 鳴らす時刻（ctx の秒）
//   s … { star, build, from, rise, lap, bar, air, dash, speed, paint, key }（star と build は拍の頭でだけ変わる）
//       star  = ゲージ満タン。別の曲に聞こえるくらい派手にする。土台がテンポと調も上げる
//       build 0〜3 = 満タンまでのゲージ（1/4 ごと）。ふだんの曲はいつも全部の音で鳴らし、build で少しずつ煽る
//       from  = star か、ふだんに切り替わってからの16分音符の数   rise = その拍で build か star が上がった
//       lap   = 満タンになった回数（進行や調子を変える）
//   starTempo（既定 1.22 倍）・starKey（既定 +2 半音）で、スター中の上げ方を曲ごとに変えられる
//   key(paint) は曲の主音を半音で返す（0 = ラ）。効果音もこの調に合わせる
const AHEAD = 0.16; // 先に予約しておく秒数

export function createMusic(songs) {
  let ctx = null, tail, filter, level, ducked, noiseBuf, kit;
  let index = 0, n = 0, next = 0, playing = false;
  const s = { star: false, build: 0, from: 0, rise: false, lap: 0, bar: 0, air: false, dash: false, speed: 0, paint: null, key: 0 };

  function attach(c, destination) { // AudioContext ができたら sound.js から呼ばれる
    ctx = c;
    filter = c.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 18000; filter.Q.value = 0.8;
    level = c.createGain(); level.gain.value = 0;
    filter.connect(level); level.connect(destination);
    ducked = c.createGain(); ducked.connect(filter);
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    kit = makeKit();
    playing = false;
  }

  function makeKit() {
    // 音源 → （フィルター）→ 音量 → （左右）→ 曲の出口
    function chain(src, { t, dur, peak, attack = 0.004, hold = false, cut, kind = 'lowpass', q = 0.8, pan, duck }) {
      const nodes = [src];
      if (cut) {
        const f = ctx.createBiquadFilter();
        f.type = kind; f.Q.value = q;
        const [a, b = a] = [].concat(cut);
        f.frequency.setValueAtTime(a, t);
        if (b !== a) f.frequency.exponentialRampToValueAtTime(b, t + dur);
        nodes.push(f);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      if (hold) { g.gain.setValueAtTime(peak, t + Math.max(attack, dur - 0.03)); g.gain.linearRampToValueAtTime(0, t + dur); }
      else { g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.005); }
      nodes.push(g);
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; nodes.push(p); }
      nodes.forEach((node, i) => node.connect(nodes[i + 1] ?? (duck ? ducked : filter)));
      src.onended = () => nodes.forEach((node) => node.disconnect());
      src.start(t); src.stop(t + dur + 0.02);
    }
    return {
      /** MIDI 番号 → Hz（69 = ラ 440） */
      hz: (midi) => 440 * 2 ** ((midi - 69) / 12),
      /** 音程のある音。to で滑らせる。hold: true で伸ばし切る（無ければ減衰）。duck: true でキックに合わせて引っ込む */
      note({ freq, to, type = 'sawtooth', detune = 0, ...o }) {
        const osc = ctx.createOscillator();
        osc.type = type; osc.detune.value = detune;
        osc.frequency.setValueAtTime(freq, o.t);
        if (to) osc.frequency.exponentialRampToValueAtTime(to, o.t + o.dur);
        chain(osc, o);
      },
      /** 雑音。cut と kind で色を付ける。rate を下げると粗い音になる */
      noise({ rate = 1, ...o }) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = rate;
        chain(src, o);
      },
      kick(t, peak = 0.8) {
        this.note({ t, freq: 165, to: 46, type: 'sine', dur: 0.26, peak });
        this.noise({ t, dur: 0.018, peak: peak * 0.25, cut: 2500 }); // 小さいスピーカーでも分かる頭の音
      },
      clap(t, peak = 0.3) {
        for (const d of [0, 0.011, 0.023]) this.noise({ t: t + d, dur: d === 0.023 ? 0.16 : 0.02, peak, cut: 1500, kind: 'bandpass', q: 0.9 });
      },
      hat(t, peak = 0.1, dur = 0.045) { this.noise({ t, dur, peak, cut: 7500, kind: 'highpass' }); },
      /** duck: true の音を、t で depth まで下げて time 秒で戻す */
      duck(t, depth = 0.35, time = 0.2) {
        ducked.gain.setValueAtTime(depth, t);
        ducked.gain.linearRampToValueAtTime(1, t + time);
      },
    };
  }

  const song = () => songs[index];
  function restart() { n = 0; next = ctx.currentTime + 0.06; s.star = false; s.build = 0; s.from = 0; s.rise = false; }

  return {
    attach,
    get name() { return song()?.name ?? 'なし'; },
    get key() { return (song()?.key?.(s.paint) ?? 0) + (s.star && song() ? song().starKey ?? 2 : 0); },
    get index() { return index; },
    /** 次の曲へ。最後の次は「なし」 */
    /** 名前で選ぶ。前の版は番号で覚えていたので、数字ならその頃の並びで読む */
    choose(saved) {
      const name = /^\d+$/.test(saved ?? '') ? ['ハウス', 'Atari', 'D&B', 'なし'][+saved] : saved, i = songs.findIndex((s) => s.name === name);
      this.select(name === 'なし' ? songs.length : Math.max(0, i));
    },
    select(i) { index = ((i % (songs.length + 1)) + songs.length + 1) % (songs.length + 1); if (ctx) restart(); },
    restart() { if (ctx) restart(); },
    /**
     * 毎コマ呼ぶ。on が false の間は新しい音を予約しない。
     * volume 0〜1、gauge 0〜1、lap・air・dash・speed・paint は今の走りの状態
     */
    update({ on, volume = 1, gauge = 0, lap = 0, air = false, dash = false, speed = 0, paint, muffle = false }) {
      s.paint = paint;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime, cur = song();
      const active = !!(on && cur);
      level.gain.setTargetAtTime(active ? volume : 0, now, active ? 0.08 : 0.12);
      // ジャンプ中とぶつかった後はこもらせる
      filter.frequency.setTargetAtTime(muffle ? 260 : air ? 750 : 18000, now, air || muffle ? 0.09 : 0.05);
      if (!active) { playing = false; return; }
      if (!playing) { playing = true; restart(); }
      s.air = air; s.dash = dash; s.speed = speed; s.key = this.key;
      if (next < now - 0.05) next = now + 0.02; // 画面が止まっていた分は、追いかけずに飛ばす
      while (next < now + AHEAD) {
        if (n % 4 === 0) {
          const star = gauge >= 1, build = star ? 3 : Math.floor(gauge * 4);
          s.rise = (star && !s.star) || build > s.build;
          if (star !== s.star) { s.from = 0; n = 0; } // 切り替わりは小節の頭から
          s.star = star; s.build = build; s.lap = lap; s.bar = Math.floor(n / 16); s.key = this.key;
        }
        const len = 60 / (cur.bpm * (s.star ? cur.starTempo ?? 1.22 : 1)) / 4;
        cur.step(n, next + (n % 2 ? len * (cur.swing || 0) : 0), s, kit);
        if (n % 4 === 3) s.rise = false;
        n++; s.from++; next += len;
      }
    },
    get debug() { return { ctx, out: level, s, n }; },
  };
}
