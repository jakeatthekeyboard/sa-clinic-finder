/**
 * search.ts — matching and the Department of Health list index for the search pages.
 * Pure functions, shared by the browser script (components/SearchClient.astro), the
 * index files (pages/search-data/[province].json.ts) and tests/search.test.ts.
 */

/** "Uni-Kem", "uni kem" and "UNIKEM" all become "unikem". */
export function norm(text: string): string {
  return (text || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Facility text comes from outside sources and is written into the page as HTML. */
export function esc(text: string): string {
  return String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Letters or digits a reader must type before the Department list is downloaded. */
export const MIN_QUERY = 3;

/** One result, from either source. Department results have no services: none are recorded. */
export interface Item {
  n: string; p: string; t: string; s: string[]; i: string[]; u: string; h: boolean;
  lt: number | null; lg: number | null; c: string; st: string; sb: string;
  /** Set only on Department of Health list results. */
  dept?: { owner: string; notCare: boolean };
}

export type Row = [name: string, uid: string, type: number, owner: number, area: number,
  address: string, lat: number | null, lng: number | null, notCare: 0 | 1];
export interface DeptIndex { types: string[]; owners: string[]; areas: string[]; rows: Row[] }

interface Source {
  uid: string; name: string; type: string; ownership: string; municipality: string;
  district: string; address: string; lat: number | null; lng: number | null;
}

const round = (x: number | null) => (x === null ? null : Math.round(x * 1000) / 1000);

export function encodeDept(list: Source[], notCare: (f: Source) => boolean): DeptIndex {
  const types: string[] = [], owners: string[] = [], areas: string[] = [];
  const at = (a: string[], v: string) => (a.includes(v) ? a.indexOf(v) : a.push(v) - 1);
  const rows = list.map((f): Row => [f.name, f.uid.toLowerCase(), at(types, f.type), at(owners, f.ownership),
    at(areas, f.municipality || f.district), f.address, round(f.lat), round(f.lng), notCare(f) ? 1 : 0]);
  return { types, owners, areas, rows };
}

/** `prefix` is '', '/xh' or '/zu'. The page address is rebuilt from name + uid to keep the download small. */
export function decodeDept(d: DeptIndex, province: string, prefix: string): Item[] {
  const base = `${prefix}/clinics/${province.toLowerCase().replace(/\s+/g, '-')}/register/`;
  return d.rows.map(([n, uid, t, o, a, address, lt, lg, nc]) => ({
    n, p: province, t: d.types[t], s: [], i: [], h: false, lt, lg, c: '', sb: '',
    u: base + `${n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${uid}`,
    st: address || d.areas[a],
    dept: { owner: d.owners[o], notCare: nc === 1 },
  }));
}

/**
 * Items whose name, city or street contains the query (all items if it is empty). Name
 * matches come first, and places that are not clinics or hospitals come last.
 */
export function search(items: Item[], query: string): Item[] {
  const q = norm(query);
  const byName: Item[] = [], byPlace: Item[] = [], notCare: Item[] = [];
  for (const f of items) {
    const inName = !q || norm(f.n).includes(q);
    if (!inName && !norm(f.c).includes(q) && !norm(f.st).includes(q)) continue;
    (f.dept?.notCare ? notCare : inName ? byName : byPlace).push(f);
  }
  return [...byName, ...byPlace, ...notCare];
}

export function km(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Provinces around a point: those of the 40 nearest facilities in our main directory.
 * Used so "Near me" downloads one or two provinces of the Department list, not nine.
 */
export function provincesNear(items: Item[], lat: number, lng: number): string[] {
  const near = items.filter((f) => f.lt && f.lg)
    .map((f) => ({ p: f.p, d: km(lat, lng, f.lt!, f.lg!) }))
    .sort((a, b) => a.d - b.d).slice(0, 40);
  return [...new Set(near.map((f) => f.p))];
}
