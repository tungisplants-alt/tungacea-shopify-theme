// Screenshots der lokalen Etikett-Produktseite (tests/produktseite-vorschau.js).
//   node tests/produktseite-screenshot.js
// Ausgabe: <AUS>/desktop.png (1440), mobil.png (390), je Abschnitt NN-<id>-desktop|mobil.png.
// Gehoert nicht zum Theme.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const { baueHtml, SCRATCH, ALTBILD, THEME } = require('./produktseite-vorschau');
const { SHOP_BILDER, FONT_DIR } = require('./startseite-vorschau');

const AUS = process.env.AUS || SCRATCH;
const TYP = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff' };

function server(ref) {
  return http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]);
    let datei = null;
    if (rel === '/') { res.writeHead(200, { 'content-type': TYP['.html'] }).end(ref.html); return; }
    if (rel.startsWith('/assets/')) datei = path.join(THEME, rel);
    else if (rel.startsWith('/shop/')) datei = path.join(SHOP_BILDER, rel.slice(6));
    else if (rel.startsWith('/fonts/')) datei = path.join(FONT_DIR, rel.slice(7));
    else if (rel === '/produkt/altbild.jpg') datei = ALTBILD;
    if (!datei || !fs.existsSync(datei)) { res.writeHead(404).end('nicht gefunden: ' + rel); return; }
    res.writeHead(200, { 'content-type': TYP[path.extname(datei)] || 'application/octet-stream' }).end(fs.readFileSync(datei));
  });
}

(async () => {
  fs.mkdirSync(AUS, { recursive: true });
  const { html, teile } = await baueHtml();
  const srv = server({ html }).listen(0);
  const port = srv.address().port;
  const browser = await chromium.launch();
  for (const [name, w, h] of [['desktop', 1440, 900], ['mobil', 390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('response', (r) => { if (r.status() >= 400) console.log('[' + name + '] ' + r.status() + ' ' + r.url().slice(0, 120)); });
    await page.goto('http://localhost:' + port + '/', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts && document.fonts.ready);
    await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; }));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(AUS, name + '.png'), fullPage: true });
    for (const t of teile) {
      const el = await page.$('#shopify-section-' + t.id);
      if (!el) continue;
      const box = await el.boundingBox();
      if (!box || box.height < 4) continue;
      await el.screenshot({ path: path.join(AUS, String(t.nr).padStart(2, '0') + '-' + t.id + '-' + name + '.png') });
    }
    await ctx.close();
  }
  await browser.close();
  srv.close();
  console.log('Screenshots in ' + AUS);
})();
