// 同じ Wi-Fi のスマホで遊ぶ：`npm run phone`。QRコードのページを開き、止めるまで dist/ を配る（外のネットには出ない）
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const lan = Object.entries(networkInterfaces()).flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a.address)).map((a) => ({ name, ip: a.address })))
  .sort((a, b) => b.name.startsWith('en') - a.name.startsWith('en'))[0];
if (!lan) { console.error('Wi-Fi につながっていないようです'); process.exit(1); }
const port = 4180;
await preview({ preview: { host: lan.ip, port, strictPort: true } });
const url = `http://${lan.ip}:${port}/`;

// QRコードは macOS の機能で作る（道具を足さない）
const png = execFileSync('osascript', ['-l', 'JavaScript', '-e', `
ObjC.import('CoreImage'); ObjC.import('AppKit');
const f = $.CIFilter.filterWithName('CIQRCodeGenerator');
f.setValueForKey($(${JSON.stringify(url)}).dataUsingEncoding($.NSUTF8StringEncoding), 'inputMessage');
f.setValueForKey($('M'), 'inputCorrectionLevel');
const rep = $.NSBitmapImageRep.alloc.initWithCIImage(f.outputImage);
ObjC.unwrap(rep.representationUsingTypeProperties(4, $({})).base64EncodedStringWithOptions(0));`]).toString().trim();
const dir = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url)); // 作り直せる物なのでここへ
mkdirSync(dir, { recursive: true });
const page = `${dir}phone-qr.html`;
writeFileSync(page, `<!doctype html><html lang="ja"><meta charset="utf-8"><title>スマホで遊ぶ</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:20px;font:600 20px/1.7 system-ui,"Hiragino Sans",sans-serif;color:#1c1d1f;background:#f3efe6;text-align:center}img{width:min(56vh,80vw);image-rendering:pixelated;background:#fff;padding:12px;border-radius:20px}small{font-weight:500;font-size:15px;color:#555}</style>
<img alt="" src="data:image/png;base64,${png}"><div>iPhone のカメラで読み取る<br>${url}<br><small>Mac と同じ Wi-Fi で。この Mac が起きている間だけ遊べます</small></div></html>`);
if (!process.argv.includes('--quiet')) execFileSync('open', ['-a', 'Google Chrome', page]);
console.log(`スマホで開く: ${url}\nQRコード: ${page}\n止めるときは Ctrl+C`);
