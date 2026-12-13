(function(){
  const num = (v) => (v === null || v === undefined || v === '' ? null : +v);
  const usd = d3.format('$,.0f');
  const int = d3.format(',.0f');
  const short = (v) => v == null ? '—' : (v >= 1e6 ? '$' + d3.format('.3~')(v/1e6) + 'M' : v >= 1e3 ? '$' + d3.format('.3~')(v/1e3) + 'K' : usd(v));
  const pct = (v) => v == null ? '—' : (v > 0 ? '+' : '') + d3.format('.1~f')(v) + '%';
  const enc = (s) => String(s).replace(/%/g,'%25').replace(/&/g,'%26').replace(/=/g,'%3D').replace(/,/g,'%2C');
  const P = () => dash.params() || {};
  const match = (p) => (r) => (!p.country || r.country === p.country) && (!p.ptype || r.property_type === p.ptype)
    && (!p.city || r.city === p.city) && (!p.q || String(r.city || '').toLowerCase().includes(String(p.q).toLowerCase()));
  // one colour pair for cheaper / dearer, used by every chart, map and table
  const CHEAP = 'var(--re-cheap)', DEAR = 'var(--re-dear)';
  // linked hover: every element for a country carries data-hc, every city data-hm
  const hoverBy = (attr) => (key) => {
    document.querySelectorAll('.re [' + attr + ']').forEach((e) => {
      const on = !!key && e.getAttribute(attr) === key;
      e.classList.toggle('hov', on);
      if (e.closest('svg')) e.classList.toggle('hdim', !!key && !on);
    });
  };
  // tabs: sections carry data-tab; the page param 'tab' picks one (empty means overview)
  const TABS = ['overview', 'markets', 'bargains', 'method'];
  const showTab = (t) => {
    const cur = TABS.includes(t) ? t : 'overview';
    document.querySelectorAll('.re [data-tab]').forEach((e) => e.classList.toggle('offtab', e.getAttribute('data-tab') !== cur));
    document.querySelectorAll('.re .tabs button[data-t]').forEach((b) => { const on = b.getAttribute('data-t') === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  };
  const goTab = (t) => {
    showTab(t);
    dash.setParams({tab: t === 'overview' ? null : t});
    const bar = document.querySelector('.re #toolbar');
    if (bar && bar.getBoundingClientRect().top <= 1) bar.scrollIntoView({block: 'start'});
  };
  const pickCity = (city, country) => {
    showTab('bargains');
    dash.setParams({country, city, q: null, tab: 'bargains'});
    document.querySelectorAll('#bargains').forEach((e) => e.scrollIntoView({behavior: 'smooth', block: 'start'}));
  };
  // a chart's width, even while its tab is hidden
  const width = (el) => el.clientWidth || Math.max(280, ((document.querySelector('.re') || {}).clientWidth || 900) - 48);
  window.RE = {num, usd, int, short, pct, enc, P, match, CHEAP, DEAR, hoverC: hoverBy('data-hc'), hoverM: hoverBy('data-hm'), pickCity, showTab, goTab, width};
  // a tap outside any chart mark closes open tooltips
  if (!window.RE_TAP) {
    window.RE_TAP = true;
    document.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest && ev.target.closest('.re .chart [tabindex]')) return;
      document.querySelectorAll('.re .tip').forEach((t) => { t.hidden = true; });
    });
  }

  dash.calc('totals', {
    title: 'Totals across the 20 countries',
    description: 'Sum of listings and of listings flagged as possible bargains',
    inputs: ['countries'],
    fn: (countries) => [{
      listings: d3.sum(countries, (r) => +r.listings),
      bargains: d3.sum(countries, (r) => +r.bargains_flagged)
    }]
  });

  dash.calc('bargain_count', {
    title: 'Possible bargains in the selection',
    description: 'Flagged listings matching the chosen country, city, property type and search',
    inputs: ['bargain_listings'],
    fn: (bargain_listings) => {
      const p = dash.params() || {};
      return bargain_listings.filter((r) => (!p.country || r.country === p.country) && (!p.ptype || r.property_type === p.ptype)
        && (!p.city || r.city === p.city) && (!p.q || String(r.city || '').toLowerCase().includes(String(p.q).toLowerCase()))).length;
    }
  });

  dash.onData(() => {
    const c = P().country || '';
    showTab(P().tab || 'overview');
    document.querySelectorAll('.re .tabs button[data-t]').forEach((b) => { b.onclick = () => goTab(b.getAttribute('data-t')); });
    document.querySelectorAll('#kpis-all').forEach((e) => { e.hidden = !!c; });
    document.querySelectorAll('#kpis-country').forEach((e) => { e.hidden = !c; });
    document.querySelectorAll('#country-profile').forEach((e) => { e.hidden = !c; });
    document.querySelectorAll('#city-chip').forEach((e) => { e.hidden = !P().city; });
    document.querySelectorAll('#city-clear').forEach((e) => { e.onclick = () => dash.setParams({city: null}); });
    document.querySelectorAll('#vm-scope-all').forEach((e) => { e.hidden = !!c; });
    document.querySelectorAll('#vm-scope-one').forEach((e) => { e.hidden = !c; });
    document.querySelectorAll('#reset-btn').forEach((e) => { e.hidden = !c; });
    document.querySelectorAll('#ptype-select').forEach((e) => {
      if (document.activeElement !== e) e.value = P().ptype || '';
      e.onchange = () => dash.setParams({ptype: e.value || null});
    });
    document.querySelectorAll('#b-search').forEach((e) => {
      if (document.activeElement !== e) e.value = P().q || '';
      let t; e.oninput = () => { clearTimeout(t); t = setTimeout(() => dash.setParams({q: e.value.trim() || null}), 250); };
    });
    document.querySelectorAll('#b-sort').forEach((e) => {
      if (document.activeElement !== e) e.value = P().sort || 'gap';
      e.onchange = () => dash.setParams({sort: e.value === 'gap' ? null : e.value});
    });
    document.querySelectorAll('#reset-btn').forEach((e) => { e.onclick = () => dash.setParams({country: null, city: null}); });
  });
})();
