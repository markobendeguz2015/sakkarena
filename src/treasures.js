export const treasures = [
  ['Csillagvándor','Kozmikus','Csillagos lila','#e2baff','#43127a','#b681ff','#49138c'],
  ['Égi korona','Mennyei','Fehér-arany','#fffdf1','#805111','#fff4cc','#d79626'],
  ['Lélekőr','Túlvilági','Fekete-türkiz','#58ffd1','#04181b','#23edcd','#00191c'],
  ['Időhurok','Végtelen','Animált ezüst-kék','#e4efff','#103eb2','#d3e2ff','#3164ef'],
  ['Naphírnök','Isteni','Ragyogó arany','#ffdf47','#713309','#ffed82','#cc7104'],
  ['Végítélet','Megismételhetetlen','Fekete-vörös villámok','#ffaba2','#38030a','#ff3846','#19030a'],
].map(([name,rarity,color,light,dark,accent,end],i) => ({
  id:'treasure'+i, name, rarity, color, light, dark, accent, end,
  finish:i%2?'royal':'gem', glow:0.28, wins:0, limit:1, price:60000+i*10000,
}))
