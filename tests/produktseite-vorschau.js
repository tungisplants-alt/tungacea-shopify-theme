// Rohbau-Vorschau der Etikett-Produktseite (Vorlage product.etikett.json).
//
//   node tests/produktseite-vorschau.js      -> schreibt tests/produktseite-vorschau.html
//
// Echtes Liquid + echtes Theme-CSS:
//   - Kopf (sections/etikett-kopf.liquid), Galerie (sections/etikett-galerie.liquid)
//   - Etiketten bestellen (snippets/etikett-bestellung.liquid), Das Etikett
//     (etikett-details), So laeuft es (etikett-ablauf), Versand (versandinfo),
//     Fragen (produkt-fragen), mit den Blockeinstellungen aus der Vorlage.
// NACHBAU (kennzeichnet data-quelle="nachbau:..."):
//   - Medien-Galerie (ein Bild statt <media-gallery>), Titel, Preis, Kaufknopf,
//     "Jetzt kaufen"-Knopf, Beschreibung, Teilen-Zeile. Kopf- und Fusszeile fehlen.
//
// Gehoert nicht zum Theme; Shopify liefert tests/ nicht aus.
const fs = require('fs');
const path = require('path');
const V = require('./startseite-vorschau');
const { engine, globals, echterAbschnitt, schriftCss, schemaCss, wurzelCss, designCss, json, THEME } = V;

const VORLAGE = json('templates/product.etikett.json');
const MAIN = VORLAGE.sections.main;
const SCRATCH = '/tmp/claude-0/-home-user-tungacea-shopify-theme/fd45614e-6365-5fe2-8c67-8b27008be5b2/scratchpad/produktseite';
const ALTBILD = '/tmp/claude-0/-home-user-tungacea-shopify-theme/fd45614e-6365-5fe2-8c67-8b27008be5b2/scratchpad/produkt/altbild.jpg';

const produkt = {
  id: 16382970298693, title: 'Pflanzenetikett', handle: 'archiv-etikett', url: '/products/archiv-etikett',
  selected_or_first_available_variant: { id: 1, price: 250, available: true, sku: '' },
};

function ctxFuerBlock(blockId) {
  const b = MAIN.blocks[blockId];
  return Object.assign(globals(), {
    settings: Object.assign({}, globals().settings, { whatsapp_nummer: '+49 151 2345678' }),
    template: { name: 'product' },
    request: { design_mode: false, page_type: 'product', locale: { iso_code: 'de' } },
    cart: { currency: { iso_code: 'EUR' } },
    product: produkt,
    block: { id: blockId, type: b.type, settings: b.settings || {}, shopify_attributes: '' },
    form_id: 'product-form-main', section_id: 'main',
    logo_ab: (MAIN.blocks.etikett_bestellung.settings || {}).logo_ab || 36,
  });
}

async function snippet(name, blockId) {
  try {
    return await engine.renderFile(name, ctxFuerBlock(blockId));
  } catch (e) {
    return '<div style="padding:2rem;color:#f99;background:#300">Snippet ' + name + ' nicht renderbar: ' + String(e.message).split('\n')[0] + '</div>';
  }
}

// CSS wie main-product.liquid sie laedt (Zeilen 13-30) plus die der Etikett-Snippets.
const CSS = [
  'section-main-product.css', 'component-accordion.css', 'component-price.css', 'component-slider.css',
  'component-rating.css', 'component-deferred-media.css', 'component-produkt-klappe.css',
  'component-produktkarten.css', 'component-whatsapp-contact.css', 'component-product-variant-picker.css',
  'component-etikett-bestellung.css', 'component-etikett.css', 'component-etikett-vorschlag.css',
  'section-etikett-kopf.css', 'section-etikett-galerie.css',
];

async function baueProdukt() {
  const info = [];
  for (const id of MAIN.block_order) {
    const b = MAIN.blocks[id];
    switch (b.type) {
      case 'vendor': break;
      case 'title':
        info.push('<div class="product__title" data-quelle="nachbau:title"><h1>Pflanzenetikett</h1></div>'); break;
      case 'price':
        info.push('<div class="no-js-hidden" data-quelle="nachbau:price"><div class="price price--large"><div class="price__container"><div class="price__regular"><span class="price-item price-item--regular">ab 2,50 €</span></div></div></div></div>'); break;
      case 'etikett_bestellung':
        info.push('<!-- liquid:etikett-bestellung -->' + await snippet('etikett-bestellung', id)); break;
      case 'buy_buttons':
        info.push('<div class="product-form" data-quelle="nachbau:buy_buttons"><div class="product-form__buttons">' +
          '<button type="button" class="product-form__submit button button--full-width button--primary"><span>In den Warenkorb</span></button>' +
          '<div class="shopify-payment-button"><button type="button" class="shopify-payment-button__button shopify-payment-button__button--unbranded">Jetzt kaufen</button></div>' +
          '</div></div>'); break;
      case 'description':
        info.push('<div class="product__description rte quantity-popover-container" data-quelle="nachbau:description"><p style="opacity:.6">(Produktbeschreibung aus Shopify — in der Vorschau nicht vorhanden)</p></div>'); break;
      case 'etikett_details':
        info.push('<!-- liquid:etikett-details -->' + await snippet('etikett-details', id)); break;
      case 'etikett_ablauf':
        info.push('<!-- liquid:etikett-ablauf -->' + await snippet('etikett-ablauf', id)); break;
      case 'versandinfo':
        info.push('<!-- liquid:versandinfo -->' + await snippet('versandinfo', id)); break;
      case 'fragen':
        info.push('<!-- liquid:produkt-fragen -->' + await snippet('produkt-fragen', id)); break;
      case 'share':
        info.push('<div class="share-button" data-quelle="nachbau:share" style="margin:2rem 0"><button type="button" class="share-button__button" style="background:none;border:0;color:inherit;font:inherit;text-decoration:underline;padding:0">Teilen</button></div>'); break;
      default:
        info.push('<!-- block ' + b.type + ' nicht dargestellt -->');
    }
  }
  const S = MAIN.settings;
  return '<div id="shopify-section-main" class="shopify-section section" data-quelle="nachbau:main-product (Rahmen), Blocks teils echt">' +
    '<section class="page-width color-' + S.color_scheme + ' gradient section-template--main-padding" style="padding-top:' + S.padding_top + 'px;padding-bottom:' + S.padding_bottom + 'px">' +
    '<div class="product product--' + S.media_size + ' product--' + S.media_position + ' product--' + S.gallery_layout + ' grid grid--1-col grid--2-col-tablet">' +
    '<div class="grid__item product__media-wrapper"><media-gallery class="product__column-sticky" data-quelle="nachbau:media-gallery">' +
    '<ul class="product__media-list grid list-unstyled"><li class="product__media-item grid__item is-active slider__slide"><div class="product-media-container media-type-image global-media-settings gradient media-fit-contain" style="--ratio-percent:100%;">' +
    '<div class="product__media media media--transparent"><img src="/produkt/altbild.jpg" alt="" width="800" height="800" style="width:100%;height:auto"></div></div></li></ul></media-gallery></div>' +
    '<div class="grid__item product__info-wrapper"><div class="product__info-container">' + info.join('\n') + '</div></div>' +
    '</div></section></div>';
}

async function baueTeile() {
  const teile = [];
  let nr = 0;
  for (const id of VORLAGE.order) {
    nr++;
    const d = VORLAGE.sections[id];
    const html = id === 'main' ? await baueProdukt() : await echterAbschnitt(id, d, nr);
    teile.push({ id, nr, type: d.type, html });
  }
  return teile;
}

async function baueHtml() {
  const teile = await baueTeile();
  const links = CSS.map((c) => '<link rel="stylesheet" href="/assets/' + c + '">').join('');
  const html = '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Etikett-Produktseite (lokale Vorschau)</title>' +
    '<style>' + schriftCss() + '\n' + wurzelCss() + schemaCss() + '</style>' +
    '<link rel="stylesheet" href="/assets/base.css"><link rel="stylesheet" href="/assets/tungacea.css">' + designCss() + links +
    '</head><body class="gradient template-product-etikett color-scheme-1">' +
    '<main id="MainContent" class="content-for-layout focus-none" role="main" tabindex="-1">' +
    teile.map((t) => '<!-- ' + t.nr + ' ' + t.id + ' (' + t.type + ') -->\n' + t.html).join('\n') +
    '</main></body></html>';
  return { html, teile };
}

module.exports = { baueHtml, SCRATCH, ALTBILD, THEME };

if (require.main === module) {
  baueHtml().then(({ html }) => {
    const aus = path.join(__dirname, 'produktseite-vorschau.html');
    fs.writeFileSync(aus, html);
    console.log('geschrieben: ' + aus + ' (' + html.length + ' Zeichen)');
  });
}
