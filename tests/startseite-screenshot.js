// Macht Screenshots der lokalen Startseiten-Vorschau (tests/startseite-vorschau.js).
//
//   node tests/startseite-screenshot.js
//
// Ausgabe (Standard): scratchpad/startseite/desktop.png (1440 breit),
// mobil.png (390 breit), je Abschnitt NN-<id>-desktop.png / -mobil.png.
// Umgebungsvariablen: AUS (Zielordner), MIT_KOLLEKTION=1, MIT_ARCHIV=1.
//
// Gehoert nicht zum Theme; Shopify liefert tests/ nicht aus.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const { baueHtml, THEME, SCRATCH, SHOP_BILDER, FONT_DIR } = require('./startseite-vorschau');

const AUS = process.env.AUS || SCRATCH;
const TYP = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp' };

function server(htmlRef) {
  return http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]);
    let datei = null;
    if (rel === '/') { res.writeHead(200, { 'content-type': TYP['.html'] }).end(htmlRef.html); return; }
    if (rel.startsWith('/assets/')) datei = path.join(THEME, rel);
    else if (rel.startsWith('/shop/')) datei = path.join(SHOP_BILDER, rel.slice(6));
    else if (rel.startsWith('/fonts/')) datei = path.join(FONT_DIR, rel.slice(7));
    if (!datei || !fs.existsSync(datei)) { res.writeHead(404).end('nicht gefunden: ' + rel); return; }
    res.writeHead(200, { 'content-type': TYP[path.extname(datei)] || 'application/octet-stream' }).end(fs.readFileSync(datei));
  });
}

(async () => {
  fs.mkdirSync(AUS, { recursive: true });
  const { html, teile } = await baueHtml({ mitKollektion: !!process.env.MIT_KOLLEKTION, mitArchiv: !!process.env.MIT_ARCHIV });
  const ref = { html };
  const srv = server(ref).listen(0);
  const port = srv.address().port;
  const browser = await chromium.launch();
  const ansichten = [['desktop', 1440, 900], ['mobil', 390, 844]];
  for (const [name, w, h] of ansichten) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') console.log('[' + name + '] Konsole: ' + m.text().slice(0, 160)); });
    page.on('requestfailed', (r) => console.log('[' + name + '] Anfrage fehlgeschlagen: ' + r.url().slice(0, 120)));
    page.on('response', (r) => { if (r.status() >= 400) console.log('[' + name + '] ' + r.status() + ' ' + r.url().slice(0, 120)); });
    await page.goto('http://localhost:' + port + '/', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts && document.fonts.ready);
    // Lazy-Bilder laden lassen.
    await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; }));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(AUS, name + '.png'), fullPage: true });
    for (const t of teile) {
      const el = await page.$('#shopify-section-' + t.id);
      if (!el) continue;
      const box = await el.boundingBox();
      if (!box || box.height < 4) continue;
      await el.screenshot({ path: path.join(AUS, String(t.nr).padStart(2, '0') + '-' + t.id.replace(/[^a-z0-9_-]/gi, '') + '-' + name + '.png') });
    }
    await ctx.close();
  }
  await browser.close();
  srv.close();
  console.log('Screenshots in ' + AUS);
})();
