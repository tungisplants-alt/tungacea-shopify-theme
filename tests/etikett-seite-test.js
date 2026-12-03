// Prueft Kopf (sections/etikett-kopf.liquid) und Ablauf (snippets/etikett-ablauf.liquid)
// der Etikett-Seite gegen die echten Sprachdateien und die fertige Vorlage.
//
// Was nicht verloren gehen darf:
//   - Der Kopf setzt KEINE Ueberschrift erster Ebene (die steht mit dem Produktnamen)
//   - Ohne eigenes Bild steht das mitgelieferte Foto da, mit Alt-Text
//   - Der Ablauf nennt die Fertigung (meist 1 bis 5 Tage, Angabe von Tung) und den Versandpreis fuer kleine Sendungen, vorher stand "je nach
//     Menge und Nachfrage", und die Mindestmenge fuer ein eigenes Logo kommt aus der Einstellung
//   - Die Vorlage hat Kopf + main, und der Ablauf-Block steht in block_order
const fs = require('fs');
const path = require('path');
const { Liquid } = require('liquidjs');

const THEME = path.join(__dirname, '..');
const strip = (s) => s.replace(/^\s*\/\*[\s\S]*?\*\//, '');
const LOC = {
  de: JSON.parse(strip(fs.readFileSync(path.join(THEME, 'locales/de.json'), 'utf8'))),
  en: JSON.parse(strip(fs.readFileSync(path.join(THEME, 'locales/en.default.json'), 'utf8'))),
};
let locale = 'de';
const engine = new Liquid({ root: [path.join(THEME, 'snippets'), path.join(THEME, 'sections')], extname: '.liquid' });
require('./shopify-tags')(engine);
engine.registerFilter('asset_url', (v) => '/assets/' + v);
engine.registerFilter('stylesheet_tag', (v) => '<link rel="stylesheet" href="' + v + '">');
engine.registerFilter('image_url', (v) => v.src || v);
engine.registerFilter('image_tag', (v, o) => '<img src="' + v + '" alt="' + ((o && o.alt) || '') + '">');
engine.registerFilter('t', function (key, ...rest) {
  const opts = {};
  for (const r of rest) {
    if (Array.isArray(r) && typeof r[0] === 'string') opts[r[0]] = r[1];
    else if (r && typeof r === 'object') Object.assign(opts, r);
  }
  let hit = String(key).split('.').reduce((o, k) => (o == null ? undefined : o[k]), LOC[locale]);
  if (hit === undefined) throw new Error('FEHLENDER Schluessel [' + locale + ']: ' + key);
  for (const [k, v] of Object.entries(opts)) hit = hit.split('{{ ' + k + ' }}').join(String(v));
  return hit;
});

let n = 0, fehler = 0;
function pruefe(name, ok, info) { n++; if (!ok) { fehler++; console.log('FEHLER ' + name + (info ? ': ' + info : '')); } }

(async () => {
  for (const loc of ['de', 'en']) {
    locale = loc;
    const kopf = await engine.renderFile('etikett-kopf', { section: { id: 's1', settings: { padding_top: 32, padding_bottom: 8, color_scheme: 'scheme-1', bild: null } } });
    pruefe('[' + loc + '] Kopf ohne <h1>', !/<h1/.test(kopf));
    pruefe('[' + loc + '] Kopf mit Ueberschrift, Satz und Eyebrow', kopf.includes('etikett-kopf__heading') && kopf.includes('etikett-kopf__lead') && kopf.includes('etikett-kopf__eyebrow'));
    pruefe('[' + loc + '] Mitgeliefertes Foto mit Alt-Text', kopf.includes('/assets/etikett-foto.jpg') && /alt="[^"]{20,}"/.test(kopf));
    pruefe('[' + loc + '] Text uebersetzt', loc === 'de' ? kopf.includes('Dein Pflanzenname, in Acryl graviert.') : kopf.includes('Your plant name, engraved in acrylic.'));
    pruefe('['+loc+'] Kopf: Knopf zum Konfigurator und fuenf Fakten (Material, Maße, Dicke, Gravur, Im Freien)', kopf.includes('href="#etikett-konfigurator"') && (kopf.match(/etikett-kopf__fakt"/g) || []).length === 5 && (loc === 'de' ? kopf.includes('MAẞE') && kopf.includes('Acrylglas GS, Frostschwarz, Matt') && kopf.includes('3 mm') : kopf.includes('Thickness')));
    const eigen = await engine.renderFile('etikett-kopf', { section: { id: 's1', settings: { heading: 'Eigene Zeile', bild: { src: '/mein.jpg', alt: 'Mein Bild' }, color_scheme: 'scheme-1' } } });
    pruefe('[' + loc + '] Eigener Text und Bild ersetzen die Standardwerte', eigen.includes('Eigene Zeile') && eigen.includes('/mein.jpg') && !eigen.includes('etikett-foto.jpg'));
    const kompakt = await engine.renderFile('etikett-kopf', { section: { id: 's3', settings: { kompakt: true, color_scheme: 'scheme-1' } } });
    pruefe('[' + loc + '] Kopf kompakt: keine Fakten, keine Bildunterschrift, Knopf bleibt', kompakt.includes('etikett-kopf--kompakt') && !kompakt.includes('etikett-kopf__fakt') && !kompakt.includes('etikett-kopf__bildtext') && kompakt.includes('etikett-kopf__knopf'));
    pruefe('[' + loc + '] Kopf normal: nicht kompakt', !kopf.includes('etikett-kopf--kompakt') && kopf.includes('etikett-kopf__bildtext'));
    const wissenHtml = await engine.renderFile('etikett-wissen', { section: { id: 's4', settings: { padding_top: 0, padding_bottom: 88, color_scheme: 'scheme-1' }, blocks: [{ type: 'etikett_details', shopify_attributes: '', settings: {} }, { type: 'etikett_ablauf', shopify_attributes: '', settings: {} }, { type: 'versandinfo', shopify_attributes: '', settings: { zeile_1: '', zeile_2: '', zeile_3: '' } }] }, product: { url: '/products/archiv-etikett' }, request: { origin: 'https://example.com' } });
    pruefe('[' + loc + '] Gut zu wissen: Kopfzeile, Fakten und So laeuft es', wissenHtml.includes('pg--wissen') && wissenHtml.includes('etikett-fakten') && (wissenHtml.match(/produkt-klappe /g) || []).length >= 2 && !wissenHtml.includes('translation missing') && (loc === 'de' ? wissenHtml.includes('Gut zu wissen') && wissenHtml.includes('Acrylglas GS, Frostschwarz, Matt') : wissenHtml.includes('Good to know') || wissenHtml.includes('Acrylic glass GS')));
    const galerie = await engine.renderFile('etikett-galerie', { section: { id: 's2', settings: { padding_top: 36, padding_bottom: 52, color_scheme: 'scheme-1' } } });
    pruefe('[' + loc + '] Galerie: vier Fotos mit Alt-Text, ohne <h1>', (galerie.match(/etikett-galerie-[1-4]\.jpg/g) || []).length === 4 && (galerie.match(/alt="[^"]{20,}"/g) || []).length === 4 && !/<h1/.test(galerie) && !galerie.includes('translation missing'));
    pruefe('[' + loc + '] Galerie: Text uebersetzt', loc === 'de' ? galerie.includes('Das Etikett im Detail') : galerie.includes('The label in detail'));
    const galerieEigen = await engine.renderFile('etikett-galerie', { section: { id: 's2', settings: { bild_2: { src: '/eigen.jpg', alt: 'Eigenes Foto' }, color_scheme: 'scheme-1' } } });
    pruefe('[' + loc + '] Galerie: eigenes Foto ersetzt nur das eine Standardfoto', galerieEigen.includes('/eigen.jpg') && !galerieEigen.includes('etikett-galerie-2.jpg') && galerieEigen.includes('etikett-galerie-1.jpg'));
    const ablauf = await engine.renderFile('etikett-ablauf', { block: { shopify_attributes: '' }, logo_ab: 36 });
    pruefe('[' + loc + '] Ablauf: fuenf Zeilen, aufgeklappt', (ablauf.match(/etikett-fakten__zeile/g) || []).length === 5 && /<details[^>]* open/.test(ablauf));
    pruefe('[' + loc + '] Ablauf: eigenes Logo nur auf Anfrage, keine Mindestmenge', (loc === 'de' ? ablauf.includes('Nur auf Anfrage. Schreib mir bitte vorher') : ablauf.includes('On request only. Please write to me before you order')) && !ablauf.includes('36') && !ablauf.includes('{{'));
    pruefe('[' + loc + '] Ablauf: Fertigung 1 bis 5 Tage', loc === 'de' ? ablauf.includes('1 bis 5 Tage') : ablauf.includes('1 to 5 days'));
    pruefe('[' + loc + '] Ablauf: Termin-Satz und Versandpreis fuer kleine Sendungen', loc === 'de' ? ablauf.includes('Schreib mir das Datum') && ablauf.includes('6,50 €') : ablauf.includes('Write me the date') && ablauf.includes('€6.50'));
  }
  const raw = fs.readFileSync(path.join(THEME, 'templates/product.etikett.json'), 'utf8');
  const tpl = JSON.parse(raw.slice(raw.indexOf('{\n  "sections"')));
  pruefe('Vorlage: Kopf steht vor main', tpl.order[0] === 'kopf' && tpl.order[1] === 'main' && tpl.sections.kopf.type === 'etikett-kopf');
  const rawI = fs.readFileSync(path.join(THEME, 'templates/index.json'), 'utf8');
  const idx = JSON.parse(rawI.slice(rawI.indexOf('\n{\n') + 1));
  pruefe('Startseite: Etikett-Band nach dem Archiv-Teaser, mit Link zur Etikett-Seite', idx.order[idx.order.indexOf('private_archive_teaser') + 1] === 'etikett_band' && idx.sections.etikett_band.type === 'etikett-kopf' && idx.sections.etikett_band.settings.knopf_link === 'shopify://products/archiv-etikett');
  const main = tpl.sections.main;
  pruefe('Vorlage: Reihenfolge Kopf, Produkt, Galerie, Gut zu wissen (Bilder oben, Nachlesen unten)', tpl.order.join(',') === 'kopf,main,galerie,wissen' && tpl.sections.wissen.type === 'etikett-wissen');
  const wissen = tpl.sections.wissen;
  pruefe('Vorlage: Ablauf, Fakten, Versand, Fragen und Teilen stehen unter Gut zu wissen, nicht mehr im Produkt', ['etikett_details', 'etikett_ablauf', 'versandinfo', 'fragen', 'share'].every((k) => wissen.blocks[k] && wissen.block_order.includes(k) && !main.blocks[k] && !main.block_order.includes(k)));
  pruefe('Vorlage: keine Mindestmenge fuer ein eigenes Logo (nur auf Anfrage)', main.blocks.etikett_bestellung.settings.logo_ab === 0);
  const mp = fs.readFileSync(path.join(THEME, 'sections/main-product.liquid'), 'utf8');
  pruefe('main-product: Ablauf-Block gerendert und im Schema', mp.includes("when 'etikett_ablauf'") && mp.includes('"type": "etikett_ablauf"') && mp.includes('"id": "logo_ab"'));
  const js = fs.readFileSync(path.join(THEME, 'assets/etikett-bestellung.js'), 'utf8');
  pruefe('Skript: eigenes Logo unter der Mindestmenge blockiert den Kauf', js.includes('logoZuWenig()') && js.includes('tFehlerLogo'));
  console.log('\n' + (n - fehler) + '/' + n + ' Pruefungen bestanden, ' + fehler + ' Fehler.');
  process.exit(fehler ? 1 : 0);
})();
