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
//      180x180 apple-touch-icon are all linked and load as their formats, and
//      the SVG favicon is the app icon file itself.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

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
// linked to the app's repository; the SVG favicon is a copy of it.
const APP_ICON = 'images/brand/jesse-app-icon.svg';
const APP_REPO = 'https://github.com/jeremyandrews/jesse-app';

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

// Favicons, read from a home page already open: the SVG favicon is the app icon
// file, the PNG fallback is a PNG, and the touch icon is a 180x180 PNG.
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
    const r = await page.request.get(l.href);
    if (!r.ok()) { fail(`favicon: ${l.rel} ${l.href} returned ${r.status()}`); continue; }
    const body = await r.body();
    if (l === svg) {
      if (appIcon && !body.equals(appIcon)) fail(`favicon: ${l.href} is not ${APP_ICON}`);
      continue;
    }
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
