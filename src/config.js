// 手触りの数字は全部ここ。長さ=メートル、時間=秒、速さ=メートル/秒。
export const CFG = {
  laneW: 3.4,
  changeTime: 0.18,      // 車線を1つ移る時間
  v0: 24, vMax: 55, rampTime: 50, // 速さ：始め → 上限、近づく早さ
  view: 175,             // 障害物が見え始める距離
  carLen: 4.2,
  hitW: 1.45,            // 横の当たり判定（見た目 1.8 より小さい）
  hitLen: 0.92,          // 縦の当たり判定（見た目に対する割合）

  // 障害物
  types: {
    slow: { len: 4.2, u: 10, h: 1.42 },
    truck: { len: 8.5, u: 10, h: 2.4 },
    oncoming: { len: 4.2, u: -10, h: 1.42 },
    monster: { len: 7, u: 5, h: 3.0, bonus: 2 }, // 2車線を塞ぐ。ほかの車の半分の速さ。飛び越えの点は2倍
    barrier: { len: 1.2, u: 0, h: 1.2 },
  },
  firstAt: 4.5,          // 最初の障害物が来る時刻
  gapStart: 1.6, gapEnd: 0.9, // 障害物の間隔：始め → 最高速のとき
  dense: 10, rest: 3,    // 詰まった区間と休みの区間
  // 敵（モンスタートラック）
  monster: {
    first: 0.6, other: 0.08, // 出やすさ：休みの直後・それ以外
    swerve: 0.65,            // 横にずれて塞いでくる割合
    warn: 2.0, slide: 0.55,  // ぶつかる何秒前にずれ始めるか・ずれるのにかかる時間
    beatPts: 1000,           // 倒した点
  },
  react: 0.35,           // 見えてから気づくまで
  planAhead: 16,

  // ゲージジャンプ
  gauge: {
    dist: 450,             // この距離を走ると満タン（m）
    near: 0.12, trick: 0.1, // すり抜け1回・飛び越えや踏みつけ1回で溜まる分
    jump: { time: 1.0, h: 3.6 },
  },

  // アイテム（h は高さ）
  item: {
    every: [4.5, 7],             // 何秒おきに置くか
    jump: { time: 1.15, h: 4.2, lead: 0.38 }, // 飛んでいる時間・高さ・車のどれだけ手前に置くか
    stomp: { time: 0.85, h: 2.2 },            // 屋根を踏んだときの跳ね
    hop: { time: 0.5, h: 1.1 },               // 着地できないときの小さな跳ね
    dash: 2.4, dashPace: 1.5,  // 無敵で走る時間・速さの倍率
    overPts: 150, stompPts: 250, smashPts: 100,
  },

  // 点
  near: 0.45,            // この秒数より際どければ「すり抜け」
  nearPts: 100,
  oncomingBonus: 2,
  chainTime: 3,          // この秒数すり抜けが無ければ点が確定する
  chainMax: 10,
  coinPts: 50,
};
