// Owner: UI. Everything the player sees and hears. Reads game state, never changes it.
// The functions on window.View, and the ids / data attributes they produce, are the contract
// with js/game.js: see CONTRACT.md before renaming any of them.
// Theme: a wind-chime shop. Shelves are cords hanging from a rod, pieces are bells (painted sprites in
// assets/img/chime). A finished cord is packed into a gift box that flies to its order card.
window.View = (() => {
  const $ = id => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const IMG = 'assets/img/chime/';

  // Index = piece kind in the game (the contract still calls the list TEAS).
  // n: English name (kept for a later English version), z: Chinese name, c: colour for UI tints.
  // Every kind also has its own shape and material, so colour-blind players can tell them apart.
  const TEAS = [
    {n:'Bronze bell',z:'红铜钟',c:'#c8392b',t:'铜钟是最古老的乐器之一。古人敲钟报时、祭祀，“晨钟暮鼓”说的就是一天的开始和结束。'},
    {n:'Jade bell',z:'青玉铃',c:'#5ea34a',t:'古人爱玉，说君子要“比德于玉”。玉片相碰，声音清亮温润，就像人的好品格。'},
    {n:'Copper bell',z:'荷边铃',c:'#e48a24',t:'铃口卷成荷叶边的样子。夏天风过荷塘，叶子翻动，好像也在轻轻摇铃。'},
    {n:'Brass jingle',z:'黄铜铃',c:'#ecc94b',t:'黄铜是铜和锌的合金，颜色像金子，又不容易生锈。旧时货郎挑着担子摇铜铃，孩子们一听就跑出来了。'},
    {n:'Plum porcelain',z:'梅瓷铃',c:'#e5679a',t:'白瓷上画一枝红梅。梅花迎着冬雪开放，古人把它和松、竹并称“岁寒三友”。'},
    {n:'Glass bell',z:'琉璃铃',c:'#3b6fd9',t:'琉璃是古代的彩色玻璃，迎着光像一汪蓝水。宫殿的瓦、佛塔的砖，都爱用琉璃。'},
    {n:'Wisteria bowl',z:'紫藤铃',c:'#8b59c9',t:'紫藤春天开花，一串串垂下来，像挂满一架的风铃。李白写过“紫藤挂云木，花蔓宜阳春”。'},
    {n:'Carved wood',z:'雕木铃',c:'#6b432c',t:'木雕是中国的老手艺，东阳木雕、徽州木雕都很有名。木铃声音低低的，像屋檐下的悄悄话。'},
    // chapter 2-6 add two kinds each (CHAPTERS in js/levels.js); each again has its own shape and colour
    {n:'Bamboo chime',z:'竹节铃',c:'#a8c23a',t:'竹子一节一节往上长，人们用“节节高”祝福步步高升。竹管相碰，声音清脆，是最常见的风铃。'},
    {n:'Blue-white porcelain',z:'青花铃',c:'#3d5fb8',t:'青花瓷用钴料在白瓷上画画，元代景德镇烧得最出名。蓝白两色，干净又雅致。'},
    {n:'Lotus leaf',z:'荷叶铃',c:'#3aa58c',t:'荷叶又大又圆，雨点落上去会滚成水珠。周敦颐说莲“出淤泥而不染”。'},
    {n:'Seashell',z:'贝壳铃',c:'#f2907a',t:'很久以前贝壳被当作钱用，所以“财”“贵”“买”这些字里都有“贝”。海边人把贝壳串起来，风一吹就沙沙响。'},
    {n:'Golden lotus',z:'金莲铃',c:'#e0a82e',t:'莲花在佛教里代表清净。金色的莲花，常出现在寺庙和宫殿的装饰里。'},
    {n:'Black jade',z:'墨玉铃',c:'#2a2730',t:'墨玉颜色深黑，打磨后会透出温润的光。新疆和田出产的墨玉最有名。'},
    {n:'Silver snow',z:'银雪铃',c:'#c9d0d8',t:'银白的铃铛像落了一层雪。“瑞雪兆丰年”，冬天下一场好雪，预示来年好收成。'},
    {n:'Celadon',z:'天青铃',c:'#9fd4d6',t:'相传后周世宗要求瓷器烧成“雨过天青云破处”的颜色。后来汝窑的天青釉，最像这片雨后的天。'},
    {n:'Lantern',z:'灯笼铃',c:'#e0507a',t:'正月十五元宵节，家家挂灯笼、猜灯谜。红灯笼也代表团圆和喜庆。'},
    {n:'Starry night',z:'星夜铃',c:'#26357a',t:'古人把满天星星分成三垣二十八宿，靠看星星来定季节、认方向。'},
    // 18-67: drawn from ancient texts and relics; s = where it comes from (shown in the album)
    // 18-27 礼乐
    {n:'Chime-set bell',z:'编钟铃',c:'#4f8a6e',s:'战国·曾侯乙墓编钟',t:'1978年湖北随州出土的曾侯乙编钟一共65件，至今还能演奏乐曲。每个钟敲正面和侧面，能发出两个不同的音。'},
    {n:'Wooden-tongue bell',z:'木铎铃',c:'#8a5a32',s:'《论语·八佾》：天将以夫子为木铎',t:'木铎是铜做的铃、木做的铃舌。古时官员摇着它上街宣布政令；《论语》里有人说，上天要让孔子做天下的木铎。'},
    {n:'Golden duo',z:'金铎铃',c:'#e2b23a',s:'《周礼》：以金铎通鼓',t:'金铎用铜做铃舌，声音响亮。古代行军时摇金铎指挥队伍，配合鼓声前进。'},
    {n:'Phoenix carriage bell',z:'和鸾铃',c:'#b8c2cc',s:'《诗经·蓼萧》：和鸾雍雍',t:'“和”和“鸾”都是挂在马车上的铜铃。车一走，铃声叮当相应，诗里就用“和鸾雍雍”来形容它的和谐。'},
    {n:'Tiger chunyu',z:'虎钮铃',c:'#3e4a3a',s:'《国语》：战以錞于、丁宁',t:'錞于是古代军中的打击乐器，顶上常铸一只小老虎当提钮。打仗时敲錞于、丁宁，用来提醒士兵。'},
    {n:'Bo bell',z:'蟠龙钟',c:'#5a4630',s:'春秋·秦公镈（镈钟）',t:'1978年陕西宝鸡出土的秦公镈，两侧盘着九条飞龙。镈是单个的大钟，在乐队里负责打节拍。'},
    {n:'Xia bronze bell',z:'夏铜铃',c:'#b5653a',s:'夏·二里头遗址铜铃',t:'河南偃师二里头遗址出土的铜铃距今三千多年，是中国最早的铜乐器之一，铃里挂着玉做的铃舌。'},
    {n:'Rattle drum',z:'鼗鼓铃',c:'#d2452f',s:'《周礼》：小师掌教鼓鼗',t:'鼗就是拨浪鼓，两边系着小珠子，一转就咚咚响。早在周代，宫廷乐师就要学打鼗。'},
    {n:'Jade chime stone',z:'玉磬铃',c:'#9cc9a0',s:'《诗经》：依我磬声',t:'磬是用石头或玉做的打击乐器，挂在架上敲。《诗经》写祭祀时，大家“依我磬声”，跟着磬声唱和。'},
    {n:'Yellow bell',z:'黄钟铃',c:'#f08a2a',s:'《周礼》：乃奏黄钟，歌大吕',t:'黄钟是古代十二律的第一律，就像音乐里的“标准音”。周代祭天，要奏黄钟、唱大吕。'},
    // 28-37 宫苑
    {n:'Wind-telling jade',z:'占风铎',c:'#cfe3d6',s:'《开元天宝遗事》：占风铎',t:'唐代岐王在竹林里挂满碎玉片，夜里听到玉片相碰，就知道起风了，叫作“占风铎”。这就是风铃的老祖宗。'},
    {n:'Flower guard',z:'护花铃',c:'#f2b8c6',s:'《开元天宝遗事》：花梢缀金铃',t:'唐代宁王爱花，春天用红丝绳串上金铃挂在花枝上。鸟儿飞来，就拉响铃铛把它们吓走，免得啄坏了花。'},
    {n:'Iron horse',z:'铁马铃',c:'#4b5560',s:'檐角风铃古称「铁马」',t:'古人在屋檐和塔角挂铁片、铜铃，风一吹叮叮当当，像战马身上的铃响，所以叫“铁马”，也叫“檐马”。'},
    {n:'Palace lantern',z:'宫灯铃',c:'#b8322a',s:'明清宫廷六角宫灯',t:'宫灯起源于宫廷，多是六角或八角，木框里镶着绢或玻璃，画着山水花鸟，下面垂着流苏。'},
    {n:'Ruyi',z:'如意铃',c:'#7fb8a4',s:'如意，取称心如意之意',t:'如意本来是挠痒痒的小工具，后来变成吉祥物，头部做成云朵或灵芝的样子，寓意“称心如意”。'},
    {n:'Round fan',z:'团扇铃',c:'#f3e3c3',s:'班婕妤《怨歌行》：团团似明月',t:'团扇圆圆的像一轮明月，古人也叫它“合欢扇”。夏天手持团扇，扇面上常绣着花鸟。'},
    {n:'Buyao hairpin',z:'步摇铃',c:'#e8b84a',s:'《长恨歌》：云鬓花颜金步摇',t:'步摇是古代女子插在发髻上的首饰，上面挂着珠玉，走一步就摇一摇，所以叫“步摇”。'},
    {n:'Scent pouch',z:'香囊铃',c:'#7a4fc0',s:'《孔雀东南飞》：四角垂香囊',t:'香囊里装着香料，可以挂在帐子上、系在腰间。端午节佩香囊的风俗，一直流传到今天。'},
    {n:'Jade pendant',z:'环佩铃',c:'#e9efe0',s:'杜甫：环佩空归夜月魂',t:'古人腰间挂一串玉佩，走路时玉片相碰，叮叮作响。君子走路不急不慢，让佩玉的声音和谐好听。'},
    {n:'Incense ball',z:'香球铃',c:'#d9a441',s:'唐·法门寺鎏金银香囊',t:'陕西法门寺地宫出土的唐代银香囊，里面有个小香盂，不管球怎么滚，香灰都不会撒出来。'},
    // 38-47 寺塔
    {n:'Pagoda duo',z:'宝铎铃',c:'#4ea596',s:'《洛阳伽蓝记》：宝铎和鸣',t:'北魏洛阳永宁寺有一座九层高塔，挂满了铜铃。夜里风大时铃声相和，十几里外都能听见。'},
    {n:'Stupa',z:'浮屠铃',c:'#c98a5a',s:'塔，古称浮屠',t:'“浮屠”是梵语的音译，指佛塔。俗话说“救人一命，胜造七级浮屠”。'},
    {n:'Midnight bell',z:'夜半钟',c:'#2f5d50',s:'张继：夜半钟声到客船',t:'唐代诗人张继夜泊苏州枫桥，听见寒山寺传来的钟声，写下了《枫桥夜泊》。'},
    {n:'Wooden fish',z:'木鱼铃',c:'#b0442c',s:'寺院法器木鱼',t:'木鱼是寺院里的法器。传说鱼日夜都睁着眼睛，做成鱼的样子，是提醒人要勤勉不懈。'},
    {n:'Copper bowl',z:'铜钵铃',c:'#a87a3c',s:'佛门法器铜钵',t:'铜钵用小槌轻轻一敲，会发出绵长的“嗡”声，余音久久不散。寺院里用它提示诵经的开始和结束。'},
    {n:'Bodhi leaf',z:'菩提铃',c:'#6aa84f',s:'惠能：菩提本无树',t:'菩提树的叶子是心形的，叶尖细细长长。禅宗六祖惠能写下“菩提本无树，明镜亦非台”。'},
    {n:'Sandalwood',z:'檀香铃',c:'#7a3e2a',s:'檀香，古称旃檀',t:'檀香木天生带着香气，古称“旃檀”，常用来雕佛像、做扇骨和念珠。'},
    {n:'Vajra bell',z:'金刚铃',c:'#c9a24a',s:'密宗法器金刚铃',t:'金刚铃是藏传佛教的法器，铃柄做成金刚杵的样子，常和金刚杵一起使用。'},
    {n:'Porcelain pagoda',z:'报恩铃',c:'#f4f1e6',s:'明·南京大报恩寺琉璃塔',t:'明代南京大报恩寺琉璃塔高九层，用五彩琉璃砖砌成，塔上挂着152个风铃，被欧洲人称为“瓷塔”。'},
    {n:'Cloud plate',z:'云板铃',c:'#3c3f48',s:'寺院以云板报时',t:'云板是铁或铜铸成的板，形状像一朵云。寺院和旧时的官府敲云板来报时、召集众人。'},
    // 48-57 行旅诗词
    {n:'Camel bell',z:'驼铃',c:'#c9862e',s:'丝绸之路商队驼铃',t:'丝绸之路上，骆驼商队的脖子上挂着铜铃。铃声在沙漠里传得很远，走散的人循着铃声就能找到队伍。'},
    {n:'Rain bell',z:'雨霖铃',c:'#8fa6b8',s:'《明皇杂录》：雨中闻铃',t:'安史之乱时，唐玄宗入蜀，在栈道上听见雨中铃声，思念杨贵妃，便把这声音谱成了《雨霖铃》曲。'},
    {n:'Post-horse bell',z:'驿马铃',c:'#c9b48a',s:'古驿道上的马铃',t:'古代驿站接力传递公文，驿马挂着铃铛奔跑，路上的人听见铃声就会让路。'},
    {n:'Herd-boy bell',z:'牧童铃',c:'#a8743c',s:'杜牧《清明》：牧童遥指杏花村',t:'牧童放牛时给牛挂上铃铛，牛走到哪里都听得见。“借问酒家何处有，牧童遥指杏花村”。'},
    {n:'Fishing boat',z:'渔舟铃',c:'#4f86a8',s:'王勃：渔舟唱晚',t:'王勃在《滕王阁序》里写“渔舟唱晚，响穷彭蠡之滨”：傍晚渔船归来，歌声一直传到鄱阳湖边。'},
    {n:'Willow',z:'杨柳铃',c:'#9cc95a',s:'《诗经》：杨柳依依',t:'“昔我往矣，杨柳依依”。古人送别常折一枝柳，因为“柳”和“留”读音相近。'},
    {n:'Bright moon',z:'明月铃',c:'#f5e6a8',s:'李白：床前明月光',t:'李白的《静夜思》几乎人人会背。中秋赏月、吃月饼，也是为了团圆。'},
    {n:'Chrysanthemum',z:'东篱铃',c:'#f2c230',s:'陶渊明：采菊东篱下',t:'陶渊明辞官回乡种菊，写下“采菊东篱下，悠然见南山”，菊花从此成了隐士之花。'},
    {n:'Red bean',z:'红豆铃',c:'#c8102e',s:'王维：红豆生南国',t:'王维写“红豆生南国”。红豆又叫相思子，古人用它来寄托思念。'},
    {n:'Blue bird',z:'青鸟铃',c:'#7aa8d0',s:'李商隐：青鸟殷勤为探看',t:'传说青鸟是西王母的信使。后来人们就用“青鸟”比喻传信的使者。'},
    // 58-67 名窑名器
    {n:'Sanxingdui bell',z:'三星铃',c:'#b08d3a',s:'三星堆遗址出土铜铃',t:'四川广汉三星堆遗址出土了许多铜铃，还有大面具和青铜神树，造型神秘奇特，距今三千多年。'},
    {n:'Sancai',z:'三彩铃',c:'#d89a3a',s:'唐三彩',t:'唐三彩是唐代的彩色釉陶，黄、绿、白三色最常见，烧的马和骆驼最出名。'},
    {n:'Jun red',z:'钧红铃',c:'#9b2d5a',s:'俗语：入窑一色，出窑万彩',t:'钧瓷在窑里，釉色会自己流动变化，开窑前谁也不知道会烧成什么样，所以说“入窑一色，出窑万彩”。'},
    {n:'Secret colour',z:'秘色铃',c:'#8fa36a',s:'陆龟蒙《秘色越器》：夺得千峰翠色来',t:'秘色瓷是越窑青瓷里的珍品，陆龟蒙夸它“夺得千峰翠色来”。1987年法门寺地宫出土了实物。'},
    {n:'Hare\'s fur',z:'兔毫铃',c:'#3a2a20',s:'《大观茶论》：玉毫条达',t:'建窑黑釉盏上有细细的银色条纹，像兔子的毫毛。宋人点茶、斗茶，最爱用它。'},
    {n:'Cloisonne',z:'珐琅铃',c:'#2aa3b8',s:'明·景泰蓝掐丝珐琅',t:'掐丝珐琅是用铜丝在铜胎上掐出花纹，再填彩釉烧成。明代景泰年间的蓝色最出名，所以叫“景泰蓝”。'},
    {n:'Carved lacquer',z:'剔红铃',c:'#b0302a',s:'明清剔红雕漆',t:'剔红要在器物上刷几十甚至上百层红漆，干透后再雕出花纹，一件要做很久很久。'},
    {n:'Gold inlay',z:'错金铃',c:'#4a6a5a',s:'战国错金银铜器',t:'“错”是镶嵌的意思。工匠在青铜器上刻出细槽，把金丝、银丝嵌进去再磨平，纹样闪闪发亮。'},
    {n:'Jade cong',z:'玉琮铃',c:'#c8c98a',s:'良渚文化玉琮',t:'玉琮外方内圆，是良渚文化的重要玉器，距今约五千年，可能用来祭祀天地。'},
    {n:'Lotus crane',z:'莲鹤铃',c:'#5f7f62',s:'春秋·莲鹤方壶',t:'1923年河南新郑出土的莲鹤方壶，盖顶是盛开的双层莲瓣，中间站着一只展翅欲飞的仙鹤。'}
  ];
  // one retry if a sprite fails to load (seen once on a busy local server)
  // the gold bell (金铃, Logic.GOLD) is not a bell kind: it has its own picture and name
  const isGold = c => typeof Logic !== 'undefined' && c === Logic.GOLD;
  const bellImg = (c, h) => `<img src="${IMG}bell-${h ? 'cover' : isGold(c) ? 'gold' : c}.webp" alt="" draggable="false" onerror="this.onerror=null;this.src+='?r'">`;
  const nm = c => isGold(c) ? '金铃' : TEAS[c] ? TEAS[c].z : '风铃';

  /* ---------- text ---------- */
  // Bridge: game.js and levels.js still pass English text. Known strings are shown in Chinese here
  // until those files carry Chinese (or keys) themselves; unknown text passes through unchanged.
  const ZH = {
    'one more undo': '多一次撤销',
    'a hint': '一次提示',
    'an extra shelf': '一根空挂绳',
    'Extra shelf added': '加了一根空挂绳',
    'No way out from here. Try Undo or an extra shelf.': '这样走不通了，试试撤销或加一根挂绳。',
    'Tap a shelf to pick up its top cups, then tap another shelf to put them there. Fill each shelf with one kind of tea.': '点一根挂绳，取下最下面的风铃；再点另一根挂绳挂上去。每根绳只挂一种风铃。',
    'Cups can only go on an empty shelf or on top of the same tea.': '风铃只能挂到空绳上，或挂在同一种风铃下面。',
    'A full shelf of one tea is served and locks in place.': '一根绳挂满 4 个同样的风铃，就会装进礼盒送给预定的客人。',
    'Stuck? Undo is free three times per level.': '卡住了？每关可以免费撤销三次。',
    'New: covered cups. You only see the tea once a cup reaches the top.': '新玩法：包着布的风铃。挂到最下面，布才会揭开。',
    'Keep one shelf empty as long as you can.': '尽量一直留一根空挂绳。',
    'Last order of the day.': '今天的最后一单。',
    'A new day of orders. Same rules, busier counter.': '新的一天开张了。规则不变，预定更多。',
    'Only one spare shelf today. Plan before you pour.': '今天只有一根空挂绳，先想好再动手。',
    'Halfway through the busy season.': '旺季已经过半。',
    'One spare shelf and covered cups: look before you lift.': '只有一根空挂绳，还有包着布的风铃：看清再取。',
    'Last order of the season.': '这一季的最后一单。',
    'No ad available right now. This one is on the house.': '暂时没有可播放的视频，这次本店送你。',
    'No ad available right now. Try again later.': '暂时没有可播放的视频，请稍后再试。',
    'Sharing is not available in this browser.': '这个浏览器不支持分享。'
  };
  const tr = s => (s && ZH[s]) || s || '';

  /* ---------- small art ---------- */
  const STAR = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4l5.9 12.5 13.6 1.7-10 9.4 2.6 13.5L24 34.4l-12.1 6.7 2.6-13.5-10-9.4 13.6-1.7z"/></svg>';
  const COIN = '<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><use href="#coin"/></svg>';
  const XICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const MAPICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5z"/><path d="M5 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2"/><path d="M8 15c2-4 4 0 6-4" stroke-dasharray="2 2.5"/></svg>';
  const ADICON = '<svg viewBox="0 0 10 10" aria-label="看视频"><path d="M2 1l7 4-7 4z" fill="currentColor"/></svg>';
  const SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.8 7.4-4.3M8.3 13.2l7.4 4.3"/></svg>';
  const LOCK = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="7" width="10" height="8" rx="2"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  const BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7M9 11.5h5"/></svg>';
  const CHN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
  const PETALS = ['#c9a0ec', '#b083de', '#e86a4a', '#f08a5a', '#f3b6cf'];

  /* ---------- haptics ---------- */
  // Uses the platform layer when it offers vibration (WeChat / Douyin), else the web API.
  function buzz(kind, ms) {
    try {
      if (window.Platform && typeof Platform.vibrate === 'function') Platform.vibrate(kind);
      else if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms);
    } catch (e) {}
  }

  /* ---------- sound: a tiny WebAudio synth; every bell kind has its own voice ---------- */
  let ac = null, master = null, muted = false;
  function wake() {
    if (!ac && !muted) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        // a gentle limiter so a whole chord of bells never clips
        const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
        master = ac.createGain(); master.gain.value = .9; master.connect(comp); comp.connect(ac.destination);
      } catch (e) { ac = null; }
    }
    // iOS Safari leaves the context 'interrupted' (not 'suspended') after a call, a lock or an app switch
    if (ac && ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ac) wake(); });
  // f = Hz, d = seconds, parts = [[ratio, gain], ...] partials, when = delay in seconds, atk = attack
  function tone(f, d, vol = .2, parts = [[1, 1]], type = 'sine', when = 0, atk = .008) {
    if (!ac || muted) return;
    const t = ac.currentTime + when, out = ac.createGain();
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol, t + atk); out.gain.exponentialRampToValueAtTime(.0008, t + d);
    out.connect(master);
    parts.forEach(([r, g]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f * r, t);
      og.gain.value = g; o.connect(og); og.connect(out); o.start(t); o.stop(t + d + .05); });
  }
  // A short burst of filtered noise (wood knock, jingle rattle, cloth). f = band centre in Hz.
  function noise(d, vol, when = 0, f = 2000) {
    if (!ac || muted) return;
    const t = ac.currentTime + when, n = Math.ceil(ac.sampleRate * d), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.2; g.gain.value = vol;
    src.connect(bp); bp.connect(g); g.connect(master); src.start(t);
  }
  // Each kind owns one note of a pentatonic scale, so any mix of bells still sounds in tune.
  const PENTA = [523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5,
    392, 1174.7, 440, 659.3, 1046.5, 261.6, 1568, 587.3, 784, 1318.5,   // 8-17: same scale, low and high octaves
    392, 293.7, 659.3, 880, 261.6, 329.6, 587.3, 440, 784, 523.3, 1046.5, 1174.7, 392, 523.3, 659.3, 587.3, 1318.5, 440, 880, 784, 523.3, 659.3, 196, 392, 293.7, 587.3, 329.6, 880, 1046.5, 440, 329.6, 784, 659.3, 440, 523.3, 1174.7, 1046.5, 587.3, 1318.5, 880, 293.7, 659.3, 523.3, 784, 392, 1046.5, 587.3, 440, 880, 329.6];   // 18-67
  const BELL = [[1, 1], [2.4, .32], [3.9, .12], [5.6, .05]];
  // 0 bronze temple bell, 1 jade, 2 copper, 3 brass jingle, 4 porcelain, 5 glass, 6 singing bowl, 7 wood.
  const VOICE = [
    (f, w, v) => tone(f / 2, 4.2, .12 * v, [[1, 1], [2, .5], [2.4, .35], [3, .2], [4.2, .12], [5.4, .06]], 'sine', w),
    (f, w, v) => { tone(f, 2.2, .1 * v, [[1, 1], [2, .12], [3.01, .07]], 'sine', w); tone(f * 4, .09, .02 * v, [[1, 1]], 'sine', w); },
    (f, w, v) => tone(f, 2.6, .085 * v, BELL, 'sine', w),
    (f, w, v) => { for (let n = 0; n < 3; n++) tone(f * 2 * (1 + n * .004), .5, .05 * v * (1 - n * .25), [[1, 1], [1.48, .45], [2.7, .25]], 'sine', w + n * .06); noise(.14, .04 * v, w, 6500); },
    (f, w, v) => tone(f * 2, 1.1, .075 * v, [[1, 1], [2.76, .45], [5.4, .2]], 'sine', w),
    (f, w, v) => tone(f * 2, 3.2, .065 * v, [[1, 1], [1.004, .9], [3.98, .12]], 'sine', w),
    (f, w, v) => tone(f / 2, 5, .11 * v, [[1, 1], [1.003, .7], [2.71, .25], [5.1, .06]], 'sine', w, .07),
    (f, w, v) => { tone(f / 2, .4, .15 * v, [[1, 1], [2.3, .35], [3.9, .1]], 'triangle', w); noise(.05, .06 * v, w, 1800); },
    // 8 bamboo: a hollow knock
    (f, w, v) => { tone(f, .55, .13 * v, [[1, 1], [2.2, .3], [3.6, .12]], 'triangle', w); tone(f * 2.01, .25, .03 * v, [[1, 1]], 'sine', w); noise(.04, .05 * v, w, 2400); },
    // 9 blue-white porcelain: a clear clink
    (f, w, v) => { tone(f, 1.4, .08 * v, [[1, 1], [2.95, .35], [5.1, .15]], 'sine', w); tone(f * 2, .15, .02 * v, [[1, 1]], 'sine', w); },
    // 10 lotus leaf: a water drop, then a smaller one
    (f, w, v) => { tone(f, .9, .1 * v, [[1, 1], [2, .2]], 'sine', w, .02); tone(f * 1.5, .5, .05 * v, [[1, 1]], 'sine', w + .12, .02); },
    // 11 seashell: soft and airy, a little sea breath
    (f, w, v) => { tone(f, 1.6, .07 * v, [[1, 1], [1.5, .25], [3, .08]], 'sine', w, .05); noise(.5, .02 * v, w, 1200); },
    // 12 golden lotus: rich and bright
    (f, w, v) => tone(f, 3.2, .07 * v, [[1, 1], [2.01, .5], [3, .3], [4.2, .18], [5.4, .08]], 'sine', w),
    // 13 black jade: deep and smooth
    (f, w, v) => tone(f, 3.6, .14 * v, [[1, 1], [2.76, .2], [5.4, .05]], 'sine', w, .02),
    // 14 silver snow: three quick tinkles
    (f, w, v) => { [1, 1.5, 2].forEach((r, n) => tone(f * r / 2, .8, .045 * v * (1 - n * .2), [[1, 1], [3.2, .2]], 'sine', w + n * .07)); },
    // 15 celadon: round and soft
    (f, w, v) => tone(f, 2, .09 * v, [[1, 1], [2, .25], [3, .08]], 'sine', w, .03),
    // 16 lantern: a paper tap and a warm ring
    (f, w, v) => { noise(.06, .05 * v, w, 1600); tone(f, 1.2, .08 * v, [[1, 1], [2.4, .25]], 'triangle', w); },
    // 17 starry night: a long shimmer
    (f, w, v) => { tone(f, 4, .05 * v, [[1, 1], [1.006, .8], [2.98, .15]], 'sine', w, .04); tone(f * 2, 2, .015 * v, [[1, 1]], 'sine', w + .15); }
  ];
  // 18-67 share a few timbre families (bronze, wood, jade...), each on its own note.
  const VF = {
    bronze: VOICE[0], jade: VOICE[1], plain: VOICE[2], jingle: VOICE[3], porcelain: VOICE[9], glass: VOICE[5],
    bowl: VOICE[6], wood: VOICE[8], gold: VOICE[12], chimes: VOICE[14], paper: VOICE[16],
    stone: (f, w, v) => tone(f, 1.6, .1 * v, [[1, 1], [2.76, .3], [5.4, .1]], 'sine', w),
    iron: (f, w, v) => { tone(f / 2, 2.4, .1 * v, [[1, 1], [2.6, .4], [4.1, .18], [6.3, .07]], 'sine', w); noise(.05, .03 * v, w, 3000); },
    gong: (f, w, v) => tone(f / 2, 2.2, .1 * v, [[1, 1], [1.59, .6], [2.14, .4], [2.3, .3], [3.5, .12]], 'sine', w, .01),
    fabric: (f, w, v) => { tone(f, .9, .07 * v, [[1, 1], [2, .15]], 'sine', w, .04); noise(.12, .03 * v, w, 900); },
    drum: (f, w, v) => { tone(f / 2, .3, .14 * v, [[1, 1], [1.5, .3]], 'triangle', w); noise(.08, .06 * v, w, 500); noise(.03, .05 * v, w + .12, 3000); noise(.03, .05 * v, w + .2, 3000); }
  };
  ['bronze', 'wood', 'gold', 'jingle', 'bronze', 'bronze', 'plain', 'drum', 'stone', 'bronze', 'chimes', 'jingle', 'iron', 'paper', 'jade', 'fabric', 'chimes', 'fabric', 'jade', 'gold', 'gold', 'porcelain', 'bronze', 'wood', 'bowl', 'jade', 'wood', 'gold', 'porcelain', 'gong', 'plain', 'glass', 'jingle', 'wood', 'wood', 'jade', 'glass', 'porcelain', 'chimes', 'porcelain', 'bronze', 'porcelain', 'porcelain', 'porcelain', 'jade', 'glass', 'wood', 'gold', 'stone', 'bronze'].forEach(k => VOICE.push(VF[k]));
  const voice = (c, w = 0, v = 1, r = 1) => VOICE[c] && VOICE[c](PENTA[c] * r, w, v);
  // Harp: every cord is a string. Its note comes from its place on the board (left to right, a row a step higher),
  // on the Chinese pentatonic scale (do re mi so la), so any sequence of taps sounds in tune; the bell on it gives
  // the timbre. REG = the octave a timbre plays its note in, undone here so the cord's pitch is exact.
  [.5, 1, 1, 2, 2, 2, .5, .5, 1, 1, 1, 1, 1, 1, .5, 1, 1, 1].forEach((r, k) => { VOICE[k].reg = r; });
  VF.iron.reg = VF.gong.reg = VF.drum.reg = .5;
  const PST = [0, 2, 4, 7, 9];
  function harpF(i) {
    const sl = G && G.slots[i]; if (!sl) return PENTA[0];
    const d = 2 + (i - sl.r * G.cols) + sl.r;      // from mi (E4) up
    return 261.63 * Math.pow(2, (12 * Math.floor(d / 5) + PST[d % 5]) / 12);
  }
  function pluck(i, c, w = 0, v = 1) {
    const f = harpF(i), V = c != null && (isGold(c) ? VOICE[12] : VOICE[c]);
    if (V) V(f / (V.reg || 1), w, v);
    else tone(f, .9, .06 * v, [[1, 1], [2, .3], [3, .12]], 'triangle', w);   // an empty cord: a soft string
  }
  let shookAt = 0;
  const cloth = (w = 0) => { tone(180, .18, .08, [[1, 1], [2.2, .2]], 'triangle', w); noise(.08, .05, w, 900); };
  function setMuted(m) { muted = m; $('wave').style.display = m ? 'none' : ''; $('bSound').setAttribute('aria-label', m ? '声音：关' : '声音：开'); }
  // k: 'pick' | 'move' | 'no' | 'serve' | 'win'. Landing, serving and win sounds are timed by the animations
  // themselves (a bell rings when it arrives), so 'move', 'serve' and 'win' only add the vibration here.
  function sfx(k) {
    if (k === 'pick') {
      const x = lastS && lastS.sh[lastS.sel], o = x && x[x.length - 1];
      if (o) o.h ? cloth() : pluck(lastS.sel, o.c, 0, .5);
      buzz('light', 8);
    }
    if (k === 'move') buzz('light', 12);
    if (k === 'no') { if (performance.now() - shookAt > 120) { tone(220, .3, .05, [[1, 1], [2.1, .2]], 'triangle'); noise(.06, .03, 0, 700); } buzz('light', [15, 40, 15]); }
    if (k === 'serve') buzz('heavy', [20, 50, 30]);
  }

  /* ---------- board layout: rows of cords hanging from rods ---------- */
  const PADX = 12, GAPX = 10, PADY = 4, GAPY = 12, BOXW = 1.15, BOXH = 5.48, MAXC = 64, MINC = 22;
  // box: index of the small box (小盒子) or -1; its slot is wider (BOXB cw) than a cord's
  const BOXB = 1.54;
  function geom(n, box = -1) {
    const b = $('board'), W = b.clientWidth, H = b.clientHeight, wide = box >= 0 ? BOXB - BOXW : 0;
    let best = null;
    for (let rows = 1; rows <= 3; rows++) {
      const cols = Math.ceil(n / rows);
      const cw = Math.min((W - 2 * PADX - (cols - 1) * GAPX) / (cols * BOXW + wide), (H - 2 * PADY - (rows - 1) * GAPY) / rows / BOXH, MAXC);
      if (!best || cw > best.cw * 1.04) best = { cw, rows, cols };
    }
    const cw = Math.max(MINC, Math.floor(best.cw)), { rows, cols } = best, bh = cw * BOXH;
    const wOf = i => cw * (i === box ? BOXB : BOXW);
    const y0 = Math.max(PADY, (H - rows * bh - (rows - 1) * GAPY) / 2), slots = [];
    for (let r = 0; r * cols < n; r++) {
      const ids = []; for (let i = r * cols; i < Math.min(n, (r + 1) * cols); i++) ids.push(i);
      let x = (W - ids.reduce((t, i) => t + wOf(i), 0) - (ids.length - 1) * GAPX) / 2;
      ids.forEach(i => { slots.push({ x, y: y0 + r * (bh + GAPY), w: wOf(i), h: bh, r }); x += wOf(i) + GAPX; });
    }
    return { cw, slots, W, H, n, cols, box };
  }
  // Centre of the k-th bell on a cord (k = 0 hangs at the rod; the lowest bell is the one you can take).
  // Each place on a cord has a hook (style.css .hk, top at .40 + k * 1.16 cw); the bell's ring sits in the hook's curl.
  const HOOK0 = .40, PITCH = 1.16;
  // in the small box the bells hang on its own two hooks (assets/img/ui/box.webp), drawn at 80%
  const at = (s, k, cw, box) => ({ x: s.x + s.w / 2, y: s.y + cw * (box ? 1.64 + k * 1.31 : HOOK0 + .684 + k * PITCH) });
  const bz = (p0, p1, p2, p3, t) => { const u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; };
  // A pendulum swing between cords: dip below, glide across, rise into place, settle with a small tilt.
  function swing(a, b, cw) {
    const low = Math.max(a.y, b.y) + cw * 1.1, dx = b.x - a.x, sg = Math.sign(dx || 1), out = [];
    for (let s = 0; s <= 14; s++) {
      const t = s / 14, x = bz(a.x, a.x + dx * .15, b.x - dx * .15, b.x, t), y = bz(a.y, low, low, b.y, t);
      const tilt = -Math.sin(t * Math.PI) * sg * 14 + (t > .85 ? sg * 6 * (1 - t) / .15 : 0);
      out.push({ offset: t, transform: `translate(${x - b.x}px,${y - b.y}px) rotate(${tilt}deg)` });
    }
    return out;
  }
  const DUR = 820, STAG = 125, EASE = 'cubic-bezier(.45,0,.3,1)';

  /* ---------- board state kept by the view (DOM only; the game state stays in game.js) ---------- */
  let lastS = null, isDone = () => false, G = null;
  const els = new Map();      // cup id -> bell element
  const where = new Map();    // cup id -> {i, k} at the last render
  const shelves = [];          // cord buttons
  let flightEnd = 0;           // time the last moving bell lands
  let busyUntil = 0;           // time the last gift box reaches its order
  let timers = [];             // every pending timeout of this level, cleared on reset
  const later = (f, ms) => { const t = setTimeout(() => { timers = timers.filter(x => x !== t); f(); }, ms); timers.push(t); return t; };
  // orders: queue of kinds for this level; packed = kinds already in a box; sent = boxes that reached their card
  let queue = [], packed = new Set(), sent = new Set();
  // holding = finished cords whose order card is not among the three on show yet: they stay hanging (glowing)
  // and are packed as soon as their card slides in
  let holding = new Set();   // finished cords waiting for their order card
  const deliveries = new Map(); // kind -> {timers: [], nodes: []} while a box is being packed or flying
  const seals = new Map();      // shelf index -> paper seal element (封条) while that cord is sealed
  const threads = new Map();    // red thread number -> {path, a, b} (连环铃): the two tied bell elements
  let threadSvg = null, threadRaf = 0;

  function buildFrame(n) {
    const b = $('board');
    b.querySelectorAll('.rod').forEach(e => e.remove());
    const rows = {};
    G.slots.forEach(s => { const r = rows[s.r] || (rows[s.r] = { l: 1e9, r: -1e9, y: s.y }); r.l = Math.min(r.l, s.x); r.r = Math.max(r.r, s.x + s.w); });
    Object.values(rows).forEach(r => {
      const d = document.createElement('div'); d.className = 'rod'; d.setAttribute('aria-hidden', 'true');
      Object.assign(d.style, { left: r.l - G.cw * .25 + 'px', width: r.r - r.l + G.cw * .5 + 'px', top: r.y - G.cw * .236 + 'px' }); b.prepend(d);
    });
    while (shelves.length > n) shelves.pop().remove();
    while (shelves.length < n) {
      const e = document.createElement('button'); e.className = 'shelf'; e.dataset.i = shelves.length;
      e.innerHTML = '<i class="knot" aria-hidden="true"></i>' + Array.from({ length: Logic.CAP }, (_, k) => `<i class="hk" style="--s:${k}" aria-hidden="true"></i>`).join('') +
        '<span class="sent" aria-hidden="true"></span><span class="tag" aria-hidden="true"></span><span class="bx" aria-hidden="true"></span>' +
        '<span class="lk" aria-hidden="true"><b class="lkm"></b><img class="lkp" src="assets/img/ui/lock.webp" alt="" draggable="false"></span><span class="ha" aria-hidden="true"></span>';
      b.appendChild(e); shelves.push(e);
    }
    b.style.setProperty('--cw', G.cw + 'px');
    shelves.forEach((e, i) => { const s = G.slots[i]; Object.assign(e.style, { left: s.x + 'px', top: s.y + 'px', width: s.w + 'px', height: s.h + 'px' }); e.style.setProperty('--k', i); });
  }
  function newBell(o) {
    const e = document.createElement('div'); e.className = isGold(o.c) ? 'bell gold' : 'bell'; e.dataset.id = o.id; e.dataset.h = o.h;
    e.innerHTML = `<div class="bi">${bellImg(o.c, o.h)}</div><i class="tk" aria-hidden="true"></i>` + (isGold(o.c) ? '<b class="bd" aria-hidden="true">百搭</b>' : '');
    $('board').appendChild(e); return e;
  }
  // Visual centre of an element in board coordinates (includes any running animation).
  function centre(e, br) { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2 - br.left, y: r.top + r.height / 2 - br.top }; }
  // Reduced motion ("calm"): nothing swings, slides or falls; a bell answers with a short glow instead.
  const GLOW = [{ filter: 'none' }, { filter: 'brightness(1.3) drop-shadow(0 0 6px #ffe6a0)', offset: .35 }, { filter: 'none' }];
  const ring = (e, amp = 12) => { const i = e && e.querySelector('.bi'); if (i && reduce) { i.animate(GLOW, { duration: 650, easing: 'ease-out' }); return; } if (i) i.animate(
    [{ transform: 'rotate(0)' }, { transform: `rotate(${amp}deg)` }, { transform: `rotate(${-amp * .6}deg)` }, { transform: `rotate(${amp * .3}deg)` }, { transform: 'rotate(0)' }],
    { duration: 1100, easing: 'ease-out', composite: 'add' }); };

  // S: game state (see CONTRACT.md). opts: {tip, isDone(shelf)}.
  function render(S, opts) {
    const undoing = lastS === S && S.moves < (render.mv || 0);
    lastS = S; isDone = opts.isDone; render.mv = S.moves;
    const b = $('board'), br = b.getBoundingClientRect(), fresh = !els.size, n = S.sh.length;
    const old = new Map();
    if (!fresh) els.forEach((e, id) => old.set(id, centre(e, br)));
    const boxI = S.rules && S.rules.box >= 0 ? S.rules.box : -1;
    if (!G || G.n !== n || G.box !== boxI || fresh) { G = geom(n, boxI); buildFrame(n); }
    const nw = new Map(); S.sh.forEach((x, i) => x.forEach((o, k) => nw.set(o.id, { i, k, o })));

    // Bells that changed cord. They are all one kind, so the view may swap which element lands where:
    // the first bell to leave goes deepest, which makes the run flow across as one stream.
    const groups = {};
    if (!fresh) nw.forEach((v, id) => { const w = where.get(id); if (w && w.i !== v.i) (groups[w.i + '>' + v.i] = groups[w.i + '>' + v.i] || []).push({ id, from: w, to: v }); });
    const flying = [];
    Object.values(groups).forEach(g => {
      const leave = g.slice().sort((p, q) => q.from.k - p.from.k), land = g.slice().sort((p, q) => p.to.k - q.to.k);
      const es = leave.map(p => els.get(p.id)), ps = leave.map(p => old.get(p.id));
      land.forEach((p, k) => { els.set(p.id, es[k]); es[k].dataset.id = p.id; old.set(p.id, ps[k]); flying.push({ id: p.id, n: k, to: p.to }); });
    });
    // new level (or hot restore): build every bell
    if (fresh) nw.forEach((v, id) => els.set(id, newBell(v.o)));
    const born = [];
    if (!fresh) nw.forEach((v, id) => { if (!els.has(id)) { els.set(id, newBell(v.o)); born.push(id); } });
    // the bell a gold-bell cord took away (S.taken): it leaves in two steps (takeAway), not at once
    const tk = S.taken && !undoing && els.has(S.taken.id) && !nw.has(S.taken.id) ? S.taken : null;
    if (tk) { const te = els.get(tk.id); els.delete(tk.id); takeAway(te, tk); }
    els.forEach((e, id) => { if (!nw.has(id)) { e.remove(); els.delete(id); } });

    // kinds that are served right now; a box that was packed for a cord that is no longer served (undo) goes back
    const doneKinds = new Set(S.sh.filter(isDone).map(x => Logic.kindOf(x)));
    if (fresh) { buildQueue(S); doneKinds.forEach(c => { packed.add(c); sent.add(c); }); }
    new Set([...packed, ...deliveries.keys()]).forEach(c => { if (!doneKinds.has(c)) { cancelDelivery(c); packed.delete(c); sent.delete(c); } });
    holding.forEach(c => { if (!doneKinds.has(c)) holding.delete(c); });

    const knotted = new Set(); threads.forEach(th => { if (!th.dead) { knotted.add(th.a); knotted.add(th.b); } });
    let lift = 0;
    if (S.sel >= 0 && S.sh[S.sel] && S.sh[S.sel].length) lift = Logic.liftLen(S.sh[S.sel]);
    // a busy board (lots of bells) keeps fewer moving layers: phones' compositors flash tiles when overloaded
    const busy = S.sh.reduce((n, x) => n + x.length, 0) > 36;
    document.body.classList.toggle('calm', busy);
    // while bells are held: the cords the gold bell would finish, and the bell each would take away (收)
    const gt = S.sel >= 0 && !S.won && Logic.goldTakes ? Logic.goldTakes(S.sh, S.sel, S.rules) : [];
    const gtJ = new Set(gt.map(g => g.j)), gtId = new Set(gt.map(g => g.id));
    S.sh.forEach((x, i) => {
      const s = G.slots[i], e = shelves[i], d = isDone(x), top = x[x.length - 1], c = d ? Logic.kindOf(x) : -1;
      const only = Logic.onlyAt(S.rules, i), sl = Logic.sealLeft(S.sh, S.rules, i), bx = i === boxI;
      const lk = Logic.lockAt ? Logic.lockAt(S.sh, S.rules, i) : -1;
      e.className = ['shelf', i === S.sel ? 'sel' : '', d ? 'done' : '', d && holding.has(c) ? 'wait' : '', d && packed.has(c) && !deliveries.has(c) ? 'gone' : '',
        S.hm && (S.hm[0] === i || S.hm[1] === i) ? 'hint' : '', only >= 0 ? 'only' : '', sl ? 'sealed' : '', bx ? 'box' : '',
        lk >= 0 ? 'locked' : '', gtJ.has(i) ? 'gtake' : ''].join(' ');
      // 风铃锁: a brass lock at the foot of the cord with the bell kind that opens it; it drops off when it opens
      const lt = e.querySelector('.lk'), lm = lt.querySelector('.lkm');
      if (lk >= 0 && +lm.dataset.c !== lk) { lm.dataset.c = lk; lm.innerHTML = bellImg(lk, 0); }
      if (!fresh && S.opened && S.opened.includes(i) && lk < 0) dropLock(e, lt);
      // a hint that already picked the bells up (S.hm = [to, to]): a soft ring where the first bell will land
      const to = S.hm && S.hm[0] === i && S.hm[1] === i && S.sel >= 0 && S.sel !== i && x.length < Logic.capOf(S.rules, i);
      e.classList.toggle('to', !!to);
      if (to) { const ha = e.querySelector('.ha'), p = at(s, x.length, G.cw, bx); ha.style.left = p.x - s.x + 'px'; ha.style.top = p.y - s.y + 'px'; }
      // 专用挂钩: jade hooks and a little tag at the foot of the cord with the one bell it takes
      const tg = e.querySelector('.tag');
      if (+tg.dataset.c !== only) { tg.dataset.c = only; tg.innerHTML = only >= 0 ? bellImg(only, 0) : ''; }
      if (bx) e.setAttribute('aria-label', `小盒子，${x.length ? `${x.length} 个${!top.h ? nm(top.c) : '风铃'}` : '空的'}，最多放 ${Logic.BOX} 个同一种风铃`);
      else e.setAttribute('aria-label', (x.length ? `第 ${i + 1} 根挂绳，${x.length} 个风铃，最下面：${top.h ? '包着布的风铃' : nm(top.c)}${d ? '，已打包送出' : ''}` : `第 ${i + 1} 根挂绳，空的`) +
        (lk >= 0 ? `，锁着：先装好一串${nm(lk)}才能打开` : '') + (gtJ.has(i) ? '，挂过去就能和金铃凑成一串' : '') +
        (only >= 0 ? `，专用挂钩：只挂${TEAS[only].z}` : '') + (sl ? `，贴着封条：再装好 ${sl} 串才能揭开` : '') +
        (top && top.t ? '，最下面的被红线牵着' : ''));
      x.forEach((o, k) => {
        const el = els.get(o.id), p = at(s, k, G.cw, bx);
        el.classList.toggle('inbox', bx);
        el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; el.style.setProperty('--k', k);
        el.classList.toggle('still', busy && k < x.length - 1);
        el.classList.toggle('lift', i === S.sel && k >= x.length - lift);
        el.classList.toggle('lit', d);
        el.classList.toggle('sealed', !!sl);
        el.classList.toggle('take', gtId.has(o.id));
        // a knot stays until its thread has actually snapped (after the moving bell lands)
        if (o.t) el.classList.add('tied'); else if (!knotted.has(el)) el.classList.remove('tied');
        el.classList.toggle('gone', d && packed.has(c) && !el.classList.contains('packing'));
        if (+el.dataset.h !== o.h) {
          el.dataset.h = o.h; el.querySelector('.bi').innerHTML = bellImg(o.c, o.h);
          el.querySelector('img').animate(reduce ? [{ opacity: .2 }, { opacity: 1 }] : [{ scale: .6, opacity: .3 }, { scale: 1.12 }, { scale: 1 }], { duration: reduce ? 300 : 380, easing: 'ease-out' });
        }
      });
    });
    born.forEach(id => { const e = els.get(id); e && e.animate([{ opacity: 0, scale: .6 }, { opacity: 1, scale: 1 }], { duration: 320, easing: 'ease-out' }); });
    // bells on taken bells' cord, still shown in place for a moment: the ones below it close the gap after it leaves
    if (gt.length) S.sh.forEach(x => x.forEach(o => { const e = els.get(o.id); if (e && gtId.has(o.id)) e.setAttribute('aria-label', '会被一起收走'); }));
    where.clear(); nw.forEach((v, id) => where.set(id, { i: v.i, k: v.k }));

    // ---- motion ----
    if (reduce) {
      // calm: no flight; moved bells appear in their new place with a short fade and their own chime
      if (fresh) els.forEach(e => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: where.get(+e.dataset.id).i * 30, fill: 'backwards' }));
      const now = performance.now();
      flying.forEach(({ id, n: k, to }) => {
        const e = els.get(id); if (!e) return;
        e.getAnimations().forEach(x => x.cancel());
        e.animate([{ opacity: .15 }, { opacity: 1 }], { duration: 220, delay: k * 70, easing: 'ease-out', fill: 'backwards' });
        setTimeout(() => { ring(e); pluck(to.i, to.o.c, 0, (undoing ? .4 : .7) + to.k * .08); }, k * 70 + 120);
        flightEnd = Math.max(flightEnd, now + 240 + k * 70);
      });
    }
    else if (fresh) {
      els.forEach(e => e.animate([{ transform: 'translateY(-34px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 520, delay: (+where.get(+e.dataset.id).i) * 40 + where.get(+e.dataset.id).k * 70, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'backwards' }));
    } else {
      const now = performance.now(), fl = new Set(flying.map(f => f.id));
      flying.forEach(({ id, n: k, to }) => {
        const e = els.get(id), a = old.get(id), bb = { x: parseFloat(e.style.left), y: parseFloat(e.style.top) };
        e.getAnimations().forEach(x => x.cancel());
        clearTimeout(e._lay); e.classList.add('fly', 'lay');
        const an = e.animate(swing(a, bb, G.cw), { duration: DUR, delay: k * STAG, easing: EASE, fill: 'backwards' });
        an.onfinish = () => { e.classList.remove('fly'); e._lay = setTimeout(() => e.classList.remove('lay'), 1300); ring(e, 12); const o = to.o; pluck(to.i, o.c, 0, (undoing ? .4 : .7) + to.k * .08); };
        flightEnd = Math.max(flightEnd, now + DUR + k * STAG);
      });
      // anything else that moved (extra cord, screen change, an interrupted flight) glides to its new place
      els.forEach((e, id) => {
        if (fl.has(id) || e.classList.contains('packing')) return;
        const a = old.get(id); if (!a) return;
        const bb = { x: parseFloat(e.style.left), y: parseFloat(e.style.top) }, dx = a.x - bb.x, dy = a.y - bb.y;
        if (Math.abs(dx) + Math.abs(dy) < 2) return;
        e.getAnimations().forEach(x => x.cancel());
        const wait = tk && nw.get(id).i === tk.from ? TAKE_WAIT + 250 : 0;   // the gap closes once the taken bell has left
        e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 380, delay: wait, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' });
      });
    }

    // seals and red threads go after the flights are set up: they wait for the last bell to land (flightEnd)
    drawSeals(S, fresh);
    drawThreads(S, fresh);
    if (S.scene !== undefined) setScene(S.scene);
    $('lvl').textContent = `第 ${S.L} 关`;
    // hard level (S.hard): a small red seal on the plaque; screen readers hear it with the level
    $('hseal').hidden = !S.hard; $('lvl').setAttribute('aria-label', `第 ${S.L} 关${S.hard ? '，难关' : ''}`);
    $('mv').textContent = `${S.moves} 步`;
    $('sLv').textContent = S.moves || S.L > 1 ? `继续 · 第 ${S.L} 关` : `第 ${S.L} 关`;
    fit($('lvl').parentNode); fit($('sPlay'));
    drawOrders();
    $('tip').textContent = tr(opts.tip);
    $('tUndo').disabled = !S.hist.length || S.won;
    setBadge('nUndo', S.undo);
    $('tHint').disabled = S.won;
    setBadge('nHint', S.hint);
    $('tShelf').disabled = S.extra || S.won; $('nShelf').hidden = S.extra;
    // video icon + how many cords can still be added this level (2, then 1)
    const maxX = typeof Logic !== 'undefined' && Logic.MAX_EXTRA || 1;
    const leftX = S.extra ? 0 : Math.max(0, maxX - (S.extras || 0));
    if ($('nShelf').dataset.left !== String(leftX)) {
      $('nShelf').dataset.left = leftX;
      $('nShelf').innerHTML = ADICON + (maxX > 1 && leftX ? `<b class="nx">${leftX}</b>` : '');
    }
    $('tShelf').setAttribute('aria-label', leftX ? `加挂绳，这一关还能加 ${leftX} 根` : '加挂绳，这一关不能再加了');
    purse(S.coins);
    // restart: free before the first move (and after a win), otherwise coins, or a video when the purse is short
    const rb = $('nRestart'), cost = S.restartCost, paid = cost > 0 && S.coins !== undefined && S.moves > 0 && !S.won;
    rb.hidden = !paid;
    if (paid && S.coins >= cost) { rb.className = 'badge coin'; rb.innerHTML = COIN + cost; }
    else if (paid) { rb.className = 'badge ad'; rb.innerHTML = ADICON; }
    $('tRestart').setAttribute('aria-label', !paid ? '重来' : S.coins >= cost ? `重来，花 ${cost} 铜钱` : '重来，看段视频');
    // dead end (S.dead): light up what gets the player out - the add-cord button, else undo, else restart
    const fix = S.dead && !S.won ? S.dead.fix : '';
    const help = fix === 'extra' && !S.extra ? 'tShelf' : fix ? (S.hist.length ? 'tUndo' : 'tRestart') : '';
    ['tShelf', 'tUndo', 'tRestart'].forEach(id => $(id).classList.toggle('need', id === help));
  }
  // The purse in the header counts up (or down) to the new amount.
  let purseN = null, purseRaf = 0;
  function purse(n, slow) {
    if (n === undefined) { $('purse').hidden = true; return; }
    const p = $('purse'), b = $('coins'); p.hidden = false; p.setAttribute('aria-label', `铜钱 ${n}`);
    if (reduce && purseN !== null && n !== purseN) p.animate([{ filter: 'none' }, { filter: 'brightness(1.2) drop-shadow(0 0 6px #ffd27a)', offset: .3 }, { filter: 'none' }], { duration: 600 });
    if (purseN === null || reduce || n === purseN) { purseN = n; b.textContent = n; return; }
    const from = purseN, t0 = performance.now(), dur = slow ? 900 : Math.min(700, 120 + Math.abs(n - from) * 12);
    purseN = n; cancelAnimationFrame(purseRaf);
    p.classList.remove('up', 'down'); void p.offsetWidth; p.classList.add(n > from ? 'up' : 'down');
    const step = t => { const k = Math.min(1, (t - t0) / dur); b.textContent = Math.round(from + (n - from) * (1 - (1 - k) ** 3)); if (k < 1) purseRaf = requestAnimationFrame(step); };
    purseRaf = requestAnimationFrame(step);
    // frames stop while the game is hidden (mini game onHide): make sure the final number lands anyway
    clearTimeout(purse.t); purse.t = setTimeout(() => { cancelAnimationFrame(purseRaf); b.textContent = n; }, dur + 150);
  }
  // Coins added outside a win (the doubling video): count up in the win dialog if it is open, else on its next showing.
  let coinGain = null;
  function coins(o) {
    purse(o.total, true);
    const c = $('card');
    if (isOpen() && (c.classList.contains('goals') || c.classList.contains('journey'))) {
      const at = c.querySelector('.gbtn:focus, .gbtn') || c.querySelector('h2');
      if (at) coinBurst(at, o.gained);
      [0, 2, 4].forEach((k, j) => tone(PENTA[k] * 2, .6, .04, [[1, 1], [2.7, .15]], 'sine', j * .07));
      return;
    }
    if (isOpen() && c.classList.contains('win')) { coinRow(c, o.total - o.gained, o.total, o.gained); return; }
    coinGain = { ...o, t: performance.now() };
  }
  function coinRow(c, from, to, gained) {
    const g = c.querySelector('.cg b'), tot = c.querySelector('.coinl small b'), d = c.querySelector('.dbl');
    if (d) d.remove();
    if (!g) return;
    const row = c.querySelector('.coinl'); row.classList.add('x2');
    g.textContent = gained * 2;
    if (reduce) { tot.textContent = to; row.animate([{ filter: 'none' }, { filter: 'brightness(1.15) drop-shadow(0 0 8px #ffd27a)', offset: .3 }, { filter: 'none' }], { duration: 700 }); tone(PENTA[5] * 2, .5, .04, [[1, 1], [2.7, .2]], 'sine', 0); return; }
    let raf = 0;
    const t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / 900); tot.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    setTimeout(() => { cancelAnimationFrame(raf); tot.textContent = to; }, 1050);   // frames stop while hidden
    tone(PENTA[5] * 2, .5, .04, [[1, 1], [2.7, .2]], 'sine', 0); tone(PENTA[7] * 2, .6, .04, [[1, 1], [2.7, .2]], 'sine', .12);
  }
  function setBadge(id, n) { const e = $(id); if (n > 0) { e.textContent = n; e.className = 'badge'; } else { e.innerHTML = ADICON; e.className = 'badge ad'; } }
  // Clears the board so the next render() draws a new level (bells drop in, no move animations).
  function resetBoard() {
    timers.forEach(clearTimeout); timers = [];
    deliveries.forEach((_, c) => cancelDelivery(c));
    els.forEach(e => e.remove()); els.clear(); where.clear();
    shelves.forEach(e => e.remove()); shelves.length = 0;
    const b = $('board'); b.querySelectorAll('.rod,.fx,.gift,.seal,.threads').forEach(e => e.remove()); seals.clear();
    threads.clear(); threadSvg = null; cancelAnimationFrame(threadRaf); threadRaf = 0;
    document.querySelectorAll('.gfly').forEach(e => e.remove());
    G = null; flightEnd = busyUntil = 0; packed = new Set(); sent = new Set(); holding = new Set(); queue = []; render.mv = 0;
    $('orders').innerHTML = '';
  }
  function shake(i) {
    const e = shelves[i]; if (!e) return;
    // a refused tap still plays its cord's note, softly, so tapping around when stuck makes music
    { const x = lastS && lastS.sh[i], o = x && x[x.length - 1]; shookAt = performance.now(); if (o && o.h) cloth(); else pluck(i, o ? o.c : null, 0, .35); }
    if (reduce) {
      const k = [{ opacity: 1 }, { opacity: .35 }, { opacity: 1 }, { opacity: .35 }, { opacity: 1 }];
      e.animate(k, { duration: 420 });
      if (lastS && lastS.sh[i]) lastS.sh[i].forEach(o => { const b = els.get(o.id); if (b) b.animate(k, { duration: 420 }); });
      return;
    }
    const k = [{ translate: '0' }, { translate: '-5px 0' }, { translate: '4px 0' }, { translate: '-2px 0' }, { translate: '0' }];
    e.animate(k, { duration: 320 });
    if (lastS && lastS.sh[i]) lastS.sh[i].forEach(o => { const b = els.get(o.id); if (b) b.animate(k, { duration: 320 }); });
  }
  if (window.ResizeObserver) new ResizeObserver(() => { if (lastS && G) { const b = $('board'); if (Math.abs(b.clientWidth - G.W) > 2 || Math.abs(b.clientHeight - G.H) > 100) { G = null; render(lastS, { tip: $('tip').textContent, isDone }); } } }).observe($('board'));

  /* ---------- orders: three pre-ordered bell strings at a time ---------- */
  function buildQueue(S) {
    const kinds = [...new Set(S.sh.flat().map(o => o.c))].filter(c => TEAS[c]).sort((a, b) => a - b);
    const r = Logic.rng(S.L * 977 + 31);
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    queue = kinds;
  }
  const open = () => queue.filter(c => !sent.has(c));
  function drawOrders() {
    const ul = $('orders'), list = open(), show = list.slice(0, 3), more = list.length - show.length;
    // keep cards that are still wanted (so they don't re-animate), add new ones sliding in
    [...ul.querySelectorAll('li.o')].forEach(li => { if (!show.includes(+li.dataset.c)) li.remove(); });
    show.forEach(c => {
      let li = ul.querySelector(`li.o[data-c="${c}"]`);
      if (!li) {
        li = document.createElement('li'); li.className = 'o in'; li.dataset.c = c;
        li.innerHTML = `${bellImg(c, 0)}<span><b>${TEAS[c].z}</b><small>一串 × 4</small></span>`;
        li.setAttribute('aria-label', `预定：${TEAS[c].z}一串`);
        setTimeout(() => li.classList.remove('in'), 600);
      }
      else if (!deliveries.has(c)) li.classList.remove('got', 'out'); // an undo brought this order back
      ul.appendChild(li);
    });
    let m = ul.querySelector('li.more');
    if (more > 0) {
      if (!m) { m = document.createElement('li'); m.className = 'more'; }
      m.innerHTML = `<b>+${more}</b><small>单</small>`; m.setAttribute('aria-label', `还有 ${more} 单预定`); ul.appendChild(m);
    } else if (m) m.remove();
    ul.classList.toggle('empty', !list.length && !ul.querySelector('li.out'));
  }

  /* ---------- a finished cord: ring, pack into a gift box, fly the box to its order ---------- */
  function cancelDelivery(c) {
    const d = deliveries.get(c); if (!d) return;
    d.timers.forEach(clearTimeout); d.nodes.forEach(n => n.remove()); d.anims.forEach(a => a.cancel());
    els.forEach(e => { if (e.dataset.pk === String(c)) { e.classList.remove('packing'); e.getAnimations().forEach(a => a.cancel()); delete e.dataset.pk; } });
    deliveries.delete(c);
  }
  const onShow = c => open().slice(0, 3).includes(c);
  // A cord was just finished. Its order card on show: pack it now. Otherwise it rings, then waits on its cord.
  function served(c) {
    const S = lastS; if (!S) return;
    const i = S.sh.findIndex(x => isDone(x) && Logic.kindOf(x) === c); if (i < 0 || deliveries.has(c) || packed.has(c)) return;
    if (S.won) { holding.add(c); return rushAll(); }
    if (onShow(c)) return deliver(c, false);
    holding.add(c); refreshCords();
    say(`${TEAS[c].z}挂满一串，等它的预定出现再送出`);
    const t0 = Math.max(0, flightEnd - performance.now()) + 60;
    later(() => { if (holding.has(c)) chime(S, i, c); renderAgain(); }, t0);
  }
  // 1. the whole string rings and glows, a chord in this bell's own voice, petals fall
  function chime(S, i, c) {
    S.sh[i].map(o => els.get(o.id)).filter(Boolean).forEach((e, k) => setTimeout(() => ring(e, 16 - k * 2), k * 110));
    [1, 1.5, 2, 3].forEach((r, k) => voice(c, .1 + k * .14, .8, r / (r > 2 ? 2 : 1)));
    if (shelves[i]) { shelves[i].classList.remove('serve'); void shelves[i].offsetWidth; shelves[i].classList.add('serve'); }
    petalsAt(i);
  }
  // Waiting cords whose card is on show now get packed (several can start at once)
  function packHeld() {
    const S = lastS; if (!S || !holding.size) return;
    [...holding].forEach(c => {
      if (!onShow(c)) return;
      holding.delete(c);
      if (S.sh.some(x => isDone(x) && Logic.kindOf(x) === c)) deliver(c, true);
    });
  }
  // The level is won: every cord still waiting is packed now, a little apart, and flies quickly to its card
  // (or to the "+N" pile when its card is not on show). The result card follows right after.
  function rushAll() {
    const S = lastS; if (!S || !holding.size) return;
    let k = 0;
    [...holding].forEach(c => {
      holding.delete(c);
      if (S.sh.some(x => isDone(x) && Logic.kindOf(x) === c) && !deliveries.has(c) && !packed.has(c)) deliver(c, false, k++ * 100);
    });
    refreshCords();
  }
  // rush: delay in ms when the level is over (a fast delivery); undefined in normal play
  function deliver(c, rang, rush) {
    const S = lastS; if (!S) return;
    const i = S.sh.findIndex(x => isDone(x) && Logic.kindOf(x) === c); if (i < 0) return;
    say(`${TEAS[c].z}挂满一串，装进礼盒送出`);
    const d = { timers: [], nodes: [], anims: [] }; deliveries.set(c, d);
    shelves[i] && shelves[i].classList.remove('wait');
    const T = (f, ms) => { const t = setTimeout(f, ms); d.timers.push(t); timers.push(t); };
    // a holding cord already rang when it was finished: its card has to slide in first, then a short ring
    const fast = rush !== undefined, K = fast ? .5 : 1;   // K scales every step of a fast delivery
    const t0 = (rang ? 350 : Math.max(0, flightEnd - performance.now()) + 60) + (rush || 0);
    const bells = () => S.sh[i].map(o => els.get(o.id)).filter(Boolean);
    T(() => {
      if (!rang) chime(S, i, c);
      else { bells().forEach((e, k) => setTimeout(() => ring(e, 10 - k * 2), k * 90)); voice(c, 0, .6, 1); }
    }, t0);
    if (!fast) busyUntil = Math.max(busyUntil, performance.now() + t0 + 4000);
    if (reduce && fast) {   // calm mode at the end of a level: no flight, the cord is simply sent
      T(() => { packed.add(c); sent.add(c); deliveries.delete(c); renderAgain(); }, t0 + 300);
      busyUntil = Math.max(busyUntil, performance.now() + t0 + 300);
      return;
    }
    if (reduce) {
      const b = $('board'), s = G.slots[i], cw = G.cw, bw = cw * 1.3, bh = bw * 230 / 256;
      const bx = s.x + s.w / 2, by = at(s, 3, cw).y + cw * .15, P = t0 + 750;
      // the closed box brightens in over the lowest bell while the string fades out behind it
      T(() => {
        const box = document.createElement('div'); box.className = 'gift tied'; d.nodes.push(box);
        Object.assign(box.style, { left: bx - bw / 2 + 'px', top: by - bh / 2 + 'px', width: bw + 'px', height: bh + 'px' });
        box.innerHTML = `<img class="g2" src="${IMG}gift-closed.webp" alt="">`;
        b.appendChild(box);
        box.animate([{ opacity: 0, filter: 'brightness(1.6)' }, { opacity: 1, filter: 'brightness(1.25) drop-shadow(0 0 10px #ffe6a0)', offset: .5 }, { opacity: 1, filter: 'none' }], { duration: 600, easing: 'ease-out' });
        tone(392, .25, .05, [[1, 1], [2, .3]], 'triangle');
        bells().forEach(e => { e.dataset.pk = c; e.classList.add('packing'); e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }); });
        if (shelves[i]) d.anims.push(shelves[i].animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }));
        [1, 1.25, 1.5].forEach((r, k) => tone(PENTA[c] * 2 * r, .35, .035, [[1, 1], [2.7, .2]], 'sine', .3 + k * .07));
      }, P);
      T(() => { packed.add(c); renderAgain(); }, P + 500);
      // the box fades out and the order card gets its "sent" stamp
      T(() => {
        const box = d.nodes[0]; if (box) box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
        tone(700, .5, .02, [[1, 1]], 'sine');
      }, P + 1000);
      T(() => {
        d.nodes.forEach(n => n.remove()); d.nodes = [];
        const ul = $('orders'), card = ul.querySelector(`li.o[data-c="${c}"]`);
        voice(c, 0, .8, 2); buzz('light', 15);
        if (card) { card.classList.add('got'); card.setAttribute('aria-label', `${TEAS[c].z}一串，已送出`); }
        T(() => { if (card) card.classList.add('out'); }, card ? 650 : 0);
        T(() => { if (card) card.remove(); sent.add(c); deliveries.delete(c); renderAgain(); d.anims.forEach(a => a.cancel()); packHeld(); }, card ? 1000 : 10);
      }, P + 1300);
      busyUntil = Math.max(busyUntil, performance.now() + P + 1300 + 450);
      return;
    }
    const b = $('board'), s = G.slots[i], cw = G.cw, bw = cw * 1.3, bh = bw * 230 / 256;
    const bx = s.x + s.w / 2, by = at(s, 3, cw).y + cw * .15; // box centre: over the lowest bell
    const P = (fast ? 150 : rang ? 200 : 700) + t0;   // a cord that waited rang already: no need to linger before the box
    // 2. an open box pops up under the string
    T(() => {
      const box = document.createElement('div'); box.className = 'gift'; d.nodes.push(box);
      Object.assign(box.style, { left: bx - bw / 2 + 'px', top: by - bh / 2 + 'px', width: bw + 'px', height: bh + 'px' });
      box.innerHTML = `<img class="g0" src="${IMG}gift-open.webp" alt=""><img class="g1" src="${IMG}gift-lid.webp" alt=""><img class="g2" src="${IMG}gift-closed.webp" alt="">`;
      b.appendChild(box);
      box.animate([{ scale: .2, opacity: 0 }, { scale: 1.08, opacity: 1 }, { scale: 1 }], { duration: 360, easing: 'ease-out' });
      tone(392, .25, .05, [[1, 1], [2, .3]], 'triangle');
    }, P);
    const U = 380 * K, D = 760 * K;   // unhook starts after U and takes D
    // 2b. the finished string (cord, knot, hooks, tassel and its four bells) is unhooked from the rod as ONE piece:
    //     it lifts a little, then is lowered and drawn into the box opening, the bells staying on the cord all the way.
    //     Every part gets the same keyframes with its transform-origin on the same point (the box opening).
    T(() => {
      const ax = bx, ay = by - bh * .3, lift = cw * .16;
      const kf = [{ transform: 'none', opacity: 1, easing: 'cubic-bezier(.3,0,.4,1)' },
        { transform: `translate(0,${-lift}px)`, opacity: 1, offset: .22, easing: 'cubic-bezier(.5,0,.7,.4)' },
        { transform: `translate(0,${-lift * .4}px) scale(.62)`, opacity: 1, offset: .6, easing: 'cubic-bezier(.4,0,.8,.6)' },
        { transform: 'scale(.12)', opacity: .9, offset: .92 },
        { transform: 'scale(.08)', opacity: 0 }];
      const run = (e, ox, oy) => { e.style.transformOrigin = `${ox}px ${oy}px`; const an = e.animate(kf, { duration: D, fill: 'forwards' }); an.oncancel = () => { e.style.transformOrigin = ''; }; d.anims.push(an); return an; };
      const sh = shelves[i];
      if (sh) run(sh, ax - s.x, ay - s.y);
      bells().forEach(e => {
        e.dataset.pk = c; e.classList.add('packing');
        run(e, ax - (parseFloat(e.style.left) - cw / 2), ay - (parseFloat(e.style.top) - cw / 2));
      });
      noise(.06, .02, 0, 3200); tone(PENTA[c] * 1.5, .15, .03, [[1, 1]], 'sine');   // the little click of unhooking
      T(() => {
        noise(.03, .03, 0, 2600); tone(PENTA[c], .2, .04, [[1, 1], [2, .3]], 'sine');
        const box = d.nodes[0]; box && box.animate([{ scale: '1 1' }, { scale: '1.06 .93' }, { scale: '1 1' }], { duration: 180 });
      }, D - 60 * K);
    }, P + U);
    // 3. the lid drops on, the ribbon bow appears
    const L = P + U + D + 80 * K;
    T(() => {
      const box = d.nodes[0]; if (!box) return;
      box.classList.add('lid');
      noise(.05, .04, 0, 1400); tone(330, .12, .05, [[1, 1]], 'triangle');
    }, L);
    T(() => {
      const box = d.nodes[0]; if (!box) return;
      box.classList.add('tied');
      box.animate([{ scale: 1 }, { scale: 1.15 }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
      [1, 1.25, 1.5].forEach((r, k) => tone(PENTA[c] * 2 * r, .35, .035, [[1, 1], [2.7, .2]], 'sine', k * .07));
      packed.add(c); renderAgain();
    }, L + 220 * K);
    // 4. the box flies to its order card (or to the "+N" pile if the card is not on show yet)
    const F = L + (220 + 340) * K;
    T(() => {
      const box = d.nodes[0]; if (!box) return;
      const ul = $('orders'), card = ul.querySelector(`li.o[data-c="${c}"]`) || ul.querySelector('li.more') || ul;
      const r0 = box.getBoundingClientRect(), r1 = card.getBoundingClientRect();
      const fly = document.createElement('div'); fly.className = 'gfly'; d.nodes.push(fly);
      Object.assign(fly.style, { left: r0.left + 'px', top: r0.top + 'px', width: r0.width + 'px', height: r0.height + 'px' });
      fly.innerHTML = `<img src="${IMG}gift-closed.webp" alt="">`;
      document.body.appendChild(fly); box.remove();
      const ax = r0.left + r0.width / 2, ay = r0.top + r0.height / 2, tx = r1.left + r1.width / 2, ty = r1.top + r1.height / 2;
      const k = Math.min(1, 40 / r0.width), up = Math.min(ay, ty) - 70, kf = [];
      for (let s2 = 0; s2 <= 16; s2++) {
        const t = s2 / 16, x = bz(ax, ax + (tx - ax) * .1, tx - (tx - ax) * .05, tx, t), y = bz(ay, up, up, ty, t);
        kf.push({ offset: t, transform: `translate(${x - ax}px,${y - ay}px) scale(${1 + (k - 1) * t}) rotate(${Math.sin(t * Math.PI) * -10}deg)` });
      }
      fly.animate(kf, { duration: 700 * K, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' });
      tone(700, .5, .02, [[1, 1]], 'sine'); noise(.4, .015, 0, 3000);
    }, F);
    // 5. it lands: the card gets a red "sent" stamp, then slides away and the next order slides in
    T(() => {
      d.nodes.forEach(n => n.remove()); d.nodes = [];
      const ul = $('orders'), card = ul.querySelector(`li.o[data-c="${c}"]`);
      voice(c, 0, .8, 2); buzz('light', 15);
      if (card) { card.classList.add('got'); card.setAttribute('aria-label', `${TEAS[c].z}一串，已送出`); }
      else { const m = ul.querySelector('li.more'); if (m) m.animate([{ scale: 1 }, { scale: 1.2 }, { scale: 1 }], { duration: 300 }); }
      T(() => { if (card) card.classList.add('out'); }, card ? 650 * K : 0);
      T(() => { if (card) card.remove(); sent.add(c); deliveries.delete(c); renderAgain(); d.anims.forEach(a => a.cancel()); packHeld(); }, card ? 1000 * K : 10); // string hidden ("gone"): its paper tag swings in
    }, F + 720 * K);
    // the result dialog may open once the last box has landed on its card
    busyUntil = Math.max(busyUntil, performance.now() + F + 720 * K + (fast ? 0 : 450));
  }
  /* 连环铃: a red thread ties two bells on different cords (cup.t = thread number, both ends alike). It is an SVG
     line under the bells, redrawn every frame from the two knots (.tk) so it follows flights and sway. A thread
     whose number is gone (S.loose, or undo) snaps once the moving bell has landed: it breaks in the middle and the
     two halves drop and fade (calm: fade). A thread that comes back (undo) fades in. */
  const SVGNS = 'http://www.w3.org/2000/svg';
  function drawThreads(S, fresh) {
    const now = new Map();
    S.sh.forEach(x => x.forEach(o => { if (o.t) { const e = els.get(o.id); if (e) (now.get(o.t) || now.set(o.t, []).get(o.t)).push(e); } }));
    if (!now.size && !threads.size) return;
    const b = $('board');
    if (!threadSvg) { threadSvg = document.createElementNS(SVGNS, 'svg'); threadSvg.setAttribute('class', 'threads'); threadSvg.setAttribute('aria-hidden', 'true'); b.insertBefore(threadSvg, b.querySelector('.bell')); }
    now.forEach((pair, t) => {
      if (pair.length < 2) return;
      let th = threads.get(t);
      if (!th) {
        const g = document.createElementNS(SVGNS, 'g'); g.innerHTML = '<path class="th"/><path class="hl"/>';
        threadSvg.appendChild(g); th = { g, a: pair[0], b: pair[1] }; threads.set(t, th);
        if (!fresh) g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
      }
      th.a = pair[0]; th.b = pair[1]; th.snap = 0;
    });
    // threads that came loose: snap after the bell that freed them has landed
    threads.forEach((th, t) => {
      if (now.has(t) || th.snap) return;
      th.snap = 1;
      later(() => snapThread(t), Math.max(0, flightEnd - performance.now()) + 60);
    });
    if (!threadRaf) threadRaf = requestAnimationFrame(tickThreads);
  }
  // Knot centre of a bell element in board coordinates (includes running animations).
  function knotAt(e, br) { const r = (e.querySelector('.tk') || e).getBoundingClientRect(); return { x: r.left + r.width / 2 - br.left, y: r.top + r.height / 2 - br.top }; }
  function threadPath(p, q) {
    const sag = Math.max(G ? G.cw * .5 : 18, Math.hypot(q.x - p.x, q.y - p.y) * .22);
    return `M${p.x.toFixed(1)},${p.y.toFixed(1)} C${p.x.toFixed(1)},${(p.y + sag).toFixed(1)} ${q.x.toFixed(1)},${(q.y + sag).toFixed(1)} ${q.x.toFixed(1)},${q.y.toFixed(1)}`;
  }
  // Which row of cords a point is in (-1 between rows). Ends in different rows are not joined by one long line
  // across the board: each end gets a short loose thread with a numbered red tag, and the two tags match.
  function rowAt(y) {
    if (!G) return 0;
    for (const s of G.slots) if (y >= s.y - 4 && y <= s.y + s.h + 4) return s.r;
    return -1;
  }
  function stubPath(k, sg, cw) {
    const L = cw * .95, dx = sg * cw * .32;
    return `M${k.x.toFixed(1)},${k.y.toFixed(1)} C${k.x.toFixed(1)},${(k.y + L * .55).toFixed(1)} ${(k.x + dx).toFixed(1)},${(k.y + L * .7).toFixed(1)} ${(k.x + dx).toFixed(1)},${(k.y + L).toFixed(1)}`;
  }
  function setThreadMode(th, cross, t) {
    if (th.cross === cross) return;
    th.cross = cross;
    th.g.innerHTML = cross
      ? `<path class="th"/><path class="hl"/>${[0, 1].map(() => `<g class="ttag"><rect rx="2"/><text>${t}</text></g>`).join('')}`
      : '<path class="th"/><path class="hl"/>';
  }
  function tickThreads() {
    threadRaf = 0;
    if (!threadSvg || !threads.size) return;
    const br = $('board').getBoundingClientRect(), cw = G ? G.cw : 30;
    threadSvg.setAttribute('viewBox', `0 0 ${br.width} ${br.height}`);
    threads.forEach((th, t) => {
      if (th.dead) return;
      const p = knotAt(th.a, br), q = knotAt(th.b, br), ra = rowAt(p.y), rb = rowAt(q.y);
      th.p = p; th.q = q;
      // decide the mode only when both bells hang in a row (not mid-flight), so a flying bell doesn't flicker it
      if (ra >= 0 && rb >= 0) setThreadMode(th, ra !== rb, t);
      if (!th.cross) { const d = threadPath(p, q); th.g.querySelectorAll('path').forEach(e => e.setAttribute('d', d)); return; }
      const sg = Math.sign(q.x - p.x) || 1, d = stubPath(p, sg, cw) + ' ' + stubPath(q, -sg, cw);
      th.g.querySelectorAll('path').forEach(e => e.setAttribute('d', d));
      const r = Math.max(6.5, cw * .26), L = cw * .95;
      th.g.querySelectorAll('.ttag').forEach((g, i) => {
        const k = i ? q : p, x = k.x + (i ? -sg : sg) * cw * .32, y = k.y + L + r * .95;
        const c = g.firstChild, tx = g.lastChild;
        c.setAttribute('x', (x - r * .85).toFixed(1)); c.setAttribute('y', (y - r).toFixed(1)); c.setAttribute('width', (r * 1.7).toFixed(1)); c.setAttribute('height', (r * 2).toFixed(1));
        tx.setAttribute('x', x.toFixed(1)); tx.setAttribute('y', (y + r * .42).toFixed(1)); tx.setAttribute('font-size', (r * 1.25).toFixed(1));
      });
    });
    threadRaf = requestAnimationFrame(tickThreads);
  }
  function snapThread(t) {
    const th = threads.get(t); if (!th || th.dead || !th.snap) return;   // !snap: an undo tied it again meanwhile
    th.dead = true;
    [th.a, th.b].forEach(e => { const id = +e.dataset.id; if (!lastS || !lastS.sh.some(x => x.some(o => o.id === id && o.t))) e.classList.remove('tied'); });
    // a soft pluck as the knots let go
    tone(PENTA[4] * 2, .35, .05, [[1, 1], [2.2, .25]], 'triangle', 0); noise(.05, .03, 0, 2600); buzz('light', 10);
    const done = () => { th.g.remove(); if (threads.get(t) === th) threads.delete(t); };
    if (th.cross && !reduce) {   // loose ends with tags: both drop a little and fade
      th.g.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(0,${(G ? G.cw : 30) * .8}px)`, opacity: 0 }],
        { duration: 700, easing: 'cubic-bezier(.4,0,.7,.6)', fill: 'forwards' });
      later(done, 740);   // a timer, like the halves below: animations don't finish in a hidden tab
      return;
    }
    if (reduce || !th.p) { th.g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' }).onfinish = done; return; }
    // break in the middle: two halves, each hanging from its own knot, swing down and fade
    const { p, q } = th, sag = Math.max(G ? G.cw * .5 : 18, Math.hypot(q.x - p.x, q.y - p.y) * .22);
    const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 + sag * .75 };
    th.g.innerHTML = '';
    [[p, 1], [q, -1]].forEach(([e, sg]) => {
      const h = document.createElementNS(SVGNS, 'g');
      h.innerHTML = `<path class="th" d="M${e.x},${e.y} Q${e.x},${m.y} ${m.x},${m.y}"/>`;
      h.style.transformOrigin = `${e.x}px ${e.y}px`;
      th.g.appendChild(h);
      h.animate([{ transform: 'none', opacity: 1 }, { transform: `rotate(${sg * 22}deg)`, opacity: 1, offset: .35 },
        { transform: `translate(0,${sag * .9}px) rotate(${sg * 48}deg)`, opacity: 0 }],
        { duration: 820, easing: 'cubic-bezier(.4,0,.7,.6)', fill: 'forwards' });
    });
    later(done, 860);
  }
  /* 封条: a sealed cord carries two crossed strips of rice paper and a red stamp with the number of cords still to serve.
     The bells stay visible behind the paper. When the number reaches 0 the strips tear off and fall (calm: fade);
     an undo that seals the cord again just puts the paper back. */
  /* ---------- the gold bell (金铃) took the 4th bell of a kind away: S.taken = {id, c, from, at, to} ----------
     Two steps, so it is clear where it went: it stays lit in its place for a moment, then flies into cord `to`
     and melts into it. The cord's packing waits for it (flightEnd). */
  const TAKE_WAIT = 700;
  function takeAway(e, t) {
    e.classList.remove('take', 'lift'); e.classList.add('taken');
    const t0 = Math.max(0, flightEnd - performance.now()), fly = reduce ? 300 : DUR;
    flightEnd = Math.max(flightEnd, performance.now() + t0 + TAKE_WAIT + fly + 120);
    busyUntil = Math.max(busyUntil, flightEnd + 200);
    later(() => {
      const s = G && G.slots[t.to]; if (!s || !e.isConnected) { e.remove(); return; }
      const br = $('board').getBoundingClientRect(), a = centre(e, br), p = at(s, 1.5, G.cw);
      e.getAnimations().forEach(x => x.cancel());
      e.style.left = p.x + 'px'; e.style.top = p.y + 'px';
      const end = () => {
        pluck(t.to, t.c, 0, .8);
        (lastS && lastS.sh[t.to] || []).map(o => els.get(o.id)).filter(Boolean).forEach((b, k) => setTimeout(() => ring(b, 10 - k * 2), k * 80));
        const g = e.animate([{ opacity: 1, scale: 1, filter: 'brightness(1.2)' }, { opacity: 0, scale: .3, filter: 'brightness(2)' }], { duration: 380, easing: 'ease-in', fill: 'forwards' });
        g.onfinish = () => e.remove();
        petalsAt(t.to);
      };
      if (reduce) { e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).onfinish = () => { e.remove(); pluck(t.to, t.c, 0, .8); }; return; }
      pluck(t.from, t.c, 0, .6);
      e.classList.add('fly');
      e.animate(swing(a, p, G.cw), { duration: DUR, easing: EASE }).onfinish = end;
    }, t0 + TAKE_WAIT);
  }
  // A lock (风铃锁) just opened: it waits for the last bell to land, clicks open and drops off the cord.
  function dropLock(e, lt) {
    const c = lt.cloneNode(true); c.classList.add('drop'); e.appendChild(c);
    const wait = Math.max(0, flightEnd - performance.now()) + 380;
    later(() => {
      tone(1320, .12, .04, [[1, 1], [2.4, .3]], 'square', 0); tone(1760, .25, .035, [[1, 1], [2.7, .2]], 'sine', .07);
      buzz('light', 12);
      if (reduce) { c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' }).onfinish = () => c.remove(); return; }
      c.querySelector('.lkp').animate([{ transform: 'none' }, { transform: 'translateY(-18%) rotate(-12deg)', offset: .25 }, { transform: 'translateY(-10%) rotate(8deg)', offset: .4 }, { transform: 'none', offset: .5 }],
        { duration: 500, easing: 'ease-out' });
      c.animate([{ transform: 'none', opacity: 1 }, { transform: 'none', opacity: 1, offset: .4 },
        { transform: `translate(${G.cw * .3}px,${G.cw * 2.2}px) rotate(38deg)`, opacity: 0 }], { duration: 1100, easing: 'cubic-bezier(.45,0,.8,.5)', fill: 'forwards' })
        .onfinish = () => c.remove();
    }, wait);
  }
  function drawSeals(S, fresh) {
    const b = $('board');
    S.sh.forEach((x, i) => {
      const n = Logic.sealLeft(S.sh, S.rules, i), s = G.slots[i];
      let e = seals.get(i);
      if (!n) { if (e) { seals.delete(i); fresh ? e.remove() : openSeal(e); } return; }
      if (!e) {
        e = document.createElement('div'); e.className = 'seal'; e.setAttribute('aria-hidden', 'true');
        e.innerHTML = '<i class="sp a"></i><i class="sp b"></i><b class="stamp"><span></span></b>';
        b.appendChild(e); seals.set(i, e);
        if (!fresh) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
      }
      Object.assign(e.style, { left: s.x + 'px', top: s.y + 'px', width: s.w + 'px', height: s.h + 'px' });
      const t = e.querySelector('.stamp span'), was = +t.textContent;
      t.textContent = n;
      if (was && n < was && !fresh) e.querySelector('.stamp').animate(reduce ? GLOW : [{ scale: 1 }, { scale: 1.25, offset: .35 }, { scale: 1 }], { duration: 520, easing: 'ease-out' });
    });
    seals.forEach((e, i) => { if (i >= S.sh.length) { seals.delete(i); e.remove(); } });
  }
  function openSeal(e) {
    e.classList.add('open');
    const wait = Math.max(0, flightEnd - performance.now()) + 380;   // after the last bell lands
    later(() => {
      // a soft paper tear and a bright two-note chime
      noise(.22, .05, 0, 3200); tone(PENTA[5] * 2, .6, .035, [[1, 1], [2.7, .2]], 'sine', .08); tone(PENTA[8] * 2, .7, .035, [[1, 1], [2.7, .2]], 'sine', .2);
      buzz('light', 12);
      if (reduce) { e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' }).onfinish = () => e.remove(); return; }
      const st = e.querySelector('.stamp'), h = e.clientHeight;
      st.animate([{ scale: 1, opacity: 1 }, { scale: 1.3, opacity: 1, offset: .3 }, { scale: .6, opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' });
      e.querySelectorAll('.sp').forEach((p, k) => {
        const sg = k ? 1 : -1;
        // transform, not rotate/translate: those would replace the strip's own tilt (css rotate / translate)
        p.animate([{ transform: 'none', opacity: 1 },
          { transform: `translate(${sg * 6}px,${-h * .03}px) rotate(${sg * 6}deg)`, opacity: 1, offset: .2 },
          { transform: `translate(${sg * 26}px,${h * .55}px) rotate(${sg * 28}deg)`, opacity: 0 }],
          { duration: 900, delay: 120 + k * 110, easing: 'cubic-bezier(.45,0,.8,.5)', fill: 'forwards' });
      });
      later(() => e.remove(), 1200);
    }, wait);
  }
  // Redraws with the last state (after a box closed or an order left) without counting it as a move.
  function renderAgain() { if (lastS) { drawOrders(); refreshCords(); } }
  function refreshCords() {
    const S = lastS; if (!S || !G) return;
    S.sh.forEach((x, i) => {
      const d = isDone(x), c = d ? Logic.kindOf(x) : -1, gone = d && packed.has(c) && !deliveries.has(c);
      shelves[i] && shelves[i].classList.toggle('gone', gone);
      shelves[i] && shelves[i].classList.toggle('wait', d && holding.has(c));
      x.forEach(o => { const e = els.get(o.id); if (e && d && packed.has(c)) { e.classList.add('gone'); if (!deliveries.has(c)) { e.classList.remove('packing'); e.getAnimations().forEach(a => a.cancel()); } } });
    });
  }
  function petalsAt(i) {
    if (reduce || !G) return;
    const s = G.slots[i], b = $('board');
    for (let n = 0; n < 7; n++) {
      const p = document.createElement('i'); p.className = 'fx petal';
      Object.assign(p.style, { left: s.x + s.w / 2 + (Math.random() - .5) * 60 + 'px', top: s.y + Math.random() * 40 + 'px', background: PETALS[n % PETALS.length], animationDelay: n * .12 + 's' });
      p.style.setProperty('--dx', (Math.random() - .5) * 120 + 'px');
      b.appendChild(p); setTimeout(() => p.remove(), 4200);
    }
  }

  /* ---------- messages and dialogs ---------- */
  let toastT = 0;
  function toast(m) { const t = $('toast'); t.textContent = tr(m); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1800); }
  function say(m) { $('sr').textContent = ''; setTimeout(() => $('sr').textContent = m, 50); }
  // Labels on picture frames (.fr > .t, see css/style.css) are sized from the frame. If a label is still too wide or
  // tall for the frame's plain face (a long string, or a fallback font), shrink it in small steps until it fits.
  function fit(root) {
    (root || document).querySelectorAll('.fr>.t').forEach(t => {
      t.style.removeProperty('--fk'); if (!t.clientWidth) return;
      for (let k = 1, n = 0; n < 12 && (t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1); n++) t.style.setProperty('--fk', (k *= .93).toFixed(3));
    });
  }
  addEventListener('resize', () => fit());
  if (document.fonts) document.fonts.ready.then(() => fit());
  function show(html, cls) { clearTimeout(winT); const c = $('card'); c.className = 'card' + (cls ? ' ' + cls : ''); c.innerHTML = html; $('modal').hidden = false;
    // dialog title on the ribbon, button labels on their buttons: each label goes into its frame's plain face
    c.querySelectorAll('h2,.pbtn').forEach(e => { e.classList.add('fr', e.tagName === 'H2' ? 'rbn' : 'bs'); const t = document.createElement('span'); t.className = 't'; t.append(...e.childNodes); e.appendChild(t); });
    fit(c);
    const f = c.querySelector('.pbtn:not(.alt)') || c.querySelector('button'); if (f) f.focus({ preventScroll: true }); }
  function hide() { $('modal').hidden = true; clearTimeout(starT); flushWaiting(); }
  const isOpen = () => !$('modal').hidden;

  // info: {stars: 1-3, moves, help: null | 'hint' | 'extra', last: true if final level}
  // Waits until the last gift box has reached its order, then plays every bell once and shows the result.
  let starT = 0, winT = 0;
  function win(info) {
    const S = lastS;
    clearTimeout(winT);
    // a gold bell left unused fades away before the result card
    els.forEach(e => {
      if (!e.classList.contains('gold') || e.classList.contains('gone') || e.classList.contains('vanish')) return;
      e.classList.add('vanish');
      const w = Math.max(0, flightEnd - performance.now()) + 200;
      e.animate([{ opacity: 1, transform: 'none', filter: 'none' }, { opacity: 1, transform: 'translateY(-8%)', filter: 'brightness(1.6) drop-shadow(0 0 8px #ffe08a)', offset: .3 },
        { opacity: 0, transform: `translateY(${-G.cw * .9}px) scale(.6)`, filter: 'brightness(2)' }], { duration: reduce ? 400 : 900, delay: w, easing: 'ease-in', fill: 'both' });
      busyUntil = Math.max(busyUntil, performance.now() + w + 950);
    });
    // waits while finished cords are still holding for their card or a box is on its way
    const check = () => {
      if (lastS !== S || !S.won) return;
      if (holding.size) rushAll();
      if (deliveries.size) { winT = setTimeout(check, 100); return; }
      const left = busyUntil - performance.now();
      if (left > 0) { winT = setTimeout(check, left + 150); return; }
      showWin(info);
    };
    if (holding.size && S && S.won) rushAll();
    winT = setTimeout(check, 100);
  }
  function showWin(info) {
    const st = info.stars, help = info.help === 'extra' ? '加了挂绳' : info.help === 'hint' ? '用了提示' : '', again = !!info.again;
    // step line: your moves against the level's shortest solution (info.best, when the game knows it)
    const best = info.best > 0 ? info.best : 0;
    const steps = best ? `${info.moves} 步，最少步数：${best}` : `${info.moves} 步`;
    // coins: earned this level and the purse; a doubled win shows "×2" (again = the dialog comes back after the video)
    const gain = again && coinGain && performance.now() - coinGain.t < 20000 ? coinGain : null; coinGain = null;
    const earned = info.coins || 0, doubled = again && !info.canDouble && earned > 0;
    const coinLine = info.coins === undefined ? '' : `<p class="coinl${doubled ? ' x2' : ''}" aria-label="得到 ${doubled ? earned * 2 : earned} 铜钱，现在共有 ${info.total} 铜钱"><span class="cg">${COIN}+<b>${doubled ? earned * 2 : earned}</b><i>翻倍</i></span><small>钱袋 <b>${gain ? info.total - gain.gained : info.total}</b></small></p>
      ${info.canDouble ? `<button class="dbl" data-act="double">${ADICON}看视频，铜钱翻倍</button>` : ''}`;
    const pet = reduce ? '' : Array.from({ length: 10 }, (_, k) => `<i class="pt" style="left:${5 + k * 9.6}%;background:${PETALS[k % PETALS.length]};--t:${4.2 + (k * 7 % 5) * .5}s;--d:${(k * .53) % 3}s;--x:${k % 2 ? 26 : -22}px"></i>`).join('');
    show(`<div class="leaves" aria-hidden="true">${pet}</div>
      <div class="cele" aria-hidden="true"><img src="${IMG}gift-closed.webp" alt=""></div>
      <h2>${st >= 3 ? '完美！' : st === 2 ? '不错呀～' : '继续努力！'}</h2>
      <div class="stars" role="img" aria-label="得到 ${st} 颗星，满分 3 颗">${[0, 1, 2].map(i => `<span class="st${i < st ? ' on' : ''}" style="--i:${i}">${STAR}</span>`).join('')}</div>
      <p class="steps">${steps}${help ? ` · <span class="nw">${help}</span>` : ''}</p>
      ${st < 3 ? '<p class="small">不用提示、不加挂绳，就能拿满 3 颗星</p>' : ''}
      ${info.last ? '<p>试玩版的关卡全部完成了，谢谢光临！</p>' : ''}
      ${coinLine}
      <div class="row"><button class="pbtn alt" data-act="replay">再玩一次</button>${info.last ? '<button class="pbtn" data-act="levels">全部关卡</button>' : '<button class="pbtn" data-act="next">下一关</button>'}</div>
      <div class="lnks"><button class="lnk" data-act="album">${BOOK}图鉴</button><button class="lnk" data-act="share">${SHARE}分享给好友</button></div>`, again ? 'win again' : 'win');
    if (again) {   // back from the video: no intro, no orchestra; count the doubled coins up if they just came in
      if (gain) coinRow($('card'), info.total - gain.gained, info.total, gain.gained);
      return;
    }
    buzz('heavy', [30, 60, 30]);
    // a little wind-chime orchestra: every voice once, low to high, then a soft chime per star
    [7, 0, 6, 1, 2, 4, 5, 3].forEach((c, k) => voice(c, k * .16, .7));
    { let k = 0; const tick = () => { if (k >= st || !isOpen()) return; voice(5, 0, .6, 1 + k * .5); k++; starT = setTimeout(tick, reduce ? 250 : 320); }; clearTimeout(starT); starT = setTimeout(tick, reduce ? 450 : 1500); }
  }
  // No legal moves left: no dialog, no text. The button that gets the player out lights up and gives a little hop:
  // one more cord (video), else undo, else restart. Screen readers still hear what happened.
  function stuck() {
    const S = lastS || {}, fix = S.dead && S.dead.fix, canUndo = !!(S.hist && S.hist.length);
    const id = fix === 'extra' && !S.extra ? 'tShelf' : canUndo ? 'tUndo' : 'tRestart';
    ['tShelf', 'tUndo', 'tRestart'].forEach(k => $(k).classList.toggle('need', k === id));
    if (!reduce) $(id).animate([{ translate: '0 0' }, { translate: '0 -9px', offset: .3 }, { translate: '0 0', offset: .6 }, { translate: '0 -4px', offset: .8 }, { translate: '0 0' }], { duration: 700, easing: 'ease-out', composite: 'add' });
    say(id === 'tShelf' ? '没路了，可以加一根挂绳' : id === 'tUndo' ? '没路了，可以撤销几步' : '没路了，可以重来这一关');
  }
  /* Cards the game asks for at level start (meet, teach) wait while the start screen or another dialog is up,
     and show once it is gone; a card meant for a level the player has already left is dropped. */
  let waiting = [];
  const busyScreen = () => !$('start').hidden || isOpen();
  function whenFree(f) {
    if (!busyScreen()) return f();
    waiting.push({ f, S: lastS });
  }
  function flushWaiting() {
    setTimeout(() => {
      if (busyScreen() || !waiting.length) return;
      const w = waiting.shift(); waiting = waiting.filter(x => x.S === lastS);
      if (w.S === lastS) w.f(); else flushWaiting();
    }, 60);
  }
  // First-time explanation of a level rule: 'seal' (封条挂绳) or 'hook' (专用挂钩).
  // onShown (optional) runs only when the card really opens, not while it waits or if it is dropped.
  function teach(kind, onShown) {
    if (busyScreen()) return whenFree(() => teach(kind, onShown));
    const S = lastS, R = S && S.rules;
    if (kind === 'seal') {
      const n = (R && Math.max(...R.seal)) || 2;
      const k = S && S.sh ? S.sh.flat().filter(o => !o.h).map(o => o.c) : [0, 1];
      show(`<h2>封条挂绳</h2><div class="teach"><div class="tseal"><span class="tb">${bellImg(k[0] || 0, 0)}</span><span class="tb">${bellImg(k[k.length - 1] || 1, 0)}</span><i class="sp a"></i><i class="sp b"></i><b class="stamp"><span>${n}</span></b></div></div>
        <p>贴着封条的挂绳先不能动：<br>上面的风铃取不下来，也挂不上去。</p><p class="small">红印上的数字是还要装好几串风铃。<br>数到 0，封条就揭开了。</p>
        <div class="row"><button class="pbtn" data-act="close">知道了</button></div>`, 'teachc');
    } else if (kind === 'link') {
      const tied = S && S.sh ? S.sh.flat().filter(o => o.t) : [], a = tied[0] ? tied[0].c : 0, b2 = tied[1] ? tied[1].c : 1;
      show(`<h2>连环铃</h2><div class="teach"><div class="tlink"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="th" vector-effect="non-scaling-stroke" d="M27,40 C27,84 73,92 73,66"/><path class="hl" vector-effect="non-scaling-stroke" d="M27,40 C27,84 73,92 73,66"/></svg>
        <span class="tb a">${bellImg(a, 0)}<i class="tk"></i></span><span class="tb b">${bellImg(b2, 0)}<i class="tk"></i></span></div></div>
        <p>红线牵着两只风铃：<br>被牵着的风铃取不下来。</p><p class="small">两头都露到最下面，红线就松开了。<br>同样的风铃可以挂在它下面。</p>
        <div class="row"><button class="pbtn" data-act="close">知道了</button></div>`, 'teachc');
    } else if (kind === 'lock') {
      const R2 = R && R.lock ? R.lock : [], li = R2.findIndex(c => c >= 0), c = li >= 0 ? R2[li] : 0;
      const k = S && S.sh && li >= 0 && S.sh[li] ? S.sh[li].filter(o => !o.h && TEAS[o.c]).map(o => o.c) : [];
      show(`<h2>风铃锁</h2><div class="teach"><div class="tlock"><span class="tb">${bellImg(k[0] != null ? k[0] : 1, 0)}</span><span class="tb">${bellImg(k[1] != null ? k[1] : 2, 0)}</span>
        <span class="lk"><b class="lkm">${bellImg(c, 0)}</b><img class="lkp" src="assets/img/ui/lock.webp" alt=""></span></div></div>
        <p>锁上画着哪种风铃，<br>就先装好一串那种，锁才会打开。</p><p class="small">打开前，这根挂绳不能取，也不能放。<br>现在要先装好一串${nm(c)}。</p>
        <div class="row"><button class="pbtn" data-act="close">知道了</button></div>`, 'teachc');
    } else if (kind === 'gold') {
      const k = S && S.sh ? S.sh.flat().filter(o => !o.h && TEAS[o.c]).map(o => o.c) : [];
      const c = k.length ? k[k.length - 1] : 0;
      show(`<h2>金铃</h2><div class="teach"><div class="tgold"><span class="tb">${bellImg(c, 0)}</span><span class="tb">${bellImg(c, 0)}</span><span class="tb g">${bellImg(Logic.GOLD, 0)}<b class="bd">百搭</b></span><span class="tb">${bellImg(c, 0)}</span></div></div>
        <p>金铃是百搭的：它能挂在任何风铃下面，<br>任何风铃也能挂在它下面。</p><p class="small">三只同种加金铃就算一串，<br>多出来的那只同种风铃，<br>不管压在哪里都会一起收走。<br>金铃用不用都行。</p>
        <div class="row"><button class="pbtn" data-act="close">知道了</button></div>`, 'teachc');
    } else if (kind === 'box') {
      const k = S && S.sh ? S.sh.flat().filter(o => !o.h).map(o => o.c) : [0];
      const c = k.length ? k[k.length - 1] : 0;
      show(`<h2>小盒子</h2><div class="teach"><div class="tbox"><span class="tb">${bellImg(c, 0)}</span><span class="tb">${bellImg(c, 0)}</span></div></div>
        <p>小盒子最多放 2 只<br>同一种风铃。</p><p class="small">走不通时，先把风铃放进去，<br>之后再拿出来。过关时它要是空的。</p>
        <div class="row"><button class="pbtn" data-act="close">知道了</button></div>`, 'teachc');
    } else {
      let t = R && R.only ? R.only.find(c => c >= 0) : -1; if (t == null || t < 0) t = 0;
      show(`<h2>专用挂钩</h2><div class="teach"><div class="thook"><i class="hk"></i><i class="hk"></i><span class="tag">${bellImg(t, 0)}</span></div></div>
        <p>玉色挂钩只挂小牌子上画的那种风铃。</p><p class="small">现在这根只挂${TEAS[t].z}。<br>挂上去以后，取下来和平常一样。</p>
        <div class="row"><button class="pbtn" data-act="close">知道了</button></div>`, 'teachc');
    }
    if (typeof onShown === 'function') onShown();   // the card is open now
  }
  /* First meeting with bells the player has not collected yet, before a level that brings them:
     one card per bell (picture, name, source, story); the last button "收进图鉴" sends them flying into the
     album button in the header. kinds: bell indexes; onDone (optional) runs after the last card. */
  function meet(kinds, onDone) {
    if (busyScreen()) return whenFree(() => meet(kinds, onDone));
    const ks = [...new Set(kinds)].filter(k => TEAS[k]);
    const done = () => { if (onDone) onDone(); };
    if (!ks.length) return done();
    let i = 0;
    const page = () => {
      const k = ks[i], b = TEAS[k], last = i === ks.length - 1;
      show(`<h2>新风铃</h2><div class="meetb"><div class="mi">${bellImg(k, 0)}</div></div><h3 class="mname">${b.z}</h3>` +
        (b.s ? `<p class="msrc">${b.s}</p>` : '') + `<p class="mstory">${b.t || ''}</p>` +
        (ks.length > 1 ? `<div class="mdots" aria-label="第 ${i + 1} 款，共 ${ks.length} 款">${ks.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>` : '') +
        `<div class="row"><button class="pbtn" data-meet>${last ? '收进图鉴' : '下一个'}</button></div>`, 'meet');
      setTimeout(() => voice(k, 0, .8), 120);
      $('card').querySelector('[data-meet]').addEventListener('click', e => { e.stopPropagation(); if (last) finish(); else { i++; page(); } });
    };
    const finish = () => {
      const from = $('card').querySelector('.meetb img').getBoundingClientRect(), ab = $('bAlbum'), to = ab.getBoundingClientRect();
      hide();
      const land = () => {
        ab.animate(reduce ? GLOW : [{ scale: 1 }, { scale: 1.3, offset: .35 }, { scale: 1 }], { duration: 520, easing: 'ease-out' });
        tone(PENTA[5] * 2, .6, .04, [[1, 1], [2.7, .2]], 'sine', 0); tone(PENTA[7] * 2, .7, .04, [[1, 1], [2.7, .2]], 'sine', .12);
        buzz('light', 12); done();
      };
      if (reduce || !to.width) return land();
      // every bell met flies into the album, one after another
      ks.forEach((k, n) => {
        const f = document.createElement('div'); f.className = 'mfly'; f.innerHTML = bellImg(k, 0);
        Object.assign(f.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
        document.body.appendChild(f);
        const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
        const an = f.animate([{ transform: 'none', opacity: 1 },
          { transform: `translate(${dx * .35}px,${dy * .2 - 40}px) scale(.8) rotate(-8deg)`, opacity: 1, offset: .4 },
          { transform: `translate(${dx}px,${dy}px) scale(.22) rotate(6deg)`, opacity: .9 }],
          { duration: 720, delay: n * 110, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'both' });
        an.onfinish = () => { f.remove(); if (n === ks.length - 1) land(); };
      });
    };
    page();
  }
  // Placeholder rewarded-ad screen; the game decides when the reward is granted. ms = ad length.
  function ad(what, ms) {
    show(`<h2>看段视频</h2><p>看完一段短视频，就能得到${tr(what)}。</p>
      <div class="adbox"><b>激励视频</b><br><small>占位演示：这里会播放平台的真实广告</small><div class="bar"><i id="adbar" style="transition-duration:${ms}ms"></i></div></div>
      <div class="row"><button class="pbtn alt" data-act="close">不看了</button></div>`);
    requestAnimationFrame(() => requestAnimationFrame(() => { const b = $('adbar'); if (b) b.style.width = '100%'; }));
  }
  // After the free uses a booster costs a video or coins. o: {what, booster: 'hint'|'undo'|'extra', cost, coins, enough}.
  // Closing buys nothing; the game hides the dialog, then plays the video or takes the coins.
  function pay(o) {
    const title = { hint: '再要一次提示', undo: '再撤销一步', extra: '加一根挂绳' }[o.booster] || `要${tr(o.what || '')}`;
    const lead = o.booster === 'extra' ? '多一根空挂绳，就有地方腾挪了。' : '免费的次数用完了。';
    const purseLine = o.enough ? `<p class="small cost">${COIN}花 ${o.cost} 铜钱（钱袋里有 ${o.coins}）</p>`
      : `<p class="small cost">${COIN}铜钱不够（要 ${o.cost}，只有 ${o.coins}）</p>`;
    show(`<h2>${title}</h2><p>${lead}<br>看段短视频，或者用铜钱换。</p>${purseLine}
      <div class="row"><button class="pbtn alt" data-act="payCoins" ${o.enough ? '' : 'disabled'} aria-label="花 ${o.cost} 铜钱${o.enough ? '' : '，铜钱不够'}">用铜钱</button><button class="pbtn" data-act="payAd" aria-label="看段视频">看视频</button></div>
      <button class="lnk" data-act="close">不用了</button>`, 'pay');
    const c = $('card'), cb = c.querySelector('[data-act="payCoins"]'), ab = c.querySelector('[data-act="payAd"]');
    cb.insertAdjacentHTML('beforeend', `<span class="badge coin" aria-hidden="true">${COIN}${o.cost}</span>`);
    ab.insertAdjacentHTML('beforeend', `<span class="badge ad" aria-hidden="true">${ADICON}</span>`);
    if (!o.enough) ab.focus({ preventScroll: true });
  }
  // Today's free new levels are used up. o: {level, limit, cost, coins, enough}. Closing opens nothing.
  function daily(o) {
    const purseLine = o.enough ? `<p class="small cost">${COIN}花 ${o.cost} 铜钱（钱袋里有 ${o.coins}）</p>`
      : `<p class="small cost">${COIN}铜钱不够（要 ${o.cost}，只有 ${o.coins}）</p>`;
    show(`<h2>今天玩够啦</h2><p>今天的 ${o.limit} 个新关卡玩过了，明天再送 ${o.limit} 关。<br>现在就想玩第 ${o.level} 关？看段视频或用铜钱换。</p>${purseLine}
      <div class="row"><button class="pbtn alt" data-act="dayCoins" ${o.enough ? '' : 'disabled'} aria-label="花 ${o.cost} 铜钱开第 ${o.level} 关${o.enough ? '' : '，铜钱不够'}">用铜钱</button><button class="pbtn" data-act="dayAd" aria-label="看段视频，开第 ${o.level} 关">看视频</button></div>
      <button class="lnk" data-act="close">明天再玩</button>`, 'pay');
    const c = $('card'), cb = c.querySelector('[data-act="dayCoins"]'), ab = c.querySelector('[data-act="dayAd"]');
    cb.insertAdjacentHTML('beforeend', `<span class="badge coin" aria-hidden="true">${COIN}${o.cost}</span>`);
    ab.insertAdjacentHTML('beforeend', `<span class="badge ad" aria-hidden="true">${ADICON}</span>`);
    if (!o.enough) ab.focus({ preventScroll: true });
  }
  // o: {count, unlocked, stars: {level: n}, current}
  // per: levels per chapter (10); with it the grid is grouped by chapter, each under its background's name
  function levels(o) {
    const btn = L => {
      const s = o.stars[L] || 0, locked = L > o.unlocked;
      const hard = o.hard ? !!o.hard[L] : !!(window.LEVELS && LEVELS[L - 1] && LEVELS[L - 1].hard);   // hard level: red 难 seal
      return `<button data-lv="${L}" ${locked ? 'disabled' : ''} class="${[o.current === L ? 'cur' : '', hard ? 'hard' : ''].join(' ').trim()}" aria-label="第 ${L} 关${hard ? '，难关' : ''}${locked ? '，未解锁' : s ? `，${s} 颗星` : ''}">${locked ? LOCK : L}<small>${s ? '★'.repeat(s) : ''}</small>${hard ? '<i class="hm" aria-hidden="true">难</i>' : ''}</button>`;
    };
    const per = o.per || o.count, groups = [];
    for (let a = 1, k = 0; a <= o.count; a += per, k++) {
      const ls = Array.from({ length: Math.min(per, o.count - a + 1) }, (_, j) => btn(a + j)).join('');
      const head = o.per ? `<h3 class="lvh${a > o.unlocked ? ' off' : ''}">第${CHN[k] || k + 1}章<small>${SCENES[k] ? SCENES[k].z : ''}</small></h3>` : '';
      groups.push(`<section data-ch="${k}">${head}<div class="lv">${ls}</div></section>`);
    }
    const left = lastS && lastS.dayLeft !== undefined ? lastS.dayLeft : (o.dayLeft !== undefined ? o.dayLeft : null);
    const dayLine = left === null ? '' : `<p class="small day">${left > 0 ? `今天还能免费玩 ${left} 个新关卡` : '今天的免费新关卡玩完了，玩过的关随时能重玩'}</p>`;
    show(`<h2>选关</h2>${$('bMap') ? `<button class="lvmap${marks0.map > 0 ? ' dot' : ''}" data-v="map">${MAPICON}游历图卷</button>` : ''}${dayLine}<div class="lvs">${groups.join('')}</div><div class="row"><button class="pbtn alt" data-act="close">关闭</button></div>`, 'levels');
    // open at the chapter of the current level
    const cur = $('card').querySelector('.lv .cur'), box = $('card').querySelector('.lvs');
    if (cur && box) box.scrollTop = cur.closest('section').offsetTop - box.offsetTop - 4;
    const lk = $('card').querySelector('.lvmap'); if (lk) lk.addEventListener('click', () => $('bMap').click());
  }

  /* ---------- album: every bell kind and background, collected or not ----------
     o: {bells: [{id, got, chapter}], scenes: [{id, got}], scene, auto}. A collected background is a
     [data-scene="N"] button; [data-scene="auto"] follows the chapter. The game re-opens the album after a pick. */
  function album(o) {
    const again = isOpen() && $('card').classList.contains('album'), keep = again ? $('card').querySelector('.alb').scrollTop : 0;
    const nb = o.bells.filter(b => b.got).length, ns = o.scenes.filter(x => x.got).length;
    const bells = o.bells.filter(b => TEAS[b.id]).map(b => b.got
      ? `<li><button class="ab" data-k="${b.id}" aria-label="${TEAS[b.id].z}${TEAS[b.id].s ? '，出处：' + TEAS[b.id].s : ''}">${bellImg(b.id, 0)}<span>${TEAS[b.id].z}</span></button></li>`
      : `<li><div class="ab no" aria-label="未收集，第${CHN[b.chapter] || b.chapter + 1}章">${bellImg(b.id, 0)}<span>第${CHN[b.chapter] || b.chapter + 1}章</span></div></li>`).join('');
    const scenes = o.scenes.filter(x => SCENES[x.id]).map(x => {
      const on = x.id === o.scene, name = SCENES[x.id].z.replace(/ · /g, '·');
      return x.got
        ? `<button class="as${on ? ' on' : ''}" data-scene="${x.id}" aria-pressed="${on}" aria-label="背景：${name}${on ? '，使用中' : ''}"><img src="${SCN}thumb-${x.id}.webp" alt=""><span>${name}</span>${on ? '<em>使用中</em>' : ''}</button>`
        : `<div class="as no" aria-label="背景：未解锁，第${CHN[x.id] || x.id + 1}章"><img src="${SCN}thumb-${x.id}.webp" alt="">${LOCK}<span>第${CHN[x.id] || x.id + 1}章解锁</span></div>`;
    }).join('');
    show(`<h2>图鉴</h2><div class="alb">
      <h3>风铃<small>${nb} / ${o.bells.length}</small></h3><p class="abi" aria-live="polite">点一下收集到的风铃，听听它的声音</p><ul class="abs">${bells}</ul>
      <h3>背景<small>${ns} / ${o.scenes.length}</small></h3><div class="ass">${scenes}</div>
      <button class="auto${o.auto ? ' on' : ''}" data-scene="auto" aria-pressed="${!!o.auto}"><i aria-hidden="true"></i>背景跟随章节自动换</button>
      </div><div class="row"><button class="pbtn alt" data-act="close">关闭</button></div>`, 'album');
    if (again) { const c = $('card'); c.getAnimations().forEach(a => a.finish()); c.querySelector('.alb').scrollTop = keep; }
    // tap a collected bell: hear it and read where it comes from
    $('card').querySelector('.abs').addEventListener('click', e => {
      const btn = e.target.closest('.ab[data-k]'); if (!btn) return;
      const k = +btn.dataset.k, t = TEAS[k], cap = $('card').querySelector('.abi');
      $('card').querySelectorAll('.ab.on').forEach(x => x.classList.remove('on')); btn.classList.add('on');
      cap.innerHTML = `<b>${t.z}</b>${t.s ? `<span>${t.s}</span>` : ''}`;
      voice(k, 0, .7);
    });
  }

  /* ---------- journey map (游历图卷): eleven stops on a painted hand-scroll, one per chapter ----------
     o: {chapters: [{from, to, won, stars, chest: 'lock'|'ready'|'open', coins}], current, unlocked}.
     A stop is the view's own button (no data-lv): it picks the stop and shows its line under the map, where
     [data-lv="N"] plays it. A ready gift box is [data-act="chest"][data-ch="i"]; the game answers with chest(). */
  const JPOS = [[23.4, 86.3], [74.2, 78.3], [22.4, 72.5], [79.2, 65.7], [21.0, 59.1], [79.4, 50.9], [22.3, 44.8], [75.3, 36.8], [22.5, 31.0], [77.5, 23.4], [26.4, 13.3]];
  let jSel = -1, jLast = null, jBusy = 0, jWait = null, marks0 = { map: 0, goals: 0 };
  function journey(o) {
    if (performance.now() < jBusy) { jWait = o; return; }   // a box is still opening: redraw after it
    const again = isOpen() && $('card').classList.contains('journey');
    jLast = o;
    const ch = o.chapters, unl = o.unlocked || 0;
    const cur = Math.max(0, ch.findIndex(c => o.current >= c.from && o.current <= c.to));
    if (!again || jSel < 0 || jSel >= ch.length) jSel = cur;
    const open = i => i <= cur || ch[i].won > 0 || (unl && ch[i].from <= unl);
    const stops = ch.map((c, i) => {
      const p = JPOS[i]; if (!p) return '';
      const st = !open(i) ? 'lock' : c.won >= c.to - c.from + 1 ? 'done' : 'on';
      const name = SCENES[i] ? SCENES[i].z : '';
      const n = c.to - c.from + 1, side = p[0] < 50 ? 1 : -1;
      const box = c.chest === 'ready'
        ? `<button class="jbox ready" data-act="chest" data-ch="${i}" style="left:${p[0] + side * 10.6}%;top:${p[1] - .6}%" aria-label="第${CHN[i]}章礼盒，可以打开"><img src="assets/img/chime/gift-closed.webp" alt=""></button>`
        : `<i class="jbox ${c.chest === 'open' ? 'open' : 'lock'}" data-ch="${i}" style="left:${p[0] + side * 10.6}%;top:${p[1] - .6}%" aria-hidden="true"><img src="assets/img/chime/gift-${c.chest === 'open' ? 'open' : 'closed'}.webp" alt=""></i>`;
      return `<button class="js ${st}${i === jSel ? ' sel' : ''}${i === cur ? ' cur' : ''}" data-c="${i}" style="left:${p[0]}%;top:${p[1]}%;--p:${Math.round(c.won / n * 100)}" aria-label="第${CHN[i]}章 ${name}${st === 'lock' ? '，未到' : `，过了 ${c.won} / ${n} 关，${c.stars} 颗星`}">
        <img src="${SCN}thumb-${i}.webp" alt="">${st === 'lock' ? LOCK : st === 'done' ? '<i class="ok" aria-hidden="true"></i>' : ''}</button>${box}`;
    }).join('');
    const pc = JPOS[cur], me = pc ? `<i class="jme" style="left:${pc[0]}%;top:${pc[1]}%" aria-hidden="true">${bellImg(0, 0)}</i>` : '';
    show(`<h2>游历图卷</h2><div class="jmap"><img class="jbg" src="assets/img/ui/map.webp" alt="">${stops}${me}</div>
      <div class="jinfo" aria-live="polite"></div><button class="jx" data-act="close" aria-label="关闭">${XICON}</button>`, 'journey');
    if (again) $('card').getAnimations().forEach(a => a.finish());
    jInfo();
    $('card').querySelector('.jmap').addEventListener('click', e => {
      const b = e.target.closest('.js'); if (!b) return;
      jSel = +b.dataset.c;
      $('card').querySelectorAll('.js.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel');
      jInfo(); tone(PENTA[jSel % 5] * 2, .5, .04, [[1, 1], [2.7, .15]], 'sine');
    });
  }
  function jInfo() {
    const o = jLast, i = jSel, c = o && o.chapters[i], el = $('card').querySelector('.jinfo'); if (!c || !el) return;
    const n = c.to - c.from + 1, cur = o.chapters.findIndex(x => o.current >= x.from && o.current <= x.to);
    const unl = o.unlocked || 0, open = i <= Math.max(0, cur) || c.won > 0 || (unl && c.from <= unl);
    const name = SCENES[i] ? SCENES[i].z : '';
    // the level to play here: the one in progress, else the first not yet won, else the chapter's first
    let lv = c.from;
    if (o.current >= c.from && o.current <= c.to) lv = o.current;
    else if (c.won < n) lv = Math.min(c.to, c.from + c.won, unl ? Math.max(c.from, unl) : 1e9);
    const box = c.chest === 'open' ? '礼盒已打开' : c.chest === 'ready' ? `礼盒可以打开了 · ${COIN}${c.coins}` : `过完 ${n} 关开礼盒 · ${COIN}${c.coins}`;
    el.innerHTML = `<div class="jt"><b>第${CHN[i]}章 · ${name}</b>
      <small>${open ? `过了 ${c.won} / ${n} 关 · <span class="sv">★</span> ${c.stars} / ${n * 3}` : `第 ${c.from} 关开始`}</small><small>${box}</small></div>
      ${open ? `<button class="pbtn" data-lv="${lv}">${lv === o.current ? '继续' : c.won >= n ? '重玩' : '去玩'}</button>` : `<span class="jlk">${LOCK}未到</span>`}`;
    fit(el);
  }
  // o: {ch, coins, total}: a chapter's gift box opens on the map. Redraws wait until it has finished.
  function chest(o) {
    const c = $('card'), b = isOpen() && c.classList.contains('journey') && c.querySelector(`.jbox[data-ch="${o.ch}"]`);
    purse(o.total, true);
    [0, 2, 4, 5, 7].forEach((k, j) => tone(PENTA[k % 5] * (k > 4 ? 4 : 2), .7, .045, [[1, 1], [2.7, .15]], 'sine', j * .08));
    if (window.Platform && Platform.vibrate) Platform.vibrate('light');
    if (!b) { toast(`礼盒打开了：${o.coins} 铜钱`); return; }
    jBusy = performance.now() + (reduce ? 700 : 1500);
    b.classList.remove('ready'); b.classList.add('opening'); b.disabled = true;
    b.innerHTML = `<img src="assets/img/chime/gift-open.webp" alt=""><img class="lid" src="assets/img/chime/gift-lid.webp" alt="">`;
    coinBurst(b, o.coins);
    setTimeout(() => { jBusy = 0; const w = jWait; jWait = null; if (w && isOpen() && $('card').classList.contains('journey')) journey(w); }, reduce ? 700 : 1500);
  }
  // coins spray out of el and "+N" floats up; fixed to the page so a redraw of the dialog doesn't cut it
  function coinBurst(el, n) {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 3;
    const t = document.createElement('div'); t.className = 'cplus'; t.innerHTML = `${COIN}+${n}`;
    t.style.left = x + 'px'; t.style.top = y + 'px'; document.body.appendChild(t);
    setTimeout(() => t.remove(), 1400);
    if (reduce) return;
    for (let k = 0; k < 9; k++) {
      const c = document.createElement('i'); c.className = 'cfly'; c.innerHTML = COIN;
      c.style.left = x + 'px'; c.style.top = y + 'px'; document.body.appendChild(c);
      const a = -Math.PI / 2 + (k - 4) * .32, d = 46 + Math.random() * 30;
      c.animate([{ translate: '-50% -50%', scale: .4, opacity: 1 },
        { translate: `calc(-50% + ${Math.cos(a) * d}px) calc(-50% + ${Math.sin(a) * d}px)`, scale: 1, opacity: 1, offset: .55 },
        { translate: `calc(-50% + ${Math.cos(a) * d * 1.1}px) calc(-50% + ${Math.sin(a) * d + 40}px)`, scale: .8, opacity: 0 }],
        { duration: 900 + k * 25, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => c.remove();
    }
  }

  /* ---------- daily goals (每日小目标) ----------
     o: {list: [{text, have, need, coins, done, got}], box: {coins, ready, got}, canDouble}.
     Claims are [data-act="goal"][data-g="i"], [data-act="goalBox"], [data-act="goalDouble"] (video). */
  let gLast = null;
  function goals(o) {
    const again = isOpen() && $('card').classList.contains('goals');
    gLast = o;
    const rows = o.list.map((g, i) => {
      const have = Math.min(g.have, g.need), pct = Math.round(have / g.need * 100);
      const right = g.got ? `<span class="gok">已领</span>`
        : g.done ? `<button class="gbtn" data-act="goal" data-g="${i}" aria-label="领取 ${g.coins} 铜钱">领${COIN}${g.coins}</button>`
        : `<span class="gc">${COIN}${g.coins}</span>`;
      return `<li class="${g.done ? 'done' : ''}${g.got ? ' got' : ''}"><div class="gt"><b>${g.text}</b>
        <span class="gbar" aria-hidden="true"><i style="width:${pct}%"></i></span><small>${have} / ${g.need}</small></div>${right}</li>`;
    }).join('');
    const b = o.box || {}, nGot = o.list.filter(g => g.got).length;
    const boxAct = b.got ? (o.canDouble ? `<button class="gbtn" data-act="goalDouble" aria-label="看段视频，再得 ${b.coins} 铜钱">${ADICON}翻倍</button>` : `<span class="gok">明天再来</span>`)
      : b.ready ? `<button class="gbtn" data-act="goalBox">开礼盒</button>` : `<span class="gc">${nGot} / ${o.list.length}</span>`;
    const boxT = b.got ? '礼盒已打开' : b.ready ? '今日礼盒到啦' : '三个都领完，开礼盒';
    const boxS = b.got ? (o.canDouble ? `看视频再得${COIN}${b.coins}` : `得到${COIN}${b.coins}`) : `${COIN}${b.coins}`;
    show(`<h2>今日小目标</h2><p class="small">每天零点换一组新目标</p><ul class="gl">${rows}</ul>
      <div class="gbox${b.ready && !b.got ? ' ready' : ''}${b.got ? ' got' : ''}"><img src="assets/img/chime/gift-${b.got ? 'open' : 'closed'}.webp" alt="">
        <div class="gt"><b>${boxT}</b><small>${boxS}</small></div>${boxAct}</div>
      <div class="row"><button class="pbtn alt" data-act="close">关闭</button></div>`, 'goals');
    const c = $('card');
    if (again) c.getAnimations().forEach(a => a.finish());
    const f = c.querySelector('.gbtn'); if (f) f.focus({ preventScroll: true });
  }
  // o: {map, goals}: how many things wait to be claimed; a red dot on their buttons
  function marks(o) {
    marks0 = { map: o.map || 0, goals: o.goals || 0 };
    [['bGoals', 'goals'], ['sGoals', 'goals'], ['sMap', 'map']].forEach(([id, k]) => { const e = $(id); if (e) e.classList.toggle('dot', marks0[k] > 0); });
    const lk = isOpen() && $('card').querySelector('.lvmap'); if (lk) lk.classList.toggle('dot', marks0.map > 0);
  }

  /* ---------- "收进图鉴": a small banner when a bell kind or a background is collected ---------- */
  const unlockQ = []; let unlockBusy = false;
  function unlock(o) {
    const bell = o.kind === 'bell';
    if (bell ? !TEAS[o.id] : !SCENES[o.id] || o.id === 0) return;   // the first background is there from the start
    // a bell is collected when its first string is served: wait until its gift box has flown
    const wait = bell ? Math.max(1400, busyUntil - performance.now() - 300) : 700;
    setTimeout(() => { unlockQ.push(o); nextUnlock(); }, wait);
  }
  function nextUnlock() {
    if (unlockBusy || !unlockQ.length) return;
    unlockBusy = true;
    const o = unlockQ.shift(), bell = o.kind === 'bell';
    const el = document.createElement('div'); el.className = 'unl' + (bell ? '' : ' sc'); el.setAttribute('role', 'status');
    el.innerHTML = (bell ? bellImg(o.id, 0) : `<img src="${SCN}thumb-${o.id}.webp" alt="">`) +
      `<span><small>${bell ? '新风铃 · 收进图鉴' : '新背景 · 收进图鉴'}</small><b>${bell ? TEAS[o.id].z : SCENES[o.id].z}</b></span>`;
    document.body.appendChild(el);
    if (bell) voice(o.id, .05, .6);
    else [0, 2, 4].forEach((c, k) => tone(PENTA[c] * 2, .6, .03, [[1, 1], [2.7, .15]], 'sine', k * .09));
    setTimeout(() => { el.classList.add('out'); }, reduce ? 1800 : 2200);
    setTimeout(() => { el.remove(); unlockBusy = false; nextUnlock(); }, reduce ? 1900 : 2600);
  }

  /* ---------- placeholder interstitial (web only; the platform closes it after ms, or [data-act="close"]) ---------- */
  function interstitial(ms) {
    show(`<h2>休息一下</h2><div class="adbox inter"><b>插屏广告</b><br><small>占位演示：这里会显示平台的插屏广告</small><div class="bar"><i id="adbar" style="transition-duration:${ms}ms"></i></div></div>
      <div class="row"><button class="pbtn alt" data-act="close">关闭</button></div>`, 'inter');
    requestAnimationFrame(() => requestAnimationFrame(() => { const b = $('adbar'); if (b) b.style.width = '100%'; }));
  }

  /* ---------- backgrounds (one per chapter; the album can pick another) ----------
     Scene 0 is the layered dusk garden in index.html (its wisteria and maple sway, clouds drift, the lake glints).
     Scenes 1-10 are one painted picture each (assets/img/scene/scene-N.webp); every scene has its own moving
     particles on the canvas: petals, fireflies, maple or ginkgo leaves, snow, willow fluff, lantern sparks or kiln embers. */
  const SCENES = [
    { z: '晚霞荷塘', fx: 'dusk' },
    { z: '春 · 桃花渡', fx: 'peach' },
    { z: '夏 · 萤火竹林', fx: 'firefly' },
    { z: '秋 · 枫林古寺', fx: 'maple' },
    { z: '冬 · 雪中梅园', fx: 'snow' },
    { z: '元宵 · 灯会', fx: 'lantern' },
    { z: '礼乐 · 编钟台', fx: 'gold' },        // chapter 7: ritual bells, golden morning, light motes
    { z: '宫苑 · 御花园', fx: 'peony' },       // chapter 8: palace garden, peony petals
    { z: '寺塔 · 古刹晨钟', fx: 'ginkgo' },    // chapter 9: mountain pagoda at dawn, ginkgo leaves
    { z: '行旅 · 杨柳古渡', fx: 'catkin' },    // chapter 10: willow ferry under the moon, willow fluff
    { z: '名窑 · 青瓷窑坊', fx: 'ember' }      // chapter 11: kiln village at sunset, kiln embers
  ];
  const SCN = 'assets/img/scene/';
  let sceneNow = 0, FX = 'dusk', respawn = () => {};
  function setScene(n) {
    n = SCENES[n] ? +n : 0; if (n === sceneNow) return;
    sceneNow = n; FX = SCENES[n].fx;
    const sky = document.querySelector('.sky'), img = $('sceneBg');
    if (n) { img.src = `${SCN}scene-${n}.webp`; img.alt = ''; }
    const go = () => { sky.dataset.scene = n; respawn(); };
    if (n && !img.complete) img.onload = go; else go();
  }

  /* ---------- the moving background: particles on a canvas (the foliage sway and clouds are CSS) ---------- */
  function petalsBg() {
    const cv = $('petals'); if (!cv || reduce) return;
    const g = cv.getContext('2d'); let W = 0, H = 0, dpr = 1, last = 0, t = 0;
    // the canvas keeps the tallest height seen at this width, so browser bars sliding in and out never clear it
    const size = () => {
      const w = innerWidth, h = innerHeight;
      if (w === W && h <= H) return;
      if (w !== W) H = 0;
      dpr = Math.min(2, devicePixelRatio || 1); W = w; H = Math.max(H, h);
      cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
    };
    size(); addEventListener('resize', size);
    const R = Math.random, P = [];
    const COUNT = { dusk: 16, peach: 20, firefly: 22, maple: 14, snow: 46, lantern: 26, gold: 20, peony: 16, ginkgo: 14, catkin: 26, ember: 22 };
    // kinds of particle: petal (ellipse), leaf (5-point maple leaf), fan (ginkgo leaf), glow (soft light dot), flake (snow, willow fluff)
    const spawn = (p, first) => {
      const y0 = first ? R() * H : -20 - R() * 60;
      if (FX === 'firefly') return Object.assign(p, { k: 'glow', x: R() * W, y: H * (.3 + R() * .7), vx: (R() - .5) * 14, vy: (R() - .5) * 10,
        ph: R() * 6.3, sp: .6 + R() * 1.4, s: 1.6 + R() * 1.6, col: R() < .7 ? '#e8ff8a' : '#fff2a0', a: 1, life: 6 + R() * 8 });
      if (FX === 'lantern') return Object.assign(p, { k: 'glow', x: R() * W, y: first ? R() * H : H + 20 + R() * 40, vx: 0, vy: -(10 + R() * 18),
        ph: R() * 6.3, sp: .5 + R(), s: 1.3 + R() * 2, col: R() < .6 ? '#ffc56a' : '#ff8a4a', a: 1, life: 99 });
      if (FX === 'ember') return Object.assign(p, { k: 'glow', x: W * (.1 + R() * .9), y: first ? R() * H : H + 20 + R() * 40, vx: (R() - .3) * 8, vy: -(14 + R() * 22),
        ph: R() * 6.3, sp: .8 + R() * 1.4, s: .8 + R() * 1.3, col: ['#ffb04a', '#ff7a3a', '#ffd27a'][R() * 3 | 0], a: 1, life: 99 });
      if (FX === 'gold') return Object.assign(p, { k: 'glow', x: R() * W, y: first ? R() * H : H + 20, vx: (R() - .5) * 6, vy: -(3 + R() * 6),
        ph: R() * 6.3, sp: .3 + R() * .6, s: 1 + R() * 1.6, col: R() < .6 ? '#ffe6a0' : '#fff6d8', a: 1, life: 99 });
      if (FX === 'catkin') return Object.assign(p, { k: 'flake', x: R() * W, y: y0, vy: 5 + R() * 9, ph: R() * 6.3, sp: .3 + R() * .6,
        s: 1.4 + R() * 1.6, col: '#fffaf0', a: .45 + R() * .4, w: 1.6 });
      if (FX === 'snow') return Object.assign(p, { k: 'flake', x: R() * W, y: y0, vy: 12 + R() * 22, ph: R() * 6.3, sp: .4 + R() * .8,
        s: 1.2 + R() * 2.4, col: '#ffffff', a: .5 + R() * .45, rot: 0, vr: 0 });
      if (FX === 'ginkgo') return Object.assign(p, { k: 'fan', x: W * (R() * 1.1 - .05), y: y0, vy: 16 + R() * 18, ph: R() * 6.3, sp: .8 + R() * 1.2,
        rot: R() * 6.3, vr: (R() - .5) * 2.4, s: 5 + R() * 2.6, col: ['#f4c542', '#f7d863', '#e8a92c'][R() * 3 | 0], a: .65 + R() * .3 });
      const maple = FX === 'maple' || (FX === 'dusk' && R() < .35);
      const col = FX === 'peach' ? ['#ffc4d6', '#ffb0c8', '#fff0f4'][R() * 3 | 0]
        : FX === 'peony' ? ['#ff9fbd', '#ffc2d4', '#fff4f7', '#f784a8'][R() * 4 | 0]
        : FX === 'maple' ? ['#e8502e', '#f08a3a', '#f2b33c', '#c8372a'][R() * 4 | 0]
        : maple ? PETALS[2 + (R() * 2 | 0)] : PETALS[R() < .5 ? 0 : 1];
      return Object.assign(p, { k: maple ? 'leaf' : 'petal', x: FX === 'dusk' ? (maple ? W * (.7 + R() * .35) : W * (R() * .45 - .05)) : W * (R() * 1.1 - .05), y: y0,
        vy: 14 + R() * 20, ph: R() * 6.3, sp: .8 + R() * 1.2, rot: R() * 6.3, vr: (R() - .5) * 2, s: (maple ? 5 : 3.2) + R() * 2.4, col, a: .55 + R() * .35 });
    };
    respawn = () => { P.length = 0; for (let k = 0; k < COUNT[FX]; k++) P.push(spawn({}, true)); };
    respawn();
    const leaf = (s) => { g.beginPath(); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 5; g.lineTo(Math.cos(a) * s, Math.sin(a) * s); g.lineTo(Math.cos(a + .63) * s * .45, Math.sin(a + .63) * s * .45); } g.closePath(); g.fill(); };
    function frame(ts) {
      requestAnimationFrame(frame);
      if (document.hidden || ts - last < 32) return;     // about 30 fps is plenty for drifting petals
      const dt = Math.min(.1, (ts - last) / 1000 || .03); last = ts; t += dt;
      const wind = Math.sin(t * .23) * 14 + Math.sin(t * .71) * 8;   // a slow breeze that changes direction
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      P.forEach(p => {
        if (p.k === 'glow') {
          // fireflies wander and blink; lantern sparks rise and flicker
          p.x += (p.vx + Math.sin(p.ph + t * p.sp) * 12) * dt; p.y += (p.vy + Math.cos(p.ph + t * p.sp * .8) * 6) * dt; p.life -= dt;
          if (p.life < 0 || p.y < -30 || p.y > H + 60 || p.x < -30 || p.x > W + 30) spawn(p);
          const blink = FX === 'firefly' ? Math.max(0, Math.sin(p.ph + t * p.sp * 2.2))
            : FX === 'gold' ? .4 + .35 * Math.sin(p.ph + t * p.sp * 2) : .65 + .35 * Math.sin(p.ph + t * 7);
          g.globalCompositeOperation = 'lighter';
          const r = p.s * 5, gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          gr.addColorStop(0, p.col); gr.addColorStop(.25, p.col + '88'); gr.addColorStop(1, p.col + '00');
          g.globalAlpha = blink; g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, 6.3); g.fill();
          g.globalCompositeOperation = 'source-over'; return;
        }
        if (p.k === 'flake') {
          p.x += (wind * (p.w || .6) + Math.sin(p.ph + t * p.sp) * 10) * dt; p.y += p.vy * dt;
          if (p.y > H + 10 || p.x < -20 || p.x > W + 20) spawn(p);
          g.globalAlpha = p.a; g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 6.3); g.fill(); return;
        }
        p.x += (wind + Math.sin(p.ph + t * p.sp) * 16) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.y > H + 20 || p.x < -40 || p.x > W + 40) spawn(p);
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.globalAlpha = p.a; g.fillStyle = p.col;
        if (p.k === 'leaf') leaf(p.s);
        else if (p.k === 'fan') { g.beginPath(); g.moveTo(0, p.s * .7); g.arc(0, p.s * .7, p.s * 1.25, -2.4, -.74); g.closePath(); g.fill(); }
        else { g.beginPath(); g.ellipse(0, 0, p.s, p.s * .62, 0, 0, 6.3); g.fill(); }
        g.restore();
      });
      g.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  }
  petalsBg();

  /* ---------- start screen (pure UI) ---------- */
  $('scene').innerHTML = `<div class="rod"></div>${[0, 5, 3, 4, 1].map((c, k) => `<div class="sb" style="--k:${k};--odd:${k % 2}"><i></i><b class="knot"></b><span class="sbl"><b class="hk"></b>${bellImg(c, 0)}</span><span class="sbl"><b class="hk"></b>${bellImg([6, 2, 7, 0, 5][k], 0)}</span></div>`).join('')}`;
  $('scene').querySelectorAll('.sb').forEach((e, k) => e.addEventListener('click', () => { wake(); voice([0, 5, 3, 4, 1][k]); ring(e, 14); if (!reduce) e.animate([{ rotate: '0deg' }, { rotate: '12deg' }, { rotate: '-7deg' }, { rotate: '0deg' }], { duration: 900 }); }));
  function closeStart() {
    const s = $('start'); if (s.hidden) return;
    wake();
    document.body.classList.remove('home');
    s.classList.add('out'); setTimeout(() => { s.hidden = true; s.classList.remove('out'); flushWaiting(); }, 340);
  }
  // body.home hides the board while the start screen (which lets the moving garden show through) is up
  function openStart() { document.body.classList.add('home'); $('start').hidden = false; fit($('start')); $('sPlay').focus({ preventScroll: true }); }
  $('sPlay').addEventListener('click', closeStart);
  $('sLevels').addEventListener('click', () => { closeStart(); $('bLevels').click(); });
  $('bHome').addEventListener('click', openStart);
  $('sAlbum').addEventListener('click', () => { closeStart(); $('bAlbum').click(); });
  if ($('sMap')) $('sMap').addEventListener('click', () => { closeStart(); $('bMap').click(); });
  if ($('sGoals')) $('sGoals').addEventListener('click', () => { closeStart(); $('bGoals').click(); });

  return { TEAS, BELLS: TEAS, SCENES, teachKinds: ['seal', 'hook', 'link', 'box', 'lock', 'gold'], reduce, journey, chest, goals, marks, render, resetBoard, shake, toast, served, show, hide, isOpen, win, stuck, ad, pay, daily, teach, meet, levels, album, unlock, interstitial, coins, setMuted, wake, sfx };
})();
