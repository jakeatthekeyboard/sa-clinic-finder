import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Pages that are rendered ON REQUEST and so never appear in dist/: the Department of
 * Health register facility pages (src/data/register-facilities.ts), in all three
 * locales. Derived from the same data file the route reads, so a link to a facility
 * that is not in it is still reported as broken.
 */
const data = JSON.parse(readFileSync(join(__dirname, '../src/data/register-facilities.json'), 'utf-8'));
const slugOf = (p: string) => p.toLowerCase().replace(/\s+/g, '-');

export const ON_DEMAND_PATHS: Set<string> = new Set(
  data.facilities.flatMap((f: any) => {
    const base = `/clinics/${slugOf(f.province)}/register/${f.slug}`;
    return [base, `/xh${base}`, `/zu${base}`];
  })
);
