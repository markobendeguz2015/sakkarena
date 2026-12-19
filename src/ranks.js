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
export function rankBadge(wins, founder = false) {
  if (founder === true) return '<sup class="arenaRank founderRank">◆ Alapító</sup>'
  const rank = ranks.findLast(([goal]) => wins >= goal)
  return rank
    ? `<sup class="arenaRank" style="color:${rank[2]}" title="${rank[0]} győzelemtől">◆ ${rank[1]}</sup>`
    : ''
}
