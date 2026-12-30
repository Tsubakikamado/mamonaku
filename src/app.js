(function () {
  'use strict';
  const pristine = document.documentElement.cloneNode(true); // for "download my board"
  const { MIN, KINDS } = Core, $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); } e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return e; };
  const newId = () => Math.random().toString(36).slice(2, 10);
  const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  // ---- memory ----
  let embedded = null;
  try { embedded = JSON.parse($('embedded').textContent); } catch { /* none */ }
  const KEY = embedded ? `mamonaku:${embedded.stamp}` : 'mamonaku';
  let state = Core.readState((() => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } })() || embedded?.state);
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; } }
  const set = () => state.settings;
  const ui = () => set().ui || (/^es|^ca|^gl|^eu/i.test(navigator.language) ? 'es' : 'en');
  const t = (k) => Words.page[ui()][k];
  const isExample = () => !state.trains.length && !state.calendars.length;

  // Something to look at the first time, always about to leave.
  const born = new Date();
  function example() {
    const base = Math.ceil(born / (5 * MIN)) * 5 * MIN, es = ui() === 'es';
    const list = es ? [[5, 'local', 'Clase de estructuras', '2'], [25, 'rapid', 'Café con Lucía', 'Bar'], [55, 'express', 'Reunión del grupo', '5'], [130, 'out', 'Descanso', ''], [205, 'limited', 'Entrega del puente', '1'], [300, 'local', 'Gimnasio', '4'], [420, 'rapid', 'Cena', 'Casa'], [840, 'local', 'Biblioteca', '3'], [990, 'limited', 'Examen de japonés', '7']]
      : [[5, 'local', 'Physics class', '2'], [25, 'rapid', 'Coffee with Lucy', 'Café'], [55, 'express', 'Group meeting', '5'], [130, 'out', 'Break', ''], [205, 'limited', 'Essay deadline', '1'], [300, 'local', 'Gym', '4'], [420, 'rapid', 'Dinner', 'Home'], [840, 'local', 'Library', '3'], [990, 'limited', 'Japanese exam', '7']];
    return { trains: list.map(([m, kind, name, place], i) => { const d = new Date(base + m * MIN); return { id: `x${i}`, name, place, kind, time: hhmm(d), date: Core.isoDay(d), days: [] }; }), calendars: [], changes: { [`x2@${Core.isoDay(new Date(base + 55 * MIN))}T${hhmm(new Date(base + 55 * MIN))}`]: { late: 10 } } };
  }
  let sample = null;
  const source = () => (isExample() ? (sample ||= example()) : state);

  // ---- the board ----
  const board = new Board($('leds'));
  let deps = [], turn = 0, line = null, queue = [], ready = false;
  const fired = new Set();
  const languages = () => { const own = ui(); return { both: ['ja', own], ja: ['ja'], own: [own] }[set().boards]; };
  const NOTE = { soon: 'red', gone: 'red', off: 'red', late: 'red', minutes: 'green', today: 'green', tomorrow: 'amber', day: 'amber' };

  function compute(now = new Date()) {
    deps = Core.departures(source(), new Date(now - MIN), new Date(+now + 14 * Core.DAY));
    if (deps.length < 12) deps = Core.departures(source(), new Date(now - MIN), new Date(+now + 60 * Core.DAY));
  }
  const short = (d) => (d.calendar ? d.place.split(/\s*[,;(\n]/)[0] || d.place : d.place); // calendars tend to give the whole address
  function rows(now) {
    const list = languages(), lang = list[turn % list.length], w = Words.board[lang];
    return deps.filter((d) => d.leaves > now - MIN).slice(0, board.count).map((d) => {
      const s = Core.status(d, now, set().warn || 1), v = w[s.is];
      let note = typeof v === 'function' ? v(s.is === 'late' ? s.late : s.is === 'minutes' ? s.minutes : d.leaves) : v || '';
      if (s.is === 'late' && s.day > 0) note = s.day === 1 ? w.tomorrow : w.day(d.leaves);
      return { id: d.key, dep: d, kind: d.kind, label: Words.kinds[lang][d.kind], time: hhmm(d.at), name: d.name, place: w.track(short(d)), note, noteColor: NOTE[s.is] || 'amber', blink: s.is === 'soon' || s.is === 'gone' };
    });
  }
  function messages(now) {
    const out = [], today = Core.isoDay(now), say = (f) => { for (const l of languages()) { const s = f(Words.board[l], l); if (s) out.push(s); } };
    if (isExample()) out.push(t('example'));
    if (set().message) out.push(set().message);
    const next = deps.filter((d) => d.leaves > now);
    const soon = next.find((d) => !d.off && d.leaves - now <= (set().warn || 1) * MIN);
    if (soon) say((w, l) => w.leaving({ ...soon, place: short(soon) }, Words.kinds[l][soon.kind]));
    for (const d of next.filter((x) => Core.isoDay(x.leaves) === today).slice(0, 8)) { if (d.off) say((w) => w.cancelled(d)); else if (d.late) say((w) => w.delayed(d)); }
    const all = Core.allDay(source(), now);
    if (all.length) say((w) => w.whole(all));
    say((w) => w.left(next.filter((d) => !d.off && d.kind !== 'out' && Core.isoDay(d.leaves) === today).length));
    const big = next.find((d) => !d.off && d.kind === 'limited' && d.leaves - now < 14 * Core.DAY);
    if (big) { const n = Core.status(big, now); say((w) => w.ahead(big, n.is === 'tomorrow' ? w.tomorrow.toLowerCase() : n.is === 'day' ? w.sayDay(big.leaves) : { ja: '本日', es: 'hoy', en: 'today' }[w === Words.board.ja ? 'ja' : ui()], hhmm(big.leaves))); }
    say((w) => w.calm);
    return out;
  }

  function alerts(now) {
    for (const d of deps) {
      if (d.off) continue;
      const left = d.leaves - now, warn = set().warn * MIN;
      const once = (what, hit) => { const k = `${d.key}|${what}|${d.late}`; if (fired.has(k)) return false; if (hit) fired.add(k); return hit; };
      if (left > 0 && warn && left <= warn && once('warn', true) && ready && left > warn - 20000) announce(d);
      if (left <= 0 && once('go', true) && ready && left > -20000 && set().sound) Sound.melody();
    }
  }
  function announce(d) {
    const lang = set().boards === 'ja' ? 'ja' : ui(), wait = set().sound ? Sound.chime() : 0;
    if (set().voice) setTimeout(() => Sound.say(Words.board[lang].leaving({ ...d, place: short(d) }, Words.kinds[lang][d.kind]), lang), wait);
  }

  // Words for people who cannot see the lights
  let told = '';
  function tell(list) {
    const lang = ui(), w = Words.board[lang], now = new Date();
    const data = list.map(({ dep: d }) => { const s = Core.status(d, now, set().warn || 1), v = w[s.is]; return [Words.kinds[lang][d.kind], hhmm(d.at), d.name, w.track(d.place), typeof v === 'function' ? v(s.is === 'late' ? s.late : s.is === 'minutes' ? s.minutes : d.leaves) : v || '']; });
    const key = JSON.stringify([lang, data]);
    if (key === told) return;
    told = key;
    $('spoken').replaceChildren(el('caption', {}, w.departures), el('tr', {}, w.columns.map((c) => el('th', { scope: 'col' }, c))), ...data.map((r) => el('tr', {}, r.map((c) => el('td', {}, c)))));
  }

  let second = -1, minute = -1, last = 0, current = [];
  function frame(ms) {
    requestAnimationFrame(frame);
    if (ms - last < 30 || !ready) return;
    last = ms;
    const now = new Date(), s = ms / 1000;
    if (now.getMinutes() !== minute) { minute = now.getMinutes(); compute(now); plate(now); }
    if (now.getSeconds() !== second) {
      second = now.getSeconds();
      const h = now.getHours() % 12 + now.getMinutes() / 60;
      $('hh').setAttribute('transform', `rotate(${h * 30})`); $('mm').setAttribute('transform', `rotate(${now.getMinutes() * 6 + second / 10})`); $('ss').setAttribute('transform', `rotate(${second * 6})`);
      turn = Math.floor(now / 7000);
      alerts(now);
      current = rows(now);
      tell(current);
      const first = current.find((r) => !r.dep.off);
      document.title = first ? `${first.time} ${first.name}` : 'Mamonaku';
    }
    if (!line || s - line.at > board.lineLasts(line.text) + 0.6) { if (!queue.length) queue = messages(now); line = { text: queue.shift(), at: s }; }
    board.draw(s, current, line);
  }
  function refresh() { compute(); current = rows(new Date()); queue = []; if (line?.text === t('example') && !isExample()) line = null; plate(new Date()); }

  function plate(now) {
    const w = Words.board[ui()], j = Words.board.ja;
    document.documentElement.lang = ui();
    document.documentElement.style.setProperty('--line', set().line);
    $('way').textContent = w.departures;
    $('station').textContent = set().station || t('stationHint');
    $('date').textContent = now.toLocaleDateString(ui(), { weekday: 'short', day: 'numeric', month: 'short' });
    $('clock').setAttribute('aria-label', hhmm(now));
    $('leds').setAttribute('aria-label', w.departures);
    board.classic = set().leds === 'classic';
    $('labels').hidden = !!board.narrow;
    if (board.cols && !board.narrow) $('labels').replaceChildren(...['kind', 'time', 'name', 'place', 'note'].map((k, i) => { const [x, width] = board.cols[k], right = k === 'note', off = ($('glass').clientWidth - board.W * board.scale) / 2, s = el('span', { className: right ? 'r' : '' }, set().boards === 'own' ? w.columns[i] : j.columns[i], set().boards === 'both' ? el('i', {}, w.columns[i]) : null); s.style.left = `${off + (right ? x + width : x) * board.scale}px`; return s; }));
  }
  function resize() { const g = $('glass'); $('labels').hidden = innerWidth < 1000; board.resize(g.clientWidth, g.clientHeight, devicePixelRatio || 1); refresh(); }

  // ---- buttons over the board ----
  let calm = 0;
  function awake() { document.body.classList.remove('calm'); clearTimeout(calm); calm = setTimeout(() => { if ($('panel').hidden && $('menu').hidden && !isExample()) document.body.classList.add('calm'); }, 3000); }
  function bar() {
    $('bar').replaceChildren(
      el('button', { className: isExample() ? 'main' : '', onclick: openPanel }, isExample() ? t('start') : t('edit')),
      el('button', { 'aria-pressed': String(set().sound), onclick: () => { set().sound = !set().sound; if (set().sound) Sound.chime(); save(); bar(); if (!$('panel').hidden) panel(); } }, t('sound')[+set().sound]),
      document.fullscreenEnabled ? el('button', { onclick: full }, t('full')) : '');
  }
  let lock = null;
  async function full() {
    if (document.fullscreenElement) return document.exitFullscreen();
    await document.documentElement.requestFullscreen().catch(() => {});
    try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may turn off */ }
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { lock?.release().catch(() => {}); lock = null; } });

  let toastTimer = 0;
  function toast(text, action, f) { $('toast').replaceChildren(text, action ? el('button', { onclick: () => { f(); $('toast').className = ''; } }, action) : ''); $('toast').className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').className = ''; }, action ? 7000 : 4000); }

  // ---- one departure: late, cancelled ----
  function openMenu(d, x, y) {
    const m = $('menu'), change = (late, off) => {
      const s = source();
      if (late || off) s.changes[d.key] = { late, off }; else delete s.changes[d.key];
      if (!isExample()) save();
      refresh();
      const again = deps.find((q) => q.key === d.key);
      if (again) openMenu(again, x, y); else closeMenu();
    };
    const day = d.at.toLocaleDateString(ui(), { weekday: 'long', day: 'numeric' });
    m.replaceChildren(el('b', {}, d.name), el('p', {}, `${hhmm(d.at)}, ${day}${d.late ? ` (${Words.board[ui()].late(d.late)})` : ''}`), el('div', {},
      el('button', { className: 'plain', disabled: d.off, onclick: () => change(d.late + 5, false) }, t('late')),
      el('button', { className: 'plain', disabled: d.off || !d.late, onclick: () => change(Math.max(0, d.late - 5), false) }, t('early')),
      el('button', { className: 'plain', onclick: () => change(d.off ? 0 : d.late, !d.off) }, t(d.off ? 'back' : 'cancelOne')),
      el('button', { className: 'plain', onclick: closeMenu }, t('close'))));
    m.append(el('p', { style: 'margin:10px 0 0' }, t('onlyToday')));
    m.setAttribute('aria-label', d.name);
    m.hidden = false;
    m.style.left = `${Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, x - 40))}px`; m.style.top = `${Math.max(8, Math.min(innerHeight - m.offsetHeight - 8, y + 14))}px`;
  }
  function closeMenu() { $('menu').hidden = true; awake(); }
  $('leds').addEventListener('click', (e) => { const r = current[board.rowAt(e.offsetY)]; if (!$('menu').hidden || !r) return closeMenu(); openMenu(r.dep, e.clientX, e.clientY); });

  // ---- the panel ----
  let draft = null, back = null;
  const blank = () => ({ id: '', name: '', time: '', place: '', kind: 'local', date: Core.isoDay(new Date()), days: [], weekly: true });
  function openPanel() { back = document.activeElement; closeMenu(); draft = blank(); $('panel').hidden = false; panel(); $('panel').querySelector('#f-name').focus(); }
  function closePanel() { $('panel').hidden = true; bar(); awake(); back?.focus?.(); }
  function changed() { if (!save()) toast(t('full2')); refresh(); bar(); panel(); }

  const chooser = (name, value, options, f) => el('label', {}, t(name), el('select', { id: `f-${name}`, onchange: (e) => f(e.target.value) }, options.map(([v, n]) => el('option', { value: v, selected: String(v) === String(value) }, n))));
  function form() {
    const d = draft, error = el('p', { className: 'error', role: 'alert' }), days = [1, 2, 3, 4, 5, 6, 0];
    const f = el('form', { onsubmit: (e) => {
      e.preventDefault();
      d.name = d.name.trim();
      const miss = !d.name ? ['needName', 'name'] : !/^\d\d:\d\d$/.test(d.time) ? ['needTime', 'time'] : d.weekly && !d.days.length ? ['needDay'] : !d.weekly && !d.date ? ['needDay', 'date'] : null;
      if (miss) { error.textContent = t(miss[0]); $(`f-${miss[1]}`)?.focus(); return; }
      const train = { id: d.id || newId(), name: d.name, place: d.place.trim(), kind: d.kind, time: d.time, date: d.weekly ? '' : d.date, days: d.weekly ? [...d.days].sort() : [] };
      const at = state.trains.findIndex((x) => x.id === train.id);
      if (at < 0) state.trains.push(train); else state.trains[at] = train;
      draft = { ...blank(), days: d.id ? [] : d.days, weekly: d.weekly, date: d.date };
      changed(); $('f-name').focus();
    } },
    el('h3', {}, t(d.id ? 'change' : 'add')),
    el('label', {}, t('name'), el('input', { id: 'f-name', value: d.name, placeholder: t('nameHint'), maxLength: 120, autocomplete: 'off', oninput: (e) => { d.name = e.target.value; } })),
    el('div', { className: 'two' }, el('label', {}, t('time'), el('input', { id: 'f-time', type: 'time', value: d.time, oninput: (e) => { d.time = e.target.value; } })), el('label', {}, t('place'), el('input', { id: 'f-place', value: d.place, placeholder: t('placeHint'), maxLength: 60, autocomplete: 'off', oninput: (e) => { d.place = e.target.value; } }))),
    chooser('kind', d.kind, KINDS.map((k) => [k, `${Words.kinds.ja[k]} ${Words.kinds[ui()][k]}: ${t('kinds')[k]}`]), (v) => { d.kind = v; }),
    el('div', { className: 'field' }, el('div', { className: 'tabs' }, el('button', { type: 'button', 'aria-pressed': String(d.weekly), onclick: () => { d.weekly = true; panel(); } }, t('repeats')), el('button', { type: 'button', 'aria-pressed': String(!d.weekly), onclick: () => { d.weekly = false; panel(); } }, t('once'))),
      d.weekly ? el('div', { className: 'pickdays' }, days.map((n) => el('button', { type: 'button', 'aria-label': t('dayNames')[n], 'aria-pressed': String(d.days.includes(n)), onclick: (e) => { d.days = d.days.includes(n) ? d.days.filter((x) => x !== n) : [...d.days, n]; e.currentTarget.setAttribute('aria-pressed', String(d.days.includes(n))); } }, t('days')[n])))
        : el('label', { style: 'margin-top:10px' }, t('date'), el('input', { id: 'f-date', type: 'date', value: d.date, oninput: (e) => { d.date = e.target.value; } }))),
    error,
    el('div', { className: 'row' }, el('button', { className: 'go' }, t(d.id ? 'update' : 'save')), d.id ? el('button', { type: 'button', className: 'plain', onclick: () => { draft = blank(); panel(); } }, t('cancel')) : null));
    return f;
  }
  function trainList(list, sub) {
    const today = Core.isoDay(new Date());
    return el('ul', { className: 'list' }, list.map((x) => el('li', { className: x.date && x.date < today ? 'over' : '' }, el('time', {}, x.time), el('div', { className: 'what' }, x.name, el('small', {}, [Words.kinds[ui()][x.kind], x.place && Words.board[ui()].track(x.place), sub(x), x.date && x.date < today ? t('past') : ''].filter(Boolean).join(', '))),
      el('div', {}, el('button', { 'aria-label': `${t('editOne')}: ${x.name}`, onclick: () => { draft = { ...x, date: x.date || Core.isoDay(new Date()), days: [...x.days], weekly: x.days.length > 0 }; panel(); $('panel').scrollTop = 0; $('f-name').focus(); } }, t('editOne')),
        el('button', { 'aria-label': `${t('remove')}: ${x.name}`, onclick: () => { const at = state.trains.indexOf(x); state.trains.splice(at, 1); if (draft.id === x.id) draft = blank(); changed(); toast(t('removed')(x.name), t('undo'), () => { state.trains.splice(at, 0, x); changed(); }); } }, t('remove'))))));
  }
  const order = [1, 2, 3, 4, 5, 6, 0];
  function panel() {
    const s = set(), top = $('panel').scrollTop, focus = document.activeElement?.id;
    const weekly = state.trains.filter((x) => x.days.length).sort((a, b) => Math.min(...a.days.map((d) => order.indexOf(d))) - Math.min(...b.days.map((d) => order.indexOf(d))) || a.time.localeCompare(b.time));
    const single = state.trains.filter((x) => !x.days.length).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const text = (name, key, max, hint) => el('label', {}, t(name), el('input', { id: `f-${name}`, value: s[key], maxLength: max, placeholder: hint || '', autocomplete: 'off', oninput: (e) => { s[key] = e.target.value; save(); plate(new Date()); queue = []; } }));
    const tick = (name, key) => el('label', { className: 'check' }, el('input', { id: `f-${name}`, type: 'checkbox', checked: s[key], onchange: (e) => { s[key] = e.target.checked; Sound.wake(); save(); bar(); } }), t(name));
    const pick = (name, key, options) => chooser(name, s[key], options, (v) => { s[key] = key === 'warn' ? +v : v; changed(); });
    $('panel').setAttribute('aria-label', t('title'));
    $('panel').replaceChildren(
      el('header', {}, el('h2', {}, t('title')), el('button', { className: 'plain', onclick: closePanel }, t('close'))),
      form(),
      isExample() ? el('p', { className: 'note', style: 'margin-top:20px' }, t('empty')) : '',
      ...(weekly.length ? [el('h4', {}, t('weekly')), trainList(weekly, (x) => (x.days.length === 7 ? '' : order.filter((d) => x.days.includes(d)).map((d) => t('dayNames')[d].slice(0, 3)).join(' ')))] : []),
      ...(single.length ? [el('h4', {}, t('single')), trainList(single, (x) => { const [y, m, d] = x.date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(ui(), { weekday: 'short', day: 'numeric', month: 'short' }); })] : []),
      el('h3', {}, t('calendars')), el('p', { className: 'note' }, t('calNote')),
      state.calendars.length ? el('ul', { className: 'list cal' }, state.calendars.map((c) => el('li', {}, el('input', { type: 'checkbox', checked: c.on, 'aria-label': c.name, onchange: (e) => { c.on = e.target.checked; changed(); } }), el('div', { className: 'what' }, c.name, el('small', {}, t('times')(c.events.length)), el('select', { 'aria-label': `${t('kind')}: ${c.name}`, onchange: (e) => { c.kind = e.target.value; changed(); } }, ['auto', ...KINDS].map((k) => el('option', { value: k, selected: c.kind === k }, k === 'auto' ? t('auto') : `${Words.kinds.ja[k]} ${Words.kinds[ui()][k]}`)))), el('button', { 'aria-label': `${t('remove')}: ${c.name}`, onclick: () => { const at = state.calendars.indexOf(c); state.calendars.splice(at, 1); changed(); toast(t('removed')(c.name), t('undo'), () => { state.calendars.splice(at, 0, c); changed(); }); } }, t('remove'))))) : '',
      el('div', { className: 'row', style: 'margin-top:10px' }, el('button', { className: 'plain', onclick: () => $('file').click() }, t('open'))),
      el('h3', {}, t('sign')),
      el('div', { className: 'two', style: 'grid-template-columns:1fr 118px' }, text('station', 'station', 40, t('stationHint')), el('label', {}, t('line'), el('input', { id: 'f-line', type: 'color', value: s.line, oninput: (e) => { s.line = e.target.value; save(); plate(new Date()); } }))),
      text('message', 'message', 300),
      pick('boards', 'boards', Object.entries(t('boardOptions'))), pick('leds', 'leds', Object.entries(t('ledOptions'))),
      chooser('ui', ui(), [['es', 'Español'], ['en', 'English']], (v) => { s.ui = v; sample = null; changed(); }),
      el('h3', {}, t('sounds')), tick('soundOn', 'sound'), tick('voice', 'voice'),
      pick('warn', 'warn', [0, 1, 2, 5, 10, 15].map((n) => [n, t('warnOptions')(n)])),
      el('div', { className: 'row' }, el('button', { className: 'plain', onclick: () => { const d = deps[0]; const wait = Sound.melody(); if (s.voice && d) setTimeout(() => Sound.say(Words.board[s.boards === 'ja' ? 'ja' : ui()].leaving(d, Words.kinds[s.boards === 'ja' ? 'ja' : ui()][d.kind]), s.boards === 'ja' ? 'ja' : ui()), wait); } }, t('test'))),
      el('p', { className: 'note', style: 'margin-top:10px' }, t('soundNote')),
      el('h3', {}, t('keep')), el('p', { className: 'note' }, t('keepNote')),
      el('div', { className: 'row' }, el('button', { className: 'go', onclick: download }, t('download')), el('button', { className: 'plain', onclick: () => give('mamonaku.json', JSON.stringify(state), 'application/json') }, t('backup')), el('button', { className: 'plain', onclick: () => $('file').click() }, t('restore'))),
      el('p', { className: 'note', style: 'margin-top:14px' }, t('privacy')));
    $('panel').scrollTop = top;
    if (focus?.startsWith('f-')) $(focus)?.focus();
  }

  // ---- files ----
  function give(name, text, type) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  function download() {
    const copy = pristine.cloneNode(true);
    copy.querySelector('#embedded').textContent = JSON.stringify({ stamp: Date.now(), state }).replace(/</g, '\\u003c');
    give('mamonaku.html', `<!DOCTYPE html>\n${copy.outerHTML}`, 'text/html');
  }
  async function take(files) {
    for (const f of files) {
      const text = await f.text();
      const cal = Core.parseICS(text);
      if (cal) {
        const events = Core.shrink(cal.events, new Date()).filter((e) => e.name), name = (cal.name || f.name.replace(/\.ics$/i, '')).slice(0, 80);
        if (!events.length) { toast(t('noEvents')); continue; }
        const before = state.calendars, old = before.find((c) => c.name === name); // opening it again brings it up to date
        state.calendars = old ? before.map((c) => (c === old ? { ...c, events } : c)) : [...before, { id: newId(), name, on: true, kind: 'auto', events }];
        if (!save()) { state.calendars = before; save(); toast(t('full2')); continue; }
        toast(t('loaded')(events.length, name));
      } else {
        try { const s = JSON.parse(text); if (!Array.isArray(s?.trains)) throw 0; state = Core.readState(s); save(); toast(t('restored')); } catch { toast(t('badFile')); }
      }
    }
    refresh(); bar(); if (!$('panel').hidden) panel();
  }
  $('file').addEventListener('change', async (e) => { await take([...e.target.files]); e.target.value = ''; });
  let over = 0;
  addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { over++; $('drop').firstChild.textContent = t('dropped'); $('drop').classList.add('on'); } });
  addEventListener('dragleave', () => { if (--over <= 0) { over = 0; $('drop').classList.remove('on'); } });
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => { e.preventDefault(); over = 0; $('drop').classList.remove('on'); take([...e.dataTransfer.files]); });

  addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('menu').hidden) closeMenu(); else if (!$('panel').hidden) closePanel(); } else if (e.key === 'Tab') awake(); });
  for (const ev of ['mousemove', 'pointerdown', 'touchstart']) addEventListener(ev, awake, { passive: true });
  addEventListener('pointerdown', () => { if (set().sound || set().voice) Sound.wake(); });
  addEventListener('resize', resize);

  // ---- start ----
  for (let i = 0; i < 12; i++) { const m = document.createElementNS('http://www.w3.org/2000/svg', 'line'); m.setAttribute('y1', -42); m.setAttribute('y2', i % 3 ? -36 : -32); m.setAttribute('stroke-width', i % 3 ? 2.5 : 4.5); m.setAttribute('transform', `rotate(${i * 30})`); $('marks').append(m); }
  Core.tidy(state, new Date());
  bar(); awake();
  const packed = Uint8Array.from(atob($('font').textContent.trim()), (c) => c.charCodeAt(0));
  new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer().then((dots) => {
    board.letters(new Uint8Array(dots)); resize(); alerts(new Date()); ready = true; requestAnimationFrame(frame);
  });
  window.mamonaku = { Core, board, get state() { return state; }, get deps() { return deps; }, get queue() { return queue; } };
})();
