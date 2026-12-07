import { createHash } from 'node:crypto';
import { programs, topics } from './directory.mjs';
import { canonical, fetchDocument, fetchSource, newsSources, plain } from './news.mjs';
import { dliEndpoint, normalizeDli, validateDli } from './canada.mjs';

const day = 86_400_000;
const checkPeriod = 6 * 60 * 60_000;
const intake = 'Fall 2027';
const trackedDeadlineIds = new Set(['ubc-cs', 'saskatchewan-mph']);
const sourceIds = new Map(newsSources.map(source => [source.id, source]));
const programIds = new Map(programs.map(program => [program.id, program]));
const topicNames = new Set(topics);

const short = (value, length) => typeof value === 'string' && value.length <= length;
const instant = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));
const timestamp = value => value === null || instant(value);
const date = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function validateSnapshot(snapshot, now = Date.now()) {
  if (!snapshot || snapshot.version !== 1 || !instant(snapshot.generatedAt) || Date.parse(snapshot.generatedAt) > now + 60_000 ||
      !Array.isArray(snapshot.sources) || snapshot.sources.length !== newsSources.length ||
      !Array.isArray(snapshot.programs) || snapshot.programs.length !== programs.length) {
    throw new Error('Invalid collection snapshot.');
  }
  const seenSources = new Set();
  const urls = new Set();
  for (const row of snapshot.sources) {
    const source = sourceIds.get(row.id);
    if (!source || seenSources.has(row.id) || !['checked', 'retry'].includes(row.status) ||
        !timestamp(row.checked) || !instant(row.attempted) || !Array.isArray(row.items) || row.items.length > 28) {
      throw new Error('Invalid publisher record.');
    }
    seenSources.add(row.id);
    for (const item of row.items) {
      if (item.source !== source.name || item.sourceId !== source.id || !short(item.url, 600) ||
          canonical(item.url, source) !== item.url || urls.has(item.url) || !instant(item.published) ||
          !item.title || !short(item.title, 220) || !short(item.body, 901) || !topicNames.has(item.tag)) {
        throw new Error('Invalid publisher item.');
      }
      urls.add(item.url);
    }
  }
  const seenPrograms = new Set();
  for (const row of snapshot.programs) {
    if (!programIds.has(row.id) || seenPrograms.has(row.id) || !['checked', 'review', 'retry'].includes(row.status) ||
        !instant(row.attempted) || !timestamp(row.checked) || !timestamp(row.changedAt) ||
        (row.fingerprint !== null && !/^[a-f\d]{64}$/.test(row.fingerprint)) ||
        (row.deadline !== null && (!trackedDeadlineIds.has(row.id) || !date(row.deadline) || row.intake !== intake)) ||
        (row.change !== null && !['deadline', 'page'].includes(row.change))) {
      throw new Error('Invalid program record.');
    }
    seenPrograms.add(row.id);
  }
  if (snapshot.institutions) validateDli(snapshot.institutions);
  if (snapshot.institutionAttempt && !instant(snapshot.institutionAttempt)) throw Error('Invalid IRCC check time.');
  return snapshot;
}

function parseDeadline(program, markup) {
  if (program.id === 'ubc-cs') {
    const headings = [...markup.matchAll(/<h4\b[^>]*>([\s\S]*?)<\/h4>/gi)];
    const target = headings.findIndex(heading => /^september 2027 intake$/i.test(plain(heading[1])));
    if (target < 0) return null;
    const section = markup.slice(headings[target].index, headings[target + 1]?.index);
    const applicant = section.match(/<h5\b[^>]*>\s*International Applicants\s*<\/h5>([\s\S]*?)(?=<h5\b|$)/i);
    const value = applicant?.[1].match(/>\s*Application Deadline\s*<\/span>\s*<span\b[^>]*>\s*<time\b[^>]*datetime=["'](\d{4}-\d\d-\d\d)/i)?.[1];
    return date(value) ? value : null;
  }
  if (program.id === 'saskatchewan-mph') {
    for (const table of markup.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)) {
      const header = table[0].match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i)?.[1] ?? '';
      const columns = [...header.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(cell => plain(cell[1]));
      const international = columns.findIndex(column => /^International Deadline$/i.test(column));
      if (international < 0) continue;
      for (const row of table[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell => plain(cell[1]));
        if (cells[0] !== 'M.P.H' || cells[1] !== intake) continue;
        const value = cells[international]?.replace(/\s+,/g, ',') ?? '';
        if (!/^[A-Za-z]+ \d{1,2},\s*\d{4}$/.test(value)) continue;
        const time = Date.parse(value + ' UTC');
        if (Number.isFinite(time)) return new Date(time).toISOString().slice(0, 10);
      }
    }
  }
  return null;
}

export function inspectProgram(program, html) {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html;
  const markup = main
    .replace(/<(script|style|nav|footer|header|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  const snippets = markup.split(/<\/(?:h[1-6]|p|li|tr)>/i).map(block => plain(block).slice(0, 420))
    .filter(block => /\b(application|admission|funding|tuition|scholarship|international deadline|fall 20\d\d)\b/i.test(block));
  const stable = [...new Set(snippets)].slice(0, 90).join('\n').toLowerCase();
  if (stable.length < 80) throw new Error('Admission page could not be recognized.');
  return {
    fingerprint: createHash('sha256').update(stable).digest('hex'),
    deadline: parseDeadline(program, markup)
  };
}

async function checkPublisher(source, previous, now, loadPublisher) {
  const attempted = new Date(now).toISOString();
  const items = (previous?.items ?? []).filter(item => Date.parse(item.published) >= now - 240 * day);
  try {
    const latest = await loadPublisher(source);
    const combined = new Map(items.map(item => [item.url, item]));
    for (const { input, ...item } of latest) combined.set(item.url, item);
    return { id: source.id, status: 'checked', checked: attempted, attempted,
      items: [...combined.values()].sort((a, b) => b.published.localeCompare(a.published)).slice(0, 28) };
  } catch (error) {
    console.warn(source.name + ': ' + error.message);
    return { id: source.id, status: 'retry', checked: previous?.checked ?? null, attempted, items };
  }
}

async function checkProgram(program, previous, now, force, loadProgram) {
  if (!force && previous && now - Date.parse(previous.attempted) < (previous.status === 'retry' ? 60 * 60_000 : checkPeriod)) return previous;
  const attempted = new Date(now).toISOString();
  const fallback = {
    id: program.id, fingerprint: previous?.fingerprint ?? null, checked: previous?.checked ?? null, attempted,
    deadline: previous?.deadline ?? null, intake, changedAt: previous?.changedAt ?? null, change: previous?.change ?? null
  };
  try {
    const result = inspectProgram(program, await loadProgram(program.url));
    const knownDate = previous?.deadline ?? program.deadline;
    const deadlineChanged = Boolean(result.deadline && result.deadline !== knownDate);
    const contentChanged = Boolean(previous?.fingerprint && previous.fingerprint !== result.fingerprint);
    const needsReview = trackedDeadlineIds.has(program.id) ? !result.deadline : contentChanged || previous?.change === 'page';
    return { ...fallback, ...result, checked: attempted, status: needsReview ? 'review' : 'checked',
      changedAt: deadlineChanged || contentChanged ? attempted : fallback.changedAt,
      change: deadlineChanged ? 'deadline' : contentChanged ? 'page' : fallback.change };
  } catch (error) {
    console.warn(program.id + ': ' + error.message);
    return { ...fallback, status: 'retry' };
  }
}

export async function collect(previous = null, {
  now = Date.now(), force = false, loadPublisher = fetchSource, loadProgram = fetchDocument, loadInstitutions = fetchDocument
} = {}) {
  if (previous) validateSnapshot(previous, now);
  const previousSources = new Map(previous?.sources.map(row => [row.id, row]));
  const previousPrograms = new Map(previous?.programs.map(row => [row.id, row]));
  const sources = await Promise.all(newsSources.map(source => checkPublisher(source, previousSources.get(source.id), now, loadPublisher)));
  const checks = [];
  for (let i = 0; i < programs.length; i += 3) {
    checks.push(...await Promise.all(programs.slice(i, i + 3).map(program => checkProgram(program, previousPrograms.get(program.id), now, force, loadProgram))));
  }
  const generatedAt = new Date(now).toISOString();
  let institutions = previous?.institutions;
  let institutionAttempt = previous?.institutionAttempt;
  const delay = institutions && institutions.checked === institutionAttempt ? day : 60 * 60_000;
  if (force || !institutionAttempt || now - Date.parse(institutionAttempt) >= delay) {
    institutionAttempt = generatedAt;
    try {
      institutions = normalizeDli(JSON.parse(await loadInstitutions(dliEndpoint)), generatedAt);
    } catch (error) {
      console.warn('IRCC institution list: ' + error.message);
    }
  }
  return validateSnapshot({ version: 1, generatedAt, sources, programs: checks, institutions, institutionAttempt }, now);
}

export function admissionUpdates(snapshot, now = Date.now()) {
  return snapshot.programs.filter(row => row.change && row.changedAt && now - Date.parse(row.changedAt) < 30 * day)
    .map(row => {
      const program = programIds.get(row.id);
      const verified = row.change === 'deadline' && row.deadline;
      return {
        source: program.university, url: program.url, tag: 'Admissions', published: row.changedAt, refreshDate: true,
        title: program.degree + (verified ? ' application deadline updated' : ' admissions page updated'),
        body: verified ? 'The official listing now shows ' + row.deadline + ' for international applicants to ' + row.intake + '.'
          : 'Canada-CAD detected changes in the admissions information on this program’s official page. Open the source to review the latest details.'
      };
    });
}
