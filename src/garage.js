import { PARTS, PRESETS, hexToHsl, hslToHex, loadPaint, pick, savePaint } from './paint.js';

// 色を選ぶ画面：見本を押す → 部品を選んで3本のつまみで自由に変える
export function createGarage(root, onChange) {
  let paint = loadPaint();
  let part = 'body';
  let hsl = hexToHsl(paint[part]);

  root.innerHTML = `
    <div class="presets" role="group" aria-label="見本"></div>
    <div class="parts" role="group" aria-label="色を変える部品"></div>
    <div class="sliders">
      <input type="range" data-k="h" min="0" max="359" aria-label="色合い">
      <input type="range" data-k="s" min="0" max="100" aria-label="鮮やかさ">
      <input type="range" data-k="l" min="8" max="96" aria-label="明るさ">
    </div>`;
  const [presetsEl, partsEl, slidersEl] = root.children;

  const presetBtns = PRESETS.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', p.name);
    b.innerHTML = PARTS.map(({ id }) => `<i style="background:${p[id]}"></i>`).join('');
    b.onclick = () => { paint = pick(p); hsl = hexToHsl(paint[part]); commit(); };
    presetsEl.append(b);
    return b;
  });
  const partBtns = PARTS.map(({ id, label }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<i></i>${label}`;
    b.onclick = () => { part = id; hsl = hexToHsl(paint[id]); render(); };
    partsEl.append(b);
    return b;
  });
  const sliders = [...slidersEl.children];
  for (const s of sliders) s.oninput = () => {
    hsl[s.dataset.k] = +s.value; // hsl を持ち続けるので、灰色まで下げても色合いを忘れない
    paint[part] = hslToHex(hsl.h, hsl.s, hsl.l);
    commit();
  };

  function render() {
    presetBtns.forEach((b, i) =>
      b.setAttribute('aria-pressed', PARTS.every(({ id }) => PRESETS[i][id] === paint[id])));
    partBtns.forEach((b, i) => {
      b.setAttribute('aria-pressed', PARTS[i].id === part);
      b.firstChild.style.background = paint[PARTS[i].id];
    });
    const { h, s, l } = hsl;
    const grads = {
      h: Array.from({ length: 13 }, (_, i) => hslToHex((i * 30) % 360, 85, 55)),
      s: [hslToHex(h, 0, l), hslToHex(h, 100, l)],
      l: [hslToHex(h, s, 8), hslToHex(h, s, 50), hslToHex(h, s, 96)],
    };
    for (const el of sliders) {
      el.value = Math.round(hsl[el.dataset.k]);
      el.style.setProperty('--track', `linear-gradient(90deg, ${grads[el.dataset.k].join(',')})`);
    }
  }
  function commit() { savePaint(paint); render(); onChange(paint); }

  render();
  onChange(paint);
  /** 部品の呼び名を変える（学校では、ランドセル・帽子・くつ） */
  return { names(list = PARTS.map((p) => p.label)) { partBtns.forEach((b, i) => { b.lastChild.textContent = list[i]; }); } };
}
