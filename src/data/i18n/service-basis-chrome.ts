/**
 * The words that separate recorded services from unconfirmed ones, in every language.
 * Kept together so the three languages cannot say different things. Any numeral must
 * appear in all three (tools/numeric-parity-check.py).
 */
import { own } from '../../lib/own.mjs';

const en = {
  heading: 'Services',
  recorded: 'Listed on this facility’s OpenStreetMap record:',
  unconfirmed: 'Usually offered at public facilities, not confirmed here. Phone first.',
  none: 'We have no record of which services this facility offers. Phone before you travel.',
  unknownStatus: ' We have no record of whether it is public or private, so ask about costs before you go.',
  open24: ' OpenStreetMap lists it as open 24 hours.',
  metaNone: 'We have no confirmed list of its services.',
  imported: 'Imported:',
  updated: 'Record updated:',
  countRecorded: (n: number) => `${own(n)} with it on record`,
  countUnconfirmed: (n: number) => `${own(n)} not confirmed`,
  summary: (r: number, u: number) =>
    `${own(r)} facilities have this service on their own OpenStreetMap record.`
    + (u ? ` Another ${own(u)} public facilities are listed because public facilities usually offer it, but we have not confirmed it there. Phone before you travel.` : ' Phone before you travel.'),
  recordedList: (n: number) => `On record (${own(n)})`,
  unconfirmedList: (n: number) => `Public facilities where it is not confirmed (${own(n)})`,
  recordedNote: 'Each facility’s own OpenStreetMap record names this service. We have not checked with the facility.',
  unconfirmedNote: 'Public facilities usually offer this service, but we have no record of it at these places. Phone first, so that you do not waste a trip.',
  searchUnconfirmed: 'Service not confirmed here. Phone first.',
  provinceFaq: (list: string) => `Services found on facilities’ own OpenStreetMap records include ${list}. Many facilities have no services on record, so phone before you travel.`,
  provinceFaqNone: 'We have no services on record for these facilities. Phone before you travel.',
  provinceArv: (r: number, u: number) => `${own(r)} facilities have ARV treatment on their own OpenStreetMap record.` + (u ? ` Another ${own(u)} public facilities usually offer it, but we have not confirmed it there.` : '') + ' Phone before you travel.',
  provinceServices: (p: string) => `Services on record in ${p}`,
};

const xh: typeof en = {
  heading: 'Iinkonzo',
  recorded: 'Zidweliswe kwirekhodi ye-OpenStreetMap yeli ziko:',
  unconfirmed: 'Zidla ngokufumaneka kumaziko karhulumente, aziqinisekiswanga apha. Fowuna kuqala.',
  none: 'Asinarekhodi yeenkonzo ezinikwa leli ziko. Fowuna phambi kokuba uhambe.',
  unknownStatus: ' Asinarekhodi yokuba lelikarhulumente okanye lelabucala, ngoko buza ngeendleko phambi kokuba uye.',
  open24: ' I-OpenStreetMap ilidwelisa njengelivula iiyure ezingama-24.',
  metaNone: 'Asinaluhlu luqinisekisiweyo lweenkonzo zalo.',
  imported: 'Ingeniswe ngo:',
  updated: 'Irekhodi ihlaziywe ngo:',
  countRecorded: (n) => `${own(n)} anerekhodi yayo`,
  countUnconfirmed: (n) => `${own(n)} angaqinisekiswanga`,
  summary: (r, u) =>
    `Amaziko angama-${own(r)} anale nkonzo kwirekhodi yawo ye-OpenStreetMap.`
    + (u ? ` Amanye amaziko karhulumente angama-${own(u)} adweliswe kuba amaziko karhulumente adla ngokuyinika, kodwa asikayiqinisekisi apho. Fowuna phambi kokuba uhambe.` : ' Fowuna phambi kokuba uhambe.'),
  recordedList: (n) => `Zikwirekhodi (${own(n)})`,
  unconfirmedList: (n) => `Amaziko karhulumente apho ingaqinisekiswanga (${own(n)})`,
  recordedNote: 'Irekhodi ye-OpenStreetMap yeziko ngalinye iyayikhankanya le nkonzo. Asikhange sibuze kwiziko ngokwalo.',
  unconfirmedNote: 'Amaziko karhulumente adla ngokuyinika le nkonzo, kodwa asinarekhodi yayo kwezi ndawo. Fowuna kuqala, ukuze ungachithi uhambo.',
  searchUnconfirmed: 'Inkonzo ayiqinisekiswanga apha. Fowuna kuqala.',
  provinceFaq: (list) => `Iinkonzo ezifunyenwe kwiirekhodi ze-OpenStreetMap zamaziko ziquka ${list}. Amaziko amaninzi akanazinkonzo kwirekhodi, ngoko fowuna phambi kokuba uhambe.`,
  provinceFaqNone: 'Asinazinkonzo kwirekhodi zala maziko. Fowuna phambi kokuba uhambe.',
  provinceArv: (r, u) => `Amaziko angama-${own(r)} anonyango lwee-ARV kwirekhodi yawo ye-OpenStreetMap.` + (u ? ` Amanye amaziko karhulumente angama-${own(u)} adla ngokulunika, kodwa asikaluqinisekisi apho.` : '') + ' Fowuna phambi kokuba uhambe.',
  provinceServices: (p) => `Iinkonzo ezikwirekhodi e-${p}`,
};

const zu: typeof en = {
  heading: 'Izinsizakalo',
  recorded: 'Zisohlwini lwerekhodi le-OpenStreetMap lalesi sikhungo:',
  unconfirmed: 'Zivame ukutholakala ezikhungweni zikahulumeni, aziqinisekisiwe lapha. Shaya ucingo kuqala.',
  none: 'Asinalo irekhodi lezinsizakalo ezinikezwa yilesi sikhungo. Shaya ucingo ngaphambi kokuhamba.',
  unknownStatus: ' Asinalo irekhodi lokuthi singesikahulumeni noma esizimele, ngakho buza ngezindleko ngaphambi kokuya.',
  open24: ' I-OpenStreetMap isibhala njengesivulwa amahora angu-24.',
  metaNone: 'Asinalo uhlu oluqinisekisiwe lwezinsizakalo zaso.',
  imported: 'Kungeniswe ngo:',
  updated: 'Irekhodi libuyekezwe ngo:',
  countRecorded: (n) => `${own(n)} ezinerekhodi layo`,
  countUnconfirmed: (n) => `${own(n)} ezingaqinisekisiwe`,
  summary: (r, u) =>
    `Izikhungo ezingu-${own(r)} zinale nsizakalo erekhodini lazo le-OpenStreetMap.`
    + (u ? ` Ezinye izikhungo zikahulumeni ezingu-${own(u)} zifakiwe ngoba izikhungo zikahulumeni zivame ukuyinikeza, kodwa asikayiqinisekisi lapho. Shaya ucingo ngaphambi kokuhamba.` : ' Shaya ucingo ngaphambi kokuhamba.'),
  recordedList: (n) => `Ezisemarekhodini (${own(n)})`,
  unconfirmedList: (n) => `Izikhungo zikahulumeni lapho ingaqinisekisiwe (${own(n)})`,
  recordedNote: 'Irekhodi le-OpenStreetMap lesikhungo ngasinye liyayisho le nsizakalo. Asibuzanga esikhungweni ngokwaso.',
  unconfirmedNote: 'Izikhungo zikahulumeni zivame ukunikeza le nsizakalo, kodwa asinalo irekhodi layo kulezi zindawo. Shaya ucingo kuqala, ukuze ungachithi uhambo.',
  searchUnconfirmed: 'Insizakalo ayiqinisekisiwe lapha. Shaya ucingo kuqala.',
  provinceFaq: (list) => `Izinsizakalo ezitholakale emarekhodini e-OpenStreetMap ezikhungo zifaka ${list}. Izikhungo eziningi azinazo izinsizakalo emarekhodini, ngakho shaya ucingo ngaphambi kokuhamba.`,
  provinceFaqNone: 'Asinazo izinsizakalo emarekhodini alezi zikhungo. Shaya ucingo ngaphambi kokuhamba.',
  provinceArv: (r, u) => `Izikhungo ezingu-${own(r)} zinokwelashwa ngama-ARV erekhodini lazo le-OpenStreetMap.` + (u ? ` Ezinye izikhungo zikahulumeni ezingu-${own(u)} zivame ukukunikeza, kodwa asikakuqinisekisi lapho.` : '') + ' Shaya ucingo ngaphambi kokuhamba.',
  provinceServices: (p) => `Izinsizakalo ezisemarekhodini e-${p}`,
};

export const SERVICE_BASIS_CHROME = { en, xh, zu };

/** The date of the original bulk import. A record still carrying it was never re-checked. */
export const IMPORT_DATE = '2026-04-14';
