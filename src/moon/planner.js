// 3×3 の9マスで「どの場面でも避けられる」を守る先読み（planner.js の考え方を、縦にも広げた物）。
// マスの番号 = 段×3 + 車線（段 0 = 地面、2 = いちばん上）。1回に動けるのは、となりの1マスだけ。
import { onGrid } from '../planner.js';
const DT = 0.05, EPS = 1e-6, COOL = 6, W = COOL + 1, CELLS = 9, STATES = CELLS * W;
export const NEXT = Array.from({ length: CELLS }, (_, c) => {
  const x = c % 3, y = (c - x) / 3;
  return [x > 0 && c - 1, x < 2 && c + 1, y > 0 && c - 3, y < 2 && c + 3].filter((v) => v !== false);
});
const PAIRS = NEXT.flatMap((list, a) => list.map((b) => [a, b]));
export const COOLDOWN = COOL * DT;
export const stateIndex = (cell, cooldown) => cell * W + Math.min(COOL, Math.max(0, Math.ceil(cooldown / DT - 1e-9)));

/** 時刻 t0 以降のどの目盛りでも引ける「生き残れるか」の表 */
export function table(obstacles, t0, changeTime) {
  const K = Math.ceil(changeTime / DT - 1e-9);
  let end = t0;
  for (const o of obstacles) if (o.tOut > end) end = o.tOut;
  const N = Math.ceil((end - t0) / DT) + 1, L = N + K + 1;
  const busy = new Uint8Array(L * CELLS);
  for (const o of obstacles) {
    if (o.tOut <= t0) continue;
    const a = Math.max(0, Math.floor((o.tIn - t0) / DT + EPS)), b = Math.min(N, Math.ceil((o.tOut - t0) / DT - EPS));
    for (const c of o.cells) for (let i = a; i < b; i++) busy[i * CELLS + c] = 1;
  }
  const clear = (c, i, n) => { for (let j = i; j < i + n; j++) if (busy[j * CELLS + c]) return false; return true; };
  const S = new Uint8Array(L * STATES).fill(1);
  for (let i = N - 1; i >= 0; i--) for (let c = 0; c < CELLS; c++) {
    const at = i * STATES + c * W;
    if (busy[i * CELLS + c]) { S.fill(0, at, at + W); continue; }
    for (let w = 0; w <= COOL; w++) S[at + w] = S[at + STATES + (w ? w - 1 : 0)];
    if (!S[at] && clear(c, i, K)) for (const to of NEXT[c]) if (clear(to, i, K) && S[(i + K) * STATES + to * W + COOL]) { S[at] = 1; break; }
  }
  return (t) => {
    const g = Math.round((t - t0) / DT);
    if (g >= N) return null; // 全部過ぎたあと：どこでも助かる
    const out = Array.from(S.subarray(g * STATES, (g + 1) * STATES));
    for (const [a, b] of PAIRS) for (let k = 1; k < K; k++) out.push(clear(a, g, k) && clear(b, g, k) && S[(g + k) * STATES + b * W + COOL] ? 1 : 0);
    return out;
  };
}
export function survivable(obstacles, t0, changeTime) { return table(obstacles, t0, changeTime)(t0) ?? { fill: 1 }; }
export const alive = (S, cell, cooldown) => S.fill === 1 || !!S[stateIndex(cell, cooldown)];
/** cand を足しても、見えて気づいた時点で助かる状態が1つも減らないか */
export function isFair(obstacles, cand, changeTime) {
  const all = [...obstacles, cand].sort((a, b) => a.tKnow - b.tKnow), first = all.indexOf(cand);
  let prev = table(all.slice(0, first), cand.tKnow, changeTime);
  for (let k = first; k < all.length; k++) {
    const t = all[k].tKnow, next = table(all.slice(0, k + 1), t, changeTime), before = prev(t), after = next(t);
    if (after) for (let i = 0; i < after.length; i++) if (!after[i] && (!before || before[i])) return false;
    prev = next;
  }
  return true;
}
export { onGrid };
