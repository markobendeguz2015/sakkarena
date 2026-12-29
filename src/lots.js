const designs = [
  ['Hajnali eskü', 'ffb9cf', '363283', '71eaff'],
  ['Királyi pecsét', 'ffcf88', '560b36', 'ffd358'],
  ['Ködvándor', 'b6ddff', '244064', '77b4ef'],
  ['Rubinhajnal', 'ffa9a0', '800631', 'ff5448'],
  ['Zöld üstökös', 'dbff76', '164721', 'a5ff48'],
  ['Holdtükör', 'e0baff', '472052', 'f483ff'],
  ['Homokóra', 'ffe5aa', '61381d', 'ff9e50'],
  ['Viharjel', '92ccff', '1f1881', '4989ff'],
  ['Szilvavirág', 'ffbee7', '731645', 'ff89bd'],
  ['Mélytengeri kincs', '81ffde', '16445d', '37ffe5'],
  ['Fekete nap', 'fff584', '241c2a', 'f9e34a'],
  ['Jégmadár', '90f4ff', '284088', '6ef9ff'],
  ['Bronzgriff', 'ffbf88', '552b13', 'ec8131'],
  ['Ibolyaköd', 'd8cbff', '58148a', 'bc6aff'],
]
export const models = designs.map(([name, light, dark, accent], i) => ({
  id: 'lotBase' + i,
  name,
  light: '#' + light,
  dark: '#' + dark,
  accent: '#' + accent,
  finish: i % 2 ? 'royal' : 'gem',
  limit: 1,
  wins: 0,
}))
export const signedSets = models
  .slice(0, 2)
  .map((s, i) => ({ ...s, id: 'signed' + i, signed: true, price: 55000 }))
export function weeklySet(id) {
  if (typeof id !== 'string' || !/^lot\d{8}$/.test(id)) return
  const date = new Date(id.slice(3, 7) + '-' + id.slice(7, 9) + '-' + id.slice(9) + 'T00:00:00Z')
  if (date.getUTCDay() !== 1) return
  const week = Math.floor(date.getTime() / 604800000)
  const base = models[2 + (((week % 12) + 12) % 12)]
  const accent = '#' + ((Math.imul(Math.floor(week / 12), 2654435761) & 0x7f7f7f) | 0x808080).toString(16)
  // Shift each new run of the twelve designs by the golden angle.
  const hue = ((Math.floor(week / 12) - 247) * 137.508) % 360
  const rotate = hex => rotateColor(hex, hue)
  return {
    ...base,
    id,
    model: base.id,
    hue,
    light: rotate(base.light),
    dark: rotate(base.dark),
    accent,
    name: base.name + ' · ' + id.slice(5, 7) + '.' + id.slice(7, 9) + '.' + id.slice(9),
  }
}

export function rotateColor(hex, hue) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((pair) => parseInt(pair, 16))
  const angle = (hue * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle)
  const y = 0.213 * r + 0.715 * g + 0.072 * b
  return (
    '#' +
    [
      y + c * (r - y) + s * (b - y),
      y + c * (g - y) + s * (0.143 * r + 0.14 * g - 0.283 * b),
      y + c * (b - y) + s * (y - r),
    ]
      .map((n) =>
        Math.max(0, Math.min(255, Math.round(n)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
