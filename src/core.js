// When things happen: your own timetable, calendar files, delays, and what the board says about them.
// Has no dependencies and touches no page, so it can be tested with Node.
(function (root) {
  'use strict';
  const MIN = 60000, DAY = 86400000;
  const pad = (n) => String(n).padStart(2, '0');

  // ---- dates as plain numbers, to stay clear of time zones until the last step ----
  const serial = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);
  const fromSerial = (n) => { const t = new Date(n * DAY); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), w: t.getUTCDay() }; };
  const localSerial = (t) => serial(t.getFullYear(), t.getMonth() + 1, t.getDate());
  const isoDay = (t) => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

  // Outlook writes its own names for time zones
  const WINDOWS = { 'Romance Standard Time': 'Europe/Madrid', 'W. Europe Standard Time': 'Europe/Berlin', 'Central European Standard Time': 'Europe/Warsaw', 'Central Europe Standard Time': 'Europe/Budapest', 'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik', 'E. Europe Standard Time': 'Europe/Chisinau', 'FLE Standard Time': 'Europe/Kiev', 'Tokyo Standard Time': 'Asia/Tokyo', 'China Standard Time': 'Asia/Shanghai', 'Korea Standard Time': 'Asia/Seoul', 'India Standard Time': 'Asia/Kolkata', 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver', 'Pacific Standard Time': 'America/Los_Angeles', 'Argentina Standard Time': 'America/Argentina/Buenos_Aires', 'SA Pacific Standard Time': 'America/Bogota', 'Central Standard Time (Mexico)': 'America/Mexico_City' };
  const formats = new Map();
  function zone(name) {
    if (!name) return '';
    const id = WINDOWS[name] || name.replace(/^\/[^/]+\/[^/]+\//, '');
    if (id === 'UTC' || id === 'Etc/UTC') return 'UTC';
    if (!formats.has(id)) {
      try { formats.set(id, new Intl.DateTimeFormat('en-US', { timeZone: id, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })); } catch { formats.set(id, null); }
    }
    return formats.get(id) ? id : ''; // unknown zones are read as local time
  }
  // A time on the clock of some place, as a real moment.
  function moment(day, minutes, tz) {
    const { y, m, d } = fromSerial(day), h = Math.floor(minutes / 60), mi = minutes % 60;
    tz = zone(tz); // also gets a saved zone ready after the page is opened again
    if (!tz) return new Date(y, m - 1, d, h, mi);
    const want = Date.UTC(y, m - 1, d, h, mi);
    if (tz === 'UTC') return new Date(want);
    const shows = (t) => { const p = {}; for (const { type, value } of formats.get(tz).formatToParts(new Date(t))) p[type] = +value; return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
    let t = want - (shows(want) - want);
    t += want - shows(t); // again, in case the clocks changed in between
    return new Date(t);
  }

  // ---- calendar files (.ics) ----
  const unescape = (s) => s.replace(/\\([nN,;\\])/g, (a, c) => (c === 'n' || c === 'N' ? ' ' : c)).replace(/\s+/g, ' ').trim();
  function when(value, tzid, dateOnly) {
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(value.trim());
    if (!m) return null;
    return { day: serial(+m[1], +m[2], +m[3]), min: m[4] ? +m[4] * 60 + +m[5] : 0, allDay: dateOnly || !m[4], tz: m[7] ? 'UTC' : zone(tzid) };
  }
  const DAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  function readRule(text) {
    const p = Object.fromEntries(text.split(';').map((x) => x.split('=')).filter((x) => x.length === 2).map(([k, v]) => [k.toUpperCase(), v]));
    if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(p.FREQ)) return null;
    const by = (p.BYDAY || '').split(',').map((x) => /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x.trim())).filter(Boolean).map((m) => ({ n: +(m[1] || 0), w: DAYS[m[2]] }));
    const list = (s) => (s ? s.split(',').map(Number).filter((n) => n) : []);
    const until = p.UNTIL ? when(p.UNTIL) : null;
    return { freq: p.FREQ, every: Math.max(1, parseInt(p.INTERVAL, 10) || 1), count: parseInt(p.COUNT, 10) || 0, until, by, monthDays: list(p.BYMONTHDAY), months: list(p.BYMONTH), pos: list(p.BYSETPOS), week: DAYS[p.WKST] ?? 1 };
  }

  function parseICS(text) {
    const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    const events = [];
    let name = '', ev = null, depth = 0, seen = false;
    for (const line of lines) {
      const m = /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^";:]*))*):(.*)$/.exec(line);
      if (!m) continue;
      const key = m[1].toUpperCase(), value = m[3], params = {};
      for (const [, k, v] of m[2].matchAll(/;([\w-]+)=("[^"]*"|[^;:]*)/g)) params[k.toUpperCase()] = v.replace(/^"|"$/g, '');
      if (key === 'BEGIN') { if (value === 'VCALENDAR') seen = true; if (value === 'VEVENT') { ev = { ex: [] }; depth = 0; } else if (ev) depth++; continue; }
      if (key === 'END') { if (value === 'VEVENT' && ev) { if (ev.start) events.push(ev); ev = null; } else if (ev) depth--; continue; }
      if (key === 'X-WR-CALNAME') name = unescape(value);
      if (!ev || depth) continue; // alarms inside an event have fields of the same name
      const date = () => when(value, params.TZID, params.VALUE === 'DATE');
      if (key === 'SUMMARY') ev.name = unescape(value);
      else if (key === 'LOCATION') ev.place = unescape(value);
      else if (key === 'UID') ev.uid = value;
      else if (key === 'DTSTART') ev.start = date();
      else if (key === 'RRULE') ev.rule = readRule(value);
      else if (key === 'RDATE') ev.more = [...(ev.more || []), ...value.split(',').map((v) => when(v, params.TZID, params.VALUE === 'DATE')).filter(Boolean)];
      else if (key === 'EXDATE') ev.ex.push(...value.split(',').map((v) => when(v, params.TZID, params.VALUE === 'DATE')).filter(Boolean));
      else if (key === 'RECURRENCE-ID') ev.instead = date();
      else if (key === 'STATUS') ev.off = value.trim().toUpperCase() === 'CANCELLED';
    }
    if (!seen) return null;
    // a changed occurrence replaces the one from the series
    for (const e of events) if (e.instead) { const base = events.find((x) => x.uid === e.uid && x.rule && !x.instead); if (base) base.ex.push(e.instead); }
    return { name, events: events.filter((e) => !e.off).map((e, i) => { const out = { id: `${e.uid || i}${e.instead ? `/${e.instead.day}` : ''}`, name: e.name || '', place: e.place || '', start: e.start }; if (e.rule) out.rule = e.rule; if (e.ex.length) out.ex = e.ex; if (e.more) out.more = e.more; return out; }) };
  }

  // Days on which a repeating event falls, in order, from its first day on.
  function* repeat(first, rule) {
    const s = fromSerial(first), { by, every } = rule;
    const nth = (y, m) => { // days of a month asked for by the rule
      const len = daysIn(y, m), one = serial(y, m, 1), out = [];
      if (rule.monthDays.length) for (const n of rule.monthDays) { const d = n > 0 ? n : len + 1 + n; if (d >= 1 && d <= len && (!by.length || by.some((b) => b.w === fromSerial(one + d - 1).w))) out.push(one + d - 1); }
      else if (by.length) for (const b of by) { const all = []; for (let d = 0; d < len; d++) if (fromSerial(one + d).w === b.w) all.push(one + d); if (!b.n) out.push(...all); else { const x = all.at(b.n > 0 ? b.n - 1 : b.n); if (x !== undefined && Math.abs(b.n) <= all.length) out.push(x); } }
      else if (s.d <= len) out.push(one + s.d - 1);
      const days = [...new Set(out)].sort((a, b) => a - b);
      return rule.pos.length ? rule.pos.map((p) => days.at(p > 0 ? p - 1 : p)).filter((x) => x !== undefined).sort((a, b) => a - b) : days;
    };
    const month = (d) => !rule.months.length || rule.months.includes(fromSerial(d).m);
    for (let k = 0; k < 20000; k++) {
      let days = [];
      if (rule.freq === 'DAILY') { const d = first + k * every; if ((!by.length || by.some((b) => b.w === fromSerial(d).w)) && month(d)) days = [d]; }
      else if (rule.freq === 'WEEKLY') { const monday = first - ((s.w - rule.week + 7) % 7) + k * every * 7; days = (by.length ? by.map((b) => b.w) : [s.w]).map((w) => monday + ((w - rule.week + 7) % 7)).filter(month).sort((a, b) => a - b); }
      else if (rule.freq === 'MONTHLY') { const n = s.y * 12 + s.m - 1 + k * every; if (!rule.months.length || rule.months.includes((n % 12) + 1)) days = nth(Math.floor(n / 12), (n % 12) + 1); }
      else for (const m of rule.months.length ? [...rule.months].sort((a, b) => a - b) : [s.m]) days.push(...nth(s.y + k * every, m));
      for (const d of days) if (d >= first) yield d;
      if (!days.length) yield null; // lets the caller stop
    }
  }

  // Every time one calendar event happens between two moments.
  function happens(ev, from, to) {
    const { start } = ev, out = [], a = from.getTime(), b = to.getTime();
    const ex = new Set((ev.ex || []).map((x) => (x.allDay || start.allDay ? `d${x.day}` : moment(x.day, x.min, x.tz).getTime())));
    const add = (day, min, tz) => { const at = moment(day, min, start.allDay ? '' : tz); if (at.getTime() >= a && at.getTime() < b && !ex.has(at.getTime()) && !ex.has(`d${day}`)) out.push(at); };
    if (!ev.rule) add(start.day, start.min, start.tz);
    else {
      const last = localSerial(to) + 2, { until, count } = ev.rule;
      const end = until ? (until.allDay ? until.day : null) : Infinity, stop = until && !until.allDay ? moment(until.day, until.min, until.tz).getTime() : Infinity;
      let n = 0, idle = 0;
      for (const d of repeat(start.day, ev.rule)) {
        if (d === null) { if (++idle > 1500) break; continue; }
        idle = 0;
        if (d > last || (end !== null && d > end)) break;
        if (stop !== Infinity && moment(d, start.min, start.tz).getTime() > stop) break;
        if (count && ++n > count) break;
        add(d, start.min, start.tz);
      }
    }
    for (const x of ev.more || []) add(x.day, x.min, x.tz);
    return out;
  }

  // ---- the board ----
  const KINDS = ['local', 'rapid', 'express', 'limited', 'out'];
  const URGENT = /\b(ex[aá]men(es)?|exam|entrega|deadline|parcial|final|due|vuelo|flight|tren|train)\b|試験|締切|締め切り|提出/i;
  const guess = (name) => (URGENT.test(name) ? 'limited' : 'local');

  // state: { trains: [{ id, name, place, kind, time:'HH:MM', date:'YYYY-MM-DD' | '', days:[0-6] }], calendars: [{ id, name, on, events }], changes: { key: { late, off } } }
  function departures(state, from, to) {
    const list = [], put = (base, at) => {
      const key = `${base.id}@${isoDay(at)}T${pad(at.getHours())}:${pad(at.getMinutes())}`, change = state.changes?.[key] || {};
      list.push({ ...base, key, at, late: change.late || 0, off: !!change.off, leaves: new Date(at.getTime() + (change.late || 0) * MIN) });
    };
    const early = new Date(from.getTime() - DAY); // a late one may have been due before `from`
    for (const t of state.trains || []) {
      const m = /^(\d{1,2}):(\d\d)$/.exec(t.time || '');
      if (!m) continue;
      for (let d = localSerial(early); d <= localSerial(to); d++) {
        const { y, m: mo, d: da, w } = fromSerial(d);
        if (t.days?.length ? !t.days.includes(w) : t.date !== `${y}-${pad(mo)}-${pad(da)}`) continue;
        put({ id: t.id, name: t.name, place: t.place || '', kind: t.kind || 'local' }, new Date(y, mo - 1, da, +m[1], +m[2]));
      }
    }
    for (const c of state.calendars || []) if (c.on !== false) for (const e of c.events) if (!e.start.allDay) for (const at of happens(e, early, to)) put({ id: `${c.id}:${e.id}`, name: e.name, place: e.place, kind: c.kind && c.kind !== 'auto' ? c.kind : guess(e.name), calendar: c.id }, at);
    return list.filter((x) => x.leaves >= from && x.leaves < to).sort((p, q) => p.leaves - q.leaves || p.name.localeCompare(q.name));
  }
  // Things without an hour go to the running text.
  function allDay(state, day) {
    const from = new Date(day.getFullYear(), day.getMonth(), day.getDate()), to = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1), out = [];
    for (const c of state.calendars || []) if (c.on !== false) for (const e of c.events) if (e.start.allDay && happens(e, from, to).length) out.push(e.name);
    return out;
  }

  // What to say about a departure: 'gone' | 'soon' | 'off' | 'late' | 'minutes' | 'today' | 'tomorrow' | 'day'
  function status(dep, now, warn = 5) {
    const left = dep.leaves - now, day = localSerial(dep.leaves) - localSerial(now), minutes = Math.ceil(left / MIN);
    if (dep.off) return { is: 'off' };
    if (left <= 0) return { is: 'gone' };
    if (left <= Math.max(1, warn) * MIN) return { is: 'soon', minutes, late: dep.late };
    if (dep.late) return { is: 'late', late: dep.late, minutes, day };
    if (left <= 60 * MIN) return { is: 'minutes', minutes };
    return { is: day <= 0 ? 'today' : day === 1 ? 'tomorrow' : 'day', day };
  }

  // Forget changes to departures that are over, and calendar events that will not come back.
  function tidy(state, now) {
    const limit = isoDay(new Date(now.getTime() - 3 * DAY));
    for (const k of Object.keys(state.changes || {})) if (k.slice(k.lastIndexOf('@') + 1) < limit) delete state.changes[k];
    return state;
  }
  function shrink(events, now) {
    const old = localSerial(now) - 2;
    return events.filter((e) => (e.rule ? !e.rule.until || e.rule.until.day >= old : e.start.day >= old || e.more?.some((x) => x.day >= old)));
  }

  const clean = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  // Reads a saved copy without trusting what is in it.
  function readState(raw) {
    const s = raw && typeof raw === 'object' ? raw : {}, set = s.settings || {};
    const sound = (e) => { try { happens(e, new Date(2026, 0, 1), new Date(2026, 0, 3)); return true; } catch { return false; } };
    const pick = (v, list, other) => (list.includes(v) ? v : other);
    return {
      trains: (Array.isArray(s.trains) ? s.trains : []).slice(0, 500).map((t, i) => ({ id: clean(t?.id, 60) || `t${i}`, name: clean(t?.name, 120), place: clean(t?.place, 60), kind: pick(t?.kind, KINDS, 'local'), time: /^\d\d:\d\d$/.test(t?.time) ? t.time : '', date: /^\d{4}-\d\d-\d\d$/.test(t?.date) ? t.date : '', days: Array.isArray(t?.days) ? [...new Set(t.days)].filter((d) => Number.isInteger(d) && d >= 0 && d < 7) : [] })).filter((t) => t.name && t.time),
      calendars: (Array.isArray(s.calendars) ? s.calendars : []).filter((c) => Array.isArray(c?.events)).slice(0, 20).map((c, i) => ({ id: clean(c.id, 60) || `c${i}`, name: clean(c.name, 80), on: c.on !== false, kind: pick(c.kind, ['auto', ...KINDS], 'auto'), events: c.events.filter((e) => Number.isFinite(e?.start?.day) && Number.isFinite(e.start.min)).map((e) => ({ ...e, name: clean(e.name, 200), place: clean(e.place, 200) })).filter(sound) })),
      changes: s.changes && typeof s.changes === 'object' ? Object.fromEntries(Object.entries(s.changes).filter(([, c]) => c && typeof c === 'object').map(([k, c]) => [k, { late: Math.max(0, Math.min(600, +c.late || 0)), off: !!c.off }])) : {},
      settings: { station: clean(set.station, 40), line: /^#[0-9a-f]{6}$/i.test(set.line) ? set.line : '#2f9e6e', message: clean(set.message, 300), boards: pick(set.boards, ['both', 'ja', 'own'], 'both'), ui: pick(set.ui, ['es', 'en'], ''), leds: pick(set.leds, ['color', 'classic'], 'color'), sound: !!set.sound, voice: !!set.voice, warn: [0, 1, 2, 5, 10, 15].includes(set.warn) ? set.warn : 5 },
    };
  }

  root.Core = { parseICS, happens, departures, allDay, status, tidy, shrink, readState, guess, isoDay, moment, serial, KINDS, MIN, DAY };
})(typeof module === 'object' && module.exports ? module.exports : window);
