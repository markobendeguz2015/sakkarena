// Enabled until the owner ends the event; no date-dependent expiry.
export const winterActive = true
export const holidaySets = [
  {
    id: 'gingerbread',
    name: 'Mézeskalács',
    wins: 0,
    finish: 'royal',
    light: '#ffe2b1',
    dark: '#78301f',
    accent: '#ff685b',
  },
  {
    id: 'holly',
    name: 'Karácsonyi őrség',
    wins: 0,
    finish: 'royal',
    light: '#f5edd6',
    dark: '#144b3c',
    accent: '#ef495e',
  },
  {
    id: 'snowcrystal',
    name: 'Hókristály',
    wins: 0,
    finish: 'gem',
    light: '#d8fcff',
    dark: '#392775',
    accent: '#96e9ff',
  },
]
export const holidayItems = ['christmasBoard', 'christmasSnow', 'lapland']
export const holidayComplete = (d) =>
  holidayItems.every((id) => d?.items?.includes(id)) && holidaySets.every((s) => d?.owned?.includes(s.id))
export const winterPacks = {
  exotic: { name: '2 Exotikus láda', price: 6600, count: 2, inventory: 'exoticChests', winner: 5 },
  mythic: { name: '2 Misztikus láda', price: 4500, count: 2, inventory: 'mythicChests', winner: 4 },
  christmas: { name: 'Karácsonyi láda', price: 5000, count: 1, inventory: 'christmasChests', winner: 6 },
}

export const christmasActive = (day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Budapest'}).format()) => day <= '2027-01-16'
