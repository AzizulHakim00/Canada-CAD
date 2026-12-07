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

export function mountUniversities(root, directory, shapes, query = '') {
  const filters = { province: '', query, type: 'university', graduate: false, ranking: false, city: '', limit: 12 };
  const names = Object.fromEntries(directory.regions.map(region => [region.code, region.name]));
  const schoolsById = new Map(directory.institutions.map(school => [school.id, school]));
  let bounds = countryBounds.slice();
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
      <div class="campus-map-title"><div><h2>University map</h2><p class="small">Select a province or a city marker to filter the directory.</p></div>
        <div class="map-controls" aria-label="Map controls">
          <button type="button" class="secondary" data-zoom="in" aria-label="Zoom in">+</button>
          <button type="button" class="secondary" data-zoom="out" aria-label="Zoom out">−</button>
          <button type="button" class="secondary" data-zoom="fit">Reset</button>
        </div>
      </div>
      <div id="canada-map"></div>
      <p id="map-selection" class="small map-meta" aria-live="polite" hidden></p>
      <p class="small map-meta"><span class="map-marker-key" aria-hidden="true"></span> Campus cities</p>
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

  function markerSummary(ids, limit) {
    return [...ids].slice(0, limit).map(id => {
      const school = schoolsById.get(id);
      return school.name + (school.rank ? ' (QS ' + directory.rankingEdition + ' world ' + school.rank + ')' : '');
    }).join(' · ') + (ids.size > limit ? ' · +' + (ids.size - limit) + ' more' : '');
  }

  function draw(markers = []) {
    const provincePaths = shapes.filter(shape => names[shape.code] && /^[MZ0-9 ,.\-]+$/.test(shape.path)).map(shape =>
      `<path class="province-path${filters.province === shape.code ? ' province-active' : ''}" data-region="${esc(shape.code)}"
        d="${esc(shape.path)}" fill-rule="evenodd"><title>${esc(names[shape.code])}</title></path>`).join('');
    const dots = markers.map(marker => `<g class="city-marker${filters.city === marker.id ? ' city-active' : ''}" data-city="${esc(marker.id)}"
      tabindex="0" role="button" aria-label="${esc(marker.city)} · ${marker.schools.size} institutions" transform="translate(${Number(marker.coords[0])},${Number(marker.coords[1])})">
      <title>${esc(marker.city)} · ${esc(markerSummary(marker.schools, 3))}</title><circle r="${marker.schools.size > 1 ? 8 : 5.5}"></circle></g>`).join('');
    map.innerHTML = `<svg viewBox="${bounds.join(' ')}" aria-label="Interactive map of Canadian provinces and university cities">${provincePaths}${dots}</svg>`;
  }

  function fit(markers) {
    const outline = filters.province && map.querySelector('[data-region="' + filters.province + '"]');
    if (!outline) { bounds = countryBounds.slice(); return; }
    const box = outline.getBBox();
    if (!box.width || !box.height) { bounds = countryBounds.slice(); return; }
    const width = Math.max(70, box.width * 1.17);
    const height = Math.max(60, box.height * 1.17);
    bounds = [box.x - (width - box.width) / 2, box.y - (height - box.height) / 2, width, height];
    draw(markers);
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
    results.innerHTML = matched.length
      ? matched.slice(0, filters.limit).map(school => schoolCard(school, directory, names[school.province])).join('')
      : '<p class="panel empty">No matching institutions. Try a broader search or check the official IRCC directory.</p>';
    root.querySelector('#university-more').hidden = matched.length <= filters.limit;
    draw(displayedMarkers);
    if (refit) fit(displayedMarkers);
  }

  function selectProvince(code) {
    regionSelect.value = code === filters.province ? '' : code;
    filters.province = regionSelect.value;
    filters.city = ''; filters.limit = 12;
    update(true);
    map.querySelector('svg').setAttribute('viewBox', bounds.join(' '));
  }
  function selectCity(id) {
    filters.city = id === filters.city ? '' : id;
    filters.limit = 12;
    update();
    [...map.querySelectorAll('[data-city]')].find(node => node.dataset.city === id)?.focus();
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
    const scale = map.querySelector('svg').getScreenCTM()?.a;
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
    const [x, y, width, height] = drag.origin;
    bounds = [x - dx / drag.scale, y - dy / drag.scale, width, height];
    map.querySelector('svg').setAttribute('viewBox', bounds.join(' '));
  });
  for (const eventName of ['pointerup', 'pointercancel', 'pointerleave']) {
    map.addEventListener(eventName, () => { drag = null; });
  }
  map.addEventListener('keydown', event => {
    const city = event.target.closest('[data-city]');
    if (city && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      selectCity(city.dataset.city);
    }
  });
  root.querySelector('.map-controls').addEventListener('click', event => {
    const zoom = event.target.closest('[data-zoom]')?.dataset.zoom;
    if (!zoom) return;
    if (zoom === 'fit') {
      fit(displayedMarkers);
    } else {
      const factor = zoom === 'in' ? 0.76 : 1.32;
      const [x, y, width, height] = bounds;
      if (width * factor > 28 && width * factor < 1660) {
        bounds = [x + width * (1 - factor) / 2, y + height * (1 - factor) / 2, width * factor, height * factor];
      }
    }
    map.querySelector('svg').setAttribute('viewBox', bounds.join(' '));
  });

  regionSelect.addEventListener('change', () => selectProvince(regionSelect.value));
  root.querySelector('#university-query').addEventListener('input', event => { filters.query = event.target.value; filters.limit = 12; update(); });
  root.querySelector('#university-type').addEventListener('change', event => { filters.type = event.target.value; filters.limit = 12; update(); });
  root.querySelector('#university-graduate').addEventListener('change', event => { filters.graduate = event.target.checked; filters.limit = 12; update(); });
  root.querySelector('#university-ranked').addEventListener('change', event => { filters.ranking = event.target.checked; filters.limit = 12; update(); });
  clearCity.addEventListener('click', () => { filters.city = ''; update(); });
  root.querySelector('#university-more').addEventListener('click', () => { filters.limit += 12; update(); });
  update();
}
