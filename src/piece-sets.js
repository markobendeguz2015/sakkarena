import { relics } from './mosaic.js'
import { signedSets, weeklySet } from './lots.js'
import { holidaySets } from './holiday.js'
// Display-space colours for the two sides. The same models also produce the flat board atlases.
export const pieceSets = [
  { id: 'wood', name: 'Fa', wins: 0, accent: '#eeb87d' },
  {
    id: 'bronze',
    name: 'Bronz',
    wins: 10,
    finish: 'metal',
    light: '#ffb578',
    dark: '#7c3921',
    accent: '#ffac72',
  },
  {
    id: 'silver',
    name: 'Ezüst',
    wins: 20,
    finish: 'metal',
    light: '#e8f3ff',
    dark: '#455571',
    accent: '#c6e2ff',
  },
  {
    id: 'amber',
    name: 'Borostyán',
    wins: 40,
    finish: 'gem',
    light: '#ffac32',
    dark: '#952c06',
    accent: '#ffc04e',
  },
  {
    id: 'gold',
    name: 'Arany',
    wins: 70,
    finish: 'metal',
    light: '#ffdc56',
    dark: '#886012',
    accent: '#ffdb60',
  },
  {
    id: 'quartz',
    name: 'Quartz',
    wins: 100,
    finish: 'gem',
    light: '#ffc6d9',
    dark: '#a53662',
    accent: '#ffa6c8',
  },
  {
    id: 'amethyst',
    name: 'Ametiszt',
    wins: 145,
    finish: 'gem',
    light: '#d3a2ff',
    dark: '#6419ac',
    accent: '#c78aff',
  },
  {
    id: 'emerald',
    name: 'Smaragd',
    wins: 200,
    finish: 'gem',
    light: '#6cfcca',
    dark: '#006746',
    accent: '#62f0b2',
  },
  {
    id: 'diamond',
    name: 'Gyémánt',
    wins: 300,
    finish: 'gem',
    light: '#acfcff',
    dark: '#125997',
    accent: '#93efff',
  },
  {
    id: 'pro',
    name: 'Profi',
    wins: 500,
    finish: 'royal',
    light: '#aecaff',
    dark: '#192f83',
    accent: '#65baff',
  },
  {
    id: 'master',
    name: 'Mester',
    wins: 750,
    finish: 'royal',
    light: '#ffb397',
    dark: '#960d2e',
    accent: '#ff7975',
  },
  {
    id: 'grandmaster',
    name: 'Nagymester',
    wins: 1000,
    finish: 'royal',
    light: '#fff3d4',
    dark: '#211632',
    accent: '#ffcd56',
  },
]

export const exoticSets = [
  {
    id: 'sunforge',
    name: 'Napkovács',
    wins: 0,
    finish: 'royal',
    light: '#ffde8a',
    dark: '#7c1324',
    accent: '#ff6418',
  },
  {
    id: 'tidal',
    name: 'Árapály',
    wins: 0,
    finish: 'gem',
    light: '#a4ffea',
    dark: '#002457',
    accent: '#15e4ff',
  },
  {
    id: 'orchid',
    name: 'Éjvirág',
    wins: 0,
    finish: 'gem',
    light: '#ffd0fc',
    dark: '#420f64',
    accent: '#ff3999',
  },
  {
    id: 'phantom',
    name: 'Fantom',
    wins: 0,
    finish: 'royal',
    light: '#dcffd9',
    dark: '#11191e',
    accent: '#89ff35',
  },
]
export const editions = [
  ['Főnix', 'ffcf82', '721337', 'ff4925'],
  ['Éjféli korona', 'e3ddff', '160943', 'ae6aff'],
  ['Jégvihar', 'b2ffff', '103b67', '46deff'],
  ['Jádetrón', 'baffdb', '063428', '74ff82'],
  ['Vérgránát', 'ffc3cc', '640422', 'ff2661'],
  ['Napisten', 'fff1a4', '562c06', 'ffbf17'],
  ['Sarki rózsa', 'ffcefa', '591050', 'ff67bd'],
  ['Viharlovag', 'b6caff', '141938', '736cff'],
  ['Ónixkirály', 'fffbea', '10131a', 'ffcd64'],
  ['Tengeristen', 'a2fff5', '004659', '08e7bd'],
  ['Csillagőrség', 'e2ebff', '273576', 'ffd474'],
].map(([name, light, dark, accent], i) => ({
  id: 'relic' + i,
  name,
  wins: 0,
  finish: i % 2 ? 'gem' : 'royal',
  light: '#' + light,
  dark: '#' + dark,
  accent: '#' + accent,
  limit: i === 10 ? 100 : 1,
  price: i === 10 ? 2500 : 10000,
}))
export const ultra = { id: 'ultra', name: 'U.L.T.R.A', wins: 0, finish: 'gem', light: '#bffff2', dark: '#340066', accent: '#ff59ed', glow: 0.72, limit: 1, price: 356000 }
export const gifts = [
  ...relics,
  ultra,
  ...signedSets,
  ...editions,
  ...holidaySets,
  ...exoticSets,
  {
    id: 'zenith',
    name: 'Zenit',
    wins: 0,
    finish: 'gem',
    light: '#fff3cd',
    dark: '#281458',
    accent: '#20ffd1',
  },
  {
    id: 'eclipse',
    name: 'Napfogyatkozás',
    wins: 0,
    finish: 'royal',
    light: '#fff6c4',
    dark: '#200b31',
    accent: '#ff8733',
  },
  {
    id: 'nebula',
    name: 'Csillagköd',
    wins: 0,
    finish: 'gem',
    light: '#ffd4fa',
    dark: '#281666',
    accent: '#ef77ff',
  },
  {
    id: 'nova',
    name: 'Szupernóva',
    wins: 0,
    finish: 'royal',
    light: '#fff2dd',
    dark: '#500c34',
    accent: '#ff6846',
  },
  {
    id: 'glacier',
    name: 'Jégpalota',
    wins: 0,
    finish: 'gem',
    light: '#d6faff',
    dark: '#122259',
    accent: '#76bbff',
  },
]
export const giftableSets = [
  ...gifts.filter((s) => !s.limit && !s.rarity && s.id !== 'zenith' && !exoticSets.includes(s)),
  ...pieceSets.filter((set) => set.wins > 0),
]
export const frames = ['Napfény', 'Lagúna', 'Orchidea', 'Korall', 'Sarki fény', 'Holdfény']
export const founderSet = {
  id: 'founder',
  name: 'Alapító kristály',
  wins: 0,
  finish: 'gem',
  light: '#a1ecff',
  dark: '#5726aa',
  accent: '#c892ff',
}
export const arenaSet = {
  id: 'arena',
  name: 'Aréna',
  wins: 0,
  finish: 'royal',
  light: '#d8fff9',
  dark: '#10153e',
  accent: '#41ffed',
}

export function highestSet(wins) {
  return pieceSets.findLast((set) => set.wins <= wins) || pieceSets[0]
}

export function chosenSet(id, wins, arena = false, owned = []) {
  if (owned.includes(id) && weeklySet(id)) return weeklySet(id)
  if (owned.includes(id) && gifts.some((s) => s.id === id)) return gifts.find((s) => s.id === id)
  if (owned.includes(id)) return giftableSets.find((s) => s.id === id)
  if (arena && id === founderSet.id) return founderSet
  if (arena && id === arenaSet.id) return arenaSet
  return pieceSets.find((set) => set.id === id && set.wins <= wins)
}

export function activeSet(player) {
  return chosenSet(player?.pieceSet, player?.wins, player?.arena, player?.owned) || highestSet(player?.wins)
}

export function boardSets(players, { mode, side }, remote) {
  const own = activeSet(players.player)
  const rival = mode === 'computer' ? own : activeSet(mode === 'local' ? players.local : remote)
  return side === 'w' ? { w: own, b: rival } : { w: rival, b: own }
}

export function atlas(set) {
  return set.id === 'wood' ? 'url(./assets/pieces.webp)' : 'url(./assets/sets/' + (set.model || set.id) + '.webp)'
}
