// タイムアタックの記録を保存する。コースや設定を変えても、記録は消さない。
//
// 入れ物は「ステージの組（group）＋コースの番号」で、この名前は変えない。1つの記録は
//   { time, paint, d（ゴースト）, plan（走ったコースの指紋）, at（いつ） }
// コースの並びが変わると plan が変わる。前の plan の記録は「前のコース」として残り、新しい記録が3つ揃うまで一緒に走る。
const PRE = 'car-runner:rec:', KEEP = 3;
const store = () => globalThis.localStorage;
const good = (r) => r && r.time > 0 && r.paint;
const byTime = (a, b) => a.time - b.time;

/** 走りの並びの指紋。見た目や関係ない数字を変えても変わらない */
export function planOf(run) {
  const n = (v) => Math.round(v * 20), rows = [
    [run.goal, run.cfg.v0, run.cfg.vMax, run.cfg.rampTime],
    ...run.obstacles.map((o) => [o.type, o.lane, n(o.ta), o.slide ? n(o.slide.at) : 0, ...(o.cells ? [o.cells.join('')] : [])]),
    ...run.items.map((i) => [i.type, i.lane, n(i.ta)]),
  ];
  let h = 0;
  for (const c of JSON.stringify(rows)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
}

function read(group, course, storage) {
  try {
    const list = JSON.parse(storage.getItem(`${PRE}${group}:${course}`));
    return Array.isArray(list) ? list.filter(good) : [];
  } catch { return []; }
}
function write(group, course, list, storage) {
  const name = `${PRE}${group}:${course}`;
  try { storage.setItem(name, JSON.stringify(list)); return true; } catch { /* いっぱい。下で場所を空ける */ }
  try { // 前のコースのゴーストだけ外す。タイムは残す
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i); if (!k.startsWith(PRE) || k === name) continue;
      const other = JSON.parse(storage.getItem(k)), now = newest(other);
      storage.setItem(k, JSON.stringify(other.map((r) => (r.plan === now ? r : slim(r)))));
    }
    storage.setItem(name, JSON.stringify(list.map((r) => (r.plan === newest(list) ? r : slim(r)))));
    return true;
  } catch { return false; } // 保存できなくても遊べる
}
const slim = ({ d, ...r }) => r;
const newest = (list) => list.reduce((a, r) => (!a || (r.at || 0) > (a.at || 0) ? r : a), null)?.plan;

/** 一緒に走る過去の自分（速い順に3つまで）。plan のコースの記録が先で、足りなければ前のコースの記録（old: true） */
export function loadRecords(group, course, plan, storage = store()) {
  let list = read(group, course, storage);
  if (list.some((r) => r.plan === 'same')) { // 引き継いだ記録のうち、いまと同じコースの物
    for (const r of list) if (r.plan === 'same') r.plan = plan;
    write(group, course, list, storage);
  }
  const ok = list.filter((r) => Array.isArray(r.d) && r.d.length), now = ok.filter((r) => r.plan === plan).sort(byTime);
  const old = ok.filter((r) => r.plan !== plan).sort(byTime).map((r) => ({ ...r, old: true }));
  return [...now, ...old].slice(0, KEEP);
}
/** 選ぶ画面に出すタイム：いちばん新しく走ったコースでの最速 */
export function bestTime(group, course, storage = store()) {
  const list = read(group, course, storage), plan = newest(list);
  return list.filter((r) => r.plan === plan).sort(byTime)[0]?.time;
}
/** 同じコースの速い3つを残す。前のコースの記録は、そのまま残す */
export function saveRecord(group, course, plan, record, storage = store()) {
  const list = read(group, course, storage), at = Math.max(Date.now(), ...list.map((r) => (r.at || 0) + 1));
  const same = [...list.filter((r) => r.plan === plan), { ...record, plan, at }].sort(byTime).slice(0, KEEP);
  if (!same.some((r) => r.at === at)) same[0] = { ...same[0], at }; // 遅くて残らなくても「いま走ったコース」にする
  write(group, course, [...same, ...list.filter((r) => r.plan !== plan)], storage);
}

/**
 * 前の形の入れ物（car-runner:ta:<数字の組>:<コース>[:<版>]）から、一度だけ引き継ぐ。元の入れ物は消さない。
 * sig = いまの数字の組。これと同じで、版も最後の物なら、いまと同じコース
 */
const GROUPS = { '': 'base', cut: 'cut', rice: 'rice', wave: 'waves', waves: 'waves', fly: 'sky', herd: 'sky', seed: 'sky', tube: 'tube', lava: 'lava' };
const LAST = ['', 'cut', 'rice', 'waves', 'seed', 'tube', 'lava'];
export function inherit(sig, storage = store()) {
  try {
    if (storage.getItem(`${PRE}inherited`)) return 0;
    const found = new Map(); let n = 0;
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i), m = /^car-runner:ta:([^:]+):(\d+)(?::(\w+))?$/.exec(k), group = m && GROUPS[m[3] || ''];
      if (!group) continue;
      let list; try { list = JSON.parse(storage.getItem(k)); } catch { continue; }
      if (!Array.isArray(list)) continue;
      const same = m[1] === sig && LAST.includes(m[3] || ''), id = `${group}|${m[2]}`, to = found.get(id) || found.set(id, []).get(id);
      for (const r of list.filter(good)) { to.push({ ...r, plan: same ? 'same' : `old-${m[1]}-${m[3] || ''}`, at: same ? 2 : 1 }); n++; }
    }
    let ok = true;
    for (const [id, list] of found) { const [group, course] = id.split('|'); ok = write(group, course, [...list, ...read(group, course, storage)], storage) && ok; }
    if (ok) storage.setItem(`${PRE}inherited`, '1');
    return n;
  } catch { return 0; }
}
