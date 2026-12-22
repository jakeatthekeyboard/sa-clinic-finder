/**
 * service-basis.ts — is a private facility's public-programme service listing a
 * RECORD or the import's public-clinic DEFAULT? (#2100)
 *
 * The OSM import set ARV, TB, HIV-testing, family-planning and immunisation flags
 * from facility TYPE ("public clinics in SA generally offer these baseline
 * services"), before `operator_type` was known, so private pharmacies, day hospitals
 * and GP practices listed them beside public clinics where they are free. The split
 * is DERIVED by tools/service-basis.py from the newest Overpass capture; its --check
 * mode runs in the pre-push hook.
 *
 * NOTHING HERE CHANGES A FLAG. An inferred flag on a private record is withheld from
 * rendering, not denied: we do not know the facility lacks the service, only that we
 * have no record of it. Public and unknown-operator records are untouched.
 */
import basis from './service-basis.json';

const WITHHELD: Record<string, Set<string>> = Object.fromEntries(
  Object.entries(basis.withheld_private as Record<string, string[]>)
    .map(([k, v]) => [k, new Set(v)]),
);

/** True when this facility's listing of `serviceKey` must not render (#2100). */
export function serviceWithheld(slug: string, serviceKey: string): boolean {
  return WITHHELD[serviceKey]?.has(slug) ?? false;
}

/**
 * A copy of `services` with every withheld flag set false. Use this wherever a page
 * enumerates a record's services (chips, search index, editorial tips) so they agree
 * with `providesService` and the listings. Never written back to facilities.json.
 */
export function visibleServices<T extends Record<string, boolean>>(f: { slug: string; services: T }): T {
  const out = { ...f.services };
  for (const k of Object.keys(out)) if (out[k] && serviceWithheld(f.slug, k)) (out as Record<string, boolean>)[k] = false;
  return out;
}
