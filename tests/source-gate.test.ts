/** The gate that keeps unsourced medical figures and phone numbers off the site (CLAUDE.md). */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { unsourced, gateText, gateData, withoutBackground } from '../src/lib/source-gate.mjs';
import { gatePage } from '../src/lib/source-gate-page.mjs';
import { own } from '../src/lib/own.mjs';
import sources from '../src/data/medical-sources.json';

describe('source gate', () => {
  it('catches doses, times, ages, limits, statistics and unknown numbers', () => {
    for (const t of ['Take 20mg daily.', 'Go within 24 hours.', 'Children under 5 are free.', 'It cures 85% of cases.',
      'Wait 2-4 hours.', 'Results in 15 minutes.', 'Call 0999 123 456.', 'Fowuna kwiiyure ezingama-24.', 'Shesha phakathi kwamahora angu-24.', 'One in three people have it.']) {
      expect(unsourced(t), t).toBe(true);
    }
  });
  it('leaves names, labels and our own counts alone', () => {
    for (const t of ['Section 27 of the Constitution', 'National Health Act 61 of 2003', 'Your CD4 count', '24-hour emergency',
      'Step 2: Go to the right facility', `${own(80)} facilities`, 'Iziphuthumayo zamahora angu-24']) {
      expect(unsourced(t), t).toBe(false);
    }
  });
  it('gives every listing page sourced facts', () => {
    const pages = new Set(sources.claims.flatMap((c) => c.pages));
    for (const p of ['', 'clinics', 'services', ...['eastern-cape', 'free-state', 'gauteng', 'kwazulu-natal', 'limpopo',
      'mpumalanga', 'north-west', 'northern-cape', 'western-cape'].map((x) => `clinics/${x}`)]) expect(pages.has(p), p).toBe(true);
  });
  it('removes the sentence, and cuts a bracketed figure without losing the sentence', () => {
    expect(gateText('Treatment is free. It takes 6 months. Ask the nurse.')).toBe('Treatment is free. Ask the nurse.');
    expect(gateText('Go early (before 07:00) if you can.')).toBe('Go early if you can.');
  });
  it('drops emptied list entries and the background essays', () => {
    expect(gateData(['Bring water.', 'Wait 4 hours.'])).toEqual(['Bring water.']);
    expect(withoutBackground({ intro: 'a', deepDive: [], keyFact: 'b' })).toEqual({ intro: 'a' });
  });
  it('cleans the description and structured data too, and tells the reader', () => {
    const { html } = gatePage('<html><head><meta name="description" content="Cured in 6 months. Free care."><script type="application/ld+json">{"@type":"HowTo","step":[{"@type":"HowToStep","position":1,"name":"Wait","text":"Wait 3 hours."},{"@type":"HowToStep","position":2,"name":"Ask","text":"Ask the nurse."}]}</script></head><body><main><h1>TB</h1><table><tr><td>Dose</td><td>20 mg</td></tr></table><p>Takes 6 months.</p></main></body></html>', 'en');
    expect(html).not.toMatch(/6 months|3 hours|20 mg/);
    expect(html).toContain('"position":1,"name":"Ask"');
    expect(html).toContain('data-source-notice');
  });
});

/** Written out, so removing a page's last claim fails here instead of republishing its old text. */
const AUDITED = [
  'guides/ccmdd-chronic-meds-pickup', 'guides/child-immunisation-schedule', 'guides/chronic-medication-management',
  'guides/dental-care-public-clinics', 'guides/family-planning-contraception', 'guides/find-nearest-clinic',
  'guides/free-maternity-care', 'guides/hiv-testing-guide', 'guides/hospital-referral-system',
  'guides/how-to-get-arvs', 'guides/medical-emergency-guide', 'guides/mental-health-services',
  'guides/tb-treatment-what-to-expect', 'services/arvs', 'services/child-health',
  'services/chronic-medication', 'services/dental', 'services/emergency', 'services/family-planning',
  'services/hiv-testing', 'services/immunisation', 'services/maternity', 'services/mental-health', 'services/tb',
];
const facts = (s: string) => (s.match(/<section data-sourced-facts/g) || []).length;

describe('built pages', () => {
  it('the audited page list matches medical-sources.json', () => {
    expect([...new Set(sources.claims.flatMap((c) => c.pages))].filter((p) => /^(guides|services)\//.test(p)).sort()).toEqual(AUDITED);
  });
  it('every guide says what has and has not been checked', () => {
    for (const dir of ['', 'xh/', 'zu/']) {
      for (const g of readdirSync(`dist/${dir}guides`)) {
        const f = `dist/${dir}guides/${g}/index.html`;
        if (existsSync(f)) expect(readFileSync(f, 'utf8'), f).toContain('data-source-notice');
      }
    }
  });
  it('audited pages show every sourced fact and none of the old text or schema', () => {
    for (const lang of ['en', 'xh', 'zu'] as const) {
      for (const page of AUDITED) {
        const html = readFileSync(`dist/${lang === 'en' ? '' : lang + '/'}${page}/index.html`, 'utf8');
        expect(facts(html), page).toBeGreaterThan(0);
        for (const c of sources.claims.filter((x) => x.pages.includes(page))) expect(html.replace(/&apos;|&#39;/g, "'"), page).toContain(c[lang].replace(/</g, '&lt;'));
        expect(html, page).not.toMatch(/FAQPage|HowToStep|<details/);
      }
    }
  });
  it('contradicted claims stay off the site', () => {
    const wrong = [/one pill per day, not four/, /if both are reactive/, /bedtime dose/, /0800 055 555/, /after using EpiPen/, /maternity ward \(not a clinic\)/, /lastReviewed/, /works without airtime/];
    for (const page of [...AUDITED, 'guides/dental-care-public-clinics', 'services/mental-health', 'clinics/gauteng', 'clinics']) {
      const html = readFileSync(`dist/${page}/index.html`, 'utf8');
      for (const w of wrong) expect(html, `${page} ${w}`).not.toMatch(w);
    }
  });
});
