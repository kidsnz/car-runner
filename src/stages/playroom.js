import { CFG } from '../config.js';

// ライオンの部屋：ボス戦の舞台。いまは灰色の床と積み木だけの仮の姿
export const playroom = {
  id: 'playroom', name: 'ライオンの部屋', boss: true, dark: false,
  sky: [[0, '#c3c8cd'], [1, '#aeb5bd']],
  fog: ['#c3c8cd', 50, CFG.view],
  road: { ground: '#9b9ea2', asphalt: '#85898f', line: '#e6e6e4', center: '#b9bcc0' },
  light: { hemi: ['#ffffff', '#b9b6b0', 1.5], sun: ['#fff6e8', 1.9] },
  build({ put, rnd, LOOP, ROAD }) {
    const greys = ['#b2b5b9', '#a4a8ad', '#c0c2c5', '#92979d'];
    const pick = (l) => l[Math.floor(rnd() * l.length)];
    for (const side of [-1, 1]) {
      for (let s = 6; s < LOOP - 8; s += 13 + rnd() * 9) { // 大きな積み木
        const w = 5 + rnd() * 5, x = side * (ROAD + 5 + rnd() * 9), h = 4 + rnd() * 7;
        const kind = pick(['box', 'box', 'cylinder']);
        put(kind, { x, y: 0, s, w, h, d: w, color: pick(greys), rot: [0, rnd() * 0.8, 0] });
        const top = pick(['cone', 'box', 'sphere', null]);
        if (top) put(top, { x, y: h, s, w: w * 0.8, h: w * 0.7, d: w * 0.8, color: pick(greys), rot: [0, rnd(), 0] });
      }
      for (let s = 4; s < LOOP; s += 8) put('box', { x: side * (ROAD + 0.5), y: 0, s, w: 0.5, h: 0.5, d: 1.6, color: '#d4d6d8' });
    }
  },
};
