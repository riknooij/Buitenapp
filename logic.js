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

  function parseBackup(text) {
    let d;
    try { d = JSON.parse(text); } catch { throw new Error('Dit bestand is geen back-up van deze app.'); }
    if (!d || d.app !== 'buiten' || !d.entries || typeof d.entries !== 'object' || Array.isArray(d.entries))
      throw new Error('Dit bestand is geen back-up van deze app.');
    const entries = {};
    for (const [k, v] of Object.entries(d.entries)) {
      if (!validDate(k) || !validMinutes(v)) throw new Error('De back-up bevat een ongeldige dag en is niet geladen.');
      entries[k] = v;
    }
    return { entries, settings: cleanSettings(d.settings) };
  }
  function cleanSettings(s) {
    const g = s && s.goalHours;
    return {
      goalHours: Number.isFinite(g) && g >= 1 && g <= 8760 ? g : 1000,
      start: s && validDate(s.start) ? s.start : '2027-01-01'
    };
  }
  function fmt(mins) {
    const t = Math.round(Math.abs(mins)), h = Math.floor(t / 60), m = t % 60;
    return h && m ? `${h} u ${m} min` : h ? `${h} u` : `${m} min`;
  }
  const api = { pad, key, parts, dim, diy, addDays, daysBetween, weekStart, validDate, validMinutes, sum, goal, progress, parseBackup, cleanSettings, fmt };
  if (typeof module !== 'undefined') module.exports = api; else root.L = api;
})(this);
