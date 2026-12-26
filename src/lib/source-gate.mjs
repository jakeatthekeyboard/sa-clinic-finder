/**
 * source-gate: an article figure or phone number is published only if it has a source.
 *
 * The rule is in CLAUDE.md. Garth approved this gate on 2026-12-26, when about 1,000
 * article sentences with doses, times, limits and statistics had no recorded source, and
 * the emergency guide listed another organisation's number as an ambulance service.
 *
 * The page source still holds the old text, so that it can be audited. This module takes
 * every unsourced sentence out of the HTML before it is published. To publish one, add it
 * to src/data/medical-sources.json with the page that states it.
 */
import { OWN_NUMBER } from './own.mjs';
import sources from '../data/medical-sources.json' with { type: 'json' };

const digits = (s) => s.replace(/\D/g, '').replace(/^27(?=\d{9}$)/, '0');
const NUMBERS = new Set(sources.numbers.map((n) => digits(n.number)));

export const plain = (html) => html
  .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&#39;|&rsquo;|’/g, "'")
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/\s+/g, ' ').trim();
const SENTENCES = new Set(sources.claims.flatMap((c) => [c.en, c.xh, c.zu]).filter(Boolean).map(plain));

const PHONE = /(?<![\d,.])(?:\+27[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{4}|0\d{2}[\s-]?\d{3}[\s-]?\d{4}|0\d{3}[\s-]\d{3}[\s-]\d{3}|08[24][\s-]?(?:911|124)|10177|10111|112|116|31393|32312)(?![\d,]|\.\d)/g;

/** Numerals that are names or labels, not claims about care. */
const LABELS = [
  /\b(?:Act|Bill|uMthetho|Mthetho)\s*(?:No\.?\s*)?\d+[^.;]{0,12}?(?:19|20)\d\d/gi,
  /\b(?:Act|Bill)\b[^.;]{0,6}\((?:19|20)\d\d\)|\bUMthetho\b[^.;(]{0,60}\((?:19|20)\d\d\)/gi,
  /\b(?:Section|Chapter|\w*Candelo|\w*Sigaba|esigabeni)\s*\d+(?:\(\d+\))*/gi,
  /\b(?:CD4|COVID-19|HbA1c|PHQ-9|GAD-7|SECTION27|ER24|H0|G6PD)\b/g,
  /\b24[-\s](?:hour|h)\b|(?<!\()\b24h\b|\b24\/7\b|\b24 hours a day\b|\b(?:open|operates?|staffed) 24 hours\b|^24 hours$/gi,
  /(?<![\w(])(?:iiyure|yeeyure|zeeyure|leeyure|weeyure) ezingama-24|(?<![\w(]|phakathi )\w?\w?amahora (?:angu|angama)-24/gi,
  /^(?:Step|Inyathelo|Isinyathelo|Isigaba)\s*(?:le-|lesi-|lo-)?\d+\s*:/i,
  /^\d{1,2}\.?$/,
  /^\d{1,2}\.\s/,
  /\b(?:all )?9 (?:South African )?provinces\b|ph?ondo ali-9\b|izifundazwe ezingu-9\b/gi,
];

/** Statistics written in words: "one in three". */
const SPELLED = /\bone in (?:two|three|four|five|six|seven|eight|nine|ten)\b|\b(?:n?omnye|omunye|oyedwa) kwaba(?:thathu|yi-|li-)/i;
const stated = (s) => /\d/.test(s) || SPELLED.test(s);

/** Does this text state a figure or phone number that has no source? */
export function unsourced(html) {
  let t = plain(html).replace(OWN_NUMBER, ' ');
  if (SENTENCES.has(t)) return false;
  if (SPELLED.test(t)) return true;
  if (!/\d/.test(t)) return false;
  let badPhone = false;
  t = t.replace(PHONE, (m) => { if (!NUMBERS.has(digits(m))) badPhone = true; return ' '; });
  if (badPhone) return true;
  for (const r of LABELS) t = t.replace(r, ' ');
  return /\d/.test(t);
}

const OPENERS = /<(?!\/|br\b)[a-z]/gi;
const CLOSERS = /<\/[a-z]/gi;
const count = (s, r) => (s.match(r) || []).length;

export function sentences(html) {
  const out = [];
  let from = 0;
  const end = /[.!?](?:<\/\w+>|["”’')])*(?:\s+|&nbsp;)(?=(?:<[^>]+>|["“(‘'])*[A-Z0-9$(])/g;
  for (const m of html.matchAll(end)) {
    const to = m.index + m[0].length;
    const left = html.slice(from, to);
    if (/(?:\b(?:Dr|Mr|Mrs|e\.g|i\.e|vs|No|St|Prof)|\b[A-Z]|^\s*\d{1,2})\.(?:<\/\w+>)*\s*$/.test(left)) continue;
    if (count(left, OPENERS) !== count(left, CLOSERS)) continue;
    out.push(left);
    from = to;
  }
  out.push(html.slice(from));
  return out;
}

/**
 * Text with every unsourced sentence removed. A figure that sits only in brackets is cut
 * out with its brackets, so the sentence around it survives. `onHide` hears what went.
 */
export function gateText(html, onHide = () => {}) {
  if (!stated(html) || !unsourced(html) && sentences(html).length === 1) return html;
  const kept = [];
  for (const s of sentences(html)) {
    if (!unsourced(s)) { kept.push(s); continue; }
    onHide(plain(s));
    const cut = s.replace(/\s*\((?:[^()<>]|&[a-z]+;)*\)/g, (b) => (unsourced(b) ? '' : b));
    if (cut !== s && !unsourced(cut) && plain(cut).split(' ').length > 1) kept.push(cut);
  }
  return kept.join('').trimEnd();
}

/** The same for a data object: emptied entries are dropped from their list. */
export function gateData(value) {
  if (typeof value === 'string') return gateText(value);
  if (Array.isArray(value)) {
    return value.map((v) => [v, gateData(v)]).filter(([was, now]) => !lost(was, now)).map(([, now]) => now);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, gateData(v)]));
  }
  return value;
}
const lost = (was, now) => typeof was === 'string'
  ? was !== '' && plain(now) === ''
  : was && typeof was === 'object' && Object.keys(was).some((k) => typeof was[k] === 'string' && lost(was[k], now[k]));

/**
 * Background essays about the health system. None of it had a source, and with the
 * figures out it no longer reads as whole paragraphs, so it is not published at all.
 * The text stays in the data files for the source audit.
 */
const BACKGROUND = ['keyFact', 'realityCheck', 'deepDive', 'districtHighlights'];
export const withoutBackground = (editorial) => editorial
  && Object.fromEntries(Object.entries(editorial).filter(([k]) => !BACKGROUND.includes(k)));
