export const ranks = [
  [10, 'Réz', '#fcaa81'],
  [25, 'Bronz', '#dda16c'],
  [50, 'Ezüst', '#e2e8fc'],
  [80, 'Vas', '#b2bfcd'],
  [125, 'Arany', '#ffda66'],
  [200, 'Kvarc', '#ffcee6'],
  [300, 'Gránit', '#d3c8b9'],
  [500, 'Zafír', '#81abff'],
  [700, 'Smaragd', '#62eac3'],
  [800, 'Ametiszt', '#ce9aff'],
  [1000, 'Gyémánt', '#97f5ff'],
]
export function rankBadge(wins, founder = false, custom) {
  if (custom?.galaxy) return '<sup class="arenaRank galaxyRank">✦ Galaxis</sup>'
  if (founder === true) return '<sup class="arenaRank founderRank">◆ Alapító</sup>'
  if (
    custom &&
    /^[\p{L}\d -]{1,22}$/u.test(custom.name) &&
    [custom.a, custom.b].every((c) => /^#[0-9a-f]{6}$/i.test(c))
  )
    return `<sup class="arenaRank founderRank" style="--from:${custom.a};--to:${custom.b}">◆ ${custom.name}</sup>`
  const rank = ranks.findLast(([goal]) => wins >= goal)
  return rank
    ? `<sup class="arenaRank" style="color:${rank[2]}" title="${rank[0]} győzelemtől">◆ ${rank[1]}</sup>`
    : ''
}
