import { trials } from './mosaic.js'

// Body, shadow, metal trim and clasp symbol, in the same order as the trial menu.
const finishes = [
  ['ce7435','50220f','ffcc8a','◆'],
  ['a3b6cd','314663','f3fbff','✧'],
  ['ffbd19','904107','fff6ae','♛'],
  ['22dfff','114692','baffff','♦'],
  ['bd53ff','4c0c83','f5baff','☽'],
  ['407cff','6514ce','81eaff','✦'],
  ['11b47c','005149','ff606c','❄'],
  ['ff853f','c92e61','fff282','☀'],
  ['85e734','127144','eaff93','★'],
  ['ee5e45','830e32','ffcb99','◈'],
  ['12d6ac','075767','ffe18b','⚿'],
  ['7be8ff','862dea','ffe291','♛'],
  ['ff65bd','a92180','a4ffef','♥'],
  ['ffb398','953452','fff0cd','✿'],
  ['48396f','100d25','bd8bff','?'],
  ['c4fa62','028b9a','fffabe','◉'],
  ['ffe867','65226c','fffed9','✶'],
]
export function chestArt(type) {
  const index = typeof type === 'number' ? type : trials.indexOf(type)
  const [metal,shade,trim,symbol] = finishes[index] || finishes[0]
  return {symbol,style:`--metal:#${metal};--shade:#${shade};--trim:#${trim}`}
}
export function chestIcon(type) {
  const {style,symbol}=chestArt(type)
  return `<span class="treasure" style="${style}" aria-hidden="true"><i>${symbol}</i></span>`
}
