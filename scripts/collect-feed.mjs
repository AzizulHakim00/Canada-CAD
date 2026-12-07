import { readFile, rename, writeFile } from 'node:fs/promises';
import { collect } from '../collection.mjs';

const branch = 'public-feed';
const snapshotPath = 'feed-snapshot.json';
const [mode, destination = snapshotPath] = process.argv.slice(2);

async function localSnapshot() {
  let previous;
  try { previous = JSON.parse(await readFile(destination, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const next = await collect(previous);
  const temporary = destination + '.tmp';
  await writeFile(temporary, JSON.stringify(next, null, 2) + '\n');
  await rename(temporary, destination);
  return next;
}

async function publishSnapshot() {
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!/^[\w-]+\/[\w.-]+$/.test(repository ?? '') || !token) throw new Error('Missing GitHub repository or workflow token.');
  const url = 'https://api.github.com/repos/' + repository + '/contents/' + snapshotPath;
  const headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28' };
  const check = await fetch(url + '?ref=' + branch, { headers, redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!check.ok && check.status !== 404) throw new Error('Reading the feed branch failed with HTTP ' + check.status);
  const saved = check.ok ? await check.json() : null;
  const previous = saved ? JSON.parse(Buffer.from(saved.content, 'base64').toString('utf8')) : null;
  const next = await collect(previous);
  const update = await fetch(url, {
    method: 'PUT', headers, redirect: 'error', signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      branch, ...(saved ? { sha: saved.sha } : {}), message: 'Refresh public admissions and news feed',
      content: Buffer.from(JSON.stringify(next, null, 2) + '\n').toString('base64')
    })
  });
  if (!update.ok) throw new Error('Publishing the feed branch failed with HTTP ' + update.status);
  return next;
}

if (!['--local', '--publish'].includes(mode)) {
  throw new Error('Use --local [output file] or --publish.');
}
const snapshot = await (mode === '--publish' ? publishSnapshot() : localSnapshot());
const summary = snapshot.sources.map(row => row.id + ': ' + row.items.length + ' (' + row.status + ')');
const checked = snapshot.programs.filter(row => row.checked).length;
const deadlines = snapshot.programs.filter(row => row.deadline).length;
console.log(summary.join(', ') + ' | Programs checked: ' + checked + '/' + snapshot.programs.length + ' | Dates verified: ' + deadlines);
if (!snapshot.sources.some(source => source.status === 'checked')) {
  throw new Error('All publisher checks failed. Last available entries were retained.');
}
