/** What a Department of Health list page may say (src/data/register-facilities.ts). */
import { describe, it, expect } from 'vitest';
import {
  registerFacilities, registerPhone, notCare, nearbyFor, registerPath, REGISTER_CHROME,
} from '../src/data/register-facilities';

describe('Department of Health list pages', () => {
  it('reads numbers the way the list writes them, and rejects unusable ones', () => {
    expect(registerPhone('0392570812/3')?.display).toBe('039 257 0812');
    expect(registerPhone('0475024952/0822007554')?.display).toBe('047 502 4952');
    expect(registerPhone('114779936')?.display).toBe('011 477 9936');
    for (const bad of ['', '0110000000', '03559201715', 'Tokologo Local Municipality']) expect(registerPhone(bad), bad).toBeNull();
  });
  it('has no map point outside South Africa, and no opening dates', () => {
    for (const f of registerFacilities) {
      if (f.lat !== null) expect(f.lat > -35 && f.lat < -22 && f.lng! > 16 && f.lng! < 33, f.name).toBe(true);
      if (f.map_withheld) expect(f.lat, f.name).toBeNull();
      expect('opened' in f, f.name).toBe(false);
    }
    expect(registerFacilities.find((f) => f.name === 'Hilton Pharmacy')?.map_withheld).toBe(true);
  });
  it('labels labs, offices and mortuaries, but not clinics or hospitals', () => {
    expect(notCare({ type: 'Laboratory', name: 'x' })).toBe(true);
    expect(notCare({ type: 'EHS LG Service', name: 'x' })).toBe(true);
    expect(notCare({ type: 'University', name: 'UFS Main Campus Clinic' })).toBe(false);
    const wrong = registerFacilities.filter((f) => notCare(f) && /Hospital|^Clinic|Community|Satellite/.test(f.type));
    expect(wrong.map((f) => f.name)).toEqual([]);
  });
  it('never suggests a non-care place nearby', () => {
    const other = new Set(registerFacilities.filter(notCare).map(registerPath));
    for (const f of registerFacilities.filter((_, i) => i % 700 === 0)) {
      expect(nearbyFor(f).filter((n) => other.has(n.href))).toEqual([]);
    }
  });
  it('has every string in every language, with no digits', () => {
    const keys = Object.keys(REGISTER_CHROME.en).sort();
    for (const l of ['en', 'xh', 'zu'] as const) {
      expect(Object.keys(REGISTER_CHROME[l]).sort()).toEqual(keys);
      for (const v of Object.values(REGISTER_CHROME[l])) if (typeof v === 'string') expect(v).not.toMatch(/\d/);
    }
  });
});
