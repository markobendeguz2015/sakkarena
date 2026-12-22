import { trophies } from './progress.js'
export const monthLabel = (
  month = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format().slice(0, 7),
) =>
  new Intl.DateTimeFormat('hu-HU', { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(month + '-01T12:00Z'),
  )
export const seasonLabel = 'Havi kihívások'
export const titles = [
  { id: 'bolt', name: 'Villámkirály', goal: 3, key: 'fast', hint: 'Győzelem 1 vagy 3 perces partiban' },
  { id: 'mate', name: 'Mattmester', goal: 5, key: 'mates', hint: 'Győzelem mattal' },
]
export const auras = [
  {
    id: 'seven',
    name: 'Hetedik ég',
    goal: 7,
    key: 'chain',
    hint: 'Egymást követő belépési napok',
    color: '#cf93ff',
  },
  { id: 'ember', name: 'Parázs', goal: 3, key: 'wins', hint: 'Győzelem', color: '#ff9961' },
  { id: 'polar', name: 'Északi fény', goal: 8, key: 'wins', hint: 'Győzelem', color: '#55ffe2' },
]
export const secrets = [
  { id: 'eclipse', goal: 12, key: 'mates', hint: 'Titkos készlet · matt' },
  { id: 'nebula', goal: 25, key: 'wins', hint: 'Titkos készlet · győzelem' },
]
export const cups = trophies({ wins: 0 }).map((t, i) => ({ id: 'cup' + i, name: t.name }))
const names = [
  'Jégkorona',
  'Holdkő',
  'Smaragdszél',
  'Virágzás',
  'Napfény',
  'Aranyhíd',
  'Tűzmadár',
  'Hullócsillag',
  'Borostyán',
  'Ködvár',
  'Éjfél',
  'Hókristály',
]
export function seasonItems(month) {
  const name = names[Number(month.slice(5)) - 1]
  return [
    { id: 'title' + month, name: name + ' bajnoka', goal: 3, key: 'monthly', hint: 'Havi győzelem' },
    { id: 'medal' + month, name: name + ' kupa', goal: 7, key: 'monthly', hint: 'Havi győzelem' },
  ]
}
export function archive(owned, prefix) {
  return owned
    .filter((id) => new RegExp('^' + prefix + '[0-9]{4}-(0[1-9]|1[0-2])$').test(id))
    .map((id) => {
      const month = id.slice(-7)
      return { id, name: seasonItems(month)[prefix === 'title' ? 0 : 1].name + ' · ' + month }
    })
}
