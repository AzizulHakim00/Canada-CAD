import { mountAssistant } from './assistant.js';
import { exploreHero, mountUniversities } from './universities.js';

const main = document.querySelector('main');
const dialog = document.querySelector('#dialog');
const search = document.querySelector('#query');
const toast = document.querySelector('#toast');
const state = {
  me: null, sources: [], collection: null, aiEnabled: false, publicPreview: false, topics: [], programs: [], posts: [], plans: [], page: 'feed', handle: '',
  mode: 'for-you', topic: '', sourceFilter: '', query: '', openOnly: false, shortlistOnly: false, version: 0, more: false
};
const programFilters = { province: '', university: '', level: '', route: '' };
const openThreads = new Set();
const planStages = ['Shortlisted', 'Preparing', 'Submitted', 'Decision received'];
const dates = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const dateParts = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const escapeMap = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
let toastTimer;
let seenUpdates = '';
try { seenUpdates = localStorage.getItem('cad-seen-updates') ?? ''; } catch {}

const icons = {
  spark: '<path d="M12 2c.8 5.8 3 8 8 9-5 1-7.2 3.2-8 9-.8-5.8-3-8-8-9 5-1 7.2-3.2 8-9Zm7 13v6m-3-3h6M5 3v4M3 5h4"/>',
  brand: '<path fill="currentColor" stroke="none" d="m12 1 2.1 4.8 2-1.1-.8 6.3 3.2-3.4.5 1.6 3.8-.6-1.1 4 1.7.8-5.8 4.5.6 2.2-5.7-.8.1 4h-1.2l.1-4-5.7.8.6-2.2-5.8-4.5 1.7-.8-1.1-4 3.8.6.5-1.6 3.2 3.4-.8-6.3 2 1.1L12 1Z"/>',
  home: '<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3Z"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6 6-2Z"/>',
  signal: '<circle cx="12" cy="12" r="1"/><path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2"/>',
  bookmark: '<path d="M6 4h12v16l-6-4-6 4V4Z"/>',
  edit: '<path d="m16 4 4 4M4 20l4-.8L21 6l-3-3L5 16l-1 4Zm0 0h15"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  government: '<path d="m3 8 9-5 9 5M5 9h14M6 11v6m4-6v6m4-6v6m4-6v6M4 20h16"/>',
  funding: '<path d="M10 4h4v16h-4m6-12H9a2 2 0 0 0 0 4h6a2 2 0 0 1 0 4H7"/>',
  university: '<path d="m2 9 10-5 10 5-10 5-10-5Zm4 2v6l6 3 6-3v-6m4-2v6"/>',
  calendar: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 4v4m8-4v4M4 11h16"/>',
  heart: '<path d="M12 20S4 15.4 4 10a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 5.4-8 10-8 10Z"/>',
  reply: '<path d="M20 11a8 8 0 0 1-8 8 9 9 0 0 1-4-.9L4 20l1.2-4A8 8 0 1 1 20 11Z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.4 6.7-3.8m-6.7 7 6.7 3.8"/>',
  filters: '<path d="M4 7h16M7 12h10m-7 5h4"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0v5l2 4H4l2-4V8Zm4 12a2 2 0 0 0 4 0"/>',
  media: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 18 5-5 3 3 3-4 6 6"/>',
  topic: '<path d="M5 20v-5m7 5V5m7 15V9"/>',
  link: '<path d="m10 14 4-4m-6 6-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1"/>',
  menu: '<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  verified: '<path fill="currentColor" stroke="none" d="m12 1 2.6 2 3.4.2 1.3 3 2.7 2-1 3.1 1 3.3-2.7 1.8-1.3 3-3.4.2-2.6 2-2.6-2-3.4-.2-1.3-3L2 14.6l1-3.3L2 8.2l2.7-2 1.3-3 3.4-.2L12 1Z"/><path stroke="white" d="m8.2 11.6 2.4 2.4 5.1-5.1"/>'
};

function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
}

for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
for (const element of document.querySelectorAll('.side-nav a')) element.setAttribute('aria-label', element.textContent.trim());

const studyAssistant = mountAssistant(icon);

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => escapeMap[character]);
}

function initial(name = '?') {
  return [...name.trim()][0]?.toUpperCase() || '?';
}

function formatDate(value) {
  return dates.format(new Date(value));
}

function age(value) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  return formatDate(value);
}

function memberAvatar(person) {
  return '<span class="avatar' + (person ? '' : ' guest-avatar') + '" aria-hidden="true">' +
    (person ? esc(initial(person.name)) : icon('people')) + '</span>';
}

function sourceAvatar(group, sourceId) {
  const symbol = group === 'government' ? '<span class="flag-icon">' + icon('brand') + '</span>'
    : group === 'funding' ? icon('brand') : sourceId === 'ubc' ? '<span class="ubc-mark">UBC</span>' : icon('university');
  return '<span class="avatar ' + esc(group) + '" aria-hidden="true">' + symbol + '</span>';
}

function notify(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

async function api(path, body) {
  const response = await fetch('/api/' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The request failed.');
  return data;
}

function link(url, label, className = '') {
  return '<a class="' + className + ' external" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>';
}

function tag(topic) {
  return '<button type="button" class="tag" data-action="topic" data-topic="' + esc(topic) + '">' + esc(topic) + '</button>';
}

function hero(title, description) {
  return '<section class="hero"><h1>' + esc(title) + '</h1><p>' + esc(description) + '</p></section>';
}

function deadlineTile(program) {
  const parts = Object.fromEntries(dateParts.formatToParts(new Date(program.deadline + 'T12:00:00Z')).map(part => [part.type, part.value]));
  return `<a class="deadline" href="${esc(program.url)}" target="_blank" rel="noopener noreferrer">
    <div class="date" aria-hidden="true"><small>${esc(parts.month)}</small><span>${esc(parts.day)}</span></div>
    <div><strong>${esc(program.university)}</strong><span class="small">${esc(program.degree)}</span>
    <time class="small" datetime="${esc(program.deadline)}">${esc(formatDate(program.deadline))}</time></div>${icon('chevron')}
  </a>`;
}

function rails() {
  const following = state.me?.following ?? [];
  const account = document.querySelector('#account');
  account.hidden = state.publicPreview;
  account.className = state.me ? 'account-avatar' : 'primary';
  account.setAttribute('aria-label', state.me ? 'Your account' : 'Join community');
  account.innerHTML = state.me ? memberAvatar(state.me) : 'Join community';
  document.querySelector('#sign-in').hidden = Boolean(state.me) || state.publicPreview;
  document.querySelector('.left-action').hidden = state.publicPreview;
  const followingList = document.querySelector('#following');
  followingList.hidden = following.length === 0;
  followingList.innerHTML = '<h2>Followed topics</h2>' +
    following.map(topic => '<button class="text-button followed" data-action="topic" data-topic="' + esc(topic) + '"># ' + esc(topic) + '</button>').join('');
  const highlights = ['Admissions', 'Funding', 'Study permits', 'Research news', 'Research openings', 'Campus life'];
  document.querySelector('#topics').innerHTML = '<h2>Explore topics</h2><div class="rail-topics">' +
    highlights.filter(topic => state.topics.includes(topic)).map(tag).join('') + '</div>';
  const upcoming = state.programs.filter(program => program.deadline && !program.closed).sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 3);
  document.querySelector('#deadlines').innerHTML = '<div class="rail-heading"><h2>Upcoming deadlines</h2><a href="#opportunities" class="more" aria-label="View all opportunities">View all →</a></div>' + (upcoming.length
    ? '<div class="rail-list">' + upcoming.map(deadlineTile).join('') + '</div>'
    : '<p class="small">Browse the directory for published dates.</p>');
  document.querySelector('#source-status').innerHTML = '<div class="rail-heading"><h2>Source monitor</h2><a href="#sources" class="more" aria-label="View all sources">View all →</a></div><div class="rail-list">' +
    state.sources.map(source => `<div class="source-row">${sourceAvatar(source.group, source.id)}
      <div><strong>${esc(source.name)}</strong><p class="small">${esc(source.label)}</p></div>
      <div class="source-status small"><span class="dot ${esc(source.status)}" aria-hidden="true"></span>
      ${source.status === 'checked' && source.checked ? 'Checked ' + esc(age(source.checked).toLowerCase()) : esc(sourceStatus(source))}</div>
    </div>`).join('') + '</div>';
  document.querySelector('#update-indicator').hidden = !state.sources.some(source => source.total) || sourceSignature() === seenUpdates;
}

function sourceSignature() {
  return state.sources.map(source => source.id + ':' + source.total).join('|');
}

function sourceStatus(source) {
  return { checked: 'Checked', retry: 'Retry pending', scheduled: 'First check pending', paused: 'Refresh paused', preview: 'Preview snapshot' }[source.status] ?? 'Waiting';
}

function composerTool(action, label, glyph) {
  return `<button type="button" class="icon-button" data-action="${action}" aria-label="${label}" title="${label}">${icon(glyph)}</button>`;
}

function composer() {
  if (state.publicPreview) return '<p class="panel composer small">Public preview · Browse official updates, programs, and sources. Community posting is paused.</p>';
  if (!state.me) {
    return `<section class="panel composer"><div class="composer-row">${memberAvatar(null)}
      <div class="composer-field"><button class="guest-invite" data-action="login">Share an update</button>
        <div class="composer-tools">${composerTool('login', 'Sign in to attach an image', 'media')}${composerTool('login', 'Sign in to choose a topic', 'topic')}${composerTool('login', 'Sign in to attach a link', 'link')}</div>
      </div><button class="primary" data-action="login">Post</button></div></section>`;
  }
  return `<form id="composer" class="panel composer" data-form="post">
    <div class="composer-row">${memberAvatar(state.me)}
      <div class="composer-field"><label class="sr-only" for="post-body">Share an update</label>
        <textarea id="post-body" name="body" rows="1" required maxlength="1600" placeholder="Share an update"></textarea>
        <div class="composer-tools">${composerTool('attach-image', 'Attach an image', 'media')}${composerTool('pick-topic', 'Choose a topic', 'topic')}${composerTool('attach-link', 'Attach a link', 'link')}</div>
      </div><button type="submit" class="primary">Post</button>
    </div>
    <div class="composer-options" id="composer-options" hidden>
      <label id="post-topic-label" hidden>Post topic<select name="topic">${state.topics.map(topic => '<option>' + esc(topic) + '</option>').join('')}</select></label>
      <label id="post-link-label" hidden>Link<input name="link" type="url" placeholder="https://…" maxlength="800"></label>
      <input id="post-image" name="imageFile" type="file" accept="image/jpeg,image/png,image/webp" hidden>
      <div id="post-image-info" hidden><span id="post-image-name" class="attachment-name small"></span> <button type="button" class="text-button" data-action="remove-attachment">Remove</button>
        <label>Image description<input name="imageAlt" maxlength="180" placeholder="Describe the image for readers"></label>
      </div>
    </div>
  </form>`;
}

function card(post, featured = false) {
  const official = post.kind === 'official';
  const name = official ? post.source : post.author;
  const selected = state.sources.find(source => source.id === post.source_id);
  const group = official ? selected?.group ?? 'university' : '';
  const label = { government: 'Government', funding: 'Scholarship publisher', university: 'University' }[group] ?? 'Community';
  const role = official
    ? '<strong>' + esc(name) + '</strong><span class="verified" role="img" aria-label="Publisher source" title="Publisher source">' + icon('verified') + '</span>'
    : '<a href="#people/' + esc(post.handle) + '">' + esc(name) + '</a>';
  const posted = new Date(post.created);
  return `<article class="panel entry" id="post-${post.id}">
    <div class="entry-top">
      ${official ? sourceAvatar(group, post.source_id) : memberAvatar({ name })}
      <div class="entry-author"><div class="meta">${role}</div>
        <div class="entry-meta">${label} <span aria-hidden="true">·</span> <time datetime="${esc(post.created)}" title="${esc(formatDate(posted))}">${esc(age(post.created))}</time></div>
      </div>
      <details class="post-menu"><summary class="icon-button" aria-label="Post options">${icon('menu')}</summary>
        <div class="post-menu-items">
          <button class="text-button" data-action="like" data-id="${post.id}" aria-pressed="${Boolean(post.liked)}"><span>Like ${post.likes}</span></button>
          <button class="text-button" data-action="topic" data-topic="${esc(post.topic)}">More on ${esc(post.topic)}</button>
          ${post.owned ? '<button class="text-button" data-action="delete" data-id="' + post.id + '">Delete post</button>' : ''}
          ${!official && !post.owned ? '<button class="text-button" data-action="report" data-id="' + post.id + '">Report post</button>' : ''}
        </div>
      </details>
    </div>
    ${post.title ? '<h2>' + esc(post.title) + '</h2>' : ''}
    ${post.body ? '<p class="entry-body">' + esc(post.body) + '</p>' : ''}
    ${post.brief ? '<p class="brief small"><strong>AI brief</strong> ' + esc(post.brief) + '</p>' : ''}
    ${featured ? `<figure class="entry-photo"><img src="/ubc-campus.jpg" alt="UBC’s clock tower and campus in autumn" width="960" height="629" decoding="async">
      <figcaption>UBC campus · ${link('https://commons.wikimedia.org/wiki/File:Fall_Clock_Tower.jpg', 'Taylor Lee Chapman')} · ${link('https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 3.0')}</figcaption></figure>` : ''}
    ${post.has_image ? '<figure class="entry-photo uploaded"><img loading="lazy" src="/api/posts/' + post.id + '/image" alt="' + esc(post.image_alt || 'Image attached to this post') + '"></figure>' : ''}
    ${post.url ? link(post.url, 'Read original', 'source-link') : ''}
    ${post.link_url ? link(post.link_url, 'Open attached link', 'source-link') : ''}
    <div class="entry-controls">
      <button class="text-button" data-action="thread" data-id="${post.id}" aria-expanded="false" aria-controls="thread-${post.id}">${icon('reply')} ${post.replies ? post.replies + (post.replies === 1 ? ' reply' : ' replies') : 'Reply'}</button>
      <button class="text-button" data-action="save" data-id="${post.id}" aria-pressed="${Boolean(post.saved)}">${icon('bookmark')} <span>${post.saved ? 'Saved' : 'Save'}</span></button>
      <button class="text-button" data-action="share" data-id="${post.id}">${icon('share')} Share</button>
    </div>
    <div class="thread" id="thread-${post.id}" hidden></div>
  </article>`;
}

function feedQuery(offset = 0) {
  return 'feed?' + new URLSearchParams({
    mode: state.page === 'saved' ? 'saved' : state.mode, topic: state.topic, q: state.query,
    source: state.page === 'saved' ? '' : state.sourceFilter, offset
  });
}

function renderEntries() {
  const container = document.querySelector('#entries');
  if (!container) return;
  const message = state.page === 'saved' ? 'Save a post to find it here later.' : 'No posts match this view.';
  const featured = state.posts.find(post => post.source_id === 'ubc')?.id;
  container.innerHTML = state.posts.length ? state.posts.map(post => card(post, post.id === featured)).join('') : '<p class="panel empty">' + message + '</p>';
  document.querySelector('#new-posts').hidden = true;
  document.querySelector('#load-more').hidden = !state.more;
  for (const id of openThreads) if (document.querySelector('#thread-' + id)) loadThread(id).catch(error => notify(error.message));
}

async function loadFeed(append = false) {
  const version = ++state.version;
  if (state.page === 'post') {
    const post = await api('posts/' + encodeURIComponent(state.handle));
    if (version !== state.version) return;
    state.posts = [post];
    state.more = false;
    renderEntries();
    return;
  }
  const data = await api(feedQuery(append ? state.posts.length : 0));
  if (version !== state.version) return;
  const previous = append ? new Set(state.posts.map(post => post.id)) : new Set();
  state.posts = (append ? state.posts : []).concat(data.items.filter(post => !previous.has(post.id)));
  state.more = data.more;
  renderEntries();
}

function renderSharedPost() {
  main.innerHTML = '<div class="filters"><a href="#feed">← Back to feed</a></div>' +
    '<div class="entries" id="entries" aria-live="polite"><p class="loading">Loading post…</p></div>' +
    '<button id="new-posts" hidden></button><button id="load-more" hidden></button>';
  openThreads.add(state.handle);
  return loadFeed();
}

function renderFeed(saved = false) {
  const tabs = [['for-you', 'For you'], ['official', 'Official'], ['university', 'Universities'], ['funding', 'Funding'], ['following', 'Following']];
  const sourceName = state.sources.find(source => source.id === state.sourceFilter)?.name;
  main.innerHTML = (saved
    ? hero('Bookmarks', 'Return to the updates and discussions you saved.')
    : '<h1 class="feed-title">Study Feed</h1>') +
    (saved ? '' : '<div class="tabs" role="group" aria-label="Feed filters">' + tabs.map(([mode, label]) =>
      '<button type="button" data-action="mode" data-mode="' + mode + '" aria-pressed="' + (state.mode === mode) + '">' + label + '</button>').join('') +
      '<button type="button" class="topics-button" data-action="topics">' + icon('filters') + ' Topics</button></div>' + composer()) +
    (state.mode === 'community' && !saved ? '<div class="filters"><span class="badge">Community posts</span><button class="text-button" data-action="clear-source">Show all</button></div>' : '') +
    (sourceName && !saved ? '<div class="filters"><span class="badge">' + esc(sourceName) + '</span><button class="text-button" data-action="clear-source">Clear source</button></div>' : '') +
    (state.topic ? '<div class="filters"><span class="small">Topic ' + esc(state.topic) + '</span><button class="text-button" data-action="clear-topic">Clear topic</button></div>' : '') +
    '<button id="new-posts" class="secondary new-posts" data-action="refresh" hidden>Show new updates</button>' +
    '<div class="entries" id="entries" aria-live="polite"><p class="loading">Loading posts…</p></div>' +
    '<button id="load-more" class="secondary show-more" data-action="more" hidden>Load older posts</button>';
  if ((saved || state.mode === 'following') && !state.me) {
    document.querySelector('#entries').innerHTML = state.publicPreview
      ? '<p class="panel empty">Open the public Study Feed to browse updates.</p>'
      : '<p class="panel empty">Sign in to see your personal feed. <button class="text-button" data-action="login">Sign in</button></p>';
    return Promise.resolve();
  }
  return loadFeed();
}

function renderSources() {
  const filtered = state.sources.filter(source => (source.name + ' ' + source.label).toLowerCase().includes(state.query.toLowerCase()));
  const collector = state.collection;
  const scheduled = collector?.mode === 'scheduled';
  const status = scheduled ? (collector.published
    ? 'Last published ' + age(collector.published).toLowerCase() + ' · ' + collector.checking + ' program pages monitored · ' + collector.verifiedDates + ' directly verified deadlines.'
    : 'Waiting for the first scheduled snapshot. Publisher checks continue when the site is awake.')
    : 'Publisher checks run every 30 minutes while the app is running.';
  main.innerHTML = hero('Source monitor', 'Track the publishers that supply automated feed updates.') +
    `<div class="panel composer small"><strong>${scheduled ? 'Scheduled collection · Every 30 minutes' : 'Refresh schedule'}</strong>
    <p>${esc(status)}${state.aiEnabled ? ' AI briefs are enabled.' : ''}</p></div>` +
    '<div class="entries">' + filtered.map(source => `<article class="panel source-detail">
      <div class="source-row">${sourceAvatar(source.group, source.id)}
        <div><strong>${esc(source.name)}</strong><div class="small">${esc(source.label)}</div></div>
        <div class="source-status small"><span class="dot ${esc(source.status)}"></span> ${esc(sourceStatus(source))}</div></div>
      <p class="small">${source.total} ${source.total === 1 ? 'post' : 'posts'} in the feed${source.checked ? ' · Last successful check ' + esc(formatDate(source.checked)) : ''}</p>
      <div class="program-links">
        <button class="secondary" data-action="source-filter" data-source="${esc(source.id)}">View posts</button>
        ${link(source.url, 'Publisher website', 'source-link')}
      </div></article>`).join('') + (filtered.length ? '' : '<p class="panel empty">No matching sources.</p>') + '</div>';
}
function programCard(program) {
  const why = [...new Set([...program.matched, ...program.interests])];
  const plan = state.plans.find(item => item.program_id === program.id);
  return `<article class="panel program">
    <div class="meta"><span class="small">${esc(program.city)}</span>${program.closed ? '<span class="badge">Published date passed</span>' : ''}</div>
    <h2>${esc(program.university)}</h2>
    <h3>${esc(program.degree)}</h3>
    <div class="small">${program.deadline
      ? '<strong>' + esc(formatDate(program.deadline)) + '</strong> · ' + esc(program.deadlineBasis)
      : 'Check the official program page for intake dates and international admission requirements.'}</div>
    ${program.verification?.verified ? '<p class="small">Confirmed on the official page · ' + esc(age(program.verification.checked)) + '</p>' :
      program.verification?.status === 'review' ? '<p class="small"><strong>Check the official page before applying.</strong> The admissions information has changed or could not be verified.</p>' :
      program.verification?.status === 'retry' ? '<p class="small">The last automated check could not reach the university page.</p>' : ''}
    <p>${esc(program.summary)}</p>
    ${program.advisor ? '<p class="small"><strong>Supervisor lead</strong> ' + link(program.advisorUrl, program.advisor) + ' · ' + esc(program.fit) + ' Recruiting status unconfirmed.</p>' : ''}
    ${program.tuition ? '<p class="small"><strong>Tuition</strong> ' + esc(program.tuition) + '</p>' : ''}
    ${why.length ? '<p class="small"><strong>Matching topics</strong> ' + esc(why.join(', ')) + '</p>' : ''}
    <div class="tags">${program.tags.map(tag).join('')}</div>
    <div class="program-links">${link(program.url, 'Program details')}
      ${program.tuitionUrl ? link(program.tuitionUrl, 'Tuition schedule') : ''}
      ${program.fundingUrl ? link(program.fundingUrl, 'Funding information') : ''}
    </div>
    <div class="program-links">
      <button class="secondary" data-action="plan" data-id="${esc(program.id)}">${plan ? esc(plan.stage) + ' · Open plan' : 'Plan application'}</button>
    </div>
  </article>`;
}

async function loadPrograms() {
  const version = ++state.version;
  const [programs, plans] = await Promise.all([
    api('programs?' + new URLSearchParams({ q: state.query, open: Number(state.openOnly),
      province: programFilters.province, university: programFilters.university, level: programFilters.level })),
    state.me ? api('plans') : []
  ]);
  if (version !== state.version) return;
  state.plans = plans;
  const visible = state.shortlistOnly ? programs.filter(program => plans.some(plan => plan.program_id === program.id)) : programs;
  document.querySelector('#program-results').innerHTML = visible.length
    ? visible.map(programCard).join('')
    : '<p class="panel empty">' + (state.shortlistOnly ? 'No saved applications match these filters.' :
      'No matches in the current directory. Try a topic such as privacy, NLP, funding, or antenna design.') + '</p>';
}

async function renderUniversities() {
  const version = state.version;
  main.innerHTML = '<p class="loading">Loading universities and the map…</p>';
  const [directory, shapes] = await Promise.all([api('universities'), fetch('/canada-map.json').then(response => {
    if (!response.ok) throw new Error('The map could not be loaded.');
    return response.json();
  })]);
  if (version === state.version) mountUniversities(main, directory, shapes, state.query, new URLSearchParams(location.hash.split('?')[1]));
}

async function renderPrograms() {
  const version = state.version;
  const directory = await api('universities?mode=regions');
  if (version !== state.version) return;
  main.innerHTML = exploreHero('Find graduate opportunities', 'Explore programs, application deadlines, and research opportunities across Canada.', 'programs') +
    `<form class="panel match-form" data-form="match">
      <label for="research-query">Search the opportunity directory</label>
      <div class="match-row"><input id="research-query" name="query" placeholder="Try federated learning, NLP, or antenna design" maxlength="150" value="${esc(state.query)}"><button type="submit" class="primary">Find matches</button></div>
      <div class="match-row">
        <label>Province or territory<select name="province"><option value="">All of Canada</option>${directory.regions.map(region => '<option value="' + esc(region.code) + '" ' + (programFilters.province === region.code ? 'selected' : '') + '>' + esc(region.name) + '</option>').join('')}</select></label>
        <label>Degree level<select name="level"><option value="">All levels</option>${['Master’s','Undergraduate'].map(level => '<option ' + (programFilters.level === level ? 'selected' : '') + '>' + esc(level) + '</option>').join('')}</select></label>
      </div>
      ${programFilters.university ? '<p class="small">University filter applied · <a href="#opportunities">Clear filter</a></p>' : ''}
      <label class="check"><input type="checkbox" name="open" ${state.openOnly ? 'checked' : ''}> Only programs with a current published deadline</label>
      ${state.me ? '<label class="check"><input type="checkbox" name="shortlist" ' + (state.shortlistOnly ? 'checked' : '') + '> My shortlist only</label>' : ''}
      <p class="small">Selected program listings · ${link(directory.programFinder, 'Search the full EduCanada catalogue')}</p>
      <p class="small">${link('https://commons.wikimedia.org/wiki/File:Fall_Clock_Tower.jpg', 'Campus photo by Taylor Lee Chapman')} · ${link('https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 3.0')}</p>
    </form><div id="program-results" class="entries" aria-live="polite"><p class="loading">Loading opportunities…</p></div>`;
  return loadPrograms();
}

function profileCard(person, single = false) {
  const isOwn = state.me?.handle === person.handle;
  return `<article class="panel profile">
    <div class="profile-top"><div class="avatar" aria-hidden="true">${esc(initial(person.name))}</div><div>
      <h2>${single ? esc(person.name) : '<a href="#people/' + esc(person.handle) + '">' + esc(person.name) + '</a>'}</h2>
      <div class="small">@${esc(person.handle)}${person.affiliation ? ' · ' + esc(person.affiliation) : ''}</div>
    </div></div>
    ${person.bio ? '<p class="profile-bio">' + esc(person.bio) + '</p>' : ''}
    ${person.intake ? '<p class="small"><strong>Target intake</strong> ' + esc(person.intake) + '</p>' : ''}
    ${person.interests.length ? '<div class="tags">' + person.interests.map(tag).join('') + '</div>' : ''}
    ${single && isOwn ? '<div class="program-links"><button class="secondary" data-action="edit">Edit profile</button></div>' : ''}
  </article>`;
}

async function renderPeople() {
  const version = ++state.version;
  main.innerHTML = hero('Graduate studies community', 'Meet applicants and researchers with shared interests.') +
    '<div class="filters"><button type="button" class="secondary" data-action="community-feed">View community posts</button></div>' +
    '<div id="people-results" class="entries" aria-live="polite"><p class="loading">Loading profiles…</p></div>';
  if (state.handle) {
    const person = await api('members/' + encodeURIComponent(state.handle));
    if (version === state.version) document.querySelector('#people-results').innerHTML = profileCard(person, true);
    return;
  }
  const people = await api('members?' + new URLSearchParams({ q: state.query }));
  if (version !== state.version) return;
  document.querySelector('#people-results').innerHTML = people.length ? people.map(person => profileCard(person)).join('') :
    '<section class="panel empty">' + (state.query ? 'No profiles match your search.' : 'Profiles will appear here when members join.') +
    (state.me || state.query || state.publicPreview ? '' : ' <button class="text-button" data-action="register">Create a profile</button>') + '</section>';
}

async function route() {
  ++state.version;
  const [path, params = ''] = location.hash.slice(1).split('?');
  const [value, handle = ''] = path.split('/');
  const page = ['universities', 'opportunities', 'people', 'saved', 'post', 'sources'].includes(value) ? value : 'feed';
  if (state.page !== page || state.handle !== handle) {
    state.query = '';
    search.value = '';
  }
  state.page = page;
  state.handle = handle;
  main.dataset.page = page;
  if (page === 'opportunities' && programFilters.route !== location.hash) {
    const query = new URLSearchParams(params);
    Object.assign(programFilters, { route: location.hash, province: query.get('province') ?? '', university: query.get('university') ?? '', level: '' });
  } else if (page !== 'opportunities') programFilters.route = '';
  main.setAttribute('aria-busy', 'true');
  search.placeholder = page === 'universities' ? 'Search universities and cities' : page === 'opportunities' ? 'Search opportunities' : page === 'people' ? 'Search for members'
    : page === 'sources' ? 'Search sources' : page === 'saved' ? 'Search bookmarks' : 'Search updates, programs, and people';
  search.disabled = Boolean(handle);
  for (const item of document.querySelectorAll('[data-nav]')) {
    if (item.dataset.nav === (page === 'opportunities' ? 'universities' : page)) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  try {
    if (page === 'universities') await renderUniversities();
    else if (page === 'opportunities') await renderPrograms();
    else if (page === 'people') await renderPeople();
    else if (page === 'post') await renderSharedPost();
    else if (page === 'sources') renderSources();
    else await renderFeed(page === 'saved');
  } finally {
    main.setAttribute('aria-busy', 'false');
  }
}

function openDialog(title, content) {
  dialog.innerHTML = '<div class="dialog-head"><h2 id="dialog-title">' + esc(title) +
    '</h2><button class="text-button" data-action="close" aria-label="Close dialog">✕</button></div>' + content;
  if (!dialog.open) dialog.showModal();
}

function dialogResults(heading, items) {
  return '<section><h3>' + esc(heading) + '</h3><div class="rail-list">' +
    (items.length ? items.map(item => '<div class="source-row">' + item + '</div>').join('') : '<p class="small">No matches.</p>') +
    '</div></section>';
}

async function searchAll(query) {
  const params = new URLSearchParams({ q: query });
  const [feed, programs, people] = await Promise.all([api('feed?' + params), api('programs?' + params), api('members?' + params)]);
  openDialog('Search results', '<div class="dialog-form">' +
    dialogResults('Updates', feed.items.slice(0, 5).map(post =>
      '<a href="#post/' + post.id + '" data-close-dialog>' + esc(post.title || post.body.slice(0, 96)) + '</a>')) +
    dialogResults('Programs', programs.slice(0, 5).map(program => link(program.url, program.university + ' · ' + program.degree))) +
    dialogResults('People', people.slice(0, 5).map(person =>
      '<a href="#people/' + esc(person.handle) + '" data-close-dialog>' + esc(person.name) + '</a>')) + '</div>');
}

function showComposerOption(id) {
  const control = document.querySelector('#' + id);
  control.hidden = false;
  document.querySelector('#composer-options').hidden = false;
  control.querySelector('input, select')?.focus();
}

function imageData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result), { once: true });
    reader.addEventListener('error', () => reject(new Error('The selected image could not be read.')), { once: true });
    reader.readAsDataURL(file);
  });
}

function auth(mode) {
  if (state.publicPreview) return openDialog('Public preview', '<p>Browse the Study Feed, programs, and sources. Community accounts and posting are paused in this preview.</p>');
  const registering = mode === 'register';
  openDialog(registering ? 'Join Canada-CAD' : 'Sign in', `<form class="dialog-form" data-form="${mode}">
    ${registering ? '<p class="small">Your display name, username, and profile details are public. Your account email stays private.</p><label>Display name<input name="name" autocomplete="name" required minlength="2" maxlength="64"></label><label>Username<input name="handle" autocomplete="username" pattern="[a-zA-Z0-9_]{3,24}" required></label>' : ''}
    <label>Email<input name="email" autocomplete="email" type="email" required maxlength="254"></label>
    <label>Password<input name="password" type="password" required minlength="10" maxlength="128" autocomplete="${registering ? 'new-password' : 'current-password'}"></label>
    <p class="form-error" role="alert"></p>
    <button type="submit" class="primary">${registering ? 'Create account' : 'Sign in'}</button>
  </form><button class="text-button" data-action="${registering ? 'login' : 'register'}">${registering ? 'Already a member? Sign in' : 'New here? Create an account'}</button>`);
}

function editProfile() {
  const me = state.me;
  openDialog('Edit research profile', `<form class="dialog-form" data-form="profile">
    <p class="small">These details appear on your public profile.</p>
    <label>Display name<input name="name" value="${esc(me.name)}" maxlength="64" minlength="2" required></label>
    <label>University or affiliation<input name="affiliation" value="${esc(me.affiliation)}" maxlength="100"></label>
    <label>Target intake<input name="intake" value="${esc(me.intake)}" placeholder="Fall 2027" maxlength="36"></label>
    <label>Bio and research interests<textarea name="bio" rows="3" maxlength="420">${esc(me.bio)}</textarea></label>
    <fieldset><legend>Interest topics</legend>${state.topics.map(topic =>
      '<label class="check"><input type="checkbox" name="interests" value="' + esc(topic) + '" ' + (me.interests.includes(topic) ? 'checked' : '') + '>' + esc(topic) + '</label>').join('')}</fieldset>
    <p class="form-error" role="alert"></p>
    <button type="submit" class="primary">Save profile</button>
  </form>`);
}

function openPlan(id) {
  const program = state.programs.find(item => item.id === id);
  if (!program) return;
  const plan = state.plans.find(item => item.program_id === id);
  openDialog(program.university, `<form class="dialog-form" data-form="plan" data-id="${esc(id)}">
    <p class="small">${esc(program.degree)} · Private application plan</p>
    <label for="plan-stage">Stage</label><select id="plan-stage" name="stage">${planStages.map(stage =>
      '<option ' + (plan?.stage === stage ? 'selected' : '') + '>' + esc(stage) + '</option>').join('')}</select>
    <label>Application notes<textarea name="notes" rows="3" maxlength="2000" placeholder="References, transcript, test scores, and next steps">${esc(plan?.notes)}</textarea></label>
    <label>Outreach draft<textarea name="draft" rows="5" maxlength="4000">${esc(plan?.draft)}</textarea></label>
    ${program.advisor ? '<button type="button" class="secondary" data-action="draft" data-id="' + esc(id) + '">Fill email template</button>' : ''}
    <p class="form-error" role="alert"></p>
    <div class="match-row"><button class="primary" type="submit">Save plan</button>
      ${plan ? '<button type="button" class="text-button" data-action="remove-plan" data-id="' + esc(id) + '">Remove plan</button>' : ''}
    </div>
  </form>`);
}

function emailTemplate(program) {
  const title = program.advisor.split(' ').at(-1);
  const intake = state.me.intake || 'Fall 2027';
  const affiliation = state.me.affiliation ? ' at ' + state.me.affiliation : '';
  return [
    'Subject: ' + intake + ' research supervision inquiry',
    '',
    'Dear Professor ' + title + ',',
    '',
    'My name is ' + state.me.name + affiliation + '. I am considering the ' +
      program.degree.replace(' · Thesis', '') + ' at ' + program.university + ' for ' + intake + '.',
    '',
    'I am interested in your research in the following area: ' + program.fit +
      ' [Name a paper you have read and explain how it connects to a specific project or result of yours.]',
    '',
    'Are you considering new master’s students for this intake? I would be happy to share my CV and a short research summary.',
    '',
    'Best regards,',
    state.me.name
  ].join('\n');
}

function requireMember() {
  if (state.me) return true;
  auth('login');
  return false;
}

async function loadThread(id) {
  const container = document.querySelector('#thread-' + id);
  if (!container) return;
  const replies = await api('posts/' + id + '/replies');
  if (!openThreads.has(id) || !container.isConnected) return;
  container.hidden = false;
  container.closest('article').querySelector('[data-action="thread"]').setAttribute('aria-expanded', 'true');
  container.innerHTML = replies.map(reply => `<div class="reply">
    <a href="#people/${esc(reply.handle)}"><strong>${esc(reply.name)}</strong></a> <time class="small" datetime="${esc(reply.created)}">${formatDate(reply.created)}</time>
    <p>${esc(reply.body)}</p>
    ${reply.owned ? '<button class="text-button" data-action="delete-reply" data-id="' + reply.id + '" data-post="' + id + '">Delete reply</button>' : ''}
  </div>`).join('') + (replies.length ? '' : '<p class="small">No replies yet.</p>') + (state.me
    ? '<form class="reply-form" data-form="reply" data-id="' + id + '"><label>Your reply<textarea name="body" required rows="2" maxlength="700"></textarea></label><button class="secondary" type="submit">Reply</button></form>'
    : '<button class="text-button" data-action="login">Sign in to reply</button>');
}

async function action(button) {
  const { action: name, id, topic, mode, post, source } = button.dataset;
  if (name === 'register' || name === 'login') return auth(name);
  if (name === 'close') return dialog.close();
  if (name === 'edit') return editProfile();
  if (name === 'updates') {
    const { items } = await api('feed?mode=official');
    seenUpdates = sourceSignature();
    try { localStorage.setItem('cad-seen-updates', seenUpdates); } catch {}
    document.querySelector('#update-indicator').hidden = true;
    return openDialog('Latest source updates', dialogResults('Publisher posts', items.slice(0, 6).map(post =>
      '<a href="#post/' + post.id + '" data-close-dialog>' + esc(post.title || post.source) + '</a>')));
  }
  if (name === 'about') return openDialog('About Canada-CAD', '<p>Follow Canadian graduate-study updates, explore programs, and connect with other applicants.</p>');
  if (name === 'help') return openDialog('Using Canada-CAD', '<p>Use the feed tabs to browse updates, open Sources to check publishers, and choose Explore to find programs. Sign in to post, reply, or save updates.</p>');
  if (name === 'privacy') return openDialog('Privacy', '<p>Your profiles, posts and replies are public. Your sign-in email, bookmarks, application notes and drafts are private.</p>');
  if (name === 'pick-topic') return showComposerOption('post-topic-label');
  if (name === 'attach-link') return showComposerOption('post-link-label');
  if (name === 'attach-image') return document.querySelector('#post-image')?.click();
  if (name === 'remove-attachment') {
    document.querySelector('#post-image').value = '';
    document.querySelector('#post-image-info').hidden = true;
    document.querySelector('[name="imageAlt"]').value = '';
    return;
  }
  if (name === 'topics') {
    const following = state.me?.following ?? [];
    openDialog('Explore topics', state.topics.map(topic => {
      const active = following.includes(topic);
      return `<div class="topic-row">${tag(topic)}
        <button class="text-button" data-action="follow" data-topic="${esc(topic)}" aria-pressed="${active}">${active ? 'Following' : 'Follow'}</button></div>`;
    }).join(''));
    return;
  }
  if (name === 'share') {
    const url = location.origin + '/#post/' + id;
    try {
      await navigator.clipboard.writeText(url);
      notify('Post link copied.');
    } catch {
      openDialog('Share post', '<label>Post link <input readonly value="' + esc(url) + '"></label>');
      dialog.querySelector('input').select();
    }
    return;
  }
  if (name === 'compose') {
    if (!requireMember()) return;
    if (state.page !== 'feed') {
      history.pushState(null, '', '#feed');
      await route();
    }
    document.querySelector('#composer textarea')?.focus();
    return;
  }
  if (name === 'topic' || name === 'clear-topic') {
    if (dialog.open) dialog.close();
    state.topic = name === 'topic' ? topic : '';
    state.sourceFilter = '';
    state.mode = 'for-you';
    if (state.page !== 'feed') location.hash = 'feed';
    else await renderFeed();
    return;
  }
  if (name === 'source-filter' || name === 'clear-source') {
    state.sourceFilter = name === 'source-filter' ? source : '';
    state.mode = 'for-you';
    state.topic = '';
    if (state.page !== 'feed') location.hash = 'feed';
    else await renderFeed();
    return;
  }
  if (name === 'mode') {
    if (mode === 'saved') { location.hash = 'saved'; return; }
    state.mode = mode;
    state.topic = '';
    state.sourceFilter = '';
    return renderFeed();
  }
  if (name === 'community-feed') {
    state.mode = 'community';
    state.topic = '';
    state.sourceFilter = '';
    location.hash = 'feed';
    return;
  }
  if (name === 'thread') {
    if (openThreads.delete(id)) {
      document.querySelector('#thread-' + id).hidden = true;
      button.setAttribute('aria-expanded', 'false');
      return;
    }
    openThreads.add(id);
    return loadThread(id);
  }
  if (name === 'refresh' || name === 'more') return loadFeed(name === 'more');

  if (!requireMember()) return;
  if (name === 'plan') return openPlan(id);
  if (name === 'draft') {
    const field = dialog.querySelector('[name="draft"]');
    if (field.value.trim()) {
      notify('Clear your current draft to fill in the template.');
      return;
    }
    field.value = emailTemplate(state.programs.find(program => program.id === id));
    field.focus();
    return;
  }
  if (name === 'remove-plan') {
    await api('plans/' + id, { remove: true });
    dialog.close();
    await loadPrograms();
    notify('Application plan removed.');
    return;
  }
  if (name === 'follow') {
    state.me = await api('follow', { topic, active: button.getAttribute('aria-pressed') !== 'true' });
    rails();
    button.setAttribute('aria-pressed', state.me.following.includes(topic));
    button.textContent = state.me.following.includes(topic) ? 'Following' : 'Follow';
    if (state.mode === 'following' && state.page === 'feed') await loadFeed();
    return;
  }
  if (name === 'logout') {
    await api('logout', {});
    state.me = null;
    state.shortlistOnly = false;
    dialog.close();
    rails();
    return route();
  }
  if (name === 'delete' || name === 'delete-reply' || name === 'report') {
    const report = name === 'report';
    const title = report ? 'Report post' : name === 'delete' ? 'Delete post?' : 'Delete reply?';
    openDialog(title, `<form class="dialog-form" data-form="${name}" data-id="${id}" data-post="${post || ''}">
      ${report ? '<label>Reason<textarea name="reason" rows="3" required minlength="8" maxlength="320"></textarea></label>' : '<p>This removes your contribution from the conversation.</p>'}
      <p class="form-error" role="alert"></p>
      <button class="primary" type="submit">${report ? 'Send report' : 'Confirm deletion'}</button>
    </form>`);
    return;
  }
  if (name === 'like' || name === 'save') {
    const active = button.getAttribute('aria-pressed') !== 'true';
    await api('posts/' + id + '/' + name, { active });
    const entry = state.posts.find(item => item.id === Number(id));
    if (!entry || (name === 'save' && state.page === 'saved')) return loadFeed();
    if (name === 'like') {
      entry.likes += active ? 1 : -1;
      entry.liked = active;
      button.querySelector('span').textContent = 'Like ' + entry.likes;
    } else {
      entry.saved = active;
      button.querySelector('span').textContent = active ? 'Saved' : 'Save';
    }
    button.setAttribute('aria-pressed', active);
  }
}

async function submit(form) {
  const { form: name, id, post } = form.dataset;
  const data = new FormData(form);
  const body = Object.fromEntries(data);
  const submitButton = form.querySelector('button[type="submit"]');
  if (submitButton) submitButton.disabled = true;
  const errorLabel = form.querySelector('.form-error');
  if (errorLabel) errorLabel.textContent = '';
  try {
    if (name === 'register' || name === 'login' || name === 'profile') {
      if (name === 'profile') body.interests = data.getAll('interests');
      state.me = await api(name, body);
      rails();
      if (name === 'register') {
        await route();
        editProfile();
        return;
      }
      dialog.close();
      if (name === 'profile') {
        if (location.hash === '#people/' + state.me.handle) await route();
        else location.hash = 'people/' + state.me.handle;
        notify('Profile saved.');
      } else {
        await route();
        notify('Signed in.');
      }
    }
    if (name === 'post') {
      const file = data.get('imageFile');
      delete body.imageFile;
      if (file?.size) body.image = await imageData(file);
      await api('posts', body);
      form.reset();
      state.mode = 'for-you';
      state.topic = '';
      state.sourceFilter = '';
      state.query = '';
      search.value = '';
      await renderFeed();
      notify('Post published.');
    }
    if (name === 'reply') {
      await api('posts/' + id + '/replies', body);
      form.reset();
      await loadFeed();
    }
    if (name === 'delete' || name === 'report' || name === 'delete-reply') {
      const endpoint = name === 'delete-reply' ? 'replies/' + id + '/delete' : 'posts/' + id + '/' + name;
      await api(endpoint, body);
      dialog.close();
      if (name === 'delete') openThreads.delete(id);
      if (name === 'delete-reply') openThreads.add(post);
      if (name === 'delete' && state.page === 'post') location.hash = 'feed';
      else if (name !== 'report') await loadFeed();
      notify(name === 'report' ? 'Report sent.' : 'Removed.');
    }
    if (name === 'match') {
      if (programFilters.province !== body.province) programFilters.university = '';
      programFilters.province = body.province;
      programFilters.level = body.level;
      state.query = body.query.trim();
      search.value = state.query;
      state.openOnly = body.open === 'on';
      state.shortlistOnly = body.shortlist === 'on';
      await loadPrograms();
    }
    if (name === 'plan') {
      await api('plans/' + id, body);
      dialog.close();
      await loadPrograms();
      notify('Private application plan saved.');
    }
  } catch (error) {
    if (errorLabel) errorLabel.textContent = error.message;
    else notify(error.message);
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
}

document.addEventListener('click', async event => {
  if (event.target.closest('[data-close-dialog]') && dialog.open) dialog.close();
  const menu = event.target.closest('.post-menu');
  for (const other of document.querySelectorAll('.post-menu[open]')) if (other !== menu) other.open = false;
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  button.disabled = true;
  try { await action(button); }
  catch (error) { notify(error.message); }
  finally { button.disabled = false; }
});

document.addEventListener('change', event => {
  if (event.target.id !== 'post-image') return;
  const file = event.target.files[0];
  const info = document.querySelector('#post-image-info');
  if (!file || file.size > 768 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    if (file) notify('Choose a JPEG, PNG, or WebP image up to 768 KB.');
    event.target.value = '';
    info.hidden = true;
    return;
  }
  document.querySelector('#post-image-name').textContent = file.name;
  showComposerOption('post-image-info');
});

document.addEventListener('submit', event => {
  if (!event.target.matches('[data-form]')) return;
  event.preventDefault();
  submit(event.target);
});

document.querySelector('#account').addEventListener('click', () => {
  if (!state.me) return auth('register');
  openDialog('Your account', '<div class="dialog-form"><a href="#people/' + esc(state.me.handle) +
    '" data-profile-link>View public profile</a><button class="secondary" data-action="edit">Edit profile</button>' +
    '<a href="#saved" data-profile-link>Saved posts</a><button class="secondary" data-action="logout">Sign out</button></div>');
  for (const link of dialog.querySelectorAll('[data-profile-link]')) link.addEventListener('click', () => dialog.close());
});

document.querySelector('#site-search').addEventListener('submit', event => {
  event.preventDefault();
  if (state.page === 'feed' && search.value.trim()) {
    searchAll(search.value.trim()).catch(error => notify(error.message));
    return;
  }
  state.query = search.value.trim();
  route().catch(showError);
});

document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});

function showError(error) {
  main.setAttribute('aria-busy', 'false');
  main.innerHTML = '<p class="panel empty">' + esc(error.message) + '</p>';
}

async function start() {
  const bootstrap = await api('bootstrap');
  studyAssistant.setMode(bootstrap.assistantMode);
  Object.assign(state, { me: bootstrap.me, topics: bootstrap.topics, sources: bootstrap.sources,
    collection: bootstrap.collection, aiEnabled: bootstrap.aiEnabled, publicPreview: Boolean(bootstrap.publicPreview), programs: await api('programs') });
  rails();
  await route();
}

window.addEventListener('hashchange', () => route().catch(showError));
start().catch(showError);

setInterval(async () => {
  if (document.hidden || !['feed', 'sources'].includes(state.page) || state.page === 'feed' && state.mode === 'following' && !state.me) return;
  const version = state.version;
  try {
    const [fresh, bootstrap] = await Promise.all([state.page === 'feed' ? api(feedQuery()) : null, api('bootstrap')]);
    if (version !== state.version) return;
    const newCollection = state.collection?.published !== bootstrap.collection?.published;
    if (newCollection) {
      const programs = await api('programs');
      if (version !== state.version) return;
      state.programs = programs;
    }
    state.collection = bootstrap.collection;
    if (newCollection || JSON.stringify(state.sources) !== JSON.stringify(bootstrap.sources)) {
      state.sources = bootstrap.sources;
      rails();
      if (state.page === 'sources') renderSources();
    }
    const currentItems = new Map(state.posts.slice(0, 25).map(item => [item.id, item]));
    const newPosts = document.querySelector('#new-posts');
    if (newPosts && fresh?.items.some(item => {
      const previous = currentItems.get(item.id);
      return !previous || previous.title !== item.title || previous.body !== item.body || previous.brief !== item.brief;
    })) {
      if (window.scrollY < 100 && !openThreads.size && state.posts.length <= 25) {
        state.posts = fresh.items;
        state.more = fresh.more;
        renderEntries();
      } else newPosts.hidden = false;
    }
  } catch {
    // Retain the last successful feed while this tab is offline.
  }
}, 30_000);
