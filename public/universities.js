const countryBounds = [76, -185, 1010, 850];
const compact = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, token => entities[token]);

function external(url, label) {
  return `<a href="${esc(url)}" class="external" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}

export function exploreTabs(active) {
  return `<nav class="explore-tabs" aria-label="Explore Canada">
    <a href="#universities" ${active === 'universities' ? 'aria-current="page"' : ''}>Universities &amp; map</a>
    <a href="#opportunities" ${active === 'programs' ? 'aria-current="page"' : ''}>Programs</a>
  </nav>`;
}

export function exploreHero(title, description, active) {
  return `<header class="explore-hero"><div><h1>${esc(title)}</h1><p>${esc(description)}</p></div>
    ${exploreTabs(active)}</header>`;
}

function cityMarkers(institutions) {
  const markers = new Map();
  for (const school of institutions) {
    for (const campus of school.campuses) {
      if (!campus.coords) continue;
      const key = school.province + ':' + campus.city;
      if (!markers.has(key)) markers.set(key, { id: key, city: campus.city, coords: campus.coords, schools: new Set() });
      markers.get(key).schools.add(school.id);
    }
  }
  return [...markers.values()];
}

function schoolCard(school, directory, regionName) {
  const ids = [...new Set(school.campuses.map(campus => campus.dli))];
  const cities = [...new Set(school.campuses.map(campus => campus.city).filter(Boolean))];
  const params = new URLSearchParams({ province: school.province, university: school.key });
  const rank = school.rank ? `<span class="university-rank">QS ${directory.rankingEdition} · ${esc(school.rank)} world</span>` : '';
  const initials = school.name.split(/\s+/).filter(word => !/^(of|the|de|du|des|at)$/i.test(word)).slice(0, 2).map(word => word[0]).join('');
  return `<article class="panel school-card">
    <div class="school-identity"><span class="school-monogram" aria-hidden="true">${esc(initials)}</span><div>
      <h2>${esc(school.name)}</h2>
      <p class="small">${esc(regionName)} · ${school.public ? 'Public' : 'Private'}</p>
    </div></div>
    <p class="small school-location">${esc(cities.slice(0, 3).join(', '))}${cities.length > 3 ? ' + ' + (cities.length - 3) + ' more' : ''}</p>
    ${rank || school.graduate ? `<div class="school-badges">${rank}${school.graduate ? '<span class="badge badge-neutral">On IRCC graduate-degree list</span>' : ''}</div>` : ''}
    <details class="school-campuses"><summary>Campuses and DLI numbers</summary>
      <p class="small">${ids.map(esc).join(' · ')}</p>
      <ul>${school.campuses.map(campus => `<li>${esc(campus.name || campus.city || 'Campus')}${campus.city && campus.city !== campus.name ? ' · ' + esc(campus.city) : ''} · ${esc(campus.dli)}</li>`).join('')}</ul>
    </details>
    <div class="program-links">
      ${school.programCount ? `<a href="#opportunities?${esc(params.toString())}">View ${school.programCount} ${school.programCount === 1 ? 'program' : 'programs'}</a>` : ''}
      ${school.website ? external(school.website, 'Institution website') : ''}
      ${external(directory.dliSource, 'Verify on IRCC')}
    </div>
  </article>`;
}

export function mountUniversities(root, directory, shapes, query = '', params = new URLSearchParams()) {
  const names = Object.fromEntries(directory.regions.map(region => [region.code, region.name]));
  const province = params.get('province');
  const filters = { province: Object.hasOwn(names, province) ? province : '', query, type: 'university',
    graduate: false, ranking: params.get('ranked') === '1', city: '', limit: 12 };
  const schoolsById = new Map(directory.institutions.map(school => [school.id, school]));
  let bounds = countryBounds.slice();
  let frame;
  const canAnimate = matchMedia('(prefers-reduced-motion: no-preference)');
  const checks = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' });

  root.innerHTML = `${exploreHero('Explore Canadian universities', 'Find institutions by location, compare rankings, and explore programs.', 'universities')}
    <section class="panel university-filters" aria-label="University filters">
      <label>Search institutions<input id="university-query" type="search" value="${esc(query)}" placeholder="University, city, or DLI number"></label>
      <label>Province or territory<select id="university-region"><option value="">All of Canada</option>${directory.regions.map(region => `<option value="${esc(region.code)}">${esc(region.name)}</option>`).join('')}</select></label>
      <label>Institution type<select id="university-type"><option value="university">Universities</option><option value="all">All designated institutions</option></select></label>
      <div class="university-checks">
        <label class="check"><input id="university-graduate" type="checkbox"> On IRCC graduate-degree list</label>
        <label class="check"><input id="university-ranked" type="checkbox"> QS ranked results</label>
      </div>
    </section>
    <div class="explore-workspace">
    <section class="panel campus-map">
      <div class="campus-map-title"><div><h2>University map</h2><p class="small" id="map-coverage"></p></div>
        <button type="button" class="secondary map-assistant" data-assistant-region="" data-assistant-region-name="">Ask assistant</button>
      </div>
      <div class="map-stage">
        <div id="canada-map" tabindex="0" role="group" aria-label="Campus map. Use the arrow keys to pan."></div>
        <div class="map-controls" aria-label="Map controls">
          <button type="button" class="secondary" data-zoom="in" aria-label="Zoom in">+</button>
          <button type="button" class="secondary" data-zoom="out" aria-label="Zoom out">−</button>
          <button type="button" class="secondary" data-zoom="fit" aria-label="Fit map to current region">⌂</button>
        </div>
        <p class="map-location" id="map-location"></p>
      </div>
      <div class="map-foot">
        <p class="small"><span class="map-marker-key" aria-hidden="true"></span> Campus city <span class="map-marker-key qs" aria-hidden="true"></span> QS-ranked institution</p>
        <div id="map-cities" class="map-cities" aria-label="Campus city shortcuts"></div>
        <p id="map-selection" class="small" aria-live="polite" hidden></p>
      </div>
    </section>
    <section class="explore-results" aria-label="Institution results">
      <div class="directory-results-head"><h2 id="university-count" aria-live="polite"></h2><button type="button" class="text-button" id="clear-university-city" hidden></button></div>
      <div id="university-results" class="school-grid"></div>
      <button type="button" id="university-more" class="secondary show-more" hidden>Show more institutions</button>
    </section>
    </div>
    <section class="panel directory-note small">
      IRCC checked ${esc(checks.format(new Date(directory.checked)))}. Designation means the institution can host international students. Confirm the specific program and intake with the institution.
      <div class="program-links">${external(directory.dliSource, 'Official DLI list')}${external(directory.programFinder, 'Search the full EduCanada program catalogue')}${external(directory.rankingSource, 'QS World University Rankings ' + directory.rankingEdition)}</div>
      <p class="explore-credits">${external('https://commons.wikimedia.org/wiki/File:Fall_Clock_Tower.jpg','Campus photo by Taylor Lee Chapman')} · ${external('https://creativecommons.org/licenses/by-sa/3.0/','CC BY-SA 3.0')} · Map by Natural Earth and GeoNames</p>
    </section>`;

  const map = root.querySelector('#canada-map');
  const results = root.querySelector('#university-results');
  const regionSelect = root.querySelector('#university-region');
  const clearCity = root.querySelector('#clear-university-city');
  const mapSelection = root.querySelector('#map-selection');
  const cityShortcuts = root.querySelector('#map-cities');
  const mapAssistant = root.querySelector('.map-assistant');
  regionSelect.value = filters.province;
  root.querySelector('#university-ranked').checked = filters.ranking;
  const provincePaths = shapes.filter(shape => names[shape.code] && /^[MZ0-9 ,.\-]+$/.test(shape.path)).map(shape =>
    `<path class="province-path" data-region="${esc(shape.code)}" d="${esc(shape.path)}" fill-rule="evenodd"><title>${esc(names[shape.code])}</title></path>`).join('');
  map.innerHTML = `<svg viewBox="${bounds.join(' ')}" aria-label="Canadian provinces and campus cities"><g class="map-regions">${provincePaths}</g><g class="map-points"></g></svg>`;
  const svg = map.querySelector('svg');
  const points = map.querySelector('.map-points');
  const outlines = new Map([...map.querySelectorAll('[data-region]')].map(node => [node.dataset.region, node]));

  function markerSummary(ids, limit) {
    return [...ids].slice(0, limit).map(id => {
      const school = schoolsById.get(id);
      return school.name + (school.rank ? ' (QS ' + directory.rankingEdition + ' world ' + school.rank + ')' : '');
    }).join(' · ') + (ids.size > limit ? ' · +' + (ids.size - limit) + ' more' : '');
  }

  function draw(markers = []) {
    for (const [code, path] of outlines) path.classList.toggle('province-active', filters.province === code);
    points.innerHTML = markers.map(marker => {
      const qs = [...marker.schools].some(id => schoolsById.get(id).rank);
      return `<g class="city-marker${filters.city === marker.id ? ' city-active' : ''}${qs ? ' city-ranked' : ''}${marker.schools.size > 1 ? ' city-multiple' : ''}" data-city="${esc(marker.id)}"
        tabindex="0" role="button" aria-pressed="${filters.city === marker.id}" aria-label="${esc(marker.city)} · ${marker.schools.size} ${marker.schools.size === 1 ? 'institution' : 'institutions'}" transform="translate(${Number(marker.coords[0])},${Number(marker.coords[1])})">
        <title>${esc(marker.city)} · ${esc(markerSummary(marker.schools, 3))}</title><circle class="city-halo" r=".1"/><circle class="city-core" r=".1"/><circle class="city-hit" r=".1"/></g>`;
    }).join('');
  }

  function move(next, animate = true) {
    cancelAnimationFrame(frame);
    const from = bounds;
    if (!animate || !canAnimate.matches) {
      bounds = next;
      svg.setAttribute('viewBox', next.join(' '));
      return;
    }
    const start = performance.now();
    function tick(now) {
      if (!svg.isConnected) return;
      const progress = Math.min(1, (now - start) / 340);
      const ease = 1 - (1 - progress) ** 3;
      bounds = next.map((value, index) => from[index] + (value - from[index]) * ease);
      svg.setAttribute('viewBox', bounds.join(' '));
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  function fit(animate = true) {
    const outline = outlines.get(filters.province);
    if (!outline) { move(countryBounds.slice(), animate); return; }
    const box = outline.getBBox();
    if (!box.width || !box.height) { move(countryBounds.slice(), animate); return; }
    const width = Math.max(70, box.width * 1.17);
    const height = Math.max(60, box.height * 1.17);
    move([box.x - (width - box.width) / 2, box.y - (height - box.height) / 2, width, height], animate);
  }

  let displayedMarkers = [];
  let drag = null;
  let movedMap = false;
  function update(refit = false) {
    const q = compact(filters.query.trim());
    const pool = directory.institutions.filter(school =>
      (!filters.province || school.province === filters.province) &&
      (filters.type === 'all' || school.kind === filters.type) &&
      (!filters.graduate || school.graduate) && (!filters.ranking || school.rank) &&
      (!q || [school.name, names[school.province], ...school.campuses.flatMap(campus => [campus.city, campus.dli])].some(value => compact(value).includes(q))));
    displayedMarkers = cityMarkers(pool);
    const marker = filters.city && displayedMarkers.find(item => item.id === filters.city);
    if (!marker) filters.city = '';
    const matched = marker ? pool.filter(school => marker.schools.has(school.id)) : pool;
    if (filters.ranking) matched.sort((a, b) => Number(a.rank.replace('=', '')) - Number(b.rank.replace('=', '')));
    root.querySelector('#university-count').textContent = matched.length + (matched.length === 1 ? ' institution' : ' institutions') +
      (marker ? ' in ' + marker.city : filters.province ? ' in ' + names[filters.province] : '');
    clearCity.hidden = !marker;
    clearCity.textContent = marker ? 'Clear city filter' : '';
    mapSelection.hidden = !marker;
    mapSelection.textContent = marker ? marker.city + ' · ' + markerSummary(marker.schools, 4) : '';
    root.querySelector('#map-location').textContent = names[filters.province] || 'Canada';
    const cities = displayedMarkers.length;
    root.querySelector('#map-coverage').textContent = cities + (cities === 1 ? ' campus city' : ' campus cities') + ' in view';
    mapAssistant.dataset.assistantRegion = filters.province;
    mapAssistant.dataset.assistantRegionName = names[filters.province] || '';
    const shortcuts = [...displayedMarkers].sort((a, b) => b.schools.size - a.schools.size).slice(0, 5);
    if (marker && !shortcuts.includes(marker)) shortcuts.unshift(marker);
    cityShortcuts.innerHTML = shortcuts.map(city => `<button type="button" class="secondary" data-shortcut="${esc(city.id)}" aria-pressed="${filters.city === city.id}">${esc(city.city)}</button>`).join('');
    results.innerHTML = matched.length
      ? matched.slice(0, filters.limit).map(school => schoolCard(school, directory, names[school.province])).join('')
      : '<p class="panel empty">No matching institutions. Try a broader search or check the official IRCC directory.</p>';
    root.querySelector('#university-more').hidden = matched.length <= filters.limit;
    draw(displayedMarkers);
    if (refit) fit();
  }

  function selectProvince(code) {
    regionSelect.value = code === filters.province ? '' : code;
    filters.province = regionSelect.value;
    filters.city = ''; filters.limit = 12;
    update(true);
  }
  function selectCity(id, origin = map) {
    filters.city = id === filters.city ? '' : id;
    filters.limit = 12;
    update();
    [...origin.querySelectorAll('[data-city], [data-shortcut]')].find(node => (node.dataset.city || node.dataset.shortcut) === id)?.focus({ preventScroll: true });
  }

  map.addEventListener('click', event => {
    if (movedMap) { movedMap = false; return; }
    const city = event.target.closest('[data-city]');
    const province = event.target.closest('[data-region]');
    if (city) selectCity(city.dataset.city);
    else if (province) selectProvince(province.dataset.region);
  });
  map.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const scale = svg.getScreenCTM()?.a;
    if (!scale) return;
    movedMap = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: bounds.slice(), scale };
  });
  map.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!movedMap && Math.hypot(dx, dy) < 6) return;
    if (!movedMap) map.setPointerCapture(event.pointerId);
    movedMap = true;
    map.classList.add('map-dragging');
    const [x, y, width, height] = drag.origin;
    move([x - dx / drag.scale, y - dy / drag.scale, width, height], false);
  });
  for (const eventName of ['pointerup', 'pointercancel', 'pointerleave']) {
    map.addEventListener(eventName, () => { drag = null; map.classList.remove('map-dragging'); });
  }
  map.addEventListener('keydown', event => {
    const city = event.target.closest('[data-city]');
    if (city && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      selectCity(city.dataset.city);
    }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (dir) {
      event.preventDefault();
      const [x, y, width, height] = bounds;
      move([x + width * dir[0] * .11, y + height * dir[1] * .11, width, height]);
    }
  });
  root.querySelector('.map-controls').addEventListener('click', event => {
    const zoom = event.target.closest('[data-zoom]')?.dataset.zoom;
    if (!zoom) return;
    if (zoom === 'fit') {
      fit();
    } else {
      const factor = zoom === 'in' ? 0.76 : 1.32;
      const [x, y, width, height] = bounds;
      if (width * factor > 28 && width * factor < 1660) {
        move([x + width * (1 - factor) / 2, y + height * (1 - factor) / 2, width * factor, height * factor]);
      }
    }
  });

  cityShortcuts.addEventListener('click', event => {
    const button = event.target.closest('[data-shortcut]');
    if (button) selectCity(button.dataset.shortcut, cityShortcuts);
  });

  regionSelect.addEventListener('change', () => selectProvince(regionSelect.value));
  root.querySelector('#university-query').addEventListener('input', event => { filters.query = event.target.value; filters.limit = 12; update(); });
  root.querySelector('#university-type').addEventListener('change', event => { filters.type = event.target.value; filters.limit = 12; update(); });
  root.querySelector('#university-graduate').addEventListener('change', event => { filters.graduate = event.target.checked; filters.limit = 12; update(); });
  root.querySelector('#university-ranked').addEventListener('change', event => { filters.ranking = event.target.checked; filters.limit = 12; update(); });
  clearCity.addEventListener('click', () => { filters.city = ''; update(); });
  root.querySelector('#university-more').addEventListener('click', () => { filters.limit += 12; update(); });
  update();
  if (filters.province) fit(false);
}
