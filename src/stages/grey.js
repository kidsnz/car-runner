import * as THREE from 'three';
import { CFG } from '../config.js';

// 灰色の街：最初の箱の試作。まだ塗られていない街
export const grey = {
  id: 'grey', name: '灰色の街', dark: false,
  sky: [[0, '#d6d6d6'], [1, '#d6d6d6']],
  fog: ['#d6d6d6', 45, CFG.view],
  road: { ground: '#a9a9a9', asphalt: '#747474', line: '#ececec', center: '#c2a044' },
  light: { hemi: ['#ffffff', '#b4b4b4', 1.4], sun: ['#ffffff', 1.9] },
  build({ put, rnd, LOOP, ROAD }) {
  const DASH = 10;
  const r = (a, b) => a + (b - a) * rnd();
  const add = (x, y, s, w, h, d, c) => put('box', { x, y, s, w, h, d, color: new THREE.Color().setRGB(c, c, c, THREE.SRGBColorSpace) });

  for (const side of [-1, 1]) {
    // 手前の建物
    for (let s = r(0, 6); ;) {
      const d = r(9, 24), w = r(8, 16), h = r(5, 20), c = r(0.5, 0.74);
      if (s + d > LOOP) break;
      const x = side * (r(11.5, 17) + w / 2);
      add(x, 0, s + d / 2, w, h, d, c);
      if (rnd() < 0.4) add(x, h, s + d / 2, w * 0.6, r(2, 9), d * 0.6, c + 0.05); // 上の段
      s += d + r(3, 15);
    }
    // 奥の高い建物
    for (let s = r(0, 20); ;) {
      const d = r(16, 34), w = r(14, 24);
      if (s + d > LOOP) break;
      add(side * (r(38, 56) + w / 2), 0, s + d / 2, w, r(20, 46), d, r(0.62, 0.76));
      s += d + r(10, 34);
    }
    // 路肩の低い杭（いちばん速さを感じる所）
    for (let s = 5; s < LOOP; s += DASH) add(side * (ROAD + 0.4), 0, s, 0.16, 0.9, 0.16, 0.86);
    // 街灯。腕は外側へ
    for (let s = 20; s < LOOP; s += 40) {
      add(side * (ROAD + 1.5), 0, s, 0.2, 8, 0.2, 0.42);
      add(side * (ROAD + 2.2), 7.8, s, 1.6, 0.16, 0.3, 0.42);
    }
  }
  // 道をまたぐ門。いちばん低い所で 7.4 m
  for (const s of [90, 250, 410]) {
    const leg = ROAD + 1.5;
    for (const side of [-1, 1]) add(side * leg, 0, s, 0.45, 8.6, 0.45, 0.46);
    add(0, 8, s, leg * 2, 0.6, 0.5, 0.46);
    add(s === 250 ? -CFG.laneW : CFG.laneW, 7.4, s + 0.4, 4.6, 1.9, 0.2, 0.6);
  }
  },
};
