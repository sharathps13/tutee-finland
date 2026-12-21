#!/usr/bin/env node
/* ==========================================================================
   Writes the static (crawlable) copies of content the page scripts also
   render, so search engines and no-JS visitors see it without running JS.

       node scripts/build-static-html.js

   Re-run it after editing any of the sources below; it only rewrites the
   text between each pair of <!-- static:NAME ... --> / <!-- /static:NAME -->
   markers. The data files stay the single source of truth.

   index.html
     services-deck     the phone service cards (initServiceDeck in finland.js
                       finds this markup and adds behaviour instead of
                       building it). Source: assets/js/services-data.js, the
                       SERVICE_SUMMARY list in finland.js and the dial photos.
     postcard-list     the twelve ranked institutions as one line of links in
                       the note under the postcards. Source: the stamp album.
   universities.html
     institution-index every institution A-Z with city and type, linking to
                       its popup. Source: assets/js/universities-data.js.
   ========================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** Run a data file that assigns window.X and return that window. */
function loadWindow(file) {
  const sandbox = { window: {} };
  vm.runInNewContext(read(file), sandbox, { filename: file });
  return sandbox.window;
}

function escapeHtml(s) {   // same rules as escapeHtml() in finland.js / esc() in unis.js
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Replace what sits between the markers, keeping the markers themselves. */
function fill(html, name, body, file) {
  const re = new RegExp('(<!-- static:' + name + '\\b[^>]*-->)[\\s\\S]*?(<!-- /static:' + name + ' -->)');
  if (!re.test(html)) throw new Error(file + ': markers for "' + name + '" not found');
  return html.replace(re, (m, open, close) => open + body + close);
}

/* ---------------------------------------------------------------- index */
function servicesDeck(indexHtml) {
  const services = loadWindow('assets/js/services-data.js').FI_SERVICES;
  const fin = read('assets/js/finland.js');
  const m = fin.match(/var SERVICE_SUMMARY = (\[[\s\S]*?\]);/);
  if (!m) throw new Error('SERVICE_SUMMARY not found in finland.js');
  const SUMMARY = vm.runInNewContext(m[1]);
  // The dial's photos, in service order (the deck reuses them).
  const photos = [...indexHtml.matchAll(/<img class="orb__bg[^"]*" src="([^"]+)"[^>]*data-orb-bg>/g)].map((x) => x[1]);
  if (photos.length !== services.length) throw new Error('expected one dial photo per service');

  // Kept in step with initServiceDeck() in finland.js.
  const PHASES = ['plan', 'plan', 'plan', 'apply', 'apply', 'arrive', 'apply', 'arrive', 'arrive'];
  const PHASE_NAMES = { plan: 'Plan', apply: 'Apply', arrive: 'Arrive &amp; settle' };
  const pad = (n) => ('0' + n).slice(-2);
  const short = (t) => String(t).replace(/^(Assistance for|Assistance with)\s+/i, '').replace(/\s*&amp;.*$/, '').split(/\s+/).slice(0, 2).join(' ');
  const I = '\n      ';

  const chips = services.map((s, i) =>
    '<button type="button" class="sdk__chip' + (i ? '' : ' is-on') + '" role="tab" aria-selected="' + (i ? 'false' : 'true') + '" data-sdk-chip="' + i + '">' +
    '<span class="sdk__chipico">' + s.icon + '</span><span>' + escapeHtml(short(s.title)) + '</span></button>').join(I);
  const cards = services.map((s, i) => {
    const ph = PHASES[i] || 'plan';
    const first = SUMMARY[i] || String(s.desc || '').split(/\n\s*\n/)[0];
    return '<article class="sdk__card' + (i ? '' : ' is-on') + '" data-sdk-card="' + i + '" aria-label="' + escapeHtml(s.title) + '">' +
      '<div class="sdk__photo"><img src="' + photos[i] + '" alt="" loading="lazy" decoding="async">' +
        '<span class="sdk__num">' + pad(i + 1) + '<small>/' + pad(services.length) + '</small></span>' +
        '<span class="orb__phase sdk__phase" data-phase="' + ph + '">' + PHASE_NAMES[ph] + '</span>' +
        (i === 0 ? '<span class="svc-free sdk__free">Free</span>' : '') +
        '<span class="sdk__ico">' + s.icon + '</span></div>' +
      '<div class="sdk__body"><h3>' + escapeHtml(s.title) + '</h3><p class="sdk__tag">' + escapeHtml(s.tagline || '') + '</p>' +
        '<p class="sdk__desc">' + escapeHtml(first) + '</p>' +
        '<ul class="sdk__points">' + (s.points || []).map((p) => '<li><svg class="ico ico-sm"><use href="#i-check"/></svg>' + escapeHtml(p) + '</li>').join('') + '</ul>' +
        '<a class="btn btn-primary btn-sm sdk__cta" href="#contact" data-sdk-cta="' + i + '">Book Free Consultation for This Step<svg class="ico ico-sm ico-arrow"><use href="#i-arrow"/></svg></a>' +
      '</div></article>';
  }).join(I);

  return '\n    <div class="sdk" data-sdk>' +
    '\n     <div class="sdk__chips" role="tablist" aria-label="Services">' + I + chips + '\n     </div>' +
    '\n     <div class="sdk__deck" data-sdk-deck>' + I + cards + '\n     </div>' +
    '\n     <p class="sdk__hint"><span>Swipe the cards or tap a service</span><b data-sdk-count>01 / ' + pad(services.length) + '</b></p>' +
    '\n    </div>\n    ';
}

function postcardList(indexHtml) {
  const stamps = [...indexHtml.matchAll(/<button class="pc__stamp[^>]*>/g)].map((x) => {
    const tag = x[0], attr = (n) => (tag.match(new RegExp(' ' + n + '="([^"]*)"')) || [])[1] || '';
    return { id: attr('data-id'), name: attr('data-name'), where: attr('data-where') };   // already HTML-escaped
  });
  if (stamps.length !== 12) throw new Error('expected 12 postcard stamps, found ' + stamps.length);
  const items = stamps.map((s) => '<a href="./universities?open=' + encodeURIComponent(s.id) + '">' + s.name + '</a> (' + s.where + ')');
  return ' In rank order: ' + items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1] + '.';
}

/* ---------------------------------------------------------- directory */
function institutionIndex() {
  const unis = loadWindow('assets/js/universities-data.js').FI_UNIVERSITIES.slice()
    .sort((a, b) => a.name.localeCompare(b.name));   // the directory's own A-Z sort
  const nUas = unis.filter((u) => /applied/i.test(u.type || '')).length;
  const rows = unis.map((u) => {
    const city = u.city || String(u.location || '').split(',')[0].trim();
    const type = /applied/i.test(u.type || '') ? 'University of applied sciences' : 'University';
    return '<li><a href="./universities?open=' + encodeURIComponent(u.id) + '" data-open-uni="' + escapeHtml(u.id) + '">' +
      '<b>' + escapeHtml(u.name) + '</b><span>' + escapeHtml(city) + ' &middot; ' + type + '</span></a></li>';
  }).join('\n        ');
  // Collapsed by default: the cards above already show every institution, so
  // the A-Z list stays in the HTML for crawlers without doubling the page.
  return '\n    <details class="dir-index">' +
    '\n      <summary><h2 class="dir-index__h">All ' + unis.length + ' institutions, A&ndash;Z</h2>' +
    '<span class="dir-index__sub">' + (unis.length - nUas) + ' universities and ' + nUas + ' universities of applied sciences, with the city each one is registered in.</span></summary>' +
    '\n      <ul class="dir-index__list">\n        ' + rows + '\n      </ul>' +
    '\n    </details>\n    ';
}

/* ----------------------------------------------------------------- run */
function write(file, transform) {
  const before = read(file);
  const after = transform(before);
  if (after !== before) fs.writeFileSync(path.join(ROOT, file), after);
  console.log((after === before ? 'unchanged  ' : 'updated    ') + file);
}

write('index.html', (html) => {
  html = fill(html, 'services-deck', servicesDeck(html), 'index.html');
  return fill(html, 'postcard-list', postcardList(html), 'index.html');
});
write('universities.html', (html) => fill(html, 'institution-index', institutionIndex(), 'universities.html'));
