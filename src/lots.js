const designs = [
  ['Hajnali eskü', 'd5fbff', '31136e', '71eaff'],
  ['Királyi pecsét', 'fff0cd', '480922', 'ffd358'],
  ['Ködvándor', 'cfedff', '152945', '77b4ef'],
  ['Rubinhajnal', 'ffdad5', '6f062b', 'ff5448'],
  ['Zöld üstökös', 'e2ffc5', '073a23', 'a5ff48'],
  ['Holdtükör', 'efdcff', '321445', 'f483ff'],
  ['Homokóra', 'fff6dc', '543217', 'ff9e50'],
  ['Viharjel', 'cce6ff', '100b65', '4989ff'],
  ['Szilvavirág', 'ffe6ff', '681c45', 'ff89bd'],
  ['Mélytengeri kincs', 'c2ffeb', '103c54', '37ffe5'],
  ['Fekete nap', 'fff8ca', '211c27', 'f9e34a'],
  ['Jégmadár', 'ddfaff', '193878', '6ef9ff'],
  ['Bronzgriff', 'ffd4ae', '472512', 'ec8131'],
  ['Ibolyaköd', 'eeeaff', '450d72', 'bc6aff'],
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
  const rotate = (hex) => {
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
