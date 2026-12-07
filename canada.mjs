import sites from './reference/institution-sites.json' with { type: 'json' };
import places from './reference/campus-cities.json' with { type: 'json' };

export const regions = [
  ['AB', 'Alberta'], ['BC', 'British Columbia'], ['MB', 'Manitoba'], ['NB', 'New Brunswick'],
  ['NL', 'Newfoundland and Labrador'], ['NS', 'Nova Scotia'], ['NT', 'Northwest Territories'],
  ['NU', 'Nunavut'], ['ON', 'Ontario'], ['PE', 'Prince Edward Island'], ['QC', 'Quebec'],
  ['SK', 'Saskatchewan'], ['YT', 'Yukon']
].map(([code, name]) => ({ code, name }));
export const dliSource = 'https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit/prepare/designated-learning-institutions-list.html';
export const dliEndpoint = 'https://www.canada.ca/content/dam/ircc/documents/json/dli/dli-full-list.json';
export const programFinder = 'https://www.educanada.ca/programs-programmes/template-gabarit/programsearch-rechercheprogramme.aspx?lang=eng';
export const rankingSource = 'https://www.topuniversities.com/qs-top-uni-wur';
export const rankingEdition = 2027;
const regionByName = new Map(regions.map(region => [region.name, region.code]));
const regionCodes = new Set(regions.map(region => region.code));

export const plainKey = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function institutionKey(name) {
  const normalized = plainKey(name.split(/\(|, including/i)[0]).replace(/^the | the$/g, '');
  return ({
    'the university of british columbia': 'university of british columbia',
    'university of western ontario': 'western university',
    'western university university of western ontario': 'western university',
    'ecole polytechnique de montreal': 'polytechnique montreal',
    'ecole des hautes etudes commerciales de montreal': 'hec montreal',
    'university of new brunswick': 'university of new brunswick',
    'queens university at kingston': 'queen s university',
    'queens university': 'queen s university',
    'universite d ottawa university of ottawa': 'university of ottawa'
  })[normalized] ?? normalized;
}

const rankings = new Map([
  ['McGill University', '30'], ['University of Toronto', '32'], ['University of British Columbia', '=45'],
  ['University of Alberta', '96'], ['University of Waterloo', '=113'], ['Western University', '=142'],
  ['Université de Montréal', '=162'], ['McMaster University', '=174'], ['Queen’s University', '=179'],
  ['University of Ottawa', '=228']
].map(([name, rank]) => [institutionKey(name), rank]));

function clean(value, max) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

export function normalizeDli(payload, checked = new Date().toISOString()) {
  if (!Array.isArray(payload?.data) || payload.data.length < 500) throw Error('Unexpected IRCC directory format.');
  const records = [];
  for (const entry of payload.data) {
    const province = regionByName.get(entry.Province);
    const name = clean(entry.Institution, 220);
    const dli = clean(entry['DLI #'], 20);
    if (!province || !name || !/^O\d{8,16}$/.test(dli)) continue;
    records.push([province, name, dli, clean(entry.City, 120), clean(entry.Campus, 170), Number(entry['Public/Private'] === 'Public institution'),
      Number(entry['Grad Program'] === 'Yes')]);
  }
  return validateDli({ checked, records });
}

export function validateDli(value) {
  if (!value || typeof value.checked !== 'string' || !Number.isFinite(Date.parse(value.checked)) ||
      !Array.isArray(value.records) || value.records.length < 500 || value.records.length > 5000) throw Error('Invalid IRCC directory snapshot.');
  for (const row of value.records) {
    if (!Array.isArray(row) || row.length !== 7 || !regionCodes.has(row[0]) ||
        typeof row[1] !== 'string' || !row[1] || row[1].length > 220 || !/^O\d{8,16}$/.test(row[2]) ||
        typeof row[3] !== 'string' || row[3].length > 120 || typeof row[4] !== 'string' || row[4].length > 170 ||
        ![0, 1].includes(row[5]) || ![0, 1].includes(row[6])) throw Error('Invalid IRCC institution row.');
  }
  return value;
}

function classify(name, membership) {
  if (membership) return 'university';
  const primary = name.split(/\(|, including/i)[0];
  const key = plainKey(primary);
  if (/international college|film school|career college|pathway/.test(key)) return 'other';
  return /\buniversity\b|\buniversite\b|\becole de technologie superieure\b/.test(key) ? 'university' : 'other';
}

export function universityDirectory(snapshot) {
  const schools = new Map();
  for (const [province, name, dli, city, campus, publiclyFunded, graduate] of snapshot.records) {
    const key = institutionKey(name);
    const id = province.toLowerCase() + '-' + key.replaceAll(' ', '-');
    if (!schools.has(id)) {
      const website = sites[province + ':' + key] ?? null;
      schools.set(id, { id, key, name, province, kind: classify(name, website), website,
        public: Boolean(publiclyFunded), graduate: false, rank: rankings.get(key) ?? null, campuses: [] });
    }
    const school = schools.get(id);
    school.graduate ||= Boolean(graduate);
    const locations = city.split(',').map(value => value.trim()).filter(Boolean);
    for (const location of locations.length ? locations : ['']) {
      const coords = places[province + ':' + plainKey(location)] ?? null;
      if (!school.campuses.some(item => item.city === location && item.name === campus && item.dli === dli)) {
        school.campuses.push({ city: location, name: campus, dli, coords, graduate: Boolean(graduate) });
      }
    }
  }
  return [...schools.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}
