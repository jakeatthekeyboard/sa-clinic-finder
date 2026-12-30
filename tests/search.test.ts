import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { decodeDept, encodeDept, esc, norm, provincesNear, search, type Item } from '../src/lib/search';

/**
 * Until 2026-12-30 the search pages covered only our main directory, so the ~14,000
 * facilities on the Department of Health list could not be found ("uni-kem": 0 results).
 */
const root = join(__dirname, '..');
const all = JSON.parse(readFileSync(join(root, 'src/data/register-facilities.json'), 'utf-8')).facilities;
const slugOf = (p: string) => p.toLowerCase().replace(/\s+/g, '-');
const provinces: string[] = [...new Set<string>(all.map((f: any) => f.province))];
const built = (p: string) => JSON.parse(readFileSync(join(root, distDir(), 'search-data', `${slugOf(p)}.json`), 'utf-8'));
function distDir() {
  return existsSync(join(root, 'dist/client/search-data')) ? 'dist/client' : 'dist';
}

describe('matching', () => {
  it('ignores hyphens, spaces, case and accents', () => {
    for (const t of ['Uni-Kem', 'uni kem', 'UNIKEM', 'Üni-Kem']) expect(norm(t)).toBe('unikem');
  });
  it('escapes facility text', () => {
    expect(esc(`<img src="x"> & 'y'`)).not.toMatch(/[<>"']/);
  });
  it('lists name matches first and non-care places last', () => {
    const f = (n: string, st: string, notCare = false) => ({ n, st, c: '', dept: { owner: '', notCare } }) as Item;
    const out = search([f('Athlone Office', '', true), f('X', 'Athlone Rd'), f('Athlone Clinic', '')], 'athlone');
    expect(out.map((x) => x.n)).toEqual(['Athlone Clinic', 'X', 'Athlone Office']);
  });
});

describe('Near me', () => {
  const main = JSON.parse(readFileSync(join(root, 'src/data/facilities.json'), 'utf-8'));
  const items = (Array.isArray(main) ? main : main.facilities)
    .map((f: any) => ({ p: f.province, lt: f.coordinates.lat, lg: f.coordinates.lng })) as Item[];
  it('loads the province the reader is in, and not the whole country', () => {
    // Sampled across the whole Department list: the province of a real facility must be loaded.
    const sample = all.filter((f: any, i: number) => f.lat !== null && i % 25 === 0);
    const missed = sample.filter((f: any) => !provincesNear(items, f.lat, f.lng).includes(f.province));
    expect(missed.map((f: any) => `${f.name}, ${f.province}`)).toEqual([]);
    expect(provincesNear(items, -33.968, 18.531)).toEqual(['Western Cape']);
  });
});

describe('Department of Health list in search', () => {
  it('the built files hold every facility and rebuild every page address', () => {
    const got = provinces.flatMap((p) => decodeDept(built(p), p, '').map((i) => i.u)).sort();
    const want = all.map((f: any) => `/clinics/${slugOf(f.province)}/register/${f.slug}`).sort();
    expect(got).toEqual(want);
  });
  it('finds Uni-Kem Pharmacy however it is typed', () => {
    const wc = decodeDept(built('Western Cape'), 'Western Cape', '/zu');
    for (const q of ['uni-kem', 'unikem', 'Uni Kem', 'uni-kem pharmacy'])
      expect(search(wc, q).map((i) => i.u), q).toContain('/zu/clinics/western-cape/register/uni-kem-pharmacy-kmyd1ro5xbp');
  });
  it('never gives a Department facility a service', () => {
    const items = decodeDept(encodeDept(all.slice(0, 50), () => false), 'Gauteng', '');
    expect(items.every((i) => i.s.length === 0 && i.i.length === 0 && i.h === false)).toBe(true);
  });
  it('all three search pages carry the search script', () => {
    for (const l of ['', 'xh/', 'zu/']) {
      const file = [`${l}search/index.html`, `${l}search.html`].map((f) => join(root, distDir(), f)).find(existsSync);
      expect(file, l).toBeTruthy();
      expect(readFileSync(file!, 'utf-8')).toContain('id="search-config"');
    }
  });
});
