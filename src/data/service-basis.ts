/**
 * service-basis.ts: does a service claim, or a "public" label, have a source?
 *
 * Reads service-basis.json, which tools/service-basis.py derives from each facility's own
 * OpenStreetMap record and the Department of Health register. See the hard rule in
 * CLAUDE.md. Pages must use these helpers and never read `facility.services` directly:
 * most of those flags are defaults the first import gave every clinic or hospital.
 */
import basis from './service-basis.json';

type Bucket = Record<string, string[]>;
const index = (b: Bucket): Record<string, Set<string>> =>
  Object.fromEntries(Object.entries(b).map(([k, v]) => [k, new Set(v)]));

const RECORDED = index(basis.recorded as Bucket);
const INFERRED = index(basis.inferred as Bucket);
const PUBLIC = new Set(basis.status.public);
const PRIVATE = new Set(basis.status.private);

type WithServices = { slug: string; services: Record<string, boolean> };

/** The facility's own OpenStreetMap record names this service. */
export function serviceRecorded(f: WithServices, key: string): boolean {
  return Boolean(f.services[key]) && Boolean(RECORDED[key]?.has(f.slug));
}

/** No record, but the facility is known to be public. Show only as NOT CONFIRMED. */
export function serviceUnconfirmed(f: WithServices, key: string): boolean {
  return Boolean(f.services[key]) && Boolean(INFERRED[key]?.has(f.slug));
}

export function recordedServices(f: WithServices): string[] {
  return Object.keys(f.services).filter(k => serviceRecorded(f, k));
}

export function unconfirmedServices(f: WithServices): string[] {
  return Object.keys(f.services).filter(k => serviceUnconfirmed(f, k));
}

/** Public or private only where a source says so. */
export function publicStatus(slug: string): 'public' | 'private' | 'unknown' {
  return PUBLIC.has(slug) ? 'public' : PRIVATE.has(slug) ? 'private' : 'unknown';
}
