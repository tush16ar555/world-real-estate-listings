// Minimal stand-in for the dashboard runtime used on claude.ai, so the same page code runs as a static site.
// Data comes from the CSV/JSON files in data/; page state (country, city, tab...) lives in the URL hash.
(function () {
  const FILES = {
    countries: 'data/countries.csv', markets: 'data/markets.csv', bargain_listings: 'data/bargain_listings.csv',
    price_effects: 'data/price_effects.csv', country_shapes: 'data/countries_geo.json'
  };
  const store = {}, calcs = {}, draws = [], hooks = [];
  Object.keys(FILES).forEach((k) => { store[k] = {status: 'loading', data: []}; });
  const readHash = () => { const p = {}; new URLSearchParams(location.hash.slice(1)).forEach((v, k) => { p[k] = v; }); return p; };
  let params = readHash();
  const writeHash = () => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v != null && v !== '') q.set(k, v); });
    const h = q.toString();
    history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
  };
  let queued = false;
  const render = () => {
    if (queued) return; queued = true;
    requestAnimationFrame(() => {
      queued = false;
      hooks.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
      draws.forEach(([name, fn]) => document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => { try { fn(el); } catch (e) { console.error(name, e); } }));
    });
  };
  window.dash = {
    colors: ['#5b7fc7'],
    params: () => params,
    setParams: (o) => { Object.entries(o).forEach(([k, v]) => { if (v == null || v === '') delete params[k]; else params[k] = v; }); writeHash(); render(); },
    data: (id) => {
      if (calcs[id]) {
        const ins = calcs[id].inputs.map((i) => store[i]);
        if (ins.some((s) => s.status === 'error')) return {status: 'error', data: null};
        if (ins.some((s) => s.status !== 'ok')) return {status: 'loading', data: null};
        return {status: 'ok', data: calcs[id].fn(...ins.map((s) => s.data))};
      }
      return store[id] || {status: 'error', data: []};
    },
    calc: (id, o) => { calcs[id] = o; },
    draw: (name, fn) => { draws.push([name, fn]); render(); },
    onData: (fn) => { hooks.push(fn); render(); }
  };
  window.addEventListener('hashchange', () => { params = readHash(); render(); });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 150); });
  Object.entries(FILES).forEach(([k, url]) => {
    (url.endsWith('.json') ? d3.json(url).then((j) => j.rows) : d3.csv(url))
      .then((rows) => { store[k] = {status: 'ok', data: rows}; render(); })
      .catch((e) => { console.error(k, e); store[k] = {status: 'error', data: []}; render(); });
  });
})();
