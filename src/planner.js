// 「どの場面でも避けられる」を守る先読み。画面のことは何も知らない。
// 考え方：障害物は一定の速さで動き、自分の速さは時刻だけで決まるので、
// 「どの車線が、いつからいつまで塞がるか」を先に全部計算できる。
const DT = 0.05;
const EPS = 1e-6;
// 先読みはいつも同じ時刻の目盛り（0.05 秒ごと）の上で行う。目盛りがずれると保証が崩れる
export const onGrid = (t) => Math.ceil(t / DT - EPS) * DT;
const COOL = 6;                 // 車線変更のあと 0.3 秒は次を期待しない（人の手に合わせた余裕）
const STATES = 3 * (COOL + 1);
const ALL = new Array(STATES + 64).fill(1); // 障害物が全部過ぎたあと

/**
 * 時刻 t0 に、どの状態なら生き残れるか。
 * 返り値: [車線×待ち時間 …, 車線変更の途中の状態 …] の 0/1
 */
export function survivable(obstacles, t0, changeTime) {
  return table(obstacles, t0, changeTime)(t0);
}
// 時刻 t0 以降のどの目盛りでも引ける表を1回で作る
function table(obstacles, t0, changeTime) {
  const K = Math.ceil(changeTime / DT - 1e-9);
  let end = t0;
  for (const o of obstacles) if (o.tOut > end) end = o.tOut;
  const N = Math.ceil((end - t0) / DT) + 1;
  const occ = [new Uint8Array(N + K + 1), new Uint8Array(N + K + 1), new Uint8Array(N + K + 1)];
  for (const o of obstacles) {
    if (o.tOut <= t0) continue;
    const a = Math.max(0, Math.floor((o.tIn - t0) / DT + EPS));
    const b = Math.min(N, Math.ceil((o.tOut - t0) / DT - EPS));
    occ[o.lane].fill(1, a, b);
  }
  const S = new Uint8Array((N + K + 1) * STATES).fill(1);
  const at = (i, lane, cd) => i * STATES + lane * (COOL + 1) + cd;
  const clear = (lane, i, n) => {
    for (let j = i; j < i + n; j++) if (occ[lane][j]) return false;
    return true;
  };
  for (let i = N - 1; i >= 0; i--) {
    for (let l = 0; l < 3; l++) {
      if (occ[l][i]) { for (let c = 0; c <= COOL; c++) S[at(i, l, c)] = 0; continue; }
      for (let c = 0; c <= COOL; c++) S[at(i, l, c)] = S[at(i + 1, l, c ? c - 1 : 0)];
      if (!S[at(i, l, 0)] && clear(l, i, K)) {
        for (const to of [l - 1, l + 1]) {
          if (to >= 0 && to < 3 && clear(to, i, K) && S[at(i + K, to, COOL)]) S[at(i, l, 0)] = 1;
        }
      }
    }
  }
  return (t) => {
  const g = Math.round((t - t0) / DT);
  if (g >= N) return ALL;
  const out = Array.from(S.subarray(g * STATES, (g + 1) * STATES));
  for (const [from, to] of [[0, 1], [1, 0], [1, 2], [2, 1]]) {
    for (let k = 1; k < K; k++) {
      out.push(clear(from, g, k) && clear(to, g, k) && S[at(g + k, to, COOL)] ? 1 : 0);
    }
  }
  return out;
  };
}
export const stateIndex = (lane, cooldown) =>
  lane * (COOL + 1) + Math.min(COOL, Math.max(0, Math.ceil(cooldown / DT - 1e-9)));
export const COOLDOWN = COOL * DT;

/**
 * cand を足しても、見えて気づいた時点で助かる状態が1つも減らないか。
 * 気づく順に1つずつ足して確かめる（同時に見える物どうしの見落としを防ぐ）。
 */
export function isFair(obstacles, cand, changeTime) {
  const all = [...obstacles, cand].sort((a, b) => a.tKnow - b.tKnow);
  const first = all.indexOf(cand);
  let prev = table(all.slice(0, first), cand.tKnow, changeTime);
  for (let k = first; k < all.length; k++) {
    const t = all[k].tKnow, next = table(all.slice(0, k + 1), t, changeTime);
    const before = prev(t), after = next(t);
    for (let i = 0; i < after.length; i++) if (before[i] && !after[i]) return false;
    prev = next;
  }
  return true;
}
