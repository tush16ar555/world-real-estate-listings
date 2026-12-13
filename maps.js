(function(){
  const {usd, int, short, pct, P, CHEAP, DEAR, hoverC, hoverM, pickCity} = window.RE;
  const NAME = {'Czechia': 'Czech Republic', 'N. Cyprus': 'Northern Cyprus', 'United Arab Emirates': 'UAE'};
  const shapes = () => {
    const d = dash.data('country_shapes');
    if (d.status !== 'ok') return null;
    const rows = Array.isArray(d.data) ? d.data : (d.data && d.data.rows) || [];
    return rows.map((r) => ({type: 'Feature', properties: {name: NAME[r.name] || r.name},
      geometry: {type: r.type, coordinates: typeof r.coordinates === 'string' ? JSON.parse(r.coordinates) : r.coordinates}}));
  };
  const box = (pts) => ({type: 'MultiPoint', coordinates: pts});
  const state = (el, ids) => {
    const st = ids.map((id) => dash.data(id).status);
    if (st.includes('error')) { el.replaceChildren(); el.textContent = 'Map data failed to load.'; return false; }
    if (!st.every((s) => s === 'ok')) { el.replaceChildren(); el.textContent = '—'; return false; }
    return true;
  };
  const baseMap = (svg, path, feats, fill, stroke) => svg.append('g').selectAll('path').data(feats).join('path')
    .attr('d', path).style('fill', fill).style('stroke', stroke || 'var(--color-border-line)').style('stroke-width', 0.5);

  // five price steps, one per fifth of the 20 countries, breakpoints rounded to $50:
  // strong teal, light teal, neutral middle, light orange, strong orange
  const STEPS = [{fill: CHEAP, op: 1}, {fill: CHEAP, op: 0.5}, {fill: 'var(--color-fg-muted)', op: 0.6}, {fill: DEAR, op: 0.5}, {fill: DEAR, op: 1}];
  const breaks = () => {
    const v = dash.data('countries').data.map((r) => +r.adjusted_ppm2).sort(d3.ascending);
    return [0.2, 0.4, 0.6, 0.8].map((p) => Math.round(d3.quantile(v, p) / 50) * 50);
  };
  const stepOf = (v, b) => d3.bisectRight(b, v);
  const bandText = (i, b) => i === 0 ? 'under ' + usd(b[0]) : i === b.length ? usd(b[b.length - 1]) + ' and up' : usd(b[i - 1]) + '–' + usd(b[i]);
  let band = () => '';

  dash.draw('country-map-legend', (el) => {
    el.replaceChildren();
    const d = dash.data('countries');
    if (d.status !== 'ok') { el.textContent = '—'; return; }
    const b = breaks();
    const n = d3.rollup(d.data, (x) => x.length, (r) => stepOf(+r.adjusted_ppm2, b));
    STEPS.forEach((s, k) => {
      const item = document.createElement('span'); item.className = 'step';
      const i = document.createElement('i'); i.style.background = s.fill; i.style.opacity = s.op;
      item.append(i, document.createTextNode(bandText(k, b) + ' (' + (n.get(k) || 0) + ')'));
      el.appendChild(item);
    });
    const u = document.createElement('span'); u.textContent = 'per m², number of countries in brackets'; el.appendChild(u);
  });

  dash.draw('country-map', (el) => {
    if (!state(el, ['countries', 'country_shapes'])) return;
    el.replaceChildren();
    const feats = shapes();
    const rows = new Map(dash.data('countries').data.map((r) => [r.country, r]));
    const b = breaks();
    band = (v) => bandText(stepOf(v, b), b);
    const sel = P().country || '';
    const W = Math.max(280, window.RE.width(el)), H = Math.round(Math.max(300, Math.min(600, W * 0.52)));
    const proj = d3.geoMercator().fitExtent([[8, 8], [W - 8, H - 8]], box([[-10, 5], [102, 62]]));
    const path = d3.geoPath(proj);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Map of adjusted asking price per square metre by country');
    const tip = window.RE.tip(el);
    const other = feats.filter((f) => !rows.has(f.properties.name));
    const mine = feats.filter((f) => rows.has(f.properties.name));
    baseMap(svg, path, other, 'var(--cds-chart-grid)');
    const dv = (f) => { const s = STEPS[stepOf(+rows.get(f.properties.name).adjusted_ppm2, b)]; return {fill: s.fill, op: s.op}; };
    const cp = svg.append('g').selectAll('path').data(mine).join('path').attr('d', path)
      .attr('data-hc', (f) => f.properties.name).classed('dim', (f) => !!sel && f.properties.name !== sel)
      .style('fill', (f) => dv(f).fill)
      .style('fill-opacity', (f) => dv(f).op)
      .style('stroke', (f) => f.properties.name === sel ? 'var(--color-fg)' : 'var(--color-bg)')
      .style('stroke-width', (f) => f.properties.name === sel ? 2 : 0.8)
      .style('cursor', 'pointer');
    window.RE.wire(cp, tip, {key: (f) => f.properties.name, hover: hoverC,
      click: (f) => dash.setParams({country: f.properties.name === sel ? null : f.properties.name, city: null}),
      label: (f) => { const r = rows.get(f.properties.name); return r.country + ', adjusted ' + usd(+r.adjusted_ppm2) + ' per square metre, rank ' + r.adjusted_rank + ' of 20'; },
      lines: (f) => { const r = rows.get(f.properties.name); return [[r.country], ['Adjusted', usd(+r.adjusted_ppm2) + '/m²'], ['Price band', band(+r.adjusted_ppm2)], ['Rank', r.adjusted_rank + ' of 20'], ['Raw median', usd(+r.raw_median_ppm2) + '/m²'], ['Listings', int(+r.listings)], window.RE.miniCountry(r, [...rows.values()])]; }});
  });

  dash.draw('city-map', (el) => {
    if (!state(el, ['markets', 'country_shapes'])) return;
    el.replaceChildren();
    const feats = shapes();
    const c = P().country || '';
    const b = dash.data('bargain_listings');
    const flagged = b.status === 'ok' ? d3.rollup(b.data, (v) => v.length, (r) => r.country + '|' + r.city) : null;
    const pts = dash.data('markets').data.filter((r) => r.lat !== '' && r.lat != null && (!c || r.country === c))
      .map((r) => ({city: r.city, country: r.country, n: +r.listings, disc: +r.discount_vs_country_pct, dlo: +r.discount_ci_low_pct, dhi: +r.discount_ci_high_pct, adj: +r.adjusted_ppm2, lvl: +r.country_level_ppm2, clear: r.clear_value_market === 'yes', lat: +r.lat, lon: +r.lon, level: r.market_level}))
      .sort((a, b) => b.n - a.n);
    const W = Math.max(280, window.RE.width(el)), H = Math.round(Math.max(320, Math.min(600, W * 0.6)));
    if (!pts.length) { el.textContent = 'No mapped markets for this country.'; return; }
    const ext = d3.extent(pts, (p) => p.lon), eyt = d3.extent(pts, (p) => p.lat);
    const pad = c ? 0.6 : 1;
    const proj = d3.geoMercator().fitExtent([[24, 24], [W - 24, H - 24]], box([[ext[0] - pad, eyt[0] - pad], [ext[1] + pad, eyt[1] + pad]]));
    const path = d3.geoPath(proj);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'City markets map');
    const g = svg.append('g');
    baseMap(g, path, feats, (f) => (!c || f.properties.name === c) ? 'var(--color-bg)' : 'var(--cds-chart-grid)', 'var(--cds-chart-axis)');
    const r = d3.scaleSqrt().domain([0, d3.max(pts, (p) => p.n)]).range([0, c ? 22 : 16]);
    const maxGap = d3.max(pts, (p) => Math.abs(p.disc)) || 1;
    const tip = window.RE.tip(el);
    const dots = g.append('g').selectAll('circle').data(pts).join('circle')
      .attr('cx', (p) => proj([p.lon, p.lat])[0]).attr('cy', (p) => proj([p.lon, p.lat])[1])
      .attr('r', (p) => Math.max(2.5, r(p.n)))
      .attr('data-hm', (p) => p.city + '|' + p.country).style('cursor', 'pointer')
      .style('fill', (p) => p.disc < 0 ? CHEAP : DEAR)
      .style('fill-opacity', (p) => 0.35 + 0.6 * Math.min(1, Math.abs(p.disc) / Math.min(60, maxGap)))
      .style('stroke', (p) => p.clear ? 'var(--color-fg)' : 'var(--color-bg)')
      .style('stroke-width', (p) => p.clear ? 1.5 : 0.6);
    window.RE.wire(dots, tip, {key: (p) => p.city + '|' + p.country, hover: hoverM, click: (p) => pickCity(p.city, p.country),
      label: (p) => p.city + ', ' + p.country + ', ' + pct(p.disc) + ' against the country level',
      lines: (p) => {
        const f = flagged ? (flagged.get(p.country + '|' + p.city) || 0) : null;
        return [[p.city + ', ' + p.country], ['vs country', pct(p.disc)], ['Adjusted', usd(p.adj) + '/m²'], ['Country level', usd(p.lvl) + '/m²'], ['Listings', int(p.n)], ...(f != null ? [['Flagged as possible bargains', int(f)]] : []), ...(p.clear ? [['Clear value market', 'yes']] : []), window.RE.miniCity(p.disc, p.dlo, p.dhi)];
      }});
    const zoom = d3.zoom().scaleExtent([1, 12]).translateExtent([[-W, -H], [2 * W, 2 * H]]).on('zoom', (ev) => {
      g.attr('transform', ev.transform);
      dots.attr('r', (p) => Math.max(2.5, r(p.n)) / Math.sqrt(ev.transform.k)).style('stroke-width', (p) => (p.clear ? 1.5 : 0.6) / ev.transform.k);
      g.selectAll('path').style('stroke-width', 0.5 / ev.transform.k);
    });
    svg.call(zoom);
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'linkbtn mapbtn'; btn.textContent = 'Reset view';
    btn.onclick = () => svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity);
    el.appendChild(btn);
  });

  dash.draw('unplaced', (el) => {
    const d = dash.data('markets');
    if (d.status !== 'ok') { el.textContent = '—'; return; }
    const list = d.data.filter((r) => r.lat === '' || r.lat == null).map((r) => r.city + ' (' + r.country + ')');
    el.textContent = list.length ? list.join('; ') + '.' : 'none.';
  });
})();
