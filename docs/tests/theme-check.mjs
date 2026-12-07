// Rendering checks for the jesse.help theme and the "Jesse, a Tag1 Innovation" lockup.
//
// Usage:
//   mdbook build docs -d /some/dir
//   node docs/tests/theme-check.mjs /some/dir
//
// Needs the `playwright` package and its Chromium. Set PLAYWRIGHT_MODULE to the
// package's index.mjs if it is not resolvable from this folder.
//
// Checks, in light and dark:
//   1. Every lockup on screen keeps its TAG1 mark at 75px or wider.
//   2. At 320px and 390px wide, the lockup ink (the file minus its clear space)
//      is fully inside the viewport on the home page and on a docs page, and
//      nothing scrolls sideways.
//   3. Printing the home page from either theme shows the light lockup.
//   4. The header word mark is painted on the home page and on docs pages.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
if (!root || !fs.existsSync(path.join(root, 'index.html'))) {
  console.error('usage: node docs/tests/theme-check.mjs <built book dir>');
  process.exit(2);
}
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff': 'font/woff', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(path.resolve(root)) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

// Lockup geometry in viewBox units (605 x 299): ink spans x 53..552, TAG1 mark is 121.92 wide.
const VB_W = 605, CLEAR = 53, INK_W = 499, MARK_W = 121.92;

const failures = [];
const fail = msg => failures.push(msg);
const browser = await chromium.launch();

async function open(url, theme, width, media) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 } });
  await ctx.addInitScript(t => localStorage.setItem('mdbook-theme', t), theme);
  const page = await ctx.newPage();
  if (media) await page.emulateMedia({ media });
  await page.goto(base + url, { waitUntil: 'load' });
  return [ctx, page];
}

for (const theme of ['light', 'navy']) {
  for (const width of [320, 390, 1440]) {
    // Home page: hero and footer lockups are <img> elements.
    {
      const [ctx, page] = await open('', theme, width);
      const r = await page.evaluate(([VB_W, CLEAR, INK_W]) => {
        const imgs = [...document.querySelectorAll('.jl-lockup img')].filter(i => getComputedStyle(i).display !== 'none');
        return {
          vw: document.documentElement.clientWidth,
          sw: document.documentElement.scrollWidth,
          imgs: imgs.map(i => { const b = i.getBoundingClientRect(); const s = b.width / VB_W; return { w: b.width, inkL: b.left + CLEAR * s, inkR: b.left + (CLEAR + INK_W) * s }; }),
        };
      }, [VB_W, CLEAR, INK_W]);
      if (r.imgs.length !== 2) fail(`${theme} ${width} home: expected 2 visible lockups, got ${r.imgs.length}`);
      if (r.sw > r.vw) fail(`${theme} ${width} home: scrolls sideways (${r.sw} > ${r.vw})`);
      for (const [n, i] of r.imgs.entries()) {
        const mark = i.w * MARK_W / VB_W;
        if (mark < 75) fail(`${theme} ${width} home lockup ${n}: TAG1 mark ${mark.toFixed(1)}px < 75px`);
        if (i.inkL < 0 || i.inkR > r.vw) fail(`${theme} ${width} home lockup ${n}: ink ${i.inkL.toFixed(1)}..${i.inkR.toFixed(1)} outside 0..${r.vw}`);
      }
      const wm = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.menu-title'), '::before'); return [s.visibility, s.backgroundImage]; });
      if (wm[0] !== 'visible' || !wm[1].includes('Jesse_')) fail(`${theme} ${width} home: header word mark not painted (${wm.join(' ')})`);
      await ctx.close();
    }
    // Docs page: the lockup is the background of main::after, 380px wide.
    {
      const [ctx, page] = await open('usage-guide.html', theme, width);
      const r = await page.evaluate(([VB_W, CLEAR, INK_W]) => {
        const main = document.querySelector('.content main');
        const a = getComputedStyle(main, '::after');
        const m = main.getBoundingClientRect();
        const boxL = m.left + parseFloat(a.marginLeft), boxR = m.right - parseFloat(a.marginRight);
        const size = parseFloat(a.backgroundSize), offset = parseFloat(a.backgroundPositionX);
        const inkL = boxL + offset + CLEAR * size / VB_W;
        return { vw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth, size, boxL, boxR, inkL, inkR: inkL + INK_W * size / VB_W, bg: a.backgroundImage };
      }, [VB_W, CLEAR, INK_W]);
      if (!r.bg.includes(theme === 'light' ? 'Jesse_Light_RGB' : 'Jesse_DarkBazaarTurquoise_RGB')) fail(`${theme} ${width} docs: wrong end lockup ${r.bg}`);
      if (r.size * MARK_W / VB_W < 75) fail(`${theme} ${width} docs: TAG1 mark below 75px`);
      if (r.sw > r.vw) fail(`${theme} ${width} docs: scrolls sideways (${r.sw} > ${r.vw})`);
      if (r.inkL < Math.max(0, r.boxL) - 0.5 || r.inkR > Math.min(r.vw, r.boxR) + 0.5) fail(`${theme} ${width} docs: end lockup ink ${r.inkL.toFixed(1)}..${r.inkR.toFixed(1)} clipped by box ${r.boxL.toFixed(1)}..${r.boxR.toFixed(1)} or viewport ${r.vw}`);
      const wm = await page.evaluate(() => getComputedStyle(document.querySelector('.menu-title'), '::before').visibility);
      if (wm !== 'visible') fail(`${theme} ${width} docs: header word mark hidden`);
      await ctx.close();
    }
  }
  // Print: paper is white whatever the screen theme, so the light lockup must print.
  {
    const [ctx, page] = await open('', theme, 1024, 'print');
    const shown = await page.evaluate(() => [...document.querySelectorAll('.jl-lockup img')].filter(i => getComputedStyle(i).display !== 'none').map(i => i.getAttribute('src')));
    if (shown.length !== 2 || shown.some(s => !s.includes('Jesse_Light_RGB'))) fail(`${theme} print home: lockups shown ${JSON.stringify(shown)}`);
    await ctx.close();
  }
}

await browser.close();
server.close();
if (failures.length) { console.log(`FAIL (${failures.length})`); for (const f of failures) console.log('  ' + f); process.exit(1); }
console.log('PASS');
