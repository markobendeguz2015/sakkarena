export const boards = {
  lava: { name: 'Láva', light: '#ffca85', dark: '#772331', rim: '#441421', price: 60 },
  spiral: { name: 'Spirálgalaxis', light: '#efcbff', dark: '#212050', rim: '#481669', price: 90 },
  ocean: { name: 'Óceán', light: '#9bf4e8', dark: '#075582', rim: '#072d55', price: 60 },
  frost: { name: 'Jégvilág', light: '#f0fcff', dark: '#547aba', rim: '#28437a', price: 90 },
}
export const effects = {
  fireworks: { name: 'Tűzijáték', price: 40, symbol: '✺' },
  goldRain: { name: 'Aranyeső', price: 60, symbol: '✦' },
  lightning: { name: 'Villámcsapás', price: 80, symbol: 'ϟ' },
}
export const cities = {
  paris: { name: 'Párizs', landmark: 'Eiffel-torony', price: 60, goal: 3, focus: '16%' },
  london: { name: 'London', landmark: 'Big Ben', price: 90, goal: 6, focus: '19%' },
  madrid: { name: 'Madrid', landmark: 'Sagrada Família', price: 120, goal: 10, focus: '16%' },
  niagara: { name: 'New York', landmark: 'Niagara-vízesés', price: 150, goal: 15, focus: '34%' },
  tokyo: { name: 'Tokió', landmark: 'Éjszakai fények', price: 170, goal: 20, focus: '40%' },
  dubai: { name: 'Dubaj', landmark: 'Burdzs Kalifa', price: 190, goal: 25, focus: '50%' },
  rome: { name: 'Róma', landmark: 'Colosseum', price: 210, goal: 30, focus: '38%' },
  budapest: { name: 'Budapest', landmark: 'Országház', price: 250, goal: 40, focus: '55%' },
}
export const catalog = { ...boards, ...effects, ...cities }
export function cost(item, sale) {
  const price = catalog[item].price
  return sale && (sale.item === 'all' || sale.item === item)
    ? Math.ceil((price * (100 - sale.percent)) / 100)
    : price
}

// Online wins also appear in the profile. Never add the two totals.
export function cityWins(player, rewards) {
  return Math.max(player?.wins || 0, rewards?.wins || 0)
}
export function hasItem(id, player, rewards) {
  return (
    !!rewards?.items?.includes(id) ||
    (Object.hasOwn(cities, id) && cityWins(player, rewards) >= cities[id].goal)
  )
}
