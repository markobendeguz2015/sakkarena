import { clubCall } from './account.js'

const words = new Map(`Partielőzmények|Game history|对局历史
Király a hegyen|King of the Hill|山丘之王
Elemzés és lépéspontosság|Analysis and move accuracy|分析和着法准确率
Lépéspontosság · becslés|Move accuracy · estimate|着法准确率 · 估算
Újabb partik|Newer games|较新对局
Régebbi partik|Older games|较早对局
Partik betöltése…|Loading games…|加载对局…
Még nincs mentett parti.|No saved games yet.|暂无保存的对局。
Vidd a királyodat a négy aranyszínű mező egyikére (d4, e4, d5, e5), vagy adj mattot! Sakkba lépni tilos. A gép is nyerhet a középen.|Reach d4, e4, d5 or e5 with your king or give checkmate. Moving into check is illegal. The computer can also win in the center.|将王移到 d4、e4、d5 或 e5，或将死对方。王不能走入被将军的位置。电脑也可以通过占领中心获胜。
Világossal játszol, időkorlát nélkül.|You play White without a clock.|你执白，没有时间限制。
A nyelvet nem sikerült menteni.|Could not save your language.|无法保存语言设置。
A profilod ebben a böngészőben marad meg. Az online listát megnyitva mások látják a játékosnevedet, a figurádat és az Élő-pontodat. A feltöltött képedet csak a privát ellenfeled látja.|Your profile is stored in this browser. The online list shows your name, piece and rating. Only your private opponent can see your photo.|个人资料保存在此浏览器中。在线列表会显示你的昵称、棋子和等级分。只有私人对局的对手能看到你上传的照片。
A profilodat a fiókodhoz mentjük. Az online listát megnyitva mások látják a játékosnevedet, a figurádat és az Élő-pontodat. A feltöltött képedet csak a privát ellenfeled látja.|Your profile is saved to your account. The online list shows your name, piece and rating. Only your private opponent can see your photo.|个人资料保存在你的账户中。在线列表会显示你的昵称、棋子和等级分。只有私人对局的对手能看到你上传的照片。
Bábukészlet|Piece set|棋子套装
Réz rang|Copper rank|赤铜段位
Trófeavitrin|Trophy case|奖杯柜
Fa|Wood|木质
Bronz|Bronze|青铜
Ezüst|Silver|白银
Arany|Gold|黄金
Borostyán|Amber|琥珀
Ametiszt|Amethyst|紫水晶
Smaragd|Emerald|祖母绿
Gyémánt|Diamond|钻石
Profi|Pro|专业
Nagymester|Grandmaster|特级大师
Csillagvándor|Star Wanderer|星际旅者
Égi korona|Heavenly Crown|天之冠
Lélekőr|Soul Guardian|灵魂守卫
Időhurok|Time Loop|时间循环
Naphírnök|Sun Herald|太阳使者
Végítélet|Doomsday|末日审判
Kezdés|Start|开始
Kész|Done|完成
Kiválasztás|Select|选择
Választás|Select|选择
Állás|Position|局面
Sötét kapja a győzelmet. A feladás végleges.|Black wins. You cannot undo resignation.|黑方获胜。认输后无法撤销。
Világos kapja a győzelmet. A feladás végleges.|White wins. You cannot undo resignation.|白方获胜。认输后无法撤销。
Világos feladta. Sötét nyert.|White resigned. Black wins.|白方认输，黑方获胜。
Sötét feladta. Világos nyert.|Black resigned. White wins.|黑方认输，白方获胜。
Világos nyert.|White wins.|白方获胜。
Sötét nyert.|Black wins.|黑方获胜。
Lejárt az idő!|Time is up!|时间到！
Elemzés kérése|Request analysis|请求分析
A gép elutasította a döntetlent.|The computer declined the draw.|电脑拒绝了和棋请求。
A visszavágón színt cseréltek, és az órák újraindulnak.|A rematch swaps colors and resets the clocks.|再来一局将交换颜色并重置棋钟。
Lecseréled a folyamatban lévő partit?|Replace the current game?|替换当前对局吗？
Kijelentkezel a SakkArénából?|Sign out of SakkAréna?|退出 SakkAréna 吗？
Vissza a profilhoz|Back to profile|返回个人资料
Vissza a partihoz|Back to game|返回对局
Vissza a játékhoz|Back to game|返回游戏
Sakkóra|Chess clock|棋钟
Újrapróbálás|Retry|重试
Kapcsolódás…|Connecting…|连接中…
Minden főellenség ellen az első mattért jár a ládajutalom.|Earn chests for your first checkmate against each boss.|首次将死每位首领即可获得宝箱。
Vendégként is játszhatsz. A ládajutalomhoz a parti előtt jelentkezz be.|Guests can play too. Sign in before playing to earn chests.|游客也可以玩。请在对局前登录以获得宝箱奖励。
✓ Legyőzve|✓ Defeated|✓ 已击败
Napi feladvány|Daily puzzle|每日棋题
Megnyitás|Open|开启
Ma már kinyitottad|Already opened today|今天已开启
Láda kinyitása|Open chest|开启宝箱
Ajándékozás|Gifts|赠送
Vásárlás megerősítése|Confirm purchase|确认购买
Profilképkeret|Profile frame|头像框
Alapértelmezett|Default|默认
Egyenleg betöltése…|Loading balance…|正在加载余额…
Nyelv|Language|语言
Aréna|Arena|竞技场
Versenyek|Tournaments|锦标赛
Toplista|Leaderboard|排行榜
Barátlista|Friends|好友列表
Klánok|Clans|战队
Élő partik|Live games|正在进行的对局
Most nincs élő parti|No live games right now|暂无直播对局
Akadémia|Academy|学院
Fejlődés|Training|训练
Játékmódok|Game modes|游戏模式
Időszakos kihívások|Periodic challenges|周期挑战
Karrier mód|Career mode|生涯模式
Jutalmak|Rewards|奖励
Jutalmak ·|Rewards ·|奖励 ·
Teljesítményjutalmak|Achievements|成就奖励
Heti kihívások|Weekly challenges|每周挑战
Havi kihívások|Monthly challenges|每月挑战
Arénabolt|Arena shop|竞技场商店
Különlegességek|Specials|特别商品
Legendák kincstára|Treasury of Legends|传奇宝库
Új évi különlegességek|New Year specials|新年特惠
Aukciósház|Auction house|拍卖行
Kirakósok|Puzzles|拼图
ArénaPass|Arena Pass|竞技场通行证
♛ Az Alapító belépett a SakkArénába!|♛ The Founder has joined SakkAréna!|♛ 创始人已进入 SakkAréna！
Szerezhető jutalmak|Earnable rewards|可获奖励
Kincsek|Treasures|宝藏
Kincsesládák|Chests|宝箱
Jutalmazási rendszer|Reward system|奖励系统
Titkos bolt|Secret shop|秘密商店
Profil|Profile|个人资料
Saját profil|My profile|我的资料
Profil szerkesztése|Edit profile|编辑资料
Saját profil szerkesztése|Edit my profile|编辑我的资料
Játékosprofil|Player profile|玩家资料
Statisztikák|Statistics|统计
Üzenetek|Messages|消息
Fiókom|My account|我的账户
Bejelentkezés|Sign in|登录
Alkalmazás telepítése|Install app|安装应用
Súgó|Help|帮助
Kijelentkezés|Sign out|退出登录
Menü|Menu|菜单
Te következel|Your turn|轮到你了
A gép gondolkodik…|Computer thinking…|电脑思考中…
Tipp keresése…|Finding a hint…|正在寻找提示…
Világos következik|White to move|白方走棋
Sötét következik|Black to move|黑方走棋
Világos|White|白方
Sötét|Black|黑方
Sakk!|Check!|将军！
Sakk-matt!|Checkmate!|将死！
Te|You|你
Számítógép|Computer|电脑
Ellenfél|Opponent|对手
Lépések|Moves|走棋记录
Még nincs lépés|No moves yet|暂无走棋记录
Előző állás|Previous position|上一局面
Következő állás|Next position|下一局面
Aktuális állás|Current position|当前局面
Sakkóra|Chess clock|棋钟
Táblanézet|Board view|棋盘视图
Tábla megfordítása|Flip board|翻转棋盘
Nézőpont|View angle|视角
Teljes képernyő|Full screen|全屏
Kilépés a teljes képernyőről|Exit full screen|退出全屏
3D nézet|3D view|3D 视图
Dőlésszög|Tilt|倾斜
Forgatás|Rotation|旋转
Alaphelyzet|Reset|重置
Vissza|Back|返回
Tipp|Hint|提示
Visszavágó|Rematch|再来一局
Új játék|New game|新对局
Döntetlen ajánlása|Offer draw|提和
Döntetlen|Draw|和棋
Feladás|Resign|认输
Feladod a partit?|Resign this game?|确定认输吗？
Mégse|Cancel|取消
Bezárás|Close|关闭
Játékmód|Game mode|游戏模式
Gép ellen|Play computer|人机对战
Két játékos egy eszközön|Two players on one device|同设备双人对战
Online játék|Online game|在线对战
Online privát játék|Private online game|私人对局
Gyors játék|Quick game|快速匹配
Online játékosok|Online players|在线玩家
Szoba létrehozása|Create room|创建房间
Szobakód|Room code|房间码
Csatlakozás kóddal|Join with code|输入房间码加入
vagy|or|或
Nehézségi szint|Difficulty|难度
Nehézség|Difficulty|难度
Kezdő|Beginner|初级
Középhaladó|Intermediate|中级
Haladó|Advanced|高级
Mester|Master|大师
A te színed|Your side|你的颜色
Az első játékos színe|First player's side|玩家一的颜色
Véletlenszerű|Random|随机
Gondolkodási idő|Time control|时限
Időkorlát nélkül|Unlimited|不限时
Játék indítása|Start game|开始游戏
Parti indítása|Start game|开始对局
Az új játék indításával a mostani játszma véget ér.|Starting a new game ends the current one.|开始新对局将结束当前对局。
Győzelem|Wins|胜局
Vereség|Losses|负局
győzelem|wins|胜
vereség|losses|负
Élő|Rating|等级分
Játékosnév|Player name|玩家名称
Írd be a beceneved|Enter your nickname|输入昵称
Profilkép|Profile picture|头像
Saját kép kiválasztása|Choose photo|选择图片
Mentés|Save|保存
Második játékos|Second player|第二位玩家
Beállítások|Settings|设置
Hang kikapcsolása|Mute|静音
Hang bekapcsolása|Unmute|开启声音
Háttér|Background|背景
Tábla színe|Board color|棋盘颜色
Lépéshang|Move sound|走棋音效
Próba|Test|试听
Lépéshang bekapcsolva|Move sounds|走棋音效
Mezők jelölése|Coordinates|棋盘坐标
Lehetséges lépések|Legal moves|合法走法
Lépésanimációk|Move animations|走棋动画
Mattanimáció|Checkmate animation|将死动画
Bábukészletek|Piece sets|棋子套装
Mindig a legújabb készlet|Always use newest set|总是使用最新套装
Kezdőkészlet|Starter set|初始套装
E-mail-cím|Email address|电子邮箱
Kód küldése|Send code|发送验证码
Küldünk egy hatjegyű belépési kódot. Első belépéskor automatikusan létrejön a fiókod.|We will email a six-digit code. Your first sign-in creates your account.|我们会发送六位验证码，首次登录时自动创建账户。
Az ellenfeled nem látja az e-mail-címedet.|Your opponent cannot see your email address.|对手看不到你的电子邮箱。
Belépés e-mailes kóddal|Sign in with email code|使用邮箱验证码登录
Belépési kód|Sign-in code|登录验证码
Belépés|Sign in|登录
Játék vendégként|Play as guest|游客模式
SakkAréna telepítése|Install SakkAréna|安装 SakkAréna
Szeretnéd egy koppintással elindítani a játékot a főképernyőről?|Launch the game from your home screen with one tap?|想从主屏幕一键启动游戏吗？
Telepítés|Install|安装
Később|Later|稍后
Ne mutasd többé|Don't show again|不再显示
Vendég|Guest|游客
Arénaérmék|Arena coins|竞技场金币
Egyenleg|Balance|余额
Vásárlás|Buy|购买
Elkelt|Sold out|已售罄
Saját készlet|Owned|已拥有
Már megvan|Owned|已拥有
Ládacsomagok|Chest bundles|宝箱礼包
Napi láda|Daily chest|每日宝箱
Napi kihívások|Daily challenges|每日挑战
Ritkasági sorrend|Rarity guide|稀有度说明
Vízszintes|Horizontal|横向
Rácsnézet|Grid|网格
Gyakori|Common|普通
Nem mindennapi|Uncommon|少见
Ritka|Rare|稀有
Epikus|Epic|史诗
Legendás|Legendary|传说
Mitikus|Mythic|神话
Exotikus|Exotic|奇珍
Kozmikus|Cosmic|宇宙
Mennyei|Celestial|天界
Túlvilági|Otherworldly|异界
Végtelen|Infinite|无限
Isteni|Divine|神圣
Megismételhetetlen|One of a kind|独一无二
Győzelmenként 10 érme, minden ötödikért egy láda is jár. A gép elleni és az online győzelmek számítanak.|Earn 10 coins per win and a chest every fifth win. Computer and online wins count.|每胜一局获得10枚金币，每胜五局再得一个宝箱。人机和在线对战均计入。
Havi győzelmek|Wins this month|本月胜局
Összes bábukészlet|All piece sets|全部棋子套装
Saját készletek|My sets|我的套装
Keresés a készletek között|Search piece sets|搜索棋子套装
Exkluzív|Exclusive|专属
Karácsonyi láda|Christmas chest|圣诞宝箱
Exotikus láda|Exotic chest|奇珍宝箱
Különleges jutalom|Special reward|特殊奖励
Nincs találat|No results|没有结果
Összegyűjtve|Collected|已积累
Nyitás|Opens|开放日期
Átvétel|Claim|领取
láda|chests|宝箱
A korábbi hónapok jutalmait később is átveheted.|You can still claim rewards from previous months.|往月奖励可随时领取。
Egyedi bábukészletek|One-of-a-kind sets|独一无二的棋子
Betöltés…|Loading…|加载中…
Újra|Retry|重试
A művelet nem sikerült. Ellenőrizd a készletet és az egyenlegedet.|Action failed. Check stock and balance.|操作失败。请检查库存和余额。
Új sorsolás|Shuffle again|重新随机
Folytatás|Continue|继续
Válassz főellenséget! Világossal játszol, időkorlát nélkül.|Choose a boss. Play White with no time limit.|选择首领。你执白，不限时。
Mindkét oldal ugyanabban a kisorsolt sorrendben kezd. Világossal játszol a gép ellen, időkorlát nélkül.|Both sides start in the same random order. Play White against the computer without a clock.|双方使用相同的随机排列。你执白对战电脑，不限时。
Sáncoláshoz koppints a királyra, majd a saját bástyádra. A király a g vagy a c oszlopra kerül.|To castle, tap your king and then your rook. The king moves to the g or c file.|王车易位时，先点王，再点己方的车。王将移至g列或c列。`.split('\n').map(line => {
  const [hu,en,zh] = line.split('|')
  return [hu,{en,zh}]
}))

let lang = 'hu', key, account
const choices = {hu:'Magyar', en:'English', zh:'中文'}
const flags = {
  hu:'<path fill="#ce2939" d="M0 0h36v8H0z"/><path fill="#fff" d="M0 8h36v8H0z"/><path fill="#477050" d="M0 16h36v8H0z"/>',
  en:'<rect width="36" height="24" fill="#012169"/><path d="M0 0l36 24M36 0L0 24" stroke="white" stroke-width="5"/><path d="M0 0l36 24M36 0L0 24" stroke="#cf142b" stroke-width="2"/><path d="M0 12h36M18 0v24" stroke="white" stroke-width="8"/><path d="M0 12h36M18 0v24" stroke="#cf142b" stroke-width="4"/>',
  zh:'<rect width="36" height="24" fill="#de2910"/><g fill="#ffde00">'+[[6,6,1],[12,2,.34],[14.5,4.7,.34],[14.5,8,.34],[12,10.5,.34]].map(([x,y,k])=>`<path transform="translate(${x} ${y}) scale(${k})" d="M0 -4l.9 2.8h3L1.5 .5l.9 2.8L0 1.6l-2.4 1.7.9-2.8-2.4-1.7h3z"/>`).join('')+'</g>',
}
export function tr(text) {
  if (lang === 'hu') return text
  const exact = words.get(text)?.[lang]
  if (exact) return exact
  if (text.startsWith('Sakk! ')) return tr('Sakk!')+' '+tr(text.slice(6))
  const next = text.match(/^(.+) · még (\d+) győzelem$/)
  if (next) return tr(next[1]) + (lang === 'en' ? ' · '+next[2]+' more wins' : ' · 还需获胜 '+next[2]+' 次')
  if (text.includes(' · ')) return text.split(' · ').map(tr).join(' · ')
  const minutes = text.match(/^(\d+) perc \/ játékos$/)
  if (minutes) return minutes[1] + (lang === 'en' ? ' min / player' : ' 分钟 / 人')
  return text.replace(/^(\+?\d+) (győzelem|vereség|láda)$/, (_,n,w)=>n+' '+tr(w))
}

// Keep the original label so changing language does not restart a live game.
const originals = new WeakMap()
function translate(node) {
  if (!node.isConnected) return
  if (node.nodeType === 3) {
    if (node.parentElement?.closest('script,style,textarea,[translate=no],.rankedName,.player h2:not([data-default])')) return
    const saved = originals.get(node)
    const source = saved?.output === node.data ? saved.source : node.data
    const output = source.replace(/\S[\s\S]*\S|\S/,s=>tr(s))
    if (output !== source) originals.set(node,{source,output})
    else originals.delete(node)
    if (output !== node.data) node.data=output
  } else if (node.nodeType === 1) {
    for (const attr of ['aria-label','title','placeholder']) {
      const field=node.getAttributeNode(attr)
      if (!field) continue
      const saved=originals.get(field)
      const source=saved?.output===field.value?saved.source:field.value
      const output=tr(source)
      if (output!==source) originals.set(field,{source,output})
      else originals.delete(field)
      if (output!==field.value) field.value=output
    }
    for (const child of node.childNodes) translate(child)
  }
}
export function setupLanguage(storageKey, user) {
  key=storageKey
  account=user
  try { lang=user?.rewards?.language || localStorage.getItem(key) || 'hu' } catch {}
  if (!Object.hasOwn(choices,lang)) lang='hu'
  document.documentElement.lang=lang
  translate(document.body)
  new MutationObserver(records=>{
    if (lang==='hu') return
    for (const r of records) {
      if (r.type==='childList') for (const node of r.addedNodes) translate(node)
      else translate(r.target)
    }
  }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','title','placeholder']})
}

export function languageButtons() {
  const root=document.createElement('div')
  root.className='languageOptions'
  for (const [code,label] of Object.entries(choices)) {
    const button=document.createElement('button')
    button.type='button'
    button.lang=code
    button.setAttribute('aria-pressed',code===lang)
    button.innerHTML='<svg aria-hidden="true" viewBox="0 0 36 24">'+flags[code]+'</svg>'+label
    button.onclick=async()=>{
      if (lang===code) return
      root.querySelectorAll('button').forEach(b=>b.disabled=true)
      try {
        if (account) {
          await clubCall('vault',{op:'language',language:code})
          account.rewards.language=code
        }
        try { localStorage.setItem(key,code) } catch {}
        lang=code
        document.documentElement.lang=lang
        translate(document.body)
        root.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.lang===code))
      } catch { alert(tr('A nyelvet nem sikerült menteni.')) }
      finally { root.querySelectorAll('button').forEach(b=>b.disabled=false) }
    }
    root.append(button)
  }
  return root
}
export function languagePanel(modal) {
  modal('Nyelv','<section id="chooseLanguage"></section>')
  document.getElementById('chooseLanguage').append(languageButtons())
}
