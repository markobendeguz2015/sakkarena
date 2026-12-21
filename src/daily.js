// Pick one task from each group. Different cycle lengths keep combinations changing.
const groups = [
  [
    ['Adj sakkot', 1, (m) => /[+#]/.test(m.san)],
    ['Sáncolj', 1, (m) => m.san.startsWith('O-O')],
    ['Adj mattot', 1, (m) => m.san.endsWith('#')],
  ],
  [
    ['Lépj a négy középső mező egyikére', 1, (m) => /^[de][45]$/.test(m.to)],
    ['Lépj gyaloggal az egyik szélső oszlopban', 1, (m) => m.piece === 'p' && /^[ah]/.test(m.to)],
    ['Lépj gyaloggal két mezőt egyszerre', 1, (m) => m.flags.includes('b')],
  ],
  [
    ['Lépj kétszer huszárral', 2, (m) => m.piece === 'n'],
    ['Lépj kétszer futóval', 2, (m) => m.piece === 'b'],
    ['Lépj kétszer vezérrel', 2, (m) => m.piece === 'q'],
    ['Lépj egy bástyával', 1, (m) => m.piece === 'r'],
  ],
  [
    ['Üss le két bábut', 2, (m) => !!m.captured],
    ['Üss le egy gyalogot', 1, (m) => m.captured === 'p'],
    ['Üss le egy huszárt vagy futót', 1, (m) => ['n', 'b'].includes(m.captured)],
    ['Üss gyaloggal', 1, (m) => m.piece === 'p' && !!m.captured],
    ['Üss le három bábut', 3, (m) => !!m.captured],
  ],
  [
    ['Tegyél meg 10 lépést', 10, () => true],
    ['Lépj négyszer gyaloggal', 4, (m) => m.piece === 'p'],
    ['Tegyél meg 15 lépést', 15, () => true],
    ['Lépj hatszor gyalogtól eltérő bábuval', 6, (m) => m.piece !== 'p'],
  ],
  [
    ['Lépj háromszor az ellenfél térfelére', 3, (m) => (m.color === 'w' ? m.to[1] > 4 : m.to[1] < 5)],
    ['Lépj háromszor a királyszárnyon', 3, (m) => m.to[0] >= 'e'],
    ['Lépj háromszor a vezérszárnyon', 3, (m) => m.to[0] <= 'd'],
    ['Lépj négyszer a c vagy f oszlopra', 4, (m) => /^[cf]/.test(m.to)],
    ['Lépj négyszer a d vagy e oszlopra', 4, (m) => /^[de]/.test(m.to)],
    ['Lépj háromszor a b vagy g oszlopra', 3, (m) => /^[bg]/.test(m.to)],
    ['Lépj kétszer a szélső oszlopokra', 2, (m) => /^[ah]/.test(m.to)],
  ],
]
export function dailyTasks(date) {
  const day = Date.parse(date) / 86400000
  return groups.map((group) => group[day % group.length])
}
export function dailyScores(date, moves, side) {
  const own = moves.filter((move) => move.color === side)
  return dailyTasks(date).map(([, goal, test]) => Math.min(goal, own.filter(test).length))
}
