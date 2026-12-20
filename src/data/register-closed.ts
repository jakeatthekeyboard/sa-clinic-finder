/**
 * register-closed.ts — facilities REMOVED from the site because the National Department
 * of Health facility list (dd.dhmis.org) shows their only matching record as CLOSED.
 *
 * Removed 2026-12-20 on Garth's instruction, from the 13 possible closures that
 * tools/govt-register-check.py reported on its first run. The match is by name and
 * location only, so a far match can be a different facility with the same name; the
 * distance is kept below so a later reviewer can reinstate one by deleting its entry
 * (and its redirects in vercel.json).
 *
 * The records stay in facilities.json (sourced data is never deleted); `helpers.ts`
 * drops them from `allFacilityRecords`, so no page, listing, count, search entry or
 * sitemap URL carries them. vercel.json redirects each old URL, in all three languages,
 * to its province's clinic list.
 */
export interface RegisterClosure {
  /** OU5uid of the CLOSED register record. */
  uid: string;
  registerName: string;
  closed: string;
}

export const REGISTER_CLOSED: Record<string, RegisterClosure> = {
  'park-pharmacy-gauteng': { uid: 'v9BB1MSY9Pu', registerName: "gp Park Pharmacy", closed: '2010-02-28' },
  'mopani-pharmacy-mbombela': { uid: 'IjGrPx3HzuY', registerName: "mp Mopani Pharmacy/Clinic", closed: '2017-03-31' },
  'siyathemba-clinic-balfour': { uid: 'kyXpqMXOY7m', registerName: "mp Siyathemba CHC", closed: '2024-03-31' },
  'dunstan-farrell-tb-hospital-kwazulu-natal': { uid: 'EeypR8Entei', registerName: "kz Dunstan Farrell TB Hospital", closed: '2018-03-31' },
  'fosa-tb-hospital-newlands-west-kwazulu-natal': { uid: 'TYLOm19LuIu', registerName: "kz FOSA TB Hospital", closed: '2015-07-31' },
  'siloah-lutheran-mission-tb-hospital-e-l-c-dlomo-dlomo-farm-louwsburg-vryheid': { uid: 'OMbmOL1ROTB', registerName: "kz Siloah Lutheran Mission Hospital", closed: '2020-01-31' },
  'thembalesizwe-clinic-xamdeboo': { uid: 'iR2JljgeXnV', registerName: "ec Thembalesizwe Clinic", closed: '2017-03-31' },
  'phalaborwa-health-centre-phalaborwa': { uid: 'MPRAGPDDuzp', registerName: "lp Phalaborwa CHC", closed: '2010-12-31' },
  'ocean-view-clinic-cape-town': { uid: 'r1sO9zgdGom', registerName: "wc Ocean View Clinic", closed: '2011-02-28' },
  'koster-gateway-clinic-koster': { uid: 'S3WjNgvZ4Xn', registerName: "nw Koster Gateway Clinic", closed: '2016-10-31' },
  'kgatelopele-wellness-centre-mahikeng': { uid: 'RvZqyjDt9RW', registerName: "nw NHN Kgatelopele Wellness Centre", closed: '2017-03-31' },
  'barberton-tb-hospital-mpumalanga': { uid: 'j4KWCsTlmYQ', registerName: "mp Barberton TB Hospital", closed: '2023-03-31' },
  'bishop-lavis-community-health-centre-western-cape': { uid: 'HAlYfbXQcQI', registerName: "wc Bishop Lavis Clinic", closed: '2015-01-31' },
};

export function closedPerRegister(slug: string): RegisterClosure | null {
  return REGISTER_CLOSED[slug] ?? null;
}
