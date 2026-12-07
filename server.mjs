import { createServer } from 'node:http';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { notices, programs, topics } from './directory.mjs';
import { aiEnabled, fetchDocument, fetchSource, newsSources, summarizeNews } from './news.mjs';
import { admissionUpdates, validateSnapshot } from './collection.mjs';
import { dliSource, institutionKey, programFinder, rankingEdition, rankingSource, regions, universityDirectory, validateDli } from './canada.mjs';
import { catalogPrograms } from './program-catalog.mjs';
import { assistantMode, studyAnswer } from './assistant.mjs';
import irccSeed from './reference/ircc-directory.json' with { type: 'json' };

const deriveKey = promisify(scrypt);
const databasePath = resolve(process.env.DATABASE_PATH || 'data/canada-cad.sqlite');
const externalUrl = process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL;
const githubSnapshot = process.env.RENDER_EXTERNAL_URL
  ? 'https://raw.githubusercontent.com/AzizulHakim00/Canada-CAD/public-feed/feed-snapshot.json' : '';
const snapshotUrl = process.env.NEWS_SNAPSHOT_URL || githubSnapshot;
const origin = externalUrl ? new URL(externalUrl).origin : null;
const secureCookie = origin?.startsWith('https://') ? '; Secure' : '';
const publicPreview = process.env.PUBLIC_PREVIEW === '1';
const sessionAge = 60 * 60 * 24 * 14;
const topicSet = new Set(topics);
const sourceIds = new Set(newsSources.map(source => source.id));
const allPrograms = [...programs, ...catalogPrograms];
const programIds = new Set(allPrograms.map(program => program.id));
const planStages = new Set(['Shortlisted', 'Preparing', 'Submitted', 'Decision received']);
const maxPostImageSize = 768 * 1024;
const limits = new Map();
let assistantRequests = 0;
let assistantUsage = { date: '', count: 0 };
const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/assistant.js': ['assistant.js', 'text/javascript; charset=utf-8'],
  '/universities.js': ['universities.js', 'text/javascript; charset=utf-8'],
  '/canada-map.json': ['canada-map.json', 'application/json; charset=utf-8'],
  '/ubc-campus.jpg': ['ubc-campus.jpg', 'image/jpeg']
};
let newsSyncing = false;

mkdirSync(dirname(databasePath), { recursive: true });
const db = new DatabaseSync(databasePath);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    handle TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    affiliation TEXT NOT NULL DEFAULT '',
    intake TEXT NOT NULL DEFAULT '',
    interests TEXT NOT NULL DEFAULT '[]',
    created TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('official', 'community')),
    source TEXT,
    url TEXT UNIQUE,
    title TEXT,
    body TEXT NOT NULL,
    topic TEXT NOT NULL,
    created TEXT NOT NULL,
    source_id TEXT,
    brief TEXT,
    link_url TEXT
  );
  CREATE INDEX IF NOT EXISTS posts_date ON posts(created DESC, id DESC);

  CREATE TABLE IF NOT EXISTS post_images (
    post_id INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
    media_type TEXT NOT NULL,
    bytes BLOB NOT NULL,
    alt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS replies (
    id INTEGER PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS replies_post ON replies(post_id, id);

  CREATE TABLE IF NOT EXISTS likes (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY(post_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS bookmarks (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY(post_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS follows (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic TEXT NOT NULL,
    PRIMARY KEY(user_id, topic)
  );

  CREATE TABLE IF NOT EXISTS reports (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    created TEXT NOT NULL,
    PRIMARY KEY(post_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS plans (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    program_id TEXT NOT NULL,
    stage TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    draft TEXT NOT NULL DEFAULT '',
    PRIMARY KEY(user_id, program_id)
  );
`);

const postColumns = new Set(db.prepare('PRAGMA table_info(posts)').all().map(column => column.name));
if (!postColumns.has('source_id')) db.exec('ALTER TABLE posts ADD COLUMN source_id TEXT');
if (!postColumns.has('brief')) db.exec('ALTER TABLE posts ADD COLUMN brief TEXT');
if (!postColumns.has('link_url')) db.exec('ALTER TABLE posts ADD COLUMN link_url TEXT');

const read = (sql, ...params) => db.prepare(sql).get(...params);
const list = (sql, ...params) => db.prepare(sql).all(...params);
const write = (sql, ...params) => db.prepare(sql).run(...params);
const currentTime = () => new Date().toISOString();
const hash = value => createHash('sha256').update(value).digest('hex');
const setting = key => read('SELECT value FROM settings WHERE key = ?', key)?.value ?? null;
const setSetting = (key, value) => write('INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);

function importNotices(items, seed = false) {
  const add = db.prepare(`INSERT INTO posts(kind, source, url, title, body, topic, created, source_id)
    VALUES ('official', ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(url) DO UPDATE SET
      source_id = coalesce(excluded.source_id, posts.source_id),
      title = CASE WHEN ? THEN posts.title ELSE excluded.title END,
      body = CASE WHEN ? OR excluded.body = '' THEN posts.body ELSE excluded.body END,
      created = CASE WHEN ? AND excluded.created > posts.created THEN excluded.created ELSE posts.created END,
      brief = CASE WHEN NOT ? AND (posts.title != excluded.title OR (excluded.body != '' AND posts.body != excluded.body))
        THEN NULL ELSE posts.brief END`);
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const entry of items) {
      const keepOriginal = Number(seed);
      add.run(entry.source, entry.url, entry.title, entry.body, entry.tag, entry.published,
        entry.sourceId ?? null, keepOriginal, keepOriginal, Number(Boolean(entry.refreshDate)), keepOriginal);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

importNotices(notices, true);
write("UPDATE posts SET source_id = 'ircc' WHERE kind = 'official' AND source = 'IRCC' AND source_id IS NULL");

let programChecks = new Map(JSON.parse(setting('program-collection') ?? '[]').map(check => [check.id, check]));
let irccDirectory = validateDli(JSON.parse(setting('ircc-directory') ?? 'null') ?? irccSeed);
let universities = universityDirectory(irccDirectory);

function programsFor(school, province) {
  return allPrograms.filter(program => program.city.endsWith(', ' + province) && institutionKey(program.university) === school);
}

function collectionState() {
  return {
    mode: snapshotUrl ? 'scheduled' : 'in-process',
    published: setting('collection-published'),
    checking: programChecks.size,
    verifiedDates: [...programChecks.values()].filter(check => check.deadline && check.status === 'checked').length
  };
}

async function syncSnapshot() {
  if (!snapshotUrl) return false;
  try {
    const url = new URL(snapshotUrl);
    if (snapshotUrl === githubSnapshot) url.searchParams.set('refresh', String(Math.floor(Date.now() / 60_000)));
    const snapshot = validateSnapshot(JSON.parse(await fetchDocument(url, { headers: { 'Cache-Control': 'no-cache' } })));
    const current = setting('collection-published');
    if (!current || snapshot.generatedAt > current) {
      const items = snapshot.sources.flatMap(source => source.items);
      importNotices(items.concat(admissionUpdates(snapshot)));
      for (const source of snapshot.sources) {
        if (source.attempted >= (sourceState(source).attempted ?? '')) {
          const { items, id, ...state } = source;
          setSetting('source:' + id, JSON.stringify(state));
        }
      }
      setSetting('program-collection', JSON.stringify(snapshot.programs));
      programChecks = new Map(snapshot.programs.map(check => [check.id, check]));
      if (snapshot.institutions?.checked > irccDirectory.checked) {
        irccDirectory = snapshot.institutions;
        universities = universityDirectory(irccDirectory);
        setSetting('ircc-directory', JSON.stringify(irccDirectory));
      }
      setSetting('collection-published', snapshot.generatedAt);
      await addAiBriefs(items.map(item => ({ ...item, input: item.body })));
    }
    return Date.now() - Date.parse(snapshot.generatedAt) < 90 * 60_000;
  } catch (error) {
    console.warn('Public feed snapshot:', error.message);
    return false;
  }
}

function sourceState(source) {
  const state = JSON.parse(setting('source:' + source.id) ?? '{}');
  return {
    id: source.id, name: source.name, group: source.group, label: source.label, url: source.url,
    status: process.env.DISABLE_NEWS_SYNC === '1' ? 'paused' : state.status ?? 'scheduled',
    checked: state.checked ?? null, attempted: state.attempted ?? null,
    total: read('SELECT COUNT(*) AS total FROM posts WHERE source_id = ?', source.id).total
  };
}

async function syncSource(source) {
  const previous = sourceState(source);
  const attempted = currentTime();
  try {
    const items = await fetchSource(source);
    importNotices(items);
    setSetting('source:' + source.id, JSON.stringify({ status: 'checked', checked: currentTime(), attempted }));
    return items;
  } catch (error) {
    setSetting('source:' + source.id, JSON.stringify({ status: 'retry', checked: previous.checked, attempted }));
    console.warn(source.name + ' refresh:', error.message);
    return [];
  }
}

async function syncNews(force = false) {
  if (newsSyncing) return;
  newsSyncing = true;
  try {
    const now = Date.now();
    const due = newsSources.filter(source => {
      const state = sourceState(source);
      const delay = state.status === 'retry' ? 5 : 30;
      return force || !state.attempted || now - Date.parse(state.attempted) >= delay * 60_000;
    });
    const collected = (await Promise.all(due.map(syncSource))).flat();
    await addAiBriefs(collected);
  } finally {
    newsSyncing = false;
  }
}

async function addAiBriefs(items) {
  if (!aiEnabled()) return;
  const pending = items.filter(item => item.input && !read('SELECT brief FROM posts WHERE url = ?', item.url)?.brief);
  for (const item of pending.slice(0, 3)) {
    try {
      const brief = await summarizeNews(item);
      if (brief) write('UPDATE posts SET brief = ? WHERE url = ?', brief, item.url);
    } catch (error) {
      console.warn('News brief:', error.message);
      break;
    }
  }
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function string(data, key, limit, minimum = 0) {
  const value = typeof data[key] === 'string' ? data[key].trim() : '';
  if (value.length < minimum || value.length > limit) fail(400, `${key} must contain ${minimum}–${limit} characters.`);
  return value;
}

function requireTopic(value) {
  if (!topicSet.has(value)) fail(400, 'Choose a topic from the list.');
  return value;
}

function publicProfile(user) {
  return {
    handle: user.handle, name: user.name, bio: user.bio, affiliation: user.affiliation,
    intake: user.intake, interests: JSON.parse(user.interests)
  };
}

function privateProfile(user) {
  return {
    ...publicProfile(user),
    following: list('SELECT topic FROM follows WHERE user_id = ? ORDER BY topic', user.id).map(row => row.topic)
  };
}

function sessionToken(request) {
  return request.headers.cookie?.match(/(?:^|;\s*)cad_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

function sessionUser(request) {
  const token = sessionToken(request);
  return token && read(`SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE token = ? AND expires > ?`, hash(token), Date.now());
}

function cookie(value, maxAge) {
  return 'cad_session=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + maxAge + secureCookie;
}

function newSession(response, userId) {
  const token = randomBytes(32).toString('hex');
  write('INSERT INTO sessions VALUES (?, ?, ?)', hash(token), userId, Date.now() + sessionAge * 1000);
  response.setHeader('Set-Cookie', cookie(token, sessionAge));
}

function authorise(user) {
  if (!user) fail(401, 'Sign in to do that.');
  return user.id;
}

function limit(request, area, count, identity = request.socket.remoteAddress) {
  const key = area + ':' + identity;
  const now = Date.now();
  const state = limits.get(key);
  if (!state || state.expires < now) {
    limits.set(key, { count: 1, expires: now + 60_000 });
    return;
  }
  if (state.count >= count) fail(429, 'Please wait a minute and try again.');
  state.count++;
}

async function payload(request, maximum = 16_384) {
  if (request.headers.origin && request.headers.origin !== (origin || 'http://' + request.headers.host)) {
    fail(403, 'This request must come from Canada-CAD.');
  }
  if (request.headers['sec-fetch-site'] === 'cross-site') fail(403, 'This request must come from Canada-CAD.');
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') fail(415, 'Send application/json.');
  const parts = [];
  let length = 0;
  for await (const part of request) {
    length += part.length;
    if (length > maximum) fail(413, 'Request is too large.');
    parts.push(part);
  }
  try {
    const value = JSON.parse(Buffer.concat(parts).toString());
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
    return value;
  } catch {
    fail(400, 'Invalid request data.');
  }
}

function postLink(data) {
  const value = string(data, 'link', 800);
  if (!value) return null;
  let url;
  try { url = new URL(value); }
  catch { fail(400, 'Enter a valid web link.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) fail(400, 'Use an HTTP or HTTPS link.');
  return url.href;
}

function postImage(data) {
  if (!data.image) return null;
  const match = typeof data.image === 'string' && data.image.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) fail(400, 'Choose a JPEG, PNG, or WebP image.');
  const [, format, encoded] = match;
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > maxPostImageSize) fail(413, 'Images can be up to 768 KB.');
  const valid = {
    jpeg: bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
    png: bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    webp: bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
  };
  if (!valid[format]) fail(400, 'The image does not match its file format.');
  return { bytes, mediaType: 'image/' + format, alt: string(data, 'imageAlt', 180) };
}

function json(response, result, status = 200) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(result));
}

const postQuery = `SELECT p.*, u.name AS author, u.handle,
  image.post_id IS NOT NULL AS has_image, image.alt AS image_alt,
  (SELECT COUNT(*) FROM replies WHERE post_id = p.id) AS replies,
  (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS likes,
  EXISTS(SELECT 1 FROM likes WHERE post_id = p.id AND user_id = ?) AS liked,
  EXISTS(SELECT 1 FROM bookmarks WHERE post_id = p.id AND user_id = ?) AS saved
  FROM posts p LEFT JOIN users u ON u.id = p.user_id LEFT JOIN post_images image ON image.post_id = p.id`;

function feed(query, user) {
  const filters = [];
  const params = [user?.id ?? 0, user?.id ?? 0];
  const mode = query.get('mode');
  const topic = query.get('topic');
  const sourceId = query.get('source');
  const q = query.get('q')?.trim().slice(0, 100);
  const offset = Math.min(10000, Math.max(0, parseInt(query.get('offset'), 10) || 0));
  if (mode === 'official' || mode === 'community') {
    filters.push('p.kind = ?');
    params.push(mode);
  }
  if (mode === 'university') {
    filters.push("p.kind = 'official' AND (p.source_id = 'ubc' OR (p.source_id IS NULL AND p.source IS NOT NULL))");
  }
  if (mode === 'funding') filters.push("p.kind = 'official' AND p.topic = 'Funding'");
  if (sourceId) {
    if (!sourceIds.has(sourceId)) fail(400, 'Choose a source from the monitor.');
    filters.push('p.source_id = ?');
    params.push(sourceId);
  }
  if (mode === 'saved' || mode === 'following') {
    filters.push(mode === 'saved'
      ? 'EXISTS(SELECT 1 FROM bookmarks WHERE post_id = p.id AND user_id = ?)'
      : 'EXISTS(SELECT 1 FROM follows WHERE topic = p.topic AND user_id = ?)');
    params.push(user?.id ?? 0);
  }
  if (topic) {
    filters.push('p.topic = ?');
    params.push(requireTopic(topic));
  }
  if (q) {
    filters.push(`instr(lower(coalesce(p.title, '') || ' ' || p.body || ' ' || p.topic || ' ' || coalesce(u.name, p.source, '')), lower(?)) > 0`);
    params.push(q);
  }
  const where = filters.length ? ' WHERE ' + filters.join(' AND ') : '';
  let order = 'p.created DESC, p.id DESC';
  if (mode === 'for-you' && user) {
    order = `CASE WHEN p.created >= ? AND (p.user_id = ? OR
      p.topic IN (SELECT topic FROM follows WHERE user_id = ?) OR
      p.topic IN (SELECT value FROM json_each(?))) THEN 0 ELSE 1 END, ` + order;
    params.push(new Date(Date.now() - 3 * 86_400_000).toISOString(), user.id, user.id, user.interests);
  }
  const rows = list(postQuery + where + ' ORDER BY ' + order + ' LIMIT 26 OFFSET ?', ...params, offset);
  const items = rows.slice(0, 25).map(post => feedPost(post, user));
  return { items, more: rows.length > 25 };
}

function feedPost({ user_id: owner, ...post }, user) {
  return { ...post, owned: Boolean(user && owner === user.id) };
}

const keywords = {
  'AI & ML': /\b(ai|ml|machine learning|deep learning|computer vision|federated learning)\b/i,
  Privacy: /\b(privacy|federated|fairness|private learning)\b/i,
  NLP: /\b(nlp|llm[s]?|language model[s]?|hallucination[s]?|factuality|summarization)\b/i,
  Electromagnetics: /\b(antenna[s]?|microwave[s]?|electromagnetic\w*|rf|metasurface[s]?|inverse design|ece)\b/i,
  Funding: /\b(funding|scholarship[s]?|stipend[s]?|funded|tuition|assistantship[s]?)\b/i,
  'Public health': /\b(public health|epidemiology|mph)\b/i,
  Management: /\b(business|management)\b/i
};

function findPrograms(query, user) {
  const q = query.get('q')?.trim().slice(0, 150) ?? '';
  const matchedTopics = Object.entries(keywords).filter(([, pattern]) => pattern.test(q)).map(([tag]) => tag);
  const filterTags = new Set(matchedTopics);
  const interestSet = new Set(user ? JSON.parse(user.interests) : []);
  const time = new Date();
  const canadaDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Vancouver', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(time);
  const openOnly = query.get('open') === '1';
  const province = query.get('province');
  const university = query.get('university');
  const level = query.get('level');
  const results = [];
  for (const listing of allPrograms) {
    const listingProvince = listing.city.split(', ').at(-1);
    if (province && listingProvince !== province) continue;
    if (university && institutionKey(listing.university) !== university) continue;
    if (level && (listing.level ?? 'Master’s') !== level) continue;
    const check = programChecks.get(listing.id);
    const verified = check?.deadline && check.status === 'checked';
    const program = {
      ...listing,
      province: listingProvince,
      level: listing.level ?? 'Master’s',
      ...(check?.deadline ? { deadline: check.deadline, deadlineBasis: 'Official ' + check.intake + ' international deadline' } : {}),
      verification: check ? { status: check.status, checked: check.checked, verified: Boolean(verified), changedAt: check.changedAt } : null
    };
    const searchText = [program.university, program.degree, program.city, program.advisor, program.fit, ...program.tags].join(' ').toLowerCase();
    const matched = program.tags.filter(tag => filterTags.has(tag));
    const interests = program.tags.filter(tag => interestSet.has(tag));
    if (q && !matched.length && !searchText.includes(q.toLowerCase())) continue;
    const closed = Boolean(program.deadline && program.deadline < canadaDate);
    if (openOnly && (closed || !program.deadline)) continue;
    results.push({ ...program, matched, interests, closed });
  }
  return results.sort((a, b) => a.closed - b.closed || b.matched.length - a.matched.length || b.interests.length - a.interests.length ||
    (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'));
}

async function assistantResponse(request, response, user) {
  limit(request, 'assistant', 45, 'global');
  // Render appends the connecting client address to the forwarded chain.
  const client = process.env.RENDER_EXTERNAL_URL ? request.headers['x-forwarded-for']?.split(',').at(-1)?.trim() : '';
  limit(request, 'assistant-client', 8, client || request.socket.remoteAddress);
  const body = await payload(request, 10_000);
  const message = string(body, 'message', 800, 2);
  const previous = string(body, 'previous', 800);
  const province = string(body, 'province', 2);
  if (province && !regions.some(region => region.code === province)) fail(400, 'Choose a valid province or territory.');
  const date = currentTime().slice(0, 10);
  if (assistantUsage.date !== date) assistantUsage = { date, count: 0 };
  const allowModel = assistantMode() === 'ai' && assistantRequests < 3 && assistantUsage.count < 100;
  if (allowModel) {
    assistantRequests++;
    assistantUsage.count++;
  }
  const controller = new AbortController();
  const disconnect = () => controller.abort();
  response.once('close', disconnect);
  try {
    const catalog = findPrograms(new URLSearchParams(), user).map(program => ({
      key: institutionKey(program.university), title: program.degree, level: program.level, province: program.province,
      university: program.university, city: program.city, url: program.url, tags: program.tags,
      advisor: program.advisor, fit: program.fit, advisorUrl: program.advisorUrl,
      fundingUrl: program.fundingUrl, tuitionUrl: program.tuitionUrl, tuition: program.tuition,
      deadline: program.deadline, verified: program.verification?.verified
    }));
    const updates = list("SELECT title, url, source, topic, created FROM posts WHERE kind = 'official' ORDER BY created DESC LIMIT 150");
    const result = await studyAnswer({ message, previous, province }, {
      allowModel, schools: universities, programs: catalog, updates,
      topic: text => ['Electromagnetics', 'NLP', 'Privacy', 'Public health', 'Management', 'AI & ML'].find(tag => keywords[tag].test(text))
    }, controller.signal);
    if (!controller.signal.aborted) json(response, result);
  } finally {
    response.off('close', disconnect);
    if (allowModel) assistantRequests--;
  }
}

async function api(request, response, url) {
  const path = url.pathname;
  const user = publicPreview ? null : sessionUser(request);
  if (request.method === 'GET') {
    if (path === '/api/bootstrap') {
      return json(response, {
        me: user ? privateProfile(user) : null,
        topics,
        sources: newsSources.map(sourceState),
        collection: collectionState(),
        aiEnabled: aiEnabled(),
        assistantMode: assistantMode(),
        publicPreview
      });
    }
    if (path === '/api/feed') return json(response, feed(url.searchParams, user));
    if (path === '/api/programs') return json(response, findPrograms(url.searchParams, user));
    if (path === '/api/universities') {
      const metadata = { regions, checked: irccDirectory.checked, dliSource, programFinder, rankingSource, rankingEdition };
      if (url.searchParams.get('mode') === 'regions') return json(response, metadata);
      return json(response, { ...metadata, institutions: universities.map(school => ({
        ...school, programCount: programsFor(school.key, school.province).length
      })) });
    }
    if (path === '/api/plans') {
      return json(response, list('SELECT program_id, stage, notes, draft FROM plans WHERE user_id = ?', authorise(user)));
    }
    const attachment = path.match(/^\/api\/posts\/(\d+)\/image$/);
    if (attachment) {
      const image = read('SELECT media_type, bytes FROM post_images WHERE post_id = ?', attachment[1]);
      if (!image) fail(404, 'Image not found.');
      response.writeHead(200, { 'Content-Type': image.media_type, 'Cache-Control': 'no-store' });
      return response.end(image.bytes);
    }
    const shared = path.match(/^\/api\/posts\/(\d+)$/);
    if (shared) {
      const id = user?.id ?? 0;
      const post = read(postQuery + ' WHERE p.id = ?', id, id, shared[1]);
      if (!post) fail(404, 'Post not found.');
      return json(response, feedPost(post, user));
    }
    if (path === '/api/members') {
      const query = url.searchParams.get('q')?.trim().slice(0, 100) ?? '';
      return json(response, list(`SELECT * FROM users WHERE instr(lower(name || ' ' || handle || ' ' || affiliation || ' ' || interests || ' ' || bio), lower(?)) > 0
        ORDER BY id DESC LIMIT 50`, query).map(publicProfile));
    }
    const profileMatch = path.match(/^\/api\/members\/([a-z0-9_]{3,24})$/);
    if (profileMatch) {
      const profile = read('SELECT * FROM users WHERE handle = ?', profileMatch[1]);
      if (!profile) fail(404, 'Profile not found.');
      return json(response, publicProfile(profile));
    }
    const thread = path.match(/^\/api\/posts\/(\d+)\/replies$/);
    if (thread) {
      const replies = list(`SELECT r.id, r.body, r.created, u.name, u.handle, r.user_id = ? AS owned
        FROM replies r JOIN users u ON u.id = r.user_id WHERE r.post_id = ?
        ORDER BY r.id DESC LIMIT 200`, user?.id ?? 0, thread[1]);
      return json(response, replies.reverse());
    }
    fail(404, 'Page not found.');
  }
  if (request.method !== 'POST') fail(405, 'Method not allowed.');
  if (path === '/api/assistant') return assistantResponse(request, response, user);
  if (publicPreview) fail(403, 'This public preview supports browsing only.');

  const isAuth = path === '/api/register' || path === '/api/login';
  limit(request, isAuth ? 'auth' : 'write', isAuth ? 10 : 90);
  const createsPost = path === '/api/posts';
  if (createsPost) {
    authorise(user);
    limit(request, 'publish', 12);
  }
  const data = await payload(request, createsPost ? Math.ceil(maxPostImageSize * 4 / 3) + 16_384 : undefined);
  if (isAuth) {
    const email = string(data, 'email', 254, 5).toLowerCase();
    const password = typeof data.password === 'string' ? data.password : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10 || password.length > 128) {
      fail(400, 'Enter a valid email and a password of 10–128 characters.');
    }
    if (path === '/api/register') {
      const handle = string(data, 'handle', 24, 3).toLowerCase();
      const name = string(data, 'name', 64, 2);
      if (!/^[a-z0-9_]+$/.test(handle)) fail(400, 'Use letters, numbers, or underscores in your username.');
      const salt = randomBytes(16).toString('hex');
      const key = await deriveKey(password, salt, 64);
      if (read('SELECT id FROM users WHERE email = ? OR handle = ?', email, handle)) fail(409, 'That email or username is in use.');
      const id = write('INSERT INTO users(handle,email,password,name,created) VALUES (?,?,?,?,?)',
        handle, email, salt + ':' + key.toString('hex'), name, currentTime()).lastInsertRowid;
      newSession(response, id);
      return json(response, privateProfile(read('SELECT * FROM users WHERE id = ?', id)), 201);
    }

    const account = read('SELECT * FROM users WHERE email = ?', email);
    const [salt, expected] = account?.password.split(':') ?? ['00000000000000000000000000000000', '0'.repeat(128)];
    const key = await deriveKey(password, salt, 64);
    if (!timingSafeEqual(key, Buffer.from(expected, 'hex')) || !account) fail(401, 'Email or password is incorrect.');
    newSession(response, account.id);
    return json(response, privateProfile(account));
  }

  if (path === '/api/logout') {
    const token = sessionToken(request);
    if (token) write('DELETE FROM sessions WHERE token = ?', hash(token));
    response.setHeader('Set-Cookie', cookie('', 0));
    return json(response, { ok: true });
  }

  const userId = authorise(user);
  const plan = path.match(/^\/api\/plans\/([a-z-]+)$/);
  if (plan) {
    const program = plan[1];
    if (!programIds.has(program)) fail(404, 'Program not found.');
    if (data.remove === true) write('DELETE FROM plans WHERE user_id = ? AND program_id = ?', userId, program);
    else {
      if (!planStages.has(data.stage)) fail(400, 'Choose an application stage.');
      const notes = string(data, 'notes', 2000);
      const draft = string(data, 'draft', 4000);
      write(`INSERT INTO plans VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, program_id)
        DO UPDATE SET stage = excluded.stage, notes = excluded.notes, draft = excluded.draft`, userId, program, data.stage, notes, draft);
    }
    return json(response, { ok: true });
  }
  if (path === '/api/profile') {
    const name = string(data, 'name', 64, 2);
    const affiliation = string(data, 'affiliation', 100);
    const bio = string(data, 'bio', 420);
    const intake = string(data, 'intake', 36);
    if (!Array.isArray(data.interests) || data.interests.length > topics.length) fail(400, 'Choose interests from the topic list.');
    const interests = [...new Set(data.interests.map(requireTopic))];
    write('UPDATE users SET name = ?, affiliation = ?, bio = ?, intake = ?, interests = ? WHERE id = ?',
      name, affiliation, bio, intake, JSON.stringify(interests), userId);
    return json(response, privateProfile(read('SELECT * FROM users WHERE id = ?', userId)));
  }
  if (path === '/api/follow') {
    const topic = requireTopic(data.topic);
    if (data.active === false) write('DELETE FROM follows WHERE user_id = ? AND topic = ?', userId, topic);
    else write('INSERT OR IGNORE INTO follows VALUES (?, ?)', userId, topic);
    return json(response, privateProfile(user));
  }
  if (path === '/api/posts') {
    const body = string(data, 'body', 1600, 1);
    const topic = requireTopic(data.topic);
    const link = postLink(data);
    const image = postImage(data);
    db.exec('BEGIN IMMEDIATE');
    let id;
    try {
      id = write(`INSERT INTO posts(user_id, kind, body, topic, created, link_url) VALUES (?, 'community', ?, ?, ?, ?)`,
        userId, body, topic, currentTime(), link).lastInsertRowid;
      if (image) write('INSERT INTO post_images VALUES (?, ?, ?, ?)', id, image.mediaType, image.bytes, image.alt);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return json(response, { id }, 201);
  }
  const action = path.match(/^\/api\/posts\/(\d+)\/(like|save|replies|delete|report)$/);
  if (action) {
    const [, id, name] = action;
    const post = read('SELECT * FROM posts WHERE id = ?', id);
    if (!post) fail(404, 'Post not found.');
    if (name === 'like' || name === 'save') {
      const table = name === 'like' ? 'likes' : 'bookmarks';
      if (data.active === false) write('DELETE FROM ' + table + ' WHERE post_id = ? AND user_id = ?', id, userId);
      else write('INSERT OR IGNORE INTO ' + table + ' VALUES (?, ?)', id, userId);
    }
    if (name === 'replies') {
      const body = string(data, 'body', 700, 1);
      write('INSERT INTO replies(post_id, user_id, body, created) VALUES (?, ?, ?, ?)', id, userId, body, currentTime());
    }
    if (name === 'delete') {
      if (post.user_id !== userId) fail(403, 'Only the author can delete this post.');
      write('DELETE FROM posts WHERE id = ?', id);
    }
    if (name === 'report') {
      const reason = string(data, 'reason', 320, 8);
      write('INSERT OR IGNORE INTO reports VALUES (?, ?, ?, ?)', id, userId, reason, currentTime());
    }
    return json(response, { ok: true });
  }
  const reply = path.match(/^\/api\/replies\/(\d+)\/delete$/);
  if (reply) {
    const result = write('DELETE FROM replies WHERE id = ? AND user_id = ?', reply[1], userId);
    if (!result.changes) fail(404, 'Your reply was not found.');
    return json(response, { ok: true });
  }
  fail(404, 'Page not found.');
}

const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (request, response) => {
  response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'");
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    const url = new URL(request.url, 'http://localhost');
    if (request.method === 'GET' && url.pathname === '/healthz') return json(response, { status: 'ok' });
    if (url.pathname.startsWith('/api/')) return await api(request, response, url);
    const file = Object.hasOwn(staticFiles, url.pathname) && staticFiles[url.pathname];
    if (!file || request.method !== 'GET') return json(response, { error: 'Page not found.' }, 404);
    const content = await readFile(new URL('./public/' + file[0], import.meta.url));
    response.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-cache' });
    response.end(content);
  } catch (error) {
    if (!error.status) console.error(error);
    if (!response.headersSent) json(response, { error: error.status ? error.message : 'Something went wrong. Try again.' }, error.status || 500);
    else response.end();
  }
});

setInterval(() => {
  const now = Date.now();
  for (const [key, value] of limits) if (value.expires < now) limits.delete(key);
  write('DELETE FROM sessions WHERE expires <= ?', now);
}, 60_000).unref();

if (process.env.DISABLE_NEWS_SYNC !== '1') {
  async function scheduleNews(force = false) {
    try {
      const current = await syncSnapshot();
      if (!current) await syncNews(force);
    } catch (error) {
      console.warn('Collection refresh:', error.message);
    } finally {
      const seconds = snapshotUrl ? 90 : newsSources.some(source => sourceState(source).status === 'retry') ? 300 : 1800;
      setTimeout(scheduleNews, seconds * 1000).unref();
    }
  }
  setTimeout(() => scheduleNews(true), 600).unref();
}

server.listen(Number(process.env.PORT || 3000), process.env.HOST || '0.0.0.0', () => {
  console.info('Canada-CAD is listening on port ' + server.address().port);
});
