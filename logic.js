// Rekenlogica, los van het scherm. Datums zijn altijd tekst: "2027-01-31". Tijd is in minuten.
(function (root) {
  const pad = n => String(n).padStart(2, '0');
  const key = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;            // m = 1..12
  const parts = k => k.split('-').map(Number);
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const diy = y => (dim(y, 2) === 29 ? 366 : 365);
  const toUTC = k => { const [y, m, d] = parts(k); return Date.UTC(y, m - 1, d); };
  const addDays = (k, n) => new Date(toUTC(k) + n * 864e5).toISOString().slice(0, 10);
  const daysBetween = (a, b) => (a > b ? 0 : Math.round((toUTC(b) - toUTC(a)) / 864e5) + 1); // t/m
  const weekStart = k => addDays(k, -((new Date(toUTC(k)).getUTCDay() + 6) % 7));            // maandag
  const max = (a, b) => (a > b ? a : b), min = (a, b) => (a < b ? a : b);

  function validDate(k) {
    if (typeof k !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(k)) return false;
    const [y, m, d] = parts(k);
    return y >= 2000 && m >= 1 && m <= 12 && d >= 1 && d <= dim(y, m);
  }
  const validMinutes = v => Number.isInteger(v) && v >= 0 && v <= 1440;

  // Een dag is een lijst momenten: n = naam, a = actief, o = ontspannen, u = niet verdeeld (uit versie 1 en 2).
  // Een lege lijst betekent: ingevuld, maar niet buiten geweest.
  const ACT = ['Wandelen', 'Fietsen', 'Sporten', 'Tuin', 'Park', 'Terras'];
  const same = (x, y) => x.toLocaleLowerCase('nl') === y.toLocaleLowerCase('nl');
  // Eigen activiteiten: zonder lege namen, dubbele namen (hoofdletters tellen niet) en standaardkeuzes.
  function cleanCats(list) {
    const out = [];
    for (const c of Array.isArray(list) ? list : []) {
      const n = typeof c === 'string' ? c.trim().slice(0, 40) : '';
      if (n && ![...ACT, ...out].some(x => same(x, n))) out.push(n);
    }
    return out;
  }
  const validMoment = m => !!m && typeof m === 'object' && typeof m.n === 'string' && [m.a, m.o, m.u].every(validMinutes);
  const dayTotal = list => list.reduce((t, m) => t + m.a + m.o + m.u, 0);
  const totals = days => Object.fromEntries(Object.entries(days).map(([k, l]) => [k, dayTotal(l)]));
  function split(days, from, to) {
    const r = { a: 0, o: 0, u: 0 };
    for (const k in days) if (k >= from && k <= to) for (const m of days[k]) { r.a += m.a; r.o += m.o; r.u += m.u; }
    return r;
  }

  function sum(entries, from, to) {
    let total = 0, filled = 0;
    for (const k in entries) if (k >= from && k <= to) { total += entries[k]; filled++; }
    return { total, filled, avg: filled ? total / filled : null };
  }

  // Doel in minuten over een periode: jaardoel / dagen in dat jaar, alleen dagen vanaf de startdatum.
  function goal(s, from, to) {
    let g = 0;
    for (let y = parts(from)[0]; y <= parts(to)[0]; y++)
      g += daysBetween(max(max(from, key(y, 1, 1)), s.start), min(to, key(y, 12, 31))) * s.goalHours * 60 / diy(y);
    return g;
  }

  // Voortgang. Vandaag telt pas mee in "verwacht" als die dag is ingevuld.
  function progress(entries, s, from, to, today) {
    const first = max(from, s.start);
    const done = first > to ? 0 : sum(entries, first, to).total;
    const until = min(to, today in entries ? today : addDays(today, -1));
    const expected = until < from ? 0 : goal(s, from, until);
    const total = goal(s, from, to);
    const left = daysBetween(max(first, addDays(until, 1)), to);
    return { done, goal: total, expected, diff: done - expected, daysLeft: left,
      perDay: left ? Math.max(0, total - done) / left : null };
  }

  // Mijlpalen in uren binnen een jaar, met de dag waarop ze zijn gehaald. De laatste is het jaardoel zelf.
  function milestones(entries, s, y) {
    const from = max(key(y, 1, 1), s.start), to = key(y, 12, 31);
    const list = [...[50, 100, 250, 500].filter(h => h < s.goalHours), s.goalHours].map(h => ({ h, date: null }));
    let t = 0;
    for (const k of Object.keys(entries).filter(k => k >= from && k <= to).sort()) {
      t += entries[k];
      for (const m of list) if (!m.date && t >= m.h * 60) m.date = k;
    }
    return { list, total: t };
  }
  // Langste dag ooit; bij gelijke tijd telt de eerste.
  function longest(entries) {
    let best = null;
    for (const k of Object.keys(entries).sort()) if (entries[k] > (best ? best.v : 0)) best = { k, v: entries[k] };
    return best;
  }
  const season = k => ['winter', 'lente', 'zomer', 'herfst'][Math.floor(parts(k)[1] % 12 / 3)];

  function parseBackup(text) {
    let d;
    try { d = JSON.parse(text); } catch { throw new Error('Dit bestand is geen back-up van deze app.'); }
    const src = d && (d.v >= 3 ? d.days : d.entries);
    if (!d || d.app !== 'buiten' || !src || typeof src !== 'object' || Array.isArray(src))
      throw new Error('Dit bestand is geen back-up van deze app.');
    const days = {};
    for (const [k, v] of Object.entries(src)) {
      const list = d.v >= 3 ? v : v === 0 ? [] : [{ n: '', a: 0, o: 0, u: v }];
      if (!validDate(k) || !Array.isArray(list) || !list.every(validMoment) || !validMinutes(dayTotal(list)))
        throw new Error('De back-up bevat een ongeldige dag en is niet geladen.');
      days[k] = list.map(m => ({ n: m.n.slice(0, 40), a: m.a, o: m.o, u: m.u }));
    }
    const settings = cleanSettings(d.settings);
    // Versie 1 had standaard 1 januari 2027 als start; die standaard is nu eerder.
    if (!d.v && settings.start === '2027-01-01') settings.start = '2026-12-28';
    return { days, settings, cats: cleanCats(d.cats || Object.values(days).flat().map(m => m.n)) };
  }
  function cleanSettings(s) {
    const g = s && s.goalHours;
    return {
      goalHours: Number.isFinite(g) && g >= 1 && g <= 8760 ? g : 1000,
      name: s && typeof s.name === 'string' ? s.name.trim().slice(0, 30) : '',
      start: s && validDate(s.start) ? s.start : '2026-12-28'
    };
  }
  function fmt(mins) {
    const t = Math.round(Math.abs(mins)), h = Math.floor(t / 60), m = t % 60;
    return h && m ? `${h} u ${m} min` : h ? `${h} u` : `${m} min`;
  }
  const api = { ACT, same, cleanCats, pad, key, parts, dim, diy, addDays, daysBetween, weekStart, validDate, validMinutes, dayTotal, totals, split, sum, goal, progress, milestones, longest, season, parseBackup, cleanSettings, fmt };
  if (typeof module !== 'undefined') module.exports = api; else root.L = api;
})(this);
