const paths = {
  runner:
    '<path d="M12 22V12M12 17l-7-4V8M12 15l7-4V6M12 10Q5 5 12 2Q19 5 12 10Z"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="4" r="2"/>',
  edit: '<path d="m4 16-1 5 5-1L21 7l-4-4zM14 6l4 4"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  play: '<path d="M5 2.8v18.4L21 12Z" fill="currentColor" stroke="none"/>',
  chevs: '<path d="m5 5 6 7-6 7m9-14 6 7-6 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  servers:
    '<rect x="2" y="4" width="20" height="6" rx="1"/><rect x="2" y="14" width="20" height="6" rx="1"/><path d="M6 7h2m-2 10h2"/>',
  book: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14M6 9l2 .25M6 13l2 .25"/>',
  settings:
    '<path d="m10 2-.6 2.5-2 .9L5 4.3 2.5 8l1.9 2-.2 3.4L2.5 15l2.3 4.2 2.7-.7 2 1L10 22h4l.6-2.5 2-1 2.6.7 2.3-4.2-1.8-1.6-.1-3.4 1.9-2L19 4.3l-2.4 1.1-2-.9L14 2z"/><circle cx="12" cy="12" r="3.5"/>',
  signal: '<path stroke-width="3" stroke-linecap="butt" d="M3 20v-4m5 4v-8m5 8V8m5 12V4"/>',
  pin: '<path d="M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q6 7 0 14"/>',
  muted: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
  add: '<path d="M12 3v18M3 12h18"/>',
  copy: '<rect x="3" y="7" width="14" height="14" rx="1"/><path d="M8 4V2h14v14h-2"/>',
  Striker: '<path d="m14 2-11 12h8l-1 8 11-13h-8Z"/>',
  Warden: '<path d="M12 2 3 5v6q0 6 9 11 9-5 9-11V5zM12 6v11"/>',
  Weaver: '<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/>',
  tap: '<path d="M5 3h14v5H5zM8 8v8l4 5 4-5V8m-8 5 8-3m-8 7 8-3"/>',
  breach: '<path d="M14 2 5 14h6l-1 8 10-13h-7zM3 5l3 3m12 9 3 3M2 20l3-3"/>',
  sentry: '<path d="M6 20h12l-3-6H9ZM4 13V8l3-3h8l2 3v5ZM17 9h5m-14 1h4"/>',
  gate: '<path d="m3 21 1-14 6-4v5l-2 2-1 11zm18 0L20 7l-6-4v5l2 2 1 11z"/>',
  power: '<path d="m3 17 9-6 9 6M3 10l9-6 9 6M9 20l3-2 3 2"/>',
  storm: '<path d="m9 2-5 10h6L7 22 20 9h-7l4-7Z"/>',
  squad: '<circle cx="12" cy="7" r="4"/><path d="M5 21q0-8 7-8t7 8M4 7q-4 4 0 6m16-6q4 4 0 6"/>',
}
paths.well = paths.surge = paths.Weaver
paths.armor = paths.Warden
export const icon = (key) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[key] + '</svg>'
export const $ = (s) => document.querySelector(s)
export const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const time = (s) =>
  String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0') +
  ':' +
  String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')
