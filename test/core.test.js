process.env.TZ = 'Europe/Madrid';
const test = require('node:test'), assert = require('node:assert/strict');
const { Core } = require('../src/core.js');
const at = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi);
const show = (t) => `${Core.isoDay(t)} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
const ics = (...body) => `BEGIN:VCALENDAR\r\nX-WR-CALNAME:Clases\r\nBEGIN:VEVENT\r\nUID:a\r\nSUMMARY:X\r\n${body.join('\r\n')}\r\nEND:VEVENT\r\nEND:VCALENDAR`;
const run = (text, from, to) => { const c = Core.parseICS(text); return c.events.flatMap((e) => Core.happens(e, from, to)).sort((a, b) => a - b).map(show); };

test('weekly classes and single days', () => {
  const s = { trains: [{ id: 'a', name: 'Geotecnia', time: '09:00', days: [1, 3] }, { id: 'b', name: 'Dentista', time: '08:30', date: '2026-12-30' }] };
  const l = Core.departures(s, at(2026, 12, 28), at(2027, 1, 5));
  assert.deepEqual(l.map((x) => `${x.name} ${show(x.at)}`), ['Geotecnia 2026-12-28 09:00', 'Dentista 2026-12-30 08:30', 'Geotecnia 2026-12-30 09:00', 'Geotecnia 2027-01-04 09:00']);
});
test('a delay moves a departure, even past midnight, and only on that day', () => {
  const s = { trains: [{ id: 'a', name: 'A', time: '23:50', days: [0, 1, 2, 3, 4, 5, 6] }], changes: { 'a@2026-12-30T23:50': { late: 20 } } };
  const l = Core.departures(s, at(2026, 12, 31, 0, 5), at(2027, 1, 1, 12));
  assert.deepEqual(l.map((x) => [show(x.at), show(x.leaves)]), [['2026-12-30 23:50', '2026-12-31 00:10'], ['2026-12-31 23:50', '2026-12-31 23:50']]);
});
test('what the board says', () => {
  const now = at(2026, 12, 30, 12), dep = (t, late = 0, off = false) => ({ at: t, late, off, leaves: new Date(+t + late * 60000) });
  const is = (...a) => Core.status(dep(...a), now);
  assert.equal(is(at(2026, 12, 30, 12, 0)).is, 'gone');
  assert.equal(is(at(2026, 12, 30, 12, 5)).is, 'soon');
  assert.deepEqual(is(at(2026, 12, 30, 12, 6)), { is: 'minutes', minutes: 6 });
  assert.equal(is(at(2026, 12, 30, 18)).is, 'today');
  assert.equal(is(at(2026, 12, 31, 0, 1)).is, 'tomorrow');
  assert.deepEqual(is(at(2027, 1, 2, 9)), { is: 'day', day: 3 });
  assert.equal(is(at(2026, 12, 30, 12, 30), 10).late, 10);
  assert.equal(is(at(2026, 12, 30, 12, 3), 0, true).is, 'off');
});
test('reads a calendar: folded lines, escapes, alarms and time zones', () => {
  const c = Core.parseICS(ics('DTSTART;TZID=Asia/Tokyo:20260701T090000', 'LOCATION:Aula 2.4\\, ed', ' ificio B', 'BEGIN:VALARM', 'SUMMARY:no', 'END:VALARM'));
  assert.equal(c.name, 'Clases'); assert.equal(c.events[0].place, 'Aula 2.4, edificio B'); assert.equal(c.events[0].name, 'X');
  assert.deepEqual(run(ics('DTSTART;TZID=Asia/Tokyo:20260701T090000'), at(2026, 6, 1), at(2026, 8, 1)), ['2026-07-01 02:00']);
  assert.deepEqual(run(ics('DTSTART:20260105T080000Z'), at(2026, 1, 1), at(2026, 2, 1)), ['2026-01-05 09:00']);
  assert.deepEqual(run(ics('DTSTART;TZID="Tokyo Standard Time":20260105T090000'), at(2026, 1, 1), at(2026, 2, 1)), ['2026-01-05 01:00']);
  assert.equal(Core.parseICS('hello'), null);
});
test('repeats weekly across the clock change, with a skipped and a moved day', () => {
  const text = ics('DTSTART;TZID=Europe/Madrid:20261012T100000', 'RRULE:FREQ=WEEKLY;UNTIL=20261118T225959Z;BYDAY=MO,WE', 'EXDATE;TZID=Europe/Madrid:20261014T100000').replace('END:VCALENDAR', 'BEGIN:VEVENT\r\nUID:a\r\nSUMMARY:Movida\r\nRECURRENCE-ID;TZID=Europe/Madrid:20261026T100000\r\nDTSTART;TZID=Europe/Madrid:20261027T120000\r\nEND:VEVENT\r\nEND:VCALENDAR');
  assert.deepEqual(run(text, at(2026, 10, 1), at(2027, 1, 1)), ['12 10:00', '19 10:00', '21 10:00', '27 12:00', '28 10:00'].map((x) => `2026-10-${x}`).concat(['02', '04', '09', '11', '16', '18'].map((d) => `2026-11-${d} 10:00`)));
});
test('other kinds of repetition', () => {
  const f = at(2026, 1, 1), y = at(2027, 1, 1), d = (r, s = '20260131T100000') => run(ics(`DTSTART:${s}`, `RRULE:${r}`), f, y).map((x) => x.slice(5, 10));
  assert.deepEqual(d('FREQ=DAILY;INTERVAL=2;COUNT=3'), ['01-31', '02-02', '02-04']);
  assert.deepEqual(d('FREQ=MONTHLY;COUNT=3'), ['01-31', '03-31', '05-31']);
  assert.deepEqual(d('FREQ=MONTHLY;BYDAY=-1FR;COUNT=2', '20260130T100000'), ['01-30', '02-27']);
  assert.deepEqual(d('FREQ=MONTHLY;BYDAY=2TU;COUNT=2', '20260113T100000'), ['01-13', '02-10']);
  assert.deepEqual(d('FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=2', '20260130T100000'), ['01-30', '02-27']);
  assert.deepEqual(d('FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=2'), ['01-31', '02-28']);
  assert.deepEqual(d('FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH;COUNT=4', '20260108T100000'), ['01-08', '01-20', '01-22', '02-03']);
  assert.deepEqual(d('FREQ=YEARLY;COUNT=2'), ['01-31']);
  assert.deepEqual(d('FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30', '20260131T100000'), []); // never happens, and must not hang
});
test('counts from the first day, however long ago', () => {
  assert.deepEqual(run(ics('DTSTART:20100104T100000', 'RRULE:FREQ=DAILY'), at(2026, 5, 1), at(2026, 5, 3)), ['2026-05-01 10:00', '2026-05-02 10:00']);
  assert.deepEqual(run(ics('DTSTART:20100104T100000', 'RRULE:FREQ=DAILY;COUNT=10'), at(2026, 5, 1), at(2026, 5, 3)), []);
});
test('things for the whole day go to the running text', () => {
  const c = { id: 'c', events: Core.parseICS(ics('DTSTART;VALUE=DATE:20261230')).events };
  assert.deepEqual(Core.allDay({ calendars: [c] }, at(2026, 12, 30, 15)), ['X']);
  assert.deepEqual(Core.allDay({ calendars: [c] }, at(2026, 12, 31)), []);
  assert.deepEqual(Core.departures({ calendars: [c] }, at(2026, 12, 29), at(2027, 1, 5)), []);
});
test('exams are guessed to be important', () => {
  assert.equal(Core.guess('Examen de Geotecnia'), 'limited'); assert.equal(Core.guess('Entrega puente'), 'limited');
  assert.equal(Core.guess('Entrenar'), 'local'); assert.equal(Core.guess('構造力学 試験'), 'limited');
});
test('does not trust a saved copy', () => {
  const s = Core.readState({ trains: [{ name: 'A', time: '09:00', kind: 'x', days: [9, 1, 1, 'a'] }, { name: '' }, null], calendars: [{ events: [null, { start: { day: 1, min: 0 } }] }, 3], changes: { k: { late: -4, off: 1 }, z: 1 }, settings: { line: 'red;}', warn: 99 } });
  assert.deepEqual(s.trains.map((t) => [t.kind, t.days]), [['local', [1]]]); assert.equal(s.calendars[0].events.length, 1);
  assert.deepEqual(s.changes, { k: { late: 0, off: true } }); assert.equal(s.settings.line, '#2f9e6e'); assert.equal(s.settings.warn, 5);
  assert.equal(Core.readState(null).trains.length, 0);
});
test('forgets what is over', () => {
  const s = { changes: { 'a@2026-01-01T10:00': { late: 5 }, 'a@2026-12-30T10:00': { late: 5 } } };
  assert.deepEqual(Object.keys(Core.tidy(s, at(2026, 12, 30)).changes), ['a@2026-12-30T10:00']);
  assert.equal(Core.shrink(Core.parseICS(ics('DTSTART:20200101T100000')).events, at(2026, 12, 30)).length, 0);
  assert.equal(Core.shrink(Core.parseICS(ics('DTSTART:20200101T100000', 'RRULE:FREQ=WEEKLY')).events, at(2026, 12, 30)).length, 1);
});
test('a saved calendar still works after opening the page again', () => {
  const saved = JSON.stringify({ calendars: [{ id: 'c', name: 'C', events: Core.parseICS(ics('DTSTART;TZID=America/Lima:20260105T090000', 'RRULE:FREQ=WEEKLY')).events }] });
  const out = require('node:child_process').execFileSync(process.execPath, ['-e', `const { Core } = require('./src/core.js'); const s = Core.readState(JSON.parse(process.argv[1])); console.log(s.calendars[0].events.length, Core.departures(s, new Date(2026, 0, 5), new Date(2026, 0, 13)).map((d) => d.at.toISOString()).join())`, saved], { cwd: `${__dirname}/..` }).toString().trim();
  assert.equal(out, '1 2026-01-05T14:00:00.000Z,2026-01-12T14:00:00.000Z');
});
