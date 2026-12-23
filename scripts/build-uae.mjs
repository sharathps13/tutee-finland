/**
 * Writes the UAE page, uae.html (served at /uae), from the India page, index.html.
 *
 *   node scripts/build-uae.mjs            write uae.html
 *   node scripts/build-uae.mjs --check    only say whether uae.html is up to date (exit code 1 if not)
 *
 * index.html stays the one page to edit. Everything the UAE page says differently is in the list below:
 * find -> replace. Each "find" must appear exactly as many times as stated, so if the India wording changes this
 * script stops and names the line to update, and the two pages cannot drift apart.
 *
 * Run it after any edit to index.html, and after scripts/build-static-html.js. Zero dependencies; Node 18+.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const SITE = 'https://finlandtutee.netlify.app';

let page = read('index.html');

/** Replace a text that must occur exactly n times. */
function swap(find, put, n = 1) {
  const found = page.split(find).length - 1;
  if (found !== n) throw new Error(`index.html: expected ${n} of this text, found ${found}. Update scripts/build-uae.mjs.\n  ${find.slice(0, 200)}`);
  page = page.split(find).join(put);
}

/* ---------------------------------------------------------------- the page */
swap('<!DOCTYPE html>\n', '<!DOCTYPE html>\n<!-- Generated from index.html by scripts/build-uae.mjs: edit index.html or that script, not this file. -->\n');
swap('<html lang="en-IN" data-region="in"', '<html lang="en-AE" data-region="ae"');
swap('Study in Finland for Indian Students | Tutee Connect', 'Study in Finland from the UAE | Tutee Connect', 2);
swap('Study in Finland from India: 36 institutions with English-taught degrees, 30h/week work rights and a 2-year post-study permit. Free route map from our Chennai team.',
  'Study in Finland from Dubai, Abu Dhabi or any emirate: 36 institutions, 30h/week work rights and a 2-year post-study permit. Free route map from our Dubai team.', 2);
swap(`<link rel="canonical" href="${SITE}/">`, `<link rel="canonical" href="${SITE}/uae">`);
swap(`<meta property="og:url" content="${SITE}/">`, `<meta property="og:url" content="${SITE}/uae">`);
swap(`"@id": "${SITE}/#faq"`, `"@id": "${SITE}/uae#faq"`);

/* ---------------------------------------------------------------- links to the home page, and between the two */
swap('<a class="logo" href="./"', '<a class="logo" href="/uae"');
swap('<a class="on" href="./" aria-current="page">', '<a class="on" href="/uae" aria-current="page">');
swap('<p class="drawer__region">In the UAE? <a href="/uae" data-set-region="ae">See our UAE page</a></p>', '<p class="drawer__region">Not in the UAE? <a href="/" data-set-region="in">See our India page</a></p>');

/* ---------------------------------------------------------------- hero, how it works, journey, funding */
swap('from India | 2026', 'from the UAE | 2026');
swap('specialist in Chennai maps your', 'specialist in Dubai maps your');
swap('from our Chennai office.', 'from our Dubai office.');
swap('attend your identity appointment in India', 'attend your identity appointment in the UAE');
swap('then attend an identity appointment in India', 'then attend an identity appointment in the UAE');
swap('We compare non-collateral options and match', 'We check which lenders can serve you while you live in the UAE, compare your options and match');

/* ---------------------------------------------------------------- FAQ: in the list and, word for word the same, in the structured data */
swap('What are the requirements to study in Finland for Indian students?', 'What are the requirements to study in Finland for students in the UAE?', 2);
swap('you need a completed Class 12 (CBSE, ISC or a state board) that qualifies you for higher education in India;',
  'you need a completed high-school qualification (such as Grade 12, A Levels or the IB Diploma) that qualifies you for higher education in the country that awarded it;', 2);
swap('and attend an identity appointment in India', 'and attend an identity appointment in the UAE', 2);
swap('Where do I apply for a Finland student residence permit in India?', 'Can I apply for a Finland student residence permit from Dubai or the UAE?', 2);
swap('Start with our Chennai office, which prepares your application with you. You apply online first, then attend an appointment in person to prove your identity at the official application centre, which may be in another city. Your Chennai counsellor will confirm the centre, help you book and check your documents. Call us on +91 73583 64959.',
  'Yes, if you are a UAE citizen or resident; a tourist visa is not enough. Start with our Dubai office, which prepares your application with you. You apply online first, then attend an appointment in person to prove your identity at the official application centre, which may be in another city. Your Dubai counsellor will confirm the centre, help you book and check your documents. Call us on +971 55 379 9068.', 2);
swap('Is it free for Indian students?', 'Is it free for students from the UAE?', 2);
swap('a personal budget in INR for', 'a personal budget in AED for', 2);
swap('Are there scholarships for Indian students in Finland?', 'Are there scholarships in Finland for students from the UAE?', 2);
swap('Your counsellor compares the options and matches your loan documents', 'Your Dubai counsellor checks which of them can serve you while you live in the UAE, compares the options and matches your loan documents', 2);

/* ---------------------------------------------------------------- phone numbers and office (the footer has a row for each region) */
{
  const foot = page.indexOf('<footer class="tcf"'), end = page.indexOf('</footer>');
  const kept = page.slice(foot, end);
  page = page.slice(0, foot) + '<!--FOOTER-->' + page.slice(end);
  swap('https://wa.me/917358364959', 'https://wa.me/971553799068', 5);
  swap('specialist in Chennai will send', 'specialist in Dubai will send');
  swap('<b>Chennai</b> Your India office', '<b>Dubai</b> Your UAE office');
  swap('<a href="tel:+917358364959"><svg class="ico ico-sm"><use href="#i-phone"/></svg>+91 73583 64959</a>', '<a href="tel:+971553799068"><svg class="ico ico-sm"><use href="#i-phone"/></svg>+971 55 379 9068</a>');
  swap('Chennai office &middot; 1st Floor, ALA Corner Complex, Virugambakkam, Chennai 600092', 'Dubai office &middot; Tutee Connect LLC FZ, Meydan Grandstand, Dubai, UAE');
  swap('<!--FOOTER-->', kept);
}

/* ---------------------------------------------------------------- the enquiry form: +971 and the emirates first */
swap('<option value="+91" selected>IN +91</option>', '<option value="+971" selected>AE +971</option>');
{
  const groups = /(<optgroup label="India">.*?<\/optgroup>)(<optgroup label="United Arab Emirates" data-uae>.*?<\/optgroup>)/s;
  if (!groups.test(page)) throw new Error("index.html: the form's India and United Arab Emirates groups were not found");
  page = page.replace(groups, '$2$1');
}

/* ---------------------------------------------------------------- nothing that belongs to the India page may be left */
{
  const body = page.slice(page.indexOf('<body>'), page.indexOf('<footer class="tcf"')).replace(/<optgroup.*?<\/optgroup>/gs, '').replace(/<!--.*?-->/gs, '').replace('See our India page', '');
  const faq = page.slice(page.indexOf('/uae#faq'), page.indexOf('</script>', page.indexOf('/uae#faq')));
  const after = page.slice(page.indexOf('</footer>'));
  const left = (body + faq + after).match(/Chennai|\bINR\b|7358364959|73583 64959|Class 12|\bIndian?\b/g);
  if (left) throw new Error('uae.html would still say: ' + [...new Set(left)].join(', '));
}

const old = existsSync(join(ROOT, 'uae.html')) ? read('uae.html') : '';
if (process.argv.includes('--check')) {
  if (old !== page) { console.error('uae.html is out of date: run node scripts/build-uae.mjs'); process.exit(1); }
  console.log('uae.html is up to date');
} else {
  writeFileSync(join(ROOT, 'uae.html'), page);
  console.log(old === page ? 'uae.html unchanged' : 'uae.html written');
}
