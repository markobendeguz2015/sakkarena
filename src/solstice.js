export const collection = [
  ['wolfKing','Farkasisten',280000,'frame','Jeges farkas · profilkeret'],
  ['fireCrown','Főnixkorona',320000,'frame','Lángoló tollak · profilkeret'],
  ['zeusBolt','Zeusz haragja',380000,'mate','Villámcsapás · mattanimáció'],
  ['medusaStone','Medúza',420000,'mate','Kővé dermesztés · mattanimáció'],
  ['voidStar','Fekete lyuk',450000,'sky','Örvénylő csillagok · háttér'],
  ['immortal','Halhatatlan',500000,'name','Két ezüstkard · névkeret'],
  ['seraph','Arkangyal',750000,'wings','Mozgó aranyszárnyak · profil'],
  ['oracleEye','Mindenség szeme',900000,'eye','Követi az egeret és az érintést'],
  ['omega','OMEGA',1000000,'pieces','Színváltó kristály · 001/001'],
].map(([id,name,price,slot,description]) => ({id,name,price,slot,description}))
export const omega = {...collection.at(-1),limit:1,rarity:'Isteni',finish:'gem',light:'#ffcf52',dark:'#14121b',accent:'#ffb32a',glow:.14}

export const legends = [
  ['poseidon','Poszeidón',450000,8,'mate','Szökőár · mattanimáció'],
  ['goldEagle','Aranysas',650000,5,'frame','Két aranyszárny · profilkeret'],
  ['volcanic','Vulkán',800000,3,'board','Kitörő vulkán · sakktábla'],
  ['saturnRing','Szaturnusz',950000,3,'frame','Forgó gyűrűk · profilkeret'],
  ['atlantis','Atlantisz',1200000,2,'pieces','Vízkristály · bábukészlet','#9dffff','#013877','#30ebff'],
  ['voidLord','V O I D',1500000,1,'pieces','Lebegő árnyak · bábukészlet','#eebaff','#13071e','#b03aff'],
  ['chronos','Chronos',2000000,1,'mate','Megáll az idő · mattanimáció'],
  ['infinity','INFINITY',3000000,1,'pieces','Alakváltó galaxis · bábukészlet','#e6ceff','#201048','#ff70dd'],
  ['pantherKing','Fekete párduc',480000,7,'frame','Világító szemek · profilkeret'],
  ['samurai','Szamuráj',720000,5,'name','Két katana · névkeret'],
  ['polarBoard','Aurora',900000,4,'board','Északi fény · sakktábla'],
  ['rift','Dimenziótörés',1400000,2,'mate','Repedő üveg · mattanimáció'],
  ['titan','TITÁN',2500000,1,'pieces','Mozgó páncél · bábukészlet','#ffddaa','#322f3b','#ff6317'],
  ['eternity','ETERNITY',5000000,1,'pieces','Lebegő csillagok · bábukészlet','#b6fffa','#102462','#75edff'],
].map(([id,name,price,limit,slot,description,light,dark,accent]) => ({
  id,name,price,limit,slot,description,light,dark,accent,legend:true, special:['pantherKing','samurai','polarBoard','rift','titan','eternity'].includes(id),
  rarity:limit===1?'Végtelen':limit<=3?'Univerzális':'Mennyei',
  finish:id==='titan'?'metal':'gem',glow:id==='voidLord'?.48:.24
}))
