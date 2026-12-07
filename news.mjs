const endpoint = 'https://api.io.canada.ca/io-server/gc/news/en/v2?dept=departmentofcitizenshipandimmigration&sort=publishedDate&orderBy=desc&publishedDate%3E=2021-07-23&pick=50&format=atom&atomtitle=Immigration,%20Refugees%20and%20Citizenship%20Canada';
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const studyTerms = /\b(international students?|study permits?|student (cap|program|visa)|post.graduation work permit|pgwp|designated learning institution)\b/i;
const educationTerms = /\b(students?|education|universit(?:y|ies)|colleges?|graduates?|campus|stud(?:y|ies))\b/i;

function decode(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (!entity.startsWith('#')) return Object.hasOwn(entities, entity) ? entities[entity] : match;
    const number = entity.startsWith('#x') ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : match;
  });
}

function plain(value) {
  return decode(value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function officialUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (url.hostname !== 'canada.ca' && !url.hostname.endsWith('.canada.ca')) return null;
    url.search = '';
    url.hash = '';
    url.hostname = url.hostname === 'canada.ca' ? 'www.canada.ca' : url.hostname;
    return url.href;
  } catch {
    return null;
  }
}

export function readAtom(xml) {
  if (!/<feed\b/i.test(xml)) throw new Error('IRCC returned an unexpected feed format');
  const items = [];
  for (const entry of xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)) {
    const field = name => entry[1].match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)<\\/' + name + '>', 'i'))?.[1] ?? '';
    const title = plain(field('title'));
    const summary = plain(field('summary') || field('content'));
    const date = new Date(plain(field('published') || field('updated')));
    const links = [...entry[1].matchAll(/<link\b[^>]*>/gi)].map(match => match[0]);
    const link = links.find(value => /\brel=["']alternate["']/i.test(value)) || links.find(value => !/\brel=/i.test(value));
    const url = officialUrl(decode(link?.match(/\bhref=["']([^"']+)["']/i)?.[1] || plain(field('id'))));
    if (!url || !title || Number.isNaN(date.valueOf())) continue;
    if (!studyTerms.test(title) && !(educationTerms.test(title) && studyTerms.test(summary))) continue;
    const words = summary ? summary.split(' ') : [];
    const body = words.length > 24 ? words.slice(0, 24).join(' ') + '…' : summary;
    items.push({ url, source: 'IRCC', tag: 'Study permits', title: title.slice(0, 180), body, published: date.toISOString() });
  }
  return items;
}

export async function fetchOfficialNews() {
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(10000), redirect: 'error' });
  if (!response.ok) throw new Error('IRCC feed returned HTTP ' + response.status);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 2_000_000) throw new Error('IRCC feed exceeds the size limit');
    chunks.push(chunk);
  }
  return readAtom(Buffer.concat(chunks).toString('utf8'));
}
