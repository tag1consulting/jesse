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
//   5. The Jesse app icon (the j> mark) is not in the home hero. It is loaded
//      and visible lower on the home page, in the "Set up your own" section,
//      at 320, 390 and 1440px, small (48 to 64px), not overflowing the
//      viewport, inside a link to the Jesse app repository, and a visible
//      text link in the same block goes there too.
//   6. Once, on the home page: the SVG favicon, the PNG fallback and the
//      180x180 apple-touch-icon are all linked and load as their formats, all
//      three are the lockup's white J on navy (matched by SHA-256 below), and
//      none of them is the app icon.
//   7. At 1440x900 and 1280x800 the home hero uses the first screen: the hero
//      Quick start button is fully inside the viewport on load, and between
//      the top of the hero's content and the bottom of its license line there
//      is no empty region taller than 120px across more than half the hero's
//      width (the lockup sitting alone with the right half empty beside it).

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Absolute, so the server's path containment check also works for a relative argument.
const root = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(path.join(root, 'index.html'))) {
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

// App icon: the home page shows images/brand/jesse-app-icon.svg below the hero,
// linked to the app's repository. It is not the favicon.
const APP_ICON = 'images/brand/jesse-app-icon.svg';
const APP_REPO = 'https://github.com/jeremyandrews/jesse-app';

// The favicons are the lockup's white J on navy: docs/theme/favicon.svg and
// favicon.png as shipped in PR 21, and docs/src/apple-touch-icon.png, rendered
// from that SVG at 180x180. SHA-256 of each file.
const WHITE_J = {
  svg: '4c4f4d092a0e803b7bd97d0f0b006dead19af1bc079f8720c55b6279ec428c60',
  png: '4a8ac2c00f1253c5967581fc82dd24db9017e7086aab51bf0baa46f49be31dd6',
  touch: '733ff6d3bc2845aa49360f666451f01ecec29694f828dbaafa74a78b890c38f2',
};
const sha256 = b => crypto.createHash('sha256').update(b).digest('hex');

const failures = [];
const fail = msg => failures.push(msg);
const browser = await chromium.launch();

async function open(url, theme, width, media, height = 800) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.addInitScript(t => localStorage.setItem('mdbook-theme', t), theme);
  const page = await ctx.newPage();
  if (media) await page.emulateMedia({ media });
  await page.goto(base + url, { waitUntil: 'load' });
  return [ctx, page];
}

// Favicons, read from a home page already open: the SVG favicon, the PNG
// fallback and the 180x180 touch icon are the white J files, not the app icon.
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
async function checkFavicons(page) {
  const links = await page.evaluate(() => [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map(l => ({ rel: l.rel, href: l.href })));
  const appIcon = fs.existsSync(path.join(root, APP_ICON)) ? fs.readFileSync(path.join(root, APP_ICON)) : null;
  if (!appIcon) fail(`favicon: ${APP_ICON} missing from the build`);
  const svg = links.find(l => l.rel !== 'apple-touch-icon' && l.href.endsWith('.svg'));
  const png = links.find(l => l.rel !== 'apple-touch-icon' && l.href.endsWith('.png'));
  const touch = links.find(l => l.rel === 'apple-touch-icon');
  if (!svg) fail(`favicon: no SVG icon link (${JSON.stringify(links)})`);
  if (!png) fail(`favicon: no PNG fallback icon link (${JSON.stringify(links)})`);
  if (!touch) fail('favicon: no apple-touch-icon link');
  for (const l of [svg, png, touch].filter(Boolean)) {
    if (l.href.includes('jesse-app-icon')) fail(`favicon: ${l.rel} links the app icon (${l.href})`);
    const r = await page.request.get(l.href);
    if (!r.ok()) { fail(`favicon: ${l.rel} ${l.href} returned ${r.status()}`); continue; }
    const body = await r.body();
    if (appIcon && body.equals(appIcon)) fail(`favicon: ${l.rel} ${l.href} is the app icon`);
    const want = l === svg ? WHITE_J.svg : l === png ? WHITE_J.png : WHITE_J.touch;
    if (sha256(body) !== want) fail(`favicon: ${l.rel} ${l.href} is not the white J asset (sha256 ${sha256(body)})`);
    if (l === svg) continue;
    if (body.length < 24 || !body.subarray(0, 8).equals(PNG_SIG)) { fail(`favicon: ${l.rel} ${l.href} is not a PNG`); continue; }
    if (l === touch && (body.readUInt32BE(16) !== 180 || body.readUInt32BE(20) !== 180)) fail(`favicon: apple-touch-icon is ${body.readUInt32BE(16)}x${body.readUInt32BE(20)}, expected 180x180`);
  }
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
      const app = await page.evaluate(async ([APP_ICON, APP_REPO]) => {
        // Match on the resolved URL, so any relative spelling of the icon's path counts.
        const iconUrl = new URL(APP_ICON, document.baseURI).href;
        const icons = [...document.querySelectorAll('img')].filter(i => i.src === iconUrl);
        const shown = el => {
          for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || parseFloat(c.opacity) === 0) return false; }
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };
        const inHero = icons.filter(i => i.closest('.jl-hero')).length;
        const lower = icons.filter(i => !i.closest('.jl-hero'));
        const out = { inHero, count: lower.length, vw: document.documentElement.clientWidth };
        const img = lower.find(i => i.closest('.jl-band')?.querySelector('#set-up-your-own'));
        if (!img) return out;
        // The icon is loading="lazy": bring it on screen and let it load before measuring.
        img.scrollIntoView({ block: 'center' });
        await img.decode().catch(() => {});
        const b = img.getBoundingClientRect();
        const hero = document.querySelector('.jl-hero');
        const visible = shown(img);
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        const link = img.closest('a');
        // The text link must be in the app block itself, next to the icon.
        const block = img.closest('.jl-app');
        const textLinks = block ? [...block.querySelectorAll('a')].filter(a => a !== link && a.getAttribute('href') === APP_REPO && a.textContent.trim().length > 0 && shown(a)) : [];
        return Object.assign(out, {
          ok: img.complete && img.naturalWidth > 0, visible, onTop: hit === img || (link && link.contains(hit)),
          alt: img.getAttribute('alt') || '', href: link ? link.getAttribute('href') : null,
          belowHero: b.top + window.scrollY >= hero.getBoundingClientRect().bottom + window.scrollY,
          l: b.left, r: b.right, w: b.width, h: b.height, textLinks: textLinks.length,
        });
      }, [APP_ICON, APP_REPO]);
      if (app.inHero) fail(`${theme} ${width} home: the app icon is still in the hero`);
      if (app.count !== 1) fail(`${theme} ${width} home: expected 1 app icon below the hero, got ${app.count}`);
      if (app.ok === undefined) fail(`${theme} ${width} home: no app icon in the "Set up your own" section`);
      else {
        if (!app.ok || !app.visible || !app.onTop) fail(`${theme} ${width} home: app icon not shown (loaded ${app.ok}, visible ${app.visible}, on top ${app.onTop})`);
        if (!app.belowHero) fail(`${theme} ${width} home: app icon is not below the hero`);
        if (app.w < 48 || app.w > 64 || Math.abs(app.w - app.h) > 0.5) fail(`${theme} ${width} home: app icon is ${app.w.toFixed(1)}x${app.h.toFixed(1)}px, expected a 48 to 64px square`);
        if (app.l < 0 || app.r > app.vw) fail(`${theme} ${width} home: app icon ${app.l.toFixed(1)}..${app.r.toFixed(1)} outside 0..${app.vw}`);
        if (app.href !== APP_REPO) fail(`${theme} ${width} home: app icon links to ${app.href}, expected ${APP_REPO}`);
        if (app.alt.trim().length < 10) fail(`${theme} ${width} home: app icon alt "${app.alt}" is not descriptive`);
        if (app.textLinks < 1) fail(`${theme} ${width} home: no visible text link to ${APP_REPO} in the app block`);
      }
      if (theme === 'light' && width === 1440) await checkFavicons(page);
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
  // First screen at desktop sizes: the hero Quick start is on screen and the hero has no large empty region.
  for (const [width, height] of [[1440, 900], [1280, 800]]) {
    const [ctx, page] = await open('', theme, width, null, height);
    const r = await page.evaluate(([VB_W, CLEAR, INK_W]) => {
      const hero = document.querySelector('.jl-hero');
      const btn = hero && hero.querySelector('.jl-btn');
      const inner = hero && hero.querySelector('.jl-inner');
      if (!btn || !inner) return null;
      const box = e => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      // Content boxes: the lockup's ink (the file minus its clear space), then every text block and button.
      const parts = [];
      for (const i of hero.querySelectorAll('.jl-lockup img')) {
        if (getComputedStyle(i).display === 'none') continue;
        const b = box(i), s = (b.r - b.l) / VB_W, ink = (299 - 2 * CLEAR) * s;
        parts.push({ l: b.l + CLEAR * s, r: b.l + (CLEAR + INK_W) * s, t: b.t + CLEAR * s, b: b.t + CLEAR * s + ink });
      }
      for (const e of hero.querySelectorAll('h1, p, .jl-actions > *')) parts.push(box(e));
      const ib = box(inner), half = (ib.r - ib.l) / 2;
      const top = Math.min(...parts.map(p => p.t)), bottom = Math.max(...parts.map(p => p.b));
      // Walk the hero 1px at a time; a row is empty across half the width when its widest gap between content boxes exceeds half the hero.
      let run = 0, worst = 0, at = 0;
      for (let y = Math.floor(top); y <= bottom; y++) {
        const xs = parts.filter(p => p.t <= y && p.b > y).map(p => [Math.max(p.l, ib.l), Math.min(p.r, ib.r)]).sort((a, b) => a[0] - b[0]);
        let x = ib.l, gap = 0;
        for (const [l, r] of xs) { gap = Math.max(gap, l - x); x = Math.max(x, r); }
        gap = Math.max(gap, ib.r - x);
        if (gap > half) { run++; if (run > worst) { worst = run; at = y - run + 1; } } else run = 0;
      }
      return { btn: box(btn), vw: document.documentElement.clientWidth, vh: window.innerHeight, worst, at };
    }, [VB_W, CLEAR, INK_W]);
    if (!r) fail(`${theme} ${width}x${height} home: no hero Quick start button`);
    else {
      const b = r.btn;
      if (b.t < 0 || b.l < 0 || b.b > r.vh || b.r > r.vw) fail(`${theme} ${width}x${height} home: hero Quick start ${b.l.toFixed(0)},${b.t.toFixed(0)}..${b.r.toFixed(0)},${b.b.toFixed(0)} not fully inside the ${r.vw}x${r.vh} viewport`);
      if (r.worst > 120) fail(`${theme} ${width}x${height} home: hero has an empty region ${r.worst}px tall across more than half its width (from y ${r.at})`);
    }
    await ctx.close();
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
