export const chestBundles = new Map([
  [1, 10],
  [5, 50],
  [8, 80],
  [10, 100],
  [50, 1500],
  [100, 3500],
  [200, 16900],
])
export const chests = [
  ['Faláda', '#cf8952', 20, 50],
  ['Ezüstláda', '#d5e0fa', 50, 150],
  ['Aranyláda', '#ffc345', 150, 300, 'Ritka'],
  ['Gyémántláda', '#52dafa', 300, 600, 'Epikus'],
  ['Misztikus láda', '#cb82ff', 0, 0, 'Legendás vagy mitikus'],
  ['Exotikus láda', '#7885ff', 0, 0, 'Exotikus'],
]
export const achievements = [
  ['Villámgyors', 'Adj mattot 30 másodpercen belül', 100],
  ['Dávid és Góliát', 'Győzz legalább 300 Élő-ponttal erősebb ellenfél ellen', 250],
  ['Királygyilkos', 'Adj 50 mattot', 300],
  ['Kőfal', 'Maradj veretlen 10 egymást követő partiban', 400],
  ['Gyalogkirály', 'Adj mattot gyaloggal', 500],
  ['Visszatérés', 'Nyerj vezérhátrányból', 600],
  ['Legyőzhetetlen', 'Nyerj 20 partit zsinórban', 1000],
]
export const road = [10, 25, 50, 100]
export const levelPrize = (n) =>
  n === 50
    ? 'Zenit bábukészlet'
    : n % 10 === 0
      ? 'Aranyalma'
      : n % 5 === 0
        ? 'Kincseskulcs'
        : n % 3 === 0
          ? 'Kincsesláda'
          : '25 érme'
export function merchant(date) {
  const day = Date.parse(date) / 86400000
  if (new Date(date).getUTCDay() !== 1) return
  const offers = ['bamboo', 'blossom', 'venice', 'inferno', 'neon', 'brazil', 'argentina', 'freeze']
  return offers[Math.floor(day / 7) % offers.length]
}
