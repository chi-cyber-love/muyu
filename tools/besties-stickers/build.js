#!/usr/bin/env node
/* 產生啾啾＆芋芋 24 張動態貼圖（LINE 動態貼圖規格：APNG）
 *   cd tools/besties-stickers && npm install && node build.js
 * 角色圖形直接取自 ../../besties.html，字型用「jf open 粉圓（Huninn，OFL 授權）」。
 * 輸出：stickers/besties/01.png … 24.png、main.png、tab.png，以及預覽用的 gif/。
 */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(ROOT, 'stickers/besties');
const WORK = path.join(__dirname, '.build');
const FRAMES = 20;                 // 每張 20 格
const SCALE = 2;                   // 先用 2 倍大畫，再縮小，線條比較平滑
const only = process.argv.slice(2); // 可以只重做幾張：node build.js 05 13

const fontCss = [path.join(__dirname, 'node_modules/@fontsource/huninn/index.css'), process.env.HUNINN_CSS].filter(Boolean).find(f => fs.existsSync(f));
if (!fontCss) { console.error('找不到粉圓字型：請先在 tools/besties-stickers 執行 npm install'); process.exit(1); }

const src = fs.readFileSync(path.join(ROOT, 'besties.html'), 'utf8');
const css = src.slice(src.indexOf('<style>') + 7, src.indexOf('</style>'));
const d0 = src.indexOf('<svg width="0" height="0"');
const defs = src.slice(d0, src.indexOf('</svg>', d0) + 6);
const charJs = src.slice(src.indexOf('const OJ='), src.indexOf('/* 表情 CSS'));
if (!charJs.includes('function YUYU')) { console.error('besties.html 的結構變了，找不到角色程式碼'); process.exit(1); }

fs.mkdirSync(WORK, { recursive: true });
const page = `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${'file://' + fontCss}">
<style>${css}</style><style id="stk"></style>
<style>html,body{margin:0;padding:0;background:transparent!important;min-height:0}#box{position:absolute;left:0;top:0;overflow:hidden}
#sv{display:block;overflow:hidden}text{font-family:Huninn,sans-serif}</style></head><body>
${defs}
<div id="box"><svg id="sv" xmlns="http://www.w3.org/2000/svg"><g id="fxb"></g><g id="chars"></g><g id="fx"></g><g id="tx"></g><text id="meas" x="-999" y="-999" font-family="Huninn"></text></svg></div>
<script>${charJs}</script>
<script>${fs.readFileSync(path.join(__dirname, 'scenes.js'), 'utf8')}</script>
<script>document.getElementById('stk').textContent=STICKERS.STICKER_CSS</script>
</body></html>`;
fs.writeFileSync(path.join(WORK, 'page.html'), page);

(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage({ deviceScaleFactor: SCALE, viewport: { width: 400, height: 320 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + path.join(WORK, 'page.html'));
  const info = await p.evaluate(async () => {
    await document.fonts.load('40px Huninn', STICKERS.allText);
    await document.fonts.ready;
    return { scenes: STICKERS.SCENES, extra: STICKERS.EXTRA, font: document.fonts.check('40px Huninn', STICKERS.allText) };
  });
  if (!info.font) console.warn('警告：粉圓字型沒有完整載入');
  const ids = info.scenes.map(s => s.id).concat(info.extra).filter(id => !only.length || only.includes(id));
  for (const id of ids) {
    const dir = path.join(WORK, 'frames', id);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const { W, H } = await p.evaluate(id => STICKERS.setup(id), id);
    const n = id === 'tab' ? 1 : FRAMES;
    for (let i = 0; i < n; i++) {
      await p.evaluate(([t, i]) => STICKERS.draw(t, i), [id === 'tab' ? .25 : i / n, i]);
      await p.screenshot({ path: path.join(dir, String(i).padStart(2, '0') + '.png'), omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } });
    }
    process.stdout.write(id + ' ');
  }
  await browser.close();
  console.log();
  if (errs.length) { console.error('頁面錯誤：', errs); process.exit(1); }
  fs.writeFileSync(path.join(WORK, 'list.json'), JSON.stringify(info.scenes, null, 1));
  execFileSync('python3', [path.join(__dirname, 'encode.py'), WORK, OUT, ...ids], { stdio: 'inherit' });
})();
