/**
 * govt-register.ts — links a facility page to its record in the National Department of
 * Health's facility list (dd.dhmis.org, synced from the Master Facility List).
 *
 * Our facility details come from OpenStreetMap. This link is a cross-reference, not
 * the source of those details: `tools/govt-register-check.py` matches each facility to
 * a government record by name and location, and writes the OPEN matches to
 * `govt-register.json`. Facilities whose only match is a CLOSED record are not linked
 * here; they go to that tool's report for a by-hand verdict.
 *
 * The id shown is `OU5uid`, the facility's own column in the CSV. OU2uid..OU4uid in the
 * same row are its province, district and municipality, so they identify the area, not
 * the facility.
 *
 * Translations of the visible text are in CHROME below. Every language carries the same
 * numerals (the 7.4 MB size, the id), which `tools/numeric-parity-check.py` requires.
 */
import data from './govt-register.json';

export const GOVT_REGISTER_CSV_URL: string = data.source_url;
export const GOVT_REGISTER_CSV_MB: number = data.source_csv_mb;

// The per-record API only answers field lists on its read-only allowlist; this is the
// exact list the dd.dhmis.org Organisational Units page requests.
const RECORD_FIELDS =
  'id,code,name,shortName,parent[id,name],level,openingDate,closedDate,featureType,coordinates,' +
  'lastUpdated,description,address,email,phoneNumber,contactPerson,url,comment,' +
  'geometry[type,coordinates],organisationUnitGroups[id,name]';

export interface GovtRecord {
  uid: string;
  name: string;
  recordUrl: string;
}

const MATCHES = data.matches as Record<string, { uid: string; name: string }>;

/** The dd.dhmis.org API URL for one register record, by its OU5uid. */
export function registerRecordUrl(uid: string): string {
  return `https://dd.dhmis.org/data-dictionary/nidsintegrated/api/organisationUnits/${uid}.json` +
    `?fields=${encodeURIComponent(RECORD_FIELDS)}`;
}

export function govtRecord(facilityId: string): GovtRecord | null {
  const m = MATCHES[facilityId];
  if (!m) return null;
  return {
    uid: m.uid,
    name: m.name,
    recordUrl: registerRecordUrl(m.uid),
  };
}

export const GOVT_REGISTER_CHROME = {
  en: {
    label: 'Government register:',
    list: 'Department of Health facility list',
    record: 'record',
    view: 'view this record',
    csv: 'full list as CSV',
    warning: 'large download, about ',
    note: 'Matched to this page by name and location. Checked monthly.',
  },
  xh: {
    label: 'Irejista karhulumente:',
    list: 'Uluhlu lwamaziko lweSebe lezeMpilo',
    record: 'irekhodi',
    view: 'jonga le rekhodi',
    csv: 'uluhlu olupheleleyo njenge-CSV',
    warning: 'ukukhuphela okukhulu, malunga ne-',
    note: 'Idityaniswe neli phepha ngegama nendawo. Ijongwa nyanga nganye.',
  },
  zu: {
    label: 'Irejista kahulumeni:',
    list: 'Uhlu lwezikhungo loMnyango wezeMpilo',
    record: 'irekhodi',
    view: 'buka leli rekhodi',
    csv: 'uhlu oluphelele njenge-CSV',
    warning: 'ukulanda okukhulu, cishe ',
    note: 'Kuhlanganiswe naleli khasi ngegama nendawo. Kuhlolwa nyanga zonke.',
  },
} as const;
