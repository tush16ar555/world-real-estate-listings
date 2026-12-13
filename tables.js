(function(){
  const {usd, int, short, pct, enc, P, CHEAP, DEAR, hoverM, pickCity} = window.RE;
  const sel = () => {
    const d = dash.data('markets');
    if (d.status !== 'ok') return null;
    const c = P().country || '';
    return d.data.filter((r) => c ? r.country === c : true).map((r) => ({city: r.city, country: r.country, n: +r.listings, adj: +r.adjusted_ppm2, lvl: +r.country_level_ppm2, disc: +r.discount_vs_country_pct, med: +r.median_price_usd, raw: +r.raw_median_ppm2, dlo: +r.discount_ci_low_pct, dhi: +r.discount_ci_high_pct, clear: r.clear_value_market === 'yes', level: r.market_level || ''}));
  };

  dash.draw('markets-chart', (el) => {
    const d = dash.data('markets');
    el.replaceChildren();
    if (d.status === 'error') { el.textContent = 'Market data failed to load.'; return; }
    const all = sel();
    if (!all) { el.textContent = '—'; return; }
    const c = P().country || '';
    let data = (c ? all : all.filter((r) => r.n >= 200)).sort((a, b) => a.disc - b.disc);
    data = data.slice(0, 12);
    if (!data.length) { el.textContent = 'No city markets with enough listings in this country.'; return; }
    const label = (r) => c ? r.city : r.city + ', ' + r.country;
    const W = Math.max(260, window.RE.width(el)), rowH = 24;
    const svg = d3.select(el).append('svg').attr('role', 'img').attr('aria-label', 'Cities with the largest discount to their country level');
    const probe = svg.append('g');
    const maxLab = Math.min(W * 0.48, d3.max(data, (r) => probe.append('text').attr('class', 'lab').text(label(r)).node().getComputedTextLength()) || 100);
    probe.remove();
    const m = {l: maxLab + 12, r: 48, t: 4, b: 22};
    const H = m.t + m.b + data.length * rowH;
    svg.attr('viewBox', `0 0 ${W} ${H}`);
    const lo = Math.min(0, d3.min(data, (r) => r.disc)), hi = Math.max(0, d3.max(data, (r) => r.disc));
    const x = d3.scaleLinear().domain([lo, hi]).range([m.l, W - m.r]).nice();
    const y = d3.scaleBand().domain(data.map(label)).range([m.t, H - m.b]).padding(0.25);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(4).tickFormat((v) => v + '%')).call((g) => { g.select('.domain').remove(); g.selectAll('line').attr('stroke', 'var(--cds-chart-grid)').attr('y1', -(H - m.t - m.b)); });
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-axis)');
    const tip = window.RE.tip(el);
    const g = svg.append('g').selectAll('g').data(data).join('g').style('cursor', 'pointer')
      .attr('data-hm', (r) => r.city + '|' + r.country);
    window.RE.wire(g, tip, {key: (r) => r.city + '|' + r.country, hover: hoverM, click: (r) => pickCity(r.city, r.country),
      label: (r) => r.city + ', ' + r.country + ', ' + pct(r.disc) + ' against the country level',
      lines: (r) => [[r.city + ', ' + r.country], ['vs country', pct(r.disc)], ['95% range', pct(r.dlo) + ' to ' + pct(r.dhi)], ['Clear value market', r.clear ? 'yes' : 'no'], ['Adjusted', usd(r.adj) + '/m²'], ['Country level', usd(r.lvl) + '/m²'], ['Listings', int(r.n)], ['Median price', short(r.med)], window.RE.miniCity(r.disc, r.dlo, r.dhi)]});
    g.append('rect').attr('x', (r) => x(Math.min(0, r.disc))).attr('y', (r) => y(label(r))).attr('height', y.bandwidth()).attr('width', (r) => Math.max(1, Math.abs(x(r.disc) - x(0)))).attr('rx', 2)
      .style('fill', (r) => r.disc < 0 ? CHEAP : DEAR).style('fill-opacity', (r) => r.clear ? 1 : 0.4);
    g.append('text').attr('class', 'lab').attr('x', m.l - 8).attr('y', (r) => y(label(r)) + y.bandwidth() / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((r) => { const s = label(r); return s.length > 40 ? s.slice(0, 38) + '…' : s; });
    g.append('text').attr('x', (r) => r.disc < 0 ? x(0) + 4 : x(r.disc) + 4).attr('y', (r) => y(label(r)) + y.bandwidth() / 2).attr('dy', '0.35em').text((r) => pct(r.disc));
  });

  dash.draw('markets-rows', (tb) => {
    tb.replaceChildren();
    const all = sel();
    if (!all) return;
    all.sort((a, b) => a.disc - b.disc).forEach((r) => {
      const tr = document.createElement('tr');
      tr.setAttribute('data-key', enc(r.city) + ',' + enc(r.country));
      tr.setAttribute('data-hm', r.city + '|' + r.country);
      tr.className = 'clickable' + (P().city === r.city && P().country === r.country ? ' sel' : '');
      tr.onclick = () => pickCity(r.city, r.country);
      window.RE.rowKeys(tr, tr.onclick);
      tr.onfocus = () => hoverM(r.city + '|' + r.country); tr.onblur = () => hoverM(null);
      tr.onmouseenter = () => hoverM(r.city + '|' + r.country);
      tr.onmouseleave = () => hoverM(null);
      [[r.city], [r.country], [int(r.n), 1], [usd(r.adj), 1], [usd(r.lvl), 1], [pct(r.disc), 1, r.disc < 0 ? 'cheap' : 'dear'], [r.clear ? 'yes' : 'no', 0, r.clear && r.disc < 0 ? 'cheap' : ''], [r.level], [short(r.med), 1]].forEach(([v, n, cls]) => { const td = document.createElement('td'); td.className = [n ? 'n' : '', cls || ''].join(' ').trim(); td.textContent = v; tr.appendChild(td); });
      tb.appendChild(tr);
    });
  });

  dash.draw('bargain-rows', (tb) => {
    tb.replaceChildren();
    const d = dash.data('bargain_listings');
    if (d.status === 'error') { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 10; td.textContent = 'Listings failed to load.'; return; }
    if (d.status !== 'ok') return;
    const p = P();
    const by = {
      gap: (a, b) => +a.gap_pct - +b.gap_pct,
      price: (a, b) => +a.price_usd - +b.price_usd,
      ppm2: (a, b) => +a.price_per_m2 - +b.price_per_m2,
      area: (a, b) => +b.total_area_m2 - +a.total_area_m2,
      newest: (a, b) => (+b.year_built || 0) - (+a.year_built || 0)
    }[p.sort] || ((a, b) => +a.gap_pct - +b.gap_pct);
    const list = d.data.filter(window.RE.match(p)).sort(by).slice(0, 100);
    if (!list.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 10; td.textContent = 'No flagged listings match this selection.'; return; }
    list.forEach((r) => {
      const tr = document.createElement('tr');
      tr.setAttribute('data-key', enc(r.listing_id));
      const cells = [[r.city], [r.country], [r.property_type], [int(+r.total_area_m2), 1], [short(+r.price_usd), 1], [short(+r.predicted_price_usd), 1], [pct(+r.gap_pct), 1, 'cheap'], [usd(+r.price_per_m2), 1], [r.year_built ? String(Math.round(+r.year_built)) : '', 1]];
      cells.forEach(([v, n, cls]) => { const td = document.createElement('td'); td.className = [n ? 'n' : '', cls || ''].join(' ').trim(); td.textContent = v; tr.appendChild(td); });
      const td = document.createElement('td');
      if (/^https?:\/\//.test(r.url || '')) { const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'View'; td.appendChild(a); } else td.textContent = r.url || '';
      tr.appendChild(td);
      tb.appendChild(tr);
    });
  });
})();
