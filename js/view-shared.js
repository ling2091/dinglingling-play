// Owner: UI. Data and code shared by both views: js/view.js (web, DOM) and js/view-canvas.js (WeChat, Canvas 2D).
// No DOM here: bell kinds and their stories, background list, text table, journey stop positions,
// the WebAudio bell synth and the drifting background particles.
window.ViewShared = (() => {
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
  const isGold = c => typeof Logic !== 'undefined' && c === Logic.GOLD;
  const nm = c => isGold(c) ? '金铃' : TEAS[c] ? TEAS[c].z : '风铃';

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
  const CHN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
  const PETALS = ['#c9a0ec', '#b083de', '#e86a4a', '#f08a5a', '#f3b6cf'];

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

  /* ---------- journey map (游历图卷): eleven stops on a painted hand-scroll, one per chapter ----------
     o: {chapters: [{from, to, won, stars, chest: 'lock'|'ready'|'open', coins}], current, unlocked}.
     A stop is the view's own button (no data-lv): it picks the stop and shows its line under the map, where
     [data-lv="N"] plays it. A ready gift box is [data-act="chest"][data-ch="i"]; the game answers with chest(). */
  const JPOS = [[23.4, 86.3], [74.2, 78.3], [22.4, 72.5], [79.2, 65.7], [21.0, 59.1], [79.4, 50.9], [22.3, 44.8], [75.3, 36.8], [22.5, 31.0], [77.5, 23.4], [26.4, 13.3]];

  /* ---------- sound: a tiny WebAudio synth; every bell kind has its own voice ----------
     Synth(makeContext): makeContext() returns a new AudioContext (web) or wx.createWebAudioContext() (WeChat). */
  function Synth(makeContext) {
  let ac = null, master = null, muted = false;
  function wake() {
    if (!ac && !muted) {
      try {
        ac = makeContext();
        // a gentle limiter so a whole chord of bells never clips
        const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
        master = ac.createGain(); master.gain.value = .9; master.connect(comp); comp.connect(ac.destination);
      } catch (e) { ac = null; }
    }
    // iOS leaves the context 'interrupted' (not 'suspended') after a call, a lock or an app switch
    if (ac && ac.state !== 'running' && ac.state !== 'closed' && ac.resume) { try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  }
  // WeChat on iOS 17.5+: a context from before the app went to the background stays silent; make a new one
  function reset() { try { if (ac && ac.close) ac.close(); } catch (e) {} ac = null; master = null; }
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
  // the note of cord number d counted from mi (E4) up, on the Chinese pentatonic scale
  const harpNote = d => 261.63 * Math.pow(2, (12 * Math.floor(d / 5) + PST[d % 5]) / 12);
  // f = the cord's note; c = the bell kind on it (its timbre), or null for an empty cord
  function pluckF(f, c, w = 0, v = 1) {
    const V = c != null && (isGold(c) ? VOICE[12] : VOICE[c]);
    if (V) V(f / (V.reg || 1), w, v);
    else tone(f, .9, .06 * v, [[1, 1], [2, .3], [3, .12]], 'triangle', w);   // an empty cord: a soft string
  }
  const cloth = (w = 0) => { tone(180, .18, .08, [[1, 1], [2.2, .2]], 'triangle', w); noise(.08, .05, w, 900); };
  return { wake, reset, tone, noise, voice, pluckF, harpNote, cloth, PENTA, VOICE,
    setMuted(m) { muted = !!m; }, get muted() { return muted; }, get ready() { return !!ac; } };
  }

  return { TEAS, isGold, nm, ZH, tr, CHN, PETALS, SCENES, JPOS, Synth };
})();
