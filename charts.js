(function(){
  const {num, usd, int, short, pct, P, CHEAP, DEAR, hoverC} = window.RE;
  const setCountry = (name) => dash.setParams({country: (P().country || '') === name ? null : name, city: null});
  const rows = () => { const d = dash.data('countries'); return d.status === 'ok' ? d.data : null; };
  const byRank = (k) => { const r = rows(); return r ? r.find((x) => +x.adjusted_rank === k) : null; };
  const txt = (name, f) => dash.draw(name, (el) => { const v = f(); el.textContent = v == null ? '—' : v; el.classList.toggle('dash-skeleton', dash.data('countries').status === 'loading'); });

  txt('cheap-name', () => byRank(1)?.country);
  txt('cheap-val', () => byRank(1) ? usd(+byRank(1).adjusted_ppm2) : null);
  txt('dear-name', () => byRank(20)?.country);
  txt('dear-val', () => byRank(20) ? usd(+byRank(20).adjusted_ppm2) : null);
  txt('k-cheap', () => byRank(1) ? usd(+byRank(1).adjusted_ppm2) : null);
  txt('k-cheap-name', () => byRank(1)?.country);
  txt('k-dear', () => byRank(20) ? usd(+byRank(20).adjusted_ppm2) : null);
  txt('k-dear-name', () => byRank(20)?.country);

  const tot = (field) => (el) => { const t = dash.data('totals'); el.textContent = t.status === 'ok' && t.data && t.data[0] ? int(t.data[0][field]) : '—'; if (t.status !== 'loading') el.classList.remove('dash-skeleton'); };
  dash.draw('k-listings', tot('listings'));
  dash.draw('k-bargains', tot('bargains'));
  dash.draw('b-count', (el) => { const t = dash.data('bargain_count'); el.textContent = t.status === 'ok' && t.data != null ? int(t.data) : '—'; });

  // country cards: each mark points at the chosen country's row
  const cur = () => { const r = rows(); const c = P().country; return r && c ? r.find((x) => x.country === c) : null; };
  const cdraw = (name, f) => dash.draw(name, (el) => {
    const r = cur();
    if (r) el.setAttribute('data-where', 'country=' + window.RE.enc(r.country)); else el.removeAttribute('data-where');
    el.textContent = r ? f(r) : '—';
  });
  cdraw('c-adj', (r) => usd(+r.adjusted_ppm2));
  cdraw('c-rank', (r) => int(+r.adjusted_rank));
  cdraw('c-raw', (r) => usd(+r.raw_median_ppm2));
  cdraw('c-adjpct', (r) => pct(+r.adjustment_pct));
  cdraw('c-listings', (r) => int(+r.listings));
  cdraw('c-apts', (r) => d3.format('.0f')(+r.share_apartments) + '%');
  cdraw('c-median', (r) => short(+r.median_price_usd));
  cdraw('c-bargains', (r) => int(+r.bargains_flagged));
  cdraw('c-share', (r) => d3.format('.1f')(+r.bargain_share_pct) + '%');
  cdraw('c-err', (r) => d3.format('.1f')(+r.median_abs_pct_error) + '%');

  // adjustment badge: how far adjusting for property mix moved the price from the raw median
  const badge = (el, r) => {
    el.className = 'badge';
    if (!r) { el.textContent = '—'; return; }
    const v = +r.adjustment_pct;
    el.classList.add(v < 0 ? 'cheap-b' : 'dear-b');
    el.textContent = (v > 0 ? '+' : '') + d3.format('.0f')(v) + '% vs raw median';
    el.title = 'Adjusting for property type, size, age and rooms moves the price ' + (v < 0 ? 'down' : 'up') + ' ' + d3.format('.1f')(Math.abs(v)) + '% from the raw median of ' + usd(+r.raw_median_ppm2) + '/m²';
  };
  dash.draw('k-cheap-badge', (el) => badge(el, byRank(1)));
  dash.draw('k-dear-badge', (el) => badge(el, byRank(20)));
  dash.draw('c-badge', (el) => { const r = cur(); if (r) el.setAttribute('data-where', 'country=' + window.RE.enc(r.country)); else el.removeAttribute('data-where'); badge(el, r); });
  // 1-20 rank strip: one cell per country, cheapest left, the card's country marked
  const strip = (el, r) => {
    el.replaceChildren();
    const all = rows();
    if (!all || !r) return;
    const mid = d3.median(all, (x) => +x.adjusted_ppm2);
    all.slice().sort((a, b) => +a.adjusted_rank - +b.adjusted_rank).forEach((x) => {
      const i = document.createElement('i');
      i.style.background = +x.adjusted_ppm2 <= mid ? CHEAP : DEAR;
      if (x.country === r.country) i.className = 'on';
      i.title = x.adjusted_rank + '. ' + x.country + ' ' + usd(+x.adjusted_ppm2) + '/m²';
      el.appendChild(i);
    });
    el.setAttribute('aria-label', r.country + ' is ' + r.adjusted_rank + ' of 20, 1 is cheapest');
  };
  dash.draw('k-cheap-strip', (el) => strip(el, byRank(1)));
  dash.draw('k-dear-strip', (el) => strip(el, byRank(20)));
  dash.draw('c-strip', (el) => strip(el, cur()));

  dash.draw('country-select', (sel) => {
    const r = rows();
    const list = r ? r.slice().sort((a, b) => d3.ascending(a.country, b.country)) : [];
    sel.replaceChildren(new Option('All countries', ''), ...list.map((x) => new Option(x.country, x.country)));
    sel.value = P().country || '';
    sel.onchange = () => dash.setParams({country: sel.value || null, city: null});
  });

  // shared tooltip: lines are [label, value] pairs, the first a title; a DOM node is added as is
  window.RE.tip = (el) => {
    const t = document.createElement('div'); t.className = 'tip'; t.hidden = true; t.setAttribute('role', 'tooltip'); el.appendChild(t);
    const api = {
      show(ev, lines) {
        t.replaceChildren(...lines.map((ln, i) => {
          if (ln && ln.nodeType) return ln;
          const [a, b] = ln;
          const d = document.createElement('div'); if (i === 0) { d.style.fontWeight = '500'; d.textContent = a; } else { const s = document.createElement('span'); s.className = 't'; s.textContent = a + ': '; d.append(s, document.createTextNode(b)); } return d;
        }));
        t.hidden = false;
        const box = el.getBoundingClientRect();
        let x = ev.clientX - box.left + 12, y = ev.clientY - box.top + 12;
        if (x + t.offsetWidth > box.width) x = Math.max(0, ev.clientX - box.left - t.offsetWidth - 12);
        if (y + t.offsetHeight > box.height && box.height > t.offsetHeight) y = Math.max(0, ev.clientY - box.top - t.offsetHeight - 12);
        t.style.left = x + 'px'; t.style.top = y + 'px';
      },
      showAt(node, lines) { const r = node.getBoundingClientRect(); api.show({clientX: r.left + r.width / 2, clientY: r.top + r.height / 2}, lines); },
      hide() { t.hidden = true; }
    };
    return api;
  };

  // one set of handlers for mouse, touch and keyboard on a chart mark.
  // touch: the first tap shows the tooltip, a second tap on the same mark acts like a click.
  window.RE.wire = (sel, tip, o) => {
    let tapped = null, skip = false;
    sel.attr('tabindex', 0).attr('role', o.click ? 'button' : 'img').attr('aria-label', (d) => o.label ? o.label(d) : null)
      .on('mouseenter', (ev, d) => { if (o.hover) o.hover(o.key(d)); })
      .on('mousemove', (ev, d) => tip.show(ev, o.lines(d)))
      .on('mouseleave', () => { tip.hide(); if (o.hover) o.hover(null); })
      .on('focus', (ev, d) => { if (o.hover) o.hover(o.key(d)); tip.showAt(ev.currentTarget, o.lines(d)); })
      .on('blur', () => { tip.hide(); if (o.hover) o.hover(null); })
      .on('keydown', (ev, d) => { if (o.click && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); o.click(d); } })
      .on('pointerup', (ev, d) => {
        if (ev.pointerType === 'mouse') return;
        const k = o.key(d); skip = tapped !== k; tapped = k;
        if (o.hover) o.hover(k);
        tip.show(ev, o.lines(d));
      })
      .on('click', (ev, d) => { if (skip) { skip = false; return; } if (o.click) o.click(d); });
  };
  // keyboard for clickable table rows
  window.RE.rowKeys = (tr, fn) => { tr.tabIndex = 0; tr.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fn(); } }; };

  // tooltip mini bars
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (p, tag, a) => { const e = document.createElementNS(NS, tag); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); p.appendChild(e); return e; };
  // a country's adjusted price with its 95% range (bar) and raw median (ring), on the scale of all 20 countries
  window.RE.miniCountry = (r, all) => {
    const wrap = document.createElement('div'); wrap.className = 'mini';
    const W = 200, H = 22;
    const lo = d3.min(all, (x) => +x.ci_low || +x.adjusted_ppm2) * 0.95, hi = d3.max(all, (x) => Math.max(+x.ci_high || 0, +x.adjusted_ppm2, +x.raw_median_ppm2)) * 1.02;
    const x = d3.scaleLinear().domain([lo, hi]).range([4, W - 4]).clamp(true);
    const mid = d3.median(all, (q) => +q.adjusted_ppm2);
    const s = mk(wrap, 'svg', {viewBox: `0 0 ${W} ${H}`, width: W, height: H});
    mk(s, 'line', {x1: 4, x2: W - 4, y1: 11, y2: 11, style: 'stroke:var(--cds-chart-grid);stroke-width:2'});
    const a = +r.adjusted_ppm2, l = +r.ci_low || a, h = +r.ci_high || a;
    const col = a <= mid ? CHEAP : DEAR;
    mk(s, 'rect', {x: x(l), y: 6, width: Math.max(2, x(h) - x(l)), height: 10, rx: 2, style: `fill:${col};opacity:.45`});
    mk(s, 'rect', {x: x(a) - 1.5, y: 3, width: 3, height: 16, style: `fill:${col}`});
    mk(s, 'circle', {cx: x(+r.raw_median_ppm2), cy: 11, r: 3.5, style: 'fill:var(--cds-surface-popover);stroke:var(--color-fg);stroke-width:1.5'});
    const c = document.createElement('div'); c.className = 't'; c.textContent = 'bar: adjusted and 95% range · ring: raw median';
    wrap.appendChild(c);
    return wrap;
  };
  // a city's gap to its country, with its 95% range as a whisker, on a fixed -60% to +60% scale
  window.RE.miniCity = (disc, dlo, dhi) => {
    const wrap = document.createElement('div'); wrap.className = 'mini';
    const W = 200, H = 22;
    const x = d3.scaleLinear().domain([-60, 60]).range([6, W - 6]).clamp(true);
    const s = mk(wrap, 'svg', {viewBox: `0 0 ${W} ${H}`, width: W, height: H});
    mk(s, 'line', {x1: 6, x2: W - 6, y1: 11, y2: 11, style: 'stroke:var(--cds-chart-grid);stroke-width:2'});
    mk(s, 'line', {x1: x(0), x2: x(0), y1: 2, y2: 20, style: 'stroke:var(--cds-chart-axis)'});
    const col = disc < 0 ? CHEAP : DEAR;
    if (isFinite(dlo) && isFinite(dhi)) {
      mk(s, 'line', {x1: x(dlo), x2: x(dhi), y1: 11, y2: 11, style: `stroke:${col};stroke-width:2`});
      [dlo, dhi].forEach((v) => mk(s, 'line', {x1: x(v), x2: x(v), y1: 7, y2: 15, style: `stroke:${col};stroke-width:1.5`}));
    }
    mk(s, 'circle', {cx: x(disc), cy: 11, r: 4.5, style: `fill:${col}`});
    const c = document.createElement('div'); c.className = 't'; c.textContent = 'gap to country, whisker: 95% range (scale ±60%)';
    wrap.appendChild(c);
    return wrap;
  };

  dash.draw('country-chart', (el) => {
    const d = dash.data('countries');
    el.replaceChildren();
    if (d.status === 'error') { el.textContent = 'Country data failed to load.'; return; }
    if (d.status !== 'ok') { el.textContent = '—'; return; }
    const data = d.data.map((r) => ({c: r.country, adj: +r.adjusted_ppm2, raw: +r.raw_median_ppm2, rank: +r.adjusted_rank, n: +r.listings, apct: +r.adjustment_pct, lo: +r.ci_low, hi: +r.ci_high})).sort((a, b) => a.adj - b.adj);
    const sel = P().country || '';
    const W = Math.max(280, window.RE.width(el)), rowH = 24;
    const svg = d3.select(el).append('svg').attr('role', 'img').attr('aria-label', 'Adjusted and raw asking price per square metre by country');
    const probe = svg.append('g');
    const labW = d3.max(data, (r) => probe.append('text').attr('class', 'lab').text(r.c).node().getComputedTextLength()) || 90;
    probe.remove();
    const m = {l: labW + 12, r: 64, t: 6, b: 24};
    const H = m.t + m.b + data.length * rowH;
    svg.attr('viewBox', `0 0 ${W} ${H}`);
    const x = d3.scaleLinear().domain([0, d3.max(data, (r) => Math.max(r.adj, r.raw, r.hi || 0)) * 1.05]).range([m.l, W - m.r]).nice();
    const y = d3.scaleBand().domain(data.map((r) => r.c)).range([m.t, H - m.b]).padding(0.25);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((W - m.l - m.r) / 80))).tickFormat((v) => '$' + d3.format('~s')(v))).call((g) => { g.select('.domain').remove(); g.selectAll('line').attr('stroke', 'var(--cds-chart-grid)').attr('y1', -(H - m.t - m.b)); });
    const tip = window.RE.tip(el);
    const mid = d3.median(data, (r) => r.adj);
    const g = svg.append('g').selectAll('g').data(data).join('g').style('cursor', 'pointer')
      .attr('data-hc', (r) => r.c).classed('dim', (r) => !!sel && r.c !== sel);
    window.RE.wire(g, tip, {key: (r) => r.c, hover: hoverC, click: (r) => setCountry(r.c),
      label: (r) => r.c + ', adjusted ' + usd(r.adj) + ' per square metre, rank ' + r.rank + ' of 20',
      lines: (r) => [[r.c], ['Adjusted', usd(r.adj) + '/m²'], ...(r.lo && r.hi ? [['95% range', usd(r.lo) + ' to ' + usd(r.hi)]] : []), ['Raw median', usd(r.raw) + '/m²'], ['Adjustment', window.RE.pct(r.apct)], ['Rank', r.rank + ' of 20'], ['Listings', int(r.n)], window.RE.miniCountry(d.data.find((q) => q.country === r.c), d.data)]});
    g.append('rect').attr('x', m.l).attr('y', (r) => y(r.c)).attr('height', y.bandwidth()).attr('width', (r) => Math.max(1, x(r.adj) - m.l)).attr('rx', 2)
      .style('fill', (r) => r.adj <= mid ? CHEAP : DEAR)
      .style('stroke', (r) => r.c === sel ? 'var(--color-fg)' : null).style('stroke-width', (r) => r.c === sel ? 2 : null);
    // 95% range as an error bar
    const eb = g.filter((r) => r.lo && r.hi).append('g').attr('class', 'eb').style('pointer-events', 'none');
    eb.append('line').attr('x1', (r) => x(r.lo)).attr('x2', (r) => x(r.hi)).attr('y1', (r) => y(r.c) + y.bandwidth() / 2).attr('y2', (r) => y(r.c) + y.bandwidth() / 2);
    eb.append('line').attr('x1', (r) => x(r.lo)).attr('x2', (r) => x(r.lo)).attr('y1', (r) => y(r.c) + 3).attr('y2', (r) => y(r.c) + y.bandwidth() - 3);
    eb.append('line').attr('x1', (r) => x(r.hi)).attr('x2', (r) => x(r.hi)).attr('y1', (r) => y(r.c) + 3).attr('y2', (r) => y(r.c) + y.bandwidth() - 3);
    g.append('circle').attr('cx', (r) => x(r.raw)).attr('cy', (r) => y(r.c) + y.bandwidth() / 2).attr('r', 3.5).style('fill', 'var(--color-bg)').style('stroke', 'var(--color-fg)').style('stroke-width', 1.5);
    g.append('text').attr('class', 'lab').attr('x', m.l - 8).attr('y', (r) => y(r.c) + y.bandwidth() / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((r) => r.c).style('font-weight', (r) => r.c === sel ? 600 : null);
    g.append('text').attr('x', (r) => Math.max(x(r.adj), x(r.raw), r.hi ? x(r.hi) : 0) + 8).attr('y', (r) => y(r.c) + y.bandwidth() / 2).attr('dy', '0.35em').text((r) => usd(r.adj));
    g.append('rect').attr('x', 0).attr('y', (r) => y(r.c) - 2).attr('width', W).attr('height', y.bandwidth() + 4).style('fill', 'transparent');
  });

  dash.draw('accuracy-chart', (el) => {
    const d = dash.data('countries');
    el.replaceChildren();
    if (d.status === 'error') { el.textContent = 'Country data failed to load.'; return; }
    if (d.status !== 'ok') { el.textContent = '—'; return; }
    const data = d.data.map((r) => ({c: r.country, e: +r.median_abs_pct_error, w: +r.share_within_20pct, f: +r.bargain_share_pct})).sort((a, b) => a.e - b.e);
    const sel = P().country || '';
    const W = Math.max(260, window.RE.width(el)), rowH = 20;
    const svg = d3.select(el).append('svg');
    const probe = svg.append('g');
    const labW = d3.max(data, (r) => probe.append('text').attr('class', 'lab').text(r.c).node().getComputedTextLength()) || 90;
    probe.remove();
    const m = {l: labW + 12, r: 44, t: 4, b: 22};
    const H = m.t + m.b + data.length * rowH;
    svg.attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Model median error by country');
    const x = d3.scaleLinear().domain([0, Math.max(40, d3.max(data, (r) => r.e))]).range([m.l, W - m.r]);
    const y = d3.scaleBand().domain(data.map((r) => r.c)).range([m.t, H - m.b]).padding(0.25);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(4).tickFormat((v) => v + '%')).call((g) => { g.select('.domain').remove(); g.selectAll('line').attr('stroke', 'var(--cds-chart-grid)').attr('y1', -(H - m.t - m.b)); });
    svg.append('line').attr('x1', x(30)).attr('x2', x(30)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
    svg.append('text').attr('x', x(30) + 4).attr('y', m.t + 8).text('minimum flag gap 30%');
    const tip = window.RE.tip(el);
    const g = svg.append('g').selectAll('g').data(data).join('g').style('cursor', 'pointer')
      .attr('data-hc', (r) => r.c).classed('dim', (r) => !!sel && r.c !== sel);
    window.RE.wire(g, tip, {key: (r) => r.c, hover: hoverC, click: (r) => setCountry(r.c),
      label: (r) => r.c + ', median model error ' + r.e.toFixed(1) + ' percent',
      lines: (r) => [[r.c], ['Median error', r.e.toFixed(1) + '%'], ['Within 20% of price', r.w.toFixed(1) + '%'], ['Listings flagged', r.f.toFixed(1) + '%']]});
    g.append('rect').attr('x', m.l).attr('y', (r) => y(r.c)).attr('height', y.bandwidth()).attr('width', (r) => x(r.e) - m.l).attr('rx', 2)
      .style('fill', dash.colors[0])
      .style('stroke', (r) => r.c === sel ? 'var(--color-fg)' : null).style('stroke-width', (r) => r.c === sel ? 2 : null);
    g.append('text').attr('class', 'lab').attr('x', m.l - 8).attr('y', (r) => y(r.c) + y.bandwidth() / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((r) => r.c).style('font-weight', (r) => r.c === sel ? 600 : null);
    g.append('text').attr('x', (r) => x(r.e) + 6).attr('y', (r) => y(r.c) + y.bandwidth() / 2).attr('dy', '0.35em').text((r) => r.e.toFixed(1) + '%');
  });

  dash.draw('effects-chart', (el) => {
    const d = dash.data('price_effects');
    el.replaceChildren();
    if (d.status === 'error') { el.textContent = 'Model effects failed to load.'; return; }
    if (d.status !== 'ok') { el.textContent = '—'; return; }
    const items = [];
    d3.groups(d.data, (r) => r.group).forEach(([grp, rs]) => {
      items.push({head: true, key: 'h:' + grp, label: grp});
      rs.forEach((r) => items.push({key: r.factor, label: r.level, v: +r.effect_pct, grp}));
    });
    const W = Math.max(260, window.RE.width(el)), rowH = 22;
    const svg = d3.select(el).append('svg').attr('role', 'img').attr('aria-label', 'Effect of property features on asking price per square metre');
    const probe = svg.append('g');
    const labW = d3.max(items, (r) => probe.append('text').attr('class', 'lab').text(r.label).node().getComputedTextLength()) || 90;
    probe.remove();
    const m = {l: labW + 16, r: 52, t: 4, b: 22};
    const H = m.t + m.b + items.length * rowH;
    svg.attr('viewBox', `0 0 ${W} ${H}`);
    const vals = items.filter((r) => !r.head).map((r) => r.v);
    const x = d3.scaleLinear().domain([Math.min(0, d3.min(vals)), Math.max(0, d3.max(vals))]).range([m.l, W - m.r]).nice();
    const y = d3.scaleBand().domain(items.map((r) => r.key)).range([m.t, H - m.b]).padding(0.25);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((v) => (v > 0 ? '+' : '') + v + '%')).call((g) => { g.select('.domain').remove(); g.selectAll('line').attr('stroke', 'var(--cds-chart-grid)').attr('y1', -(H - m.t - m.b)); });
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-axis)');
    const heads = items.filter((r) => r.head);
    svg.append('g').selectAll('text').data(heads).join('text').attr('class', 'lab').attr('x', 0).attr('y', (r) => y(r.key) + y.bandwidth() / 2).attr('dy', '0.35em').style('font-weight', 600).text((r) => r.label);
    const tip = window.RE.tip(el);
    const bars = items.filter((r) => !r.head);
    const g = svg.append('g').selectAll('g').data(bars).join('g');
    window.RE.wire(g, tip, {key: (r) => r.key, label: (r) => r.grp + ' ' + r.label + ', ' + pct(r.v) + ' price per square metre',
      lines: (r) => [[r.grp + ': ' + r.label], ['Price per m²', pct(r.v) + ' vs comparison']]});
    g.append('rect').attr('x', (r) => x(Math.min(0, r.v))).attr('y', (r) => y(r.key)).attr('height', y.bandwidth()).attr('width', (r) => Math.max(1, Math.abs(x(r.v) - x(0)))).attr('rx', 2)
      .style('fill', (r) => r.v < 0 ? CHEAP : DEAR);
    g.append('text').attr('class', 'lab').attr('x', m.l - 8).attr('y', (r) => y(r.key) + y.bandwidth() / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((r) => r.label);
    g.append('text').attr('x', (r) => r.v < 0 ? x(0) + 4 : x(r.v) + 4).attr('y', (r) => y(r.key) + y.bandwidth() / 2).attr('dy', '0.35em').text((r) => pct(r.v));
  });

  dash.draw('country-rows', (tb) => {
    const r = rows();
    tb.replaceChildren();
    if (!r) return;
    const sel = P().country || '';
    r.slice().sort((a, b) => +a.adjusted_rank - +b.adjusted_rank).forEach((x) => {
      const tr = document.createElement('tr');
      tr.className = 'clickable' + (x.country === sel ? ' sel' : '');
      tr.setAttribute('data-hc', x.country);
      tr.onclick = () => setCountry(x.country);
      window.RE.rowKeys(tr, tr.onclick);
      tr.onfocus = () => hoverC(x.country); tr.onblur = () => hoverC(null);
      tr.onmouseenter = () => hoverC(x.country);
      tr.onmouseleave = () => hoverC(null);
      [[int(+x.adjusted_rank), 1], [x.country], [int(+x.listings), 1], [usd(+x.raw_median_ppm2), 1], [usd(+x.adjusted_ppm2), 1], [pct(+x.adjustment_pct), 1], [d3.format('.0f')(+x.share_apartments) + '%', 1], [(+x.median_abs_pct_error).toFixed(1) + '%', 1], [(+x.bargain_share_pct).toFixed(1) + '%', 1]].forEach(([v, n]) => { const td = document.createElement('td'); if (n) td.className = 'n'; td.textContent = v; tr.appendChild(td); });
      tb.appendChild(tr);
    });
  });
  // ---- country profile card
  const prow = () => cur();
  const pmark = (el, r) => { if (r) el.setAttribute('data-where', 'country=' + window.RE.enc(r.country)); else el.removeAttribute('data-where'); };
  dash.draw('p-name', (el) => { const r = prow(); pmark(el, r); el.textContent = r ? r.country : '—'; });
  dash.draw('p-lo', (el) => { const r = prow(); pmark(el, r); el.textContent = r && r.ci_low ? usd(+r.ci_low) : '—'; });
  dash.draw('p-hi', (el) => { const r = prow(); pmark(el, r); el.textContent = r && r.ci_high ? usd(+r.ci_high) : '—'; });
  dash.draw('p-types', (el) => {
    el.replaceChildren();
    const r = prow();
    if (!r) return;
    const items = [['Apartments', 'apartment_ppm2', 'apartment_listings'], ['Houses', 'house_ppm2', 'house_listings']];
    const max = d3.max(items, ([, f]) => +r[f] || 0) || 1;
    items.forEach(([lab, f, nf]) => {
      const row = document.createElement('div'); row.className = 'typebar';
      const l = document.createElement('span'); l.className = 'lbl'; l.textContent = lab; row.appendChild(l);
      const v = r[f] === '' || r[f] == null ? null : +r[f];
      if (v == null) {
        const s = document.createElement('span'); s.className = 'muted'; s.textContent = 'too few listings'; row.appendChild(s);
      } else {
        const b = document.createElement('span'); b.className = 'b'; b.style.width = Math.max(4, 140 * v / max) + 'px'; row.appendChild(b);
        const s = document.createElement('span'); s.setAttribute('data-source', 'countries'); s.setAttribute('data-field', f); s.setAttribute('data-where', 'country=' + window.RE.enc(r.country)); s.textContent = usd(v); row.appendChild(s);
        const n = document.createElement('span'); n.className = 'muted'; n.textContent = '(' + int(+r[nf]) + ' listings)'; row.appendChild(n);
      }
      el.appendChild(row);
    });
  });
  dash.draw('p-range', (el) => {
    el.replaceChildren();
    const all = rows(), r = prow();
    if (!all || !r) return;
    const lo = d3.min(all, (x) => +x.ci_low || +x.adjusted_ppm2), hi = d3.max(all, (x) => +x.ci_high || +x.adjusted_ppm2);
    const s = (v) => ((v - lo) / ((hi - lo) || 1) * 100) + '%';
    const mid = d3.median(all, (x) => +x.adjusted_ppm2);
    const band = document.createElement('i');
    band.style.left = s(+r.ci_low || +r.adjusted_ppm2); band.style.width = 'calc(' + s(+r.ci_high || +r.adjusted_ppm2) + ' - ' + s(+r.ci_low || +r.adjusted_ppm2) + ' + 4px)';
    band.style.background = +r.adjusted_ppm2 <= mid ? CHEAP : DEAR;
    const mark = document.createElement('b'); mark.style.left = 'calc(' + s(+r.adjusted_ppm2) + ' - 1px)';
    el.append(band, mark);
  });
  dash.draw('p-cities', (ol) => {
    ol.replaceChildren();
    const c = P().country, d = dash.data('markets');
    if (!c || d.status !== 'ok') return;
    const list = d.data.filter((m) => m.country === c)
      .sort((a, b) => ((b.clear_value_market === 'yes') - (a.clear_value_market === 'yes')) || (+a.discount_vs_country_pct - +b.discount_vs_country_pct))
      .filter((m) => +m.discount_vs_country_pct < 0).slice(0, 3);
    if (!list.length) { const li = document.createElement('li'); li.textContent = 'No city market here is cheaper than the country level.'; ol.appendChild(li); return; }
    list.forEach((m) => {
      const li = document.createElement('li');
      const b = document.createElement('button'); b.type = 'button'; b.textContent = m.city; b.onclick = () => window.RE.pickCity(m.city, m.country);
      const v = document.createElement('span'); v.className = 'cheap';
      v.setAttribute('data-source', 'markets'); v.setAttribute('data-field', 'discount_vs_country_pct');
      v.setAttribute('data-where', 'city=' + window.RE.enc(m.city) + '&country=' + window.RE.enc(m.country));
      v.textContent = pct(+m.discount_vs_country_pct);
      li.append(b, document.createTextNode(' '), v, document.createTextNode(m.clear_value_market === 'yes' ? ' · clear value' : ''));
      ol.appendChild(li);
    });
  });
  dash.draw('city-chip-name', (el) => { el.textContent = P().city || '—'; });
})();
