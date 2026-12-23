const shortcuts = {
  tap: 'Space',
  stop: 'Escape',
  repeat: 'Mod+R',
  technical: 'Mod+T',
  focus: 'Mod+K',
  newChat: 'Mod+N',
  history: 'Mod+H',
  settings: 'Mod+,',
  fast: 'Mod+1',
  quality: 'Mod+2',
  mute: 'Mod+M',
  photo: 'Mod+I',
  picker: 'Mod+J',
  lock: 'Mod+Shift+L',
}
const options = {
  theme: ['light', 'dark', 'auto', 'contrast'],
  startup: ['newChat', 'lastChat'],
  motion: ['full', 'reduced', 'off'],
  units: ['metric', 'imperial'],
}
const preferences = {
  size: 100,
  theme: 'light',
  motion: 'full',
  startup: 'newChat',
  units: 'metric',
  globalKey: false,
  history: true,
  days: 30,
  debug: false,
  coverage: true,
  feedback: true,
  retries: 1,
  minutes: 5,
  restricted: false,
  leave: true,
  local: false,
  webSearch: true,
  technical: false,
}
const numeric = { size: [90, 160], minutes: [1, 120], retries: [0, 4], days: [1, 3650] }
function combo(e, mac) {
  const key =
    e.code === 'Space'
      ? 'Space'
      : e.code?.startsWith('Key')
        ? e.code.slice(3)
        : e.code?.startsWith('Digit')
          ? e.code.slice(5)
          : e.key
  if (['Meta', 'Alt', 'Shift', 'Control', 'Dead', 'Unidentified'].includes(key)) return ''
  return [
    mac ? e.metaKey && 'Mod' : e.ctrlKey && 'Mod',
    mac && e.ctrlKey && 'Ctrl',
    e.altKey && 'Alt',
    e.shiftKey && 'Shift',
    key,
  ]
    .filter(Boolean)
    .join('+')
}
function assign(map, k, value, swap) {
  const other = Object.keys(map).find((x) => x !== k && value && map[x] === value)
  if (other && !swap) return { conflict: other }
  const next = { ...map, [k]: value }
  if (other) next[other] = map[k]
  return { next }
}
module.exports = { shortcuts, combo, assign, preferences, numeric, options }
