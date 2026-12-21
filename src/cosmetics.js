import { clubCall, currentAccount, scoped } from './account.js'
import { hasItem, mates } from './catalog.js'
import { decorate } from './club.js'
import { frames } from './piece-sets.js'
import { auras } from './seasons.js'
import { playMate } from './effects.js'

const preference = () => scoped('sakkarena.mate.v1')
export function selectedMate(player) {
  try {
    const id = localStorage.getItem(preference())
    if (Object.hasOwn(mates, id) && hasItem(id, player, currentAccount()?.rewards)) return id
  } catch {}
  return ''
}

export function cosmetics(root, player, notify) {
  const account = currentAccount()
  const data = account?.rewards
  function picker(name, value, options, change) {
    const label = document.createElement('label')
    label.textContent = name
    const select = document.createElement('select')
    for (const [id, title, locked] of options) {
      const option = new Option(title + (locked ? ' · zárolva' : ''), id)
      option.disabled = !!locked
      select.add(option)
    }
    select.value = value
    select.onchange = async () => {
      select.disabled = true
      try {
        await change(select.value)
        value = select.value
        if (account) decorate(document.querySelector('#player .portrait'))
      } catch {
        select.value = value
        notify('Nem sikerült menteni a beállítást.')
      } finally {
        select.disabled = false
      }
    }
    label.append(select)
    root.append(label)
  }
  picker(
    'Mattanimáció típusa',
    selectedMate(player),
    [
      ['', 'Kék villanás'],
      ...Object.entries(mates).map(([id, item]) => [id, item.name, !hasItem(id, player, data)]),
    ],
    (id) => {
      localStorage.setItem(preference(), id)
      if (id) playMate(id)
    },
  )
  if (!data) return
  picker(
    'Profilképkeret',
    account.frame ?? -1,
    [[-1, 'Keret nélkül'], ...frames.map((name, i) => [i, name, !data.frames?.includes(i)])],
    async (id) => {
      const frame = Number(id)
      await clubCall('frame', { frame })
      account.frame = data.frame = frame
    },
  )
  picker(
    'Animált keret',
    data.aura || '',
    [['', 'Nincs'], ...auras.map((a) => [a.id, a.name, !data.owned.includes(a.id)])],
    async (aura) => {
      await clubCall('style', { title: data.title || '', aura })
      data.aura = aura
    },
  )
}
