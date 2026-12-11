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
//      180x180 apple-touch-icon are all linked and load as their formats, none
//      links the app icon, the SVG and PNG favicons are the lockup's white J on
//      navy (matched by SHA-256 below), and the touch icon's pixels match that
//      SVG drawn at 180x180.
//   7. At 1440x900 and 1280x800 the home hero uses the first screen: the hero
//      Quick start link is visible and fully inside the viewport on load, and
//      in the part of the hero on screen, padding included, there is no empty
//      rectangle taller than 120px and wider than half the hero's content
//      column (the lockup sitting alone with the right half empty beside it).
//   8. The hero schematic: an inline SVG with role="img" and the aria label
//      below, inside an element drawn with the shared Frame style (t1-frame).
//   9. The hero Quick start is Fork OrangeRed (computed background
//      rgb(230, 92, 0) on its label and chevron blocks), and no other element
//      in the hero (pseudo elements and SVG fill and stroke included) uses
//      that colour.
//  10. At 1440x900 and 1280x800 the Frame is fully inside the viewport, every
//      text element of the schematic is inside the Frame and overlaps no other,
//      and the Frame's bottom is within 8px of the license line's last baseline.
//  11. At 390px the hero runs lockup, headline, intro, actions, Frame, license
//      line from top to bottom, and the Quick start and "How Jesse works"
//      labels are each on one line and share one row.
//  12. The schematic's spacing, measured on its painted outlines at 320 and
//      390px and at 1440x900 and 1280x800: both ends of each arrow are 10px
//      or more from every other shape, each label is 12px or more from every
//      other label and from every shape it does not name, every shape is 16px
//      or more inside the Frame's rule, and labels render at 12px or more on
//      desktop and 11px or more at 390px.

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
// favicon.png as shipped in PR 21 (SHA-256 of each file). The touch icon,
// docs/src/apple-touch-icon.png, is that SVG rendered at 180x180 and is
// compared by its pixels, so re-encoding it does not matter.
const WHITE_J = {
  svg: '4c4f4d092a0e803b7bd97d0f0b006dead19af1bc079f8720c55b6279ec428c60',
  png: '4a8ac2c00f1253c5967581fc82dd24db9017e7086aab51bf0baa46f49be31dd6',
};
const SCHEMATIC_LABEL = 'Your notes go to the agent, which hands you a briefing.';
const ORANGE = 'rgb(230, 92, 0)';
const sha256 = b => crypto.createHash('sha256').update(b).digest('hex');

// Tallest empty rectangle wider than half the column. `parts` are content boxes
// {l, r, t, b}; `col` is the column {l, r}; rows run from `top` to `bottom`.
// A row can have at most one gap wider than half the column, so a qualifying
// rectangle lies inside that gap on every row it spans: for each end row, walk
// back while the running intersection of those gaps stays wider than half.
function emptyRun(parts, col, top, bottom) {
  const half = (col.r - col.l) / 2, gaps = [];
  for (let y = Math.floor(top); y < Math.ceil(bottom); y++) {
    const xs = parts.filter(p => p.t <= y + 0.5 && p.b > y + 0.5).map(p => [Math.max(p.l, col.l), Math.min(p.r, col.r)]).filter(([l, r]) => r > l).sort((a, b) => a[0] - b[0]);
    let x = col.l, g = null;
    for (const [l, r] of [...xs, [col.r, col.r]]) { if (l - x > half) g = [x, l]; x = Math.max(x, r); }
    gaps.push(g);
  }
  let worst = 0, at = 0;
  for (let j = 0; j < gaps.length; j++) {
    let L = -Infinity, R = Infinity;
    for (let i = j; i >= 0 && gaps[i]; i--) {
      L = Math.max(L, gaps[i][0]); R = Math.min(R, gaps[i][1]);
      if (R - L <= half) break;
      if (j - i + 1 > worst) { worst = j - i + 1; at = Math.floor(top) + i; }
    }
  }
  return { worst, at };
}
// The rule itself, on fixed boxes in a 1000px column.
{
  const col = { l: 0, r: 1000 };
  const cases = [
    // Left 60% empty for 70px, then right 60% empty for 70px: no single rectangle is taller than 70px.
    [[{ l: 600, r: 1000, t: 0, b: 70 }, { l: 0, r: 400, t: 70, b: 140 }], 140, 70],
    // The right 60% empty for 140px beside a block on the left.
    [[{ l: 0, r: 400, t: 0, b: 140 }], 140, 140],
    // A full width empty band of 200px under the content (bottom padding) counts too.
    [[{ l: 0, r: 1000, t: 0, b: 50 }], 250, 200],
    // Gap [0,600] for 50px, the full width for 50px, then [440,1000] for 100px:
    // the last 150 rows hold a 560px wide rectangle, though all 200 rows do not.
    [[{ l: 600, r: 1000, t: 0, b: 50 }, { l: 0, r: 440, t: 100, b: 200 }], 200, 150],
  ];
  for (const [n, [parts, bottom, want]] of cases.entries()) {
    const got = emptyRun(parts, col, 0, bottom).worst;
    if (got !== want) { console.log(`FAIL\n  emptyRun self test ${n}: got ${got}, expected ${want}`); process.exit(1); }
  }
}

const failures = [];
const fail = msg => failures.push(msg);
const browser = await chromium.launch();

async function open(url, theme, width, media, height = 800) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.addInitScript(t => localStorage.setItem('mdbook-theme', t), theme);
  const page = await ctx.newPage();
  if (media) await page.emulateMedia({ media });
  await page.goto(base + url, { waitUntil: 'load' });
  // Measure the settled layout: fonts loaded, no finite transition or
  // animation still running (an endless one never settles, so it is skipped).
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity), null, { timeout: 10000 })
    .catch(() => fail(`${theme} ${width} ${url || 'home'}: layout still animating after 10s`));
  return [ctx, page];
}

// Favicons, read from a home page already open: the SVG favicon, the PNG
// fallback and the 180x180 touch icon are the white J files, not the app icon.
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
async function checkFavicons(page) {
  const links = await page.evaluate(() => [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map(l => ({ rel: l.rel, href: l.href })));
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
    if (l !== touch && sha256(body) !== (l === svg ? WHITE_J.svg : WHITE_J.png)) fail(`favicon: ${l.rel} ${l.href} is not the white J asset (sha256 ${sha256(body)})`);
    if (l === svg) continue;
    if (body.length < 24 || !body.subarray(0, 8).equals(PNG_SIG)) { fail(`favicon: ${l.rel} ${l.href} is not a PNG`); continue; }
    if (l === touch && (body.readUInt32BE(16) !== 180 || body.readUInt32BE(20) !== 180)) fail(`favicon: apple-touch-icon is ${body.readUInt32BE(16)}x${body.readUInt32BE(20)}, expected 180x180`);
  }
  // The touch icon is the white J SVG drawn at 180x180: compare decoded pixels.
  if (svg && touch) {
    const d = await page.evaluate(async ([a, b]) => {
      const draw = async src => {
        const i = new Image(); i.src = src; await i.decode();
        const c = document.createElement('canvas'); c.width = c.height = 180;
        const x = c.getContext('2d'); x.drawImage(i, 0, 0, 180, 180);
        return x.getImageData(0, 0, 180, 180).data;
      };
      const [p, q] = [await draw(a), await draw(b)];
      let off = 0, sum = 0;
      for (let k = 0; k < p.length; k += 4) {
        const m = Math.max(...[0, 1, 2, 3].map(c => Math.abs(p[k + c] - q[k + c])));
        sum += m; if (m > 32) off++;
      }
      return { off, mean: sum / (p.length / 4) };
    }, [svg.href, touch.href]).catch(e => ({ error: String(e) }));
    if (d.error) fail(`favicon: could not compare the touch icon with the SVG favicon (${d.error})`);
    else if (d.off > 180 * 180 * 0.005 || d.mean > 2) fail(`favicon: apple-touch-icon does not match the white J SVG at 180x180 (${d.off} pixels off, mean difference ${d.mean.toFixed(2)})`);
  }
}

// Elements under `root` (pseudo elements included) that paint `color`, other
// than `skip` and its descendants. A border, outline, rule or underline counts
// only when it is drawn; shadows count too. Runs in the page.
function paintsColor([rootSel, skipSel, color]) {
  const root = document.querySelector(rootSel), skip = skipSel && root.querySelector(skipSel);
  const has = v => v.includes(color);
  const hits = [];
  for (const e of [root, ...root.querySelectorAll('*')]) {
    if (skip && skip.contains(e)) continue;
    for (const pseudo of [null, '::before', '::after']) {
      const c = getComputedStyle(e, pseudo);
      if (pseudo && (c.content === 'none' || c.content === 'normal')) continue;
      const found = [];
      for (const p of ['color', 'background-color', 'background-image', 'fill', 'stroke', 'box-shadow', 'text-shadow']) if (has(c.getPropertyValue(p))) found.push(p);
      for (const side of ['top', 'right', 'bottom', 'left']) if (parseFloat(c.getPropertyValue(`border-${side}-width`)) > 0 && has(c.getPropertyValue(`border-${side}-color`))) found.push(`border-${side}-color`);
      if (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0 && has(c.outlineColor)) found.push('outline-color');
      if (parseFloat(c.columnRuleWidth) > 0 && has(c.columnRuleColor)) found.push('column-rule-color');
      if (!c.textDecorationLine.includes('none') && has(c.textDecorationColor)) found.push('text-decoration-color');
      const name = `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? '.' + e.className.split(' ').join('.') : ''}${e.id ? '#' + e.id : ''}${pseudo || ''}`;
      for (const p of found) hits.push(`${name} ${p}`);
    }
  }
  return hits;
}

// The hero schematic, its Frame, and the one orange element (checks 8 and 9).
async function checkHeroArt(page, at) {
  const r = await page.evaluate(([LABEL, ORANGE]) => {
    const hero = document.querySelector('.jl-hero');
    if (!hero) return null;
    const svg = [...hero.querySelectorAll('svg')].find(s => s.getAttribute('role') === 'img' && s.getAttribute('aria-label') === LABEL);
    const framed = !!(svg && svg.parentElement.closest('.t1-frame') && hero.contains(svg.parentElement.closest('.t1-frame')));
    const btn = hero.querySelector('a.jl-btn[href="getting-started.html"]');
    const blocks = btn ? [...btn.children].map(e => getComputedStyle(e).backgroundColor) : [];
    return { svg: !!svg, framed, btn: !!btn, blocks };
  }, [SCHEMATIC_LABEL, ORANGE]);
  if (r) r.others = await page.evaluate(paintsColor, ['.jl-hero', 'a.jl-btn[href="getting-started.html"]', ORANGE]);
  if (!r) { fail(`${at}: no hero`); return; }
  if (!r.svg) fail(`${at}: no schematic SVG with role="img" and aria-label "${SCHEMATIC_LABEL}" in the hero`);
  else if (!r.framed) fail(`${at}: the schematic SVG is not inside a t1-frame element in the hero`);
  if (!r.btn) fail(`${at}: no hero Quick start link`);
  else if (r.blocks.length < 2 || r.blocks.some(b => b !== ORANGE)) fail(`${at}: hero Quick start background ${JSON.stringify(r.blocks)}, expected ${ORANGE}`);
  if (r.others.length) fail(`${at}: other hero elements use ${ORANGE}: ${r.others.slice(0, 6).join(', ')}`);
}

// Boxes in the hero: the Frame, the schematic's text, the license line's last
// baseline (an empty inline-block appended to it sits on that baseline).
async function heroGeometry(page) {
  return page.evaluate(() => {
    const hero = document.querySelector('.jl-hero');
    const frame = hero && hero.querySelector('.jl-hero-frame');
    if (!frame) return null;
    const box = e => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
    const texts = [...frame.querySelectorAll('svg text')].map(t => Object.assign(box(t), { s: t.textContent }));
    const note = hero.querySelector('.jl-note');
    let baseline = null;
    if (note) {
      const m = document.createElement('span');
      m.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
      note.appendChild(m); baseline = m.getBoundingClientRect().bottom; m.remove();
    }
    return { frame: box(frame), texts, baseline, vw: document.documentElement.clientWidth, vh: window.innerHeight };
  });
}

// Check 12. Shapes are every SVG geometry element, sampled along their
// outlines about once per CSS pixel; a stroke's half width counts as shape.
async function checkSchematic(page, at, minLabelPx) {
  const r = await page.evaluate(() => {
    const frame = document.querySelector('.jl-hero .jl-hero-frame');
    const svg = frame && frame.querySelector('svg.jl-schematic');
    if (!svg) return null;
    const k = svg.getScreenCTM().a, rule = frame.getBoundingClientRect();
    const inner = { l: rule.left + 1, r: rule.right - 1, t: rule.top + 1, b: rule.bottom - 1 };
    const toScreen = (e, x, y) => { const m = e.getScreenCTM(); return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]; };
    const shapes = [...svg.querySelectorAll('line, polyline, polygon, circle, ellipse, rect, path')].map(e => {
      const L = e.getTotalLength(), n = Math.max(8, Math.ceil(L * k)), pts = [];
      for (let i = 0; i <= n; i++) { const p = e.getPointAtLength(L * i / n); pts.push(toScreen(e, p.x, p.y)); }
      const c = getComputedStyle(e);
      return { e, part: e.closest('[data-part]')?.dataset.part || '?', pts, half: c.stroke === 'none' ? 0 : parseFloat(c.strokeWidth) * k / 2 };
    });
    const near = (pts, half, others) => {
      let best = Infinity, who = '';
      for (const o of others) for (const [x, y] of o.pts) for (const [u, v] of pts) { const d = Math.hypot(x - u, y - v) - o.half - half; if (d < best) { best = d; who = o.part; } }
      return [best, who];
    };
    const boxGap = (b, [x, y]) => Math.hypot(Math.max(0, b.left - x, x - b.right), Math.max(0, b.top - y, y - b.bottom));
    const out = { arrows: [], labels: [], inset: Infinity, k };
    const objects = shapes.filter(s => s.part !== 'arrow');
    for (const g of svg.querySelectorAll('g[data-part="arrow"]')) {
      const own = shapes.filter(s => g.contains(s.e));
      const shaft = own.find(s => s.e.tagName === 'line'), head = own.find(s => s.e.tagName === 'polyline');
      if (!shaft || !head) { out.arrows.push({ end: 'shape', d: -1, who: 'missing shaft or head' }); continue; }
      const start = toScreen(shaft.e, shaft.e.x1.baseVal.value, shaft.e.y1.baseVal.value);
      for (const [end, pts, half] of [['start', [start], shaft.half], ['head', head.pts, head.half]]) { const [d, who] = near(pts, half, objects); out.arrows.push({ end, d, who }); }
    }
    const texts = [...svg.querySelectorAll('text')];
    for (const t of texts) {
      const b = t.getBoundingClientRect(), part = t.dataset.part;
      let d = Infinity, who = '';
      for (const s of shapes) if (s.part !== part) for (const p of s.pts) { const g = boxGap(b, p) - s.half; if (g < d) { d = g; who = s.part; } }
      for (const u of texts) if (u !== t) { const c = u.getBoundingClientRect(); const g = Math.hypot(Math.max(0, c.left - b.right, b.left - c.right), Math.max(0, c.top - b.bottom, b.top - c.bottom)); if (g < d) { d = g; who = `label ${u.textContent}`; } }
      out.labels.push({ s: t.textContent, px: parseFloat(getComputedStyle(t).fontSize) * k, d, who });
    }
    for (const s of shapes) for (const [x, y] of s.pts) out.inset = Math.min(out.inset, x - inner.l - s.half, inner.r - x - s.half, y - inner.t - s.half, inner.b - y - s.half);
    return out;
  });
  if (!r) { fail(`${at}: no schematic SVG in the hero Frame`); return; }
  if (!r.arrows.length) fail(`${at}: the schematic has no arrows`);
  for (const a of r.arrows) if (a.d < 10) fail(`${at}: an arrow ${a.end} is ${a.d.toFixed(1)}px from the ${a.who} shape (needs 10px)`);
  for (const l of r.labels) {
    if (l.d < 12) fail(`${at}: schematic label "${l.s}" is ${l.d.toFixed(1)}px from ${l.who} (needs 12px)`);
    if (minLabelPx && l.px < minLabelPx) fail(`${at}: schematic label "${l.s}" renders at ${l.px.toFixed(1)}px (needs ${minLabelPx}px)`);
  }
  if (r.inset < 16) fail(`${at}: a schematic shape is ${r.inset.toFixed(1)}px inside the Frame's rule (needs 16px)`);
}

// The colour scan itself, on a fixed page: shadows count, undrawn borders do not.
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.setContent(`<div id="t"><p id="shadow" style="text-shadow:0 0 2px #E65C00">a</p><p id="box" style="box-shadow:0 0 0 2px #E65C00">b</p><p id="noborder" style="border:3px none #E65C00">c</p><p id="skip" style="color:#E65C00">d</p><p id="line" style="text-decoration:none;text-decoration-color:#E65C00">e</p></div>`);
  const hits = await page.evaluate(paintsColor, ['#t', '#skip', ORANGE]);
  const want = ['p#shadow text-shadow', 'p#box box-shadow'];
  if (JSON.stringify(hits) !== JSON.stringify(want)) { console.log(`FAIL\n  colour scan self test: got ${JSON.stringify(hits)}, expected ${JSON.stringify(want)}`); process.exit(1); }
  await ctx.close();
}

for (const theme of ['light', 'navy']) {
  // Phone: the hero's one-column order, and the action labels on one line each (check 11).
  {
    const [ctx, page] = await open('', theme, 390, null, 844);
    const r = await page.evaluate(() => {
      const hero = document.querySelector('.jl-hero');
      const q = s => hero && hero.querySelector(s);
      const order = ['.jl-lockup', 'h1', '.jl-lede', '.jl-actions', '.jl-hero-frame', '.jl-note'].map(s => { const e = q(s); return e ? e.getBoundingClientRect().top : null; });
      const lines = e => {
        if (!e) return null;
        const range = document.createRange(); range.selectNodeContents(e);
        return new Set([...range.getClientRects()].filter(b => b.width > 0).map(b => Math.round(b.top))).size;
      };
      const btn = q('a.jl-btn[href="getting-started.html"]');
      const link = q('.jl-actions a.jl-link');
      // One row: the link's box overlaps the button's vertically.
      const b = btn && btn.getBoundingClientRect(), l = link && link.getBoundingClientRect();
      const row = !!(b && l && l.top < b.bottom && l.bottom > b.top);
      return { order, qs: lines(btn && btn.firstElementChild), how: lines(link), row };
    });
    const names = ['lockup', 'headline', 'intro', 'actions', 'Frame', 'license line'];
    const missing = names.filter((n, i) => r.order[i] === null);
    if (missing.length) fail(`${theme} 390 home: hero is missing ${missing.join(', ')}`);
    else for (let i = 1; i < names.length; i++) if (!(r.order[i] > r.order[i - 1])) fail(`${theme} 390 home: hero ${names[i]} is not below the ${names[i - 1]}`);
    if (r.qs !== 1) fail(`${theme} 390 home: Quick start label is on ${r.qs} lines`);
    if (r.how !== 1) fail(`${theme} 390 home: "How Jesse works" is on ${r.how} lines`);
    if (!r.row) fail(`${theme} 390 home: Quick start and "How Jesse works" are not on one row`);
    await checkSchematic(page, `${theme} 390 home`, 11);
    await ctx.close();
  }
  {
    const [ctx, page] = await open('', theme, 320, null, 700);
    await checkSchematic(page, `${theme} 320 home`, 0);
    await ctx.close();
  }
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
      const btn = hero && hero.querySelector('a.jl-btn[href="getting-started.html"]');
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
      for (const e of hero.querySelectorAll('h1, p, .jl-actions > *, .jl-hero-frame')) parts.push(box(e));
      // The hero's own box, padding included, as far as it is on screen.
      const h = box(hero);
      const c = getComputedStyle(btn), b = box(btn);
      const visible = c.display !== 'none' && c.visibility === 'visible' && parseFloat(c.opacity) > 0 && b.r - b.l > 0 && b.b - b.t > 0;
      return { btn: b, visible, parts, col: box(inner), top: Math.max(h.t, 0), bottom: Math.min(h.b, window.innerHeight), vw: document.documentElement.clientWidth, vh: window.innerHeight };
    }, [VB_W, CLEAR, INK_W]);
    if (!r) fail(`${theme} ${width}x${height} home: no hero Quick start link`);
    else {
      const b = r.btn;
      if (!r.visible) fail(`${theme} ${width}x${height} home: hero Quick start is not visible`);
      if (b.t < 0 || b.l < 0 || b.b > r.vh || b.r > r.vw) fail(`${theme} ${width}x${height} home: hero Quick start ${b.l.toFixed(0)},${b.t.toFixed(0)}..${b.r.toFixed(0)},${b.b.toFixed(0)} not fully inside the ${r.vw}x${r.vh} viewport`);
      const e = emptyRun(r.parts, r.col, r.top, r.bottom);
      if (e.worst > 120) fail(`${theme} ${width}x${height} home: hero has an empty region ${e.worst}px tall across more than half its width (from y ${e.at})`);
    }
    if (width === 1440) await checkHeroArt(page, `${theme} ${width}x${height}`);
    await checkSchematic(page, `${theme} ${width}x${height} home`, 12);
    const g = await heroGeometry(page);
    const at = `${theme} ${width}x${height} home`;
    if (!g) fail(`${at}: no schematic Frame in the hero`);
    else {
      const f = g.frame;
      if (f.t < 0 || f.l < 0 || f.b > g.vh || f.r > g.vw) fail(`${at}: Frame ${f.l.toFixed(0)},${f.t.toFixed(0)}..${f.r.toFixed(0)},${f.b.toFixed(0)} not fully inside the ${g.vw}x${g.vh} viewport`);
      if (!g.texts.length) fail(`${at}: the schematic has no text labels`);
      for (const [i, t] of g.texts.entries()) {
        if (t.l < f.l || t.t < f.t || t.r > f.r || t.b > f.b) fail(`${at}: schematic label "${t.s}" ${t.l.toFixed(0)},${t.t.toFixed(0)}..${t.r.toFixed(0)},${t.b.toFixed(0)} not inside the Frame`);
        for (const u of g.texts.slice(i + 1)) if (t.l < u.r && u.l < t.r && t.t < u.b && u.t < t.b) fail(`${at}: schematic labels "${t.s}" and "${u.s}" overlap`);
      }
      if (g.baseline === null) fail(`${at}: no license line in the hero`);
      else if (Math.abs(f.b - g.baseline) > 8) fail(`${at}: Frame bottom ${f.b.toFixed(1)} is ${Math.abs(f.b - g.baseline).toFixed(1)}px from the license line's last baseline ${g.baseline.toFixed(1)}`);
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
