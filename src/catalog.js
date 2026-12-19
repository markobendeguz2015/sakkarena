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
export const catalog = { ...boards, ...effects }
