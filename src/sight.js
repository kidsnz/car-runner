import { moveTo, road, setPath } from './bend.js';

// 曲がる道の見通し。1周のどこでも、高さ 1 m の物が何メートル先まで見えるかを返す。検査で使う。
//   wall … 内側の崖までの距離（道の中心から）  half … 画面の横の半分の角度（ラジアン）
export const LOOK = { far: 70, pull: 0.62, max: 5.5 }; // カメラが見る先・どれだけ寄せるか・上限（12 m 先でのずれ）
export const lookX = () => {
  const x = road(LOOK.far).x / (LOOK.far + 8) * 20 * LOOK.pull;
  return Math.max(-LOOK.max, Math.min(LOOK.max, x));
};
export function sight(path, { wall, half, eye = 4.6, back = 8, loop = 480 }) {
  const worst = { crest: 175, wall: 175, edge: 175 };
  setPath(path);
  for (let s = 0; s < loop; s += 4) {
    moveTo(s);
    const line = Array.from({ length: 45 }, (_, i) => road(i * 4)), yaw = Math.atan2(lookX(), 20);
    for (let i = 5; i < line.length; i++) {
      const d = i * 4, q = line[i];
      for (const lane of [-3.4, 0, 3.4]) for (const cx of [-2, 0, 2]) {
        const tx = q.x + lane;
        if (Math.abs(Math.atan2(tx - cx, d + back) - yaw) > half) worst.edge = Math.min(worst.edge, d);
        for (let j = 1; j < i; j++) {
          const f = (j * 4 + back) / (d + back), m = line[j];
          if (eye + (q.y + 1 - eye) * f < m.y) worst.crest = Math.min(worst.crest, d);
          if (Math.abs(cx + (tx - cx) * f - m.x) > wall) worst.wall = Math.min(worst.wall, d);
        }
      }
    }
  }
  setPath(null);
  return worst;
}

/**
 * 景色を置いてよい場所。need(s, side) … s の地点の左(-1)・右(+1)で、高い物（1.2 m 超）を置いてよい |x| の最小。
 * これより道に近いと、カーブの内側で far メートル先が隠れる
 */
export function clearance(path, { far = 126, eyeX = 2, back = 8, loop = 480, step = 4 } = {}) {
  const n = loop / step, out = [new Float32Array(n), new Float32Array(n)];
  setPath(path);
  for (let a = 0; a < n; a++) {
    moveTo(a * step);
    const line = Array.from({ length: Math.ceil(far / step) + 1 }, (_, i) => road(i * step).x);
    for (let i = 3; i < line.length; i++) for (const lane of [-4.4, 4.4]) for (const cx of [-eyeX, eyeX]) {
      for (let j = 0; j < i; j++) {
        const x = cx + (line[i] + lane - cx) * (j * step + back) / (i * step + back) - line[j], at = (a + j) % n;
        if (-x > out[0][at]) out[0][at] = -x;
        if (x > out[1][at]) out[1][at] = x;
      }
    }
  }
  setPath(null);
  return (s, side) => {
    const l = out[side < 0 ? 0 : 1], i = Math.round(s / step);
    return Math.max(l[((i - 1) % n + n) % n], l[(i % n + n) % n], l[(i + 1) % n]) + 0.5;
  };
}
