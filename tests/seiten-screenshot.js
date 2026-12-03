// Screenshots einzelner echter Abschnitte (Pflegeguide, Kollektion-Kopf, Archiv-Kopf)
// mit dem echten Theme-CSS und tungacea-design.css.
//
//   node tests/seiten-screenshot.js            -> scratchpad/seiten/<name>-desktop.png / -mobil.png
//
// Gehoert nicht zum Theme; Shopify liefert tests/ nicht aus.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const V = require('./startseite-vorschau');
const { engine, globals, echterAbschnitt, schriftCss, schemaCss, wurzelCss, designCss, json, THEME, FONT_DIR } = V;

const AUS = process.env.AUS || '/tmp/claude-0/-home-user-tungacea-shopify-theme/fd45614e-6365-5fe2-8c67-8b27008be5b2/scratchpad/seiten';
const TYP = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };

async function pflegeguide() {
  const vorlage = json('templates/page.pflegeguide.json');
  const id = 'main';
  const d = vorlage.sections[id];
  const html = await echterAbschnitt(id, d, 1);
  return { name: 'pflegeguide', klasse: 'template-page template-page-pflegeguide', css: ['component-care-guide.css'], html };
}

// Alle Abschnitte einer Seiten-Vorlage nacheinander (echtes Liquid).
async function vorlage(datei, name, suffix) {
  const v = json('templates/' + datei + '.json');
  let html = '';
  let nr = 0;
  for (const id of v.order) { nr++; html += await echterAbschnitt(id, v.sections[id], nr); }
  return { name, klasse: 'template-page template-page-' + suffix, css: [], html };
}

function seite(t) {
  const links = t.css.map((c) => '<link rel="stylesheet" href="/assets/' + c + '">').join('');
  return '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + t.name + '</title>' +
    '<style>' + schriftCss() + '\n' + wurzelCss() + schemaCss() + '</style>' +
    '<link rel="stylesheet" href="/assets/base.css"><link rel="stylesheet" href="/assets/tungacea.css">' + designCss() + links +
    '</head><body class="gradient ' + t.klasse + ' color-scheme-1"><main id="MainContent" class="content-for-layout" role="main">' + t.html + '</main></body></html>';
}

(async () => {
  fs.mkdirSync(AUS, { recursive: true });
  const teile = [await pflegeguide(), await vorlage('page.contact', 'kontakt', 'contact'), await vorlage('page.about', 'ueber-mich', 'about')];
  const ref = {};
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]);
    let datei = null;
    if (rel.startsWith('/seite/')) { res.writeHead(200, { 'content-type': TYP['.html'] }).end(ref[rel.slice(7)]); return; }
    if (rel.startsWith('/assets/')) datei = path.join(THEME, rel);
    else if (rel.startsWith('/fonts/')) datei = path.join(FONT_DIR, rel.slice(7));
    if (!datei || !fs.existsSync(datei)) { res.writeHead(404).end('nicht gefunden'); return; }
    res.writeHead(200, { 'content-type': TYP[path.extname(datei)] || 'application/octet-stream' }).end(fs.readFileSync(datei));
  }).listen(0);
  const port = srv.address().port;
  teile.forEach((t) => { ref[t.name] = seite(t); });
  const browser = await chromium.launch();
  for (const t of teile) {
    for (const [name, w, h] of [['desktop', 1440, 900], ['mobil', 390, 844]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto('http://localhost:' + port + '/seite/' + t.name, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts && document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(AUS, t.name + '-' + name + '.png'), fullPage: true });
      await ctx.close();
    }
  }
  await browser.close(); srv.close();
  console.log('Screenshots in ' + AUS);
})();
