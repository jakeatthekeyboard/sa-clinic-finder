/**
 * The short description on each facility page, in all three languages.
 *
 * It states only what a source for THAT facility says (see the hard rule in CLAUDE.md).
 * Until 2026-12-26 this file also held ten handwritten pages with invented queue times,
 * taxi directions, staffing and referrals, plus generic tips and "N verified services".
 * None of it had a source, so it was removed. Do not add it back.
 *
 * To add handwritten text for a facility, put the source URL and date checked in
 * `source`. An entry without one fails tests/no-unsourced-claims.test.ts.
 */
import { publicStatus } from './service-basis';
import { SERVICE_BASIS_CHROME } from './i18n/service-basis-chrome';
import type { Locale } from '../i18n/config';

interface Facility {
  name: string;
  slug: string;
  province: string;
  district: string;
  operating_hours: { is_24_hour: boolean; raw: string };
}

export interface FacilityOverride {
  /** One or two sentences for the page description and structured data. */
  summary: string;
  context: string;
  facilityTips: string[];
}

/** Where each handwritten entry came from, and when it was checked. */
export const OVERRIDE_SOURCES: Record<string, { url: string; checked: string }> = {
  'changes-addiction-rehab-gauteng': { url: 'https://changesrehab.co.za/contact/', checked: '2026-12-20' },
};

export const FACILITY_OVERRIDES: Record<Locale, Record<string, FacilityOverride>> = {
  en: {
    'changes-addiction-rehab-gauteng': {
      summary: 'Changes Addiction Rehab is a private residential addiction treatment centre in Northcliff, Johannesburg. It is not a public or walk-in clinic. Phone 081 444 7000.',
      context:
        'Changes Addiction Rehab is a private, licensed residential addiction treatment centre at 216 Weltevreden Road, Northcliff, Johannesburg. It is not a public clinic and not an emergency department: there is no walk-in consultation, and it does not offer HIV testing, ARVs, TB treatment, family planning or vaccinations. Its services are addiction assessment, medically supervised detox and residential treatment, arranged through admissions on 081 444 7000. As a private facility, expect to pay or to use medical aid. If someone is in a medical emergency, including an overdose or dangerous withdrawal, call 10177 or 112, or go to the nearest hospital emergency unit — see the <a href="/guides/medical-emergency-guide">medical emergency guide</a>.',
      facilityTips: [
        'Admissions are arranged by phone or through the admissions page at changesrehab.co.za/contact/ — phone 081 444 7000 before travelling, as this is not a walk-in facility.',
      ],
    },
  },
  xh: {
    'changes-addiction-rehab-gauteng': {
      summary: 'I-Changes Addiction Rehab liziko labucala lokunyanga ukuxhomekeka kwiziyobisi eNorthcliff, eRhawutini. Ayiyiyo ikliniki kawonke-wonke. Fowunela 081 444 7000.',
      context:
        'I-Changes Addiction Rehab liziko labucala, elinelayisensi, lokunyanga ukuxhomekeka kwiziyobisi apho izigulane zihlala khona, kwa-216 Weltevreden Road, eNorthcliff, eRhawutini. Ayiyiyo ikliniki kawonke-wonke kwaye ayiyiyo icandelo longxamiseko: akukho kungena ngqo ngaphandle kwedinga, kwaye ayiboneleli ngovavanyo lwe-HIV, ii-ARV, unyango lwe-TB, ucwangciso lwentsapho okanye ugonyo. Iinkonzo zayo luvavanyo lokuxhomekeka, ukucocwa komzimba kwiziyobisi (detox) phantsi kweliso likagqirha, kunye nonyango lokuhlala kwiziko, ezilungiselelwa ngokufowunela abangenisi kwa-081 444 7000. Njengeziko labucala, lindela ukuhlawula okanye ukusebenzisa i-medical aid. Ukuba umntu ukwimeko yongxamiseko lwezempilo, kubandakanya ukusela iziyobisi ngokugqithisileyo okanye ukurhoxa okuyingozi, tsalela ku-10177 okanye ku-112, okanye uye kwicandelo longxamiseko lwesibhedlele esikufutshane — bona <a href="/guides/medical-emergency-guide">isikhokelo songxamiseko lwezempilo</a>.',
      facilityTips: [
        'Ukungeniswa kulungiselelwa ngomnxeba okanye kwiphepha labangenisi kwa-changesrehab.co.za/contact/ — fowunela ku-081 444 7000 phambi kokuba uhambe, kuba eli ayiloziko ongena kulo ngqo.',
      ],
    },
  },
  zu: {
    'changes-addiction-rehab-gauteng': {
      summary: 'I-Changes Addiction Rehab yisikhungo esizimele sokwelapha ukulutheka eNorthcliff, eGoli. Akuwona umtholampilo kahulumeni. Shayela 081 444 7000.',
      context:
        'I-Changes Addiction Rehab yisikhungo esizimele, esinelayisensi, sokwelapha ukulutheka lapho iziguli zihlala khona, ku-216 Weltevreden Road, eNorthcliff, eGoli. Akuwona umtholampilo kahulumeni futhi akuwona umnyango weziphuthumayo: awukwazi ukungena nje ngaphandle kokuhlela, futhi asinikezi ukuhlolwa kwe-HIV, ama-ARV, ukwelashwa kwe-TB, ukuhlela umndeni noma ukugoma. Izinsizakalo zaso ukuhlolwa kokulutheka, ukukhipha izidakamizwa emzimbeni (detox) kugadwe ngudokotela, nokwelashwa uhlala esikhungweni, okuhlelwa ngokushayela abamukeli ku-081 444 7000. Njengesikhungo esizimele, lindela ukukhokha noma ukusebenzisa umshwalense wezempilo. Uma umuntu esesimweni esiphuthumayo sezempilo, okuhlanganisa ukudlula ngezidakamizwa noma ukuyeka okuyingozi, shayela u-10177 noma u-112, noma uye emnyangweni weziphuthumayo wesibhedlela esiseduze — bheka <a href="/guides/medical-emergency-guide">umhlahlandlela wezimo eziphuthumayo zezempilo</a>.',
      facilityTips: [
        'Ukwamukelwa kuhlelwa ngocingo noma ekhasini labamukeli ku-changesrehab.co.za/contact/ — shayela ku-081 444 7000 ngaphambi kokuhamba, ngoba lesi akusona isikhungo ongena kuso nje.',
      ],
    },
  },
};

type Status = 'public' | 'private' | 'unknown';
const SENTENCE: Record<Locale, (f: Facility, s: Status) => string> = {
  en: (f, s) => `${f.name} is a ${{ public: 'public ', private: 'private ', unknown: '' }[s]}healthcare facility in ${f.province}${f.district ? `, ${f.district.replace(/ District$/, '')} district` : ''}.`,
  xh: (f, s) => `${f.name} liziko lempilo${{ public: ' likarhulumente', private: ' labucala', unknown: '' }[s]} e-${f.province}${f.district ? `, kwisithili sase-${f.district}` : ''}.`,
  zu: (f, s) => `${f.name} yisikhungo sezempilo${{ public: ' sikahulumeni', private: ' esizimele', unknown: '' }[s]} esifundazweni ${f.province}${f.district ? `, esifundeni ${f.district}` : ''}.`,
};

export function generateFacilityEditorial(f: Facility, locale: Locale = 'en'): { context: string; tips: string[]; summary?: string } {
  const override = FACILITY_OVERRIDES[locale][f.slug];
  if (override) return { context: override.context, tips: override.facilityTips, summary: override.summary };
  const status = publicStatus(f.slug);
  const chrome = SERVICE_BASIS_CHROME[locale];
  return {
    context: SENTENCE[locale](f, status)
      + (f.operating_hours.is_24_hour ? chrome.open24 : '')
      + (status === 'unknown' ? chrome.unknownStatus : ''),
    tips: [],
  };
}
