// Lokale Rohbau-Vorschau der STARTSEITE (templates/index.json).
//
// Shopify-Vorschauen sind hier nicht per Screenshot einsehbar. Deshalb wird die
// Startseite lokal zusammengesetzt:
//
//   ECHT   - die Abschnitte werden aus sections/*.liquid mit den echten Werten
//            aus templates/index.json, den Schema-Standardwerten, den echten
//            Sprachdateien (locales/de.json) und dem echten Theme-CSS
//            (assets/base.css, tungacea.css, section-*.css, component-*.css)
//            gerendert: hero (image-banner), brand_statement (rich-text),
//            private_archive_teaser, etikett_band (etikett-kopf), about
//            (image-with-text), info_next (page-info), collector_access.
//   NACHBAU - featured-collection (current_drop): nur ein Platzhalter mit
//            Ueberschrift und drei dunklen Kacheln, weil die Produktkarten
//            Produktdaten brauchen. Der Judge.me-Block (apps) ist ein leerer
//            Platzhalter. Kopfzeile und Fusszeile fehlen.
//   ECHT, mit erfundenen Daten (nur mit MIT_KOLLEKTION=1 / MIT_ARCHIV=1):
//            Kollektion-Kopf (sections/main-collection-banner.liquid, Kollektion
//            "Alle Pflanzen", 24 Stueck) und Archiv-Kopf
//            (snippets/plant-archive-gallery.liquid ohne Eintraege, nur der Kopf).
//   Schriften: Cormorant und Jost kommen von Shopify. Hier werden sie, wenn
//            vorhanden, aus FONT_DIR (npm @fontsource) geladen, sonst
//            greift die Ersatzschrift des Browsers.
//   Das Hero-Foto (IMG_5703) liegt im Shop, nicht im Theme. Es wird aus
//            SHOP_BILDER (Standard: scratchpad/startseite/shop/) geladen.
//
// Gehoert nicht zum Theme; Shopify liefert tests/ nicht aus.
const fs = require('fs');
const path = require('path');
const { Liquid } = require('liquidjs');

const THEME = path.join(__dirname, '..');
const SCRATCH = '/tmp/claude-0/-home-user-tungacea-shopify-theme/fd45614e-6365-5fe2-8c67-8b27008be5b2/scratchpad/startseite';
const SHOP_BILDER = process.env.SHOP_BILDER || path.join(SCRATCH, 'shop');
const FONT_DIR = process.env.FONT_DIR || path.join(SCRATCH, 'fonts/node_modules/@fontsource');

const strip = (s) => s.replace(/^\s*\/\*[\s\S]*?\*\//, '');
const lies = (p) => fs.readFileSync(path.join(THEME, p), 'utf8');
const json = (p) => JSON.parse(strip(lies(p)));

const LOC = json('locales/de.json');
const SETTINGS = json('config/settings_data.json').current;
const INDEX = json('templates/index.json');

// ---------------------------------------------------------------- Liquid-Motor
const engine = new Liquid({
  root: [path.join(THEME, 'sections'), path.join(THEME, 'snippets')],
  extname: '.liquid',
  strictVariables: false,
});

// style: Inhalt AUSGEBEN (steht bei Shopify als <style> im Body), schema: nichts.
const blockTag = (endName, ausgeben, huelle) => ({
  parse(token, remainTokens) {
    this.tpls = [];
    const stream = this.liquid.parser.parseStream(remainTokens)
      .on('tag:' + endName, () => stream.stop())
      .on('template', (tpl) => this.tpls.push(tpl))
      .on('end', () => { throw new Error(endName + ' fehlt'); });
    stream.start();
  },
  * render(ctx, emitter) {
    if (!ausgeben) return;
    if (huelle) emitter.write('<' + huelle + '>');
    yield this.liquid.renderer.renderTemplates(this.tpls, ctx, emitter);
    if (huelle) emitter.write('</' + huelle + '>');
  },
});
engine.registerTag('style', blockTag('endstyle', true, 'style'));
engine.registerTag('schema', blockTag('endschema', false));
engine.registerTag('javascript', blockTag('endjavascript', false));
engine.registerTag('stylesheet', blockTag('endstylesheet', true, 'style'));
engine.registerTag('paginate', blockTag('endpaginate', true));
// form: Shopify-Formular, hier nur als <form> mit dem Inhalt (ohne Senden).
engine.registerTag('form', Object.assign(blockTag('endform', true, null), {
  * render(ctx, emitter) {
    emitter.write('<form onsubmit="return false">');
    yield this.liquid.renderer.renderTemplates(this.tpls, ctx, emitter);
    emitter.write('</form>');
  },
}));

engine.registerFilter('asset_url', (v) => '/assets/' + v);
engine.registerFilter('stylesheet_tag', (v) => '<link rel="stylesheet" href="' + v + '">');
engine.registerFilter('image_url', (v, ...opt) => (v && v.src) || v);
engine.registerFilter('image_tag', (v, ...opt) => {
  const o = {};
  for (const r of opt) {
    if (Array.isArray(r) && typeof r[0] === 'string') o[r[0]] = r[1];
    else if (r && typeof r === 'object') Object.assign(o, r);
  }
  const attr = ['width', 'height', 'class', 'loading']
    .filter((k) => o[k] !== undefined && o[k] !== '' && o[k] !== null)
    .map((k) => k + '="' + String(o[k]).replace(/"/g, '&quot;') + '"').join(' ');
  return '<img src="' + v + '" alt="' + String(o.alt || '').replace(/"/g, '&quot;') + '" ' + attr + '>';
});
engine.registerFilter('t', function (key, ...rest) {
  const opts = {};
  for (const r of rest) {
    if (Array.isArray(r) && typeof r[0] === 'string') opts[r[0]] = r[1];
    else if (r && typeof r === 'object') Object.assign(opts, r);
  }
  let hit = String(key).split('.').reduce((o, k) => (o == null ? undefined : o[k]), LOC);
  if (hit === undefined) return '[fehlt: ' + key + ']';
  if (hit && typeof hit === 'object') hit = opts.count === 1 ? (hit.one || hit.other) : (hit.other || hit.one || '');
  for (const [k, v] of Object.entries(opts)) hit = hit.split('{{ ' + k + ' }}').join(String(v));
  return hit;
});
engine.registerFilter('money', (v) => (Number(v) / 100).toFixed(2).replace('.', ',') + ' €');
engine.registerFilter('money_without_trailing_zeros', (v) => String(Number(v) / 100).replace('.', ',') + ' €');
engine.registerFilter('link_to', (txt, url) => '<a href="' + url + '">' + txt + '</a>');
engine.registerFilter('url_encode', (v) => encodeURIComponent(v));
engine.registerFilter('structured_data', (v) => '{}');
engine.registerFilter('img_url', (v) => (v && v.src) || v);
engine.registerFilter('within', (v) => v);
engine.registerFilter('handleize', (v) => String(v).toLowerCase().replace(/[^a-z0-9]+/g, '-'));
engine.registerFilter('handle', (v) => String(v).toLowerCase().replace(/[^a-z0-9]+/g, '-'));
engine.registerFilter('color_to_rgb', (v) => v);
engine.registerFilter('format_address', (v) => '');
engine.registerFilter('default_errors', (v) => '');
engine.registerFilter('link_to_vendor', (v) => v);
engine.registerFilter('t_with_fallback', (v) => v);

// -------------------------------------------------- Abschnitte aus der Vorlage
const BEKANNTE_BILDER = {
  'shopify://shop_images/IMG_5703.jpg': { datei: 'hero-IMG_5703.jpg', breite: 2400, hoehe: 2400 },
};

function bildObjekt(wert) {
  const b = BEKANNTE_BILDER[wert];
  if (!b) return null;
  return { src: '/shop/' + b.datei, width: b.breite, height: b.hoehe, aspect_ratio: b.breite / b.hoehe, alt: '' };
}

function schemaVon(name) {
  const m = lies('sections/' + name + '.liquid').match(/\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema\s*-?%\}/);
  return m ? JSON.parse(m[1]) : { settings: [], blocks: [] };
}

function mitStandards(defs, ist) {
  const aus = {};
  for (const d of defs || []) {
    if (!d.id) continue;
    let w = ist && ist[d.id] !== undefined ? ist[d.id] : d.default;
    if (d.type === 'image_picker') w = typeof w === 'string' ? bildObjekt(w) : null;
    else if (d.type === 'checkbox') w = w === undefined ? false : w;
    else if (w === undefined) w = (d.type === 'range' || d.type === 'number') ? 0 : '';
    aus[d.id] = w;
  }
  // Werte aus der Vorlage, die das Schema nicht kennt, bleiben erhalten.
  for (const k of Object.keys(ist || {})) if (!(k in aus)) aus[k] = ist[k];
  return aus;
}

function abschnittKontext(id, daten, index) {
  const schema = schemaVon(daten.type);
  const blocks = (daten.block_order || Object.keys(daten.blocks || {})).map((bid) => {
    const b = daten.blocks[bid];
    const bdef = (schema.blocks || []).find((x) => x.type === b.type) || {};
    return { id: bid, type: b.type, settings: mitStandards(bdef.settings, b.settings), shopify_attributes: '' };
  });
  return {
    id,
    index,
    settings: mitStandards(schema.settings, daten.settings),
    blocks,
    block_order: daten.block_order || [],
  };
}

// ------------------------------------------------------------ globale Werte
function globals() {
  return {
    settings: Object.assign({}, SETTINGS, { animations_reveal_on_scroll: false }),
    shop: { name: 'Tungacea', url: 'https://tungacea.com', locale: 'de' },
    routes: { root_url: '/', cart_url: '/cart', search_url: '/search', all_products_collection_url: '/collections/all' },
    request: { design_mode: false, page_type: 'index' },
    localization: { language: { iso_code: 'de' } },
    template: 'index',
    page_title: 'Startseite',
    // Leere Listen, damit {% if collection %} und Aehnliches nicht stolpern.
    collections: {},
  };
}

// Rendert einen echten Abschnitt. Faellt bei einem Fehler auf einen sichtbaren
// Hinweis zurueck, damit die Seite trotzdem entsteht.
async function echterAbschnitt(id, daten, index) {
  try {
    const html = await engine.renderFile(daten.type, Object.assign(globals(), { section: abschnittKontext(id, daten, index) }));
    return '<div id="shopify-section-' + id + '" class="shopify-section section" data-quelle="liquid:' + daten.type + '">' + html + '</div>';
  } catch (e) {
    return '<div class="vorschau-fehler" style="padding:3rem;color:#f99;background:#300">Abschnitt ' + id + ' (' + daten.type + ') nicht renderbar: ' + String(e.message).split('\n')[0] + '</div>';
  }
}

// -------------------------------------------------- NACHBAU: Platzhalter
function nachbauProdukte(id, daten) {
  const t = daten.settings.title || 'Aktuelle Auswahl';
  const karte = (n) => '<li style="list-style:none"><div style="aspect-ratio:3/4;background:#19191c;box-shadow:inset 0 0 0 1px rgba(236,226,204,.08)"></div><p style="margin:1rem 0 0;color:#ece2cc">Beispiel-Exemplar ' + n + '</p></li>';
  return '<div id="shopify-section-' + id + '" class="shopify-section section" data-quelle="nachbau:featured-collection">' +
    '<div class="color-scheme-1 gradient"><div class="page-width" style="padding:6.4rem 1.5rem 5.2rem">' +
    '<h2 class="h1" style="margin:0 0 .6rem;font-family:var(--font-heading-family);font-weight:400;font-size:clamp(3.2rem,5vw,4.8rem);color:#ece2cc">' + t + '</h2>' +
    '<p style="margin:0 0 2.4rem;letter-spacing:.14em;text-transform:uppercase;font-size:1.2rem">Eine limitierte Auswahl neu verfügbarer Exemplare.</p>' +
    '<ul style="display:grid;grid-template-columns:repeat(var(--spalten,3),1fr);gap:1.2rem;padding:0;margin:0" class="vorschau-raster">' + [1, 2, 3].map(karte).join('') + '</ul>' +
    '</div></div></div>';
}

function nachbauApps(id) {
  return '<div id="shopify-section-' + id + '" class="shopify-section section" data-quelle="nachbau:apps"><div class="color-scheme-1 gradient" style="padding:2rem 1.5rem;text-align:center;font-size:1.2rem;opacity:.4">(Judge.me-Bewertungen: Platzhalter)</div></div>';
}

// -------------------------------------------------- Kollektion-Kopf (ECHT)
// Echtes Liquid sections/main-collection-banner.liquid mit einer erfundenen
// Kollektion "Alle Pflanzen" (nur Titel, Anzahl). Standardwerte aus dem Schema.
async function baueKollektionKopf() {
  const schema = schemaVon('main-collection-banner');
  const section = { id: 'kollektion-kopf', index: 1, settings: mitStandards(schema.settings, {}), blocks: [], block_order: [] };
  const collection = { handle: 'all', title: 'Alle Pflanzen', description: '', all_products_count: 24, products_count: 24, image: null };
  try {
    const html = await engine.renderFile('main-collection-banner', Object.assign(globals(), { section, collection }));
    return '<div id="shopify-section-kollektion-kopf" class="shopify-section section" data-quelle="liquid:main-collection-banner (Kollektion erfunden)">' + html + '</div>';
  } catch (e) {
    return '<div class="vorschau-fehler" style="padding:3rem;color:#f99;background:#300">Kollektion-Kopf nicht renderbar: ' + String(e.message).split('\n')[0] + '</div>';
  }
}

// -------------------------------------------------- Archiv-Kopf (ECHT, Snippet)
// Echtes Liquid snippets/plant-archive-gallery.liquid ohne Eintraege: es entsteht
// der Kopf (plant-archive__hero) mit den Texten aus den Sprachdateien.
async function baueArchivKopf() {
  try {
    const html = await engine.renderFile('plant-archive-gallery', Object.assign(globals(), { karten_html: '', eigene: 0, id_roh: '' }));
    return '<div id="shopify-section-archiv-kopf" class="shopify-section section" data-quelle="liquid:plant-archive-gallery (ohne Eintraege)"><div class="color-scheme-1 gradient" style="--archiv-pad-top:0px">' + html + '</div></div>';
  } catch (e) {
    return '<div class="vorschau-fehler" style="padding:3rem;color:#f99;background:#300">Archiv-Kopf nicht renderbar: ' + String(e.message).split('\n')[0] + '</div>';
  }
}

// -------------------------------------------------- Seitenkopf (CSS, Schriften)
function schriftCss() {
  const f = (familie, gew, datei) => {
    const p = path.join(FONT_DIR, datei);
    if (!fs.existsSync(p)) return '';
    return '@font-face{font-family:"' + familie + '";font-weight:' + gew + ';font-style:normal;font-display:swap;src:url(/fonts/' + datei + ') format("woff2")}';
  };
  return [
    f('Cormorant', 400, 'cormorant/files/cormorant-latin-400-normal.woff2'),
    f('Cormorant', 500, 'cormorant/files/cormorant-latin-500-normal.woff2'),
    f('Jost', 300, 'jost/files/jost-latin-300-normal.woff2'),
    f('Jost', 400, 'jost/files/jost-latin-400-normal.woff2'),
    f('Jost', 500, 'jost/files/jost-latin-500-normal.woff2'),
  ].join('\n');
}

function schemaCss() {
  const S = json('config/settings_data.json').current.color_schemes;
  const hex = (h) => { const x = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)).join(','); };
  let css = '';
  Object.keys(S).forEach((id, i) => {
    const s = S[id].settings;
    css += (i === 0 ? ':root,' : '') + '.color-' + id + '{--color-background:' + hex(s.background) + ';--gradient-background:' + s.background + ';--color-foreground:' + hex(s.text) +
      ';--color-background-contrast:60,60,60;--color-shadow:' + hex(s.shadow) + ';--color-button:' + hex(s.button) + ';--color-button-text:' + hex(s.button_label) +
      ';--color-secondary-button:' + hex(s.background) + ';--color-secondary-button-text:' + hex(s.secondary_button_label) + ';--color-link:' + hex(s.secondary_button_label) +
      ';--color-badge-foreground:' + hex(s.text) + ';--color-badge-background:' + hex(s.background) + ';--color-badge-border:' + hex(s.text) + ';}\n';
  });
  css += 'body,' + Object.keys(S).map((id) => '.color-' + id).join(',') + '{color:rgba(var(--color-foreground),.75);background-color:rgb(var(--color-background))}\n';
  return css;
}

function wurzelCss() {
  const s = SETTINGS;
  return ':root{' +
    '--font-body-family:Jost,"Helvetica Neue",Arial,sans-serif;--font-body-style:normal;--font-body-weight:400;--font-body-weight-bold:700;' +
    '--font-heading-family:Cormorant,Georgia,"Times New Roman",serif;--font-heading-style:normal;--font-heading-weight:400;' +
    '--font-body-scale:' + (s.body_scale / 100) + ';--font-heading-scale:' + (s.heading_scale / s.body_scale) + ';' +
    '--media-padding:0px;--media-border-opacity:0;--media-border-width:0px;--media-radius:' + SETTINGS.media_radius + 'px;--media-shadow-opacity:0;--media-shadow-visible:0;' +
    '--page-width:' + (s.page_width / 10) + 'rem;--page-width-margin:0rem;' +
    '--product-card-image-padding:0rem;--product-card-corner-radius:' + (SETTINGS.card_corner_radius / 10) + 'rem;--product-card-text-alignment:left;--product-card-border-width:0rem;--product-card-border-opacity:.1;--product-card-shadow-opacity:0;--product-card-shadow-visible:0;--product-card-shadow-horizontal-offset:0rem;--product-card-shadow-vertical-offset:.4rem;--product-card-shadow-blur-radius:.5rem;' +
    '--collection-card-image-padding:0rem;--collection-card-corner-radius:' + (SETTINGS.collection_card_corner_radius / 10) + 'rem;--collection-card-text-alignment:left;--collection-card-border-width:0rem;--collection-card-border-opacity:.1;--collection-card-shadow-opacity:0;--collection-card-shadow-visible:0;--collection-card-shadow-horizontal-offset:0rem;--collection-card-shadow-vertical-offset:.4rem;--collection-card-shadow-blur-radius:.5rem;' +
    '--badge-corner-radius:' + (SETTINGS.badge_corner_radius / 10) + 'rem;--popup-border-width:1px;--popup-border-opacity:.1;--popup-corner-radius:' + SETTINGS.popup_corner_radius + 'px;--popup-shadow-opacity:.05;--popup-shadow-horizontal-offset:0px;--popup-shadow-vertical-offset:4px;--popup-shadow-blur-radius:5px;' +
    '--drawer-border-width:1px;--drawer-border-opacity:.1;--drawer-shadow-opacity:0;--drawer-shadow-horizontal-offset:0px;--drawer-shadow-vertical-offset:4px;--drawer-shadow-blur-radius:5px;' +
    '--spacing-sections-desktop:0px;--spacing-sections-mobile:0px;--grid-desktop-vertical-spacing:12px;--grid-desktop-horizontal-spacing:12px;--grid-mobile-vertical-spacing:6px;--grid-mobile-horizontal-spacing:6px;' +
    '--text-boxes-border-opacity:.1;--text-boxes-border-width:0px;--text-boxes-radius:' + SETTINGS.text_boxes_radius + 'px;--text-boxes-shadow-opacity:0;--text-boxes-shadow-visible:0;--text-boxes-shadow-horizontal-offset:0px;--text-boxes-shadow-vertical-offset:4px;--text-boxes-shadow-blur-radius:5px;' +
    '--buttons-radius:' + SETTINGS.buttons_radius + 'px;--buttons-radius-outset:' + (SETTINGS.buttons_radius ? SETTINGS.buttons_radius + 1 : 0) + 'px;--buttons-border-width:1px;--buttons-border-opacity:1;--buttons-shadow-opacity:0;--buttons-shadow-visible:0;--buttons-shadow-horizontal-offset:0px;--buttons-shadow-vertical-offset:4px;--buttons-shadow-blur-radius:5px;--buttons-border-offset:0px;' +
    '--inputs-radius:' + SETTINGS.inputs_radius + 'px;--inputs-border-width:1px;--inputs-border-opacity:.3;--inputs-shadow-opacity:0;--inputs-shadow-horizontal-offset:0px;--inputs-margin-offset:0px;--inputs-shadow-vertical-offset:4px;--inputs-shadow-blur-radius:5px;--inputs-radius-outset:0px;' +
    '--variant-pills-radius:' + SETTINGS.variant_pills_radius + 'px;--variant-pills-border-width:1px;--variant-pills-border-opacity:.4;--variant-pills-shadow-opacity:0;--variant-pills-shadow-horizontal-offset:0px;--variant-pills-shadow-vertical-offset:4px;--variant-pills-shadow-blur-radius:5px;' +
    '}\n*,*::before,*::after{box-sizing:inherit}\nhtml{box-sizing:border-box;height:100%;font-size:calc(var(--font-body-scale)*62.5%);scroll-behavior:auto}\n' +
    'body{display:grid;grid-template-rows:auto auto 1fr auto;grid-template-columns:100%;min-height:100%;margin:0;font-size:1.5rem;letter-spacing:.06rem;line-height:calc(1 + .8 / var(--font-body-scale));font-family:var(--font-body-family);font-style:var(--font-body-style);font-weight:var(--font-body-weight)}\n' +
    '@media screen and (min-width:750px){body{font-size:1.6rem}}\n';
}

// ----------------------------------------------------------------- Seite
async function baueSeite() {
  const teile = [];
  let nr = 0;
  for (const id of INDEX.order) {
    nr++;
    const daten = INDEX.sections[id];
    let html;
    if (daten.type === 'featured-collection') html = nachbauProdukte(id, daten);
    else if (daten.type === 'apps') html = nachbauApps(id);
    else html = await echterAbschnitt(id, daten, nr);
    teile.push({ id, nr, type: daten.type, html });
  }
  return teile;
}

// Gestaltungs-Schicht: Standard ist die ausgelieferte assets/tungacea-design.css.
// Mit DESIGN_CSS=/pfad/zur/datei.css wird stattdessen diese Datei eingebettet
// (Vergleich von Varianten, ohne das Theme anzufassen).
function designCss() {
  if (process.env.DESIGN_CSS) return '<style>' + fs.readFileSync(process.env.DESIGN_CSS, 'utf8') + '</style>';
  return '<link rel="stylesheet" href="/assets/tungacea-design.css">';
}

async function baueHtml(optionen) {
  const o = Object.assign({ mitKollektion: false, mitArchiv: false }, optionen);
  const teile = await baueSeite();
  const extra = [];
  if (o.mitKollektion) extra.push({ id: 'kollektion-kopf', nr: 100, type: 'collection-hero', html: await baueKollektionKopf() });
  if (o.mitArchiv) extra.push({ id: 'archiv-kopf', nr: 101, type: 'archive-hero', html: await baueArchivKopf() });
  const alle = teile.concat(extra);
  const html = '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Startseite (lokale Vorschau)</title>' +
    '<style>' + schriftCss() + '\n' + wurzelCss() + schemaCss() + '</style>' +
    '<link rel="stylesheet" href="/assets/base.css"><link rel="stylesheet" href="/assets/tungacea.css">' + designCss() +
    '</head><body class="gradient template-index color-scheme-1">' +
    '<main id="MainContent" class="content-for-layout focus-none" role="main" tabindex="-1">' +
    alle.map((t) => '<!-- ' + t.nr + ' ' + t.id + ' (' + t.type + ') -->\n' + t.html).join('\n') +
    '</main></body></html>';
  return { html, teile: alle };
}

module.exports = { baueHtml, baueSeite, THEME, SCRATCH, SHOP_BILDER, FONT_DIR, engine, globals, echterAbschnitt, schriftCss, schemaCss, wurzelCss, designCss, json };

if (require.main === module) {
  baueHtml().then(({ html }) => {
    const aus = path.join(__dirname, 'startseite-vorschau.html');
    fs.writeFileSync(aus, html);
    console.log('geschrieben: ' + aus + ' (' + html.length + ' Zeichen)');
  });
}
