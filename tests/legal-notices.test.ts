/** Notices a reader must see before relying on a listing (TermsPage.astro, SourceNotice.astro). */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

const DIST = join(__dirname, '../dist');
const pages = readdirSync(DIST, { recursive: true, encoding: 'utf-8' }).filter((f) => f.endsWith('index.html'));
const read = (f: string) => readFileSync(join(DIST, f), 'utf-8');

describe('legal notices', () => {
  it('shows "could be wrong" above the content on every page', () => {
    expect(pages.length).toBeGreaterThan(3000);
    const bad = pages.filter((f) => { const h = read(f); const i = h.indexOf('data-source-notice'); return i < 0 || i > h.indexOf('<main'); });
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it('sends facility readers to that facility\'s own source record', () => {
    const facility = pages.filter((f) => /^(xh\/|zu\/)?clinics\/[^/]+\/(?!register\/)[^/]+\/index\.html$/.test(f));
    expect(facility.length).toBeGreaterThan(2500);
    expect(facility.filter((f) => { const h = read(f); return !h.includes('href="#source"') || !h.includes('id="source"'); }).slice(0, 5)).toEqual([]);
  });
  it('has terms that admit our changes and do not exclude gross negligence', () => {
    for (const l of ['', 'xh/', 'zu/']) {
      const h = read(`${l}terms/index.html`);
      expect(h).toMatch(/gross negligence/);
      expect(h).toMatch(/Consumer Protection Act/);
      expect(h).toMatch(/Open Database License/);
      expect((h.match(/<section/g) ?? []).length).toBe(9);
    }
    expect(read('terms/index.html')).toMatch(/carries no advertising and is not run for profit/);
    expect(read('terms/index.html')).toMatch(/The exceptions are: we corrected a few records/);
  });
});
