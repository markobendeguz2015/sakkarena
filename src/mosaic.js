export const relics = [
  ['Isteni', 'Napkorona', 'fff2bc', '750918', 'ff5353'],
  ['Kozmikus', 'Szingularitás', 'ccd4ff', '100f26', '9d95d5'],
  ['Mennyei', 'Égbolt', 'e3ffff', '124370', '6aeaff'],
  ['Dimenziós', 'Térkapu', 'f3cdff', '390565', 'c687ff'],
  ['Végtelen', 'Örök fény', 'ffffff', '293043', 'f6faff'],
].map(([rarity, name, light, dark, accent], i) => ({
  rarity,
  name,
  id: 'mosaic' + i,
  light: '#' + light,
  dark: '#' + dark,
  accent: '#' + accent,
  wins: 0,
  finish: i % 2 ? 'royal' : 'gem',
  glow: 0.46,
}))
export const specialBoxes = {
  birthday: 'Születésnapi láda',
  anniversary: 'Évfordulós láda',
  secret: 'Titkos láda',
  egg: 'Rejtélyes tojás',
  stars: 'Szerencsecsillagok',
}
export const trials = [
  'Faláda',
  'Ezüstláda',
  'Aranyláda',
  'Gyémántláda',
  'Misztikus láda',
  'Exotikus láda',
  'Karácsonyi láda',
  'Napi láda',
  'Jutalomláda',
  'Vásárolt láda',
  'Kulcsos láda',
  'Alapító láda',
  ...Object.values(specialBoxes),
]
export const feats = [
  ['Hibátlan győzelem', 'Nyerj bábuvesztés nélkül', 300],
  ['Óriásölő', 'Győzz legalább 500 Élő-ponttal erősebb ellenfél ellen', 500],
  ['Utolsó másodperc', 'Nyerj úgy, hogy kevesebb mint egy másodperced marad', 400],
]
export const pyramid = [2, 5, 10, 20, 35]
export const costs = { egg: 5, stars: 100, secret: 12, choice: 10, forge: 25, ticket: 30 }
export const available = (d, key) =>
  Math.max(0, (key === 'stars' ? d.playCount * 5 : d.playCount) - (d.spent?.[key] || 0))
export function annual(d, key) {
  const day = key === 'birthday' ? d.birthday : d.joinedOn?.slice(5)
  const today = d.questDate
  const eligible =
    day === today.slice(5) ||
    (day === '02-29' && today.endsWith('02-28') && new Date(today.slice(0, 4) + '-02-29').getUTCMonth() === 2)
  return eligible && (key === 'birthday' || today > d.joinedOn) && d[key + 'Year'] !== today.slice(0, 4)
}
