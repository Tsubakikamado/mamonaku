// Everything the board and the page say.
(function (root) {
  'use strict';
  const kinds = { ja: { local: '普通', rapid: '快速', express: '急行', limited: '特急', out: '回送' }, es: { local: 'Local', rapid: 'Rápido', express: 'Exprés', limited: 'Especial', out: 'Pausa' }, en: { local: 'Local', rapid: 'Rapid', express: 'Express', limited: 'Special', out: 'Break' } };
  const board = {
    ja: {
      columns: ['種別', '時刻', '行先', 'のりば', '備考'], departures: '出発',
      track: (p) => (/^\d+$/.test(p) ? `${p}番線` : p),
      gone: '発車', today: '定刻', soon: 'まもなく', off: '運休', late: (n) => `${n}分遅れ`, minutes: (n) => `あと${n}分`, tomorrow: '明日', day: (d) => `${d.getMonth() + 1}月${d.getDate()}日`,
      sayDay: (d) => `${d.getMonth() + 1}月${d.getDate()}日`,
      leaving: (d, kind) => `まもなく、${kind}「${d.name}」が発車します。${d.place ? `のりばは${board.ja.track(d.place)}です。` : ''}`,
      delayed: (d) => `「${d.name}」は約${d.late}分遅れています。`, cancelled: (d) => `「${d.name}」は運休です。`,
      whole: (l) => `本日:${l.join('、')}`, left: (n) => (n ? `本日の出発はあと${n}本です。` : '本日の運転は終了しました。'),
      ahead: (d, when, time) => `次の特急「${d.name}」は${when}${time}発です。`, calm: '駆け込み乗車はおやめください。',
    },
    es: {
      columns: ['Tipo', 'Hora', 'Destino', 'Vía', 'Observaciones'], departures: 'Salidas',
      track: (p) => (/^\d+$/.test(p) ? `Vía ${p}` : p),
      gone: 'Sale ya', today: 'A su hora', soon: 'En breve', off: 'Suprimido', late: (n) => `+${n} min`, minutes: (n) => `${n} min`, tomorrow: 'Mañana', day: (d) => `${['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d.getDay()]} ${d.getDate()}`,
      sayDay: (d) => `el ${d.toLocaleDateString('es', { weekday: 'long', day: 'numeric' })}`,
      leaving: (d, kind) => `En breve saldrá el ${d.kind === 'out' ? 'servicio' : `tren ${kind.toLowerCase()}`} con destino ${d.name}${d.place ? `. ${/^\d+$/.test(d.place) ? `Vía ${d.place}` : d.place}` : ''}.`,
      delayed: (d) => `${d.name} circula con ${d.late} minutos de retraso.`, cancelled: (d) => `${d.name}: servicio suprimido.`,
      whole: (l) => `Hoy: ${l.join(', ')}.`, left: (n) => (n === 0 ? 'No quedan más salidas hoy.' : n === 1 ? 'Queda 1 salida hoy.' : `Quedan ${n} salidas hoy.`),
      ahead: (d, when, time) => `Próximo especial: ${d.name}, ${when} a las ${time}.`, calm: 'No corra para subir al tren.',
    },
    en: {
      columns: ['Type', 'Time', 'Destination', 'Track', 'Remarks'], departures: 'Departures',
      track: (p) => (/^\d+$/.test(p) ? `Track ${p}` : p),
      gone: 'Departing', today: 'On time', soon: 'Soon', off: 'Cancelled', late: (n) => `+${n} min`, minutes: (n) => `${n} min`, tomorrow: 'Tomorrow', day: (d) => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${d.getDate()}`,
      sayDay: (d) => `on ${d.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}`,
      leaving: (d, kind) => `The ${d.kind === 'out' ? 'service' : `${kind.toLowerCase()} train`} to ${d.name} will be leaving soon${d.place ? ` from ${/^\d+$/.test(d.place) ? `track ${d.place}` : d.place}` : ''}.`,
      delayed: (d) => `${d.name} is running ${d.late} minutes late.`, cancelled: (d) => `${d.name} has been cancelled.`,
      whole: (l) => `Today: ${l.join(', ')}.`, left: (n) => (n === 0 ? 'No more departures today.' : n === 1 ? '1 more departure today.' : `${n} more departures today.`),
      ahead: (d, when, time) => `Next special: ${d.name}, ${when} at ${time}.`, calm: 'Please do not rush for the train.',
    },
  };
  const page = {
    es: {
      edit: 'Mi horario', sound: ["Sonido: no", "Sonido: sí"], full: 'Pantalla completa', close: 'Cerrar', start: 'Poner mi horario',
      title: 'Mi horario', add: 'Nueva salida', change: 'Cambiar salida', name: 'Destino', nameHint: 'Geotecnia, dentista, cena…', time: 'Hora', place: 'Vía o lugar', placeHint: '3, Aula 2.4', kind: 'Tipo', repeats: 'Cada semana', once: 'Un solo día', date: 'Día', save: 'Añadir', update: 'Guardar cambios', cancel: 'Cancelar',
      kinds: { local: 'normal', rapid: 'corta', express: 'importante', limited: 'examen o entrega', out: 'descanso' },
      days: ['D', 'L', 'M', 'X', 'J', 'V', 'S'], dayNames: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
      empty: 'Todavía no hay ninguna salida. Lo que ves en el panel es un ejemplo.', weekly: 'Cada semana', single: 'Días sueltos', past: 'ya pasó', remove: 'Quitar', editOne: 'Cambiar', removed: (n) => `${n}: quitado.`, undo: 'Deshacer',
      calendars: 'Calendarios', calNote: 'Abre un archivo .ics exportado de Google Calendar, Outlook o Apple. No se actualiza solo: cuando cambie, vuelve a abrirlo.', open: 'Abrir archivo .ics', times: (n) => (n === 1 ? '1 evento' : `${n} eventos`), auto: 'Tipo automático', loaded: (n, c) => `${c}: ${n === 1 ? '1 evento' : `${n} eventos`}.`, badFile: 'Ese archivo no es un calendario .ics ni una copia de Mamonaku.', noEvents: 'Ese calendario no tiene eventos por venir.', full2: 'No cabe en la memoria del navegador. Prueba con un calendario más pequeño.',
      sign: 'Letrero', station: 'Nombre de la estación', stationHint: 'Casa', line: 'Color de la línea', message: 'Mensaje que pasa por abajo', boards: 'Idioma del letrero', boardOptions: { both: 'Japonés y español, alternando', ja: 'Solo japonés', own: 'Solo español' }, leds: 'Luces', ledOptions: { color: 'Todos los colores', classic: 'Rojo, verde y ámbar' }, ui: 'Idioma de la página',
      sounds: 'Avisos', soundOn: 'Melodía al salir', voice: 'Leer el aviso en voz alta', warn: 'Avisar antes', warnOptions: (n) => (n === 0 ? 'No avisar' : n === 1 ? '1 minuto' : `${n} minutos`), test: 'Probar', soundNote: 'Al volver a abrir la página, el navegador no deja que suene nada hasta que haces clic en ella.',
      keep: 'Guardar y llevar', keepNote: 'Descarga el panel con tu horario dentro, en un solo archivo. Sirve para otro ordenador o como fondo de pantalla con programas como Lively Wallpaper.', download: 'Descargar mi panel', backup: 'Guardar copia', restore: 'Abrir copia', restored: 'Copia abierta.', privacy: 'Todo se queda en este ordenador. La página no se conecta a internet.',
      late: 'Retrasar 5 min', early: '5 min menos', cancelOne: 'Suprimir', back: 'Recuperar', onlyToday: 'Solo cambia esta salida.', example: 'Horario de ejemplo. Pulsa «Poner mi horario» para empezar.', needName: 'Falta el destino.', needTime: 'Falta la hora.', needDay: 'Elige al menos un día.', dropped: 'Suelta aquí tu calendario',
    },
    en: {
      edit: 'My timetable', sound: ["Sound: off", "Sound: on"], full: 'Full screen', close: 'Close', start: 'Add my timetable',
      title: 'My timetable', add: 'New departure', change: 'Change departure', name: 'Destination', nameHint: 'Physics, dentist, dinner…', time: 'Time', place: 'Track or place', placeHint: '3, Room 2.4', kind: 'Type', repeats: 'Every week', once: 'One day only', date: 'Day', save: 'Add', update: 'Save changes', cancel: 'Cancel',
      kinds: { local: 'ordinary', rapid: 'short', express: 'important', limited: 'exam or deadline', out: 'rest' },
      days: ['S', 'M', 'T', 'W', 'T', 'F', 'S'], dayNames: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      empty: 'No departures yet. What you see on the board is an example.', weekly: 'Every week', single: 'Single days', past: 'over', remove: 'Remove', editOne: 'Change', removed: (n) => `${n}: removed.`, undo: 'Undo',
      calendars: 'Calendars', calNote: 'Open an .ics file exported from Google Calendar, Outlook or Apple. It does not update by itself: open it again when it changes.', open: 'Open .ics file', times: (n) => (n === 1 ? '1 event' : `${n} events`), auto: 'Automatic type', loaded: (n, c) => `${c}: ${n === 1 ? '1 event' : `${n} events`}.`, badFile: 'That file is not an .ics calendar or a Mamonaku backup.', noEvents: 'That calendar has no events to come.', full2: 'It does not fit in the browser’s storage. Try a smaller calendar.',
      sign: 'Sign', station: 'Station name', stationHint: 'Home', line: 'Line colour', message: 'Message running along the bottom', boards: 'Language of the sign', boardOptions: { both: 'Japanese and English, in turns', ja: 'Japanese only', own: 'English only' }, leds: 'Lights', ledOptions: { color: 'Full colour', classic: 'Red, green and amber' }, ui: 'Language of the page',
      sounds: 'Alerts', soundOn: 'Melody on departure', voice: 'Read the announcement aloud', warn: 'Alert before', warnOptions: (n) => (n === 0 ? 'No alert' : n === 1 ? '1 minute' : `${n} minutes`), test: 'Try it', soundNote: 'After you reopen the page, the browser keeps it silent until you click on it.',
      keep: 'Save and take along', keepNote: 'Downloads the board with your timetable inside, as one file. Use it on another computer, or as a wallpaper with programs such as Lively Wallpaper.', download: 'Download my board', backup: 'Save a backup', restore: 'Open a backup', restored: 'Backup opened.', privacy: 'Everything stays on this computer. The page does not connect to the internet.',
      late: 'Delay 5 min', early: '5 min less', cancelOne: 'Cancel it', back: 'Bring it back', onlyToday: 'Changes this departure only.', example: 'Example timetable. Press “Add my timetable” to begin.', needName: 'The destination is missing.', needTime: 'The time is missing.', needDay: 'Choose at least one day.', dropped: 'Drop your calendar here',
    },
  };
  root.Words = { kinds, board, page };
})(window);
