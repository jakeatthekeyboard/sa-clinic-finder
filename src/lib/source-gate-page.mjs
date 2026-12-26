/** Applies source-gate to a whole rendered page: visible text, description and JSON-LD. */
import { load } from 'cheerio';
import sources from '../data/medical-sources.json' with { type: 'json' };
import { OWN_MARKS } from './own.mjs';
import { gateText, unsourced, plain } from './source-gate.mjs';

const BLOCK = 'address,article,aside,blockquote,dd,details,div,dl,dt,figure,figcaption,h1,h2,h3,h4,h5,h6,header,footer,li,main,nav,ol,p,section,summary,table,tbody,td,tfoot,th,thead,tr,ul';
/** Our own data (facility names, addresses, counts) has its own source rules. */
const OWN = '[data-services], a[href*="/clinics/"], script, style, form, svg, nav';

const OWN_START = '\u2063';
const NOTICE_STYLE = 'border-left:4px solid #b8860b;background:#fff8e6;padding:10px 14px;font-size:0.9rem;line-height:1.6;margin:0 0 20px;max-width:720px;';
const NOTICE = {
  en: 'We have not finished checking this page against official sources. We have removed doses, times, limits, statistics and phone numbers that have no source yet. The rest of the text may still be wrong. Ask a nurse or doctor about your own care.',
  xh: 'Asikagqibi ukuthelekisa eli phepha nemithombo esemthethweni. Sizisusile iidosi, amaxesha, imida, izibalo neenombolo zefowuni ezingekabi namthombo. Lo mbhalo useleyo usenokuba neempazamo. Buza umongikazi okanye ugqirha ngonyango lwakho.',
  zu: 'Asikaqedi ukuqhathanisa leli khasi nemithombo esemthethweni. Sisusile imithamo, izikhathi, imikhawulo, izibalo nezinombolo zocingo ezingakabi namthombo. Umbhalo osele ungase ube namaphutha. Buza umhlengikazi noma udokotela ngokwelashwa kwakho.',
};

/**
 * Topics where the 2026-12-26 audit found about half the checked claims contradicted by the
 * official source, many with no figure in them. On these pages none of the old medical text
 * is published. The reader gets only the sourced facts from medical-sources.json.
 */
const AUDITED = new Set(sources.claims.flatMap((c) => c.pages).filter((p) => /^(guides|services)\//.test(p)));
/** Listing pages (home, provinces, services) keep their own text and show their facts at [data-facts-here]. */
const TRANSLATED = { xh: 'Iinyaniso ziguqulelwe zisuka esiNgesini ngekhompyutha: <a href="{en}">isiNgesi sesona siqinisekisiweyo</a>.', zu: 'Amaqiniso ahunyushwe esuselwa esiNgisini ngekhompyutha: <a href="{en}">isiNgisi yiso esihloliwe</a>.' };
const FACTS = {
  en: { urgent: 'Get help now', facts: 'What the official guidelines say', source: 'Source', checked: 'checked', notice: 'Every medical fact on this page has an official source, linked beside it. We removed the older text because we had not checked it, so this page does not cover everything. Ask a nurse or doctor about your own care.', desc: 'Facts from official South African health guidelines, each with its source, and facilities by province.' },
  xh: { urgent: 'Fumana uncedo ngoku', facts: 'Okuthethwa zizikhokelo ezisemthethweni', source: 'Umthombo', checked: 'ijongwe', notice: 'Yonke inyaniso yonyango kweli phepha inomthombo osemthethweni, odityaniswe ecaleni kwayo. Siwususile umbhalo omdala kuba besingawuqinisekisanga, ngoko eli phepha aliquki yonke into. Iinyaniso ziguqulelwe zisuka esiNgesini ngekhompyutha: <a href="{en}">isiNgesi sesona siqinisekisiweyo</a>. Buza umongikazi okanye ugqirha ngonyango lwakho.', desc: 'Iinyaniso ezivela kwizikhokelo zempilo ezisemthethweni zaseMzantsi Afrika, nganye inomthombo wayo, namaziko ngephondo.' },
  zu: { urgent: 'Thola usizo manje', facts: 'Okushiwo yimihlahlandlela esemthethweni', source: 'Umthombo', checked: 'kuhlolwe', notice: 'Lonke iqiniso lezokwelapha kuleli khasi linomthombo osemthethweni, oxhunywe eceleni kwalo. Siwususile umbhalo omdala ngoba besingawuqinisekisanga, ngakho leli khasi alihlanganisi konke. Amaqiniso ahunyushwe esuselwa esiNgisini ngekhompyutha: <a href="{en}">isiNgisi yiso esihloliwe</a>. Buza umhlengikazi noma udokotela ngokwelashwa kwakho.', desc: 'Amaqiniso avela emihlahlandleleni yezempilo esemthethweni yaseNingizimu Afrika, ngalinye linomthombo walo, nezikhungo ngesifundazwe.' },
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function sourcedFacts(slug, lang) {
  const t = FACTS[lang];
  const list = (urgent) => {
    const claims = sources.claims.filter((c) => c.pages.includes(slug) && c.urgent === urgent);
    if (!claims.length) return '';
    const look = urgent ? 'border:2px solid #b02a37;background:#fdf3f4;' : 'border:1px solid var(--border);';
    return `<section data-sourced-facts style="${look}border-radius:var(--radius);padding:20px;margin-bottom:24px;max-width:720px;"><h2 style="font-size:1.2rem;margin-bottom:12px;">${urgent ? t.urgent : t.facts}</h2><ul style="padding-left:20px;display:grid;gap:12px;">${claims.map((c) => `<li style="font-size:0.95rem;line-height:1.6;">${esc(c[lang])} <a href="${esc(c.url)}" rel="noopener" lang="en" style="font-size:0.8rem;">${t.source}: ${esc(c.publisher)}, ${esc(c.document)}</a> <small>(${t.checked} ${c.checked})</small></li>`).join('')}</ul></section>`;
  };
  return list(true) + list(false);
}

export function gatePage(html, lang, page = '') {
  const $ = load(html);
  const hidden = new Set();
  const hide = (t) => hidden.add(t);
  const own = (el) => $(el).closest(OWN).length > 0;
  const empty = (el) => !/[\p{L}\p{N}]{2}/u.test($(el).text()) && $(el).find('img,svg,input,button').length === 0;

  // Source lists named documents nobody had checked the page against.
  $('main').find('p,div,section').each((_, el) => {
    if ($(el).children('p,div,ul').length === 0 && /^\s*(Sources|Imithombo):/.test($(el).text())) { hide(plain($(el).html())); $(el).remove(); }
  });

  const prune = (el) => {
    const row = $(el).is('td,th') ? $(el).closest('tr') : $(el).is('summary') ? $(el).closest('details') : $(el);
    let up = row.parent();
    row.remove();
    while (up.length && !up.is('main,body') && empty(up)) { const next = up.parent(); up.remove(); up = next; }
    if (up.is('details') && up.children().not('summary').length === 0) up.remove();
  };

  // A dialled number standing on its own takes its row with it.
  $('main a[href^="tel:"]').each((_, el) => {
    if (own(el) || !unsourced($(el).text())) return;
    const box = $(el).parent();
    if (box.is('p,li,td') || box.find(BLOCK).length === 0) return;
    hide(plain(box.html()));
    prune(box);
  });

  $('main').find(BLOCK).each((_, el) => {
    if (!$.contains($.root()[0], el) || own(el) || $(el).find(BLOCK).length > 0) return;
    const was = $(el).html();
    const now = gateText(was, hide);
    if (now === was) return;
    if (plain(now) !== '') { $(el).html(now); return; }
    // A tile that held only a number goes with its label.
    const tile = $(el).parent();
    prune(/^[\d\s+-]+$/.test(plain(was)) && plain(was).length > 2 && !$(el).is('td,li') && tile.is('div') ? tile : el);
  });
  // Text beside block children (a bare string in a card).
  $('main').find(BLOCK).each((_, el) => {
    if (own(el) || $(el).find(BLOCK).length === 0) return;
    $(el).contents().each((_, n) => {
      if (n.type === 'text' && /\d/.test(n.data)) n.data = gateText(n.data, hide);
      else if (n.type === 'tag' && !$(n).is(BLOCK) && !own(n) && $(n).find(BLOCK).length === 0 && /\d/.test($(n).text())) {
        const now = gateText($(n).html(), hide);
        if (plain(now) === '') $(n).remove(); else if (now !== $(n).html()) $(n).html(now);
      }
    });
  });
  // Headings and shells whose content went.
  for (let again = true; again;) {
    again = false;
    $('main').find('h2,h3,h4').each((_, h) => {
      if (own(h)) return;
      const next = $(h).next();
      if (next.length === 0 || (next.is('h2,h3') && Number(next[0].name[1]) <= Number(h.name[1]))) {
        if (next.length === 0 && $(h).prevAll().length > 0 && $(h).parent().is('div')) return;
        prune(h); again = true;
      }
    });
    $('main').find('details').each((_, d) => { if ($(d).children().length < 2) { $(d).remove(); again = true; } });
    $('main').find('table').each((_, t) => { if ($(t).find('td').length === 0) { prune(t); again = true; } });
  }

  const desc = $('meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]');
  desc.each((_, m) => {
    const was = $(m).attr('content') ?? '';
    $(m).attr('content', gateText(was, hide) || $('h1').first().text().trim());
  });
  $('script[type="application/ld+json"]').each((_, s) => {
    const was = $(s).text();
    const now = JSON.stringify(gateLd(JSON.parse(was), hide)).replace(/</g, '\\u003c');
    if (JSON.stringify(JSON.parse(was)) !== now) $(s).text(now);
  });

  const slug = page.replace(/^\/(?:xh|zu)(?=\/|$)/, '').replace(/^\/|\/$/g, '');
  // "lastReviewed" says a person reviewed the page. Nobody recorded that.
  $('script[type="application/ld+json"]').each((_, s) => {
    const was = JSON.parse($(s).text());
    const drop = AUDITED.has(slug) ? ['MedicalWebPage', 'FAQPage', 'HowTo'] : ['MedicalWebPage'];
    const now = [].concat(was).filter((x) => !drop.includes(x['@type'])).map((x) => (AUDITED.has(slug) && x['@type'] === 'Article' ? { ...x, description: FACTS[lang].desc } : x));
    if (now.length === 0) $(s).remove();
    else $(s).text(JSON.stringify(Array.isArray(was) ? now : now[0]).replace(/</g, '\\u003c'));
  });
  $('[data-facts-here]').each((_, el) => {
    const facts = sourcedFacts(slug, lang);
    const note = TRANSLATED[lang] ? `<p style="font-size:0.85rem;margin-bottom:12px;">${TRANSLATED[lang].replace('{en}', `/${slug}`)}</p>` : '';
    if (!facts) throw new Error(`no sourced facts for /${slug}`);
    $(el).replaceWith(note + facts);
  });
  if (AUDITED.has(slug)) {
    const h1 = $('main h1').first();
    h1.parent().children().each((_, el) => {
      const words = $(el).clone();
      words.find('a,h2,h3').remove();
      const links = $(el).find('a').length > 0 && plain(words.html() ?? '') === '';
      const finder = $(el).text().includes(OWN_START) && $(el).find('details').length === 0;
      if (!$(el).is('nav,h1,[data-services]') && !links && !finder) $(el).remove();
    });
    h1.after(`<p data-source-notice style="${NOTICE_STYLE}">${FACTS[lang].notice.replace('{en}', `/${slug}`)}</p>${sourcedFacts(slug, lang)}`);
    desc.attr('content', `${h1.text().trim()}. ${FACTS[lang].desc}`);
  } else if (hidden.size && $('main h1').length) {
    $('main h1').first().after(`<p data-source-notice style="${NOTICE_STYLE}">${NOTICE[lang]}</p>`);
  }
  return { html: $.html().replace(OWN_MARKS, ''), hidden: [...hidden].map((h) => h.replace(OWN_MARKS, '')) };
}

const PROSE = new Set(['text', 'description', 'name', 'headline', 'abstract']);
function gateLd(v, hide, key = '') {
  if (typeof v === 'string') return PROSE.has(key) ? gateText(v, hide) : v;
  if (Array.isArray(v)) {
    const list = v.map((x) => gateLd(x, hide, key)).filter((x) => {
      if (!x || typeof x !== 'object') return true;
      if (x['@type'] === 'Question') return x.name && x.acceptedAnswer?.text;
      if (x['@type'] === 'HowToStep') return x.name && x.text !== '';
      return true;
    });
    if (list[0]?.['@type'] === 'HowToStep') list.forEach((x, i) => { if ('position' in x) x.position = i + 1; });
    return list;
  }
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, gateLd(x, hide, k)]));
  return v;
}
