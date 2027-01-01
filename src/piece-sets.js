import { limited, omega } from './solstice.js'
import { treasures } from './treasures.js'
import { relics } from './mosaic.js'
import { models, rotateColor, signedSets, weeklySet } from './lots.js'
import { holidaySets } from './holiday.js'
// Display-space colours for the two sides. The same models also produce the flat board atlases.
export const pieceSets = [
  { id: 'wood', name: 'Fa', wins: 0, accent: '#eeb87d' },
  {
    id: 'bronze',
    name: 'Bronz',
    wins: 10,
    finish: 'metal',
    light: '#ffa96e',
    dark: '#75341e',
    accent: '#ffac72',
  },
  {
    id: 'silver',
    name: 'Ezüst',
    wins: 20,
    finish: 'metal',
    light: '#e8f3ff',
    dark: '#40516b',
    accent: '#c6e2ff',
  },
  {
    id: 'amber',
    name: 'Borostyán',
    wins: 40,
    finish: 'gem',
    light: '#ffb627',
    dark: '#923204',
    accent: '#ffc04e',
  },
  {
    id: 'gold',
    name: 'Arany',
    wins: 70,
    finish: 'metal',
    light: '#ffe054',
    dark: '#775308',
    accent: '#ffdb60',
  },
  {
    id: 'quartz',
    name: 'Quartz',
    wins: 100,
    finish: 'gem',
    light: '#ffbad9',
    dark: '#95285e',
    accent: '#ffa6c8',
  },
  {
    id: 'amethyst',
    name: 'Ametiszt',
    wins: 145,
    finish: 'gem',
    light: '#d6a1ff',
    dark: '#6215a1',
    accent: '#c78aff',
  },
  {
    id: 'emerald',
    name: 'Smaragd',
    wins: 200,
    finish: 'gem',
    light: '#60fbc0',
    dark: '#00593e',
    accent: '#62f0b2',
  },
  {
    id: 'diamond',
    name: 'Gyémánt',
    wins: 300,
    finish: 'gem',
    light: '#9afaff',
    dark: '#0b518f',
    accent: '#93efff',
  },
  {
    id: 'pro',
    name: 'Profi',
    wins: 500,
    finish: 'royal',
    light: '#93bcff',
    dark: '#152979',
    accent: '#65baff',
  },
  {
    id: 'master',
    name: 'Mester',
    wins: 750,
    finish: 'royal',
    light: '#ffac92',
    dark: '#910b30',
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
    light: '#ffc241',
    dark: '#891d12',
    accent: '#ff6418',
  },
  {
    id: 'tidal',
    name: 'Árapály',
    wins: 0,
    finish: 'gem',
    light: '#87ffd3',
    dark: '#002b68',
    accent: '#15e4ff',
  },
  {
    id: 'orchid',
    name: 'Éjvirág',
    wins: 0,
    finish: 'gem',
    light: '#ff9ce2',
    dark: '#5d1577',
    accent: '#ff3999',
  },
  {
    id: 'phantom',
    name: 'Fantom',
    wins: 0,
    finish: 'royal',
    light: '#cbff80',
    dark: '#162a22',
    accent: '#89ff35',
  },
]
export const editions = [
  ['Főnix', 'ff9852', '861542', 'ff4925'],
  ['Éjféli korona', 'c6adff', '250863', 'ae6aff'],
  ['Jégvihar', 'b2ffff', '13627b', '46deff'],
  ['Jádetrón', 'b2ff94', '054534', '74ff82'],
  ['Vérgránát', 'ff96ab', '690019', 'ff2661'],
  ['Napisten', 'fff479', '6c3707', 'ffbf17'],
  ['Sarki rózsa', 'ffb5f7', '72105d', 'ff67bd'],
  ['Viharlovag', 'a0adff', '20274b', '736cff'],
  ['Ónixkirály', 'fffbea', '10131a', 'ffcd64'],
  ['Tengeristen', '69f4ef', '004559', '08e7bd'],
  ['Csillagőrség', 'd7deff', '263781', 'ffd474'],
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
export const prism = {
  id:'prism', name:'Prizma', price:200000, limit:2, rarity:'Speciális',
  model:'diamond', hue:104, finish:'gem', light:'#ccfff4', dark:'#502097', accent:'#ff86df', glow:0.31,
}
export function royalSets(wins, months = []) {
  const level = Math.floor((wins || 0) / 25)
  function jewel(id, name, model, hue, rarity, glow) {
    return { id, name, model, hue, rarity, finish:'gem', glow,
      light:rotateColor('#ffdc94',hue), dark:rotateColor('#76195a',hue), accent:rotateColor('#ff7937',hue) }
  }
  return [prism, jewel('evolving','Főnix · ' + (level+1) + '. szint','grandmaster',
    (level*71)%360, 'Fejlődő · még ' + (25 - (wins || 0)%25) + ' győzelem', Math.min(.5,.08+level*.045)),
    ...months.map(month => {
      const index = Number(month.slice(0,4))*12 + Number(month.slice(5))
      return jewel('royal'+month,'Királyi örökség · '+month,
        ['founder','arena','emerald','amethyst'][index%4],(index*137)%360,'Alapítói · 001/001',.32)
    })]
}
export const ultra = { id: 'ultra', name: 'U.L.T.R.A', wins: 0, finish: 'gem', light: '#ffdd75', dark: '#061c36', accent: '#00edff', glow: 0.24, limit: 1, price: 356000 }
export const gifts = [
  ...limited.filter(s=>s.slot==='pieces'),
  omega,
  ...treasures,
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
    light: '#ffeaa2',
    dark: '#39206d',
    accent: '#20ffd1',
  },
  {
    id: 'eclipse',
    name: 'Napfogyatkozás',
    wins: 0,
    finish: 'royal',
    light: '#ffca72',
    dark: '#300e40',
    accent: '#ff8733',
  },
  {
    id: 'nebula',
    name: 'Csillagköd',
    wins: 0,
    finish: 'gem',
    light: '#edaaff',
    dark: '#352183',
    accent: '#ef77ff',
  },
  {
    id: 'nova',
    name: 'Szupernóva',
    wins: 0,
    finish: 'royal',
    light: '#ffab86',
    dark: '#69104a',
    accent: '#ff6846',
  },
  {
    id: 'glacier',
    name: 'Jégpalota',
    wins: 0,
    finish: 'gem',
    light: '#badfff',
    dark: '#192968',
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
  light: '#8ce5ff',
  dark: '#5726aa',
  accent: '#c892ff',
}
export const arenaSet = {
  id: 'arena',
  name: 'Aréna',
  wins: 0,
  finish: 'royal',
  light: '#89ffe9',
  dark: '#10153e',
  accent: '#41ffed',
}

export const copyBases = [...pieceSets, ...gifts.filter(s=>s !== omega && !s.legend), ...models.slice(2)]
export function copiedSet(id) {
  const match = typeof id === 'string' && /^cp([1-9]\d{0,2})-([a-zA-Z0-9]+)$/.exec(id)
  if (!match || +match[1] > 359) return
  const hue = +match[1], base = copyBases.find(s => s.id === match[2])
  if (!base) return
  return {
    id, hue, model: base.id, name: base.name + ' · ' + hue + '°',
    rarity: 'Alapítói másolat', copy: true, finish: base.finish || 'metal',
    light: rotateColor(base.light || '#ffcb84', hue),
    dark: rotateColor(base.dark || '#522818', hue),
    accent: rotateColor(base.accent || base.light || '#ffcb84', hue),
  }
}

export function highestSet(wins) {
  return pieceSets.findLast((set) => set.wins <= wins) || pieceSets[0]
}

export function chosenSet(id, wins, arena = false, owned = []) {
  if (id === 'prism' && (arena || owned.includes(id))) return prism
  if (arena && (id === 'evolving' || /^royal\d{4}-\d{2}$/.test(id)))
    return royalSets(wins, [id.slice(5)]).find(s => s.id === id)
  if (owned.includes(id) && copiedSet(id)) return copiedSet(id)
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
  return (set.model || set.id) === 'wood' ? 'url(./assets/pieces.webp)' : 'url(./assets/sets/' + (set.model || set.id) + '.webp)'
}
