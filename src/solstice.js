export const collection = [
  ['wolfKing','Farkasisten',280000,'frame','Jeges farkas · profilkeret'],
  ['fireCrown','Főnixkorona',320000,'frame','Lángoló tollak · profilkeret'],
  ['zeusBolt','Zeusz haragja',380000,'mate','Villámcsapás · mattanimáció'],
  ['medusaStone','Medúza',420000,'mate','Kővé dermesztés · mattanimáció'],
  ['voidStar','Fekete lyuk',450000,'sky','Örvénylő csillagok · háttér'],
  ['immortal','Halhatatlan',500000,'name','Ezüstkoponya · névkeret'],
  ['seraph','Arkangyal',750000,'wings','Mozgó aranyszárnyak · profil'],
  ['oracleEye','Mindenség szeme',900000,'eye','Követi az egeret és az érintést'],
  ['omega','OMEGA',1000000,'pieces','Fekete-arany kristály · 001/001'],
].map(([id,name,price,slot,description]) => ({id,name,price,slot,description}))
export const omega = {...collection.at(-1),limit:1,rarity:'Isteni',finish:'gem',light:'#ffcf52',dark:'#14121b',accent:'#ffb32a',glow:.14}
