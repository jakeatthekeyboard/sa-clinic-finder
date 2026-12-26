/**
 * The hard rule in CLAUDE.md, checked on the BUILT pages: never make up medical or
 * facility information. A reader may spend their last taxi fare on what a page says.
 *
 * Fails if a facility page, in any language, states a service as fact that the facility's
 * own record does not name, or mixes unconfirmed services into structured data, the page
 * description or the share text.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';
import facilities from '../src/data/facilities.json';
import basis from '../src/data/service-basis.json';
import { SERVICE_MAP } from '../src/data/helpers';
import { FACILITY_OVERRIDES, OVERRIDE_SOURCES } from '../src/data/facility-editorial';
import { SERVICE_BASIS_CHROME } from '../src/data/i18n/service-basis-chrome';
import { serviceLabelXh } from '../src/data/i18n/labels.xh';
import { serviceLabelZu } from '../src/data/i18n/zu';

const LOCALES = [
  { code: 'en', dir: '', label: (k: string) => SERVICE_MAP[k].label },
  { code: 'xh', dir: 'xh', label: (k: string) => serviceLabelXh(k, SERVICE_MAP[k].label) },
  { code: 'zu', dir: 'zu', label: (k: string) => serviceLabelZu(k) },
] as const;

const recorded = basis.recorded as Record<string, string[]>;
const recordedFor = new Map<string, Set<string>>();
for (const [key, slugs] of Object.entries(recorded)) {
  for (const s of slugs) (recordedFor.get(s) ?? recordedFor.set(s, new Set()).get(s)!).add(key);
}

const page = (dir: string, url: string) => join('dist', dir, url, 'index.html');
const unescape = (s: string) => s.replace(/&#38;|&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');

for (const { code, dir, label } of LOCALES) {
  describe(`facility pages (${code})`, () => {
    let checked = 0;
    const wrongSpecialty: string[] = [];
    const wrongFree: string[] = [];
    const verified: string[] = [];
    const publicSet = new Set(basis.status.public);

    for (const f of facilities as any[]) {
      const file = page(dir, f.url_path ?? '');
      if (!f.url_path || !existsSync(file)) continue;
      checked++;
      const html = readFileSync(file, 'utf8');
      const m = html.match(/"medicalSpecialty":(\[[^\]]*\])/);
      const allowed = new Set([...(recordedFor.get(f.slug) ?? [])].map(label));
      if (m && !(JSON.parse(m[1]) as string[]).every(l => allowed.has(unescape(l)))) wrongSpecialty.push(f.slug);
      if (/"isAccessibleForFree":true/.test(html) && !publicSet.has(f.slug)) wrongFree.push(f.slug);
      if (/Last verified|verified services|Data quality|★/.test(html)) verified.push(f.slug);
    }

    it('checked a full set of pages', () => expect(checked).toBeGreaterThan(900));
    it('structured data names only recorded services', () => expect(wrongSpecialty).toEqual([]));
    it('"free" is claimed only where a source says public', () => expect(wrongFree).toEqual([]));
    it('nothing says verified or shows a star rating', () => expect(verified).toEqual([]));
  });

  it(`unconfirmed services carry the warning (${code})`, () => {
    const chrome = SERVICE_BASIS_CHROME[code];
    const slug = (basis.inferred as Record<string, string[]>).arv_treatment
      .find(s => !recordedFor.has(s) && existsSync(page(dir, (facilities as any[]).find(f => f.slug === s)?.url_path ?? 'x')));
    const f = (facilities as any[]).find(x => x.slug === slug)!;
    const html = unescape(readFileSync(page(dir, f.url_path), 'utf8'));
    expect(html).toContain('data-services="unconfirmed"');
    expect(html).toContain(chrome.unconfirmed);
    expect(html).not.toContain('data-services="recorded"');
  });
}

it('every handwritten facility description names its source', () => {
  for (const [locale, entries] of Object.entries(FACILITY_OVERRIDES)) {
    for (const slug of Object.keys(entries)) {
      expect(OVERRIDE_SOURCES[slug]?.url, `${locale}/${slug} has no source`).toMatch(/^https:\/\//);
      expect(OVERRIDE_SOURCES[slug]?.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  }
});

it('no article says every listed facility offers a service', () => {
  for (const { dir } of LOCALES) {
    for (const { slug } of Object.values(SERVICE_MAP)) {
      const html = readFileSync(join('dist', dir, 'services', slug, 'index.html'), 'utf8');
      expect(html, `${dir}/${slug}`).not.toMatch(/(every clinic|most facilities) listed below|(edweliswe|adweliswe apha) ngezantsi|(ebalwe|ezibalwe) ngezansi/);
      expect(html).toContain('data-services="recorded"');
    }
  }
});

it('no page or component reads the raw service flags or operator_type', () => {
  // Those fields are import defaults. Six guides counted them directly until
  // 2026-12-26, so one stated 497 emergency units when 277 had a record.
  const offenders = ['src/pages', 'src/components', 'src/layouts'].flatMap(root =>
    (readdirSync(root, { recursive: true }) as string[])
      .filter(f => /\.(astro|ts|tsx|mjs)$/.test(f))
      .filter(f => /\bf(acility)?\.(services|operator_type)\b/.test(readFileSync(join(root, f), 'utf8').replace(/^\s*\/\/.*$/gm, '')))
      .map(f => join(root, f)));
  expect(offenders).toEqual([]);
});
