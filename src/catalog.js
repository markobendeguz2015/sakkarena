import { holidayComplete } from './holiday.js'
export const boards = {
  christmasBoard: {
    name: 'Karácsonyi liget',
    light: '#f7eedc',
    dark: '#205d4b',
    rim: '#952c45',
    price: 4500,
    chestOnly: true,
  },
  bamboo: { name: 'Bambusz', light: '#f5e4bd', dark: '#608659', rim: '#335536', price: 300, goal: 40 },
  marble: { name: 'Márvány', light: '#f5f4ee', dark: '#393947', rim: '#181821', price: 500, goal: 60 },
  blossom: { name: 'Sakura', light: '#fff3f4', dark: '#cf7099', rim: '#733551', price: 750, goal: 80 },
  neon: { name: 'Neon', light: '#8de8ff', dark: '#6731ae', rim: '#281859', price: 1000, goal: 120 },
  bloodmoon: { name: 'Vérhold', light: '#cd5961', dark: '#241425', rim: '#611b28', price: 1250, goal: 190 },
  obsidian: { name: 'Obszidián', light: '#986ebd', dark: '#1e152c', rim: '#100e20', price: 1750, goal: 240 },
  pharaoh: { name: 'Fáraó', light: '#ffdc85', dark: '#107e84', rim: '#92522a', price: 2500, goal: 300 },
  heaven: { name: 'Mennyei', light: '#fffdf5', dark: '#b48734', rim: '#805626', price: 3500, goal: 400 },
  polarBoard: {
    name: 'Északi fény',
    light: '#77f8cf',
    dark: '#613998',
    rim: '#19375a',
    price: 5000,
    goal: 500,
  },
  cosmic: { name: 'Kozmikus', light: '#b8bcff', dark: '#25205d', rim: '#221745', price: 7500, goal: 655 },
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
export const mates = {
  christmasSnow: { name: 'Karácsonyi hóvarázs', symbol: '❄', price: 4500, chestOnly: true },
  inferno: { name: 'Inferno', symbol: '🔥', price: 700, goal: 60 },
  freeze: { name: 'Fagyhalál', symbol: '❄️', price: 900, goal: 80 },
  tornado: { name: 'Tornádó', symbol: '🌪️', price: 1200, goal: 100 },
  meteor: { name: 'Meteor', symbol: '☄️', price: 2000, goal: 120 },
  sakura: { name: 'Sakura', symbol: '🌸', price: 2800, goal: 150 },
  dragon: { name: 'Sárkány', symbol: '🐉', price: 3600, goal: 200 },
  abyss: { name: 'Fekete lyuk', symbol: '🕳️', price: 4700, goal: 300 },
  royalty: { name: 'Királyok királya', symbol: '👑', price: 5400, goal: 400 },
  supernova: { name: 'Szupernóva', symbol: '🌌', price: 6600, goal: 550 },
  crystal: { name: 'Kristályvihar', symbol: '💎', price: 7700, goal: 755 },
}
export const cities = {
  lapland: {
    name: 'Lappföld · 2027. január 16-ig',
    landmark: 'Karácsonyi fények és havas fenyők',
    price: 4500,
    focus: '25%',
    chestOnly: true,
  },
  paris: { name: 'Párizs', landmark: 'Eiffel-torony', price: 60, goal: 3, focus: '16%' },
  london: { name: 'London', landmark: 'Big Ben', price: 90, goal: 6, focus: '19%' },
  madrid: { name: 'Madrid', landmark: 'Sagrada Família', price: 120, goal: 10, focus: '16%' },
  niagara: { name: 'New York', landmark: 'Niagara-vízesés', price: 150, goal: 15, focus: '34%' },
  tokyo: { name: 'Tokió', landmark: 'Éjszakai fények', price: 170, goal: 20, focus: '40%' },
  dubai: { name: 'Dubaj', landmark: 'Burdzs Kalifa', price: 190, goal: 25, focus: '50%' },
  rome: { name: 'Róma', landmark: 'Colosseum', price: 210, goal: 30, focus: '38%' },
  budapest: { name: 'Budapest', landmark: 'Országház', price: 250, goal: 40, focus: '55%' },
  venice: { name: 'Velence', landmark: 'Canal Grande', price: 1200, goal: 100, focus: '22%' },
  brazil: { name: 'Brazília', landmark: 'Rio de Janeiro', price: 1500, goal: 100, focus: '19%' },
  egypt: { name: 'Egyiptom', landmark: 'Gízai piramisok', price: 1500, goal: 125, focus: '22%' },
  aurora: { name: 'Északi fény', landmark: 'Sarki égbolt', price: 2000, goal: 175, focus: '50%' },
  atlantis: { name: 'Atlantisz', landmark: 'Elsüllyedt város', price: 3000, goal: 250, focus: '22%' },
  argentina: { name: 'Argentína', landmark: 'Patagónia', price: 3000, goal: 400, focus: '24%' },
  palace: { name: 'Mennyei palota', landmark: 'Felhők felett', price: 5000, goal: 400, focus: '22%' },
  universe: { name: 'Univerzum', landmark: 'Gyűrűs bolygó', price: 7500, goal: 600, focus: '22%' },
  amsterdam: { name: 'Amszterdam', landmark: 'Csatornapart', price: 5000, goal: 650, focus: '22%' },
}
// The gift and admin menus combine all categories into a single list.
export const catalog = {
  ...boards,
  ...effects,
  ...cities,
  ...mates,
  aurora: { ...cities.aurora, name: 'Északi fény · háttér' },
  polarBoard: { ...boards.polarBoard, name: 'Északi fény · tábla' },
  blossom: { ...boards.blossom, name: 'Sakura · tábla' },
  sakura: { ...mates.sakura, name: 'Sakura · mattanimáció' },
}
export function progressFor(id, player, rewards) {
  return Object.hasOwn(mates, id)
    ? Math.max(player?.progress?.mates || 0, rewards?.mates || 0)
    : cityWins(player, rewards)
}
export function cost(item, sale, rewards) {
  const price = catalog[item].price
  const discount = Math.max(
    holidayComplete(rewards) && price > 3500 ? 40 : 0,
    sale && (sale.item === 'all' || sale.item === item) ? sale.percent : 0,
  )
  return Math.ceil((price * (100 - discount)) / 100)
}

// Online wins also appear in the profile. Never add the two totals.
export function cityWins(player, rewards) {
  return Math.max(player?.wins || 0, rewards?.wins || 0)
}
export function hasItem(id, player, rewards) {
  return (
    !!rewards?.items?.includes(id) ||
    (Object.hasOwn(catalog, id) && !!catalog[id].goal && progressFor(id, player, rewards) >= catalog[id].goal)
  )
}
