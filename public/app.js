const main = document.querySelector('main');
const dialog = document.querySelector('dialog');
const search = document.querySelector('#query');
const toast = document.querySelector('#toast');
const state = {
  me: null, sources: [], aiEnabled: false, topics: [], programs: [], posts: [], plans: [], page: 'feed', handle: '',
  mode: 'all', topic: '', sourceFilter: '', query: '', openOnly: false, shortlistOnly: false, version: 0, more: false
};
const openThreads = new Set();
const planStages = ['Shortlisted', 'Preparing', 'Submitted', 'Decision received'];
const dates = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const dateParts = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const escapeMap = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
let toastTimer;

const icons = {
  brand: '<path d="M12 3 9 8l-4-1 1 5-2 1 8 7 8-7-2-1 1-5-4 1-3-5Z"/><path d="M12 14v7"/>',
  home: '<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3Z"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6 6-2Z"/>',
  signal: '<circle cx="12" cy="12" r="1"/><path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2"/>',
  bookmark: '<path d="M6 4h12v16l-6-4-6 4V4Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  government: '<path d="m3 8 9-5 9 5M5 9h14M6 11v6m4-6v6m4-6v6m4-6v6M4 20h16"/>',
  funding: '<path d="M10 4h4v16h-4m6-12H9a2 2 0 0 0 0 4h6a2 2 0 0 1 0 4H7"/>',
  university: '<path d="m2 9 10-5 10 5-10 5-10-5Zm4 2v6l6 3 6-3v-6m4-2v6"/>',
  calendar: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 4v4m8-4v4M4 11h16"/>',
  heart: '<path d="M12 20S4 15.4 4 10a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 5.4-8 10-8 10Z"/>',
  reply: '<path d="M20 11a8 8 0 0 1-8 8 9 9 0 0 1-4-.9L4 20l1.2-4A8 8 0 1 1 20 11Z"/>',
  share: '<path d="M12 16V4m-4 4 4-4 4 4M6 12H4v8h16v-8h-2"/>',
  filters: '<path d="M4 7h16M7 12h10m-7 5h4"/>'
};

function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
}

for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
for (const element of document.querySelectorAll('.side-nav a')) element.setAttribute('aria-label', element.textContent.trim());

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => escapeMap[character]);
}

function initial(name = '?') {
  return [...name.trim()][0]?.toUpperCase() || '?';
}

function formatDate(value) {
  return dates.format(new Date(value));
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
  return `<div class="deadline">
    <div class="date" aria-hidden="true"><small>${esc(parts.month)}</small>${esc(parts.day)}</div>
    <div>${link(program.url, program.university)}<div class="small">${esc(formatDate(program.deadline))}</div></div>
  </div>`;
}

function rails() {
  const following = state.me?.following ?? [];
  document.querySelector('#account').textContent = state.me ? '@' + state.me.handle : 'Join community';
  document.querySelector('#sign-in').hidden = Boolean(state.me);
  document.querySelector('#following').innerHTML = following.length
    ? following.map(topic => '<button class="text-button followed" data-action="topic" data-topic="' + esc(topic) + '"># ' + esc(topic) + '</button>').join('')
    : '<p class="small">Follow topics to customize your feed.</p>';
  document.querySelector('#topics').innerHTML = '<h2>Explore topics</h2><div class="rail-topics">' +
    state.topics.slice(0, 8).map(tag).join('') + '</div><button class="text-button more" data-action="topics">Manage topics</button>';
  const upcoming = state.programs.filter(program => !program.closed).sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 3);
  document.querySelector('#deadlines').innerHTML = '<h2>Upcoming deadlines</h2>' + (upcoming.length
    ? '<div class="rail-list">' + upcoming.map(deadlineTile).join('') + '</div>'
    : '<p class="small">Browse the directory for published dates.</p>') +
    '<a href="#opportunities" class="more">View opportunities</a>';
  document.querySelector('#source-status').innerHTML = '<h2>Source monitor</h2><div class="rail-list">' +
    state.sources.map(source => `<div class="source-row"><span class="avatar ${esc(source.group)}">${icon(source.group)}</span>
      <div><strong>${esc(source.name)}</strong><p class="small">${esc(sourceStatus(source))}</p></div>
      <span class="dot ${esc(source.status)}" aria-hidden="true"></span></div>`).join('') +
    '</div><a href="#sources" class="more">All sources and refresh details</a>';
}

function sourceStatus(source) {
  return { checked: 'Checked', retry: 'Retry pending', scheduled: 'First check pending', paused: 'Refresh paused', preview: 'Preview snapshot' }[source.status] ?? 'Waiting';
}

function briefing() {
  const open = state.programs.filter(program => !program.closed).sort((a, b) => a.deadline.localeCompare(b.deadline));
  const next = open[0];
  if (!next) return '';
  const count = open.filter(program => program.deadline === next.deadline).length;
  return `<section class="intel"><div><div class="eyeline">${icon('calendar')} Next application deadline</div>
    <h2>${esc(formatDate(next.deadline))}</h2><p>${count === 1 ? esc(next.university) : count + ' programs in the directory share this published date.'}</p>
    </div><a href="#opportunities">View deadlines</a></section>`;
}

function composer() {
  if (!state.me) {
    return `<section class="panel composer guest"><span class="avatar">${icon('people')}</span>
      <div><strong>Join the conversation</strong><p class="small">Ask a question or share an opportunity.</p></div>
      <button class="secondary" data-action="register">Join free</button></section>`;
  }
  return `<form id="composer" class="panel composer" data-form="post">
    <label>Share an update<textarea name="body" rows="2" required maxlength="1600" placeholder="What would help other applicants today?"></textarea></label>
    <div class="composer-actions">
      <select name="topic" aria-label="Post topic">${state.topics.map(topic => '<option>' + esc(topic) + '</option>').join('')}</select>
      <button type="submit" class="primary">Publish</button>
    </div>
  </form>`;
}

function card(post) {
  const official = post.kind === 'official';
  const name = official ? post.source : post.author;
  const selected = state.sources.find(source => source.id === post.source_id);
  const group = official ? selected?.group ?? 'university' : '';
  const label = { government: 'Government', funding: 'Scholarship publisher', university: 'University' }[group];
  const role = official
    ? '<strong>' + esc(name) + '</strong> <span class="source-label">' + label + '</span>'
    : '<a href="#people/' + esc(post.handle) + '">' + esc(name) + '</a> <span class="small">@' + esc(post.handle) + '</span>';
  return `<article class="panel entry" id="post-${post.id}">
    <div class="entry-top">
      <div class="avatar ${group}" aria-hidden="true">${official ? icon(group) : esc(initial(name))}</div>
      <div class="entry-author"><div class="meta">${role}</div><time class="small" datetime="${esc(post.created)}">${formatDate(post.created)}</time></div>
      ${tag(post.topic)}
    </div>
    ${post.title ? '<h2>' + esc(post.title) + '</h2>' : ''}
    ${post.body ? '<p class="entry-body">' + esc(post.body) + '</p>' : ''}
    ${post.brief ? '<p class="brief small"><strong>AI brief</strong> ' + esc(post.brief) + '</p>' : ''}
    ${post.url ? link(post.url, 'Read original', 'source-link') : ''}
    <div class="entry-controls">
      <button class="text-button" data-action="like" data-id="${post.id}" aria-pressed="${Boolean(post.liked)}">${icon('heart')} <span>Like ${post.likes}</span></button>
      <button class="text-button" data-action="thread" data-id="${post.id}" aria-expanded="false" aria-controls="thread-${post.id}">${icon('reply')} ${post.replies} ${post.replies === 1 ? 'reply' : 'replies'}</button>
      <button class="text-button" data-action="save" data-id="${post.id}" aria-pressed="${Boolean(post.saved)}">${icon('bookmark')} <span>${post.saved ? 'Saved' : 'Save'}</span></button>
      <button class="text-button" data-action="share" data-id="${post.id}">${icon('share')} Share</button>
      ${post.owned ? '<button class="text-button" data-action="delete" data-id="' + post.id + '">Delete</button>' : ''}
      ${!official && !post.owned ? '<button class="text-button" data-action="report" data-id="' + post.id + '">Report</button>' : ''}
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
  container.innerHTML = state.posts.length ? state.posts.map(card).join('') : '<p class="panel empty">' + message + '</p>';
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
  const tabs = [['all', 'Latest'], ['official', 'Official'], ['university', 'Universities'], ['funding', 'Funding'], ['community', 'Community'], ['following', 'Following']];
  const sourceName = state.sources.find(source => source.id === state.sourceFilter)?.name;
  main.innerHTML = (saved
    ? hero('Bookmarks', 'Return to the updates and discussions you saved.')
    : hero('Study Feed', 'Canadian admissions, scholarships, and research in one timeline.')) +
    (saved ? '' : briefing() + composer() + '<div class="tabs" role="group" aria-label="Feed filters">' + tabs.map(([mode, label]) =>
      '<button type="button" data-action="mode" data-mode="' + mode + '" aria-pressed="' + (state.mode === mode) + '">' + label + '</button>').join('') +
      '<button type="button" class="topics-button" data-action="topics">' + icon('filters') + ' Topics</button></div>') +
    (sourceName && !saved ? '<div class="filters"><span class="badge">' + esc(sourceName) + '</span><button class="text-button" data-action="clear-source">Clear source</button></div>' : '') +
    (state.topic ? '<div class="filters"><span class="small">Topic ' + esc(state.topic) + '</span><button class="text-button" data-action="clear-topic">Clear topic</button></div>' : '') +
    '<button id="new-posts" class="secondary new-posts" data-action="refresh" hidden>Show new updates</button>' +
    '<div class="entries" id="entries" aria-live="polite"><p class="loading">Loading posts…</p></div>' +
    '<button id="load-more" class="secondary show-more" data-action="more" hidden>Load older posts</button>';
  if ((saved || state.mode === 'following') && !state.me) {
    document.querySelector('#entries').innerHTML = '<p class="panel empty">Sign in to see your personal feed. <button class="text-button" data-action="login">Sign in</button></p>';
    return Promise.resolve();
  }
  return loadFeed();
}

function renderSources() {
  const filtered = state.sources.filter(source => (source.name + ' ' + source.label).toLowerCase().includes(state.query.toLowerCase()));
  main.innerHTML = hero('Source monitor', 'Track the publishers that supply automated feed updates.') +
    `<div class="panel composer small"><strong>Refresh schedule</strong> · Every 30 minutes when healthy. Failed checks retry after five minutes.
    ${state.aiEnabled ? ' AI briefs are enabled.' : ' Optional AI briefs are off.'}</div>` +
    '<div class="entries">' + filtered.map(source => `<article class="panel source-detail">
      <div class="source-row"><span class="avatar ${esc(source.group)}">${icon(source.group)}</span>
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
    <div class="small"><strong>${esc(formatDate(program.deadline))}</strong> · ${esc(program.deadlineBasis)}</div>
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
    api('programs?' + new URLSearchParams({ q: state.query, open: Number(state.openOnly) })),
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

function renderPrograms() {
  main.innerHTML = hero('Find graduate opportunities', 'Explore thesis programs, funding sources, and potential supervisors across Canada.') +
    `<form class="panel match-form" data-form="match">
      <label for="research-query">Search the opportunity directory</label>
      <div class="match-row"><input id="research-query" name="query" placeholder="Try federated learning, NLP, or antenna design" maxlength="150" value="${esc(state.query)}"><button type="submit" class="primary">Find matches</button></div>
      <label class="check"><input type="checkbox" name="open" ${state.openOnly ? 'checked' : ''}> Hide programs whose published date has passed</label>
      ${state.me ? '<label class="check"><input type="checkbox" name="shortlist" ' + (state.shortlistOnly ? 'checked' : '') + '> My shortlist only</label>' : ''}
      <p class="small">Fall 2027 starter directory · ${link('https://www.educanada.ca/programs-programmes/index.aspx?lang=eng', 'Browse EduCanada')}</p>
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
    (state.me || state.query ? '' : ' <button class="text-button" data-action="register">Create a profile</button>') + '</section>';
}

async function route() {
  ++state.version;
  const [value, handle = ''] = location.hash.slice(1).split('/');
  const page = ['opportunities', 'people', 'saved', 'post', 'sources'].includes(value) ? value : 'feed';
  if (state.page !== page || state.handle !== handle) {
    state.query = '';
    search.value = '';
  }
  state.page = page;
  state.handle = handle;
  main.setAttribute('aria-busy', 'true');
  search.placeholder = page === 'opportunities' ? 'Search opportunities' : page === 'people' ? 'Search for members'
    : page === 'sources' ? 'Search sources' : 'Search updates, topics, and sources';
  search.disabled = Boolean(handle);
  for (const item of document.querySelectorAll('[data-nav]')) {
    if (item.dataset.nav === page) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  try {
    if (page === 'opportunities') await renderPrograms();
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

function auth(mode) {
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
      location.hash = 'feed';
      await route();
    }
    document.querySelector('#composer textarea')?.focus();
    return;
  }
  if (name === 'topic' || name === 'clear-topic') {
    if (dialog.open) dialog.close();
    state.topic = name === 'topic' ? topic : '';
    state.sourceFilter = '';
    state.mode = 'all';
    if (state.page !== 'feed') location.hash = 'feed';
    else await renderFeed();
    return;
  }
  if (name === 'source-filter' || name === 'clear-source') {
    state.sourceFilter = name === 'source-filter' ? source : '';
    state.mode = 'all';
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
      await api('posts', body);
      form.reset();
      state.mode = 'all';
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
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  button.disabled = true;
  try { await action(button); }
  catch (error) { notify(error.message); }
  finally { button.disabled = false; }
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
  Object.assign(state, { me: bootstrap.me, topics: bootstrap.topics, sources: bootstrap.sources,
    aiEnabled: bootstrap.aiEnabled, programs: await api('programs') });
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
    if (JSON.stringify(state.sources) !== JSON.stringify(bootstrap.sources)) {
      state.sources = bootstrap.sources;
      rails();
      if (state.page === 'sources') renderSources();
    }
    const currentItems = new Map(state.posts.slice(0, 25).map(item => [item.id, item]));
    const newPosts = document.querySelector('#new-posts');
    if (newPosts && fresh?.items.some(item => {
      const previous = currentItems.get(item.id);
      return !previous || previous.title !== item.title || previous.body !== item.body || previous.brief !== item.brief;
    })) newPosts.hidden = false;
  } catch {
    // Retain the last successful feed while this tab is offline.
  }
}, 30_000);
