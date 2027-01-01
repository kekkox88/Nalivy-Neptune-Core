/* Nalivy Core — external audio extension for Nalivy Modular Edition.
 * Based on Aura Eclipse · Nuvola (GPL-3.0), by kekkox88 and contributors.
 * YouTube Music / YouTube Video part: YouTube Music Download Helper, Copyright (C) 2026 y-exe,
 * SPDX-License-Identifier: GPL-3.0-only.
 *
 * Sources kept (only these):
 *   Deezer   -> HQ (FLAC) + lossy (MP3), Eclipse personal manifests
 *   Tido     -> HQ (FLAC) + lossy (AAC) (Tidal catalogue; Monochrome fallback)
 *   NetEase  -> HQ (FLAC) + lossy (AAC/MP3)
 *   JioSaavn -> lossy AAC/MP3
 *   YTM/YTV  -> lossy AAC and OPUS
 *
 * Source code of the full derivative: GPL-3.0. See LICENSE and README.md.
 */
/* Addon version; tools/build_nalivy_core.py checks it against manifest.json. */
var NC_VERSION = '1.3.61';
/* Light counters exposed by the status hook (diagnostics without debug logs). */
var NC_COUNTERS = { audio: 0, cacheHit: 0, miss: 0, laneMiss: 0, hostError: 0, budgetOut: 0, rescue: 0, qualityUpgrade: 0, rateLimited: 0, retryAfter: 0, lyrics: 0, lyricsHit: 0 };
// Start time of the current audio-source call: a prefetched lane search is valid only in that call.
var NC_CALL_START = 0;
var NC_DEV_WRITE = function (message) {
  try {
    var on = myspoti.settings.get('debugLogs');
    if (on === true || String(on) === 'true') myspoti.log('[Nalivy Core] ' + String(message).slice(0, 420));
  } catch (ignored) {}
};
// Always written to the log (no debugLogs setting needed): the [NC-LANES] tuning line.
var NC_LOG_ALWAYS = function (message) {
  try { myspoti.log(String(message).slice(0, 600)); } catch (ignored) {}
};
function txt(x) { return String(x == null ? '' : x); }
function norm(x) {
  var s = txt(x).toLowerCase();
  try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (ignored) {}
  return s.replace(/[^a-z0-9]+/g, ' ').trim();
}

// Romanizzazione per il matching cross-script: pinyin (6722 hanzi comuni semplificati/tradizionali,
// dati Unihan kMandarin), traslitterazione cirillica (russo/ucraino/serbo/bulgaro), kana->romaji
// e hangul->Revised Romanization.
// Usata da NALIVY_CORE_MATCH (Deezer/Tido/NetEase/JioSaavn) e dal matching YTM (crossScript/score).
var NC_TRANSLIT = (function () {
  var PY_SYL = 'a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou chu chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo da dai dan dang dao de deng di dian diao die ding diu dong dou du duan dui dun duo e en er fa fan fang fei fen feng fou fu ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu long lou lu luan lue lun luo ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu na nai nan nang nao ne nei nen neng ng ni nian niang niao nie nin ning niu nong nou nu nuan nue nuo o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun ran rang rao re ren reng ri rong rou ru ruan rui run ruo sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo wa wai wan wang wei wen weng wo wu xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo'.split(' ');
  var PY_DATA = '啊00阿00埃01挨01哎01唉01哀01皑01癌01蔼01矮01艾01碍01爱01隘01鞍02氨02安02俺02按02暗02岸02胺02案02肮03昂03盎03凹04敖04熬04翱04袄04傲04奥04懊04澳04芭05捌05扒05叭05吧05笆05八05疤05巴05拔05跋05靶05把05耙05坝05霸05罢05爸05白06柏06百06摆06佰06败06拜06稗06斑07班07搬07扳07般07颁07板07版07扮07拌07伴07瓣07半07办07绊07邦08帮08梆08榜08膀08绑08棒08磅08蚌08镑08傍08谤08苞09胞09包09褒09剥0j薄09雹09保09堡09饱09宝09抱09报09暴09豹09鲍09爆09杯0a碑0a悲0a卑0a北0a辈0a背0a贝0a钡0a倍0a狈0a备0a惫0a焙0a被0a奔0b苯0b本0b笨0b崩0c绷0c甭0c泵0c蹦0c迸0c逼0d鼻0d比0d鄙0d笔0d彼0d碧0d蓖0d蔽0d毕0d毙0d毖0d币0d庇0d痹0d闭0d敝0d弊0d必0d辟6i壁0d臂0d避0d陛0d鞭0e边0e编0e贬0e扁0e便0e变0e卞0e辨0e辩0e辫0e遍0e标0f彪0f膘0f表0f鳖0g憋0g别0g瘪0g彬0h斌0h濒0h滨0h宾0h摈0h兵0i冰0i柄0i丙0i秉0i饼0i炳0i病0i并0i玻0j菠0j播0j拨0j钵0j波0j博0j勃0j搏0j铂0j箔0j伯0j帛0j舶0j脖0j膊0j渤0j泊6o驳0j捕0k卜0j哺0k补0k埠0k不0k布0k步0k簿0k部0k怖0k擦0l猜0m裁0m材0m才0m财0m睬0m踩0m采0m彩0m菜0m蔡0m餐0n参0n蚕0n残0n惭0n惨0n灿0n苍0o舱0o仓0o沧0o藏0o操0p糙0p槽0p曹0p草0p厕0q策0q侧0q册0q测0q层0s蹭0s插0t叉0t茬0t茶0t查0t碴0t搽0t察0t岔0t差0t诧0t拆0u柴0u豺0u搀0v掺0v蝉0v馋0v谗0v缠0v铲0v产0v阐0v颤0v昌0w猖0w场0w尝0w常0w长af偿0w肠0w厂0w敞0w畅0w唱0w倡0w超0x抄0x钞0x朝0x嘲0x潮0x巢0x吵0x炒0x车0y扯0y撤0y掣0y彻0y澈0y郴0z臣0z辰0z尘0z晨0z忱0z沉0z陈0z趁0z衬0z撑10称10城10橙10成10呈10乘10程10惩10澄10诚10承10逞10骋10秤10吃11痴11持11匙11池11迟11弛11驰11耻11齿11侈11尺11赤11翅11斥11炽11充12冲12虫12崇12宠12抽13酬13畴13踌13稠13愁13筹13仇13绸13瞅13丑13臭13初14出14橱14厨14躇14锄14雏14滁14除14楚14础14储14矗14搐14触14处14揣15川16穿16椽16传16船16喘16串16疮17窗17幢17床17闯17创17吹18炊18捶18锤18垂18春19椿19醇19唇19淳19纯19蠢19戳1a绰1a疵1b茨1b磁1b雌1b辞1b慈1b瓷1b词1b此1b刺1b赐1b次1b聪1c葱1c囱1c匆1c从1c丛1c凑1d粗1e醋1e簇1e促1e蹿1f篡1f窜1f摧1g崔1g催1g脆1g瘁1g粹1g淬1g翠1g村1h存1h寸1h磋1i撮1i搓1i措1i挫1i错1i搭1j达1j答1j瘩1j打1j大1j呆1k歹1k傣1k戴1k带1k殆1k代1k贷1k袋1k待1k逮1k怠1k耽1l担1l丹1l单1l郸1l掸1l胆1l旦1l氮1l但1l惮1l淡1l诞1l弹1l蛋1l当1m挡1m党1m荡1m档1m刀1n捣1n蹈1n倒1n岛1n祷1n导1n到1n稻1n悼1n道1n盗1n德1o得1o的1o蹬1p灯1p登1p等1p瞪1p凳1p邓1p堤1q低1q滴1q迪1q敌1q笛1q狄1q涤1q翟1q嫡1q抵1q底1q地1o蒂1q第1q帝1q弟1q递1q缔1q颠1r掂1r滇1r碘1r点1r典1r靛1r垫1r电1r佃1r甸1r店1r惦1r奠1r淀1r殿1r碉1s叼1s雕1s凋1s刁1s掉1s吊1s钓1s调1s跌1t爹1t碟1t蝶1t迭1t谍1t叠1t丁1u盯1u叮1u钉1u顶1u鼎1u锭1u定1u订1u丢1v东1w冬1w董1w懂1w动1w栋1w侗1w恫1w冻1w洞1w兜1x抖1x斗1x陡1x豆1x逗1x痘1x都1x督1y毒1y犊1y独1y读1y堵1y睹1y赌1y杜1y镀1y肚1y度1y渡1y妒1y端1z短1z锻1z段1z断1z缎1z堆20兑20队20对20墩21吨21蹲21敦21顿21囤21钝21盾21遁21掇22哆22多22夺22垛22躲22朵22跺22舵22剁22惰22堕22蛾23峨23鹅23俄23额23讹23娥23恶23厄23扼23遏23鄂23饿23恩24而25儿25耳25尔25饵25洱25二25贰25发26罚26筏26伐26乏26阀26法26珐26藩27帆27番27翻27樊27矾27钒27繁27凡27烦27反27返27范27贩27犯27饭27泛27坊28芳28方28肪28房28防28妨28仿28访28纺28放28菲29非29啡29飞29肥29匪29诽29吠29肺29废29沸29费29芬2a酚2a吩2a氛2a分2a纷2a坟2a焚2a汾2a粉2a奋2a份2a忿2a愤2a粪2a丰2b封2b枫2b蜂2b峰2b锋2b风2b疯2b烽2b逢2b冯2b缝2b讽2b奉2b凤2b佛2d否2c夫2d敷2d肤2d孵2d扶2d拂2d辐2d幅2d氟2d符2d伏2d俘2d服2d浮2d涪2d福2d袱2d弗2d甫2d抚2d辅2d俯2d釜2d斧2d脯6q腑2d府2d腐2d赴2d副2d覆2d赋2d复2d傅2d付2d阜2d父2d腹2d负2d富2d讣2d附2d妇2d缚2d咐2d噶2e嘎2e该2f改2f概2f钙2f盖2f溉2f干2g甘2g杆2g柑2g竿2g肝2g赶2g感2g秆2g敢2g赣2g冈2h刚2h钢2h缸2h肛2h纲2h岗2h港2h杠2h篙2i皋2i高2i膏2i羔2i糕2i搞2i镐2i稿2i告2i哥2j歌2j搁2j戈2j鸽2j胳2j疙2j割2j革2j葛2j格2j蛤2x阁2j隔2j铬2j个2j各2j给2k根2l跟2l耕2m更2m庚2m羹2m埂2m耿2m梗2m工2n攻2n功2n恭2n龚2n供2n躬2n公2n宫2n弓2n巩2n汞2n拱2n贡2n共2n钩2o勾2o沟2o苟2o狗2o垢2o构2o购2o够2o辜2p菇2p咕2p箍2p估2p沽2p孤2p姑2p鼓2p古2p蛊2p骨2p谷2p股2p故2p顾2p固2p雇2p刮2q瓜2q剐2q寡2q挂2q褂2q乖2r拐2r怪2r棺2s关2s官2s冠2s观2s管2s馆2s罐2s惯2s灌2s贯2s光2t广2t逛2t瑰2u规2u圭2u硅2u归2u龟2u闺2u轨2u鬼2u诡2u癸2u桂2u柜2u跪2u贵2u刽2u辊2v滚2v棍2v锅2w郭2w国2w果2w裹2w过2w哈2x骸2y孩2y海2y氦2y亥2y害2y骇2y酣2z憨2z邯2z韩2z含2z涵2z寒2z函2z喊2z罕2z翰2z撼2z捍2z旱2z憾2z悍2z焊2z汗2z汉2z夯30杭30航30壕31嚎31豪31毫31郝31好31耗31号31浩31呵32喝32荷32菏32核32禾32和32何32合32盒32貉31阂32河32涸32赫32褐32鹤32贺32嘿33黑33痕34很34狠34恨34哼35亨35横35衡35恒35轰36哄36烘36虹36鸿36洪36宏36弘36红36喉37侯37猴37吼37厚37候37后37呼38乎38忽38瑚38壶38葫38胡38蝴38狐38糊38湖38弧38虎38唬38护38互38沪38户38花39哗39华39猾39滑39画39划39化39话39槐3a徊3a怀3a淮3a坏3a欢3b环3b桓3b还2y缓3b换3b患3b唤3b痪3b豢3b焕3b涣3b宦3b幻3b荒3c慌3c黄3c磺3c蝗3c簧3c皇3c凰3c惶3c煌3c晃3c幌3c恍3c谎3c灰3d挥3d辉3d徽3d恢3d蛔3d回3d毁3d悔3d慧3d卉3d惠3d晦3d贿3d秽3d会3d烩3d汇3d讳3d诲3d绘3d荤3e昏3e婚3e魂3e浑3e混3e豁3f活3f伙3f火3f获3f或3f惑3f霍3f货3f祸3f击3g圾3g基3g机3g畸3g稽3g积3g箕3g肌3g饥3g迹3g激3g讥3g鸡3g姬3g绩3g缉3g吉3g极3g棘3g辑3g籍3g集3g及3g急3g疾3g汲3g即3g嫉3g级3g挤3g几3g脊3g己3g蓟3g技3g冀3g季3g伎3g祭3g剂3g悸3g济3g寄3g寂3g计3g记3g既3g忌3g际3g妓3g继3g纪3g嘉3h枷3h夹3h佳3h家3h加3h荚3h颊3h贾3h甲3h钾3h假3h稼3h价3h架3h驾3h嫁3h歼3i监3i坚3i尖3i笺3i间3i煎3i兼3i肩3i艰3i奸3i缄3i茧3i检3i柬3i碱3i硷3i拣3i捡3i简3i俭3i剪3i减3i荐3i槛3w鉴3i践3i贱3i见3i键3i箭3i件3i健3i舰3i剑3i饯3i渐3i溅3i涧3i建3i僵3j姜3j将3j浆3j江3j疆3j蒋3j桨3j奖3j讲3j匠3j酱3j降3j蕉3k椒3k礁3k焦3k胶3k交3k郊3k浇3k骄3k娇3k嚼3s搅3k铰3k矫3k侥3k脚3k狡3k角3k饺3k缴3k绞3k剿3k教3k酵3k轿3k较3k叫3k窖3k揭3l接3l皆3l秸3l街3l阶3l截3l劫3l节3l桔3l杰3l捷3l睫3l竭3l洁3l结3l解3l姐3l戒3l藉3g芥3l界3l借3l介3l疥3l诫3l届3l巾3m筋3m斤3m金3m今3m津3m襟3m紧3m锦3m仅3m谨3m进3m靳3m晋3m禁3m近3m烬3m浸3m尽3m劲3m荆3n兢3n茎3n睛3n晶3n鲸3n京3n惊3n精3n粳3n经3n井3n警3n景3n颈3n静3n境3n敬3n镜3n径3n痉3n靖3n竟3n竞3n净3n炯3o窘3o揪3p究3p纠3p玖3p韭3p久3p灸3p九3p酒3p厩3p救3p旧3p臼3p舅3p咎3p就3p疚3p鞠3q拘3q狙3q疽3q居3q驹3q菊3q局3q咀3q矩3q举3q沮3q聚3q拒3q据3q巨3q具3q距3q踞3q锯3q俱3q句3q惧3q炬3q剧3q捐3r鹃3r娟3r倦3r眷3r卷3r绢3r撅3s攫3s抉3s掘3s倔3s爵3s觉3s决3s诀3s绝3s均3t菌3t钧3t军3t君3t峻3t俊3t竣3t浚3t郡3t骏3t喀3u咖3u卡3u咯2j开3v揩3v楷3v凯3v慨3v刊3w堪3w勘3w坎3w砍3w看3w康3x慷3x糠3x扛3x抗3x亢3x炕3x考3y拷3y烤3y靠3y坷3z苛3z柯3z棵3z磕3z颗3z科3z壳3z咳2y可3z渴3z克3z刻3z客3z课3z肯41啃41垦41恳41坑42吭42空43恐43孔43控43抠44口44扣44寇44枯45哭45窟45苦45酷45库45裤45夸46垮46挎46跨46胯46块47筷47侩47快47宽48款48匡49筐49狂49框49矿49眶49旷49况49亏4a盔4a岿4a窥4a葵4a奎4a魁4a傀4a馈4a愧4a溃4a坤4b昆4b捆4b困4b括4c扩4c廓4c阔4c垃4d拉4d喇4d蜡4d腊4d辣4d啦4d莱4e来4e赖4e蓝4f婪4f栏4f拦4f篮4f阑4f兰4f澜4f谰4f揽4f览4f懒4f缆4f烂4f滥4f琅4g榔4g狼4g廊4g郎4g朗4g浪4g捞4h劳4h牢4h老4h佬4h姥4h酪4h烙4h涝4h勒4j乐4i雷4j镭4j蕾4j磊4j累4j儡4j垒4j擂4j肋4j类4j泪4j棱4k楞4k冷4k厘4l梨4l犁4l黎4l篱4l狸4l离4l漓4l理4l李4l里4l鲤4l礼4l莉4l荔4l吏4l栗4l丽4l厉4l励4l砾4l历4l利4l傈4l例4l俐4l痢4l立4l粒4l沥4l隶4l力4l璃4l哩4l俩4m联4n莲4n连4n镰4n廉4n怜4n涟4n帘4n敛4n脸4n链4n恋4n炼4n练4n粮4o凉4o梁4o粱4o良4o两4o辆4o量4o晾4o亮4o谅4o撩4p聊4p僚4p疗4p燎4p寥4p辽4p潦4p了4i撂4p镣4p廖4p料4p列4q裂4q烈4q劣4q猎4q琳4r林4r磷4r霖4r临4r邻4r鳞4r淋4r凛4r赁4r吝4r拎4r玲4s菱4s零4s龄4s铃4s伶4s羚4s凌4s灵4s陵4s岭4s领4s另4s令4s溜4t琉4t榴4t硫4t馏4t留4t刘4t瘤4t流4t柳4t六4t龙4u聋4u咙4u笼4u窿4u隆4u垄4u拢4u陇4u楼4v娄4v搂4v篓4v漏4v陋4v芦4w卢4w颅4w庐4w炉4w掳4w卤4w虏4w鲁4w麓4w碌4w露4w路4w赂4w鹿4w潞4w禄4w录4w陆4w戮4w驴4w吕4w铝4w侣4w旅4w履4w屡4w缕4w虑4w氯4w律4w率4w滤4w绿4w峦4x挛4x孪4x滦4x卵4x乱4x掠4y略4y抡4z轮4z伦4z仑4z沦4z纶4z论4z萝50螺50罗50逻50锣50箩50骡50裸50落50洛50骆50络50妈51麻51玛51码51蚂51马51骂51嘛51吗51埋52买52麦52卖52迈52脉52瞒53馒53蛮53满53蔓53曼53慢53漫53谩53芒54茫54盲54氓54忙54莽54猫55茅55锚55毛55矛55铆55卯55茂55冒55帽55貌55贸55么56玫57枚57梅57酶57霉57煤57没57眉57媒57镁57每57美57昧57寐57妹57媚57门58闷58们58萌59蒙59檬59盟59锰59猛59梦59孟59眯5a醚5a靡5a糜5a迷5a谜5a弥5a米5a秘5a觅5a泌5a蜜5a密5a幂5a棉5b眠5b绵5b冕5b免5b勉5b娩5b缅5b面5b苗5c描5c瞄5c藐5c秒5c渺5c庙5c妙5c蔑5d灭5d民5e抿5e皿5e敏5e悯5e闽5e明5f螟5f鸣5f铭5f名5f命5f谬5g摸5h摹5h蘑5h模5h膜5h磨5h摩5h魔5h抹5h末5h莫5h墨5h默5h沫5h漠5h寞5h陌5h谋5i牟5i某5i拇5j牡5j亩5j姆5j母5j墓5j暮5j幕5j募5j慕5j木5j目5j睦5j牧5j穆5j拿5k哪5k呐5k钠5k那5k娜5k纳5k氖5l乃5l奶5l耐5l奈5l南5m男5m难5m囊5n挠5o脑5o恼5o闹5o淖5o呢5p馁5q内5q嫩5r能5s妮5u霓5u倪5u泥5u尼5u拟5u你5u匿5u腻5u逆5u溺5u蔫5v拈5v年5v碾5v撵5v捻5v念5v娘5w酿5w鸟5x尿5x捏5y聂5y孽5y啮5y镊5y镍5y涅5y您5z柠60狞60凝60宁60拧60泞60牛61扭61钮61纽61脓62浓62农62弄62奴64努64怒64女64暖65虐66疟66挪67懦67糯67诺67哦68欧69鸥69殴69藕69呕69偶69沤69啪6a趴6a爬6a帕6a怕6a琶6a拍6b排6b牌6b徘6b湃6b派6b攀6c潘6c盘6c磐6c盼6c畔6c判6c叛6c乓6d庞6d旁6d耪6d胖6d抛6e咆6e刨6e炮6e袍6e跑6e泡6e呸6f胚6f培6f裴6f赔6f陪6f配6f佩6f沛6f喷6g盆6g砰6h抨6h烹6h澎6h彭6h蓬6h棚6h硼6h篷6h膨6h朋6h鹏6h捧6h碰6h坯6i砒6i霹6i批6i披6i劈6i琵6i毗6i啤6i脾6i疲6i皮6i匹6i痞6i僻6i屁6i譬6i篇6j偏6j片6j骗6j飘6k漂6k瓢6k票6k撇6l瞥6l拼6m频6m贫6m品6m聘6m乒6n坪6n苹6n萍6n平6n凭6n瓶6n评6n屏6n坡6o泼6o颇6o婆6o破6o魄6o迫6o粕6o剖6p扑6q铺6q仆6q莆6q葡6q菩6q蒲6q埔0k朴6q圃6q普6q浦6q谱6q曝6q瀑6q期6r欺6r栖6r戚6r妻6r七6r凄6r漆6r柒6r沏6r其6r棋6r奇6r歧6r畦6r崎6r脐6r齐6r旗6r祈6r祁6r骑6r起6r岂6r乞6r企6r启6r契6r砌6r器6r气6r迄6r弃6r汽6r泣6r讫6r掐6s恰6s洽6s牵6t扦6t钎6t铅6t千6t迁6t签6t仟6t谦6t乾6t黔6t钱6t钳6t前6t潜6t遣6t浅6t谴6t堑6t嵌6t欠6t歉6t枪6u呛6u腔6u羌6u墙6u蔷6u强6u抢6u橇6v锹6v敲6v悄6v桥6v瞧6v乔6v侨6v巧6v鞘6v撬6v翘6v峭6v俏6v窍6v切6w茄3h且6w怯6w窃6w钦6x侵6x亲6x秦6x琴6x勤6x芹6x擒6x禽6x寝6x沁6x青6y轻6y氢6y倾6y卿6y清6y擎6y晴6y氰6y情6y顷6y请6y庆6y琼6z穷6z秋70丘70邱70球70求70囚70酋70泅70趋71区71蛆71曲71躯71屈71驱71渠71取71娶71龋71趣71去71圈72颧72权72醛72泉72全72痊72拳72犬72券72劝72缺73炔73瘸73却73鹊73榷73确73雀73裙74群74然75燃75冉75染75瓤76壤76攘76嚷76让76饶77扰77绕77惹78热78壬79仁79人79忍79韧79任79认79刃79妊79纫79扔7a仍7a日7b戎7c茸7c蓉7c荣7c融7c熔7c溶7c容7c绒7c冗7c揉7d柔7d肉7d茹7e蠕7e儒7e孺7e如7e辱7e乳7e汝7e入7e褥7e软7f阮7f蕊7g瑞7g锐7g闰7h润7h若7i弱7i撒7j洒7j萨7j腮7k鳃7k塞7k赛7k三7l叁7l伞7l散7l桑7m嗓7m丧7m搔7n骚7n扫7n嫂7n瑟7o色7o涩7o森7p僧7q莎7r砂7r杀7r刹7r沙7r纱7r傻7r啥7r煞7r筛7s晒7s珊7t苫7t杉7t山7t删7t煽7t衫7t闪7t陕7t擅7t赡7t膳7t善7t汕7t扇7t缮7t墒7u伤7u商7u赏7u晌7u上7u尚7u裳7u梢7v捎7v稍7v烧7v芍7v勺7v韶7v少7v哨7v邵7v绍7v奢7w赊7w蛇7w舌7w舍7w赦7w摄7w射7w慑7w涉7w社7w设7w砷7y申7y呻7y伸7y身7y深7y娠7y绅7y神7y沈7y审7y婶7y甚7y肾7y慎7y渗7y声7z生7z甥7z牲7z升7z绳7z省7z盛7z剩7z胜7z圣7z师80失80狮80施80湿80诗80尸80虱80十80石80拾80时80什7y食80蚀80实80识80史80矢80使80屎80驶80始80式80示80士80世80柿80事80拭80誓80逝80势80是80嗜80噬80适80仕80侍80释80饰80氏80市80恃80室80视80试80收81手81首81守81寿81授81售81受81瘦81兽81蔬82枢82梳82殊82抒82输82叔82舒82淑82疏82书82赎82孰82熟82薯82暑82曙82署82蜀82黍82鼠82属82术82述82树82束82戍82竖82墅82庶82数82漱82恕82刷83耍83摔84衰84甩84帅84栓85拴85霜86双86爽86谁7x水87睡87税87吮88瞬88顺88舜88说89硕89朔89烁89斯8a撕8a嘶8a思8a私8a司8a丝8a死8a肆8a寺8a嗣8a四8a伺1b似8a饲8a巳8a松8b耸8b怂8b颂8b送8b宋8b讼8b诵8b搜8c艘8c擞8c嗽8c苏8d酥8d俗8d素8d速8d粟8d僳8d塑8d溯8d宿8d诉8d肃8d酸8e蒜8e算8e虽8f隋8f随8f绥8f髓8f碎8f岁8f穗8f遂8f隧8f祟8f孙8g损8g笋8g蓑8h梭8h唆8h缩8h琐8h索8h锁8h所8h塌8i他8i它8i她8i塔8i獭8i挞8i蹋8i踏8i胎8j苔8j抬8j台8j泰8j酞8j太8j态8j汰8j坍8k摊8k贪8k瘫8k滩8k坛8k檀8k痰8k潭8k谭8k谈8k坦8k毯8k袒8k碳8k探8k叹8k炭8k汤8l塘8l搪8l堂8l棠8l膛8l唐8l糖8l倘8l躺8l淌8l趟8l烫8l掏8m涛8m滔8m绦8m萄8m桃8m逃8m淘8m陶8m讨8m套8m特8n藤8o腾8o疼8o誊8o梯8p剔8p踢8p锑8p提8p题8p蹄8p啼8p体8p替8p嚏8p惕8p涕8p剃8p屉8p天8q添8q填8q田8q甜8q恬8q舔8q腆8q挑8r条8r迢8r眺8r跳8r贴8s铁8s帖8s厅8t听8t烃8t汀8t廷8t停8t亭8t庭8t挺8t艇8t通8u桐8u酮8u瞳8u同8u铜8u彤8u童8u桶8u捅8u筒8u统8u痛8u偷8v投8v头8v透8v凸8w秃8w突8w图8w徒8w途8w涂8w屠8w土8w吐8w兔8w湍8x团8x推8y颓8y腿8y蜕8y褪8y退8y吞8z屯8z臀8z拖90托90脱90鸵90陀90驮90驼90椭90妥90拓8i唾90挖91哇91蛙91洼91娃91瓦91袜91歪92外92豌93弯93湾93玩93顽93丸93烷93完93碗93挽93晚93皖93惋93宛93婉93万93腕93汪94王94亡94枉94网94往94旺94望94忘94妄94威95巍95微95危95韦95违95桅95围95唯95惟95为95潍95维95苇95萎95委95伟95伪95尾95纬95未95蔚95味95畏95胃95喂95魏95位95渭95谓95尉95慰95卫95瘟96温96蚊96文96闻96纹96吻96稳96紊96问96嗡97翁97瓮97挝98蜗98涡98窝98我98斡98卧98握98沃98巫99呜99钨99乌99污99诬99屋99无99芜99梧99吾99吴99毋99武99五99捂99午99舞99伍99侮99坞99戊99雾99晤99物99勿99务99悟99误99昔9a熙9a析9a西9a硒9a矽9a晰9a嘻9a吸9a锡9a牺9a稀9a息9a希9a悉9a膝9a夕9a惜9a熄9a烯9a溪9a汐9a犀9a檄9a袭9a席9a习9a媳9a喜9a铣9a洗9a系9a隙9a戏9a细9a瞎9b虾9b匣9b霞9b辖9b暇9b峡9b侠9b狭9b下9b厦7r夏9b吓9b掀9c锨9c先9c仙9c鲜9c纤9c咸9c贤9c衔9c舷9c闲9c涎9c弦9c嫌9c显9c险9c现9c献9c县9c腺9c馅9c羡9c宪9c陷9c限9c线9c相9d厢9d镶9d香9d箱9d襄9d湘9d乡9d翔9d祥9d详9d想9d响9d享9d项9d巷9d橡9d像9d向9d象9d萧9e硝9e霄9e削9m哮9e嚣9e销9e消9e宵9e淆9e晓9e小9e孝9e校9e肖9e啸9e笑9e效9e楔9f些9f歇9f蝎9f鞋9f协9f挟9f携9f邪9f斜9f胁9f谐9f写9f械9f卸9f蟹9f懈9f泄9f泻9f谢9f屑9f薪9g芯9g锌9g欣9g辛9g新9g忻9g心9g信9g衅9g星9h腥9h猩9h惺9h兴9h刑9h型9h形9h邢9h行9h醒9h幸9h杏9h性9h姓9h兄9i凶9i胸9i匈9i汹9i雄9i熊9i休9j修9j羞9j朽9j嗅9j锈9j秀9j袖9j绣9j墟9k戌9k需9k虚9k嘘9k须9k徐9k许9k蓄9k酗9k叙9k旭9k序9k畜14恤9k絮9k婿9k绪9k续9k轩9l喧9l宣9l悬9l旋9l玄9l选9l癣9l眩9l绚9l靴9m薛9m学9m穴9m雪9m血9m勋9n熏9n循9n旬9n询9n寻9n驯9n巡9n殉9n汛9n训9n讯9n逊9n迅9n压9o押9o鸦9o鸭9o呀9o丫9o芽9o牙9o蚜9o崖9o衙9o涯9o雅9o哑9o亚9o讶9o焉9p咽9p阉9p烟9p淹9p盐9p严9p研9p蜒9p岩9p延9p言9p颜9p阎9p炎9p沿9p奄9p掩9p眼9p衍9p演9p艳9p堰9p燕9p厌9p砚9p雁9p唁9p彦9p焰9p宴9p谚9p验9p殃9q央9q鸯9q秧9q杨9q扬9q佯9q疡9q羊9q洋9q阳9q氧9q仰9q痒9q养9q样9q漾9q邀9r腰9r妖9r瑶9r摇9r尧9r遥9r窑9r谣9r姚9r咬9r舀9r药9r要9r耀9r椰9s噎9s耶9s爷9s野9s冶9s也9s页9s掖9s业9s叶9s曳9s腋9s夜9s液9s一9t壹9t医9t揖9t铱9t依9t伊9t衣9t颐9t夷9t遗9t移9t仪9t胰9t疑9t沂9t宜9t姨9t彝9t椅9t蚁9t倚9t已9t乙9t矣9t以9t艺9t抑9t易9t邑9t屹9t亿9t役9t臆9t逸9t肄9t疫9t亦9t裔9t意9t毅9t忆9t义9t益9t溢9t诣9t议9t谊9t译9t异9t翼9t翌9t绎9t茵9u荫9u因9u殷9u音9u阴9u姻9u吟9u银9u淫9u寅9u饮9u尹9u引9u隐9u印9u英9v樱9v婴9v鹰9v应9v缨9v莹9v萤9v营9v荧9v蝇9v迎9v赢9v盈9v影9v颖9v硬9v映9v哟9w拥9x佣9x臃9x痈9x庸9x雍9x踊9x蛹9x咏9x泳9x涌9x永9x恿9x勇9x用9x幽9y优9y悠9y忧9y尤9y由9y邮9y铀9y犹9y油9y游9y酉9y有9y友9y右9y佑9y釉9y诱9y又9y幼9y迂9z淤9z于9z盂9z榆9z虞9z愚9z舆9z余9z俞9z逾9z鱼9z愉9z渝9z渔9z隅9z予9z娱9z雨9z与9z屿9z禹9z宇9z语9z羽9z玉9z域9z芋9z郁9z吁9k遇9z喻9z峪9z御9z愈9z欲9z狱9z育9z誉9z浴9z寓9z裕9z预9z豫9z驭9z鸳a0渊a0冤a0元a0垣a0袁a0原a0援a0辕a0园a0员a0圆a0猿a0源a0缘a0远a0苑a0愿a0怨a0院a0曰a1约a1越a1跃a1钥9r岳a1粤a1月a1悦a1阅a1耘a2云a2郧a2匀a2陨a2允a2运a2蕴a2酝a2晕a2韵a2孕a2匝a3砸a3杂a3栽a4哉a4灾a4宰a4载a4再a4在a4咱a5攒a5暂a5赞a5赃a6脏a6葬a6遭a7糟a7凿a7藻a7枣a7早a7澡a7蚤a7躁a7噪a7造a7皂a7灶a7燥a7责a8择a8则a8泽a8贼a9怎aa增ab憎ab曾0s赠ab扎ac喳ac渣ac札ac轧9o铡ac闸ac眨ac栅ac榨ac咋a3乍ac炸ac诈ac摘ad斋ad宅ad窄ad债ad寨ad瞻ae毡ae詹ae粘ae沾ae盏ae斩ae辗ae崭ae展ae蘸ae栈ae占ae战ae站ae湛ae绽ae樟af章af彰af漳af张af掌af涨af杖af丈af帐af账af仗af胀af瘴af障af招ag昭ag找ag沼ag赵ag照ag罩ag兆ag肇ag召ag遮ah折ah哲ah蛰ah辙ah者ah锗ah蔗ah这ah浙ah珍ai斟ai真ai甄ai砧ai臻ai贞ai针ai侦ai枕ai疹ai诊ai震ai振ai镇ai阵ai蒸aj挣aj睁aj征aj狰aj争aj怔aj整aj拯aj正aj政aj帧ai症aj郑aj证aj芝ak枝ak支ak吱ak蜘ak知ak肢ak脂ak汁ak之ak织ak职ak直ak植ak殖ak执ak值ak侄ak址ak指ak止ak趾ak只ak旨ak纸ak志ak挚ak掷ak至ak致ak置ak帜ak峙ak制ak智ak秩ak稚ak质ak炙ak痔ak滞ak治ak窒ak中al盅al忠al钟al衷al终al种al肿al重al仲al众al舟am周am州am洲am诌am粥am轴am肘am帚am咒am皱am宙am昼am骤am珠an株an蛛an朱an猪an诸an诛an逐an竹an烛an煮an拄an瞩an嘱an主an著an柱an助an蛀an贮an铸an筑an住an注an祝an驻an抓ao爪ag拽ap专aq砖aq转aq撰aq赚aq篆aq桩ar庄ar装ar妆ar撞ar壮ar状ar椎as锥as追as赘as坠as缀as谆at准at捉au拙au卓au桌au琢b2茁au酌au啄au着ah灼au浊au兹av咨av资av姿av滋av淄av孜av紫av仔av籽av滓av子av自av渍av字av鬃aw棕aw踪aw宗aw综aw总aw纵aw邹ax走ax奏ax揍ax租ay足ay卒ay族ay祖ay诅ay阻ay组ay钻az纂az嘴b0醉b0最b0罪b0尊b1遵b1昨b2左b2佐b2柞ac做b2作b2坐b2座b2匕0d兀99孑3l孓3s尢94廾2n弋9t丐2f仃1u仄a8內5q兮9a刈9t勻a2卅7j夭9r廿5v弔1s戶38爻9r丕6i仞79冊0q卮ak叩44叨1n叵6o叱11叻4i弁0e朮82氐1q氾27疋6i丞10丟1v乩3g亙2l伉3x伕2d仳6i伋3g兇9i刎96刖a1吋1h吆9r吒ac囝3i圳ai圬99圯9t圩95夙8d妃29妁89忖1h汙99汍93汎27牝6m糸5a缶2c耒4j聿9z舛16艮2l阡6t佇an佗90佞60伽3h佔ae佝2o佈0k佚9t兌20別0g刪7t劬71呎11呃23吳99呂4w吶5k囪1c囫38圻6r壯ar夾3h妝ar妞61妣0d妍9p妤9z孚2d孛0a尬2e岐6r岑0r岌3g彷6d忸61忪8b抆96攸9y杞6r杓0f杗54沅a0決3s沐5j沌21汨5a沖12沒57汴0e沆30汶96沍38沔5b沘0d災a4牠8i甬9x禿8w肓3c見3i豕80貝0a車0y迆9t釆0e阱3n阪07阬42並0i亞9o來4e侃3w併0i佻8r侖4z佾9t侏an侑9y佺72兒25兕8a兩4o冽4q劾32劻49協9f卦2q卹9k呷9b咄22呱2p呶5o咚1w坩2g坼0y妾6w姍7t姊av妯am妳5l姒8a姅07屆3l岷5e岡2h岫9j岱1k帑8l庖6e弩64彿2d忝8q怏9q怵14怡9t怩5u怫2d怛1j戕6u戾4l拋6e拚6c拗04於9z昀a2昕9g昊31昇7z枋28東1w杳9r杷6a枇6i杵14枓1x杼an杪5c杲2i歿5h沱90泓36況49泗8a泱9q沬57泯5e泜ak泖55泠4s爭aj狀ar狎9b玨3s玟96玥a1甽ai疝7t祀8a秈9c穹6z竺an糾3p罔94羋5a肱2n肫at肴9r臥98臾9z芙2d芟7t芸a2芣2d芰3g芾29芷ak軋9o邸1q邶0a長af門58陂6i隹as亟3g俠9b俑9x侶4w俟6r係9a俚4l俎ay侷3q兗9p冑am剎7r剌4d剋40則a8勁3m匍6q卻73咦9t哂7y咪5a咫ak咻9j咩5d咧4q咿9t囿9y垠9u垓2f奕9t奐3b姘6m姣3k姪ak姦3i宥9y屍80峒1w帥84帟9t庠9d弈9t弭5a彥9p徇9n後37徉9q恆35恪3z拮3l斫au昱9z昤4s曷32柵7t柩3p枴2r柚9y枸2o枰6n柙9b柢1q柝90洌4q洶9i洹3b洧95洸2t洩9f洮8m洵9n洎3g洫9k炫9l為95炤ag爰a0牯2p牴1q狩81玷1r珀6o玳1k畎72畋8q疢0z疣9y皈2u盃0a盹21眇5c矜3m祆9c祉ak祇6r禺9z竽9z紂am紅36紀3g紉79紇32約a1紆9z羿9t耄55耑1z胥9k胄am胛3h胤9u胝ak舢7t苧60苣3q茉5h苒75苜5j苓4s茆55虻59虺3d觔3m計3g訂1u訃2d貞ai負2d赳3p軍3t軌2u迦3h迥3o迤9t迨1k郃32酊1u閂85韋95頁9s風2b飛29亳0j倌2s倣28倥43俸2b倩6t倖9h倆4m們58倀0w倨3q個2j俳6b倭98俾0d倫4z倉0o冥5f冢al凍1w剜93剛2h剝0j厝1i叟8c唷9w唔99員a0唧3g哽2m唏9a圄9z堉9z奘a6奚9a娑8h娛9z娓95娣1q娌4l娉6n孫8g屘53宮2n宸0z屐3g峽9b島1n崁3w峴9c師80庫45徑3n恙9q恣av恥11悚8b悌8p悅a1悖0a挈6w挾9f敉5a時80晉3m晏9p晅9l晁0x書82朕ai栩9k桀3l栘9t桁35氣6r氤9u涇3n涓3r浬4l涊5v浹3h浥9t涔0r烊9q烏99狹9b狽0a狷3r玆av珮6f珪2u珞50畝5j畚0b疳2g痂3h疸1l皰6e盍32砝26砥1q砭0e砠3q砟ac砲6e祕5a祐9y祠1b祗ak祚b2秣5h窈9r紡28紗7r紋96純19紐61紕6i級3g紜a2納5k紙ak紛2a罟2p耆6r胱2t脅9f胭9p胴1w脈52胼6j臬5y舐80舫28舨07芻14荊3n茴3d荏79茲av茗5f荀9n茱an荃72虔6t蚪1x蚓9u蚩11蚣2n袂57衽79衹ak記3g訐3l討8m訌36訕7t訊9n託90訓9n訖6r訏9k訑9t豈6r財0m貢2n軒9l軔79軏a1迺5l迴3d逅37邕9x郢9v釘1u針ai釗ag釙6o閃7t陣ai陝7t陘9h陞7z隻ak飢3g馬51鬥1x鬲2j偺a3偽95偃9p偌7i偉95偎95偕9f偵ai側0q倏82偯9t偭5b務99動1w匐2d匏6e區71匾0e參0n啞9o啖1l問96啕8m唸5v啜15啣9c唳4l啁ag啗1l國2w圉9z堅3i堊23埤6i執ak夠2o婁4v婦2d婀23娼0w婢0d婊0f專aq將3j屜8p屝29崆43崛3s崢aj崑4b崙4z崤9e崧8b崗2h帶1k帳af帷95庵02庾9z張af強6u彗3d彫1s徙9a從1c徠4e徜0w悴1g悽6r悻9h悵0w惘94惆13惚38惇21戛3h扈38捲3r捱01掃7n掛2q捫58掄4z掙aj採0m掬3q捩4q捨7w捺5k敗06啟6r敘9k敕11敔9z斛38斬ae旌3n旎5u晝am晞9a勗9k梓av梵27桿2g梱4b梃8t棄6r梔ak條8r梟9e梡3e梂70殺7r毬70氫6y涼4o淙1c淺6t淇6r涮85淞8b淵a0淅9a淒6r渚an淚4j淪4z淨3n涿au淦2g牽6t猓2w猙aj琊9o現9c琍4l瓠38產0v畢0d異9t痍9t皎3k眾al眸5i硃an硎9h窕8r笠4l笙7z笞11笮a8絆07絃9c統8u紮a3紹7v紼2d絀14細9a紳7y組ay終al紲9f紱2d缽0j翎4s習9a耜8a聆4s脣19脫90脩9j脰1x脤7y舂12莞2s莘7y荸0d莢3h莖3n莒3q莊ar莓57莠9y荻1q荼8w莧9c處14蚶2z蛄2p蚵32蚱ac蚯70蛉4s術82袞2v袈3h覓5a規2u訪28訝9o訣3s訥5p許9k設7w訟8b訛23訢9g豉11豚8z販27責a8貫2s貨3f貪8k貧6m赧5m趺2d軛23軟7f這ah逍9e連4n逕3n逖8p釵0u釦44釣1s釧16釭2h釩27閉0d陳0z陸4w陰9u陴6i陬ax雩9z頂1u頃6y魚9z鳥5x鹵4w麥52傢3h備0a傑3l傖0o傘7l傚9e凱3v剴3v創17勞4h勝7z勛9n厥3s啻11喪7m喔68喋1t喃5m單1l喟4a喲9w喚3b喬6v喱4l啾3p喫11喙3d圍95堯9r場0w報09堝2w堠37壺38婷8t媛a0媧91孳av孱0v尋9n嵐4f崴92嵇3g巽9n幀aj幃95幾3g廁0q廂9d廄3p弼0d復2d徨3c惡23悶58愜6w愣4k愕23惻0q惴as惱5o愎0d愀6v愒3v戟3g扉29揀3i揆4a揮3d換3b摒0i揚9q揹0a斐29晷2u棗a7棟1w棧ae棹ag棲6r棣1q楮14棻2a欽6x殘0n殼3z氬9o湔3i渲9l湧9x湊1d渥98減3i湮9p渦98湯8l測0q渾3e渙3b湎5b湣5e湄57湲a0湩1w湟3c無99焜4b犄3g猶9y猥95琺26琪6r琥38琯2s琛0z琦6r琨4b甦8d畫39痣ak痙3n痠8e發26皓31皴1h盜1n睏4b硯9p稈2g稅87筆0d筍8g絞3k結3l絨7c絕3s絲8a絡50給2k絢9l絰1t絳3j翕9a耋1t聒2w肅8d腎7y脹af腌9p腓29腴9z萃1g菸9p菅3i萋6r菁3n華39菴02萊4e菰2p菽82萸9z萇0w菔2d菟8w虛9k蛟3k蛭ak蛐71蛞4c覃8k視80註an詠9x評6n詞1b証aj詁2p詔ag詛ay詐ac詆1q訴8d診ai訶32詖0d貂1s貯an貼8s貳25貽9t賁0d費29賀32貴2u買52貶0e貿55貸1k跎90跚7t跛0j跆8j軻3z軸am軼9t逵4a週am進3m逶95郵9y鄉9d郾9p鈔0x鈕61鈣2f鈉5k鈞3t鈍21鈐6t鈇2d鈑07閔5e閏7h開3v閑9c間3i閒9c閎36隊20階3l陽9q隍3c陲18隄1q雯96雲a2韌79項9d順88須9k飧8g飪79飯27飩8z飲9u飭11馮2b馭9z黃3c亂4x傭9x債ad傳16僅3m傾6y傷7u傯aw僇4w剷0v剽6k勦0x勢80勣3g匯3d嗟3l嗨2y嗦8h嗎51嗇7o嗑3z嗤11嗯5t嗚99嗆6u嗥31嗉8d園a0圓a0塗8w塚al塭96塊47塢99塒80塋9v奧04媾2o媽51媼04媲6i嵩8b嵯1i幹2g廈7r弒80彙3d徬6d愛01慄4l慍a2愾3v愴17愍5e愆6t愷3v戡3w戢3g搾ac損8g搶6u搖9r搗1n搆2o暉3d暈a2暄9l暘9q暍9s會3d業9s楠5m極3g楊9q楨ai楫3g楓2b楹9v楝4n楣57楛38歲8f毀3d毓9z毽3i滂6d溝2o滅5d溥6q溘3z溼80溫96準at滄0o溧4l溴9j煙9p煩27煉4n煜9z煬9q煦9k煥3b煆9b煨95煖65爺9s牒1t猷9y獅80瑯4g瑕9b瑁55琿3e瑙5o瑛9v瑜9z當1m瘀9z痲51痱29痺0d痿95痳4r盞ae睞4e睪9t睜aj睥6i睨5u睢8f碓20硿43祺6r祿4w萬93稜4k稔79稟0i稞3z窠3z節3l筠a2筮80筧3i粵a1經3n絹3r綑4b綁08綏8f絛8m義9t羨9c聖7z腱3i腸0w腳3k腫al腦5o葷3e萱9l葦95葉9s萼23萵98葩6a葭3h葆09虜4w號31蜓8t蜈99蜇ah蛻8y蜃7y蜆9c蜊4l裟7r補0k裘70裝ar裡4l裊5x裒6p覜8r詫0t該2f詳9d試80詩80詰3l誇46詼3d詣9t誠10話39誅an詭2u詢9n詮72詬2o詻23訾av詨9e貊5h賊a9資av賈3h賄3d貲av賃4r賂4w賅2f跡3g跤3k跦an較3k載a4軾80輊ak農62運a2遊9y達1j違95遐9b過2w遑3c鄒ax鄗31酩5f鈷2p鉗6t鈸0j鈽0k鉀3h鈾9y鉛6t鉋09鉤2o鉑0j鈴4s鉉9l鉍0d鉅3q鈹6i鈿8q鉚55閘ac隕a2雋3r雉ak雊2o電1r預9z頑93頓21頊9k頒07頌8b飼8a飴9t飽09飾80馳11馱90馴9n髡4b鳩3p麂3g僮8u僥3k僖9a僭3i僕6q僑6v僱2p僎aq僩9c劃39劂3s匱2u厭9p嗾8c嘀1q嘗0w嘔69嘆8k嘍4v嗷04嘖a8嘟1y嘈0p嘐9e嗶0d團8x圖8w塵0z塾82墊1r塹6t塽86壽81夥3f夢59夤9u奪22奩4n嫦0w嫗9z嫖6k嫘4j嫣9p寧60實80寢6x寤99對20屢4w嶄ae嶇71幛af幣0d幗2w幔53彆0g徹0y慇9u態8j慣2s慟8u慚0n慘0n慵9x摟4v摺ah摑2r搴6t摭ak摻0n旖9t暢0w暨3g暝5f榕7c槁2i榮7c槓2h構2o榛ai榻8i榫8g槍6u榭9f槌18榦2g槃6c榣9r氳a2滾2v漩9l漬av漢2z滿53滯ak漸3i漲af漣4n漕0p漯50漪9t滬38漁9z滲7y滌1q滷4w熒9v爾25犒3y犖50獄9z獐af瑤9r瑣8h瑪51瑭8l瘧66瘍9q瘋2b瘉9z瘓3b盡3m監3i睽4a睿7g碩89碣3l禎ai禍3f種al稱10窪91窩98箋3i筵9p箝6t箏aj箸an箇2j箄0d粽aw綻ae綰93綜aw綽1a綾4s綠4w緊3m綴as網94綱2h綺6r綢13綿5b綵0m綸4z維95緒9k緇av綬81罰26翡29聞96膈2j膂4w臧a6臺8j與9z艋59蒿31蓆9a蒞4l蓋2f蓀8g蓓0a蒐8c蒼0o蓊97蜿93蜻6y蜢59蜥9a蜴9t蝕80蜷72蜩8r製ak裨0d褚14裯13誦8b誌ak語9z誣99認79誡3l誤99說89誥2i誨3d誘9y誑49誚6v誧0k貍4l賓0h賑ai賒7w趙ag趕2g跼3q輔2d輒ah輕6y輓93遠a0遘2o遜9n遙9r遞1q遢8i遝8i遛4t鄘9x鄞9u酴8w鉸3k銀9u銅8u銘5f銖an鉻2j銓72銜9c銨02鉼0i銑9c閡01閨2u閩5e閣2j閥26閤2j際3g雒50靼1j鞅9q頗6o領4s颯7j颱8j餃3k餅0i餌25餉9d駁0j骯03骰8v髦55鳴5f鳶a0鳳2b麼56齊6r億9t儀9t價3h儂62儈47儉3i儅1m凜4r劇3q劉4t劍3i劊2u勰9f厲4l嘮4h嘹4p嘩39噓9k噗6q噴6g嘯9e嘰3g墀11墳2a墜as墮22墦27奭80嬉9a嫻9c嬋0v嫵99嬌3k嬈77寮4p寬48審7y寫9f層0s嶝1p嶔6x幟ak幡27廢29廚14廟5c廝8a廣2t廠0w彈1l徵ak慶6y慮4w慝8n憂9y慼6r慫8b慾9z憧12憐4n憫5e憬3n憚1l憤2a憔6v憮99摯ak撲6q撈4h撐10撥0j撓5o撫2d撚5v撙b1撢1l撳6x敵1q數82暫a5暱5u樣9q槨2w樁ar樞82標0f樓4v槳3j樂4i樅1c槭6r樑4o歐69歎8k殤7u毆69漿3j潼8u潑6o潔3l澆3k潛6t潸7t潺0v潰4a潤7h澗3i滕8o潯9n潠9n潟9a熱78熨a2牖9y犛55獎3j獗3s瑩9v璋af瑾3m璀1g畿3g瘠3g瘡17瘢07皚01皺am盤6c瞇5a瞌3z瞑5f瞋0z確73碼51穀2p稷3g窯9r窮6z範27箴ai篁3c箠18篌37締1q練4n緯95緻ak緘3i緬5b緝3g編0e緣a0線9c緞1z緩3b綞22緙3z緲5c緹8p罵51罷05羯3l翩6j耦69膠3k膚2d蓮4n蔭9u蔣3j蔔0j蔥1c蓿9k蔆4s螂4g蝠2d蝦9b蝸98蝨80蝙0e蝌3z蝓9z衛95衝12複2d褓09褕9z褊0e誼9t諒4o談8k諄at誕1l請6y諸an課3z諉95諂0v調1s誰87論4z諍aj誶8f誹29諛9z豎82豬an賠6f賞7u賦2d賤3i賬af賭1y賢9c賣52賜1b質ak賡2m赭ah踫6h踐3i踝3a踟11踡72輝3d輛4o輟1a輩0a輦5v輪4z輜av輞94輥2v適80遨04遷6t鄰4r鄭aj鄧1p鄱6o醃9p鋅9g銻8p銷9e鋪6q銬3y鋤14鋁4w銳7g銼1i鋒2b鋇0a鋰4l銲2z閭4w閱a1霆8t鞏2n頡9f頫2d頜32颳2q養9q餓23餒5q餘9z駝90駐an駟8a駛80駑64駕3h駒3q駙2d骷45髮26髯75鬧5o魅57魷9y魯4w鴆ai鴉9o鴃3s麩2d麾3d齒11儘3m儔13儐0h儕0u冪5a劑3g劓9t勳9n噙6x噫9t噹1m噩23噤3m噸21噥62噱9m噯01噢68墾41壇8k壅9x奮2a嬝5x嬴9v學9m寰3b導1n彊3j憲9c憑6n憩6r憊0a懍4r憶9t戰ae擁9x擋1m撻8i據3q擄4w擇a8撿3i擔1l撾98曆4l曉9e暹9c曄9s曇8k暸4p樽b1樸6q樺39橫35橘3q樹82橄2g橢90橋6v樵6v機3g橈77歙7w歷4l氅0w濂4n澱1r濃62澤a8濁au澧4l澹1l澶0v澦9z澠5b澴3b熾11燉21燐4r燒7v燈1p熹9a燙8l燜58燄9p獨1y璜3c璣3g璘4r璟3n璞6q甌69甍59瘺4v盧4w盥2s瞠10瞞53瞟6k磚aq磬6y磧6r禦9z積3g穎9v穌8d穋4w窺4a簑8h築an篤1y篛7i篩7s篦0d縊9t縑3i縈9v縛2d縣9c縞2i縝0z縉3m縐am罹4l羲9a翮32耨63膩5u興9h艙0o蕙3d蕈9n蕨3s蕩1m蕃0j蕭9e蕪99蕞b0螃6d螞51螢9v褲45褫11褡1j親6x覦9z諦1q諺9p諫3i諱3d謀5i諜1t諧9f諮av諾67謁9s謂95諷2b諭9z諳02諶0z諼9l豭3h貓55賴4e踱22踴9x蹂7d踹15踵al輻2d輯3g輸82輳1d辦07遴4r選9l遲11遼4p遺9t鄴9s錠1u錶0f鋸3q錳59錯1i錢6t鋼2h錫9a錄4w錚aj錐as錦3m錡6r錕4b錮2p錙av閻9p隨8f險9c霎7r霑ae霏29靜3n靦8q頰3h頸3n頻6m頷2z頭8v頹8y頤9t館2s餞3i餛3e餡9c餚9r駭2y駢6j駱50骼2j髻3g髭av鬨36鮑09鴕90鴣2p鴦9q鴨9o鴒4s鴛a0龍4u龜2u優9y償0w儲14勵4l嚀60嚐0w嚅7e嚇9b壓9o壑32壎9n嬰9v嬪6m嬤51尷2g屨3q嶼9z嶺4s嶽a1嶸7c幫08彌5a應9v懇41懋55戲9a擊3g擘0j擠3g擰60擬5u擱2j擢au擭98斂4n斃0d曖01檔1m檢3i檜2u櫛ak檣6u橾82檗0j檐9p檠6y歜14殮4n毚0v氈ae濘60濱0h濟3g濠31濛59濤8m濫4f濯au澀7o濬3t濡7e濩3f濕80濮6q濰95燧8f營9v燮9f燦0n燭an燬3d燴3d燠9z牆6u獰60獲3f璩71環3b璦01璨0n癆4h療4p盪1m瞰3w瞭4p矯3k磴1p磯3g禧9a禪0v簍4v篾5d簌8d篠9e糞2a糢5h糝7l縮8h績3g繆5i縷4w縲4j繃0c縫2b總aw縱aw繅7n縴6t縹6k繈6u縵53縿7t縯9p罄6y翳9t聱04聲7z聰1c聯4n聳8b膺9v膿62膽1l臉4n膾47臨4r舉3q艱3i薜0d薑3j薔6u薇95薨36薊3g虧4a蟀84蟑af螳8l蟒54蟆51螫80螻4v蟈2w蟋9a褻9f褶ah褸4w褽95覬3g謎5a謗08謙6t講3j謊3c謠9r謝9f謄8o謐5a谿9a豳0h賺aq賽7k購2o賸7z賻2d趨71蹉1i蹊6r轄9b輾ae轂2p轅a0輿9z遽3q還2y邁52邂9f鄹ax醣8l醞a2醜13鍍1y鎂57錨55鍵3i鍊4n鍥6w鍋2w錘18鍾al鍬6v鍛1z鍰3b鍚9q鍔23闊4c闋73闌4f闈95闆07隱9u隸4l雖8f韓2z顆3z颶3q餵95騁10駿3t鮮9c鮫3k鮪95鮭2u鴻36鴿2j麋5a黏5v點1r黜14黝9y黛1k鼾2z齋ad叢1c嚕4w嚮9d壙49壘4j嬸7y懣58擴4c擲ak擾77攆5v擺06擻8c擷9f斷1z曜9r朦59檳0h櫃2u檻3w檸60櫂ag檮8m檯8j歟9z歸2u殯0h瀉9f瀋7y濾4w瀆1y濺3i瀏4t燻9n燼3m燾1n燸7e獷2t獵4q璧0d璿9l甕97癖6i癘4l癒9z瞽2p瞿71瞼3i礎14禮4l穡7o穢3d穠62竄1f竅6v簫9e簪a5簞1l簣4a簡3i糧4o織ak繕7t繞77繚4p繡9j繒ab繙27罈8k翹6v職ak聶5y臍6r臏0h舊3p薩7j藍4f薰9n薺3g薹8j薦3i蟯5o蟬0v蟲12蟠6c覲3m觴7u謨5h謹3m謬5g謫ah豐2b贅as蹙1e蹣6c蹤aw蹟3g蹕0d軀71轉aq轍ah邇25邃8f邈5c醫9t醬3j釐9a鎔7c鎊08鎖8h鎢99鎳5y鎮ai鎬31鎰9t鎘4l鎚18鎗6u闔32闖17闐8q闕73離4l雜a3雙86雛14雞3g霤4t鞣7d鞦70韹3c額23顏9p題8p顎23顓aq颺9q餾4t餿8c餽4a餮8s馥2d騎6r髁3z鬆8b魎4o魍94鯊7r鯉4l鯽a9鯈8r鯀2v鵑3r鵝23鵠38黠9b鼕1w鼬9y儳0v嚥9p壞3a壟4u壢4l寵12龐6d廬4w懲10懷3a懶4f懵59攏4u曠49櫥14櫝1y櫚4w櫓4w瀛9v瀟9e瀨4e瀚2z瀝4l瀕0h瀘4w爍89牘1y犢1y獸81獺8i璽9a瓊6z疇13癟0g癡11矇59礙01禱1n穫3f穩96簾4n簸0j簽6t簷9p籀am繫9a繭3i繹9t繩7z繪3d羅50繳3k羶7t羸4j臘4d藝9t藪8c藥9r藷82蟻9t蠅9v蠍9f蟾0v襠1m襖04襞0d譁39譜6q識80證aj譚8k譎3s譏3g譆9a譙6v贈ab贊a5蹼6q蹶3s蹺6v蹴1e轔4r轎3k辭1b邊0e邋4d醱26醮3k鏡3n鏑1q鏟0v鏃ay鏈4n鏜8l鏝53鏖04鏢0f鏍50鏘6u鏤4v鏗42鏨a5關2s隴4u難5m霪9u霧99韜8m韻a2類4j願a0顛1r颼8c饅53饉3m騖99騙6j鬍38鯨3n鯧0w鯖aj鯛1s鶉19鵡99鵲73鵪02鵬6h麒6r麗4l麴71勸72嚨4u嚶9v嚴9p孀86孃5w寶09巉0v懸9l懺0v攔4f攙0v曦9a朧4u櫬0z瀾4f瀰5a瀲4n爐4w獻9c瓏4u癢9q癥aj礦49礪4l礬27礫4l竇1x競3n籌13籃4f糰8x辮0e繽0h繼3g罌9v臚4w艦3i藹01藺4r蘆4w蘋6n蘇8d蘊a2蠔31襤4f覺3s觸14議9t譯9t譟a7譫ae贏9v贍7t躉21躅an躂1j醴4l釋80鐘al鐃5o鏽9j闡0v霰9c飄6k饒77饑3g馨9g騫6t騰8o騷7n騵a0鰓7k鰍70鹹9c麵5b黨1m鼯99齟3q齣14齡4s儷4l儸50囁5y囀aq囂9e夔4a屬82懼3q懾7w攝7w攜9f斕4f曩5n櫻9v欄4f櫺4s殲3i爛4f犧9a瓖9d瓔9v癩4e矓4u籐8o纏0v續9k羼0v蘗0j蘭4f蘚9c蠣4l蠡4l蠟4d襪91襬06覽4f譴6t護38譽9z贓a6躊13躍a1躋3g轟36辯0e醺9n鐮4n鐳4j鐵8s鐺1m鐸22鐲au鐫3r闢6i響9d顧2p顥31饗9d驅71驃0f驀5h騾50髏4v魑11鰭6r鰥2s鶯9v鶴32鷂9r鶸7i麝7w黯02鼙6i齜0u齦41齧5y儼9p儻8l囈9t囉50孿4x巔1r巒4x彎93懿9t攤8k權72歡3b灑7j灘8k玀50疊1t癮9u癬9l禳76籠4u籟4e聾4u聽8t臟a6襲9a襯0z觼3s讀1y贖82贗9p躑ak躓ak轡6f酈4l鑄an鑑3i鑒3i霽3g霾52韃1j韁3j顫0v饕8m驕3k驍9e髒a6鬚9k鱉0g鰱4n鰾0f鰻53鷓ah鷗69鼴9p齬9z齪1a龔2n囌8d巖9p戀4n攣4x攪3k曬7s欐4l瓚a5竊6w籤6t籣4f籥a1纓9v纖9c纔0m臢a3蘿50蠱2p變0e邐4l邏50鑣0f鑠89鑤09靨9s顯9c饜9p驚3n驛9t驗9p體8p髑1y鱔7t鱗4r鱖2u鷥8a麟4r黴57囑an壩05攬4f灞05癱8k癲1r羈3g蠶0n蠹1y衢71讓76讒0v讖0z艷9p贛2g釀5w鑪4w靂4l靈4s靄01韆6t顰6m驟am鬢0h魘9p鱟37鷹9v鷺4w鹼3i鹽9p鼇04齷98齲71廳8t欖4f灣93籬4l籮50蠻53觀2s躡5y釁9g鑲9d鑰9r顱4w饞0v髖48鬣4q黌36灤4x矚an讚a5鑷5y韉3i驢4w驥3g纜4f讜1m躪4r釅9p鑽az鑾4x鑼50鱷23鱸4w黷1y豔9p鑿a7鸚9v爨1f驪4l鬱9z鸛2s鸞4x籲9z';
  var PY = null;
  // Kanji giapponesi comuni: letture on/kun in Hepburn (senza segni di lunga). Tabella ridotta
  // per il matching cross-script di titoli come 白日 -> hakujitsu. Formato: kanji + letture separate
  // da '/', voci separate da '|', on'yomi prima di kun'yomi. I kanji assenti usano il pinyin.
  var JP_DATA = '一ichi/itsu/hito|二ni/futa|三san/mi|四shi/yon|五go/itsu|六roku/mu|七shichi/nana|八hachi|九kyuu/ku|十juu/to|百hyaku/momo|千sen/chi|万man|億oku|零rei|半han/naka|数suu/kazu|何ka/nani|毎mai|円en/maru|分fun/bun/wakare|時ji/toki|間kan/ma/aida|年nen/toshi|月gatsu/getsu/tsuki|日nichi/jitsu/hi/ka|火ka/hi|水sui/mizu|木moku/ki|金kin/kane|土do/tsuchi|曜yoo|週shuu|朝choo/asa|昼chuu/hiru|夜ya/yoru|今kon/ima|昨saku|明mei/aka|暗an/kura|春shun/haru|夏ka/natsu|秋shuu/aki|冬too/fuyu|山san/yama|川sen/kawa|海kai/umi|空kuu/sora|天ten|地chi|気ki|風fuu/kaze|雨u/ame|雪setsu/yuki|雲un/kumo|星sei/hoshi|光koo/hikari|音on/oto/ne|色shoku/iro|花ka/hana|草soo/kusa|森shin/mori|林rin/hayashi|石seki/ishi|島too/shima|谷koku/tani|野ya/no|原gen/hara|田den/ta|村son/mura|町choo/machi|都to/miyako|京kyoo/kei|東too/higashi|西sei/nishi|南nan/minami|北hoku/kita|中chuu/naka|外gai/soto|内nai/uchi|上joo/ue|下ka/shita|左sa/hidari|右u/migi|前zen/mae|後go/ato|奥oo/oku|辺hen/atari|道doo/michi|路ro|駅eki|車sha/kuruma|船sen/fune|港koo/minato|橋kyoo/hashi|街gai/machi|市shi/ichi|区ku|県ken|国koku/kuni|人jin/hito|男dan/otoko|女jo/onna|子shi/ko|父fu/chichi|母bo/haha|兄kei/ani|弟tei/otoo|姉shi/ane|妹mai/imooto|友yuu/tomo|名mei/na|生sei/i|死shi|命mei/inochi|心shin/kokoro|体tai/karada|手shu/te|足soku/ashi|目moku/me|耳ji/mimi|口koo/kuchi|顔gan/kao|声sei/koe|頭too/atama|髪hatsu/kami|涙rui/namida|血ketsu/chi|胸kyoo/mune|指shi/yubi|愛ai|恋ren/koi|情joo|夢mu/yume|願gan|思shi/omo|想soo|幸koo/shiawa|福fuku|悲hi/kanashi|苦ku/niga|痛tsuu/ita|喜ki/yoroko|楽raku/tano|怒do/ika|哀ai|笑shoo/wara/emi|泣kyuu/na|歌ka/uta|舞bu/mai|語go|話wa|言gen/i/koto|聞bun/ki|見ken/mi|知chi|忘boo/wasure|覚kaku/obo|感kan|考koo/kanga|教kyoo/oshi|習shuu/nara|学gaku/mana|校koo|行koo/i|来rai/ku|帰ki/kae|出shutsu/de|入nyuu/iri|立ritsu/tatsu|起ki/o|歩ho/aru|走soo/hashir|飛hi/tob|書sho/kak|読doku/yom|買bai/kau|売mai/u|待tai/machi|会kai/ai|合goo/awa|開kai/ake|閉hei/to|終shuu/owari|始shi/haji|続zoku/tsuzu|止shi/tom|動doo/ugo|変hen/ka|化ka|同doo/ona|違i/chiga|通tsuu|届todo|戻modor|残zan/noko|消shoo/ki|大dai/oo|小shoo/chii|高koo/taka|低tei/hiku|長choo/naga|短tan/mijika|新shin/atara|古ko/furu|多ta/oo|少shoo/suku|早soo/haya|速soku/haya|遅chi/oso|強kyoo/tsuyo|弱jaku/yowa|白haku/shiro|黒koku/kuro|赤seki/aka|青sei/ao|黄koo/ki|緑ryoku/midori|銀gin|鉄tetsu|広koo/hiro|狭kyoo/sema|深shin/fuka|浅sen/asa|重juu/om|軽kei/karu|細sai/koma|太tai/futo|美bi/utsu|好koo/su|良ryoo/yo|悪aku/waru|真shin/ma|本hon/moto|当too/ata|全zen|正sei/tada|若jaku/waka|老roo/oi|私shi/watashi|僕boku|君kun/kimi|彼kare|誰dare|物mono|事koto|所sho/tokoro|場joo/ba|為tame|者sha/mono|方hoo/kata|力ryoku/chikara|桜oo/sakura|梅bai/ume|鳥choo/tori|犬ken/inu|猫byoo/neko|魚gyo/sakana|虫chuu/mushi|馬ba/uma|牛gyuu/ushi|羊yoo/hitsuji|紅koo/beni|紫shi/murasaki|粉fun/ko|祭sai/matsuri|神shin/kami|寺ji/tera|社sha|城joo|姫ki/hime|唄ba/uta|詩shi|絵kai/e|画ga|映ei|進shin/susu|退tai|遠en/too|近kin/chika|側soku/kawa|隣rin/tonari|過ka/sugi|去kyo/ko|永ei|約yaku';
  // Composti comuni con lettura irregolare (match prima della lettura per singolo kanji).
  var JP_WORDS = {
    '日本':'nihon','本当':'hontoo','今日':'kyoo','明日':'ashita','昨日':'kinoo','今年':'kotoshi',
    '一緒':'issho','大人':'otona','一人':'hitori','二人':'futari','一日':'tsuitachi','花火':'hanabi',
    '時間':'jikan','世界':'sekai'
  };
  var JP = null;
  function jpMap() {
    if (JP) return JP;
    JP = {};
    JP_DATA.split('|').forEach(function (e) { if (e.length > 1) JP[e.charAt(0)] = e.slice(1).split('/'); });
    return JP;
  }
  var JP_MAX = 12;
  // Candidati di romanizzazione: il pinyin resta il primo; poi combinazioni delle letture
  // giapponesi dei kanji (on prima di kun), fermate a JP_MAX stringhe.
  function variants(value) {
    var s = String(value == null ? '' : value);
    try { if (typeof s.normalize === 'function') s = s.normalize('NFKC'); } catch (ignored) {}
    s = s.toLowerCase().replace(/[\u30a1-\u30f6]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
    var base = romanize(value), map = jpMap(), parts = [], i = 0;
    while (i < s.length) {
      var word = s.slice(i, i + 2);
      if (JP_WORDS[word] !== undefined) { parts.push([JP_WORDS[word]]); i += 2; continue; }
      var c = s.charAt(i);
      if (c >= '\u4e00' && c <= '\u9fff' && map[c]) { parts.push(map[c]); i++; continue; }
      var j = i;
      while (j < s.length) {
        var cj = s.charAt(j);
        if (cj >= '\u4e00' && cj <= '\u9fff' && map[cj]) break;
        if (j + 1 < s.length && JP_WORDS[s.slice(j, j + 2)] !== undefined) break;
        j++;
      }
      parts.push([romanize(s.slice(i, j))]);
      i = j;
    }
    var out = [base], seen = {};
    if (base) seen[base] = 1;
    function walk(idx, acc) {
      if (out.length >= JP_MAX) return;
      if (idx === parts.length) {
        if (acc && !seen[acc]) { seen[acc] = 1; out.push(acc); }
        return;
      }
      var alts = parts[idx];
      for (var k = 0; k < alts.length && out.length < JP_MAX; k++) walk(idx + 1, acc + alts[k]);
    }
    walk(0, '');
    return out;
  }
  function pinyin() {
    if (PY) return PY;
    PY = {};
    for (var i = 0; i + 2 < PY_DATA.length; i += 3) {
      PY[PY_DATA.charAt(i)] = PY_SYL[parseInt(PY_DATA.substr(i + 1, 2), 36)] || '';
    }
    return PY;
  }
  var CYR = {
    'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'zh','з':'z','и':'i','й':'y',
    'к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f',
    'х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya',
    'є':'ye','і':'i','ї':'yi','ґ':'g','ў':'u','ђ':'dj','ј':'j','љ':'lj','њ':'nj','ћ':'c','џ':'dz',
    'ѕ':'dz','ѓ':'g','ќ':'k','ѐ':'e','ѝ':'i'
  };
  var KANA = {
    'あ':'a','い':'i','う':'u','え':'e','お':'o','か':'ka','き':'ki','く':'ku','け':'ke','こ':'ko',
    'さ':'sa','し':'shi','す':'su','せ':'se','そ':'so','た':'ta','ち':'chi','つ':'tsu','て':'te','と':'to',
    'な':'na','に':'ni','ぬ':'nu','ね':'ne','の':'no','は':'ha','ひ':'hi','ふ':'fu','へ':'he','ほ':'ho',
    'ま':'ma','み':'mi','む':'mu','め':'me','も':'mo','や':'ya','ゆ':'yu','よ':'yo','ら':'ra','り':'ri',
    'る':'ru','れ':'re','ろ':'ro','わ':'wa','を':'wo','ん':'n','が':'ga','ぎ':'gi','ぐ':'gu','げ':'ge','ご':'go',
    'ざ':'za','じ':'ji','ず':'zu','ぜ':'ze','ぞ':'zo','だ':'da','ぢ':'ji','づ':'zu','で':'de','ど':'do',
    'ば':'ba','び':'bi','ぶ':'bu','べ':'be','ぼ':'bo','ぱ':'pa','ぴ':'pi','ぷ':'pu','ぺ':'pe','ぽ':'po',
    'きゃ':'kya','きゅ':'kyu','きょ':'kyo','しゃ':'sha','しゅ':'shu','しょ':'sho','ちゃ':'cha','ちゅ':'chu','ちょ':'cho',
    'にゃ':'nya','にゅ':'nyu','にょ':'nyo','ひゃ':'hya','ひゅ':'hyu','ひょ':'hyo','みゃ':'mya','みゅ':'myu','みょ':'myo',
    'りゃ':'rya','りゅ':'ryu','りょ':'ryo','ぎゃ':'gya','ぎゅ':'gyu','ぎょ':'gyo','じゃ':'ja','じゅ':'ju','じょ':'jo',
    'びゃ':'bya','びゅ':'byu','びょ':'byo','ぴゃ':'pya','ぴゅ':'pyu','ぴょ':'pyo','ふぁ':'fa','ふぃ':'fi','ふぇ':'fe','ふぉ':'fo',
    'うぁ':'wa','うぃ':'wi','うぇ':'we','うぉ':'wo','ヴぁ':'va','ヴぃ':'vi','ヴ':'vu','ヴぇ':'ve','ヴぉ':'vo',
    'っ':'', 'ー':'','。':'','、':'','・':''
  };
  // Hangul -> Revised Romanization (syllables U+AC00..U+D7A3). Basic rules plus the
  // common vowel liaison (final moves to a following silent ㅇ) and nasal/liquid assimilation.
  var H_INIT = ['g','kk','n','d','tt','r','m','b','pp','s','ss','','j','jj','ch','k','t','p','h'];
  var H_MED = ['a','ae','ya','yae','eo','e','yeo','ye','o','wa','wae','oe','yo','u','wo','we','wi','yu','eu','ui','i'];
  var H_FIN = ['','k','k','k','n','n','n','t','l','k','m','l','l','l','p','l','m','p','p','t','t','ng','t','t','k','t','p','t'];
  // Final consonant as the onset of the next syllable (final + silent ㅇ).
  var H_ONSET = ['','g','kk','ks','n','nj','n','d','r','lg','lm','lb','ls','lt','lp','r','m','b','bs','s','ss','ng','j','ch','k','t','p',''];
  function hangulAt(s, i) {
    var out = '', override = null;
    while (i < s.length) {
      var code = s.charCodeAt(i);
      if (code < 0xac00 || code > 0xd7a3) break;
      code -= 0xac00;
      var cho = Math.floor(code / 588), jung = Math.floor((code % 588) / 28), jong = code % 28;
      out += (override !== null ? override : H_INIT[cho]) + H_MED[jung];
      override = null;
      if (jong) {
        var next = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
        var ncho = (next >= 0xac00 && next <= 0xd7a3) ? Math.floor((next - 0xac00) / 588) : -1;
        if (ncho === 11) {
          out += H_ONSET[jong];
        } else if (ncho < 0) {
          out += H_FIN[jong];
        } else {
          var f = H_FIN[jong], n = H_INIT[ncho];
          if (f === 'k' || f === 't' || f === 'p') {
            if (n === 'n' || n === 'm') f = f === 'k' ? 'ng' : f === 'p' ? 'm' : 'n';
            else if (n === 'r') { if (f === 'k') { f = 'ng'; n = 'n'; } else if (f === 'p') { f = 'm'; n = 'n'; } else n = 'l'; }
          } else if (f === 'ng' || f === 'm') {
            if (n === 'r') n = 'n';
          } else if (f === 'n') {
            if (n === 'r') { f = 'l'; n = 'l'; }
          } else if (f === 'l') {
            if (n === 'n' || n === 'r') n = 'l';
          }
          out += f;
          override = n;
        }
      }
      i++;
    }
    return { out: out, last: i - 1 };
  }
  function romanize(value) {
    var s = String(value == null ? '' : value);
    try { if (typeof s.normalize === 'function') s = s.normalize('NFKC'); } catch (ignored) {}
    // カタカナはひらがなに写像してから変換する。ラテン字は小文字に畳む。
    s = s.toLowerCase().replace(/[\u30a1-\u30f6]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
    var py = null, out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i), two = s.slice(i, i + 2);
      if (KANA[two] !== undefined) { out += KANA[two]; i++; continue; }
      if (KANA[c] !== undefined) { out += KANA[c]; continue; }
      if (CYR[c] !== undefined) { out += CYR[c]; continue; }
      if (c >= '\uac00' && c <= '\ud7a3') {
        var h = hangulAt(s, i); out += h.out; i = h.last; continue;
      }
      if (c >= '\u4e00' && c <= '\u9fff') {
        if (!py) py = pinyin();
        if (py[c] !== undefined) { out += py[c]; continue; }
      }
      // ラテン字のダイアクリティカルマーク: é->e, đ->d, ß->ss, ø->o, ł->l…
      if ((c >= '\u00c0' && c <= '\u024f') || (c >= '\u1e00' && c <= '\u1eff')) {
        var f = c;
        try { f = c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (ignored) {}
        if (f.length === 1 && /[a-z]/.test(f)) { out += f; continue; }
      }
      if (c === '\u0111' || c === '\u00f0') { out += 'd'; continue; }
      if (c === '\u00fe') { out += 'th'; continue; }
      if (c === '\u00df') { out += 'ss'; continue; }
      if (c === '\u00e6') { out += 'ae'; continue; }
      if (c === '\u0153') { out += 'oe'; continue; }
      if (c === '\u00f8') { out += 'o'; continue; }
      if (c === '\u0142') { out += 'l'; continue; }
      if (/[a-z0-9]/.test(c)) out += c;
    }
    return out;
  }
  var NATIVE_ROMAN = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\u0400-\u04ff\uac00-\ud7af]/;
  function hasNative(value) { return NATIVE_ROMAN.test(String(value == null ? '' : value)); }
  return { romanize: romanize, variants: variants, hasNative: hasNative };
})();

var NC_JIOSAAVN = (function(){
  var B64_STD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

  function base64ToBytes(b64) {
    var clean = String(b64 || '').replace(/[\r\n\s]/g, '').replace(/-/g, '+').replace(/_/g, '/');
    while (clean.length % 4 !== 0) clean += '=';
    var out = [];
    for (var i = 0; i < clean.length; i += 4) {
      var c0 = B64_STD.indexOf(clean.charAt(i));
      var c1 = B64_STD.indexOf(clean.charAt(i + 1));
      var c2 = clean.charAt(i + 2) === '=' ? -1 : B64_STD.indexOf(clean.charAt(i + 2));
      var c3 = clean.charAt(i + 3) === '=' ? -1 : B64_STD.indexOf(clean.charAt(i + 3));
      if (c0 < 0 || c1 < 0) break;
      var n = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
      out.push((n >> 16) & 255);
      if (c2 >= 0) out.push((n >> 8) & 255);
      if (c3 >= 0) out.push(n & 255);
    }
    return out;
  }

  function bytesToBase64(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var b0 = bytes[i] & 255;
      var has1 = i + 1 < bytes.length;
      var has2 = i + 2 < bytes.length;
      var b1 = has1 ? (bytes[i + 1] & 255) : 0;
      var b2 = has2 ? (bytes[i + 2] & 255) : 0;
      var n = (b0 << 16) | (b1 << 8) | b2;
      out += B64_STD.charAt((n >> 18) & 63);
      out += B64_STD.charAt((n >> 12) & 63);
      out += has1 ? B64_STD.charAt((n >> 6) & 63) : '=';
      out += has2 ? B64_STD.charAt(n & 63) : '=';
    }
    return out;
  }

  function hexToBytes(hex) {
    var s = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
    var out = [];
    for (var i = 0; i + 1 < s.length; i += 2) {
      out.push(parseInt(s.substring(i, i + 2), 16) & 255);
    }
    return out;
  }

  function b64urlFromHex(hex) {
    return bytesToBase64(hexToBytes(hex))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  function randomHex(byteCount) {
    var s = '';
    for (var i = 0; i < byteCount; i++) {
      var b = Math.floor(Math.random() * 256);
      s += (b < 16 ? '0' : '') + b.toString(16);
    }
    return s;
  }

  function bytesToUtf8(bytes) {
    var out = '';
    var i = 0;
    while (i < bytes.length) {
      var b0 = bytes[i++] & 255;
      if (b0 < 0x80) {
        out += String.fromCharCode(b0);
      } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
        var b1 = bytes[i++] & 255;
        out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
      } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
        var c1 = bytes[i++] & 255;
        var c2 = bytes[i++] & 255;
        out += String.fromCharCode(((b0 & 0x0f) << 12) | ((c1 & 0x3f) << 6) | (c2 & 0x3f));
      } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
        var d1 = bytes[i++] & 255;
        var d2 = bytes[i++] & 255;
        var d3 = bytes[i++] & 255;
        var cp = (((b0 & 0x07) << 18) | ((d1 & 0x3f) << 12) | ((d2 & 0x3f) << 6) | (d3 & 0x3f)) - 0x10000;
        out += String.fromCharCode(0xd800 + ((cp >> 10) & 0x3ff), 0xdc00 + (cp & 0x3ff));
      }
    }
    return out;
  }

  function pkcePair() {
    var verifier = b64urlFromHex(randomHex(32));
    var challenge = b64urlFromHex(myspoti.util.sha256(verifier));
    return { verifier: verifier, challenge: challenge };
  }

  // ── Pure-JS DES-ECB Decryptor for JioSaavn (`SaavnService.kt`, key "38346591")

  var DES_IP = [
    58,50,42,34,26,18,10,2, 60,52,44,36,28,20,12,4,
    62,54,46,38,30,22,14,6, 64,56,48,40,32,24,16,8,
    57,49,41,33,25,17,9,1,  59,51,43,35,27,19,11,3,
    61,53,45,37,29,21,13,5, 63,55,47,39,31,23,15,7
  ];
  var DES_FP = [
    40,8,48,16,56,24,64,32, 39,7,47,15,55,23,63,31,
    38,6,46,14,54,22,62,30, 37,5,45,13,53,21,61,29,
    36,4,44,12,52,20,60,28, 35,3,43,11,51,19,59,27,
    34,2,42,10,50,18,58,26, 33,1,41,9,49,17,57,25
  ];
  var DES_E = [
    32,1,2,3,4,5,     4,5,6,7,8,9,
    8,9,10,11,12,13,  12,13,14,15,16,17,
    16,17,18,19,20,21,20,21,22,23,24,25,
    24,25,26,27,28,29,28,29,30,31,32,1
  ];
  var DES_P = [
    16,7,20,21,29,12,28,17, 1,15,23,26,5,18,31,10,
    2,8,24,14,32,27,3,9,    19,13,30,6,22,11,4,25
  ];
  var DES_PC1 = [
    57,49,41,33,25,17,9,  1,58,50,42,34,26,18,
    10,2,59,51,43,35,27,  19,11,3,60,52,44,36,
    63,55,47,39,31,23,15, 7,62,54,46,38,30,22,
    14,6,61,53,45,37,29,  21,13,5,28,20,12,4
  ];
  var DES_PC2 = [
    14,17,11,24,1,5,   3,28,15,6,21,10,
    23,19,12,4,26,8,   16,7,27,20,13,2,
    41,52,31,37,47,55, 30,40,51,45,33,48,
    44,49,39,56,34,53, 46,42,50,36,29,32
  ];
  var DES_SHIFTS = [1,1,2,2,2,2,2,2,1,2,2,2,2,2,2,1];
  var DES_SBOX = [
    [14,4,13,1,2,15,11,8,3,10,6,12,5,9,0,7, 0,15,7,4,14,2,13,1,10,6,12,11,9,5,3,8, 4,1,14,8,13,6,2,11,15,12,9,7,3,10,5,0, 15,12,8,2,4,9,1,7,5,11,3,14,10,0,6,13],
    [15,1,8,14,6,11,3,4,9,7,2,13,12,0,5,10, 3,13,4,7,15,2,8,14,12,0,1,10,6,9,11,5, 0,14,7,11,10,4,13,1,5,8,12,6,9,3,2,15, 13,8,10,1,3,15,4,2,11,6,7,12,0,5,14,9],
    [10,0,9,14,6,3,15,5,1,13,12,7,11,4,2,8, 13,7,0,9,3,4,6,10,2,8,5,14,12,11,15,1, 13,6,4,9,8,15,3,0,11,1,2,12,5,10,14,7, 1,10,13,0,6,9,8,7,4,15,14,3,11,5,2,12],
    [7,13,14,3,0,6,9,10,1,2,8,5,11,12,4,15, 13,8,11,5,6,15,0,3,4,7,2,12,1,10,14,9, 10,6,9,0,12,11,7,13,15,1,3,14,5,2,8,4, 3,15,0,6,10,1,13,8,9,4,5,11,12,7,2,14],
    [2,12,4,1,7,10,11,6,8,5,3,15,13,0,14,9, 14,11,2,12,4,7,13,1,5,0,15,10,3,9,8,6, 4,2,1,11,10,13,7,8,15,9,12,5,6,3,0,14, 11,8,12,7,1,14,2,13,6,15,0,9,10,4,5,3],
    [12,1,10,15,9,2,6,8,0,13,3,4,14,7,5,11, 10,15,4,2,7,12,9,5,6,1,13,14,0,11,3,8, 9,14,15,5,2,8,12,3,7,0,4,10,1,13,11,6, 4,3,2,12,9,5,15,10,11,14,1,7,6,0,8,13],
    [4,11,2,14,15,0,8,13,3,12,9,7,5,10,6,1, 13,0,11,7,4,9,1,10,14,3,5,12,2,15,8,6, 1,4,11,13,12,3,7,14,10,15,6,8,0,5,9,2, 6,11,13,8,1,4,10,7,9,5,0,15,14,2,3,12],
    [13,2,8,4,6,15,11,1,10,9,3,14,5,0,12,7, 1,15,13,8,10,3,7,4,12,5,6,11,0,14,9,2, 7,11,4,1,9,12,14,2,0,6,10,13,15,3,5,8, 2,1,14,7,4,10,8,13,15,12,9,0,3,5,6,11]
  ];

  function desBytesToBits(bytes, offset, len) {
    var bits = [];
    for (var i = 0; i < len; i++) {
      var b = bytes[offset + i] & 255;
      for (var bit = 7; bit >= 0; bit--) bits.push((b >> bit) & 1);
    }
    return bits;
  }

  function desBitsToBytes(bits) {
    var out = [];
    for (var i = 0; i < bits.length; i += 8) {
      var b = 0;
      for (var j = 0; j < 8; j++) b = (b << 1) | (bits[i + j] & 1);
      out.push(b);
    }
    return out;
  }

  function desPermute(bits, table) {
    var out = new Array(table.length);
    for (var i = 0; i < table.length; i++) out[i] = bits[table[i] - 1];
    return out;
  }

  function desRotLeft28(arr, n) {
    return arr.slice(n).concat(arr.slice(0, n));
  }

  function desSubkeys(asciiKey8) {
    var keyBytes = [];
    for (var i = 0; i < 8; i++) keyBytes.push(asciiKey8.charCodeAt(i) & 255);
    var k56 = desPermute(desBytesToBits(keyBytes, 0, 8), DES_PC1);
    var c = k56.slice(0, 28);
    var d = k56.slice(28, 56);
    var subkeys = [];
    for (var r = 0; r < 16; r++) {
      c = desRotLeft28(c, DES_SHIFTS[r]);
      d = desRotLeft28(d, DES_SHIFTS[r]);
      subkeys.push(desPermute(c.concat(d), DES_PC2));
    }
    return subkeys;
  }

  var SAAVN_SUBKEYS = null;

  function desDecryptBlock(blockBits, subkeys) {
    var perm = desPermute(blockBits, DES_IP);
    var l = perm.slice(0, 32);
    var r = perm.slice(32, 64);
    for (var round = 15; round >= 0; round--) {
      var expR = desPermute(r, DES_E);
      var k = subkeys[round];
      var sOut = [];
      for (var s = 0; s < 8; s++) {
        var off = s * 6;
        var b0 = expR[off] ^ k[off];
        var b1 = expR[off + 1] ^ k[off + 1];
        var b2 = expR[off + 2] ^ k[off + 2];
        var b3 = expR[off + 3] ^ k[off + 3];
        var b4 = expR[off + 4] ^ k[off + 4];
        var b5 = expR[off + 5] ^ k[off + 5];
        var row = (b0 << 1) | b5;
        var col = (b1 << 3) | (b2 << 2) | (b3 << 1) | b4;
        var val = DES_SBOX[s][row * 16 + col];
        sOut.push((val >> 3) & 1, (val >> 2) & 1, (val >> 1) & 1, val & 1);
      }
      var f = desPermute(sOut, DES_P);
      var nextR = new Array(32);
      for (var x = 0; x < 32; x++) nextR[x] = l[x] ^ f[x];
      l = r;
      r = nextR;
    }
    return desPermute(r.concat(l), DES_FP);
  }

  function saavnDecryptUrl(encryptedBase64) {
    if (!encryptedBase64) return '';
    var cipher = base64ToBytes(encryptedBase64);
    if (!cipher.length || cipher.length % 8 !== 0) return '';
    if (!SAAVN_SUBKEYS) SAAVN_SUBKEYS = desSubkeys('38346591');
    var plainBytes = [];
    for (var off = 0; off < cipher.length; off += 8) {
      var blk = desDecryptBlock(desBytesToBits(cipher, off, 8), SAAVN_SUBKEYS);
      var dec = desBitsToBytes(blk);
      for (var j = 0; j < 8; j++) plainBytes.push(dec[j]);
    }
    var pad = plainBytes[plainBytes.length - 1];
    if (pad >= 1 && pad <= 8) {
      var validPad = true;
      for (var p = 1; p <= pad; p++) {
        if (plainBytes[plainBytes.length - p] !== pad) {
          validPad = false;
          break;
        }
      }
      if (validPad) plainBytes.length -= pad;
    }
    return bytesToUtf8(plainBytes).trim();
  }


var pauseUntil=0, recordingMatcher=null, recoveryMemory=null;
function txt(x){return String(x==null?'':x);}
function norm(x){var s=txt(x).toLowerCase();try{s=s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');}catch(ignored){}return s.replace(/[^a-z0-9\u00c0-\u024f\u0370-\u06ff\u0900-\u097f\u0980-\u09ff\u0a00-\u0a7f\u0a80-\u0aff\u0b00-\u0b7f\u0b80-\u0bff\u0c00-\u0c7f\u0c80-\u0cff\u0d00-\u0d7f\u0e00-\u0e7f\u0e80-\u0eff\u1000-\u109f\u10a0-\u10ff\u1200-\u137f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]+/g,' ').trim();}
function jioText(v){
 return txt(v).replace(/&amp;|&quot;|&apos;|&lt;|&gt;|&#(?:x[0-9a-f]+|[0-9]+);/gi,function(e){
  var known={'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>'},k=e.toLowerCase();
  if(Object.prototype.hasOwnProperty.call(known,k))return known[k];
  var n=k.indexOf('&#x')===0?parseInt(k.slice(3,-1),16):parseInt(k.slice(2,-1),10);
  return n>0&&n<=65535?String.fromCharCode(n):e;
 }).trim();
}
// B107 JIO catalogue compatibility: keep historical credits and parse structured roles.
function jioNames(v){
 if(v==null)return [];
 if(typeof v==='string')return jioText(v).split(/,\s*/).map(function(n){return n.trim();}).filter(Boolean);
 if(Array.isArray(v)){var all=[];v.slice(0,30).forEach(function(a){var names=typeof a==='string'?jioNames(a):a&&typeof a==='object'?jioNames(a.name||a.artistName||a.artist_name):[];names.forEach(function(n){if(all.indexOf(n)<0)all.push(n);});});return all;}
 if(typeof v==='object')return jioNames(v.name||v.artistName||v.artist_name);
 return [];
}
function jioPrimary(v){
 if(v&&typeof v==='object'&&!Array.isArray(v))return jioNames(v.primary||v.primary_artists||v.primaryArtists||v.singers||v.singer);
 return jioNames(v);
}
function artist(t){return jioNames(t.artist)[0]||jioNames(t.artists)[0]||'';}
function jioQueries(track){
 var title=jioText(track.title),lead=artist(track),primary=jioNames(track.artists)[0]||lead;
 var ordered=[lead+' '+title,title+' '+lead];
 if(primary&&norm(primary)!==norm(lead))ordered.push(primary+' '+title);
 ordered.push(title);
 var seen={};return ordered.map(function(q){return q.trim();}).filter(function(q){var k=q.toLowerCase();if(!k||seen[k])return false;seen[k]=true;return true;}).slice(0,4);
}
function jioDuration(mi,x){
 var s=mi.duration||x.duration, n=Number(s);
 if(typeof s==='string'&&/^\d{1,3}:[0-5]\d$/.test(s)){var p=s.split(':');n=Number(p[0])*60+Number(p[1]);}
 if(!(n>0&&n<=86400))n=Number(mi.durationMs||x.durationMs||mi.duration_ms||x.duration_ms)/1000;
 return isFinite(n)&&n>0&&n<=86400?n:0;
}
function jioCatalogueCandidate(x,track,admission){
 function reject(reason){if(admission)admission[reason]=(admission[reason]||0)+1;return null;}
 if(!x||typeof x!=='object'||Array.isArray(x))return reject('invalid-row');
 var id=x.id||x.songId||x.song_id;
 if((typeof id!=='string'&&typeof id!=='number')||!String(id).trim())return reject('missing-id');
 if(x.type&&String(x.type).toLowerCase()!=='song'&&String(x.type).toLowerCase()!=='track')return reject('not-song');
 var mi=x.more_info||x.moreInfo||{};
 function denied(v){return v===false||v===0||/^(false|0)$/i.test(String(v));}
 function yes(v){return v===true||v===1||/^(true|1)$/i.test(String(v));}
 // Catalogue rights metadata is not a recording identity field. Explicit streaming denial remains enforced.
 if(denied(x.streamable)||denied(mi.streamable)||denied(x.allowStreaming)||denied(mi.allowStreaming))return reject('stream-denied');
 if(yes(x.preview)||yes(mi.preview)||yes(x.drm)||yes(mi.drm))return reject('preview-or-drm');
 var map=mi.artistMap||x.artistMap||{},names=jioNames(map.primary_artists);
 if(!names.length)names=jioNames(map.primaryArtists||map.primary);
 if(!names.length)names=jioNames(mi.primary_artists)||[];
 if(!names.length)names=jioNames(x.primary_artists);
 if(!names.length)names=jioNames(x.primaryArtists||mi.primaryArtists);
 if(!names.length)names=jioPrimary(x.artists);
 if(!names.length)names=jioPrimary(mi.artists);
 if(!names.length)names=jioNames(x.artist||mi.artist);
 if(!names.length)names=jioNames(mi.singers||x.singers);
 // Restore b105 catalogue evidence, not its old substring admission. Music
 // and subtitle may name a composer or album: accept only a complete exact
 // requested lead credit, and only when structured performer data is absent.
 if(!names.length&&track){
  var lead=norm(artist(track));
  var legacy=[mi.music,x.subtitle];
  for(var j=0;j<legacy.length&&!names.length;j++){
   var credit=jioNames(legacy[j]);
   if(lead&&credit.length===1&&norm(credit[0])===lead)names=credit;
  }
 }
 var seconds=jioDuration(mi,x);
 return {id:id,title:jioText(x.title||x.song||x.name),artists:names,duration:seconds,
 isrc:mi.isrc||x.isrc,version:jioText(mi.version||x.version),title_version:jioText(mi.title_version||x.title_version),streamable:x.streamable};
}
function jioTrace(stage,result,status){
 try{myspoti.log('[JIO] stage='+stage+' result='+result+(status===undefined?'':' http='+status));}catch(ignored){}
}
function jioRows(data){
 if(!data||typeof data!=='object'||data.success===false||data.ok===false||data.error)return null;
 if(Array.isArray(data.results))return data.results;
 if(data.data&&Array.isArray(data.data.results))return data.data.results;
 if(data.songs&&Array.isArray(data.songs.results))return data.songs.results;
 if(data.songs&&Array.isArray(data.songs.data))return data.songs.data;
 if(data.data&&Array.isArray(data.data.songs))return data.data.songs;
 if(data.data&&data.data.songs&&Array.isArray(data.data.songs.results))return data.data.songs.results;
 return null;
}
var jioRejectReason=null;
function jget(url,ms,headers,out){
 try{
  if(typeof NC_RATE!=='undefined'&&!NC_RATE.allow(url)){out.status=0;out.rateLimited=true;return null;}
  var r=myspoti.http.request({url:url,method:'GET',headers:headers||{},timeout:ms});
  out.status=Number(r&&r.status)||0;
  if(typeof NC_RATE!=='undefined')NC_RATE.observe(url,out.status,r&&r.headers);
  if(out.status===429||out.status===503){
   var headersOut=r.headers||{},retry='';
   Object.keys(headersOut).forEach(function(k){if(k.toLowerCase()==='retry-after')retry=String(headersOut[k]);});
   var wait=/^\d+(?:\.\d+)?$/.test(retry)?Number(retry)*1000:Date.parse(retry)-Date.now();
   pauseUntil=Math.max(pauseUntil,Date.now()+Math.max(30000,isFinite(wait)?wait:0));
  }
  if(!r||r.error||r.ok===false||out.status>=400)return null;
  var body=r.body;
  return typeof body==='string'?JSON.parse(body):(body&&typeof body==='object'?body:null);
 }catch(e){return null;}
}
// B107: bounded profile-scoped Jio stream refusal record, no URLs or response bodies.
function jioHealthOwner(){try{return String(myspoti.settings.get('b63Profile')||'default');}catch(ignored){return 'default';}}
function jioHealthRead(){
 var owner=jioHealthOwner(),now=Date.now(),row=null;
 try{row=myspoti.storage.get('jio_stream_health_v1');}catch(ignored){}
 return row&&row.owner===owner&&Number(row.at)<=now&&now-Number(row.at)<=120000?row:{owner:owner,at:now,count:0,until:0};
}
function jioNoteMedia(status){
 var row=jioHealthRead(),now=Date.now();
 if(status===200||status===206){row.count=0;row.until=0;}
 else if(status===403){
  if(Number(row.until)>now)return;
  row.count=now-Number(row.at)<=30000?Math.min(2,(Number(row.count)||0)+1):1;
  if(row.count>=2){row.until=now+60000;try{myspoti.log('[JIO] stage=admission result=stream-cooldown cooldown_ms=60000');}catch(ignored){}}
 }else return;
 row.at=now;try{myspoti.storage.set('jio_stream_health_v1',row);}catch(ignored){}
}
function jioStreamHeld(){var row=jioHealthRead(),now=Date.now();return Number(row.until)>now&&Number(row.until)<=now+60000;}
function jioDeclaredFormat(contentType,body,bytes){
 var ct=String(contentType||'').toLowerCase().trim(),mime=ct.split(';')[0].trim();
 if(/^(text\/|application\/(?:json|xml|problem\+json))/.test(mime)||mime==='audio/opus'||/codecs\s*=\s*["']?opus/.test(ct))return 'unknown';
 var declared=/^audio\/(?:mpeg|mp3|x-mp3|mpeg3|x-mpeg3|x-mpeg|mpga)$/.test(mime)?'mp3':
   /^audio\/(?:aac|aacp|x-aac)$/.test(mime)||/codecs\s*=\s*["']?mp4a\.40\./.test(ct)?'aac':
   /^(audio\/(?:mp4|m4a|x-m4a)|application\/mp4)$/.test(mime)?'mp4-container':'unknown';
 // ID3 is not exclusive to MP3. Validate Layer III or ADTS when bytes are available.
 var sig='unknown',off=0;
 if(bytes&&bytes.length>=10&&bytes[0]===73&&bytes[1]===68&&bytes[2]===51&&
    bytes[6]<128&&bytes[7]<128&&bytes[8]<128&&bytes[9]<128)
   off=10+(bytes[6]<<21)+(bytes[7]<<14)+(bytes[8]<<7)+bytes[9];
 if(bytes&&bytes.length>=off+4&&bytes[off]===255){
   var h=bytes[off+1],n=bytes[off+2],rate=(n>>4)&15;
   if((h&224)===224&&((h>>3)&3)!==1&&((h>>1)&3)===1&&rate>0&&rate<15&&((n>>2)&3)!==3)sig='mp3';
   else if((h&246)===240&&((n>>2)&15)<13)sig='aac';
 }
 if(String(body||'').substring(4,8)==='ftyp'||(bytes&&bytes.length>=8&&bytes[4]===102&&bytes[5]===116&&bytes[6]===121&&bytes[7]===112))sig='mp4-container';
 if(sig!=='unknown'&&declared!=='unknown'&&sig!==declared&&!(sig==='mp4-container'&&declared==='aac'))return 'unknown';
 if(sig!=='unknown')return sig;
 // Explicit service MIME is a declaration, not a measured bitrate or playback proof.
 return declared;
}
function jioContentType(r){
 var ct='';if(r&&r.headers)for(var h in r.headers)if(h.toLowerCase()==='content-type')ct=String(r.headers[h]||'').toLowerCase();
 return ct;
}
function jioProbeMedia(url,deadline){
 var headers={Range:'bytes=0-41',Accept:'audio/*,*/*'},timeout=Math.min(2100,deadline-Date.now()-250);
 // Build618 historical HTTP transport, using only the catalogue-issued address.
 var r=myspoti.http.request({url:url,method:'GET',timeout:timeout,headers:headers});
 var status=Number(r&&r.status||0),ct=jioContentType(r),body=r&&typeof r.body==='string'?r.body:'',bytes=null;
 var format=jioDeclaredFormat(ct,body,null);
 // Only inspect bytes of a successful partial response. Never retry a refusal
 // via another transport, altered URL or quality rendition.
 if(r&&!r.error&&status===206&&format==='unknown'&&!/^(text\/|application\/(?:json|xml))/.test(ct)&&
    myspoti.http&&typeof myspoti.http.get==='function'&&deadline-Date.now()>1000){
   var br=myspoti.http.get(url,{base64Range:true,headers:headers,timeout:Math.min(1200,deadline-Date.now()-250)});
   var bs=Number(br&&br.status||0);
   if(bs===401||bs===403||bs===451||bs===429)return {response:br,status:bs,contentType:jioContentType(br),format:'unknown'};
   if(br&&!br.error&&bs===206){
      var raw=typeof br.body==='string'?br.body:'';
      if(raw.length<=128&&/^[A-Za-z0-9+/]+={0,2}$/.test(raw))try{bytes=base64ToBytes(raw);}catch(ignored){}
      format=jioDeclaredFormat(jioContentType(br)||ct,'',bytes);
   }
 }
 return {response:r,status:status,contentType:ct,format:format};
}
function resolve(track,deadline,smartSaver,diagnostics){
 if(Date.now()<pauseUntil||jioStreamHeld()){if(diagnostics)diagnostics.reason='JIO_SOURCE_COOLDOWN';jioTrace('admission','server-cooldown');return null;}
 if(deadline-Date.now()<2000){jioTrace('admission','budget');return null;}
 var title=jioText(track.title),lead=artist(track);
 if(!title||!lead){jioTrace('admission','missing-metadata');return null;}
 if(!recordingMatcher){jioTrace('admission','matcher-unavailable');return null;}
 var queries=jioQueries(track),best=null,score=-1,nearest=[];
 var rememberedId=recoveryMemory?recoveryMemory.lookup(track):'';
 var seenRows=0,validRows=0,identityMiss=0,unavailable=0,reasons={},admission={};
 for(var qi=0;qi<queries.length&&!best;qi++){
  if(deadline-Date.now()<2000||Date.now()<pauseUntil)break;
  // Query expansion changes discovery only, never recording admission.
  // Preserve the audio reserve and avoid speculative extra requests.
  if(qi>=2&&track.ahead===true)break;
  var api='https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&p=1&n=10&q='+encodeURIComponent(queries[qi]);
  var searchOutcome={};jioTrace('catalog','attempt');
  try{myspoti.log('[JIO-QUERY] index='+(qi+1)+' kind='+(queries[qi]===title?'title-only':'title-artist')+' remaining_ms='+Math.max(0,deadline-Date.now()));}catch(ignored){}
  // B79 compatibility: catalogue request headers only; never propagate to media or other providers.
  var data=jget(api,Math.min(qi?1800:2300,deadline-Date.now()-1300),{'X-Forwarded-For':'49.36.0.1','X-Real-IP':'49.36.0.1','Accept-Language':'en-IN,en;q=0.9'},searchOutcome);
  var rows=jioRows(data);
  if(!rows){jioTrace('catalog',Date.now()<pauseUntil?'server-cooldown':'inconclusive',searchOutcome.status||0);continue;}
  jioTrace('catalog',rows.length?'response':'empty',searchOutcome.status||0);
  for(var i=0;i<Math.min(rows.length,10);i++){
   seenRows++;
   var x=rows[i],candidate=jioCatalogueCandidate(x,track,admission);if(!candidate)continue;
   validRows++;
   var m=recordingMatcher(track,candidate,'jio');
   if(!m){identityMiss++;var reason=jioRejectReason?jioRejectReason(track,candidate,'jio'):'identity';reasons[reason]=(reasons[reason]||0)+1;
    if(nearest.length<6)nearest.push({title:candidate.title,artists:candidate.artists.slice(0,4),duration:candidate.duration,version:candidate.version,reason:reason});
    continue;}
   var mi=x.more_info||x.moreInfo||{},enc=mi.encrypted_media_url||x.encrypted_media_url;if(!enc){unavailable++;continue;}
   if(m&&(m.score>score||(m.score===score&&String(m.id)===rememberedId))){
    score=m.score;best={enc:enc,high:String(mi['320kbps']).toLowerCase()==='true',match:m};
   }
  }
 }
 if(!best){
  jioTrace('match',unavailable?'matched-no-stream':seenRows?'no-safe-match':'empty-or-inconclusive');
  try{myspoti.log('[JIO-MATCH] rows='+seenRows+' eligible='+validRows+' identity_rejected='+identityMiss+' matched_no_stream='+unavailable+' admission='+JSON.stringify(admission)+' reasons='+JSON.stringify(reasons));}catch(ignored){}
  try{myspoti.log('[JIO-MATCH-DETAIL] requested='+JSON.stringify({title:title,artist:lead})+' candidates='+JSON.stringify(nearest));}catch(ignored){}
  if(diagnostics)diagnostics.reason=unavailable?'JIO_MATCH_NO_STREAM':seenRows?'JIO_IDENTITY_REJECTED':'JIO_CATALOG_EMPTY';
  return null;
 } NC_DEV_WRITE('[WHALE268] JioSaavn MATCH: accettato; variante320_dichiarata='+ (best.high?'si':'no'));
 var url=saavnDecryptUrl(best.enc);if(!/^https?:\/\//i.test(url)){NC_DEV_WRITE('[WHALE268] JioSaavn URL: decodifica non valida');return null;}url=url.replace(/^http:/i,'https:');
 // The catalogue-provided media address is the only candidate.
 // Do not synthesize a different rendition: signatures/entitlements can be URL-specific.
 var variants=[{url:url,kbps:0}];
 jioTrace('stream','original-address');
 jioTrace('stream','legacy-request');
 for(var k=0;k<variants.length;k++){
  if(deadline-Date.now()<1100){jioTrace('stream','budget');break;}
  var v=variants[k];
  // Another worker may have established a profile hold during catalogue lookup.
  if(jioStreamHeld()){if(diagnostics)diagnostics.reason='JIO_SOURCE_COOLDOWN';jioTrace('admission','server-cooldown');return null;}
  try{
   var probe=jioProbeMedia(v.url,deadline),r=probe.response,status=probe.status,ct=probe.contentType;
   if(status===401||status===403||status===451||status===429){
    jioNoteMedia(status);
    if(diagnostics)diagnostics.reason=status===429?'JIO_RATE_LIMIT':'JIO_ACCESS_DENIED';
    jioTrace('stream',status===429?'rate-limited':'access-denied',status);return null;
   }
   if(r&&!r.error&&(status===200||status===206)&&ct.indexOf('text/html')<0&&ct.indexOf('application/json')<0&&ct.indexOf('text/plain')<0){
    {
     NC_DEV_WRITE('[WHALE268] JioSaavn URL: HTTP='+status+' tipo='+(ct||'ND')+' variante_richiesta='+(v.kbps||'originale')+'kbps; bitrate_effettivo=NON_VERIFICATO');
     var declaredFormat=probe.format;
     if(declaredFormat==='unknown'){
       try{myspoti.log('[JIO-CODEC] result=unconfirmed');}catch(ignored){}
       continue;
     }
     jioNoteMedia(status);
     try{myspoti.log('[JIO-CODEC] result=admitted format='+declaredFormat);}catch(ignored){}
     if(recoveryMemory)recoveryMemory.save(track,best.match);
     return {url:v.url,provider:'JioSaavn',format:declaredFormat,kbps:v.kbps||0,
       requestedKbps:v.kbps||0,bitrateVerified:false,durationMs:best.match.duration,isrcMatched:best.match.matched===true};
    }
   }
   NC_DEV_WRITE('[WHALE268] JioSaavn URL: variante='+v.kbps+' HTTP='+status+' tipo='+(ct||'ND')+' errore='+(r&&r.error?String(r.error).slice(0,90):'nessuno')+' non valida');
  }catch(e){NC_DEV_WRITE('[WHALE268] JioSaavn URL: variante='+v.kbps+' eccezione='+String(e).slice(0,110));}
 }
jioTrace('stream','no-validated-variant');return null;
}
return {resolve:resolve,admissionReason:function(){return Date.now()<pauseUntil||jioStreamHeld()?'jio-source-cooldown':'';},reset:function(){pauseUntil=0;},configureRecording:function(matcher,reject){recordingMatcher=matcher;jioRejectReason=reject||null;},setRecoveryMemory:function(m){recoveryMemory=m;}};
})();
/* ── NetEase · HQ + lossy (Aura NETEASE_FAST) ──────────────────────────────────────── */
var NETEASE_FAST = (function () {
  var SEARCH = 'https://music.163.com/api/cloudsearch/pc';
  var STREAM = 'https://music-api.gdstudio.xyz/api.php';
  var matchCache = {}, cacheKeys = [];
  var recordingMatcher=null, queryAlias=null;
  // Kaizen: short negative URL cooldown for repeated requests to the same NetEase ID.
  // No successful audio URL is cached here (URLs may expire).
  var urlMisses = {}, URL_MISS_MS = 20000;
  var TTL = 20 * 60 * 1000, MATCH_MISS_MS=30000;
  function matchMissTtl(track){return queryAlias&&queryAlias(track)?5000:MATCH_MISS_MS;}
  // Only completed nonempty catalogues are eligible for short negative reuse.
  function clearMatchCache() { matchCache = {}; cacheKeys = []; urlMisses = {}; try{myspoti.storage.set('netease_match_miss_v3',{});myspoti.storage.set('netease_catalog_hits_v1',{});myspoti.storage.set('netease_url_absence_v1',{});myspoti.storage.set('netease_route_hold_v1',{});}catch(ignored){} }
  // Catalogue evidence is profile/recording scoped; URL absence also uses bitrate.
  // Never persist stream URLs, errors, tokens or unvalidated catalogue rows.
  var SHARED_EVIDENCE_MS=120000, SHARED_EVIDENCE_MAX=24;
  // B107 NETEASE transient recovery: server-directed backoff and short 503 hold.
  function evidenceTtl(store){return store==='netease_catalog_hits_v1'||store==='netease_route_hold_v1'?7*86400000:store==='netease_url_absence_v1'?20000:SHARED_EVIDENCE_MS;}
  function evidenceHash(key){try{return String(myspoti.util.sha256(key)||'');}catch(ignored){return '';}}
  function sharedEvidence(store,hash,now){
    if(!hash)return null;
    try{var map=myspoti.storage.get(store)||{},row=map[hash];return row&&Number(row.until)>now&&Number(row.until)<=now+evidenceTtl(store)?row:null;}catch(ignored){return null;}
  }
  function saveEvidence(store,hash,row,ttl){
    if(!hash)return;
    try{var now=Date.now(),map=myspoti.storage.get(store)||{};Object.keys(map).forEach(function(k){if(!map[k]||Number(map[k].until)<=now||Number(map[k].until)>now+evidenceTtl(store))delete map[k];});
      row.until=now+(ttl==null?evidenceTtl(store):ttl);map[hash]=row;var keys=Object.keys(map).sort(function(a,b){return Number(map[a].until)-Number(map[b].until);});while(keys.length>SHARED_EVIDENCE_MAX)delete map[keys.shift()];
      if(store==='netease_catalog_hits_v1')while(keys.length&&JSON.stringify(map).length>16384)delete map[keys.shift()];
      myspoti.storage.set(store,map);
    }catch(ignored){}
  }
  function cacheableMatches(rows){return Array.isArray(rows)&&rows.length>0&&rows.length<=2&&rows.every(function(r){return r&&/^\d{1,24}$/.test(String(r.id))&&Number(r.duration)>0&&Number(r.duration)<=86400000&&typeof r.matched==='boolean';});}
  function norm(v) { return String(v || '').toLowerCase().replace(/\([^)]*\)|\[[^]]*\]/g, ' ').replace(/[^a-z0-9\u00c0-\u024f]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function neteaseRetryAfter(r){
    var h=r&&r.headers||{},v=null;Object.keys(h).some(function(k){if(k.toLowerCase()!=='retry-after')return false;v=String(h[k]);return true;});
    if(v===null||!v.trim())return null;
    var ms=/^\d+$/.test(v.trim())?Number(v)*1000:typeof Date.parse==='function'?Date.parse(v)-Date.now():NaN;
    return isFinite(ms)?Math.max(0,Math.min(7*86400000,ms)):null;
  }
  function holdNetEaseRoute(outcome){
    var ms=Math.max(outcome.status===429?SHARED_EVIDENCE_MS:(outcome.status>=500?180000:15000),Number(outcome.retryAfterMs)||0);
    saveEvidence('netease_route_hold_v1',routeHash(),{kind:'transport',status:outcome.status},ms);
    if(outcome.status>=500){try{myspoti.storage.set('nc_gd_hold_v1',Date.now()+ms);}catch(ignored){}}
    try{myspoti.log('[NUVOLA-BREAKER] lane=netease-stream state=open cause=http-'+outcome.status+' cooldown_ms='+ms);}catch(ignored){}
  }
  function request(url, ms, outcome) {
    try {
      if (typeof NC_RATE !== 'undefined' && !NC_RATE.allow(url)) { if (outcome) { outcome.status = 0; outcome.kind = 'rate-limited'; } return null; }
      var r = myspoti.http.request({url:url,method:'GET',headers:{'Accept':'application/json'},timeout:ms});
      if (typeof NC_RATE !== 'undefined') NC_RATE.observe(url, Number(r && (r.status || r.statusCode)) || 0, r && r.headers);
      if(outcome){outcome.status=Number(r&&(r.status||r.statusCode))||0;outcome.kind=outcome.status>=400?'http':!r||r.error||r.ok===false?'transport':'response';outcome.retryAfterMs=neteaseRetryAfter(r);if(typeof SOURCE_MANAGER!=='undefined'&&SOURCE_MANAGER.diagnostic&&outcome.kind!=='response')outcome.diagnostic=SOURCE_MANAGER.diagnostic(outcome.status>=400?'HTTP_'+outcome.status:String(r&&r.error||''));}
      if (!r || r.error || r.ok === false || Number(r.status || r.statusCode || 0) >= 400) return null;
      var v = r.body;
      if(typeof v==='string'){
        try{v=JSON.parse(v);}catch(invalid){if(outcome)outcome.kind='invalid-json';return null;}
      }
      if(!v||typeof v!=='object'){if(outcome)outcome.kind='invalid-response';return null;}
      return v;
    } catch(e) { if(outcome){outcome.kind=/\b(?:InterruptedException|CancellationException)\b/.test(String(e))?'cancelled':'transport';if(typeof SOURCE_MANAGER!=='undefined'&&SOURCE_MANAGER.diagnostic)outcome.diagnostic=outcome.kind==='cancelled'?'CANCELLED':SOURCE_MANAGER.diagnostic(String(e));}return null; }
  }
  function artistOf(track) {
    if (track.artist) return typeof track.artist === 'string' ? track.artist : (track.artist.name || '');
    var aa = track.artists || [];
    return aa.length ? (typeof aa[0] === 'string' ? aa[0] : (aa[0] && aa[0].name) || '') : '';
  }
  function scopeOwner(){try{return String(myspoti.settings.get('b63Profile')||'default');}catch(ignored){return 'default';}}
  function recordingKey(track,forDownload){return JSON.stringify(['historical-discovery-v1/catalog-v6',scopeOwner(),!!forDownload,String(track.title),artistOf(track),track.artists||[],Number(track.durationMs||(track.duration&&track.duration*1000)||0),String(track.isrc||''),String(track.version||''),String(track.title_version||'')]);}
  function routeHash(){return evidenceHash('netease-stream-route-v1|'+scopeOwner());}
  // B107 root-local transport exhaustion. Not a catalogue miss or provider cooldown.
  function rootTransportKey(track){
    var end=Number(track&&track._nuvolaRootDeadline),now=Date.now();
    if(!track||track._nalivySoloSource||track._nalivyRefresh===true||track.ahead===true||track._nalivyLowCost===true||track._nalivyPlaybackFirst!==true||!(end>now&&end<=now+60000))return '';
    return evidenceHash(JSON.stringify(['netease-root-transport-v1',recordingKey(track,false),end]));
  }
  // Key of a root transport failure this call: shared by the HQ lane and the lossy lane
  // so a dead GD Studio route is not asked again (any cap, not only wide ones).
  function transportKey(track,forDownload){
    if(!track||forDownload||track.ahead===true||track._nalivyLowCost===true||track._nalivyRefresh===true)return '';
    var k=rootTransportKey(track);
    return k||evidenceHash('netease-transport-v1|'+recordingKey(track,false));
  }
  function hasValidatedMatch(track,compressedOnly,smartSaver){
    if(!track||!track.title||!artistOf(track)||track._nalivyRefresh===true)return false;
    var now=Date.now(),key=recordingKey(track,false),local=matchCache[key];
    if(local&&now-local.at>=0&&now-local.at<TTL&&cacheableMatches(local.matches))return true;
    var hit=sharedEvidence('netease_catalog_hits_v1',evidenceHash(key),now);
    return !!(hit&&cacheableMatches(hit.matches));
  }
  function admissionReason(track,compressedOnly){
    if(!track||!track.title||!artistOf(track)||track._nalivyRefresh===true)return '';
    var now=Date.now();
    var tk=transportKey(track,false);
    if(tk&&sharedEvidence('netease_root_transport_v1',tk,now))return 'root-hq-transport-exhausted';
    if(sharedEvidence('netease_route_hold_v1',routeHash(),now))return !compressedOnly&&neteaseDirectAllowed(track)?'':'transport-hold';
    var key=recordingKey(track,false),hash=evidenceHash(key),br=compressedOnly?320:999;
    if(!hash)return '';
    var hit=sharedEvidence('netease_catalog_hits_v1',hash,now);
    if(hit&&cacheableMatches(hit.matches))return hit.matches.every(function(r){return !!sharedEvidence('netease_url_absence_v1',evidenceHash('url|'+key+'|'+String(r.id)+'|'+br),now);})&&!( !compressedOnly&&neteaseDirectAllowed(track))?'confirmed-url-absence':'';
    try{var misses=myspoti.storage.get('netease_match_miss_v3')||{},until=Number(misses[evidenceHash(key+'|'+br)]);if(until>now&&until<=now+matchMissTtl(track))return 'confirmed-catalog-miss';}catch(ignored){}
    return '';
  }
  // Adaptive discovery is metadata-only. A catalogue result is never a stream.
  function discoveryPlan(track, provider){
    var original=String(track&&track.title||''),artist=artistOf(track||{});
    var alias=queryAlias?queryAlias(track):'',clean=alias||original;
    var known=/^(?:baisha\s*jaws|bai\s*sha\s*jaws|白[鯊鲨]\s*jaws)$/i.test(artist);
    var nativeCredit=known?'白鲨JAWS':artist;
    var localCredit=known&&provider==='netease'&&/^白鲨\s*jaws$/i.test(artist)&&alias&&alias!==original?'BaishaJAWS':nativeCredit;
    return {original:original+' '+artist,localized:clean+' '+localCredit,mirror:clean+' '+nativeCredit,knownAlias:known};
  }
  // GD Studio documents sizes in KB and 740/999 as quality selectors,
  // not measured FLAC bitrates. Share the existing transport; never infer
  // entitlement from a catalogue hit or a quality label.
  function gdStudioRequest(provider,kind,value,br,cap,outcome,send){
    if(provider!=='netease')return null;
    if(kind!=='search'&&kind!=='url')return null;
    if(!(Number(cap)>=300))return null;
    var url=STREAM+'?types='+kind+'&source='+provider;
    if(kind==='search')url+='&name='+encodeURIComponent(String(value).slice(0,240))+'&count=8&pages=1';
    else url+='&id='+encodeURIComponent(String(value))+'&br='+br;
    var o=outcome||{},d=(send||request)(url,cap,o);
    if((o.status===429||o.status===503)&&kind==='search')holdNetEaseRoute(o);
    if(d&&(d.error||d.ok===false||d.success===false||
       (d.code!=null&&Number(d.code)!==0&&Number(d.code)!==200)||
       (kind==='url'&&Array.isArray(d)))){
      o.kind='application-error';return null;
    }
    return d;
  }
  // Format declarations are not byte verification. Resolve only known audio
  // aliases and never promote an MP4 container alone over an explicit codec.
  function neteaseCodecEvidence(d,url){
    function label(v){
      v=String(v||'').toLowerCase().trim().split(';')[0].trim();
      if(/^(?:flac|audio\/(?:x-)?flac)$/.test(v))return 'flac';
      if(/^(?:mp3|audio\/mpeg|audio\/mp3|audio\/x-mp3)$/.test(v))return 'mp3';
      if(/^(?:aac|m4a|audio\/(?:x-)?aac|audio\/(?:x-)?m4a|mp4a\.40\.(?:2|5|29))$/.test(v))return 'aac';
      if(/^(?:mp4|audio\/mp4)$/.test(v))return 'mp4';
      if(/^(?:opus|ogg|vorbis|wav|alac|audio\/ogg|audio\/opus|audio\/wav)$/.test(v))return 'other';
      return '';
    }
    var declared=[],ext=/\.(flac|mp3|aac|m4a|mp4)(?:[?#]|$)/i.exec(url);
    [d.codec,d.codecs,d.format,d.type,d.mimeType,d.mime_type,d.contentType].forEach(function(v){
      var k=label(v);if(k&&declared.indexOf(k)<0)declared.push(k);
    });
    var suffix=ext?label(ext[1]):'';
    var evidence=declared.slice();
    if(suffix&&evidence.indexOf(suffix)<0)evidence.push(suffix);
    var codecs=evidence.filter(function(k){return k!=='mp4';});
    // MP4/M4A can carry several codecs. The legacy AAC-container convention
    // is accepted only with no contradictory known codec.
    if(codecs.length>1||(codecs.length===1&&codecs[0]!=='aac'&&evidence.indexOf('mp4')>=0))
      return {codec:'conflict',source:'conflicting-declarations'};
    return {codec:codecs[0]||(evidence.indexOf('mp4')>=0?'aac':'unknown'),
      source:declared.length?'API declaration':suffix?'URL extension':'none'};
  }
  function gdAudioMetrics(d,targetMs,compressedOnly){
    var br=Number(d.br||0),size=Number(d.size||0),kbps=Number(d.kbps||0);
    if(kbps>10000)kbps=Math.round(kbps/1000);
    if(!(isFinite(kbps)&&kbps>0))kbps=0;
    // 128/192/320 are nominal lossy rates; 740/999 are not bitrate evidence.
    var nominal=compressedOnly&&(br===128||br===192||br===320)?br:0;
    var estimate=kbps||nominal;
    var preview=d.preview===true||d.sample===true||!!d.freeTrialInfo||d.encrypted===true||!!d.drm;
    if(!preview&&isFinite(size)&&size>0&&estimate&&targetMs>65000)
      preview=size*8/estimate<48; // KB -> kilobits, divided by kb/s.
    return {kbps:estimate,preview:preview};
  }
  function neteaseMediaHost(url){return /^https:\/\/(?:[a-z0-9-]+\.)*music\.126\.net(?::443)?\//i.test(String(url||''));}
  var B64CHARS='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function neteaseB64Bytes(b64){
    var s=String(b64||'').replace(/[^A-Za-z0-9+/=]/g,''),out=[];
    for(var i=0;i+3<s.length;i+=4){
      var a=B64CHARS.indexOf(s.charAt(i)),b=B64CHARS.indexOf(s.charAt(i+1)),c=s.charAt(i+2)==='='?-1:B64CHARS.indexOf(s.charAt(i+2)),e=s.charAt(i+3)==='='?-1:B64CHARS.indexOf(s.charAt(i+3));
      if(a<0||b<0)break;
      var n=(a<<18)|(b<<12)|((c<0?0:c)<<6)|(e<0?0:e);
      out.push((n>>16)&255);if(c>=0)out.push((n>>8)&255);if(e>=0)out.push(n&255);
    }
    return out;
  }
  // Length in seconds of a FLAC stream from its first 64 bytes (STREAMINFO total samples).
  // Returns 0 when it cannot be read; a 0 never rejects a candidate.
  function neteaseFlacSeconds(url,deadline){
    if(!neteaseMediaHost(url)||!myspoti.http||typeof myspoti.http.get!=='function'||deadline-Date.now()<900)return 0;
    try{
      var r=myspoti.http.get(url,{base64Range:true,headers:{Range:'bytes=0-63',Accept:'audio/flac'},timeout:Math.min(700,deadline-Date.now()-300)});
      if(!r||r.error||Number(r.status)!==206)return 0;
      var b=neteaseB64Bytes(r.body);
      if(b.length<34||b[0]!==0x66||b[1]!==0x4c||b[2]!==0x61||b[3]!==0x43)return 0;
      var sampleRate=(b[18]<<12)|(b[19]<<4)|(b[20]>>4);
      var samples=(b[21]&0x0f)*4294967296+b[22]*16777216+b[23]*65536+b[24]*256+b[25];
      if(!sampleRate||sampleRate>1048575||!(samples>0))return 0;
      return samples/sampleRate;
    }catch(ignored){return 0;}
  }
  // Anonymous standard NetEase path, only with explicit rights evidence.
  // Do not use unblock, alternate IP, shared account credentials, or preview.
  function neteaseDirectAllowed(track){
    // Foreground playback is the default: do not require the host flag, only exclude
    // ahead (speculative) and low-cost (Colibri) calls, so the direct FLAC path can
    // run when the standard URL is codec-rejected (mp3 extension) or expired.
    return !!(track&&track.ahead!==true&&track._nalivyLowCost!==true&&
      myspoti.http&&typeof myspoti.http.get==='function'&&!sharedEvidence('netease_direct_hold_v1',routeHash(),Date.now()));
  }
  function neteaseDirectFlac(track,match,deadline,boundedRequest){
    if(!neteaseDirectAllowed(track)||!match||deadline-Date.now()<2000)return null;
    var id=String(match.id||'');
    if(!/^\d{1,16}$/.test(id))return null;
    var origin='https://netease-cloud-music-wheat.vercel.app',o={},data=boundedRequest(origin+'/song/detail?ids='+encodeURIComponent(id),850,o);
    function held(outcome){
      if(outcome.status===429||outcome.status===503){saveEvidence('netease_direct_hold_v1',routeHash(),{kind:'transport',status:outcome.status});return true;}return false;
    }
    if(held(o)||!data||Number(data.code)!==200||!Array.isArray(data.songs)||!Array.isArray(data.privileges))return null;
    var song=data.songs.filter(function(x){return x&&String(x.id)===id;})[0];
    var p=data.privileges.filter(function(x){return x&&String(x.id)===id;})[0];
    if(!song||!p||!recordingMatcher(track,[song]).some(function(x){return String(x.id)===id;}))return null;
    if(p.st!==0||!(Number(p.pl)>=999000)||!/^(lossless|hires|jyeffect|jymaster)$/i.test(String(p.plLevel||''))||
       (song.fee!==0&&song.fee!==8)||song.drm||song.encrypted||song.freeTrialInfo||!Array.isArray(p.chargeInfoList))return null;
    if(!p.chargeInfoList.some(function(x){return x&&Number(x.rate)===999000&&x.chargeType===0;}))return null;
    if(deadline-Date.now()<1550)return null;
    o={};var a=boundedRequest(origin+'/song/url/v1?id='+encodeURIComponent(id)+'&level=lossless',Math.min(1400,deadline-Date.now()-650),o);
    if(held(o)||!a||Number(a.code)!==200||!Array.isArray(a.data))return null;
    var d=a.data[0];
    if(!d||String(d.id)!==id||d.code!==200||(d.fee!==0&&d.fee!==8)||d.freeTrialInfo||d.drm||d.encrypted||d.transform||
       String(d.type||'').toLowerCase()!=='flac'||Number(d.expi)<=30)return null;
    var url=String(d.url||'');
    if(/^http:\/\/(?:[a-z0-9-]+\.)*music\.126\.net(?::80)?\//i.test(url))url=url.replace(/^http:/i,'https:').replace(/:80\//,'/');
    if(!neteaseMediaHost(url))return null;
    var expiry=Number(d.expi);if(!isFinite(expiry)||expiry<=30)return null;
    try{myspoti.log('[NETEASE-AUDIO] route=direct result=declared-flac');}catch(ignored){}
    return {url:url,provider:'NetEase',format:'flac',duration:Number(match.duration),isrcMatched:match.matched===true,expiresInMs:Math.min(30000,(expiry-30)*1000)};
  }
  // Meting (qijieya) is the second NetEase URL provider: when GD Studio is down,
  // held or times out, the same matched NetEase ID can still give its FLAC (HQ)
  // or its MP3 (lossy), with the same file probe and preview/duration guard.
  function neteaseMetingFallback(match, track, deadline, compressedOnly) {
    try {
      if (typeof NC_BRIDGES === 'undefined' || !NC_BRIDGES || typeof NC_BRIDGES.neteaseMeting !== 'function') return null;
      var out = NC_BRIDGES.neteaseMeting(match && match.id, track, deadline, compressedOnly === true);
      if (!out) return null;
      if (!compressedOnly && out.codec !== 'flac') return null;
      try { myspoti.log('[NETEASE-AUDIO] route=meting result=descriptor format=' + out.codec); } catch (ignored) {}
      return out;
    } catch (ignored) { return null; }
  }
  function resolve(track, forDownload, compressedOnly, smartSaver, deadline) {
    deadline=Number(deadline)||Date.now()+7500;
    function boundedRequest(url, limit, outcome) {
      var left=deadline-Date.now(),cap=Math.min(limit,left);
      if(outcome)outcome.cap=Math.max(0,cap);
      if(left<300){if(outcome)outcome.kind='budget';return null;}
      return request(url,cap,outcome);
    }
    if (!track || !track.title || !recordingMatcher || !queryAlias) return null;
    // GD Studio may be held after an outage (5xx). The catalogue and the Meting
    // fallback still work, so the hold only skips the GD Studio URL request.
    var routeHeld=!!sharedEvidence('netease_route_hold_v1', routeHash(), Date.now());
    var rawArtist = artistOf(track);
    if (!rawArtist) return null;
    var targetMs = Number(track.durationMs || (track.duration && track.duration * 1000) || 0);
    // The original recording evidence, not an ASCII-only title, defines a cache hit.
    var key=recordingKey(track,forDownload);
    var requestedBr=compressedOnly ? (smartSaver ? 192 : 320) : 999;
    var missKey=key+'|'+requestedBr,hitHash=evidenceHash(key),missHash=evidenceHash(missKey);
    var start = Date.now(), cache = matchCache[key]||matchCache[missKey], matches = null, searchMs = 0, fromCache = false;
    var force=track._nalivyRefresh===true,sharedMiss={};
    var rootCatalogHash=forDownload?'':rootTransportKey(track);
    if(rootCatalogHash)rootCatalogHash=evidenceHash('catalog-complete|'+rootCatalogHash);
    if(compressedOnly&&rootCatalogHash&&sharedEvidence('netease_root_transport_v1',rootCatalogHash,start)){
      try{myspoti.log('[NC-NETEASE] catalog root-complete-miss reused');}catch(ignored){}
      return null;
    }
    if(!force&&cache&&Array.isArray(cache.matches)&&start-cache.at>=0&&start-cache.at<(cache.matches.length?TTL:matchMissTtl(track))){matches=cache.matches;fromCache=true;}
    if(!matches&&!force){var verified=sharedEvidence('netease_catalog_hits_v1',hitHash,start);if(verified&&cacheableMatches(verified.matches)){matches=verified.matches;fromCache=true;try{myspoti.log('[NC-NETEASE] catalog validated-metadata-cache-hit');}catch(ignored){}}}
    if(!matches&&!force&&missHash){try{sharedMiss=myspoti.storage.get('netease_match_miss_v3')||{};var missUntil=Number(sharedMiss[missHash]);if(missUntil>start&&missUntil<=start+matchMissTtl(track)){matches=[];fromCache=true;}}catch(ignored){}}
    if(fromCache&&matches&&!matches.length){try{myspoti.log('[NC-NETEASE] catalog-match-miss reused');}catch(ignored){}return null;}
    if (!matches) {
      // B614: search the actual catalogue title first, not a rewritten title.
      // One recovery lookup at most; never spend the stream allowance on search.
      // Use the same discovery credit for the known band across Spotify/YTM.
      // Keep the original track untouched for recording validation.
      var searchArtist=rawArtist;
      var query = String(track.title) + ' ' + searchArtist;
      var alias = queryAlias(track);
      var plan=discoveryPlan(track,'netease');
      var localizedQuery=plan.localized,mirrorQuery=plan.mirror;
      var recoveryNeeded=localizedQuery!==query||mirrorQuery!==query;
      var catalogDiagnostic='STREAM_UNCONFIRMED';
      function search(url, cap) {
        var mediaReserve=compressedOnly&&track.ahead!==true&&track._nalivyLowCost!==true&&Number(track._nalivyAudioBudgetMs)>=45000?3000:1500;
        var left=deadline-Date.now()-mediaReserve;
        if(left<300){catalogDiagnostic='BUDGET_EXHAUSTED';return null;}
        var requestOutcome={},answer=boundedRequest(url,Math.min(cap,left),requestOutcome);
        if(!answer&&requestOutcome.diagnostic)catalogDiagnostic=requestOutcome.diagnostic;
        else if(!answer&&requestOutcome.kind==='budget')catalogDiagnostic='BUDGET_EXHAUSTED';
        return answer;
      }
      function catalogSearch(q,cap,label,mirror){
        var before=Date.now(),out=null;
        try{
          out=mirror?gdStudioRequest('netease','search',q,0,Math.min(cap,deadline-Date.now()-1500)):search(SEARCH+'?s='+encodeURIComponent(q)+'&type=1&limit=8&offset=0',cap);
          return out;
        }finally{try{myspoti.log('[NETEASE-PHASE] query='+label+' result='+(out?'response':'inconclusive')+' elapsed_ms='+(Date.now()-before));}catch(ignored){}}
      }
      var foreground=track._nalivyPlaybackFirst===true&&track.ahead!==true&&track._nalivyLowCost!==true&&!forDownload;
      // Offline requests and full foreground playback may use the same bounded transport window.
      // Speculative playback still keeps its short window; search() preserves media time.
      var data = catalogSearch(query,foreground&&Number(track._nalivyAudioBudgetMs)>=45000?4000:(foreground||forDownload)?3000:2200,'original',false);
      var songs = data && data.result && data.result.songs;
      var complete=Array.isArray(songs),candidateCount=complete?songs.length:0;
      songs=complete?songs:[];
      var detailRows=songs.slice(0,16);
      matches=complete?recordingMatcher(track,songs):[];
      if(!matches.length && deadline-Date.now()>=1800){
        var alternate=null,attemptedAlternate=false;
        if(localizedQuery!==query){
          attemptedAlternate=true;
          var clean=catalogSearch(localizedQuery,1500,'canonical-localized',false);
          alternate=clean&&clean.result&&clean.result.songs;
          if(Array.isArray(alternate)){candidateCount+=alternate.length;detailRows=detailRows.concat(alternate.slice(0,16));matches=recordingMatcher(track,songs.concat(alternate));}
          else complete=false;
        }
        // At most one mirror lookup; keep the catalogue-specific localized credit.
        if(!matches.length&&(recoveryNeeded||!candidateCount)){
          if(deadline-Date.now()>=1800){
            attemptedAlternate=true;
            var mirror=catalogSearch(mirrorQuery,foreground?1900:1500,'mirror',true);
            alternate=Array.isArray(mirror)?mirror:(mirror&&mirror.result&&mirror.result.songs);
            if(Array.isArray(alternate)){
              candidateCount+=alternate.length;detailRows=detailRows.concat(alternate.slice(0,16));matches=recordingMatcher(track,songs.concat(alternate));
              if(alternate.some(function(row){return !row||!(Number(row.dt)>0||Number(row.duration)>0);}))complete=false;
            }else complete=false;
          }else complete=false;
        }
        if(attemptedAlternate&&!Array.isArray(alternate))complete=false;
      }else if(!matches.length&&(!songs.length||recoveryNeeded))complete=false;
      // Missing duration is not recording evidence. Only one bounded public
      // metadata lookup, at most two promising IDs, no speculative network.
      if(!matches.length){
        // Discovery-only comparison keeps edition tokens across parentheses/dashes.
        function detailTitle(v){return norm(String(v||'').replace(/[()\[\]]/g,' '));}
        var wantedTitle=detailTitle(alias||track.title),wantedArtist=norm(rawArtist),detailIds=[];
        detailRows.some(function(row){
          if(!row||Number(row.dt)>0||Number(row.duration)>0||row.preview===true||row.sample===true||row.encrypted===true)return false;
          var id=String(row.id||'');
          if(!/^\d{1,16}$/.test(id)||typeof row.id==='number'&&row.id>9007199254740991||!wantedTitle||detailTitle(row.name||row.title)!==wantedTitle)return false;
          var names=row.ar||row.artists||row.artist||[];if(!Array.isArray(names))names=[names];
          var credit=names.some(function(a){var n=norm(typeof a==='object'&&a?a.name:a);return n&&n===wantedArtist;});
          // The already approved localized band alias is valid for discovery only.
          if(!credit&&/^(?:baisha\s*jaws|bai\s*sha\s*jaws|白[鯊鲨]\s*jaws)$/i.test(rawArtist))
            credit=names.some(function(a){return /^(?:baisha\s*jaws|bai\s*sha\s*jaws|白[鯊鲨]\s*jaws)$/i.test(String(typeof a==='object'&&a?a.name:a));});
          if(credit&&detailIds.indexOf(id)<0)detailIds.push(id);
          return detailIds.length>=2;
        });
        if(detailIds.length){
          complete=false; // An incomplete search must not poison the negative cache.
          if(track.ahead!==true&&track._nalivyLowCost!==true&&deadline-Date.now()>=2400){
            var detail=search('https://music.163.com/api/song/detail?ids='+encodeURIComponent('['+detailIds.join(',')+']'),900);
            var rows=detail&&Array.isArray(detail.songs)?detail.songs.slice(0,2):[];
            rows=rows.filter(function(row){return row&&detailIds.indexOf(String(row.id))>=0&&(Number(row.dt)>0||Number(row.duration)>0);});
            if(rows.length)matches=recordingMatcher(track,rows);
            try{myspoti.log('[NETEASE-PHASE] query=detail result='+(matches.length?'hit':'inconclusive')+' requested='+detailIds.length);}catch(ignored){}
          }
        }
      }
      if(!matches.length)try{myspoti.log('[SMART-DIAGNOSTICS] provider=netease quality='+(compressedOnly?'compressed':'lossless')+' stage=catalog reason='+(complete?(candidateCount?'MATCH_REJECTED':'CATALOG_EMPTY'):catalogDiagnostic));}catch(ignored){}
      searchMs = Date.now() - start; NC_DEV_WRITE('[WHALE268] NetEase MATCH: candidati_ammessi='+matches.length+' ricerca_ms='+searchMs);
      try{myspoti.log('[NC-NETEASE] catalog result='+(matches.length?'hit':complete?'miss':'inconclusive')+' candidates='+candidateCount+' accepted='+matches.length+' elapsed_ms='+searchMs);}catch(ignored){}
      // Share only completed nonempty HQ catalogue misses within this exact root.
      // Timeout, empty/partial responses, SOLO, refresh and downloads are excluded.
      if(!compressedOnly&&rootCatalogHash&&complete&&candidateCount>0&&!matches.length)
        saveEvidence('netease_root_transport_v1',rootCatalogHash,{kind:'catalog-complete'},Math.min(SHARED_EVIDENCE_MS,Math.max(1,Number(track._nuvolaRootDeadline)-Date.now())));
      // Keep one entry per key: repeated searches must not evict a newer cache hit.
      if(matches.length||(complete&&candidateCount>0)){
        var cacheKey=matches.length?key:missKey;
        // Refresh FIFO/LRU write order; a reinserted key must have exactly one index.
        var previousIndex=cacheKeys.indexOf(cacheKey);
        if(previousIndex>=0)cacheKeys.splice(previousIndex,1);
        cacheKeys.push(cacheKey);
        matchCache[cacheKey] = {at:Date.now(),matches:matches};
        if(cacheableMatches(matches))saveEvidence('netease_catalog_hits_v1',hitHash,{matches:matches.map(function(r){return {id:String(r.id),duration:Number(r.duration),matched:r.matched===true};})});
        if(!matches.length&&missHash){try{var stamp=Date.now();sharedMiss=myspoti.storage.get('netease_match_miss_v3')||{};Object.keys(sharedMiss).forEach(function(k){if(Number(sharedMiss[k])<=stamp)delete sharedMiss[k];});sharedMiss[missHash]=stamp+matchMissTtl(track);if(complete&&candidateCount>0){var altBrHash=evidenceHash(key+'|'+(compressedOnly?999:320));if(altBrHash)sharedMiss[altBrHash]=stamp+matchMissTtl(track);}var keys=Object.keys(sharedMiss);while(keys.length>32)delete sharedMiss[keys.shift()];myspoti.storage.set('netease_match_miss_v3',sharedMiss);}catch(ignored){}}
      }
      while (cacheKeys.length > 100) {
        var oldest = cacheKeys.shift();
        delete matchCache[oldest];
      }
    }
    var gdHeld=routeHeld||!!sharedEvidence('netease_route_hold_v1',routeHash(),Date.now());
    var rootKey=transportKey(track,forDownload);
    if(rootKey&&sharedEvidence('netease_root_transport_v1',rootKey,Date.now()))return null;
    for (var j=0;j<matches.length;j++) {
      if(deadline-Date.now()<300)break;
      var candidateId = String(matches[j].id);
      if(gdHeld){
        var metingRoute=neteaseMetingFallback(matches[j],track,deadline,compressedOnly);
        if(metingRoute)return metingRoute;
        break;
      }
      var urlKey=key+'|'+candidateId+'|'+requestedBr,urlHash=evidenceHash('url|'+urlKey);
      var lastMiss = urlMisses[urlKey] || 0,stamp=Date.now();
      if(!force&&((lastMiss&&stamp>=lastMiss&&stamp-lastMiss<URL_MISS_MS)||sharedEvidence('netease_url_absence_v1',urlHash,stamp))){try{myspoti.log('[NETEASE-AUDIO] result=confirmed-url-absence-cache-hit quality='+(compressedOnly?'aac':'flac'));}catch(ignored){}NC_DEV_WRITE('[WHALE268] NetEase URL: negativo in cache, nuova richiesta saltata');continue;}
      if (lastMiss) delete urlMisses[urlKey];
      var urlStart=Date.now(),urlOutcome={},urlCap=2500;
      // Only foreground coverage may borrow unused lane time. Preserve the
      // caller deadline, a small return margin and one possible second ID.
      if(track._nalivyPlaybackFirst===true&&track.ahead!==true&&track._nalivyLowCost!==true&&!forDownload){
        var left=deadline-urlStart-250;
        var reserve=j+1<matches.length&&left>=2900?1000:0;
        // NetEase only: use spare foreground time for the same request; keep the
        // historical cap when the lane has no spare budget. No extra requests.
        var wideNetEase=left>=10000||((track._nalivySoloSource==='sourceNetEase'||track._nalivySoloSource==='labNetEaseCompressed')&&left>=5500);
        urlCap=Math.max(0,Math.min(wideNetEase?4500:3200,left-reserve));
        if(urlCap<300)break;
      }
      function candidateLog(phase,kind){try{myspoti.log('[NETEASE-AUDIO] candidate='+(j+1)+'/'+matches.length+' quality='+(compressedOnly?'aac':'flac')+' phase='+phase+' result='+kind+' http='+(urlOutcome.status||0)+' cap_ms='+(urlOutcome.cap||Math.min(urlCap,Math.max(0,deadline-urlStart)))+' elapsed_ms='+(Date.now()-urlStart));}catch(ignored){}}
      candidateLog('request','start');
      var d=gdStudioRequest('netease','url',candidateId,requestedBr,urlCap,urlOutcome,boundedRequest); NC_DEV_WRITE('[WHALE268] NetEase URL: risposta='+(d?'presente':'assente')+' br_richiesto='+requestedBr);
      candidateLog('response',d?(String(d.url||'').trim()?'url-present':Object.prototype.hasOwnProperty.call(d,'url')?'url-absent':'invalid-response'):(urlOutcome.kind||'unknown'));
      if(urlOutcome.kind==='cancelled')return null;
      // A real service-wide throttle/unavailable response is route health, not a track miss.
      // Never open on an empty descriptor, timeout, 401/403 or an unconfirmed response.
      // One foreground retry for an unhinted transient 503; never retry a 429 or a server-directed hold.
      if(urlOutcome.status===503&&urlOutcome.retryAfterMs==null&&track._nalivyPlaybackFirst===true&&track.ahead!==true&&track._nalivyLowCost!==true&&!forDownload&&deadline-Date.now()>=1700){
        var firstOutcome=urlOutcome;urlOutcome={};urlCap=Math.min(1400,deadline-Date.now()-250);
        candidateLog('retry-request','transient-503');
        d=gdStudioRequest('netease','url',candidateId,requestedBr,urlCap,urlOutcome,boundedRequest);
        candidateLog('retry-response',d?(String(d.url||'').trim()?'url-present':'url-absent'):(urlOutcome.kind||'unknown'));
        if(urlOutcome.kind==='cancelled')return null;
        if(!d&&!urlOutcome.status)urlOutcome=firstOutcome;
      }
      // 5xx from the URL provider (GD Studio 521/502/520...) is a route outage: hold it 5 min,
      // like a 503, instead of asking it again on every song and every lossy pass.
      if(urlOutcome.status===429||urlOutcome.status===503||urlOutcome.status>=500){
        holdNetEaseRoute(urlOutcome);
        var meting5xx=neteaseMetingFallback(matches[j],track,deadline,compressedOnly);
        if(meting5xx)return meting5xx;
        break;
      }
      // One transport timeout means the GD Studio stream route is not answering: do not
      // spend the same time on other IDs or on the lossy lane for this same song.
      if(rootKey&&!d&&!urlOutcome.status&&urlOutcome.kind==='transport'&&urlOutcome.cap>=1000){
        saveEvidence('netease_root_transport_v1',rootKey,{kind:'request-transport'},20000);
        try{myspoti.log('[NETEASE-AUDIO] root=transport-exhausted next=independent-source');}catch(ignored){}
        var metingTimeout=neteaseMetingFallback(matches[j],track,deadline,compressedOnly);
        if(metingTimeout)return metingTimeout;
        break;
      }
      var url=d && String(d.url || '').trim();
      // NETEASE614: same URL normalization already used by the Colibri/JioSaavn path.
      // Only normalize the scheme; retain host, path, query and codec evidence.
      if (/^http:\/\//i.test(url)) {
        url=url.replace(/^http:/i,'https:');
        NC_DEV_WRITE('[NETEASE614] NetEase stream URL normalized to HTTPS');
      }
      if (!/^https:\/\//i.test(url)) {
        var metingUrl=neteaseMetingFallback(matches[j],track,deadline,compressedOnly);
        if(metingUrl)return metingUrl;
        NC_DEV_WRITE('NetEase FAST: URL assente/non HTTPS per id=' + candidateId +
          ' (risposta=' + (d ? 'presente' : 'vuota') + ')');
        // Null transport response is not a catalog/format miss.
        if(d&&Object.prototype.hasOwnProperty.call(d,'url')&&(d.url===null||typeof d.url==='string'&&!d.url.trim())&&urlOutcome.kind==='response'&&urlOutcome.status>=200&&urlOutcome.status<300){urlMisses[urlKey]=Date.now();saveEvidence('netease_url_absence_v1',urlHash,{kind:'url-absent'});}
        else candidateLog('admission',d?'url-invalid':'inconclusive');
        // Bounded negative cache: avoid retaining old IDs indefinitely.
        var missIds = Object.keys(urlMisses);
        if (missIds.length > 80) {
          for (var mi=0;mi<missIds.length;mi++) {
            if (Date.now() - urlMisses[missIds[mi]] >= URL_MISS_MS) delete urlMisses[missIds[mi]];
          }
          missIds = Object.keys(urlMisses);
          if (missIds.length > 80) delete urlMisses[missIds[0]];
        }
        continue;
      }
      var metrics=gdAudioMetrics(d,targetMs,compressedOnly);
      if(metrics.preview){candidateLog('admission','preview-size-or-protection');continue;}
      var codecEvidence=neteaseCodecEvidence(d,url),actualCodec=codecEvidence.codec;
      if(compressedOnly&&!/^(aac|mp3)$/.test(actualCodec)||!compressedOnly&&actualCodec!=='flac'){
        candidateLog('admission','codec-rejected');
        try{myspoti.log('[NETEASE-CODEC] requested='+(compressedOnly?'aac':'flac')+' declared='+actualCodec+' evidence='+codecEvidence.source);}catch(ignored){}
        continue;
      }
      // Wrong-audio guard: the FLAC header (STREAMINFO) carries the real length.
      // A URL that serves a different recording (e.g. the same title by another
      // artist) is refused, so the next FLAC lane can play the right song.
      var wantMs=Number(matches[j].duration||0)||targetMs;
      if (wantMs>0) {
        var flacSec=neteaseFlacSeconds(url,deadline);
        if (flacSec>0) {
          var drift=Math.abs(flacSec*1000-wantMs);
          if (drift>Math.max(4000,Math.min(NALIVY_CORE_MATCH.toleranceMs(track),6000))) {
            candidateLog('admission','duration-mismatch');
            try{myspoti.log('[NETEASE-AUDIO] wrong-audio rejected id='+candidateId+' file_ms='+Math.round(flacSec*1000)+' want_ms='+Math.round(wantMs));}catch(ignored){}
            continue;
          }
        }
      }
      var bits=Number(d.bitDepth || d.bit_depth || d.bits || 0);
      var rate=Number(d.sampleRate || d.sample_rate || d.samplingRate || 0);
      var kbps=metrics.kbps;
      candidateLog('admission','descriptor');
      try{myspoti.log('[NETEASE-CODEC] admitted='+actualCodec+' evidence='+codecEvidence.source);}catch(ignored){}
      return {url:url,provider:'NetEase',format:actualCodec,
        duration:matches[j].duration || targetMs,isrcMatched:matches[j].matched===true,
        bitDepth:bits,sampleRate:rate,kbps:kbps,
        requestedKbps:compressedOnly?requestedBr:undefined,
        neteaseDiagnostic:{searchMs:searchMs,urlMs:Date.now()-urlStart,cached:fromCache,
          format:actualCodec.toUpperCase(),bits:bits,rate:rate,kbps:kbps,
          codecEvidence:codecEvidence.source}};
    }
    if(!compressedOnly&&!forDownload&&matches.length&&neteaseDirectAllowed(track)&&deadline-Date.now()>=2000){
      var direct=neteaseDirectFlac(track,matches[0],deadline,boundedRequest);if(direct)return direct;
    }
    return null;
  }
  return {resolve:resolve,clearCache:clearMatchCache,hasValidatedMatch:hasValidatedMatch,admissionReason:admissionReason,discoveryPlan:discoveryPlan,configureRecording:function(matcher,alias){
    recordingMatcher=matcher;queryAlias=alias;matchCache={};cacheKeys=[];urlMisses={};
  }};
})();
/* ── Recording matcher used by NetEase and JioSaavn (strict title/artist/duration/ISRC) ── */
var NALIVY_CORE_MATCH = (function () {
  var EDITION_RE = /\b(live|dal vivo|in concerto|concerto|unplugged|remix|rmx|acoustic|acustica|acustico|instrumental|karaoke|cover|slowed|sped up|nightcore|demo|radio edit|extended|club mix|tour|concert)\b|\u73b0\u573a|\u6f14\u5531\u4f1a|\u30e9\u30a4\u30d6|\u30e9\u30a4\u30f4|\ub77c\uc774\ube0c|\u043a\u0430\u0432\u0435\u0440|\u0440\u0435\u043c\u0438\u043a\u0441/i;

  function fold(s) {
    var t = String(s == null ? '' : s).toLowerCase();
    // キリル字の ё/й は NFD で分解すると е/и になり、ローマ字化 (yo/y) と合わなくなる。
    try {
      t = t.replace(/\u0451/g, '\u0001').replace(/\u0439/g, '\u0002');
      // NFD a blocchi separati: le sillabe hangul restano composte (il NFD le spezzerebbe in jamo).
      t = t.replace(/[^\uac00-\ud7af]+/g, function (run) { return run.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); });
      t = t.replace(/\u0001/g, '\u0451').replace(/\u0002/g, '\u0439');
    } catch (ignored) {}
    return t;
  }
  function cleanTitle(s) {
    var t = fold(s);
    t = t.replace(/\((?:[^()]*)\)|\[[^\[\]]*\]|\{[^{}]*\}/g, ' ');
    t = t.replace(/\s(?:-|\u2013|\u2014)\s*(?:live|remix|acoustic|instrumental|karaoke|demo|edit|mix)\b.*$/i, ' ');
    return t.replace(/[^a-z0-9\u00c0-\u024f\u0400-\u04ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function edition(s) {
    var m = EDITION_RE.exec(fold(s));
    return m ? String(m[0]).toLowerCase() : '';
  }
  function jaroWinkler(a, b) {
    if (a === b) return 1;
    var la = a.length, lb = b.length;
    if (!la || !lb) return 0;
    var range = Math.max(0, Math.floor(Math.max(la, lb) / 2) - 1);
    var ma = new Array(la), mb = new Array(lb), i, j;
    for (i = 0; i < la; i++) ma[i] = false;
    for (j = 0; j < lb; j++) mb[j] = false;
    var matches = 0;
    for (i = 0; i < la; i++) {
      var lo = Math.max(0, i - range), hi = Math.min(lb - 1, i + range);
      for (j = lo; j <= hi; j++) {
        if (mb[j] || a.charAt(i) !== b.charAt(j)) continue;
        ma[i] = true; mb[j] = true; matches++; break;
      }
    }
    if (!matches) return 0;
    var t = 0, k = 0;
    for (i = 0; i < la; i++) {
      if (!ma[i]) continue;
      while (k < lb && !mb[k]) k++;
      if (k < lb && a.charAt(i) !== b.charAt(k)) t++;
      k++;
    }
    var jaro = (matches / la + matches / lb + (matches - t / 2) / matches) / 3;
    var prefix = 0;
    for (i = 0; i < Math.min(4, la, lb); i++) { if (a.charAt(i) === b.charAt(i)) prefix++; else break; }
    return jaro + prefix * 0.1 * (1 - jaro);
  }
  function titleSim(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    var A = a.split(' '), B = b.split(' '), set = {}, i, hits = 0;
    for (i = 0; i < B.length; i++) set[B[i]] = true;
    for (i = 0; i < A.length; i++) if (set[A[i]]) hits++;
    var overlap = hits / Math.max(1, Math.max(A.length, B.length));
    var jw = (a.length <= 80 && b.length <= 80) ? jaroWinkler(a, b) : 0;
    return Math.max(overlap, jw);
  }
  function artistsOf(v) {
    if (v == null) return [];
    if (typeof v === 'string') {
      return v.split(/\s*(?:,|&|;|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bwith\b)\s*/i)
        .map(function (s) { return s.trim(); }).filter(Boolean);
    }
    if (Object.prototype.toString.call(v) === '[object Array]') {
      return v.map(function (a) {
        if (typeof a === 'string') return a;
        return a && (a.name || a.artistName || '') || '';
      }).filter(Boolean);
    }
    if (typeof v === 'object') return artistsOf(v.name || v.artist || '');
    return [];
  }
  function nameTokens(s) {
    return fold(s).replace(/[^a-z0-9À-ɏЀ-ӿͰ-ۿऀ-ॿ぀-ヿ㐀-鿿가-힯]+/g, ' ')
      .trim().split(/\s+/).filter(Boolean);
  }
  function artistNameSim(w, c) {
    if (!w || !c) return 0;
    if (w === c) return 1;
    var wc = w.replace(/[^a-z0-9À-ɏЀ-ӿͰ-ۿऀ-ॿ぀-ヿ㐀-鿿가-힯]+/g, '');
    var cc = c.replace(/[^a-z0-9À-ɏЀ-ӿͰ-ۿऀ-ॿ぀-ヿ㐀-鿿가-힯]+/g, '');
    if (wc && wc === cc) return 1;
    var W = w.split(' '), C = c.split(' '), i;
    var shortN = W.length <= C.length ? W : C, longN = W.length <= C.length ? C : W;
    if (shortN.length && longN.length > shortN.length) {
      var all = true;
      for (i = 0; i < shortN.length; i++) if (longN.indexOf(shortN[i]) < 0) { all = false; break; }
      if (all) return 0.9;
    }
    // Compact containment only when the shorter name is most of the longer one.
    var lo = Math.min(wc.length, cc.length), hi = Math.max(wc.length, cc.length);
    if (lo >= 4 && hi > 0 && lo / hi >= 0.75 && (wc.indexOf(cc) >= 0 || cc.indexOf(wc) >= 0)) return 0.85;
    // Near-spelling only: same initial, balanced length, and shared words for multi-word names.
    var jw = jaroWinkler(w, c);
    if (w.charAt(0) !== c.charAt(0)) jw *= 0.55;
    if (Math.min(w.length, c.length) / Math.max(w.length, c.length) < 0.5) jw *= 0.75;
    if (W.length > 1 && C.length > 1) {
      var hits = 0;
      for (i = 0; i < W.length; i++) if (C.indexOf(W[i]) >= 0) hits++;
      jw *= 0.65 + 0.35 * ((2 * hits) / (W.length + C.length));
    }
    return jw;
  }
  function artistSim(wanted, cand) {
    var W = artistsOf(wanted), C = artistsOf(cand), best = 0, i, j;
    if (!W.length || !C.length) return 0;
    for (i = 0; i < W.length; i++) {
      var w = nameTokens(W[i]).join(' ');
      if (!w) continue;
      for (j = 0; j < C.length; j++) {
        var c = nameTokens(C[j]).join(' ');
        if (!c) continue;
        var s = artistNameSim(w, c);
        // Cross-script: pinyin (cinese), cirillico, kana, hangul, kanji (letture on/kun) -> latin.
        if (NC_TRANSLIT.hasNative(w + c)) {
          var rws = NC_TRANSLIT.variants(w), rcs = NC_TRANSLIT.variants(c), vi, vj, rs;
          for (vi = 0; vi < rws.length; vi++) {
            if (!rws[vi]) continue;
            for (vj = 0; vj < rcs.length; vj++) {
              if (!rcs[vj]) continue;
              rs = rws[vi] === rcs[vj] ? 1 : artistNameSim(rws[vi], rcs[vj]);
              if (rs > s) s = rs;
            }
          }
        }
        if (s > best) best = s;
      }
    }
    return best;
  }
  function hasArtist(track) { return artistsOf(track && (track.artist || track.artists)).length > 0; }
  function toleranceMs(track) {
    var raw = track && track.matchToleranceMs;
    if (raw === undefined || raw === null || raw === '') {
      try { raw = myspoti.settings.get('matchToleranceMs'); } catch (ignored) {}
    }
    var n = Number(raw);
    if (!isFinite(n) || n < 0) n = 15000;
    return Math.min(30000, Math.round(n));
  }
  function scoreOne(track, cand) {
    if (!track || !track.title || !cand || !cand.title) return null;
    var wantTitle = String(track.title), candTitle = String(cand.title);
    var wc = cleanTitle(wantTitle), cc = cleanTitle(candTitle);
    var tSim = titleSim(wc, cc);
    // Cross-script: pinyin (cinese), cirillico, kana, hangul, kanji (letture on/kun) -> latin.
    if (tSim < 0.80 && NC_TRANSLIT.hasNative(wc + cc)) {
      var rws = NC_TRANSLIT.variants(wc), rcs = NC_TRANSLIT.variants(cc), vi, vj, ts;
      for (vi = 0; vi < rws.length; vi++) {
        if (!rws[vi]) continue;
        for (vj = 0; vj < rcs.length; vj++) {
          if (!rcs[vj]) continue;
          ts = rws[vi] === rcs[vj] ? 1 : titleSim(rws[vi], rcs[vj]);
          if (ts > tSim) tSim = ts;
        }
      }
    }
    if (tSim < 0.80) return null;
    // Without a wanted artist there is nothing to compare: stay neutral instead of guessing.
    // Opening/ending notes count only outside brackets: a Spotify annotation such as
    // "VORTEX(《時光代理人第二季》動畫片頭曲)" must not relax the artist gate for a generic title.
    var isSoundtrack = /片[頭头尾]曲|オープニング|エンディング|opening|ending|OST|soundtrack|theme song|主題曲|主题曲|插曲/i.test(wc) || /片[頭头尾]曲|オープニング|エンディング|opening|ending|OST|soundtrack|theme song|主題曲|主题曲|插曲/i.test(cc);
    var aSim = hasArtist(track) ? artistSim(track.artist || track.artists, cand.artists || cand.artist) : 0.7;
    if (aSim < (isSoundtrack ? 0.30 : 0.45)) return null;
    var wantEd = edition(wantTitle), candEd = edition(candTitle);
    if (candEd && candEd !== wantEd) return null;
    var wd = Number(track.durationMs || 0), cd = Number(cand.durationMs || 0);
    var tol = toleranceMs(track);
    if (wd > 0 && cd > 0) {
      var durDelta = Math.abs(wd - cd);
      if (durDelta > tol) return null;
      // Weak artist credit (Combine title-variant rule): a same-title song by another
      // artist is accepted only when its length is nearly the requested one.
      if (aSim < 0.60 && durDelta > 4000) return null;
    } else if (wd > 0 && cd <= 0 && hasArtist(track) && aSim < 0.60) return null;
    var isrcW = String(track.isrc || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    var isrcC = String(cand.isrc || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (isrcW && isrcC && isrcW !== isrcC) return null;
    var matched = !!(isrcW && isrcC && isrcW === isrcC);
    var durSim = (wd > 0 && cd > 0) ? Math.max(0, 1 - Math.abs(wd - cd) / Math.max(12000, tol)) : 0.5;
    var score = Math.round(tSim * 70 + aSim * 20 + durSim * 10 + (matched ? 5 : 0));
    return { score: Math.max(1, Math.min(100, score)), matched: matched, durationMs: wd > 0 ? wd : cd };
  }
  function netease(track, songs) {
    var out = [];
    if (Object.prototype.toString.call(songs) !== '[object Array]') return out;
    for (var i = 0; i < songs.length; i++) {
      var row = songs[i];
      if (!row) continue;
      var artists = row.ar || row.artists || row.artist || '';
      if (Object.prototype.toString.call(artists) === '[object Array]') {
        artists = artists.map(function (a) { return typeof a === 'string' ? a : (a && a.name) || ''; });
      }
      var cand = {
        id: String(row.id),
        title: String(row.name || row.title || ''),
        artists: artists,
        album: (row.al && row.al.name) || row.album || '',
        durationMs: Number(row.dt || row.duration || row.durationMs) || 0,
        isrc: row.isrc || ''
      };
      var ev = scoreOne(track, cand);
      if (ev) out.push({ id: cand.id, duration: ev.durationMs, matched: ev.matched, score: ev.score });
    }
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 4);
  }
  function jio(track, cand) {
    if (!cand) return null;
    var ev = scoreOne(track, {
      id: cand.id,
      title: cand.title,
      artists: cand.artists,
      isrc: cand.isrc,
      durationMs: Number(cand.duration) * 1000 || 0
    });
    if (!ev) return null;
    return { id: cand.id, score: ev.score, matched: ev.matched, duration: ev.durationMs };
  }
  function alias() { return ''; }
  function relayCandidate(mapped) {
    if (!mapped) return null;
    var dur = Number(mapped.duration || 0);
    if (dur > 5400) dur = dur / 1000;
    return { id: mapped.id, title: String(mapped.title || ''), artists: artistsOf(mapped.artist), album: String(mapped.album || ''), durationMs: dur > 0 ? Math.round(dur * 1000) : 0, isrc: mapped.isrc || '' };
  }
  var relay = {
    evaluate: function (mapped, track) {
      if (this.incompatibleEdition(mapped, track)) return null;
      return scoreOne(track, relayCandidate(mapped));
    },
    titleScore: function (mapped, track) { return Math.round(titleSim(cleanTitle(track && track.title), cleanTitle(mapped && mapped.title)) * 100) / 100; },
    sameTitle: function (mapped, track) {
      var a = cleanTitle(track && track.title), b = cleanTitle(mapped && mapped.title);
      return !!a && a === b;
    },
    artistScore: function (mapped, track) { return Math.round(artistSim(track && (track.artist || track.artists), mapped && mapped.artist) * 100) / 100; },
    hasArtist: hasArtist,
    durationDelta: function (mapped, track) {
      var w = Number(track && track.durationMs || 0), c = Number(mapped && mapped.duration || 0);
      if (c > 5400) c = c / 1000;
      if (!w || !c) return Infinity;
      return Math.abs(w - c * 1000) / 1000;
    },
    incompatibleEdition: function (mapped, track) {
      var wantEd = edition(track && track.title), candEd = edition(mapped && mapped.title), verEd = edition(mapped && mapped.version);
      return !!(candEd && candEd !== wantEd) || !!(verEd && verEd !== wantEd);
    }
  };
  return { netease: netease, jio: jio, alias: alias, relay: relay, toleranceMs: toleranceMs, scoreOne: scoreOne };
})();

NETEASE_FAST.configureRecording(NALIVY_CORE_MATCH.netease, NALIVY_CORE_MATCH.alias);
NC_JIOSAAVN.configureRecording(NALIVY_CORE_MATCH.jio, null);

/* ── YTM / YTV · lossy AAC and OPUS (Aura YTM module, mauro-ytm-aac.js) ──────────────── */
/* YouTube Music Download Helper — Orpheon(旧Myspoti)向けdownload-source拡張
 * Copyright (C) 2026 y-exe
 * SPDX-License-Identifier: GPL-3.0-only
 * 照合の基準は私のMyspotiフォークから、アルバム加減・リマスター減点の発想はspotDLから
 * (出典: THIRD_PARTY_NOTICES.md)。Spotify音源・アカウント・外部サーバーは使わない。
 */
var NC_YTM = (function () {
    'use strict';
    var MUSIC = 'https://music.youtube.com/youtubei/v1/search?prettyPrint=false';
    var API = 'https://youtubei.googleapis.com/youtubei/v1/';
    // クライアント/セッション項目はNewPipeExtractorとyt-dlpに準拠。動的なコード実行はしない。
    var AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
    var CREDITS = /\s*[〔【][^〕】]*cv\s*[:：][^〕】]*[〕】]/gi;
    // 版違いの語(別録音の確実な印)。曲名に同じ語を含まない候補は拒否する。
    // リマスター表記は下のREMASTERへ: 公式masterの表記に付くことが多く、拒否ではなく減点。
    var VERSIONS = /\b(live|cover|remix|acoustic|instrumental|karaoke|slowed|sped[ -]?up|nightcore|reverb|8d)\b|ライブ|カバー|歌ってみた|弾いてみた|カラオケ|オルゴール|라이브|커버|리믹스|노래방|부르기|翻唱|现场|現場|混音|卡拉ok|伴奏|кавер|караоке|ремикс|инструментал|লাইভ|কভার|রিমিক্স|ক্যারাওকে|ইনস্ট্রুমেন্টাল|லைவ்|கவர்|ரீமிக்ஸ்|கரோக்கே|లైవ్|కవర్|రీమిక్స్|కరోకే|ಲೈವ್|ಕವರ್|ರೀಮಿಕ್ಸ್|ಕರಾಯೋಕೆ|ലൈവ്|കവർ|റീമിക്സ്|കരോക്കെ|લાઈવ|કવર|રીમિક્સ|કેરોકે|ਲਾਈਵ|ਕਵਰ|ਰੀਮਿਕਸ|ਕਰਾਓਕੇ|زنده|کاور|ریمیکس|بی‌کلام|بی کلام|لائیو|کور|ریمکس|ცოცხალი|ქავერი|რემიქსი|կենդանի|քավեր|ռեմիքս|ቀጥታ|ካቨር|ሪሚክስ|တိုက်ရိုက်|ផ្ទាល់/gi;
    // リマスター表記(減点対象)。「(Remastered 2011)」等。
    var REMASTER = /\bremaster(?:ed)?\b/gi;
    // 検索は曲の表記言語を優先し、英語をフォールバックに(全地域で索引されている)。
    var LANG = {
        ja: ['ja', 'en'], ko: ['ko', 'en'], zh: ['zh-TW', 'zh-CN', 'en'],
        ru: ['ru', 'en'], ar: ['ar', 'en'], hi: ['hi', 'en'], th: ['th', 'en'],
        el: ['el', 'en'], he: ['he', 'en'], latin: ['en'],
        bn: ['bn', 'en'], ta: ['ta', 'en'], te: ['te', 'en'], kn: ['kn', 'en'], ml: ['ml', 'en'],
        gu: ['gu', 'en'], pa: ['pa', 'en'], fa: ['fa', 'en'], ur: ['ur', 'en'],
        lo: ['lo', 'en'], my: ['my', 'en'], km: ['km', 'en'], ka: ['ka', 'en'], hy: ['hy', 'en'],
        am: ['am', 'en'],
    };
    var REGION = { ja: 'JP', ko: 'KR', 'zh-TW': 'TW', 'zh-CN': 'US', en: 'US', ru: 'RU',
        ar: 'SA', hi: 'IN', th: 'TH', el: 'GR', he: 'IL', bn: 'IN', ta: 'IN', te: 'IN',
        kn: 'IN', ml: 'IN', gu: 'IN', pa: 'IN', fa: 'US', ur: 'PK', lo: 'LA', my: 'MM',
        km: 'KH', ka: 'GE', hy: 'AM', am: 'ET' };
    var cache = {};
    // 返す音源の実用上限(1GiB)。公式楽曲でこれを超えるのは異常値(誤提供・汚染)扱いにする。
    var MAX_SIZE = 1073741824;
    // 検索クライアントの版。本体がHTTP 400/403で拒否してきたときだけ予備の版に切り替える。
    var CLIENT_VERSIONS = ['1.20251013.03.00', '1.20241111.01.00'], CLIENT = 0;
    // 匿名セッション(visitorData)は1時間だけ再利用する。ダウンロード1件ごとの取得要求を省く。
    var SESSION = null;

    // ユーザーに見える文字はmyspoti.locale(本体の表示言語)に従う。当て方はmanifestの
    // translationsと同じ(完全一致→基言語→英語)。訳はi18n.jsonからpack時に差し込まれる。
    var MESSAGES = {
        // 台帳待ちの開始(1回だけ出る)。
        'waiting-cap': {
            en: "Waiting: YouTube Music's per-minute cap is near",
        },
        // 本体の台帳も満ちて待ちきれないときに投げる(本体はこの曲を後で再試行する)。
        'rate-limited-throw': {
            en: 'YouTube Music is rate limited, please try again in a minute',
        },
        // 本体の毎分上限に触れて待機に入るとき(1回だけ出る)。
        'rate-limited-log': {
            en: 'Rate limited by the per-minute cap, waiting',
        },
        // 検索が予算内で答えなかった(8回とも失敗)。
        'search-no-answer': {
            en: 'YouTube Music did not answer the search',
        },
        // 検索応答にerrorが入っていた。
        'search-refused': {
            en: 'YouTube Music refused the search',
        },
        // 匿名セッション(visitorData)の取得に失敗した。
        'session-failed': {
            en: 'Could not get an anonymous YouTube Music session',
        },
        // player応答のplayabilityStatusがOK以外({0}: その値)。
        'audio-failed': {
            en: 'Could not get the audio: {0}',
        },
        // 範囲取得(先頭・末尾)が206で答えなかった({0}: 3xxまたはステータス)。
        'range-refused': {
            en: 'Range requests refused (HTTP {0})',
        },
        // 範囲取得の応答検査中の例外。
        'audio-verify-failed': {
            en: 'Could not verify the audio URL',
        },
        // status: 台帳が温かく、保存の枠を消費しないよう確認を省いたときのdetail。
        'status-skipped': {
            en: 'Status check skipped: the per-minute cap is near',
        },
        // status: 応答はあるがYouTube Musicに届かなかった({0}: HTTPステータス)。
        'status-unreachable': {
            en: 'Could not reach YouTube Music (HTTP {0})',
        },
        // status: タイムアウト・DNS失敗など、本当に届かないときのdetail。
        'status-offline': {
            en: 'Cannot reach YouTube Music right now',
        },
        // status: 想定外の例外で確認できなかった({0}: 例外の要約)。
        'status-error': {
            en: 'Status check failed, showing as live: {0}',
        },
        // 1巡目で公式曲が見つからず2巡目に入るとき。
        'research': {
            en: 'No official song in the rankings, searching again',
        },
        // 検索または音源取得で例外が起きた({0}: 要約した例外)。
        'hook-failed': {
            en: 'Search or fetch failed: {0}',
        },
        // 一致候補はあったが、どの音源も取得・検査を通らなかった。
        'candidates-not-fetched': {
            en: 'Found matching candidates but could not fetch the audio',
        },
        // 一致候補もなく予算を使い切った(見つからない扱い)。
        'not-found': {
            en: 'No official song matched beyond doubt',
        },
    };
    // i18n.jsonの訳の差し込み位置(pack.jsがこの行を置き換える。単体では英語で動く)。
    var MESSAGES_I18N = null;
    if (MESSAGES_I18N) {
        Object.keys(MESSAGES_I18N).forEach(function (id) {
            var langs = MESSAGES_I18N[id], target = MESSAGES[id];
            if (!target) return;
            Object.keys(langs).forEach(function (lang) { if (lang !== 'en') target[lang] = langs[lang]; });
        });
    }
    // AndroidのLegacyコード→BCP 47の基言語。
    var LANG_ALIAS = { iw: 'he', in: 'id', fil: 'tl', no: 'nb' };
    // 本体の表示言語をBCP 47風に正規化して小文字化する(ja_JP → ja-jp)。毎回読み直す。
    function localeTag() {
        var tag = '';
        try { tag = String(myspoti.locale || ''); } catch (e) {}
        return tag.replace(/_/g, '-').toLowerCase();
    }
    // {0}の置き換え付き。引数はすべて文字列化し、undefinedは空にする。
    function T(id) {
        var msg = MESSAGES[id], tag = localeTag(), text = '';
        if (!msg) return id;
        if (tag) {
            var base = tag.split('-')[0];
            text = msg[tag] || msg[LANG_ALIAS[base] || base] || '';
        }
        return text || msg.en;
    }
    function TF(id) {
        var text = T(id);
        for (var i = 1; i < arguments.length; i++) {
            text = text.replace(new RegExp('\\{' + (i - 1) + '\\}', 'g'),
                arguments[i] == null ? '' : String(arguments[i]));
        }
        return text;
    }

    // ログにはURL等を出さない。本体のエラーメッセージの形式が変わっても1箇所で直る。
    function scrub(message) {
        return String(message).replace(/https?:\/\/\S+/g, '<address>');
    }

    // 照合の内情。実機ではmyspoti.debugが無いので出ない。PCハーネス(scripts/harness.js)
    // でどのゲートが落としたか・何点で通ったかを見るためのもの。
    function note(message) {
        if (myspoti.debug) NC_DEV_WRITE(message);
    }

    // 本体は拡張ごとに120リクエスト/分の上限(スライド窓)。連続保存で触れると以後の
    // 検索が全滅するため、自前の台帳で上限到達前に待機する。
    // PCハーネス(myspoti.debugあり)では上限を実質解除し、多数曲の一括照合検証が
    // レート制限で途切れないようにする。
    var LIMIT = myspoti.debug ? 600 : 90, WINDOW_MS = 60000, REQUESTS = [], NOTED = false;
    function balance() {
        var now = Date.now();
        while (REQUESTS.length && now - REQUESTS[0] >= WINDOW_MS) REQUESTS.shift();
        return LIMIT - REQUESTS.length;
    }
    var BUDGET = 'hook budget reached';
    var WAITED = 0;
    // 本体がresults機能(outcome応答)に対応しているか。旧本体にはfeaturesが無い。
    function hasResults() {
        try { return myspoti.features != null && myspoti.features.indexOf('results') >= 0; } catch (e) { return false; }
    }
    // レート制限で答えられないときのoutcome。本体はこの拡張を台帳が空くまで脇に置く
    // (30秒〜15分に丸められる)。曲は「見つからない」ではなく「後で再試行」になる。
    function rateLimited() {
        var wait = REQUESTS.length ? REQUESTS[0] + WINDOW_MS - Date.now() + 200 : 60000;
        return { outcome: 'rate-limited', retryAfterMs: Math.max(30000, Math.min(wait, 900000)) };
    }
    // results対応の本体には投げずにoutcomeで答えるための目印付きエラー。
    function rateLimitedError() {
        var e = new Error(T('rate-limited-throw'));
        e.rateLimited = true;
        return e;
    }
    function sleep(ms) {
        if (!(myspoti.util && typeof myspoti.util.sleep === 'function') || !(ms > 0)) return;
        var step = Math.min(ms, 1800);
        try { myspoti.util.sleep(step); } catch (e) { throw new Error(BUDGET); }
        WAITED += step;
    }
    // フック予算は短い。1回の呼び出しで待機は1分相当まで。
    function govern() {
        while (balance() <= 0 && WAITED < 13000) {
            if (!NOTED) { NC_DEV_WRITE(T('waiting-cap')); NOTED = true; }
            var until = REQUESTS[0] + WINDOW_MS - Date.now() + 50;
            sleep(Math.max(300, Math.min(until, 1800)));
        }
        REQUESTS.push(Date.now());
    }
    function gpost(url, body, opts) {
        govern();
        return myspoti.http.post(url, body, opts);
    }
    function grequest(options) {
        govern();
        return myspoti.http.request(options);
    }

    function normalized(value) {
        var s = String(value || '');
        if (typeof s.normalize === 'function') s = s.normalize('NFKC');
        else {
            s = s.replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); });
            var half = 'ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ';
            var full = 'ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン';
            s = s.replace(/[ｦ-ﾝ]/g, function (c) { return full.charAt(half.indexOf(c)); });
            s = s.replace(/([カキクケコサシスセソタチツテトハヒフヘホ])ﾞ/g, function (_, c) { return String.fromCharCode(c.charCodeAt(0) + 1); })
                .replace(/([ハヒフヘホ])ﾟ/g, function (_, c) { return String.fromCharCode(c.charCodeAt(0) + 2); })
                .replace(/ウﾞ/g, 'ヴ').replace(/　/g, ' ');
        }
        // アラビア語の表記ゆれ(ハムザ・マクサ・母音記号)を比較の前に1文字に畳む。
        s = s.replace(/[\u064b-\u065f\u0670\u0640]/g, '')
            .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
            .replace(/\u0649/g, '\u064a')
            .replace(/\u0629/g, '\u0647');
        // 記号を使った転写差(KE$HA / Kesha)。
        s = s.replace(/\$/g, 's');
        // ひらがな/カタカナの統一: 同じ読みを別表記で書いた場合でも照合できるように、
        // ひらがなをカタカナに畳む(表記差の吸収、読みの統一)。ローマ字化は行わない。
        s = s.replace(/[\u3041-\u3096]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); });
        return s.toLowerCase();
    }
    // 拉丁字・ギリシャ字・キリル字のダイアクリティカルマーク(é à ế ơ ư ё…)を1字ずつ分解して
    // 捨て、ASCIIに畳む。ストアとYouTubeで記号の有無が分かれるため(Phước/Phuoc、
    // Cariño/Carino、Blasé/Blase)。文字列全体をNFDにするとハングル・かなが崩れるので1字単位。
    function letters(value) {
        var s = normalized(value);
        if (typeof s.normalize === 'function') {
            s = s.replace(/[\u00c0-\u024f\u0370-\u04ff\u1e00-\u1eff]/g, function (c) {
                if (c === '\u0451' || c === '\u0439') return c;
                return c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            });
        }
        // NFDで分解されない特殊文字。đ(ベトナム語)・eth・thorn・エスツェット等。
        s = s.replace(/\u0111/g, 'd').replace(/\u00f0/g, 'd').replace(/\u00fe/g, 'th')
            .replace(/\u00df/g, 'ss').replace(/\u00e6/g, 'ae').replace(/\u0153/g, 'oe')
            .replace(/\u00f8/g, 'o').replace(/\u0142/g, 'l');
        return s.replace(/[^a-z0-9\u00c0-\u024f\u0370-\u06ff\u0900-\u097f\u0980-\u09ff\u0a00-\u0a7f\u0a80-\u0aff\u0b00-\u0b7f\u0b80-\u0bff\u0c00-\u0c7f\u0c80-\u0cff\u0d00-\u0d7f\u0e00-\u0e7f\u0e80-\u0eff\u1000-\u109f\u10a0-\u10ff\u1200-\u137f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/g, '');
    }
    // 公式側の丸括弧注記(映画・主題歌・OST・アーティスト別名)は情報でない。含む括弧だけ外す。
    var ANNOTATION = /主題曲|主题曲|片尾曲|插曲|電影|电影|電視劇|电视剧|主題歌|映画|劇場版|ドラマ|OST|soundtrack|theme song|韓劇|韩剧|\bfrom\b/i;
    function stripNotes(s) {
        return s.replace(/[（(【\[][^（(【\[）)】\]]*[）)】\]]/g, function (group) {
            return ANNOTATION.test(group) ? ' ' : group;
        });
    }
    // ストア側の接尾語。ダッシュ型(リマスター・シングル版・サントラ出典)とコラボ型(with …)。
    // 両側の曲名に同じ切断を入れる。YTM側に同じ注記があれば消え合うだけで、判断は題名と長さに任せる。
    var SUFFIX_DASH = /\s*[-\u2013\u2014]\s*(?:from\s+.*|remaster(?:ed)?(?:\s*\(?\d{4}\)?)?|(?:single|album|radio|mono|stereo)\s+(?:version|edit|mix)(?:\s*\/\s*(?:mono|stereo))?|(?:version|edit|mix)\s*\/\s*(?:mono|stereo))$/i;
    var SUFFIX_PAREN = /\s*[(\[](?:(?:\d{4}\s+)?remaster(?:ed)?(?:\s*[([]?\d{4}[)\]]?)?|(?:single|album|radio|mono|stereo)\s+(?:version|edit|mix)(?:\s*\/\s*(?:mono|stereo))?|(?:version|edit|mix)\s*\/\s*(?:mono|stereo)|\d{4})[)\]]$/i;
    var SUFFIX_WITH = /\s*[(\[](?:with|w\/)\s[^)\]]*[)\]]$/i;
    var SUFFIX_FROM = /\s*[(\[]from\b[^)\]]*[)\]]$/i;
    function stripSuffixes(s) {
        for (var i = 0; i < 3; i++) {
            var before = s;
            s = s.replace(SUFFIX_DASH, '').replace(SUFFIX_PAREN, '').replace(SUFFIX_WITH, '').replace(SUFFIX_FROM, '');
            if (s === before) break;
        }
        return s;
    }
    // feat表記。「feat.Kicell」のようにドット直後が詰まった形もある。語中のft(Kraft等)は取らない。
    var FEAT = /\s*(?:\(|\[)?\b(?:feat|ft)\b\.?\s*.*/i;
    function title(value) {
        var s = stripSuffixes(stripNotes(normalized(value)));
        return letters(s.replace(FEAT, '')
            .replace(/\b(official|music|video|audio|lyrics?)\b/gi, ''));
    }
    function artist(value) {
        return letters(stripNotes(normalized(value).replace(CREDITS, ''))
            .replace(/\s*-\s*topic$|vevo$|\s+official(?:\s+(?:channel|music))?$/i, ''));
    }
    function artistNames(track) {
        var list = [track.artist || ''];
        if (Array.isArray(track.artists)) track.artists.forEach(function (a) { list.push(typeof a === 'string' ? a : a.name || ''); });
        var names = [];
        list.forEach(function (a) { a.split(/,|、/).forEach(function (n) { n = artist(n); if (n && names.indexOf(n) < 0) names.push(n); }); });
        return names;
    }
    // 緩和判定用: アーティスト名を4字以上の語に切る(letters済みの連結名とは別に、生の名から出す)。
    function words4(value) {
        var out = [];
        String(value || '').replace(CREDITS, '').split(/[\s,、/|&]+/).forEach(function (w) {
            w = artist(w);
            if (w.length >= 4 && out.indexOf(w) < 0) out.push(w);
        });
        return out;
    }
    // 片側がラテン字だけでもう片側に非ラテン字があるとき、アーティスト名の照合そのものが
    // 不可能(Amatsuki / 天月-あまつき-、Odeya / עודיה)。題名・長さが先に通っている場合に限り
    // 別表記として扱う。
    // ローマ字化フォールバック: kana/汉字(ピンイン)/キリル文字を NC_TRANSLIT でラテン字に畳む。
    function romanize(value) {
      return NC_TRANSLIT.romanize(value);
    }
    function crossScript(a, b) {
        var lo = function (s) { return /^[a-z0-9]*$/.test(letters(s)); };
        if (lo(a) !== lo(b)) return true;
        // ローマ字フォールバック: 両辺のローマ字形(カナ・漢字の読み・キリル等)が完全一致なら
        // cross-script 扱い。カナ・漢字・キリル等を含む場合のみ適用 (ラテン同士の誤昇格を避ける)。
        if (!NC_TRANSLIT.hasNative(String(a) + String(b))) return false;
        var ra = NC_TRANSLIT.variants(a), rb = NC_TRANSLIT.variants(b), i, j;
        for (i = 0; i < ra.length; i++) {
            if (!ra[i] || ra[i].length < 3) continue;
            for (j = 0; j < rb.length; j++) {
                if (ra[i] === rb[j]) return true;
            }
        }
        return false;
    }
    // 非ラテン字(起源市場の文字)の有無。ギリシャ・キリル・アラビア等からCJK・ハングルまで。
    var NATIVE = /[\u0300-\u1fff\u3000-\u9fff\uf900-\ufaff\uac00-\ud7af]/;
    // 表記から言語を判定。アラビア文字はペルシャ語・ウルドゥー語の固有文字で分け、
    // デーヴァナーガリーはヒンディー語として扱う(マラーティー語等も同じ文字)。
    function languageOf(track) {
        var text = normalized((track.title || '') + ' ' + (track.artist || ''));
        return /[\u3040-\u30ff]/.test(text) ? 'ja' : /[\uac00-\ud7af]/.test(text) ? 'ko' :
            /[\u3400-\u9fff\uf900-\ufaff]/.test(text) ? 'zh' : /[\u0400-\u04ff]/.test(text) ? 'ru' :
            /[\u0370-\u03ff]/.test(text) ? 'el' : /[\u0590-\u05ff]/.test(text) ? 'he' :
            /[\u0530-\u058f]/.test(text) ? 'hy' :
            /[\u067e\u0686\u0698\u06af]/.test(text) ? 'fa' : /[\u0679\u0688\u0691\u06ba\u06be\u06d2]/.test(text) ? 'ur' :
            /[\u0600-\u06ff]/.test(text) ? 'ar' :
            /[\u0980-\u09ff]/.test(text) ? 'bn' : /[\u0a00-\u0a7f]/.test(text) ? 'pa' :
            /[\u0a80-\u0aff]/.test(text) ? 'gu' : /[\u0b80-\u0bff]/.test(text) ? 'ta' :
            /[\u0c00-\u0c7f]/.test(text) ? 'te' : /[\u0c80-\u0cff]/.test(text) ? 'kn' :
            /[\u0d00-\u0d7f]/.test(text) ? 'ml' : /[\u0900-\u097f]/.test(text) ? 'hi' :
            /[\u0e00-\u0e7f]/.test(text) ? 'th' : /[\u0e80-\u0eff]/.test(text) ? 'lo' :
            /[\u1780-\u17ff]/.test(text) ? 'km' : /[\u1000-\u109f]/.test(text) ? 'my' :
            /[\u10a0-\u10ff]/.test(text) ? 'ka' : /[\u1200-\u137f]/.test(text) ? 'am' : 'latin';
    }
    function languages(track) {
        var list = LANG[languageOf(track)], out = [];
        list.concat(['en']).forEach(function (l) { if (out.indexOf(l) < 0) out.push(l); });
        return out;
    }
    function queries(track) {
        var main = String(track.artist || '').split(',')[0].replace(CREDITS, '').trim();
        var name = String(track.title || '').trim();
        // 検索にも題名と同じ切断を入れる。出典括弧(From …)が入ると公式行より
        // 数字・記号だらけの別曲が上位に出る市場(テルグ・タミル等)がある。
        var bare = (stripSuffixes(stripNotes(name).replace(FEAT, '')).trim()) || name;
        var words = bare.replace(/[^a-zA-Z0-9\u00c0-\u024f\u0370-\u06ff\u0900-\u097f\u0980-\u09ff\u0a00-\u0a7f\u0a80-\u0aff\u0b00-\u0b7f\u0b80-\u0bff\u0c00-\u0c7f\u0c80-\u0cff\u0d00-\u0d7f\u0e00-\u0e7f\u0e80-\u0eff\u1000-\u109f\u10a0-\u10ff\u1200-\u137f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af\s]/g, ' ').replace(/\s+/g, ' ').trim();
        var out = [];
        [name + ' ' + main, bare + ' ' + main, words + ' ' + main, bare].forEach(function (q) {
            q = q.trim(); if (q && out.indexOf(q) < 0) out.push(q);
        });
        // ISRC検索で公式曲に当たることは少ない。まず曲名ベースを出し切ってから出す(台帳の節約)。
        if (/^[a-z]{2}[a-z0-9]{3}[0-9]{7}$/i.test(track.isrc || '')) out.push(track.isrc);
        return out;
    }
    function similarity(a, b) {
        // 計算量はO(長さ²)。異常に長い入力でフック予算を食い尽くさないよう打ち切る。
        a = String(a).slice(0, 300); b = String(b).slice(0, 300);
        var row = [0], i, j;
        for (j = 1; j <= b.length; j++) row[j] = j;
        for (i = 0; i < a.length; i++) {
            var next = [i + 1];
            for (j = 0; j < b.length; j++) {
                next[j + 1] = Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (a.charAt(i) === b.charAt(j) ? 0 : 1));
            }
            row = next;
        }
        return 1 - row[b.length] / Math.max(a.length, b.length, 1);
    }
    // 窓は本体のダウンロード確認と同じ。公式masterは映像分で少し長い/丸めで短いことがある。
    function matchContext(value) {
    var s=String(value||'').trim();
    var match=/\s*(?:[(（\[]\s*(original mix|album version|single version|original soundtrack|ost|opening(?: theme)?|ending(?: theme)?|主題歌|主题曲|主題曲|片[頭头]曲|片尾曲|オープニング(?:テーマ)?|エンディング(?:テーマ)?)\s*[)）\]]|\s+[-–—]\s+(original mix|album version|single version|original soundtrack|ost|opening(?: theme)?|ending(?: theme)?|主題歌|主题曲|主題曲|片[頭头]曲|片尾曲|オープニング(?:テーマ)?|エンディング(?:テーマ)?))\s*$/i.exec(s);
    var label=match?String(match[1]||match[2]).toLowerCase():'';
    // Fallback: strip Chinese soundtrack annotations like 《show》片頭曲 inside parens.
    if(!match){
      var sm=/\s*[(（]\s*《[^《》]{1,80}》\s*片([頭头尾])曲\s*[)）]\s*$/i.exec(s);
      if(sm){match={index:sm.index};label=sm[1]==='尾'?'ending':'opening';}
    }
    var base=match?s.slice(0,match.index).trim():s;
    var role=label?(/^(?:opening|片[頭头]曲|オープニング)/.test(label)?'opening':/^(?:ending|片尾曲|エンディング)/.test(label)?'ending':''):'';
    return {title:base,role:role};
  }
  function contextCompatible(a,b) {
    return !a.role||!b.role||a.role===b.role;
  }
  function matchDurationLimit(ms,verified,context) {
    if(!(ms>0))return 0;
    return verified?15000:context?Math.min(10000,Math.max(3000,ms*0.07)):Math.min(15000,Math.max(3000,ms*0.12));
  }
    function sameLength(seconds, track) {
        var ms=Number(track.durationMs),delta=Math.abs(Number(seconds)*1000-ms);
        return ms>0&&Number(seconds)>0&&delta<=matchDurationLimit(ms,false,false);
    }
    // 語順の違い(姓+名の順が入れ替わる等)を吸収する: ストア名(4字以上)の各文字が
    // 重複込みで相手にすべて含まれれば一致扱いにする。
    function contained(name, other) {
        if (name.length < 4) return false;
        var pool = other, i, at;
        for (i = 0; i < name.length; i++) {
            at = pool.indexOf(name.charAt(i));
            if (at < 0) return false;
            pool = pool.slice(0, at) + pool.slice(at + 1);
        }
        return true;
    }
    // Compare edition markers before any descriptive notes or suffixes are stripped.
    // The check is symmetric: a requested alternate recording cannot become the studio one.
    function recordingVersions(value) {
        var s = normalized(value), found = (s.match(VERSIONS) || []);
        var explicit = s.match(/\b(?:radio[\s_-]*edit|tv[\s_-]*size|extended|demo|re[\s_\u2010-\u2015_-]*record(?:ed|ing))\b/g) || [];
        var editions=s.match(/\b(?:single\s+version|(?:clean|censored|explicit|uncensored)\s+(?:version|edit|mix)|(?:original|alternate|alternative)\s+(?:take|mix|version)|(?:italian|english|spanish|french|german|japanese|korean|chinese|mandarin|cantonese|portuguese|russian|hindi|arabic)\s+(?:language\s+)?version)\b/g)||[];
        return found.concat(explicit,editions).map(function(v) {
            return v.replace(/[\s_\u2010-\u2015-]+/g, '');
        }).filter(function(v, i, all) { return all.indexOf(v) === i; }).sort().join(',');
    }
    function score(hit, track, looseArtist) {
        if (!(track.durationMs > 0) || !sameLength(hit.seconds, track)) {
            note('reject ' + hit.id + ': length ' + hit.seconds + 's vs track ' + Math.round(track.durationMs / 1000) + 's');
            return null;
        }
        // 版違いの語。live/cover等は拒否、リマスター表記は減点(公式masterの表記に
        // 付くことがあるため)。いずれもストアの曲名に同じ語を含む場合は対象外。
        var ownTitle = normalized(track.title);
        var ctxA=matchContext(track.title),ctxB=matchContext(hit.title);
        if (!contextCompatible(ctxA,ctxB)||recordingVersions(ctxA.title) !== recordingVersions(ctxB.title)) {
            note('reject ' + hit.id + ': recording version mismatch');
            return null;
        }
        var remasters = (normalized(hit.title).match(REMASTER) || []).filter(function (v) { return ownTitle.indexOf(v) < 0; }).length;
        // 公式タイトルはSpotifyの表記とずれる(翻訳・リマスター・歌手追加)。近い表記のみ通す。
        // 中国語はストア間の簡体/繁体の字形差があるため、閾値をさらに緩める。
        var wanted = title(ctxA.title), got = title(ctxB.title);
        if (!wanted || !got) return null;
        var zh = languageOf(track) === 'zh';
        var titleScore = similarity(got, wanted);
        // Romanizzazione cross-script: pinyin, cirillico, kana, hangul e kanji contro titoli latini.
        if (NC_TRANSLIT.hasNative(wanted + got)) {
            var rws = NC_TRANSLIT.variants(wanted), rgs = NC_TRANSLIT.variants(got), vi, vj, rw, rg, ts;
            for (vi = 0; vi < rws.length; vi++) {
                rw = rws[vi];
                if (!rw) continue;
                for (vj = 0; vj < rgs.length; vj++) {
                    rg = rgs[vj];
                    if (!rg) continue;
                    ts = similarity(rg, rw);
                    if (rw === rg && rw.length >= 3) ts = Math.max(ts, 0.95);
                    if (ts > titleScore) titleScore = ts;
                }
            }
        }
        // 公式側は曲名の前に転写(ラテン字)を付けたり、注記を残したりする。曲名が
        // そのまま含まれているなら一致とみなす(逆方向は短い別曲を拾う恐れがあるので見ない)。
        // CJKの2字題名も救う。公式行は転写接尾語を付けることがある(白日→白日(Hakujitsu))。
        var cjkTitle = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/.test(wanted);
        if (wanted.length >= (cjkTitle ? 2 : 3) && got.indexOf(wanted) >= 0) titleScore = Math.max(titleScore, 0.9);
        // 逆包含: ストアが転写や注記を後ろに付けた形(แพ้คําว่ารัก(Pae Kum Wah Ruk)、
        // Midnight Train 심야행)。ストア側に起源市場の文字があるときだけ許し、純ラテン字の
        // 市場では短い別曲を拾わないようにする(Love Story (Taylor's Version))。
        if (got.length >= (cjkTitle ? 3 : 5) && wanted.indexOf(got) === 0 && NATIVE.test(wanted)) titleScore = Math.max(titleScore, 0.9);
        var deltaMs=Math.abs(hit.seconds*1000-track.durationMs);
        var exactArtist=artistNames(track).some(function(n){return hit.artists.some(function(c){return artist(c)===n;});});
        var albumExact=!!track.album&&!!hit.album&&title(track.album)===title(hit.album);
        var titleFloor=exactArtist&&deltaMs<=3000&&(albumExact||zh)?0.75:0.85;
        if (titleScore < titleFloor) {
            note('reject ' + hit.id + ': title ' + titleScore.toFixed(2) + ' (' + got + ' vs ' + wanted + ')');
            return null;
        }
        
        var names = artistNames(track), channels = [];
        hit.artists.forEach(function (a) {
            // 「X feat. Y」は名前を分ける(候補の名前欄に参加アーティストが付くことがある)。
            String(a).split(/\s+[/|&]\s+|,|、|\s+(?:feat|ft)\.?\s*|\s*[(\[](?:feat|ft)\b\.?\s*[^)\]]*[)\]]/i).forEach(function (c) {
                c = artist(c);
                if (c && channels.indexOf(c) < 0) channels.push(c);
            });
        });
        if (myspoti.debug) note('score ' + hit.id + ': want[' + names.join('|') + '] got[' + channels.join('|') + ']');
        var artistScore = 0;
        names.forEach(function (n) {
            channels.forEach(function (c) {
                // 包含の最短長。漢字・かな・ハングルは2〜3字の名前が普通なので2字を許し、
                // ラテン字は誤一致(短い語の部分一致)を避けるため4字のまま。
                var min = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/.test(n) ? 2 : 4;
                var foreign = !/^[a-z0-9]*$/.test(n);
                var points = c === n ? 1.0 :
                    Math.min(c.length, n.length) >= min && (c.indexOf(n) >= 0 || n.indexOf(c) >= 0) ? 0.9 :
                    zh && similarity(c, n) >= 0.65 ? 0.9 :
                    contained(n, c) ? 0.9 :
                    n.length >= 3 && c.indexOf(n) >= 0 && NATIVE.test(c) ? 0.9 :
                    foreign && similarity(c, n) >= 0.85 ? 0.9 : 0;
                if (points < 0.9 && NC_TRANSLIT.hasNative(n + c)) {
                    var rns = NC_TRANSLIT.variants(n), rcs = NC_TRANSLIT.variants(c), vi, vj, rn, rc;
                    for (vi = 0; vi < rns.length && points < 0.9; vi++) {
                        rn = rns[vi];
                        if (!rn || rn.length < 3) continue;
                        for (vj = 0; vj < rcs.length; vj++) {
                            rc = rcs[vj];
                            if (!rc) continue;
                            if (rn === rc || similarity(rn, rc) >= 0.85) { points = Math.max(points, 0.9); break; }
                        }
                    }
                }
                if (points > artistScore) artistScore = points;
            });
        });
        // 検索経路の緩和: 題名がほぼ一致(0.9以上)して長さも合うのに、芸名の文字種だけが違う
        // (Odeya / עודיה、Mayday / 五月天、藤井風 / Fujii Kaze)。カバーは題名に版違いの語が
        // 残るか芸名が同文字種なので、この条件では拾わない。
        if (artistScore === 0 && titleScore >= 0.9 &&
            crossScript((track.artist || '') + (track.artists || []).join(' '), (hit.artists || []).join(' '))) artistScore = 0.9;
        // アルバム突き合わせ専用の緩和: 4字以上の語を1つでも共有すれば別名(舞台名・旧芸名)と
        // みなす(Cass Elliot / Mama Cass)。別人のカバー(Connor Spiotto / Annapantsu)は語を
        // 共有しないので、これは弾かれたまま。
        if (looseArtist && artistScore === 0) {
            var shared = words4((track.artist || '') + (track.artists || []).join(' '));
            var mine = words4((hit.artists || []).join(' '));
            for (var si = 0; si < shared.length && artistScore === 0; si++) {
                if (mine.indexOf(shared[si]) >= 0) artistScore = 0.9;
            }
            if (artistScore === 0 && crossScript((track.artist || '') + (track.artists || []).join(' '), (hit.artists || []).join(' '))) artistScore = 0.9;
        }
        if (artistScore < 0.9) {
            note('reject ' + hit.id + ': artist ' + artistScore.toFixed(2));
            return null;
        }
        var timeScore = Math.max(0,1-deltaMs/Math.max(3000,matchDurationLimit(Number(track.durationMs),false,false)));
        // アルバム名の一致(spotDLと同じ発想: リマスター/ライブ盤は別アルバムに載る)。
        // 順位決め用で判定の門にはしない(±0.02、既存のしきい値は不変)。
        var albumBonus = 0;
        if (hit.album && track.album) {
            var wantAlbum = title(String(track.album).replace(/\s*-\s*(?:single|ep)\s*$/i, ''));
            var gotAlbum = title(String(hit.album).replace(/\s*-\s*(?:single|ep)\s*$/i, ''));
            if (wantAlbum && gotAlbum) {
                var albumScore = similarity(gotAlbum, wantAlbum);
                if (wantAlbum.length >= 4 && (gotAlbum.indexOf(wantAlbum) >= 0 || wantAlbum.indexOf(gotAlbum) >= 0)) albumScore = Math.max(albumScore, 0.9);
                albumBonus = Math.max(-0.02, Math.min(0.02, (albumScore - 0.6) * 0.05));
            }
        }
        var total = titleScore * 0.6 + artistScore * 0.25 + timeScore * 0.15 + albumBonus - remasters * 0.08;
        if (total < 0) total = 0;
        note('accept ' + hit.id + ': title ' + titleScore.toFixed(2) + ' artist ' + artistScore.toFixed(2) +
            (albumBonus ? ' album ' + (albumBonus >= 0 ? '+' : '') + albumBonus.toFixed(3) : '') +
            (remasters ? ' remaster -' + (remasters * 0.08).toFixed(2) : '') + ' total ' + total.toFixed(2));
        return total;
    }
    function parseSearch(data) {
        var found = {}, hits = [];
        function visit(node, depth) {
            if (!node || typeof node !== 'object' || depth > 14) return; // 深いネストの暴走止め
            var row = node.musicResponsiveListItemRenderer;
            if (row) {
                var columns = row.flexColumns || [];
                function runs(i) { return (((columns[i] || {}).musicResponsiveListItemFlexColumnRenderer || {}).text || {}).runs || []; }
                var first = runs(0)[0] || {};
                var watch = (first.navigationEndpoint || {}).watchEndpoint || {};
                var config = (watch.watchEndpointMusicSupportedConfigs || {}).watchEndpointMusicConfig || {};
                var id = (row.playlistItemData || {}).videoId || watch.videoId || '';
                var names = [], seconds = 0, album = '', albumId = '', meta = runs(1);
                meta.forEach(function (r) {
                    var browse = (r.navigationEndpoint || {}).browseEndpoint || {};
                    var type = ((browse.browseEndpointContextSupportedConfigs || {}).browseEndpointContextMusicConfig || {}).pageType;
                    if (type === 'MUSIC_PAGE_TYPE_ARTIST' && r.text) names.push(r.text);
                    if (type === 'MUSIC_PAGE_TYPE_ALBUM' && r.text) { album = r.text; albumId = browse.browseId || ''; }
                    if (/^\d{1,3}:\d{2}(?::\d{2})?$/.test(r.text || '')) seconds = r.text.split(':').reduce(function (n, s) { return n * 60 + Number(s); }, 0);
                });
                if (!names.length && meta[0] && !meta[0].navigationEndpoint && meta[0].text && !/[•:]/.test(meta[0].text)) names.push(meta[0].text);
                if (config.musicVideoType === 'MUSIC_VIDEO_TYPE_ATV' && /^[a-zA-Z0-9_-]{11}$/.test(id) && names.length && seconds > 0 && !found[id]) {
                    found[id] = true;
                    hits.push({ id: id, title: runs(0).map(function (r) { return r.text || ''; }).join(''), artists: names, seconds: seconds, album: album, albumId: albumId });
                }
            }
            Object.keys(node).forEach(function (key) { visit(node[key], depth + 1); });
        }
        visit(data, 0);
        return hits;
    }
    var BROWSE_URL = 'https://music.youtube.com/youtubei/v1/browse?prettyPrint=false';

    // アルバム名の比較用。版の注記(Deluxe Edition 等)は情報でない。
    function albumName(value) {
        var s = String(value || '').replace(/\s*-\s*(?:single|ep)\s*$/i, '')
            .replace(/[(\[][^)\]]*(?:deluxe|expanded|edition|remaster|anniversary|bonus|explicit|version)[^)\]]*[)\]]/gi, ' ');
        return title(s);
    }

    function parseAlbum(data, albumText) {
        var found = {}, list = [];
        function visit(node, depth) {
            if (!node || typeof node !== 'object' || depth > 14) return;
            var row = node.musicResponsiveListItemRenderer;
            if (row) {
                var columns = row.flexColumns || [];
                function runs(i) { return (((columns[i] || {}).musicResponsiveListItemFlexColumnRenderer || {}).text || {}).runs || []; }
                var first = runs(0)[0] || {};
                var watch = (first.navigationEndpoint || {}).watchEndpoint || {};
                var config = (watch.watchEndpointMusicSupportedConfigs || {}).watchEndpointMusicConfig || {};
                var id = (row.playlistItemData || {}).videoId || watch.videoId || '';
                var names = [], seconds = 0, meta = runs(1);
                meta.forEach(function (r) {
                    var browse = (r.navigationEndpoint || {}).browseEndpoint || {};
                    var type = ((browse.browseEndpointContextSupportedConfigs || {}).browseEndpointContextMusicConfig || {}).pageType;
                    if (type === 'MUSIC_PAGE_TYPE_ARTIST' && r.text) names.push(r.text);
                    if (/^\d{1,3}:\d{2}(?::\d{2})?$/.test(r.text || '')) seconds = r.text.split(':').reduce(function (n, s) { return n * 60 + Number(s); }, 0);
                });
                (row.fixedColumns || []).forEach(function (c) {
                    (((c.musicResponsiveListItemFixedColumnRenderer || {}).text || {}).runs || []).forEach(function (r) {
                        if (/^\d{1,3}:\d{2}(?::\d{2})?$/.test(r.text || '')) seconds = r.text.split(':').reduce(function (n, s) { return n * 60 + Number(s); }, 0);
                    });
                });
                // アルバム収録行は公式MV(OMV)に結び付けられることがある。題名・長さはアルバム側の
                // 収録情報で担保し、実際の音源の長さは取得時の検査(fileFor)が確認する。
                if ((config.musicVideoType === 'MUSIC_VIDEO_TYPE_ATV' || config.musicVideoType === 'MUSIC_VIDEO_TYPE_OMV') && /^[a-zA-Z0-9_-]{11}$/.test(id) && seconds > 0 && !found[id]) {
                    found[id] = true;
                    list.push({ id: id, title: runs(0).map(function (r) { return r.text || ''; }).join(''), artists: names, seconds: seconds, album: albumText });
                }
            }
            Object.keys(node).forEach(function (key) { visit(node[key], depth + 1); });
        }
        visit(data, 0);
        return list;
    }
    function json(url, body, headers, end) {
        var retried = false, backed = false;
        for (var attempt = 0; attempt < 8; attempt++) {
            var left = end - Date.now();
            if (left < 1200) throw new Error(BUDGET);
            try {
                var response = gpost(url, body, { headers: headers || {}, timeout: Math.min(left - 200, 7000) });
                if (response.ok) return response.json();
                // YouTube側の一時的な障害(5xx)のときだけ、予算内で1回出し直す。
                if (response.status >= 500 && !retried && left > 3000) {
                    retried = true;
                    sleep(600);
                    continue;
                }
                throw new Error('YouTube HTTP ' + response.status);
            } catch (e) {
                var message = String((e && e.message) || e);
                if (message.indexOf('requests in a minute') >= 0) {
                    // 本体の台帳は自分のものより先に満ちる。予算内で待ち、だめなら
                    // 「レート制限中」を投げて本体に再試行させる(見つからない誤登録を防ぐ)。
                    if (WAITED >= 13000 || end - Date.now() < 2500) {
                        throw rateLimitedError();
                    }
                    if (!NOTED) { NC_DEV_WRITE(T('rate-limited-log')); NOTED = true; }
                    sleep(Math.max(400, Math.min(1800, end - Date.now() - 2500)));
                    continue;
                }
                // 403はYouTube側の一時的なフラグのことも多い。1秒置いて同じ版で1回だけ
                // 出し直す(それでも403なら検索の予備版切替に任せる)。
                if (!backed && /HTTP 403/.test(message) && end - Date.now() > 4000) {
                    backed = true;
                    sleep(1000);
                    continue;
                }
                // 一時的なネットワークの揺らぎ(タイムアウト等)も予算内で1回だけ出し直す。
                if (!retried && end - Date.now() > 3500 && /timeout|timed\s*out|socket|network|econn|reset/i.test(message)) {
                    retried = true;
                    sleep(500);
                    continue;
                }
                throw e;
            }
        }
        throw new Error(T('search-no-answer'));
    }
    function search(query, language, end) {
        var key = language + ':' + query;
        if (cache[key] && Date.now() - cache[key].time < 300000) return cache[key].hits;
        function call() {
            return json(MUSIC, { context: { client: { clientName: 'WEB_REMIX', clientVersion: CLIENT_VERSIONS[CLIENT], hl: language, gl: REGION[language] || 'US' } },
                query: query, params: 'EgWKAQIIAWoKEAkQChAFEAMQBA%3D%3D' }, { Origin: 'https://music.youtube.com' }, end);
        }
        var result;
        try {
            result = call();
        } catch (e) {
            // 版が退役して拒否される(HTTP 400/403)ときだけ、予備の版に切り替えて1回出し直す。
            if (CLIENT + 1 < CLIENT_VERSIONS.length && /HTTP 40[03]/.test(String((e && e.message) || e))) {
                CLIENT++;
                cache = {};
                result = call();
            } else throw e;
        }
        if (result.error) throw new Error(T('search-refused'));
        var hits = parseSearch(result);
        note('search [' + query + '] / ' + language + ' -> ' + hits.length + ' official rows');
        if (!cache[key]) {
            var cachedKeys = Object.keys(cache);
            if (cachedKeys.length >= 32) {
                // Evict only the oldest search: a full wipe made the next calls all miss at once.
                var oldestKey = cachedKeys.reduce(function (a, b) { return (cache[a].time || 0) <= (cache[b].time || 0) ? a : b; });
                delete cache[oldestKey];
            }
        }
        cache[key] = { time: Date.now(), hits: hits };
        return hits;
    }
    function nonce(length) {
        var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-', value = '';
        for (var i = 0; i < length; i++) value += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
        return value;
    }
    function session(end) {
        // 1時間以内に取得したものは再利用する。落ちたら次の呼び出しで再取得する。
        if (SESSION && Date.now() - SESSION.time < 3600000) return SESSION.value;
        var client = { clientName: 'VISIONOS', clientVersion: '1.02', deviceMake: 'Apple', deviceModel: 'RealityDevice17,1',
            osName: 'visionOS', osVersion: '26.5.23O471', platform: 'MOBILE', hl: 'ja', gl: 'JP', utcOffsetMinutes: 540 };
        var headers = { 'User-Agent': AGENT, 'X-Goog-Api-Format-Version': '2' };
        var visitor = json(API + 'visitor_id?prettyPrint=false', { context: { client: client } }, headers, end);
        var value = (visitor.responseContext || {}).visitorData;
        if (typeof value !== 'string' || !value || value.length > 4096) throw new Error(T('session-failed'));
        client.visitorData = value;
        SESSION = { time: Date.now(), value: { client: client, headers: headers } };
        return SESSION.value;
    }
    // Videos made for kids are refused to VISIONOS; IOS_PRODUCER plays them with AAC URLs.
    function producerSession(end) {
        var loc='';try{loc=String(myspoti.locale||'');}catch(ignored){}
        var m=/-([A-Za-z]{2})$/.exec(loc),gl=m?m[1].toUpperCase():'IT',hl=loc.split('-')[0].toLowerCase()||'it';
        if(!/^[a-z]{2}$/.test(hl))hl='it';
        var agent='com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)';
        var client={clientName:'IOS_PRODUCER',clientVersion:'0.147.945',deviceMake:'Apple',deviceModel:'iPhone16,2',
            osName:'iPhone',osVersion:'18.3.2.22D82',platform:'MOBILE',hl:hl,gl:gl};
        return {client:client,headers:{'User-Agent':agent,'X-Goog-Api-Format-Version':'2',
            'X-YouTube-Client-Name':'92','X-YouTube-Client-Version':'0.147.945'}};
    }
    // 範囲取得。googlevideoの302転送を追跡し、転送後のURLと応答を返す(206以外ならnull)。
    function probeRange(url, range, end, userAgent) {
        for (var hop = 0; hop < 4; hop++) {
            if (end - Date.now() < 1200) return null;
            var probe = grequest({ url: url, method: 'GET', headers: { 'User-Agent': userAgent || AGENT, Range: range },
                timeout: Math.min(5000, end - Date.now() - 200) });
            if (probe.status >= 300 && probe.status < 400 && /^https:\/\//.test(probe.headers['location'] || '')) { url = probe.headers['location']; continue; }
            return probe.status === 206 ? { probe: probe, url: url } : null;
        }
        return null;
    }

    // Select verified non-DRM AUDIO renditions of exactly this video.
    // Opus and AAC are returned together so the host opens the alternate
    // after an IO failure, with no second Kotlin resolver.
    function episodeIdentity(video, track) {
        var wanted=normalized(track.title||''),actual=normalized(video.title||'');
        if(!wanted||!actual)return false;
        var terms=wanted.split(/\s+/).filter(function(w) {
            return w.length>=3 && !/^(podcast|episodio|episode|ep|stagione|season|official|video)$/.test(w);
        });
        if(!terms.length)return wanted===actual;
        var hits=terms.filter(function(w) {
            return (' '+actual+' ').indexOf(' '+w+' ')>=0;
        }).length;
        return hits>=Math.max(1,Math.ceil(terms.length*0.7));
    }
    // Metadata-only choice: Opus at 96-128 or AAC at 128-160 kbps when available.
    // The existing URL probes still verify the selected rendition; never transcode.
    function rankAudioRenditions(formats,type,intelligentSaving) {
        var options=formats.filter(function(f){return f.format===type;});
        if(!intelligentSaving)return options.sort(function(a,b){return b.bitrate-a.bitrate;});
        var min=type==='opus'?96000:128000,max=type==='opus'?128000:160000;
        function tier(s){
            var bitrate=Number(s.bitrate);
            if(!isFinite(bitrate)||bitrate<=0)return 4;
            if(bitrate>=min&&bitrate<=max)return 0;
            if(bitrate>max&&bitrate<=192000)return 1;
            if(bitrate>192000)return 2;
            return 3;
        }
        return options.sort(function(a,b){
            var x=tier(a),y=tier(b);
            if(x!==y)return x-y;
            return x===0?b.bitrate-a.bitrate:a.bitrate-b.bitrate;
        });
    }
    // Two already-verified alternatives can differ in efficiency. Do not
    // blindly prefer Opus 64 over a valid AAC 128 just because Opus was
    // checked first; this ordering never triggers a new network request.
    function rankVerifiedAudio(verified, intelligentSaving) {
        if(!intelligentSaving)return verified;
        function tier(f) {
            var kbps=Number(f.nominalBitrate||0)/1000,opus=f.format==='opus';
            if(opus&&kbps>=96&&kbps<=128)return 0;
            if(!opus&&kbps>=128&&kbps<=160)return 1;
            if(opus&&kbps>128&&kbps<=192)return 2;
            if(!opus&&kbps>160&&kbps<=192)return 3;
            if(opus&&kbps>192)return 4;
            if(!opus&&kbps>192)return 5;
            return 6;
        }
        return verified.sort(function(a,b){
            var ta=tier(a),tb=tier(b);
            if(ta!==tb)return ta-tb;
            return Number(a.nominalBitrate||0)-Number(b.nominalBitrate||0);
        });
    }
    // HTTP field names are case-insensitive; byte bounds and total still must agree.
    function validAudioRange(probe,first,last,size,type) {
        if(!probe||Number(probe.status)!==206)return false;
        var headers=probe.headers||{},range='',mime='';
        Object.keys(headers).forEach(function(k){
            var name=k.toLowerCase();
            if(name==='content-range')range=String(headers[k]||'');
            if(name==='content-type')mime=String(headers[k]||'').trim().toLowerCase();
        });
        var parsed=/^bytes\s+(\d+)-(\d+)\/(\d+)$/i.exec(range.trim());
        if(!parsed||Number(parsed[1])!==first||Number(parsed[2])!==last||Number(parsed[3])!==size)return false;
        // A generic or omitted tail MIME is not evidence against a validated audio head.
        if(first!==0&&(!mime||/^application\/octet-stream(?:\s*;|$)/.test(mime)))return true;
        return type==='opus'?/^audio\/webm(?:\s*;|$)/.test(mime):/^audio\/(?:mp4|x-m4a)(?:\s*;|$)/.test(mime);
    }
    // B107: autonomous video catalogue identity, independent from Tigro; clear audio validation.
    function videoIdentity(row,track,diagnostic) {
        // B107 YTV identity recovery: presentation metadata is not a recording edition.
        function fail(reason){if(diagnostic)diagnostic.reason=reason;return false;}
        if(!row||!track||!/^[A-Za-z0-9_-]{11}$/.test(String(row.id||'')))return fail('id');
        var names=artistNames(track),who=artist(row.artist),expected=Number(track.durationMs),actual=Number(row.seconds)*1000;
        if(!names.length||!who)return fail('artist-missing');
        var officialAlias=row.verified===true&&names.some(function(n){return who===n+'official'||who===n+'officialmusic'||who===n+'officialchannel';});
        var directArtist=names.indexOf(who)>=0||officialAlias;
        if(!(expected>0)||!(actual>0))return fail('duration-missing');
        var raw=normalized(row.title),wanted=normalized(track.title),delta=Math.abs(actual-expected);
        // Autonomous YTV: symmetric 15-second window; title and edition remain checked.
        var durationLimit=Math.min(15000,matchDurationLimit(expected,row.verified===true,false));
        if(diagnostic){diagnostic.deltaMs=Math.round(delta);diagnostic.artistExact=directArtist;diagnostic.thresholdMs=durationLimit;}
        if(delta>durationLimit)return fail('duration');
        if(!letters(wanted))return fail('title-missing');
        var bestTitleScore=0;
        function same(a,b){
            var ca=matchContext(a),cb=matchContext(b);
            if(!contextCompatible(ca,cb)||recordingVersions(ca.title)!==recordingVersions(cb.title))return false;
            var x=letters(stripNotes(ca.title)),y=letters(stripNotes(cb.title));
            if(!x||!y)return false;
            var sim=x===y?1:similarity(x,y);
            if(sim<1&&(!directArtist||x.length<5||y.length<5||sim<0.75))return false;
            bestTitleScore=Math.max(bestTitleScore,sim);return true;
        }
        function neutral(s){
            // Remove only presentation labels and explicit neutral remaster markers,
            // never live, cover, acoustic, remix, edit, or alternate language.
            var label='(?:(?:testo\\s*/\\s*lyrics|lyrics\\s*/\\s*testo|testo|lyrics)|official\\s+(?:(?:music|visual)\\s+)?(?:audio|video)|visual\\s+video|(?:official\\s+)?lyric(?:s)?\\s+video|(?:official\\s+)?visuali[sz]er|official\\s+lyrics?|music\\s+video|official\\s+mv|(?:video|audio)\\s+ufficiale|official\\s+(?:visual\\s+|music\\s+)?(?:video|audio)\\s+(?:hd|4k)|hd|4k|hd\\s+remaster(?:ed)?|(?:\\d{4}\\s+)?remaster(?:ed)?(?:\\s+\\d{4})?)';
            for(var j=0;j<3;j++){
                var before=s;
                s=s.replace(new RegExp('\\s*[(\\[]\\s*'+label+'\\s*[)\\]]\\s*$','i'),'')
                    .replace(new RegExp('(?:\\s+[-–—|:]\\s*|\\s+)'+label+'\\s*$','i'),'').trim();
                if(before===s)break;
            }
            return s;
        }
        // A trailer/teaser/reaction is not the requested recording, even at
        // exactly the same length. Restrict the rule to presentation markers
        // so a genuine song named "Trailer" is not categorically excluded.
        function auxiliary(s){
            return /(?:^|[(\[]\s*|\s+[-–—|:]\s*|\s+)(?:(?:official|album|music|video)\s+)?(?:trailer|teaser|making[\s-]+of|reaction|behind[\s-]+the[\s-]+scenes)(?:\s+(?:video|clip|official))?\s*[)\]]?\s*$/i.test(neutral(s));
        }
        if(auxiliary(raw)&&!auxiliary(wanted))return fail('non-music-presentation');
        function credit(s){return names.indexOf(artist(s))>=0;}
        // YouTube's uploader is a channel, not necessarily the recording artist.
        // Permit a verified publisher with an explicit, exact artist credit in the
        // title; never infer the artist from the search query or title alone.
        var cleanCredit=neutral(raw),creditedTitle=[];
        [raw,cleanCredit].forEach(function(s){
            var front=/^(.+?)\s*[-–—|:]\s*(.+)$/.exec(s);
            var back=/^(.+)\s*[-–—|:]\s*(.+)$/.exec(s);
            if(front&&credit(front[1]))creditedTitle.push(front[2]);
            if(back&&credit(back[2]))creditedTitle.push(back[1]);
        });
        var publisherCredit=names.length===1&&row.verified===true&&
            /(?:\brecords\b|\brecordings\b|\bmusic\b|\bentertainment\b|\blabel\b|\bvevo\b)/i.test(String(row.artist||''))&&
            creditedTitle.some(function(s){return same(s,wanted)||same(neutral(s),neutral(wanted));});
        // 5.2.1: a lyrics upload is a weak, last-ranked candidate, not a verified artist.
        // Require an explicit artist credit, exact normalized title, studio edition and <=1s delta.
        var lyricsCredit=names.length===1&&row.verified!==true&&delta<=1000&&
            /[(\[]\s*(?:testo\s*\/\s*lyrics|lyrics\s*\/\s*testo|testo|lyrics|lyrics?\s+video)\s*[)\]]\s*$/i.test(raw)&&
            !recordingVersions(wanted)&&creditedTitle.some(function(s){
                var cleanTitle=neutral(s);
                return letters(cleanTitle)===letters(wanted)&&same(cleanTitle,wanted);
            });
        if(!directArtist&&!publisherCredit&&!lyricsCredit)return fail('artist');
        // Exact titles always outrank fuzzy titles; duration and channel evidence break ties.
        var options=[raw],split=/^(.+?)\s*[-–—|:]\s*(.+)$/.exec(raw);
        if(split&&credit(split[1]))options.push(split[2]);
        if(split&&credit(split[2]))options.push(split[1]);
        // Handle a title with multiple dashes: only the exact terminal artist
        // credit can be removed, not an edition segment.
        var last=/^(.+)\s*[-–—|:]\s*(.+)$/.exec(raw);
        if(last&&credit(last[2]))options.push(last[1]);
        options=options.concat(creditedTitle);
        var clean=neutral(raw);
        if(clean!==raw){options.push(clean);var trailing=/^(.+)\s*[-–—|:]\s*(.+)$/.exec(clean);if(trailing&&credit(trailing[2]))options.push(trailing[1]);}
        // Missing secondary credits are not a conflicting credit. Only an
        // exact primary-artist official/Topic upload with <=1s drift may use
        // the missing-credit rescue; never fuzzy title or alternate edition.
        var missingCollaboration=false;
        if(names.length>1){
            var evidence=[who],conflict=false;
            function addCredits(v){
                String(v||'').split(/\s+(?:&|and|feat\.?|ft\.?)\s+|,|、/i).forEach(function(n){
                    var name=artist(n);if(!name)return;
                    if(names.indexOf(name)<0)conflict=true;
                    else if(evidence.indexOf(name)<0)evidence.push(name);
                });
            }
            [String(row.artist||''),frontCredit(raw),frontCredit(clean)].forEach(addCredits);
            function featureSuffix(v){
                var m=/\s*[(\[]\s*(?:feat\.?|ft\.?|featuring)\s+([^()\[\]]+)\s*[)\]]\s*$/i.exec(v);
                return m?{title:v.slice(0,m.index).trim(),credits:m[1]}:{title:v,credits:''};
            }
            var candidateCredit=featureSuffix(clean);
            if(candidateCredit.credits)addCredits(candidateCredit.credits);
            if(conflict)return fail('collaboration');
            if(!names.every(function(n){return evidence.indexOf(n)>=0;})){
                var primary=artist(track.artist),topic=/\s*-\s*topic$/i.test(String(row.artist||''));
                if(!primary||who!==primary||!(row.verified===true||topic)||delta>1000)return fail('collaboration');
                var wantedCredit=featureSuffix(wanted);
                var validWanted=!wantedCredit.credits||wantedCredit.credits.split(/\s+(?:&|and)\s+|,|、/i).every(function(n){return names.indexOf(artist(n))>=0;});
                if(!validWanted)return fail('collaboration');
                var exact=options.some(function(v){
                    var candidate=featureSuffix(neutral(v));
                    return letters(candidate.title)===letters(wantedCredit.title)&&
                        recordingVersions(candidate.title)===recordingVersions(wantedCredit.title)&&
                        same(candidate.title,wantedCredit.title);
                });
                if(!exact)return fail('collaboration');
                missingCollaboration=true;
            }
        }
        function frontCredit(v){var m=/^(.+?)\s*[-–—|:]\s*(.+)$/.exec(v);return m&&credit(m[1])?m[1]:'';}
        var admitted=false;
        bestTitleScore=0;
        for(var i=0;i<options.length;i++){
            if(same(options[i],wanted))admitted=true;
            if(same(neutral(options[i]),neutral(wanted)))admitted=true;
        }
        if(missingCollaboration){admitted=true;bestTitleScore=1;}
        if(!admitted)return fail('title-edition');
        if(diagnostic){diagnostic.score=bestTitleScore;diagnostic.rank=Math.round(bestTitleScore*100000)+(directArtist?100:0)+(row.verified===true?10:0)-(lyricsCredit&&!directArtist?1000:0)-(missingCollaboration?500:0)-delta/15000;}
        return true;
    }
    function resolveVideo(track,budgetMs,smart,diagnostics) {
        function trace(message){try{myspoti.log('[YT-VIDEO] '+message);}catch(ignored){}}
        if(!track||track.ahead===true||track._nalivyLowCost===true||track._nalivyYtmExactOnly===true||
           /^ytmusic:episode:/.test(String(track.uri||''))||budgetMs<4400||
           !myspoti.features||myspoti.features.indexOf('sources.video.metadata')<0||
           !myspoti.sources||typeof myspoti.sources.videoMetadata!=='function'){trace('stage=admission result=skipped');return null;}
        var end=Date.now()+Math.min(20000,budgetMs),query=(String(track.artist||'')+' '+String(track.title||'')).trim();
        if(!query||query.length>240||!artistNames(track).length||!(Number(track.durationMs)>0)){trace('stage=admission result=unsupported-metadata');return null;}
        var phase='metadata',accepted=0,duplicates=0,rejected=0,attempted=0,nativeAttempts=0;
        var tried=track._nalivyYtmTriedIds||[],sessionInfo=null,reasons={},scanned={},alternateUsed=false;
        var queue=[],nativeAvailable=myspoti.features.indexOf('sources.video.audio')>=0,streamQueue=[],nearest=[],detailSeen={};
        function shortText(value,max){return String(value||'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/https?:\/\/\S+/gi,'[url]').slice(0,max);}
        function collect(rows){
            if(!Array.isArray(rows))return;
            rows.slice(0,12).forEach(function(row){
                var diag={};
                if(!videoIdentity(row,track,diag)){rejected++;reasons[diag.reason]=(reasons[diag.reason]||0)+1;
                    if(typeof diag.deltaMs==='number'&&isFinite(diag.deltaMs)){
                        if(!detailSeen[row.id]){
                            detailSeen[row.id]=true;
                            nearest.push({title:shortText(row.title,100),channel:shortText(row.artist,80),duration_ms:Number(row.seconds)*1000,reason:diag.reason,delta_ms:diag.deltaMs,threshold_ms:diag.thresholdMs,artist_exact:diag.artistExact===true,verified:row.verified===true});
                            // Diagnostics only: retain direct artist evidence before duration proximity.
                            nearest.sort(function(a,b){return Number(b.artist_exact)-Number(a.artist_exact)||a.delta_ms-b.delta_ms;});if(nearest.length>3)nearest.pop();
                        }
                    }return;}
                if(scanned[row.id]){duplicates++;return;}
                scanned[row.id]=true;accepted++;
                if(tried.indexOf(row.id)>=0||row.id===track._nalivyFailedYtmId){duplicates++;return;}
                queue.push({row:row,rank:diag.rank||0,topic:/\s*-\s*topic$/i.test(String(row.artist||''))&&diag.artistExact===true?1:0,delta:Math.abs(Number(row.seconds)*1000-Number(track.durationMs))});
            });
            queue.sort(function(a,b){return b.rank-a.rank||b.topic-a.topic||a.delta-b.delta;});
        }
        function alternate(){
            if(alternateUsed||end-Date.now()<5200)return false;
            alternateUsed=true;
            var alt=(String(track.title||'')+' '+String(track.artist||'')+' official audio').trim();
            if(alt===query||alt.length>240)return false;
            try{
                var more=myspoti.sources.videoMetadata(alt,Math.min(1000,end-Date.now()-4400));
                if(Array.isArray(more)){trace('stage=metadata result=alternate candidates='+more.slice(0,12).length);collect(more);}
            }catch(ignored){trace('stage=metadata result=alternate-inconclusive');}
            return queue.length>0;
        }
        function native(row,attemptEnd){
            nativeAttempts++;attempted++;phase='newpipe';
            var audio=null;
            try{audio=resolveNewPipeAudio(row,track,attemptEnd,smart);}catch(ignored){}
            trace('stage=newpipe result='+(audio?'descriptor codec='+audio.codec:'unconfirmed'));
            return audio;
        }
        try{
            var rows=myspoti.sources.videoMetadata(query,Math.min(1800,end-Date.now()-2800));
            if(!Array.isArray(rows)){trace('stage=metadata result=inconclusive');rows=[];}
            trace('stage=metadata result='+(rows.length?'response':'empty')+' candidates='+Math.min(12,rows.length));
            collect(rows);
            if(!queue.length)alternate();
            while(end-Date.now()>2500){
                if(!queue.length&&attempted)alternate();
                if(!queue.length&&!streamQueue.length)break;
                var row=queue.length?queue.shift().row:streamQueue.shift();
                if(nativeAvailable&&nativeAttempts<2&&end-Date.now()>=4100){
                    var nativeEnd=end;
                    // When another candidate is ready, leave room for a second
                    // native attempt rather than consuming the entire window.
                    if(queue.length&&nativeAttempts===0&&end-Date.now()>=9000)
                        nativeEnd=Math.min(end,Date.now()+Math.min(8500,Math.max(4500,end-Date.now()-4500)));
                    var nativeAudio=native(row,nativeEnd);
                    if(nativeAudio)return nativeAudio;
                    if(end-Date.now()>=4100&&nativeAttempts<2&&(queue.length||alternate())){streamQueue.push(row);continue;}
                }
                if(end-Date.now()<=2500)break;
                try{
                    phase='session';
                    if(!sessionInfo)sessionInfo=session(end);
                    phase='stream';attempted++;
                    var file=fileFor(row,track,end,sessionInfo,false,smart,true);
                    var audio=toAudio(file,track);
                    if(!audio){trace('stage=stream result=unconfirmed');continue;}
                    function label(a){a.source='YouTube · '+(a.codec==='opus'?'Opus':'AAC')+' · Nalivy';}
                    label(audio);(audio._nalivyAlternates||[]).forEach(label);
                    trace('stage=stream result=descriptor codec='+audio.codec);
                    return audio;
                }catch(ignored){trace('stage='+phase+' result=inconclusive');}
            }
            trace('stage=selection result='+(end-Date.now()<=2500?'budget':attempted?'stream-unconfirmed':accepted?'duplicate':'identity-rejected')+
                ' accepted='+accepted+' rejected='+rejected+' duplicates='+duplicates+' attempted='+attempted+' reasons='+JSON.stringify(reasons)+' expected_ms='+Number(track.durationMs));
            if(nearest.length)trace('stage=match-detail '+JSON.stringify({requested:{title:shortText(track.title,100),artist:shortText(track.artist,80),duration_ms:Number(track.durationMs)},nearest:nearest}));
            if(diagnostics)diagnostics.reason=end-Date.now()<=2500?'TIME_BUDGET':attempted?'YTV_STREAM_UNCONFIRMED':accepted?'YTV_DUPLICATE':rejected?'YTV_IDENTITY_REJECTED':'YTV_NO_RESULTS';
        }catch(ignored){trace('stage='+phase+' result=inconclusive');}
        return null;
    }
    // The native component exposes candidates only; Aura admits and ranks them.
    function newPipeMediaUrl(url) {
        return /^https:\/\/[a-z0-9.-]+\.googlevideo\.com\/videoplayback\?/i.test(String(url||'')) &&
            String(url).length<=8192 && !/[\s\\]/.test(String(url));
    }
    // Request-local diagnostics; never log signed URLs or exception text.
    function exactVideoFailure(diag,reason,retryable){
        if(!diag||diag.blockRetry)return;
        diag.reason=reason;diag.retryable=retryable===true;
        if(!retryable)diag.blockRetry=true;
    }
    function newPipeRange(url,range,end,diagnostic) {
        // Do not follow a redirect outside the original clear media CDN.
        for(var hop=0;hop<3&&end-Date.now()>=1200;hop++){
            if(!newPipeMediaUrl(url)){exactVideoFailure(diagnostic,'invalid-media-url',false);return null;}
            var probe=grequest({url:url,method:'GET',headers:{'User-Agent':AGENT,Range:range},
                timeout:Math.min(2200,end-Date.now()-200)});
            if(!probe){exactVideoFailure(diagnostic,'range-no-response',true);return null;}
            if(probe.status===206)return {probe:probe,url:url};
            if(probe.status<300||probe.status>=400){
                var code=Number(probe.status)||0;
                exactVideoFailure(diagnostic,'range-http-'+code,code===0||code===408||code===500||code===502||code===503||code===504);
                return null;
            }
            var headers=probe.headers||{},location='';
            Object.keys(headers).forEach(function(k){if(k.toLowerCase()==='location')location=String(headers[k]);});
            url=location;
        }
        return null;
    }
    function newPipeExactIdentity(row,track) {
        var id=/^(?:ytmusic:(track|episode)|youtube:(video)):([A-Za-z0-9_-]{11})$/.exec(String(track&&track.uri||''));
        if(id)id=[id[0],id[1]||id[2],id[3]];
        if(!id||!row||row.id!==id[2]||!(Number(row.seconds)>0))return false;
        var expected=Number(track.durationMs)||0,actual=Number(row.seconds)*1000;
        return !expected||Math.abs(actual-expected)<=(id[1]==='episode'?Math.max(30000,expected*0.025):3000);
    }
    function resolveNewPipeAudio(row,track,end,smart,exactId,diagnostic) {
        if(!myspoti.features||myspoti.features.indexOf('sources.video.audio')<0||
           !myspoti.sources||typeof myspoti.sources.videoAudio!=='function'||
           !track||track.ahead===true||track._nalivyLowCost===true||
           (exactId?(!/^(?:ytmusic:(?:track|episode)|youtube:video):[A-Za-z0-9_-]{11}$/.test(String(track.uri||''))||
             String(track.uri).split(':')[2]!==row.id):!videoIdentity(row,track))||end-Date.now()<4100){exactVideoFailure(diagnostic,'admission-or-budget',false);return null;}
        try{
            var rows=myspoti.sources.videoAudio(row.id,Math.min(3500,end-Date.now()-2700));
            if(!Array.isArray(rows)||!rows.length){exactVideoFailure(diagnostic,'native-unconfirmed',true);return null;}
            var candidates=rows.slice(0,6).filter(function(c){
                return c.id===row.id&&(exactId?newPipeExactIdentity(c,track):videoIdentity(c,track))&&/^(opus|m4a)$/.test(c.format)&&newPipeMediaUrl(c.url);
            }).map(function(c){return {format:c.format,url:c.url,nominalBitrate:Number(c.nominalBitrate)||0,durationMs:Number(c.seconds)*1000};});
            if(!candidates.length){exactVideoFailure(diagnostic,'identity-or-format-rejected',false);return null;}
            rankVerifiedAudio(candidates,!!smart);
            for(var i=0;i<candidates.length&&end-Date.now()>2400;i++){
                var c=candidates[i],h=newPipeRange(c.url,'bytes=0-511',end-1400,diagnostic);
                if(!h)continue;
                var headers=h.probe.headers||{},range='';
                Object.keys(headers).forEach(function(k){if(k.toLowerCase()==='content-range')range=String(headers[k]);});
                var parsed=/^bytes\s+0-511\/(\d+)$/i.exec(range.trim()),size=parsed?Number(parsed[1]):0;
                if(size<10000||size>=MAX_SIZE||!validAudioRange(h.probe,0,511,size,c.format)){exactVideoFailure(diagnostic,'head-validation-rejected',false);continue;}
                var tail=newPipeRange(h.url,'bytes='+(size-512)+'-'+(size-1),end,diagnostic);
                if(!tail)continue;
                if(Date.now()>=end||!validAudioRange(tail.probe,size-512,size-1,size,c.format)){exactVideoFailure(diagnostic,'tail-validation-or-budget',false);continue;}
                var audio=toAudio({url:tail.url,format:c.format,headers:{'User-Agent':AGENT},
                    nominalBitrate:c.nominalBitrate,ytmVideoId:row.id,durationMs:c.durationMs},track);
                if(audio){audio.source='YouTube · '+(audio.codec==='opus'?'Opus':'AAC')+' · NewPipe';return audio;}
            }
        }catch(e){
            if(diagnostic){
                var kind=String(e&&e.name||'')+' '+String(e&&e.message||'').slice(0,160);
                var permanent=/cancel|interrupt|budget|denied|forbidden|unauthori[sz]ed|rate.limit|\b(?:401|403|429|451)\b/i.test(kind);
                exactVideoFailure(diagnostic,permanent?'cancelled-or-restricted':'transport-exception',!permanent);
            }
        }
        if(diagnostic&&!diagnostic.reason)exactVideoFailure(diagnostic,'range-or-budget-unconfirmed',false);
        return null;
    }
    function fileFor(hit, track, end, currentSession, exactCatalogId, intelligentSaving, videoRecovery, fastOnly, diag) {
        function fail(reason){if(diag)diag.reason=reason;return null;}
        // Request-local ID evidence avoids retrying the same video across catalogues.
        var triedIds=track._nalivyYtmTriedIds||(track._nalivyYtmTriedIds=[]);
        if(triedIds.length<24&&triedIds.indexOf(hit.id)<0)triedIds.push(hit.id);
        var cpn=nonce(16);
        function playerCall(s){return json(API+'player?prettyPrint=false&id='+hit.id+'&t='+nonce(12),
            {context:{client:s.client},videoId:hit.id,cpn:cpn,
            contentCheckOk:true,racyCheckOk:true},s.headers,end);}
        var used=currentSession,result=playerCall(used);
        var state=result.playabilityStatus||{},details=result.videoDetails||{};
        // VISIONOS refuses videos made for kids as UNPLAYABLE (no formats). The
        // IOS_PRODUCER client serves them with plain AAC URLs and no PO token.
        if(state.status==='UNPLAYABLE'&&used.client&&used.client.clientName==='VISIONOS'&&end-Date.now()>1500){
            try{
                var producer=producerSession(),second=playerCall(producer);
                var s2=second.playabilityStatus||{};
                if(s2.status==='OK'){used=producer;result=second;state=s2;details=second.videoDetails||{};}
            }catch(ignoredProducer){}
        }
        if(state.status!=='OK')return fail('player-'+(/^[A-Z_]{1,24}$/.test(String(state.status||''))?String(state.status):'unknown'));
        if(details.videoId!==hit.id)return fail('video-id');
        if(details.isLiveContent)return fail('live');
        if(!(Number(details.lengthSeconds)>0))return fail('length');
        if(videoRecovery===true&&!videoIdentity({id:details.videoId,title:details.title,
            artist:details.author,seconds:details.lengthSeconds,verified:hit.verified===true},track))return null;
        var podcast=/^ytmusic:episode:/.test(String(track.uri||''));
        if(podcast){
            // A verified YTM video ID is stronger than a localized/edited title.
            // The player response's videoDetails.videoId must equal the requested
            // ID (enforced above). Search-matched podcast candidates still need
            // the title guard; real episode URLs must never be fuzzy-replaced.
            if(!exactCatalogId && !episodeIdentity(details,track))return fail('podcast-identity');
            if(Number(track.durationMs)>0&&
                Math.abs(Number(details.lengthSeconds)*1000-Number(track.durationMs))>
                    Math.max(30000,Number(track.durationMs)*0.025))return fail('podcast-length');
        } else if(!exactCatalogId && !videoRecovery && !sameLength(Number(details.lengthSeconds),track))return fail('track-length');
        var formats=((result.streamingData||{}).adaptiveFormats||[]).map(function(s){
            var mime=String(s.mimeType||'');
            var fmt=/^audio\/webm\s*;.*opus/i.test(mime)?'opus':
                /^audio\/mp4\s*;.*mp4a\./i.test(mime)?'m4a':null;
            if(!fmt||(s.drmFamilies&&s.drmFamilies.length)||s.signatureCipher||s.cipher||
                !/^https:\/\/[^/?#@\\]+\.googlevideo\.com\/videoplayback\?/i.test(s.url||'')||
                Number(s.contentLength)<10000||Number(s.contentLength)>=MAX_SIZE||
                (s.audioTrack&&s.audioTrack.audioIsDefault===false))return null;
            return {format:fmt,url:s.url,size:Number(s.contentLength),
                bitrate:Number(s.averageBitrate||s.bitrate||0)};
        }).filter(Boolean);
        if(!formats.length)return fail('no-format');
        var verified=[],saving=!!intelligentSaving && !podcast;
        var groups=['opus','m4a'].map(function(type){return rankAudioRenditions(formats,type,saving);}).filter(function(group){return group.length;});
        // Exact-video fallback validates one codec family only (head + tail): half the
        // range requests, so the answer fits the lossy lane slice on a slow link.
        if(fastOnly===true&&groups.length>1)groups=groups.slice(0,1);
        // Rank the first available rendition of each codec before spending HTTP time.
        // Keep both codec families eligible and retain verified alternatives.
        if(saving)groups.sort(function(a,b){
            var aa={format:a[0].format,nominalBitrate:a[0].bitrate},bb={format:b[0].format,nominalBitrate:b[0].bitrate};
            return rankVerifiedAudio([aa,bb],true)[0]===aa?-1:1;
        });
        var checked={};
        for(var round=0;round<Math.max.apply(Math,[0].concat(groups.map(function(g){return g.length;})));round++){
            for(var gi=0;gi<groups.length;gi++){
                var options=groups[gi],type=options[0].format,s=options[round];
                if(!s||checked[type]||end-Date.now()<=2000)continue;
                // Preserve a genuine second-codec opportunity when the first probe stalls.
                var other=groups.some(function(g){return g[0].format!==type&&!checked[g[0].format]&&g.length>round;});
                var probeEnd=other&&end-Date.now()>=4600?Math.min(end,Date.now()+Math.max(2200,Math.floor((end-Date.now())/2))):end;
                var url=s.url+'&cpn='+encodeURIComponent(cpn);
                try {
                    var mediaAgent=(used.headers&&used.headers['User-Agent'])||AGENT;
                    var h=probeRange(url,'bytes=0-511',probeEnd,mediaAgent);
                    if(!h||!validAudioRange(h.probe,0,511,s.size,type))continue;
                    // Head alone does not prove seekability; keep the end-range check.
                    var t=probeRange(h.url,'bytes='+(s.size-512)+'-'+(s.size-1),probeEnd,mediaAgent);
                    if(!t||!validAudioRange(t.probe,s.size-512,s.size-1,s.size,type))continue;
                    verified.push({url:h.url,format:type,headers:{'User-Agent':mediaAgent},
                        sizeHint:s.size,durationMs:Number(details.lengthSeconds)*1000,
                        nominalBitrate:Number(s.bitrate)||0});
                    checked[type]=true;
                }catch(err){NC_DEV_WRITE('[YTM audio] range verification failed');}
            }
            if(verified.length&&end-Date.now()<=2000)break;
        }
        if(!verified.length)return fail('probe');
        rankVerifiedAudio(verified,!!intelligentSaving && !podcast);
        var best=verified[0];
        verified.forEach(function(f){f.ytmVideoId=hit.id;});
        if(verified.length>1)best._nalivyAlternates=verified.slice(1,2);
        return best;
    }
    function resolveTrack(track, budgetMs, intelligentSaving) {
        if (!track || !track.title || !artistNames(track).length || !(track.durationMs > 0)) return [];
        WAITED = 0; NOTED = false;
        var end = Date.now() + (budgetMs || 8000), list = queries(track), tried = {}, currentSession = null;
        if(track._nalivyRefresh===true&&/^[A-Za-z0-9_-]{11}$/.test(String(track._nalivyFailedYtmId||'')))tried[track._nalivyFailedYtmId]=true;
        // 予算を使い切って全候補を見切れていない(見つからないと誤登録しないための目印)。
        var outOfTime = false;
        // アルバム突き合わせ(ランキングに乗らない公式曲のための第2の網)。公式アルバムの
        // 収録行から、題名・長さ・アルバム名で探す。アーティストは別名を緩和する(上の語の共有)。
        function tryAlbum() {
            var wantAlbum = albumName(track.album);
            if (!wantAlbum || wantAlbum.length < 4) return null;
            var main = String(track.artist || '').split(',')[0].replace(CREDITS, '').trim();
            var seenAlbum = {}, rank = [];
            [track.album + ' ' + main, track.album].forEach(function (query) {
                if (outOfTime || end - Date.now() < 4500) return;
                var langs = languages(track);
                for (var l = 0; l < langs.length && end - Date.now() > 4500; l++) {
                    try {
                        search(query, langs[l], end).forEach(function (hit) {
                            if (!hit.albumId || seenAlbum[hit.albumId]) return;
                            var gotAlbum = albumName(hit.album), s = similarity(gotAlbum, wantAlbum);
                            if (wantAlbum.length >= 4 && (gotAlbum.indexOf(wantAlbum) >= 0 || wantAlbum.indexOf(gotAlbum) >= 0)) s = Math.max(s, 0.9);
                            if (s >= 0.8) { seenAlbum[hit.albumId] = true; rank.push({ id: hit.albumId, s: s, album: hit.album }); }
                            // ストアと公式で載っているアルバムが違うことがある(ストアはシングル、公式は
                            // アルバム収録)。題名と長さが一致してアーティスト照合が文字種の壁で不可能な
                            // 行は、その行のアルバム自身を開いて確かめる(2枠の後順)。
                            var tw = title(track.title), gw = title(hit.title);
                            if (tw && gw && (gw === tw || (tw.length >= 2 && gw.indexOf(tw) >= 0)) && sameLength(hit.seconds, track)
                                && crossScript((track.artist || '') + (track.artists || []).join(' '), (hit.artists || []).join(' '))) {
                                seenAlbum[hit.albumId] = true;
                                rank.push({ id: hit.albumId, s: 0.8, album: hit.album });
                            }
                        });
                    } catch (e) {
                        if (e.rateLimited || e.message === BUDGET) throw e;
                        NC_DEV_WRITE(TF('hook-failed', scrub(e.message || e)));
                    }
                }
            });
            rank.sort(function (a, b) { return b.s - a.s; });
            for (var a = 0; a < rank.length && a < 2 && end - Date.now() > 3000; a++) {
                var rows = parseAlbum(json(BROWSE_URL, { context: { client: { clientName: 'WEB_REMIX', clientVersion: CLIENT_VERSIONS[CLIENT], hl: 'en', gl: 'US' } }, browseId: rank[a].id }, { Origin: 'https://music.youtube.com' }, end), rank[a].album);
                for (var h = 0; h < rows.length && end - Date.now() > 2000; h++) {
                    var hit = rows[h];
                    if (tried[hit.id]) continue;
                    if (score(hit, track, true) === null) continue;
                    tried[hit.id] = true;
                    if (!currentSession) currentSession = session(end);
                    var file = fileFor(hit, track, end, currentSession, false, intelligentSaving);
                    if (file) return file;
                }
            }
            return null;
        }
        // ランキングは同一リクエストでも揺れる。1巡目の後、アルバムの網と2巡目を予算が許す限り回す。
        try {
            for (var pass = 0; pass < 2; pass++) {
                if (pass === 1) {
                    if (track.album && end - Date.now() > 5000) {
                        var albumFile = tryAlbum();
                        if (albumFile) return [albumFile];
                    }
                    cache = {};
                    NC_DEV_WRITE(T('research'));
                    currentSession = null;
                }
                for (var q = 0; q < list.length && end - Date.now() > 2000; q++) {
                    // 言語ごとに順位が入れ替わるため、同一クエリを曲の表記言語→英語の順で回す。
                    var langs = languages(track);
                    for (var l = 0; l < langs.length && end - Date.now() > 2000; l++) {
                        try {
                            var hits = search(list[q], langs[l], end-2200).map(function (hit) { return { hit: hit, score: score(hit, track) }; })
                                .filter(function (x) { return x.score !== null; }).sort(function (a, b) { return b.score - a.score; });
                            for (var h = 0; h < hits.length && end - Date.now() > 2000; h++) {
                                var hit = hits[h].hit;
                                if (tried[hit.id]) continue;
                                tried[hit.id] = true;
                                if (!currentSession) currentSession = session(end);
                                var file = fileFor(hit, track, end, currentSession, false, intelligentSaving);
                                if (file) return [file];
                            }
                        } catch (e) {
                            NC_DEV_WRITE(TF('hook-failed', scrub(e.message || e)));
                            if (e.rateLimited) throw e;
                            if (e.message === BUDGET) { outOfTime = true; pass = 2; l = langs.length; q = list.length; }
                        }
                    }
                }
            }
        } catch (e) {
            // レート制限中: results対応の本体にはoutcomeで答える(旧本体では投げる)。
            if (e.rateLimited && hasResults()) return rateLimited();
            // 予算切れ(アルバム経路の途中を含む)も「見つからない」ではなく「後で再試行」へ。
            if (e.message === BUDGET) { outOfTime = true; } else { throw e; }
        }
        // 台帳が満ちたまま答えを返すときも「レート制限中」を返す(見つからない誤登録を防ぐ)。
        if (balance() <= 0) {
            if (hasResults()) return rateLimited();
            throw new Error(T('rate-limited-throw'));
        }
        // 予算を使い切って検索を終えられなかった曲も、見つからないとは書かない。
        if ((outOfTime || end-Date.now()<=2200) && hasResults()) return { outcome: 'network', detail: T('search-no-answer') };
        NC_DEV_WRITE(Object.keys(tried).length ? T('candidates-not-fetched') : T('not-found'));
        return [];

    }

    // A verified CDN expiry is distinct from our conservative unknown-expiry TTL.
    // Preserve a 60s safety margin and cap in-memory reuse to 60s.
    function mediaCacheTtl(url,now) {
        var query=String(url||'').split('?')[1]||'', expires=[], parts=query.split('&');
        for(var i=0;i<parts.length;i++){
            var m=/^(?:expire|expires|expiration|exp)=([0-9]{10}|[0-9]{13})$/i.exec(parts[i]);
            if(m)expires.push(Number(m[1])*(m[1].length===10?1000:1));
        }
        return expires.length?Math.min(60000,Math.max(0,Math.min.apply(null,expires)-now-60000)):3000;
    }

    function toAudio(file,track) {
        if(!file||(file.format!=='opus'&&file.format!=='m4a')||
            !/^https:\/\/[^\s]+\.googlevideo\.com\//i.test(String(file.url||'')))return null;
        var opus=file.format==='opus';
        var out={url:file.url,headers:file.headers||{},
            mimeType:opus?'audio/webm':'audio/mp4',
            codec:opus?'opus':'aac',
            bitrateKbps:Math.round(Number(file.nominalBitrate||0)/1000),bitrateVerified:false,
            source:'YouTube Music · '+(opus?'Opus':'AAC')+
                (file.nominalBitrate>0?' · '+Math.round(file.nominalBitrate/1000)+' kbps nominali':'')+' · Nalivy',
            expiresInMs:mediaCacheTtl(file.url,Date.now()),durationMs:Number(track.durationMs)||Number(file.durationMs)||undefined};
        if(/^[-_A-Za-z0-9]{11}$/.test(String(file.ytmVideoId||'')))out._nalivyYtmVideoId=file.ytmVideoId;
        var others=(file._nalivyAlternates||[]).map(function(f){return toAudio(f,track);}).filter(Boolean);
        if(others.length)out._nalivyAlternates=others.slice(0,2);
        return out;
    }
    // BEGIN SIMPLY RESCUE: official alternate recordings only, after exact playback fails.
    function alternativeEdition(hit,track) {
        if(!hit||!track||!Array.isArray(hit.artists)||recordingVersions(track.title)||
           /\b(?:single version|radio version)\b/i.test(track.title||''))return null;
        var raw=normalized(hit.title), marker=/\s*(?:[([]\s*(live(?:\s+(?:version|at\s+[^)\]]+|from\s+[^)\]]+))?|remix|acoustic(?:\s+version)?)\s*[)\]]|[-–—]\s*(live(?:\s+version)?|remix|acoustic(?:\s+version)?))\s*$/i.exec(raw);
        if(!marker)return null;
        var version=String(marker[1]||marker[2]).toLowerCase().split(/\s+/)[0];
        if(recordingVersions(raw)!==version)return null;
        var base=title(raw.slice(0,marker.index)), want=title(track.title);
        if(!base||base!==want)return null;
        var requested=artistNames(track), credits=hit.artists.map(artist).filter(Boolean);
        if(!requested.length||!credits.length||!requested.every(function(n){return credits.indexOf(n)>=0;})||!credits.every(function(n){return requested.indexOf(n)>=0;}))return null;
        var length=Number(hit.seconds)*1000, expected=Number(track.durationMs);
        if(!expected||!isFinite(length)||length<Math.max(60000,expected*0.65)||length>expected*1.5)return null;
        return {kind:version,distance:Math.abs(length-expected),duration:length};
    }
    function resolveAlternative(track,budgetMs) {
        if(!track||/^ytmusic:episode:/.test(String(track.uri||''))||track.ahead===true||budgetMs<4000)return null;
        var end=Date.now()+Math.min(6500,budgetMs), query=String(track.title||'')+' '+String(track.artist||'');
        try{
            var hits=search(query,languages(track)[0]||'en',end-2600),rank=[];
            hits.slice(0,30).forEach(function(hit){if(track._nalivyRefresh===true&&hit.id===track._nalivyFailedYtmId)return;var match=alternativeEdition(hit,track);if(match)rank.push({hit:hit,match:match});});
            rank.sort(function(a,b){return a.match.distance-b.match.distance;});
            var sessionInfo=null;
            for(var i=0;i<Math.min(2,rank.length)&&end-Date.now()>2400;i++){
                var row=rank[i], surrogate={};Object.keys(track).forEach(function(k){surrogate[k]=track[k];});
                surrogate.durationMs=row.match.duration;
                if(!sessionInfo)sessionInfo=session(end);
                var file=fileFor(row.hit,surrogate,end,sessionInfo,false,true);
                if(!file)continue;
                surrogate.durationMs=Number(file.durationMs)||row.match.duration;
                var audio=toAudio(file,surrogate);
                if(!audio)continue;
                audio.source='YouTube Music · Simply Rescue: '+row.match.kind;
                audio.expiresInMs=Math.min(3000,Number(audio.expiresInMs)||0);
                (audio._nalivyAlternates||[]).forEach(function(a){a.source=audio.source;a.expiresInMs=Math.min(3000,Number(a.expiresInMs)||0);});
                return audio;
            }
        }catch(ignored){}
        return null;
    }
    // END SIMPLY RESCUE
    // BEGIN RECORDING MEMORY: bounded, profile-local IDs confirmed by playback progress.
    var pendingRecording=Object.create(null);
    function safeRecordingKey(id){return /^[A-Za-z0-9_-]{3,100}$/.test(id)&&id!=='__proto__'&&id!=='constructor'&&id!=='prototype';}
    function recordingOwner(){return String(myspoti.settings.get('b63Profile')||'default').replace(/[^a-z0-9_-]/gi,'').slice(0,40);}
    function recordingKey(track){return JSON.stringify(['matching-v5',track.id,track.title,track.artist,track.artists||[],track.album||'',Number(track.durationMs)||0,String(track.isrc||'')]);}
    function recordingStore(owner){var v=myspoti.storage.get('ytm_played_recordings_v2_'+owner);return v&&typeof v==='object'?v:{};}
    function rememberCandidate(track,out){
        if(!track||!track.id||track.ahead===true||!out||!/^YouTube Music · (?:Opus|AAC)/.test(String(out.source||''))||!/^[-_A-Za-z0-9]{11}$/.test(String(out._nalivyYtmVideoId||'')))return;
        var id=String(track.id),owner=recordingOwner();if(!safeRecordingKey(id))return;
        if(Object.keys(pendingRecording).length>=32)pendingRecording=Object.create(null);
        pendingRecording[id]={owner:owner,key:recordingKey(track),videoId:out._nalivyYtmVideoId,at:Date.now()};
    }
    function confirmPlayed(event){
        try{
            if(!event||event.type!=='progress'||event.origin!=='audio-source'||event.providerId!=='nalivy.core'||Number(event.playedMs)<10000||!event.track)return;
            var id=String(event.track.id||'');if(!safeRecordingKey(id))return;var p=pendingRecording[id];
            if(!p||p.owner!==recordingOwner()||Date.now()-p.at>120000||Number(event.timestamp)-p.at<10000||event._nalivyPlayedYtmId!==p.videoId)return;
            var rows=recordingStore(p.owner);rows[id]={key:p.key,videoId:p.videoId,at:Date.now()};
            Object.keys(rows).sort(function(a,b){return Number(rows[b].at)-Number(rows[a].at);}).slice(128).forEach(function(k){delete rows[k];});
            myspoti.storage.set('ytm_played_recordings_v2_'+p.owner,rows);delete pendingRecording[id];
            NC_DEV_WRITE('[RECORDING-MEMORY] YTM confirmed');
            return true;
        }catch(ignored){}
    }
    function resolveRemembered(track,budget,smart){
        if(!track||!track.id||track.ahead===true||/^ytmusic:/.test(String(track.uri||''))||budget<2600)return null;
        try{
            var owner=recordingOwner(),id=String(track.id);if(!safeRecordingKey(id))return null;
            var rows=recordingStore(owner),row=rows[id];
            if(!row)return null;
            if(track._nalivyRefresh!==true&&row.key===recordingKey(track)&&Date.now()-Number(row.at)<7*86400000&&/^[-_A-Za-z0-9]{11}$/.test(String(row.videoId||''))){
                try{var end=Date.now()+budget,stream=toAudio(fileFor({id:row.videoId},track,end,session(end),false,smart),track);
                    if(stream)return stream;}catch(ignoredMedia){}
            }
            delete rows[id];myspoti.storage.set('ytm_played_recordings_v2_'+owner,rows);
        }catch(ignored){}
        return null;
    }
    // END RECORDING MEMORY
    // Echo helper: one YouTube Music search for the real track length of search-feed
    // candidates (title + artist pairs). Strict title/artist match only; no audio probe.
    function lookupDurations(payload, budgetMs) {
        var out = [];
        try {
            var cands = (payload && payload.candidates) || [];
            if (!Array.isArray(cands) || !cands.length) return null;
            for (var ci = 0; ci < cands.length; ci++) out.push(0);
            var query = String(payload && payload.query || '').trim();
            if (!query || query.length > 240) return { durationsMs: out };
            var ms = Math.max(1400, Math.min(4000, Number(budgetMs) || 2200));
            var end = Date.now() + ms;
            var first = cands[0] || {};
            var meta = { title: String(first.title || query), artist: String(first.artist || '') };
            var hits = search(query, languages(meta)[0] || 'en', end) || [];
            var want = [];
            for (var k = 0; k < cands.length; k++) {
                var ct = title(String(cands[k] && cands[k].title || ''));
                var cn = artistNames({ artist: String(cands[k] && cands[k].artist || '') });
                if (!ct || !cn.length) continue;
                want.push({ i: k, title: ct, names: cn, version: recordingVersions(String(cands[k] && cands[k].title || '')) });
            }
            if (!want.length) return { durationsMs: out };
            hits.slice(0, 20).forEach(function (hit) {
                if (!hit || !(Number(hit.seconds) > 0)) return;
                var rawTitle = String(hit.title || '');
                var got = title(rawTitle);
                if (!got) return;
                var hitVer = recordingVersions(rawTitle);
                var channels = [];
                (hit.artists || []).forEach(function (a) { var c = artist(String(a)); if (c && channels.indexOf(c) < 0) channels.push(c); });
                if (!channels.length) return;
                var seconds = Number(hit.seconds);
                want.forEach(function (w) {
                    if (out[w.i] > 0 || hitVer !== w.version) return;
                    var ts = similarity(got, w.title);
                    if (w.title.length >= 3 && got.indexOf(w.title) >= 0) ts = Math.max(ts, 0.9);
                    if (ts < 0.85) return;
                    var okArtist = false;
                    channels.forEach(function (c) {
                        if (okArtist) return;
                        w.names.forEach(function (n) {
                            if (c === n) { okArtist = true; return; }
                            if (n.length >= 4 && c.indexOf(n) >= 0) okArtist = true;
                            else if (c.length >= 4 && n.indexOf(c) >= 0) okArtist = true;
                        });
                    });
                    if (okArtist) out[w.i] = Math.round(seconds * 1000);
                });
            });
        } catch (ignored) {}
        return { durationsMs: out };
    }
    return {lookup: lookupDurations, rememberCandidate:rememberCandidate,confirmPlayed:confirmPlayed,resolveRemembered:resolveRemembered,resolveAlternative: resolveAlternative, resolveVideo:resolveVideo, resolveVideoExact:function(track,budgetMs){
        var uri=String(track&&track.uri||'');
        var id=/^(?:youtube:video|ytmusic:episode):([A-Za-z0-9_-]{11})$/.exec(uri);
        if(!id||budgetMs<3000)return null;
        var end=Date.now()+Math.min(12000,budgetMs),isVideo=/^youtube:video:/.test(uri);
        var diag=isVideo?{}:null,attempts=1;
        var out=resolveNewPipeAudio({id:id[1]},track,end,false,true,diag);
        // One re-extraction of the identical ID within the original budget.
        // No new provider, permissions, worker, or identity relaxation.
        if(isVideo&&!out&&diag.retryable===true&&!diag.blockRetry&&
           track.ahead!==true&&track._nalivyLowCost!==true&&end-Date.now()>=4100){
            try{myspoti.log('[YT-VIDEO] stage=exact-retry result=start reason='+diag.reason+' remaining_ms='+Math.max(0,end-Date.now()));}catch(ignored){}
            attempts++;diag={};
            out=resolveNewPipeAudio({id:id[1]},track,end,false,true,diag);
        }
        // Fallback when the host has no native video extraction: play the same exact
        // video ID through the YouTube Music player API and googlevideo range checks
        // already used by YTM. No search, no new ID, no identity relaxation.
        if(!out&&end-Date.now()>=2500){
            var fallbackStep='session';
            try{
                var exactSession=session(end);
                fallbackStep='player';
                var fallbackDiag={};
                var exactFile=fileFor({id:id[1],name:track.title},track,end,exactSession,true,false,false,true,fallbackDiag);
                if(!exactFile){try{myspoti.log('[YT-VIDEO] stage=exact-fallback result=no-file reason='+(fallbackDiag.reason||'unknown')+' left_ms='+Math.max(0,end-Date.now()));}catch(ignored){}}
                fallbackStep='descriptor';
                var exactAudio=toAudio(exactFile,track);
                if(exactAudio){exactAudio.source='YouTube · '+(exactAudio.codec==='opus'?'Opus':'AAC')+' · Nalivy';out=exactAudio;}
                else if(exactFile){try{myspoti.log('[YT-VIDEO] stage=exact-fallback result=no-descriptor');}catch(ignored){}}
            }catch(fallbackError){
                var fallbackWhy='error';
                try{
                    var fallbackMessage=String((fallbackError&&fallbackError.message)||'');
                    if(fallbackError&&fallbackError.rateLimited)fallbackWhy='rate-limited';
                    else if(fallbackMessage===BUDGET)fallbackWhy='budget';
                    else if(/^YouTube HTTP \d+$/.test(fallbackMessage))fallbackWhy=fallbackMessage.replace('YouTube HTTP ','http-');
                    else if(fallbackMessage===T('session-failed'))fallbackWhy='session';
                }catch(ignored){}
                try{myspoti.log('[YT-VIDEO] stage=exact-fallback result=failed step='+fallbackStep+' reason='+fallbackWhy);}catch(ignored){}
            }
        }
        try{myspoti.log('[YT-VIDEO] stage=exact result='+(out?'descriptor':'unconfirmed')+' kind='+(isVideo?'video':'episode')+' attempts='+attempts+(diag&&!out?' reason='+(diag.reason||'unconfirmed'):''));}catch(ignored){}
        return out;
    }, resolve: function(track, budgetMs, intelligentSaving) {
        // Metadata Home/search cards may have duration=0 or no artist until
        // the detail is fetched. Exact provider identity is enough for a safe
        // playback attempt, but text-matched fallback keeps its strict checks.
        var uri=String(track&&track.uri||'');
        var direct=/^ytmusic:(?:track|episode):([A-Za-z0-9_-]{11})$/.exec(uri);
        var episode=/^ytmusic:episode:[A-Za-z0-9_-]{11}$/.test(uri);
        if (!track || (!direct && (!String(track.title||'').trim() ||
            !String(track.artist||'').trim() || !(Number(track.durationMs)>0)))) return null;
        var end = Date.now() + (budgetMs || 8000);
        try {
            if (direct && end-Date.now()>2200 && (episode||track._nalivyRefresh!==true||direct[1]!==track._nalivyFailedYtmId)) {
                // Preserve the direct YTM route; a native fallback may only open the same ID.
                try{
                    var sessionInfo=session(end);
                    var hit={id:direct[1], name:track.title};
                    var directly=fileFor(hit,track,end,sessionInfo,true,!!intelligentSaving && !episode);
                    var directStream=toAudio(directly,track);
                    if (directStream) return directStream;
                }catch(directError){NC_DEV_WRITE('[YTM exact] direct transport unconfirmed');}
                if(track._nalivyYtmExactOnly!==true&&end-Date.now()>=4100){
                    var nativeExact=resolveNewPipeAudio({id:direct[1]},track,end,!!intelligentSaving&&!episode,true);
                    if(nativeExact)return nativeExact;
                }
            }
            if (episode || track._nalivyYtmExactOnly===true || end-Date.now()<2200) return null; // exact SOLO and podcasts never search another ID
            var list=resolveTrack(track,end-Date.now(),!!intelligentSaving);
            if (!Array.isArray(list) || !list.length) return null;
            return toAudio(list[0],track);
        } catch (e) {
            // No signed URLs, session headers or payloads in logs.
            NC_DEV_WRITE('[YTM AAC] unavailable '+String(e&&e.name||'unknown'));
            return null;
        }
    }};
}());
/* ── Nalivy Core bridges: Deezer (Eclipse manifests), Tido (Tidal) and Monochrome lanes.
 *    Deezer HQ/lossy -> Eclipse personal manifests https://deezer.rickyaddons.dpdns.org/u/<token>
 *                     (/search?q= and /stream/<id>?quality=flac|320|128; FLAC for HQ, MP3 for lossy).
 *    Tido HQ/lossy -> personal manifest links (HIRES/LOSSLESS for HQ, HIGH/LOW for lossy);
 *                     when Tido answers 403 the lane falls back to
 *                     Monochrome (apiv2.monochrome.st, tracks.monochrome.st — Tidal catalogue),
 *                     then NetEase direct search + Meting (qijieya) parallel lanes, then GD Studio,
 *                     the same fallbacks used by Tido-Bridge-Revera 1.3.1 (GPL-3.0).
 *    api.injahow.cn is NOT used: it answers with a 30 s 128 kbps preview.
 *    GPL-3.0. Derived from the Nalivy Tido bridge logic and the reference addon
 *    Tido-Bridge-Revera 1.3.1.
 * ─────────────────────────────────────────────────────────────────────────────────── */
// 60 s miss maps (deezer_miss_v1, tido_miss_v1, netease_miss_v1): expired keys are pruned
// and the newest NC_MISS_MAX keys are kept, so the shared 512 KB storage never fills up.
// Shared by NC_BRIDGES (Deezer, Tido) and the NetEase lane of NC_HOOKS. Kept in this
// outer scope: neteaseResolve runs outside NC_BRIDGES and could not see inner helpers.
var NC_MISS_MAX = 64;
function missActive(key, id) {
  try {
    var m = myspoti.storage.get(key) || {};
    return Number(m[id]) > Date.now();
  } catch (ignored) { return false; }
}
function missMark(key, id) {
  try {
    var now = Date.now(), m = myspoti.storage.get(key) || {}, out = {}, ids = [];
    Object.keys(m).forEach(function (k) {
      if (Number(m[k]) > now) { out[k] = Number(m[k]); ids.push(k); }
    });
    var had = Object.prototype.hasOwnProperty.call(out, id);
    out[id] = now + 60000;
    if (!had) ids.push(id);
    if (ids.length > NC_MISS_MAX) {
      ids.sort(function (a, b) { return out[a] - out[b]; });
      while (ids.length > NC_MISS_MAX) delete out[ids.shift()];
    }
    myspoti.storage.set(key, out);
  } catch (ignored) {}
}
// Per-minute request budget and Retry-After honour. Every lane HTTP call passes here
// (request helpers, Meting, NetEase, JioSaavn, pre-search batch, warm-up). A host over
// the minute budget, or one that sent Retry-After on 429/503, is left alone until the
// window resets or the header time passes. Bounded memory, no persistence, no secrets.
var NC_RATE = (function () {
  var WINDOW = 60000, HOST_MAX = 45, GLOBAL_MAX = 120, RETRY_MIN = 5000, RETRY_MAX = 900000;
  var hits = [], blocked = {};
  var counters = { requests: 0, limited: 0, retryAfter: 0 };
  function hostOf(url) {
    var m = /^https?:\/\/([^\/?#]+)/i.exec(String(url || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function prune(now) {
    while (hits.length && hits[0] + WINDOW <= now) hits.shift();
  }
  function retryMs(headers, now) {
    if (!headers || typeof headers !== 'object') return 0;
    var raw = null;
    Object.keys(headers).forEach(function (k) { if (k.toLowerCase() === 'retry-after' && raw == null) raw = String(headers[k] == null ? '' : headers[k]); });
    if (raw == null || !raw.trim()) return 0;
    var ms = /^\d+(?:\.\d+)?$/.test(raw.trim()) ? Number(raw) * 1000 : Date.parse(raw) - now;
    if (!isFinite(ms) || ms <= 0) return 0;
    return Math.min(RETRY_MAX, Math.max(RETRY_MIN, Math.round(ms)));
  }
  function waitMs(url) {
    var now = Date.now(), host = hostOf(url);
    if (blocked[host] && blocked[host] > now) return blocked[host] - now;
    prune(now);
    var hostCount = 0, hostFirst = 0;
    for (var i = 0; i < hits.length; i++) {
      if (hits[i].host === host) { if (!hostCount) hostFirst = hits[i].at; hostCount++; }
    }
    if (hostCount >= HOST_MAX) return hostFirst + WINDOW - now;
    if (hits.length >= GLOBAL_MAX) return hits[0].at + WINDOW - now;
    return 0;
  }
  function allow(url) {
    var wait = waitMs(url);
    if (wait > 0) {
      counters.limited++;
      try { if (typeof NC_COUNTERS !== 'undefined') NC_COUNTERS.rateLimited++; } catch (ignored) {}
      return false;
    }
    hits.push({ at: Date.now(), host: hostOf(url) });
    counters.requests++;
    return true;
  }
  function observe(url, status, headers) {
    var st = Number(status) || 0;
    if (st !== 429 && st !== 503) return 0;
    var ms = retryMs(headers, Date.now());
    if (!ms) ms = st === 429 ? 30000 : RETRY_MIN;
    var host = hostOf(url);
    blocked[host] = Math.max(blocked[host] || 0, Date.now() + ms);
    counters.retryAfter++;
    try { if (typeof NC_COUNTERS !== 'undefined') NC_COUNTERS.retryAfter++; } catch (ignored) {}
    return ms;
  }
  function snapshot() {
    prune(Date.now());
    var now = Date.now(), blockedHosts = 0;
    Object.keys(blocked).forEach(function (h) { if (blocked[h] > now) blockedHosts++; });
    return { requests: counters.requests, inWindow: hits.length, limited: counters.limited, retryAfter: counters.retryAfter, blockedHosts: blockedHosts, hostMax: HOST_MAX, globalMax: GLOBAL_MAX };
  }
  function reset() { hits = []; blocked = {}; counters = { requests: 0, limited: 0, retryAfter: 0 }; }
  return { allow: allow, observe: observe, waitMs: waitMs, retryMs: retryMs, snapshot: snapshot, reset: reset };
})();
var NC_BRIDGES = (function () {
  'use strict';
  var TIDO_HQ = { base: 'https://tido.tido.tido.rickyaddons.dpdns.org/022d8050a1614bc9900714425968448e', bases: ['https://tido.tido.tido.rickyaddons.dpdns.org/022d8050a1614bc9900714425968448e', 'https://tido.tido.tido.rickyaddons.dpdns.org/5d40e883b0714686b8b84956027284f2'], provider: 'Tido', tiers: ['HIRES', 'LOSSLESS'], lossy: false };
  var TIDO_LOSSY = { base: 'https://tido.tido.tido.rickyaddons.dpdns.org/823586eec68b4f148cda812546a91f29', bases: ['https://tido.tido.tido.rickyaddons.dpdns.org/823586eec68b4f148cda812546a91f29'], provider: 'Tido', tiers: ['HIGH', 'LOW'], lossy: true };
  var DEEZER_BASES = [
    'https://deezer.rickyaddons.dpdns.org/u/d15926d99d23ea5549a4734bf63a',
    'https://deezer.rickyaddons.dpdns.org/u/21a89227bf8acb1a204577c681af',
    'https://deezer.rickyaddons.dpdns.org/u/9124ec4d409eb6cd5521cd264cad',
    'https://deezer.rickyaddons.dpdns.org/u/85b41ce5751625a5079e09e7c357',
    'https://deezer.rickyaddons.dpdns.org/u/2a4db3f5416eb61854c433ad4d7a',
    'https://deezer.rickyaddons.dpdns.org/u/ce6a935138c3ce98a39161ff8766',
    'https://deezer.rickyaddons.dpdns.org/u/e4170f1835b46667db3211e1d5c2',
    'https://deezer.rickyaddons.dpdns.org/u/60c4409f8660dd46df63c56e68b4',
    'https://deezer.rickyaddons.dpdns.org/u/ae46fdbcbe4c408597432be9b96d',
    'https://deezer.rickyaddons.dpdns.org/u/3f7ed5c703e42688dcf6711e24de',
    'https://deezer.rickyaddons.dpdns.org/u/c3ad1dc882cb095d4f9f7c49e97b',
    'https://deezer.rickyaddons.dpdns.org/u/3a3c6f479164ce7c9c53a8db3c72',
    'https://deezer.rickyaddons.dpdns.org/u/23dda475ada4a013797f454a854e',
    'https://deezer.rickyaddons.dpdns.org/u/03ffedd020b7b10bb4425b197106',
    'https://deezer.rickyaddons.dpdns.org/u/c762707778b9a678e905883736aa',
    'https://deezer.rickyaddons.dpdns.org/u/a65a58792b6f597fe1f3183ac107',
    'https://deezer.rickyaddons.dpdns.org/u/fadf1b9b502c9218fb03ec1646ae',
    'https://deezer.rickyaddons.dpdns.org/u/3c48e2a6ca8c7dde5ee1cdd9e5d8',
    'https://deezer.rickyaddons.dpdns.org/u/f639a483e56a5a70082c5dfa0d8a',
    'https://deezer.rickyaddons.dpdns.org/u/d4fe4ff26e9a09b6c070e0119c9c',
    'https://deezer.rickyaddons.dpdns.org/u/a180c41655dcb7cba1f310580e6d'
  ];
  var DEEZER_HQ = { bases: DEEZER_BASES, provider: 'Deezer', tiers: ['flac'], lossy: false };
  var DEEZER_LOSSY = { bases: DEEZER_BASES, provider: 'Deezer', tiers: ['320', '128'], lossy: true };
  var MONO_BASES = ['https://apiv2.monochrome.st/default', 'https://tracks.monochrome.st'];
  var NE_SEARCH = 'https://music.163.com/api/cloudsearch/pc';
  var METING = 'https://api.qijieya.cn/meting/';
  var GD_BASE = 'https://music-api.gdstudio.xyz/api.php';
  var UA = 'NalivyCore/1.3';

  // Short-lived cooldowns. Tido answers 403 upstream; it stays aside for 3 minutes.
  // They survive a JS restart (bounded, short TTL): a dead upstream is not asked again at once.
  var cool = {}, COOL_STORE = 'nc_bridge_cool_v1', coolLoaded = false;
  function loadCool() {
    if (coolLoaded) return;
    coolLoaded = true;
    try {
      var v = myspoti.storage.get(COOL_STORE), now = Date.now();
      if (v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]') {
        Object.keys(v).forEach(function (k) { var until = Number(v[k]); if (until > now && until <= now + 900000) cool[k] = until; });
      }
    } catch (ignored) {}
  }
  function saveCool() {
    try {
      var now = Date.now(), keys = Object.keys(cool).filter(function (k) { return cool[k] > now; });
      keys.sort(function (a, b) { return cool[a] - cool[b]; });
      var out = {};
      keys.slice(-16).forEach(function (k) { out[k] = cool[k]; });
      myspoti.storage.set(COOL_STORE, out);
    } catch (ignored) {}
  }
  function cooled(key) { loadCool(); return !!cool[key] && cool[key] > Date.now(); }
  // GD Studio is the NetEase URL provider too: a 5xx there holds both paths for 5 minutes.
  function gdHeld() {
    if (cooled('gd')) return true;
    try { return Number(myspoti.storage.get('nc_gd_hold_v1') || 0) > Date.now(); } catch (ignored) { return false; }
  }
  function coolDown(key, ms) { loadCool(); cool[key] = Date.now() + (ms || 60000); saveCool(); }
  function coolAfter(status, response, fallbackMs) {
    if (status === 429) {
      var after = neteaseRetryAfter(response);
      return Math.max(30000, Math.min(900000, after || fallbackMs || 60000));
    }
    return fallbackMs || 60000;
  }
  function clean(v) { return String(v == null ? '' : v).replace(/^\s+|\s+$/g, ''); }
  function hasFeature(name) {
    try { return !!(myspoti.features && myspoti.features.indexOf(name) >= 0); } catch (ignored) { return false; }
  }
  // First Available: no speculative backup requests; a lane asks the next source only if needed.
  function firstAvailable() {
    try {
      var v = myspoti.settings.get('firstAvailable');
      return v === true || String(v).toLowerCase() === 'true' || String(v) === '1';
    } catch (ignored) { return false; }
  }
  function query(params) {
    try { if (typeof myspoti.query === 'function') return myspoti.query(params); } catch (ignored) {}
    var parts = [];
    Object.keys(params || {}).forEach(function (k) {
      parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(params[k])));
    });
    return parts.join('&');
  }
  function hdr(r, name) {
    if (!r || !r.headers) return '';
    var v = r.headers[String(name).toLowerCase()];
    return v == null ? '' : String(v);
  }
  function request(url, deadline, headers, maxMs) {
    var left = deadline - Date.now();
    if (left < 700) return null;
    var timeout = Math.max(700, Math.floor(Math.min(maxMs || 5000, left - 200)));
    if (typeof NC_RATE !== 'undefined' && !NC_RATE.allow(url)) return null;
    try {
      var r = myspoti.http.get(url, {
        timeout: timeout,
        headers: Object.assign({ 'User-Agent': UA }, headers || {})
      });
      if (r && typeof NC_RATE !== 'undefined') NC_RATE.observe(url, Number(r.status) || 0, r.headers);
      return r;
    } catch (e) { return null; }
  }
  // ── Smart Deezer pool: round-robin over the manifest tokens, dead tokens blacklisted ──
  // Each call starts from a different token (pool rotation). The last good token is kept
  // as the second try, and at most DEEZER_MAX_TRIES tokens are asked in one call.
  // A dead token (401/403/404/410 or a 200 without a valid catalogue) goes to a persisted
  // blacklist for 24 h and is skipped. 429/5xx only cool it down for a short time.
  var DZ_STORE = 'nc_deezer_pool_v1', DZ_DEAD_MS = 24 * 60 * 60 * 1000, DZ_MAX_TRIES = 3;
  var dzPool = null;
  function dzPoolLoad() {
    if (dzPool) return;
    dzPool = { cursor: 0, good: '', dead: {} };
    try {
      var v = myspoti.storage.get(DZ_STORE), now = Date.now();
      if (v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]') {
        dzPool.cursor = Number(v.cursor) % Math.max(1, DEEZER_BASES.length) || 0;
        dzPool.good = typeof v.good === 'string' ? v.good : '';
        if (v.dead && typeof v.dead === 'object') {
          Object.keys(v.dead).forEach(function (b) { var until = Number(v.dead[b]); if (until > now && until <= now + DZ_DEAD_MS) dzPool.dead[b] = until; });
        }
      }
    } catch (ignored) {}
  }
  function dzPoolSave() {
    try { myspoti.storage.set(DZ_STORE, dzPool); } catch (ignored) {}
  }
  function dzAlive(base) {
    dzPoolLoad();
    var now = Date.now();
    if (dzPool.dead[base] > now) return false;
    return !cooled('deezer:' + base);
  }
  // Ordered candidate tokens. advance=true moves the cursor so the next call asks a different one.
  function dzPoolOrder(cfgBases, advance) {
    dzPoolLoad();
    var all = (cfgBases && cfgBases.length) ? cfgBases : DEEZER_BASES;
    var now = Date.now();
    var alive = all.filter(function (b) { return !(dzPool.dead[b] > now); });
    if (!alive.length) {
      // Every token blacklisted: drop the blacklist and try the freed pool again.
      dzPool.dead = {};
      dzPoolSave();
      alive = all.slice();
    }
    var start = ((Number(dzPool.cursor) || 0) % all.length + all.length) % all.length;
    var ordered = [];
    for (var step = 0; step < all.length; step++) {
      var b = all[(start + step) % all.length];
      if (alive.indexOf(b) >= 0 && ordered.indexOf(b) < 0) ordered.push(b);
    }
    var good = dzPool.good;
    if (good && alive.indexOf(good) >= 0 && ordered[0] !== good) {
      ordered = [ordered[0], good].concat(ordered.filter(function (b) { return b !== ordered[0] && b !== good; }));
    }
    if (advance && ordered.length) {
      dzPool.cursor = (all.indexOf(ordered[0]) + 1) % all.length;
      dzPoolSave();
    }
    return ordered;
  }
  function dzMarkDead(base) {
    dzPoolLoad();
    dzPool.dead[base] = Date.now() + DZ_DEAD_MS;
    if (dzPool.good === base) dzPool.good = '';
    dzPoolSave();
    try { myspoti.log('[NC-DEEZER] token=blacklist ttl_ms=' + DZ_DEAD_MS); } catch (ignored) {}
  }
  function dzMarkGood(base) {
    dzPoolLoad();
    if (dzPool.good !== base) { dzPool.good = base; dzPoolSave(); }
  }
  function dzPoolSnapshot() {
    dzPoolLoad();
    var now = Date.now(), dead = 0;
    DEEZER_BASES.forEach(function (b) { if (dzPool.dead[b] > now) dead++; });
    return { total: DEEZER_BASES.length, blacklisted: dead, lastGood: !!dzPool.good, cursor: dzPool.cursor };
  }
  // Short-lived per-call answers from the parallel pre-search batch (http.all), keyed by URL.
  // httpJson takes one once; a stale entry is ignored.
  var lanePrefetch = {};
  function prefetchTake(url) {
    var e = lanePrefetch[url];
    if (!e) return undefined;
    delete lanePrefetch[url];
    return e.at >= NC_CALL_START && Date.now() - e.at <= 15000 ? e.res : undefined;
  }
  function httpJson(url, deadline, headers, maxMs) {
    var early = prefetchTake(url);
    if (early !== undefined) return early;
    var r = request(url, deadline, Object.assign({ 'Accept': 'application/json' }, headers || {}), maxMs || 5000);
    if (!r || !r.ok) { return { data: null, status: r ? r.status : 0, headers: r ? r.headers : null }; }
    try { return { data: r.json(), status: r.status, headers: r.headers }; }
    catch (e) { return { data: null, status: r.status, headers: r.headers }; }
  }
  function fixText(s) {
    var t = String(s == null ? '' : s);
    if (!/[\u0080-\u00ff]/.test(t)) return t;
    var out = '';
    for (var i = 0; i < t.length; i++) {
      var c = t.charCodeAt(i);
      if (c < 0x80) { out += t.charAt(i); continue; }
      if (c < 0xc0) return t;
      var n = c < 0xe0 ? 1 : (c < 0xf0 ? 2 : 3);
      if (i + n >= t.length) return t;
      var cp = c & (n === 1 ? 0x1f : (n === 2 ? 0x0f : 0x07));
      for (var k = 1; k <= n; k++) {
        var cc = t.charCodeAt(i + k);
        if ((cc & 0xc0) !== 0x80) return t;
        cp = (cp << 6) | (cc & 0x3f);
      }
      if (cp > 0x10ffff) return t;
      out += String.fromCharCode(cp);
      i += n;
    }
    return out;
  }
  function artistText(v) {
    if (Object.prototype.toString.call(v) === '[object Array]') {
      return v.map(function (a) { return typeof a === 'string' ? a : (a && a.name) || ''; }).filter(Boolean).join(' ');
    }
    return v && typeof v === 'object' ? (v.name || '') : clean(v);
  }
  function firstArtist(track) {
    var raw = track && (track.artist || track.artists);
    if (Object.prototype.toString.call(raw) === '[object Array]') {
      var arr = raw.map(artistText).filter(Boolean);
      return arr.length ? arr[0] : '';
    }
    if (raw && typeof raw === 'object') return raw.name || '';
    return clean(raw).split(/\s*(?:,|&|;|\/|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bwith\b)\s*|\s+x\s+/i)[0] || '';
  }
  function tidyTitle(v) {
    return clean(v)
      .replace(/\s*[\[(]\s*(?:feat\.?|ft\.?|featuring|with)\s[^)\]]*[\])]/gi, '')
      // Unbracketed credit in the title ("Song feat. X", "Song ft. X"). "with" stays bracketed
      // only: "Stay With Me" must not lose its title.
      .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/gi, '')
      .replace(/\s*,\s*(?:feat\.?|ft\.?|featuring)\s+.*$/gi, '')
      .replace(/\s+-\s+(?:remaster(?:ed)?|radio edit|single version|album version|explicit|clean)\b.*$/gi, '')
      .replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }
  function queryOf(track) {
    var title = tidyTitle(track && track.title);
    var who = artistText(track && (track.artist || track.artists));
    return clean((title + ' ' + who).slice(0, 240));
  }
  function queryTight(track) {
    return clean((firstArtist(track) + ' - ' + tidyTitle(track && track.title)).slice(0, 240));
  }
  function candidate(it) {
    var artists = it.artist || it.artists || '';
    return {
      id: String(it.id), title: String(it.title), artist: artistText(artists),
      album: it.album || '', duration: Number(it.duration || 0), isrc: it.isrc || ''
    };
  }
  function toleranceMs(track) {
    var raw = track && track.matchToleranceMs;
    if (raw === undefined || raw === null || raw === '') {
      try { raw = myspoti.settings.get('matchToleranceMs'); } catch (ignored) {}
    }
    var n = Number(raw);
    if (!isFinite(n) || n < 0) n = 15000;
    return Math.min(30000, Math.round(n));
  }
  function pick(track, items) {
    if (Object.prototype.toString.call(items) !== '[object Array]') return [];
    var best = [];
    for (var i = 0; i < items.length && i < 20; i++) {
      var it = items[i];
      if (!it || it.id == null || !it.title) continue;
      var mapped = candidate(it);
      var ev = NALIVY_CORE_MATCH.relay.evaluate(mapped, track);
      if (!ev) continue;
      if (ev.score >= 60) best.push({ item: mapped, score: ev.score, isrcMatched: ev.matched === true });
    }
    if (!best.length) {
      // Lenient pass: a near-exact title match and the same artist (or exact ISRC) still plays
      // instead of ending with no match. A different artist is never accepted on title alone.
      var tol = toleranceMs(track);
      var hasWantedArtist = NALIVY_CORE_MATCH.relay.hasArtist(track);
      for (var j = 0; j < items.length && j < 20; j++) {
        var it2 = items[j];
        if (!it2 || it2.id == null || !it2.title) continue;
        var mapped2 = candidate(it2);
        if (NALIVY_CORE_MATCH.relay.incompatibleEdition(mapped2, track)) continue;
        var tScore = NALIVY_CORE_MATCH.relay.titleScore(mapped2, track);
        var aScore = NALIVY_CORE_MATCH.relay.artistScore(mapped2, track);
        var durDiff = Number(track && track.durationMs || 0) - Number(mapped2.duration || 0) * 1000;
        if (track && track.durationMs && mapped2.duration && Math.abs(durDiff) > tol) continue;
        var isrcMatch = !!(track.isrc && mapped2.isrc && String(track.isrc).toUpperCase() === String(mapped2.isrc).toUpperCase());
        if (!isrcMatch) {
          // Align with Combine: a lenient match keeps the complete normalized title
          // (featured credits aside) and a close primary artist. A shortened title
          // ("Evil" for "Evil Deeds") is never accepted on title alone.
          if (!NALIVY_CORE_MATCH.relay.sameTitle(mapped2, track)) continue;
          if (tScore < 0.85) continue;
          if (hasWantedArtist && aScore < 0.60) continue;
        }
        var score2 = Math.round(tScore * 70 + aScore * 20 + (isrcMatch ? 10 : 0));
        best.push({ item: mapped2, score: Math.min(100, score2), isrcMatched: isrcMatch });
      }
    }
    if (!best.length) return [];
    best.sort(function (a, b) { return b.score - a.score; });
    return best.slice(0, 5);
  }

  // ── media helpers ────────────────────────────────────────────────────────────────
  var DENIED_HEADERS = ['host', 'content-length', 'connection', 'cookie', 'transfer-encoding', 'proxy-authorization', 'upgrade'];
  function safeHeaders(src) {
    var h = {};
    if (!src || typeof src !== 'object' || Object.prototype.toString.call(src) === '[object Array]') return h;
    Object.keys(src).slice(0, 20).forEach(function (k) {
      var v = String(src[k] == null ? '' : src[k]);
      if (/^[A-Za-z0-9-]+$/.test(k) && DENIED_HEADERS.indexOf(k.toLowerCase()) < 0 && !/[\r\n]/.test(v)) h[k] = v;
    });
    return h;
  }
  function allowedUrl(url, provider) {
    var s = clean(url);
    if (!/^https:\/\//i.test(s) || /[\s\u0000-\u001f]/.test(s)) return '';
    var m = /^https:\/\/([^/?#]+)/i.exec(s);
    if (!m) return '';
    var host = m[1].toLowerCase();
    if (/\s/.test(host) || /\\/.test(s)) return '';
    return /^[a-z0-9.-]+$/.test(host) ? s : '';
  }
  function mediaFrom(provider, stream, match, track) {
    if (!stream || typeof stream !== 'object') return null;
    if (stream.encrypted === true) return null;
    var url = allowedUrl(stream.url, provider);
    if (!url) return null;
    var codec = clean(stream.codec || stream.format || stream.container).toLowerCase();
    if (codec === 'm4a' || codec === 'mp4') codec = 'aac';
    if (codec === 'webm') codec = 'opus';
    if (['flac', 'mp3', 'aac', 'opus'].indexOf(codec) < 0) return null;
    var out = { url: url, codec: codec, provider: provider, format: codec, isrcMatched: match.isrcMatched === true };
    var depth = Number(stream.bitDepth || 0), rate = Number(stream.sampleRate || 0);
    if (rate > 0 && rate < 1000) rate *= 1000;
    if (depth >= 8 && depth <= 32 && codec === 'flac') out.bitDepth = Math.round(depth);
    if (rate >= 8000 && rate <= 768000) out.sampleRate = Math.round(rate);
    var h = safeHeaders(stream.headers);
    if (Object.keys(h).length) out.headers = h;
    var exp = Number(stream.expiresInMs || 0) || 0;
    var et = /[?&]etsp=([0-9]+)/.exec(url);
    if (et) {
      var left = Number(et[1]) * 1000 - Date.now() - 10000;
      exp = exp > 0 ? Math.min(exp, left) : left;
    }
    var at = Number(stream.expiresAt || 0) || 0;
    if (at > 0) exp = at * 1000 - Date.now() - 15000;
    out.expiresInMs = exp > 0 ? Math.max(0, Math.min(600000, Math.round(exp))) : 300000;
    var dur = Number(match.item.duration || 0) * 1000;
    if (!(dur > 0)) dur = Number(track && track.durationMs || 0);
    if (dur > 0) out.durationMs = Math.round(dur);
    return out;
  }

  // First catalogue search URL of an HTTP lane, used by the parallel pre-search race.
  // Empty when the lane has no direct search or its host is cooling down.
  function firstSearchUrl(lane, track) {
    try {
      var q = queryOf(track);
      if (lane === 'deezer-hq' || lane === 'deezer-lossy') {
        var dcfg = lane === 'deezer-hq' ? DEEZER_HQ : DEEZER_LOSSY;
        var dbases = dzPoolOrder(dcfg.bases, false);
        for (var di = 0; di < dbases.length; di++) {
          return dbases[di] + '/search?' + query({ q: q || clean(track.isrc) });
        }
        return '';
      }
      if (lane === 'arcod-hq') {
        if (cooled('arcod')) return '';
        var aq = clean(q || queryTight(track));
        return aq ? 'https://arcod.xyz/api/search?' + query({ q: aq, limit: 20 }) : '';
      }
      if (lane === 'tido-hq' || lane === 'tido-lossy') {
        var tcfg = lane === 'tido-hq' ? TIDO_HQ : TIDO_LOSSY;
        var tbases = (tcfg.bases && tcfg.bases.length) ? tcfg.bases : [tcfg.base];
        for (var ti = 0; ti < tbases.length; ti++) {
          if (cooled('tido:' + tbases[ti])) continue;
          return tbases[ti] + '/search?' + query({
            q: q || clean(track.isrc), quality: tcfg.tiers[0], exactQuality: 'false',
            videosEnabled: 'false', hideExplicit: 'false'
          });
        }
        return '';
      }
    } catch (ignored) {}
    return '';
  }
  // Parallel two-lane race, first step: when the host exposes http.all, the first catalogue
  // searches of the first two HTTP lanes are fetched together. The lane loop then finds the
  // answer already stored in httpJson, so the second lane does not pay its search wait.
  // First Available and data saver never send speculative requests.
  function parallelSearchPrefetch(lanes, track, deadline) {
    lanePrefetch = {};
    try {
      if (firstAvailable()) return;
      if (!hasFeature('http.all') || !myspoti.http || typeof myspoti.http.all !== 'function') return;
      if (lanes.length < 2 || deadline - Date.now() < 2600) return;
      var asks = [];
      for (var i = 0; i < lanes.length && asks.length < 2; i++) {
        // The caller only passes lanes already enabled by laneEnabled (NC_HOOKS scope).
        var u = firstSearchUrl(lanes[i], track);
        if (u && !asks.some(function (a) { return a.url === u; })) asks.push({ lane: lanes[i], url: u });
      }
      if (asks.length < 2) return;
      asks = asks.filter(function (a) { return typeof NC_RATE === 'undefined' || NC_RATE.allow(a.url); });
      if (asks.length < 2) return;
      var left = deadline - Date.now();
      var timeout = Math.max(1400, Math.min(2400, left - 1200));
      var answers = myspoti.http.all(asks.map(function (a) {
        return { url: a.url, headers: { 'User-Agent': UA, 'Accept': 'application/json' }, timeout: timeout };
      })) || [];
      var stored = [];
      for (var j = 0; j < asks.length; j++) {
        var r = answers[j];
        if (r && typeof NC_RATE !== 'undefined') NC_RATE.observe(asks[j].url, Number(r.status) || 0, r.headers);
        var data = null;
        try { if (r && r.ok) data = r.json(); } catch (ignored) {}
        lanePrefetch[asks[j].url] = { at: Date.now(), res: { data: data, status: r ? r.status : 0, headers: r ? r.headers : null } };
        if (r) stored.push(asks[j].lane);
      }
      NC_LOG_ALWAYS('[NC-RACE] prefetch=' + stored.join(',') + ' asked=' + asks.map(function (a) { return a.lane; }).join(','));
    } catch (ignored) {}
  }

  // ── Deezer lane (Eclipse personal manifests, deezer.rickyaddons.dpdns.org) ────────
  function resolveDeezer(cfg, track, deadline) {
    var lossy = cfg.lossy === true;
    var rec = cachedRec(track, lossy);
    if (rec) return rec;
    var _dmissKey = 'deezer_miss_v1';
    // Targeted negative cache: with an ISRC the miss belongs to that recording only, so a
    // different master/version of the same title is not blocked; otherwise title|artist|duration.
    var _dtrackId = clean(track.isrc)
      ? ('isrc:' + clean(track.isrc).toLowerCase())
      : (tidyTitle(track.title) + '|' + firstArtist(track) + '|' + Number(track.durationMs || 0)).toLowerCase();
    if (!(track && track._nalivyRefresh === true)) {
      if (missActive(_dmissKey, _dtrackId)) return null;
    }
    var dzStart = Date.now();
    var q = queryOf(track);
    if (!q && !clean(track.isrc)) return null;
    // Smart Deezer: pool rotation (a different token starts each call), last good token as
    // second try, at most 3 tokens per call, dead tokens blacklisted for 24 h.
    var bases = dzPoolOrder(cfg.bases, true);
    var tried = 0;
    for (var bi = 0; bi < bases.length && tried < DZ_MAX_TRIES && deadline - Date.now() > 900; bi++) {
      var base = bases[bi];
      var bkey = 'deezer:' + base;
      if (cooled(bkey)) continue;
      tried++;
      var search = httpJson(base + '/search?' + query({ q: q || clean(track.isrc) }), deadline, null, 2500);
      if (!search.data || !search.data.tracks) {
        var st = Number(search.status) || 0;
        if (st === 401 || st === 403 || st === 404 || st === 410) {
          dzMarkDead(base);
        } else if (st === 429) {
          coolDown(bkey, coolAfter(429, search));
        } else if (st >= 500 || st === 0) {
          coolDown(bkey, coolAfter(st, search, 300000));
        } else {
          // 200 with no valid catalogue: treat the token endpoint as dead.
          dzMarkDead(base);
        }
        continue;
      }
      var matches = pick(track, search.data.tracks);
      var tokenDead = false;
      for (var m = 0; m < matches.length && m < 3 && deadline - Date.now() > 900 && !tokenDead; m++) {
        for (var ti = 0; ti < cfg.tiers.length && deadline - Date.now() > 900; ti++) {
          var stream = httpJson(base + '/stream/' + encodeURIComponent(matches[m].item.id) + '?' + query({ quality: cfg.tiers[ti] }), deadline, null, 3000);
          if (stream.status === 429) { coolDown(bkey, coolAfter(429, stream)); tokenDead = true; break; }
          if (stream.status === 401 || stream.status === 403 || stream.status === 404 || stream.status === 410) { dzMarkDead(base); tokenDead = true; break; }
          if (stream.status >= 500 || stream.status === 0) { coolDown(bkey, coolAfter(stream.status, stream, 300000)); tokenDead = true; break; }
          var d = stream.data;
          if (!d || !d.url) continue;
          if (d.encrypted === true) continue;
          if (d.manifest && String(d.manifest).toLowerCase() !== 'none') continue;
          var url = allowedUrl(d.url, 'Deezer');
          if (!url) continue;
          var host = (/^https:\/\/([^/?#]+)/i.exec(url) || [])[1] || '';
          var baseHost = (/^https:\/\/([^/?#]+)/i.exec(base) || [])[1] || '';
          if (host.toLowerCase() !== baseHost.toLowerCase() && !/^[a-z0-9.-]+\.dzcdn\.net$/i.test(host)) continue;
          var codec = clean(d.codec || d.format || d.container).toLowerCase();
          if (codec === 'm4a' || codec === 'mp4') codec = 'aac';
          if (codec !== 'flac' && codec !== 'mp3' && codec !== 'aac') continue;
          if (lossy ? codec === 'flac' : codec !== 'flac') continue;
          // Light range probe on the direct stream: 64 bytes, FLAC magic and STREAMINFO length.
          // A dead or preview stream is refused here, before the player sees it.
          var probe = probeFile(url, track, deadline);
          if (!probe) {
            try { myspoti.log('[NC-DEEZER] probe=reject quality=' + cfg.tiers[ti]); } catch (ignored) {}
            continue;
          }
          if (probe.codec && probe.codec !== codec) continue;
          var out = { url: url, codec: codec, format: codec, provider: cfg.provider, isrcMatched: matches[m].isrcMatched === true };
          var depth = Number(d.bitDepth || 0), rate = Number(d.sampleRate || 0);
          if (depth >= 8 && depth <= 32 && codec === 'flac') out.bitDepth = Math.round(depth);
          if (rate >= 8000 && rate <= 768000) out.sampleRate = Math.round(rate);
          if (codec === 'flac' && probe.bitDepth) out.bitDepth = Math.round(probe.bitDepth);
          if (codec === 'flac' && probe.sampleRate) out.sampleRate = Math.round(probe.sampleRate);
          var exp = Number(d.expiresAt || 0) > 0 ? Number(d.expiresAt) - Date.now() - 15000 : 300000;
          out.expiresInMs = Math.max(0, Math.min(600000, Math.round(exp)));
          var dur = Number(track.durationMs || 0);
          if (dur > 0) out.durationMs = Math.round(dur);
          dzMarkGood(base);
          saveRec(track, out);
          try { myspoti.log('[NC-DEEZER] result=found quality=' + cfg.tiers[ti] + ' ms=' + (Date.now() - dzStart)); } catch (ignored) {}
          return out;
        }
      }
    }
    missMark(_dmissKey, _dtrackId);
    try { myspoti.log('[NC-DEEZER] result=miss ms=' + (Date.now() - dzStart)); } catch (ignored) {}
    return null;
  }

  // ── Tido lane with NetEase + Meting + GD Studio fallbacks ────────────────────────
  var recCache = {};
  function recKey(track) {
    return String(track.isrc || '') + '|' + tidyTitle(track.title).toLowerCase() + '|' + firstArtist(track).toLowerCase() + '|' + Number(track.durationMs || 0);
  }
  function saveRec(track, ans) {
    var k = recKey(track);
    recCache[k] = { at: Date.now(), ans: ans };
    var keys = Object.keys(recCache);
    if (keys.length > 24) {
      keys.sort(function (a, b) { return recCache[a].at - recCache[b].at; });
      while (keys.length > 24) delete recCache[keys.shift()];
    }
  }
  function cachedRec(track, lossy) {
    var e = recCache[recKey(track)];
    if (!e || Date.now() - e.at > 120000) return null;
    if (lossy && e.ans.codec === 'flac') return null;
    return e.ans;
  }
  function flacInfo(chunk) {
    var s = String(chunk || '');
    if (s.length < 26 || s.substring(0, 4) !== 'fLaC') return null;
    var b = [];
    for (var i = 0; i < 26; i++) b.push(s.charCodeAt(i) & 0xff);
    var sampleRate = (b[18] << 12) | (b[19] << 4) | (b[20] >> 4);
    var bitDepth = (((b[20] & 0x01) << 4) | (b[21] >> 4)) + 1;
    var samples = (b[21] & 0x0f) * 4294967296 + b[22] * 16777216 + b[23] * 65536 + b[24] * 256 + b[25];
    if (!sampleRate || sampleRate > 1048575 || bitDepth < 4 || bitDepth > 32) return null;
    return { sampleRate: sampleRate, bitDepth: bitDepth, seconds: samples ? samples / sampleRate : 0 };
  }
  function probeFile(url, track, deadline) {
    var r = request(url, deadline, { 'Range': 'bytes=0-63', 'Accept': '*/*' }, 1600);
    if (!r) return null;
    if (r.status >= 400) return null;
    if (r.status !== 200 && r.status !== 206) return null;
    var body = '';
    try { body = typeof r.body === 'string' ? r.body : ''; } catch (ignored) {}
    var cr = hdr(r, 'content-range');
    var m = /\/(\d+)\s*$/.exec(cr);
    var cl = hdr(r, 'content-length');
    var bytes = m ? Number(m[1]) : (cl ? Number(cl) : 0);
    var info = flacInfo(body);
    var codec = info ? 'flac' : (/\.flac(\?|$)/i.test(url) ? 'flac' : (/\.mp3(\?|$)/i.test(url) || body.substring(0, 3) === 'ID3' ? 'mp3' : ''));
    var trackSec = Math.round(Number(track.durationMs || 0) / 1000);
    if (info && info.seconds > 0 && trackSec > 0 && info.seconds < trackSec - 10 && info.seconds < trackSec * 0.7) return null; // 30 s preview
    return { codec: codec, bitDepth: info ? info.bitDepth : 0, sampleRate: info ? info.sampleRate : 0, bytes: bytes };
  }
  function pickNe(songs, track) {
    // Same matcher as the Tido lane: an exact ISRC is a bonus, a different one does not
    // reject the same recording (Spotify and NetEase often carry different ISRCs).
    var mapped = [], back = [];
    for (var i = 0; i < songs.length; i++) {
      var it = songs[i];
      if (!it || it.id == null || !it.name) continue;
      mapped.push({
        id: String(it.id), title: fixText(it.name),
        artist: fixText((it.ar || it.artists || []).map(function (a) { return a && a.name; }).filter(Boolean).join(' ')),
        album: fixText((it.al || it.album || {}).name || ''), duration: Number(it.dt || it.duration || 0) / 1000, isrc: it.isrc || ''
      });
      back.push(it);
    }
    var found = pick(track, mapped);
    if (!found.length) return null;
    var id = String(found[0].item.id);
    for (var j = 0; j < back.length; j++) if (String(back[j].id) === id) return back[j];
    return null;
  }
  function metingPlan(br) {
    return br === 128 ? [128, 320, 999, 128] : br === 320 ? [320, 128, 999, 320] : [999, 128, 320, 999];
  }
  function metingUrl(id, br) {
    return METING + '?' + query({ server: 'netease', type: 'url', id: id, br: br });
  }
  function locationOf(r) {
    if (!r) return '';
    if (r.error) return '';
    var loc = hdr(r, 'location');
    if ((r.status === 301 || r.status === 302 || r.status === 303 || r.status === 307 || r.status === 308) && /^https:\/\//i.test(loc)) return loc;
    return '';
  }
  // Meting ID→URL cache: the same NetEase ID does not repeat the redirect request.
  // Short TTL; a stale URL that fails the probe is dropped and resolved again.
  var metingCache = {}, METING_TTL = 5 * 60 * 1000, METING_STORE = 'nc_meting_url_v1', metingLoaded = false;
  function loadMeting() {
    if (metingLoaded) return;
    metingLoaded = true;
    try {
      var v = myspoti.storage.get(METING_STORE), now = Date.now();
      if (v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]') {
        Object.keys(v).forEach(function (k) {
          var e = v[k];
          if (e && now - Number(e.at) >= 0 && now - Number(e.at) <= METING_TTL && e.urls && e.urls.length) metingCache[k] = e;
        });
      }
    } catch (ignored) {}
  }
  function saveMeting() {
    try {
      var now = Date.now(), keys = Object.keys(metingCache).filter(function (k) {
        var e = metingCache[k], age = now - Number(e && e.at || 0);
        return e && age >= 0 && age <= METING_TTL;
      });
      keys.sort(function (a, b) { return Number(metingCache[a].at) - Number(metingCache[b].at); });
      while (keys.length > 24) delete metingCache[keys.shift()];
      var out = {};
      keys.forEach(function (k) { out[k] = metingCache[k]; });
      myspoti.storage.set(METING_STORE, out);
    } catch (ignored) {}
  }
  function metingCacheKey(id, br) { return String(id) + '|' + String(br); }
  function metingCached(id, br) {
    loadMeting();
    var e = metingCache[metingCacheKey(id, br)], now = Date.now();
    if (!e || now - Number(e.at) < 0 || now - Number(e.at) > METING_TTL || !e.urls || !e.urls.length) return null;
    return e.urls.slice(0);
  }
  function metingRemember(id, br, list) {
    loadMeting();
    metingCache[metingCacheKey(id, br)] = { at: Date.now(), urls: list.slice(0, 4) };
    saveMeting();
  }
  function metingForget(id, br) {
    loadMeting();
    delete metingCache[metingCacheKey(id, br)];
    saveMeting();
  }
  function metingResolve(id, br, deadline, lossy, noCache) {
    if (cooled('meting')) return null;
    if (!noCache) {
      var hit = metingCached(id, br);
      if (hit) return hit;
    }
    var plan = metingPlan(br);
    var urls = plan.map(function (b) { return metingUrl(id, b); });
    var answers = new Array(urls.length);
    var left = deadline - Date.now();
    if (left < 1500) return null;
    var laneMs = Math.max(1500, Math.min(2200, Math.floor(left / 2)));
    var allowed = urls.map(function (u) { return typeof NC_RATE === 'undefined' || NC_RATE.allow(u); });
    var anyAllowed = false;
    for (var ai = 0; ai < allowed.length; ai++) if (allowed[ai]) anyAllowed = true;
    if (!anyAllowed) return null;
    if (hasFeature('http.all') && typeof myspoti.http.all === 'function') {
      try {
        var batch = [], idx = [];
        urls.forEach(function (u, i) { if (allowed[i]) { idx.push(i); batch.push({ url: u, headers: { 'User-Agent': UA, 'Accept': '*/*' }, timeout: laneMs }); } });
        var got = myspoti.http.all(batch) || [];
        for (var gi = 0; gi < idx.length; gi++) answers[idx[gi]] = got[gi] || null;
      } catch (e) { answers = new Array(urls.length); }
    }
    if (!answers.some(Boolean)) {
      for (var z = 0; z < urls.length; z++) {
        if (!allowed[z]) continue;
        if (deadline - Date.now() < 800) break;
        try { answers[z] = myspoti.http.get(urls[z], { timeout: laneMs, headers: { 'User-Agent': UA, 'Accept': '*/*' } }); }
        catch (e2) { answers[z] = null; }
      }
    }
    var list = [];
    for (var j = 0; j < urls.length; j++) {
      var ans = answers[j];
      if (ans && typeof NC_RATE !== 'undefined') NC_RATE.observe(urls[j], Number(ans.status) || 0, ans.headers);
      var loc = locationOf(ans);
      if (loc) list.push({ url: loc, br: plan[j] });
      else if (ans && ans.ok && /audio\//i.test(hdr(ans, 'content-type'))) list.push({ url: urls[j], br: plan[j] });
    }
    if (!list.length) {
      // All Meting answers without network (timeout / 0 / 5xx): rest Meting for two minutes.
      var badNet = 0;
      for (var bn = 0; bn < answers.length; bn++) {
        var an = answers[bn];
        if (!an || an.error || Number(an.status) === 0 || Number(an.status) >= 500) badNet++;
      }
      if (answers.length && badNet === answers.length) coolDown('meting', 120000);
      return null;
    }
    list.sort(function (a, b) {
      if (lossy) {
        var rank = function (v) { return v === 320 ? 0 : v === 128 ? 1 : 2; };
        return rank(a.br) - rank(b.br);
      }
      return b.br - a.br;
    });
    metingRemember(id, br, list);
    return list;
  }
  function metingTry(list, track, deadline, lossy) {
    for (var i = 0; i < list.length && deadline - Date.now() > 700; i++) {
      var probe = probeFile(list[i].url, track, deadline);
      if (!probe) continue;
      var codec = probe.codec || (list[i].br === 999 ? 'flac' : 'mp3');
      if (lossy && codec === 'flac' && list[i].br === 999 && list.length > 1) continue;
      var out = {
        url: list[i].url, codec: codec, format: codec, provider: 'NetEase (Meting)',
        isrcMatched: false, expiresInMs: 6 * 60 * 1000
      };
      if (probe.bitDepth) out.bitDepth = probe.bitDepth;
      if (probe.sampleRate) out.sampleRate = probe.sampleRate;
      if (probe.bytes > 0) out.sizeHint = probe.bytes;
      var dur = Number(track.durationMs || 0);
      if (dur > 0) out.durationMs = Math.round(dur);
      saveRec(track, out);
      return out;
    }
    return null;
  }
  function fallbackNetEase(lossy, track, deadline, neData) {
    var q = queryOf(track);
    if (!q) return null;
    var data = neData;
    if (data === undefined) {
      var r = httpJson(NE_SEARCH + '?' + query({ s: q, type: 1, limit: 5, offset: 0 }), deadline,
        { 'Referer': 'https://music.163.com/' }, 4000);
      data = r.data;
    }
    var songs = data && data.result && data.result.songs;
    if (!songs || !songs.length) return null;
    var best = pickNe(songs, track);
    if (!best) return null;
    var br = lossy ? 320 : 999;
    var list = metingResolve(best.id, br, deadline, lossy);
    var out = list ? metingTry(list, track, deadline, lossy) : null;
    if (!out && metingCached(best.id, br)) {
      // The cached redirect may have expired: resolve once more without the cache.
      metingForget(best.id, br);
      if (deadline - Date.now() > 1500) {
        var live = metingResolve(best.id, br, deadline, lossy, true);
        if (live) out = metingTry(live, track, deadline, lossy);
      }
    }
    return out || null;
  }
  // NetEase stream fallback through Meting (qijieya): ID -> 302 CDN location -> probe.
  // br=999 is FLAC for HQ, br=320 is MP3 for the lossy lane. Same guards as Tido.
  function neteaseMeting(id, track, deadline, lossy) {
    var sid = clean(id);
    if (!/^\d{1,24}$/.test(sid) || !track || deadline - Date.now() < 900) return null;
    if (cooled('meting')) return null;
    var br = lossy ? 320 : 999;
    var list = metingResolve(sid, br, deadline, !!lossy);
    var out = list ? metingTry(list, track, deadline, !!lossy) : null;
    if (!out && metingCached(sid, br)) {
      // The cached redirect may have expired: resolve once more without the cache.
      metingForget(sid, br);
      if (deadline - Date.now() > 1500) {
        var live = metingResolve(sid, br, deadline, !!lossy, true);
        if (live) out = metingTry(live, track, deadline, !!lossy);
      }
    }
    return out || null;
  }
  function fallbackGd(track, deadline, gdData) {
    if (gdHeld()) return null;
    if (deadline - Date.now() < 2500) return null;
    var items = gdData;
    if (items === undefined) {
      var q = queryOf(track);
      if (!q) return null;
      var s = httpJson(GD_BASE + '?' + query({ types: 'search', source: 'netease', name: q, count: 10, pages: 1 }), deadline, null, 6000);
      if (s.status >= 500 || s.status === 0) { coolDown('gd', 300000); return null; }
      items = s.data;
    }
    if (Object.prototype.toString.call(items) !== '[object Array]' || !items.length) return null;
    var best = null, bestScore = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || !it.id || !it.name) continue;
      var mapped = { id: String(it.id), title: fixText(it.name), artist: fixText((it.artist || []).join(' ')), album: fixText(it.album || ''), duration: 0, isrc: '' };
      var ev = NALIVY_CORE_MATCH.relay.evaluate(mapped, track);
      if (ev && ev.score >= 55 && ev.score > bestScore) { bestScore = ev.score; best = it; }
    }
    if (!best) return null;
    if (deadline - Date.now() < 1500) return null;
    var u = httpJson(GD_BASE + '?' + query({ types: 'url', source: 'netease', id: best.url_id || best.id, br: 999 }), deadline, null, 6000);
    if (u.status >= 500 || u.status === 0) { coolDown('gd', 300000); return null; }
    var d = u.data;
    if (!d || !d.url) return null;
    var probe = probeFile(d.url, track, deadline);
    if (!probe) return null;
    var codec = probe.codec || (/\.flac(\?|$)/i.test(d.url) ? 'flac' : 'mp3');
    var out = { url: d.url, codec: codec, format: codec, provider: 'GD Studio · NetEase', isrcMatched: false, expiresInMs: 6 * 60 * 1000 };
    if (probe.bitDepth) out.bitDepth = probe.bitDepth;
    if (probe.sampleRate) out.sampleRate = probe.sampleRate;
    if (probe.bytes > 0) out.sizeHint = probe.bytes;
    if (Number(track.durationMs || 0) > 0) out.durationMs = Math.round(Number(track.durationMs));
    saveRec(track, out);
    return out;
  }
  // Monochrome (same Tidal catalogue as Tido) used by Tido-Bridge-Revera as fallback.
  function monoSearch(q, deadline) {
    for (var i = 0; i < MONO_BASES.length; i++) {
      var base = MONO_BASES[i];
      if (cooled('mono:' + base) || deadline - Date.now() < 1200) continue;
      var r = httpJson(base + '/search/tracks?' + query({ q: q, limit: 12 }), deadline, null, 2000);
      if (r.status === 401 || r.status === 403 || r.status === 429 || r.status >= 500 || r.status === 0) {
        coolDown('mono:' + base, 300000); continue;
      }
      if (!r.data) continue;
      return { base: base, tracks: Object.prototype.toString.call(r.data.tracks) === '[object Array]' ? r.data.tracks : [] };
    }
    return null;
  }
  function monoResolve(track, deadline, prefetched) {
    if (cooled('mono')) return null;
    if (deadline - Date.now() < 900) return null;
    var res = null;
    if (prefetched) {
      if (prefetched.tracks && prefetched.tracks.length) res = prefetched;
      else if (clean(track.isrc) && deadline - Date.now() > 2200) res = monoSearch(clean(track.isrc), deadline);
    } else {
      res = monoSearch(queryOf(track), deadline);
      if (!res && clean(track.isrc)) res = monoSearch(clean(track.isrc), deadline);
    }
    if (!res || !res.tracks.length) return null;
    var wantIsrc = clean(track.isrc).toUpperCase(), match = null;
    if (wantIsrc) {
      for (var i = 0; i < res.tracks.length; i++) {
        if (String(res.tracks[i].isrc || '').toUpperCase() === wantIsrc && res.tracks[i].playable !== false) { match = res.tracks[i]; break; }
      }
    }
    if (!match) {
      var mapped = res.tracks.map(function (it) {
        return {
          id: String(it.id || it.trackId || ''), title: String(it.title || ''),
          artist: (it.artistNames || []).join(' '), album: '',
          duration: Math.round((Number(it.duration) || 0) / 1000), isrc: it.isrc || ''
        };
      }).filter(function (it) { return it.id && it.title; });
      var found = pick(track, mapped);
      if (found.length) {
        var fid = String(found[0].item.id);
        for (var k = 0; k < mapped.length; k++) if (mapped[k].id === fid) { match = res.tracks[k] || null; break; }
      }
    }
    if (!match || !match.trackId) return null;
    var url = res.base + '/track/' + encodeURIComponent(match.trackId);
    if (deadline - Date.now() < 900) return null;
    var head = request(url, deadline, { 'Range': 'bytes=0-63', 'Accept': '*/*' }, 1500);
    if (!head) return null;
    if (head.status === 401 || head.status === 403) { coolDown('mono', 600000); return null; }
    if (head.status !== 206 && head.status !== 200) return null;
    var body = typeof head.body === 'string' ? head.body : '';
    var info = flacInfo(body);
    var codec = info ? 'flac' : (body.substring(4, 8) === 'ftyp' ? 'aac' : '');
    if (!codec) return null;
    // Slow hosts (tracks.monochrome.st) cap each connection below what a hi-res FLAC needs:
    // refuse an address that would stall the player instead of returning it.
    var crHead = hdr(head, 'content-range'), mtHead = /\/(\d+)\s*$/.exec(crHead);
    var totalBytes = mtHead ? Number(mtHead[1]) : Number(hdr(head, 'content-length') || 0);
    if (slowHostRefuse(url, totalBytes, track, info)) {
      try { myspoti.log('[NC-TIDO] skip slow host codec=' + codec + ' bytes=' + (totalBytes || 0)); } catch (ignored) {}
      return null;
    }
    var out = {
      url: url, codec: codec, format: codec, provider: 'Monochrome',
      isrcMatched: !!(wantIsrc && String(match.isrc || '').toUpperCase() === wantIsrc),
      expiresInMs: 10 * 60 * 1000
    };
    if (info) { out.bitDepth = info.bitDepth; out.sampleRate = info.sampleRate; }
    if (Number(track.durationMs || 0) > 0) out.durationMs = Math.round(Number(track.durationMs));
    saveRec(track, out);
    return out;
  }
  // First-stage fallback searches (NetEase, Monochrome, GD Studio): one http.all batch when
  // the host supports it, so the slowest search does not add to the others' time.
  function fallbackPrefetch(track, lossy, deadline) {
    if (!(hasFeature('http.all') && typeof myspoti.http.all === 'function')) return null;
    var left = deadline - Date.now();
    if (left < 1500) return null;
    var q = queryOf(track);
    if (!q) return null;
    var reqs = [], meta = [];
    var laneMs = Math.max(1400, Math.min(2400, Math.floor(left / 2)));
    function add(kind, base, url, headers, ms) {
      reqs.push({
        url: url, headers: Object.assign({ 'User-Agent': UA }, headers || {}),
        timeout: Math.max(1200, Math.min(ms, laneMs))
      });
      meta.push({ kind: kind, base: base });
    }
    if (!cooled('ne:' + NE_SEARCH)) {
      add('ne', '', NE_SEARCH + '?' + query({ s: q, type: 1, limit: 5, offset: 0 }), { 'Referer': 'https://music.163.com/' }, 3000);
    }
    for (var i = 0; i < MONO_BASES.length; i++) {
      var mb = MONO_BASES[i];
      if (cooled('mono:' + mb)) continue;
      add('mono', mb, mb + '/search/tracks?' + query({ q: q, limit: 12 }), null, 2000);
      break;
    }
    if (!lossy && !gdHeld()) {
      add('gd', '', GD_BASE + '?' + query({ types: 'search', source: 'netease', name: q, count: 10, pages: 1 }), null, 3000);
    }
    if (typeof NC_RATE !== 'undefined') {
      var keepReq = [], keepMeta = [];
      for (var ri = 0; ri < reqs.length; ri++) {
        if (NC_RATE.allow(reqs[ri].url)) { keepReq.push(reqs[ri]); keepMeta.push(meta[ri]); }
      }
      reqs = keepReq; meta = keepMeta;
    }
    if (reqs.length < 2) return null;
    var answers;
    try { answers = myspoti.http.all(reqs); } catch (e) { return null; }
    if (!answers || !answers.length) return null;
    function jsonOf(r) {
      if (!r || r.error || r.ok === false) return null;
      var st = Number(r.status) || 0;
      if (st >= 400 || st === 0) return null;
      try {
        var v = typeof r.json === 'function' ? r.json() : (typeof r.body === 'string' ? JSON.parse(r.body) : r.body);
        return v && typeof v === 'object' ? v : null;
      } catch (e) { return null; }
    }
    var out = {};
    for (var j = 0; j < meta.length; j++) {
      var m = meta[j], ans = answers[j];
      if (ans && typeof NC_RATE !== 'undefined') NC_RATE.observe(reqs[j].url, Number(ans.status) || 0, ans.headers);
      if (m.kind === 'ne') out.ne = jsonOf(ans);
      else if (m.kind === 'gd') {
        var gst = Number(ans && ans.status) || 0;
        if (gst >= 500 || gst === 0) coolDown('gd', 300000);
        var g = jsonOf(ans);
        out.gd = Object.prototype.toString.call(g) === '[object Array]' ? g : null;
      } else if (m.kind === 'mono') {
        var st = Number(ans && ans.status) || 0;
        if (st === 401 || st === 403 || st === 429 || st >= 500 || st === 0) coolDown('mono:' + m.base, 300000);
        var d = jsonOf(ans);
        out.mono = { base: m.base, tracks: d && Object.prototype.toString.call(d.tracks) === '[object Array]' ? d.tracks : [] };
      }
    }
    return out;
  }
  // Monochrome caps each connection: hi-res or high-bitrate FLAC is refused on that host.
  var SLOW_HOSTS = /(?:^|\.)monochrome\.st$/i, SLOW_HOST_MAX_KBPS = 2400;
  function slowHostRefuse(url, bytes, track, info) {
    var m = /^https:\/\/([^/?#]+)/i.exec(String(url || ''));
    if (!m || !SLOW_HOSTS.test(m[1].toLowerCase())) return false;
    if (info && (Number(info.bitDepth) > 16 || Number(info.sampleRate) > 48000)) return true;
    var total = Number(bytes) || 0, dur = Number(track && track.durationMs || 0) / 1000;
    if (!(total > 0) || !(dur > 1)) return false;
    return total * 8 / 1000 / dur > SLOW_HOST_MAX_KBPS;
  }
  function resolveTido(cfg, track, deadline) {
    var key = 'tido:' + cfg.base;
    var lossy = cfg.lossy === true;
    var rec = cachedRec(track, lossy);
    if (rec) return rec;
    // Rest for the whole Tido lane after a failed pass with the Tido host itself in outage:
    // with every fallback dead the lane only costs 1-3 s on each song.
    // Host outage: only the Tido manifest request is skipped (coolDown(key)). The fallbacks
    // (NetEase/Meting, Monochrome, GD Studio) still answer FLAC when Tido is 403, as
    // Tido-Bridge-Revera does. Rest them 60 s (not 5 min) only when a whole pass failed.
    var _tmissKey = 'tido_miss_v1';
    var _ttrackId = clean(track.isrc)
      ? ('isrc:' + clean(track.isrc).toLowerCase())
      : (tidyTitle(track.title) + '|' + firstArtist(track) + '|' + Number(track.durationMs || 0)).toLowerCase();
    if (!(track && track._nalivyRefresh === true)) {
      if (missActive(_tmissKey, _ttrackId)) return null;
    }
    var tidoStart = Date.now();
    // 1) Tido manifest endpoint, when it is not cooling down.
    // Personal manifest links (hi-res / lossless / AAC) are tried in order.
    var tidoBases = (cfg.bases && cfg.bases.length) ? cfg.bases : [cfg.base];
    for (var tb = 0; tb < tidoBases.length && deadline - Date.now() > 900; tb++) {
      var base = tidoBases[tb];
      var bkey = 'tido:' + base;
      if (cooled(bkey)) continue;
      var q = queryOf(track);
      if (q || clean(track.isrc)) {
        var search = httpJson(base + '/search?' + query({
          q: q || clean(track.isrc), quality: cfg.tiers[0], exactQuality: 'false',
          videosEnabled: 'false', hideExplicit: 'false'
        }), deadline, null, 2500);
        if (!search.data || !search.data.tracks) {
          // Only a real outage (403, 429, 5xx, no answer) sets Tido aside; a valid
          // catalogue without a match is a normal miss and must not arm a cooldown.
          var st = Number(search.status) || 0;
          if (st === 403 || st === 429 || st >= 500 || st === 0) {
            coolDown(bkey, coolAfter(st, search, 300000));
          }
        } else {
          var matches = pick(track, search.data.tracks);
          for (var m = 0; m < matches.length && m < 3 && deadline - Date.now() > 900; m++) {
            for (var i = 0; i < cfg.tiers.length && deadline - Date.now() > 900; i++) {
              var stream = httpJson(base + '/stream/' + encodeURIComponent(matches[m].item.id) + '?' + query({
                quality: cfg.tiers[i], exactQuality: 'false', videosEnabled: 'false', hideExplicit: 'false'
              }), deadline, null, 2500);
              if (stream.status === 429) { coolDown(bkey, coolAfter(429, stream)); return null; }
              if (!stream.data) continue;
              var media = mediaFrom(cfg.provider, stream.data, matches[m], track);
              if (!media) continue;
              // Light range probe on the direct Tido stream (64 bytes, FLAC magic, length guard).
              if (deadline - Date.now() < 900) continue;
              var tprobe = probeFile(media.url, track, deadline);
              if (!tprobe) {
                try { myspoti.log('[NC-TIDO] probe=reject codec=' + media.codec); } catch (ignored) {}
                continue;
              }
              if (!lossy && (media.codec !== 'flac' || tprobe.codec !== 'flac')) continue;
              if (lossy && (media.codec === 'flac' || tprobe.codec === 'flac')) continue;
              if (tprobe.codec && tprobe.codec !== media.codec) continue;
              if (media.codec === 'flac') {
                if (tprobe.bitDepth) media.bitDepth = Math.round(tprobe.bitDepth);
                if (tprobe.sampleRate) media.sampleRate = Math.round(tprobe.sampleRate);
              }
              return media;
            }
          }
        }
      }
    }
    // 2) Fallbacks from Tido-Bridge-Revera 1.3.1: NetEase direct + Meting first (fast, ~1.6-2.7 s),
    //    then Monochrome, then GD Studio. Meting is the fastest HQ source, so try it before Monochrome.
    if (deadline - Date.now() < 600) {  return null; }
    // Run the NetEase, Monochrome and GD searches together when the host supports http.all.
    // First Available skips that speculative batch and asks each fallback only if needed.
    var prefetched = firstAvailable() ? null : fallbackPrefetch(track, lossy, deadline);
    var ne = fallbackNetEase(lossy, track, deadline, prefetched ? prefetched.ne : undefined);
    if (ne) {
      try { myspoti.log('[NC-TIDO] result=found via=netease-meting ms=' + (Date.now() - tidoStart)); } catch (ignored) {}
      return ne;
    }
    if (deadline - Date.now() < 600) {  try { myspoti.log('[NC-TIDO] result=miss ms=' + (Date.now() - tidoStart) + ' reason=budget'); } catch (ignored) {} return null; }
    var mono = monoResolve(track, deadline, prefetched ? prefetched.mono : null);
    if (mono) {
      try { myspoti.log('[NC-TIDO] result=found via=monochrome ms=' + (Date.now() - tidoStart)); } catch (ignored) {}
      return mono;
    }
    if (!lossy) {
      var gd = fallbackGd(track, deadline, prefetched ? prefetched.gd : undefined);
      if (gd) { try { myspoti.log('[NC-TIDO] result=found via=gdstudio ms=' + (Date.now() - tidoStart)); } catch (ignored) {} return gd; }
    }
    missMark(_tmissKey, _ttrackId);
    
    try { myspoti.log('[NC-TIDO] result=miss ms=' + (Date.now() - tidoStart) + (cooled(key) ? ' host-outage' : '')); } catch (ignored) {}
    return null;
  }
  /* ── Neptune (Nalivy Neptune): FLAC + MP3 catalog of TheNewGessiko / Nayelina.
     catalog.json is public (~27 KB) at https://thenewgessiko.duckdns.org/flac/catalog.json.
     The lane answers only for those artists; every other track is an instant miss (no network). */
  var NEPTUNE_ROOT = 'https://thenewgessiko.duckdns.org/';
  var NEPTUNE_CATALOG = NEPTUNE_ROOT + 'flac/catalog.json';
  var NEPTUNE_ARTIST_KEYS = { 'thenewgessiko': 1, 'nayelina': 1, 'the profh3t': 1 };
  var NEPTUNE_CACHE = { at: 0, list: null };
  var NEPTUNE_STORE = 'nc_neptune_catalog_v1', NEPTUNE_MEM_MS = 600000, NEPTUNE_DISK_MS = 43200000;
  function neptuneSlim(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it || !it.title) continue;
      var url = it.url || (it.streams && it.streams.flac);
      if (!url) continue;
      out.push([String(it.isrc || ''), String(it.title || ''), String(it.artist || it.albumArtist || ''), String(url),
        Number(it.duration || 0) || 0, Number(it.bitDepth || 0) || 0, Number(it.sampleRate || 0) || 0]);
    }
    return out;
  }
  function neptuneWider(rows) {
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r || r.length < 4) continue;
      out.push({ isrc: r[0], title: r[1], artist: r[2], url: r[3], duration: r[4], bitDepth: r[5], sampleRate: r[6] });
    }
    return out;
  }
  function neptuneStored() {
    try {
      var v = myspoti.storage.get(NEPTUNE_STORE), now = Date.now();
      if (v && v.rows && now - Number(v.at || 0) >= 0 && now - Number(v.at || 0) <= NEPTUNE_DISK_MS) {
        var list = neptuneWider(v.rows);
        if (list.length) return { at: Number(v.at), list: list };
      }
    } catch (ignored) {}
    return null;
  }
  function neptuneKey(s) {
    return fixText(String(s == null ? '' : s)).toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function neptuneWanted(track) {
    var raw = [artistText(track && track.artists), track && track.artist].filter(Boolean).join(',');
    return String(raw).split(/[,&/]|\bfeat\.?\b|\bft\.?\b|\bwith\b|\bx\b/i).map(neptuneKey).filter(Boolean);
  }
  // Catalog: memory (10 min), then a small compact copy in storage (12 h), then the public JSON.
  // A short network failure still uses the stored copy: the Neptune tracks keep playing.
  function neptuneCatalog(deadline) {
    var now = Date.now();
    if (NEPTUNE_CACHE.list && now - NEPTUNE_CACHE.at < NEPTUNE_MEM_MS) return NEPTUNE_CACHE.list;
    var stored = neptuneStored();
    if (stored && now - stored.at < NEPTUNE_MEM_MS) { NEPTUNE_CACHE.list = stored.list; NEPTUNE_CACHE.at = stored.at; return stored.list; }
    var left = deadline - Date.now() - 600;
    if (left >= 1000) {
      var res = httpJson(NEPTUNE_CATALOG, deadline, null, Math.min(3500, left));
      if (res && Object.prototype.toString.call(res.data) === '[object Array]') {
        NEPTUNE_CACHE.list = res.data;
        NEPTUNE_CACHE.at = Date.now();
        try { myspoti.storage.set(NEPTUNE_STORE, { at: NEPTUNE_CACHE.at, rows: neptuneSlim(res.data) }); } catch (ignored) {}
        return res.data;
      }
      try { myspoti.log('[NC-NEPTUNE] catalog miss http=' + (res ? res.status : 0) + ' left_ms=' + left); } catch (ignored) {}
    }
    if (stored) { NEPTUNE_CACHE.list = stored.list; NEPTUNE_CACHE.at = stored.at; return stored.list; }
    return null;
  }
  function neptuneUrl(u) {
    var s = String(u || '');
    return /^https:\/\/thenewgessiko\.duckdns\.org\/flac\/[A-Z]{2}[A-Z0-9]{3}[0-9]{7}\.flac$/.test(s) ? s : '';
  }
  function resolveNeptune(track, deadline) {
    var t0 = Date.now();
    if (!track || !track.title) return null;
    var wanted = neptuneWanted(track);
    var inCatalog = false;
    for (var wa = 0; wa < wanted.length; wa++) if (NEPTUNE_ARTIST_KEYS[wanted[wa]]) inCatalog = true;
    if (!inCatalog) {
      try { myspoti.log('[NC-NEPTUNE] result=miss artist-not-in-catalog ms=' + (Date.now() - t0)); } catch (ignored) {}
      return null;
    }
    var list = neptuneCatalog(deadline);
    if (!list) {
      try { myspoti.log('[NC-NEPTUNE] result=miss catalog-unavailable ms=' + (Date.now() - t0)); } catch (ignored) {}
      return null;
    }
    var wantIsrc = clean(track.isrc).toUpperCase();
    var wantTitle = neptuneKey(track.title);
    var wantDur = Number(track.durationMs || 0) || 0;
    var best = null, bestScore = -1;
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it || !it.title) continue;
      var url = neptuneUrl(it.url || (it.streams && it.streams.flac));
      if (!url) continue;
      var isrcSame = !!(wantIsrc && String(it.isrc || '').toUpperCase() === wantIsrc);
      if (!isrcSame) {
        if (neptuneKey(it.title) !== wantTitle) continue;
        var ca = String(it.artist || it.albumArtist || '').split(/[,&/]|\bfeat\.?\b|\bft\.?\b/i).map(neptuneKey);
        if (!ca.some(function (n) { return wanted.indexOf(n) >= 0; })) continue;
        var dur = Number(it.duration || 0) || 0;
        if (wantDur > 0 && dur > 0 && Math.abs(dur - wantDur) > 6000) continue;
      }
      var score = (isrcSame ? 4 : 0) + (wantDur > 0 && Number(it.duration) > 0 && Math.abs(Number(it.duration) - wantDur) <= 1500 ? 2 : 0);
      if (score > bestScore) { bestScore = score; best = it; }
    }
    if (!best) {
      try { myspoti.log('[NC-NEPTUNE] result=miss no-match ms=' + (Date.now() - t0)); } catch (ignored) {}
      return null;
    }
    var media = { url: neptuneUrl(best.url || (best.streams && best.streams.flac)), codec: 'flac', format: 'flac', provider: 'Nalivy Neptune', isrcMatched: bestScore >= 4 };
    var depth = Number(best.bitDepth || 0), rate = Number(best.sampleRate || 0);
    if (depth >= 8 && depth <= 32) media.bitDepth = Math.round(depth);
    if (rate >= 8000 && rate <= 768000) media.sampleRate = Math.round(rate);
    if (Number(best.duration) > 0) media.durationMs = Math.round(Number(best.duration));
    try { myspoti.log('[NC-NEPTUNE] result=found ms=' + (Date.now() - t0) + ' isrc=' + (media.isrcMatched ? '1' : '0')); } catch (ignored) {}
    return media;
  }
  /* ── Warm-up at start-up: one parallel probe batch in the status hook ──────────────
     The host calls status in the background when the extension starts (5 s budget).
     One batch there warms the connections and sets the same cooldowns the lanes use,
     so the first song does not pay a 3.8 s Tido outage or a cold NetEase search. */
  var WARM_DONE = false;
  function warm(flags) {
    flags = flags || {};
    if (WARM_DONE) return null;
    WARM_DONE = true;
    if (!(hasFeature('http.all') && typeof myspoti.http.all === 'function')) return { log: 'skip no-http.all', slow: [], coldStart: true };
    var t0 = Date.now(), reqs = [], kinds = [];
    function add(kind, url, ms) {
      reqs.push({ url: url, headers: { 'User-Agent': UA, 'Accept': 'application/json' }, timeout: ms });
      kinds.push(kind);
    }
    if (flags.deezer) add('deezer', DEEZER_HQ.bases[0] + '/search?' + query({ q: 'warmup' }), 2500);
    if (flags.tido) add('tido', TIDO_HQ.base + '/search?' + query({ q: 'warmup', quality: 'HIRES', exactQuality: 'false', videosEnabled: 'false', hideExplicit: 'false' }), 2500);
    if (flags.netease) add('netease', NE_SEARCH + '?' + query({ s: 'warmup', type: 1, limit: 1, offset: 0 }), 2000);
    if (flags.neptune) add('neptune', NEPTUNE_CATALOG, 2000);
    if (!reqs.length) return { log: 'skip no-sources', slow: [], coldStart: true };
    if (typeof NC_RATE !== 'undefined') {
      var keepW = [], keepK = [];
      for (var wi = 0; wi < reqs.length; wi++) {
        if (NC_RATE.allow(reqs[wi].url)) { keepW.push(reqs[wi]); keepK.push(kinds[wi]); }
      }
      reqs = keepW; kinds = keepK;
      if (!reqs.length) return { log: 'skip rate-limit', slow: [], coldStart: true };
    }
    var answers = [];
    try {
      if (reqs.length === 1) {
        var one = myspoti.http.get(reqs[0].url, { headers: reqs[0].headers, timeout: reqs[0].timeout });
        answers = [one];
      } else {
        answers = myspoti.http.all(reqs) || [];
      }
    } catch (e) { answers = []; }
    var now = Date.now(), rows = [], slow = [], tKey = 'tido:' + TIDO_HQ.base;
    var statusByKind = {};
    for (var i = 0; i < kinds.length; i++) {
      var kind = kinds[i], r = answers[i], st = Number(r && (r.status || r.statusCode)) || 0;
      if (r && typeof NC_RATE !== 'undefined') NC_RATE.observe(reqs[i].url, st, r.headers);
      var ok = !!(r && !r.error && r.ok !== false && st >= 200 && st < 400);
      statusByKind[kind] = { ok: ok, st: st, r: r };
      rows.push(kind + '=' + (ok ? String(st) : (st ? 'http' + st : 'timeout')));
    }
    // Cold start: if no probe answered, the device/network is not ready yet. Do not
    // mark lanes as bad or cool hosts down on a cold start: the next song would lose
    // the FLAC lanes (Tido/NetEase) for nothing.
    var anyOk = Object.keys(statusByKind).some(function (k) { return statusByKind[k].ok; });
    Object.keys(statusByKind).forEach(function (kind) {
      var info = statusByKind[kind], st = info.st, r = info.r, ok = info.ok;
      // A host that returned no HTTP status (pure timeout) during a cold start
      // (no probe answered) is not trusted: do not cool it down or mark it bad.
      var hostAnswered = (st > 0) || anyOk;
      if (!hostAnswered) return;
      if (kind === 'deezer') {
          if (!ok) { coolDown('deezer:' + DEEZER_HQ.bases[0], st === 429 ? coolAfter(429, r, 60000) : 300000); slow.push('deezer-hq'); slow.push('deezer-lossy'); }
        } else if (kind === 'tido') {
          if (!ok) { coolDown(tKey, st === 429 ? coolAfter(429, r, 300000) : 300000); slow.push('tido-hq'); }
        } else if (kind === 'neptune' && ok) {
          try {
            var body = typeof r.json === 'function' ? r.json() : (typeof r.body === 'string' ? JSON.parse(r.body) : r.body);
            if (Object.prototype.toString.call(body) === '[object Array]') {
              NEPTUNE_CACHE.list = body; NEPTUNE_CACHE.at = now;
              try { myspoti.storage.set(NEPTUNE_STORE, { at: now, rows: neptuneSlim(body) }); } catch (ignored) {}
            }
          } catch (ignored) {}
        }
      });
    return { log: 'took=' + (Date.now() - t0) + 'ms ' + rows.join(' ') + (anyOk ? '' : ' cold-start'), slow: slow, coldStart: !anyOk };
  }
  // ── Arcod HQ lane (arcod.xyz, public server, no token) ───────────────────────────
  // Search /api/search?q= then /api/player/stream/<id>?quality=27 (Hi-Res) and 7 (CD).
  // Same recording matcher as the other bridges; cooldown shares nc_bridge_cool_v1.
  function resolveArcod(track, deadline) {
    var arcodStart = Date.now();
    if (cooled('arcod')) { try { myspoti.log('[NC-ARCOD] result=cooldown'); } catch (ignored) {} return null; }
    if (deadline - Date.now() < 1800) return null;
    function itemsOf(body) {
      var d = body && body.data || body || {};
      var t = d.tracks || d.items || d.results || [];
      if (t && t.items) t = t.items;
      return Object.prototype.toString.call(t) === '[object Array]' ? t : [];
    }
    function artistOf(it) {
      var a = it && (it.performer || it.artist || it.artists || it.artistNames || '');
      if (typeof a === 'string') return a;
      if (Object.prototype.toString.call(a) === '[object Array]') {
        return a.map(function (x) { return typeof x === 'string' ? x : (x && x.name) || ''; }).filter(Boolean).join(' ');
      }
      return a && a.name || '';
    }
    var rows = null;
    var tries = [queryOf(track), queryTight(track)];
    for (var s = 0; s < tries.length && !rows; s++) {
      var q = clean(tries[s]);
      if (!q || (s > 0 && q === clean(tries[0]))) continue;
      if (deadline - Date.now() < 1800) break;
      var search = httpJson('https://arcod.xyz/api/search?' + query({ q: q, limit: 20 }), deadline, null, 2300);
      if (!search.data) {
        var st = Number(search.status) || 0;
        if (st === 429) { coolDown('arcod', coolAfter(429, search, 60000)); break; }
        if (st === 401 || st === 403 || st >= 500 || st === 0) { coolDown('arcod', coolAfter(st, search, 300000)); break; }
        continue;
      }
      rows = itemsOf(search.data);
    }
    if (!rows || !rows.length) {
      try { myspoti.log('[NC-ARCOD] result=miss stage=search ms=' + (Date.now() - arcodStart)); } catch (ignored) {}
      return null;
    }
    var normalized = [];
    for (var i = 0; i < rows.length && i < 20; i++) {
      var it = rows[i];
      if (!it || it.id == null || !(it.title || it.name)) continue;
      normalized.push({
        id: String(it.id), title: String(it.title || it.name), artist: artistOf(it),
        album: typeof it.album === 'string' ? it.album : (it.album && it.album.title) || '',
        duration: Number(it.duration || 0), isrc: it.isrc || it.isrcCode || '',
        version: it.version || it.title_version || ''
      });
    }
    var matches = pick(track, normalized);
    if (!matches.length) {
      try { myspoti.log('[NC-ARCOD] result=miss stage=match candidates=' + normalized.length + ' ms=' + (Date.now() - arcodStart)); } catch (ignored) {}
      return null;
    }
    var qualities = ['27', '7'];
    var bad = {};
    for (var m = 0; m < matches.length && m < 3 && deadline - Date.now() > 900; m++) {
      if (bad.stream) break;
      var id = matches[m].item.id;
      for (var qi = 0; qi < qualities.length && deadline - Date.now() > 900; qi++) {
        var quality = qualities[qi];
        var stream = httpJson('https://arcod.xyz/api/player/stream/' + encodeURIComponent(id) + '?' + query({ quality: quality }), deadline, null, 3000);
        if (stream.status === 429) { coolDown('arcod', coolAfter(429, stream)); bad.stream = true; break; }
        if (stream.status === 401 || stream.status === 403 || stream.status >= 500 || stream.status === 0) { coolDown('arcod', coolAfter(stream.status, stream, 300000)); bad.stream = true; break; }
        var d = stream.data;
        if (!d || !d.url) continue;
        if (d.encrypted === true || d.sample === true || d.preview === true) continue;
        if (/\.mpd(?:[?#]|$)/i.test(String(d.url))) continue;
        var mime = clean(d.mimeType || d.mime_type || '').toLowerCase();
        if (mime && mime.indexOf('audio/flac') < 0) continue;
        var url = allowedUrl(d.url, 'Arcod');
        if (!url) continue;
        var out = { url: url, codec: 'flac', format: 'flac', provider: 'Arcod', isrcMatched: matches[m].isrcMatched === true };
        var depth = Number(d.bitDepth || 0), rate = Number(d.sampleRate || 0);
        if (depth >= 8 && depth <= 32) out.bitDepth = Math.round(depth);
        if (rate >= 8000 && rate <= 768000) out.sampleRate = Math.round(rate);
        var at = Number(d.expiresAt || 0) || 0;
        out.expiresInMs = at > 0 ? Math.max(0, Math.min(600000, Math.round(at * 1000 - Date.now() - 15000))) : 300000;
        var dur = Number(track && track.durationMs || 0);
        if (dur > 0) out.durationMs = Math.round(dur);
        // Light range probe on the direct Arcod stream: require real FLAC bytes.
        var aprobe = probeFile(url, track, deadline);
        if (!aprobe || aprobe.codec !== 'flac') {
          try { myspoti.log('[NC-ARCOD] probe=reject quality=' + quality); } catch (ignored) {}
          continue;
        }
        if (aprobe.bitDepth) out.bitDepth = Math.round(aprobe.bitDepth);
        if (aprobe.sampleRate) out.sampleRate = Math.round(aprobe.sampleRate);
        try { myspoti.log('[NC-ARCOD] result=found quality=' + quality + ' ms=' + (Date.now() - arcodStart)); } catch (ignored) {}
        return out;
      }
    }
    try { myspoti.log('[NC-ARCOD] result=miss stage=stream ms=' + (Date.now() - arcodStart)); } catch (ignored) {}
    return null;
  }

  // ── Stash Tidal relay: Tidal catalogue (FLAC up to Hi-Res via DASH, AAC 320) ──────
  // Public defaults: shared token and signing key shipped in the Stash Tidal Relay
  // extension manifest. Streams are signed per install (free quota: 300 lossless/day).
  // HQ lane: signed app lane (signed MPD URL, MPD fetched inline), then unsigned MSE lane.
  // Lossy lane: unsigned AAC 320 lane. Nothing is logged with tokens or signed URLs.
  var STASH_BASE = 'https://stash-addon-tidal.stash-addons.workers.dev';
  var STASH_TOKEN = '7f36c37abcab2764dd0ece4ff9dd306494bc584472743611e5a381e604612418';
  var STASH_KEY = '55d63668c70e1e10c016cd0dbdbff710ba1f3d011957270e02b2e962490dd8c6';
  function stashHex(n) {
    var s = '';
    for (var i = 0; i < n; i++) s += '0123456789abcdef'.charAt(Math.floor(Math.random() * 16));
    return s;
  }
  function stashInstallId() {
    try {
      var v = myspoti.storage.get('nc_stash_install_v1');
      if (typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v)) return v;
    } catch (ignored) {}
    var id = stashHex(8) + '-' + stashHex(4) + '-' + stashHex(4) + '-' + stashHex(4) + '-' + stashHex(12);
    try { myspoti.storage.set('nc_stash_install_v1', id); } catch (ignored) {}
    return id;
  }
  function stashClockOffset() {
    try {
      var v = myspoti.storage.get('nc_stash_clock_v1');
      return typeof v === 'number' && isFinite(v) ? v : 0;
    } catch (ignored) { return 0; }
  }
  function stashLearnClock(response) {
    var server = parseInt(hdr(response, 'x-stash-server-time'), 10);
    if (!isFinite(server) || server <= 0) return false;
    var off = server - Math.floor(Date.now() / 1000);
    if (Math.abs(off) > 86400) return false;
    try { myspoti.storage.set('nc_stash_clock_v1', off); } catch (ignored) {}
    return true;
  }
  function stashSignHeaders(payload) {
    var h = {};
    if (typeof myspoti.util.hmacSha256 !== 'function') return h;
    var ts = String(Math.floor(Date.now() / 1000) + stashClockOffset());
    var install = stashInstallId();
    h['X-Stash-Install'] = install;
    h['X-Stash-Ts'] = ts;
    h['X-Stash-Auth'] = myspoti.util.hmacSha256(STASH_KEY, install + ':' + payload + ':' + ts);
    return h;
  }
  function stashHeaders(extra) {
    var h = { 'X-Access-Token': STASH_TOKEN };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  function stashRows(res, rows, seen) {
    var list = res && res.data && res.data.tracks;
    if (Object.prototype.toString.call(list) !== '[object Array]') return;
    for (var i = 0; i < list.length && i < 60; i++) {
      var row = list[i];
      if (!row || !row.id || !row.title || seen[row.id]) continue;
      seen[row.id] = true;
      rows.push(row);
    }
  }
  function stashExpires(data) {
    var exp = Number(data && data.expiresAt || 0) || 0;
    if (!exp && data && data.url) {
      var m = /[?&]exp=(\d{6,})/.exec(String(data.url));
      if (m) exp = Number(m[1]);
    }
    return exp > 0 ? Math.max(0, Math.min(600000, Math.round(exp * 1000 - Date.now() - 15000))) : 300000;
  }
  function resolveStash(track, deadline, lossy) {
    if (!track || !track.title || deadline - Date.now() < 1200) return null;
    var key = 'stash-tidal';
    if (cooled(key)) return null;
    var queries = [];
    var isrc = clean(track.isrc);
    if (isrc) queries.push(isrc);
    var q = queryOf(track);
    if (q && q !== isrc) queries.push(q);
    if (!queries.length) return null;
    var rows = [], seen = {}, status = 0, headers = null;
    function search(text) {
      var res = httpJson(STASH_BASE + '/search?' + query({ q: text, limit: 30 }), deadline, stashHeaders(), 2500);
      status = Number(res.status) || 0;
      headers = res.headers;
      if (status === 200) stashRows(res, rows, seen);
      return status;
    }
    for (var qi = 0; qi < queries.length && deadline - Date.now() > 900; qi++) {
      var st = search(queries[qi]);
      if (st === 401 || st === 403) { coolDown(key, 900000); return null; }
      if (st === 429) { coolDown(key, coolAfter(429, { headers: headers }, 60000)); return null; }
      if (st >= 500 || st === 0) { coolDown(key, 120000); return null; }
      if (pick(track, rows).length) break;
    }
    var matches = pick(track, rows);
    if (!matches.length && rows.length && deadline - Date.now() > 1600) {
      var titleOnly = clean(track.title);
      if (titleOnly) {
        var st2 = search(titleOnly);
        if (st2 === 401 || st2 === 403) { coolDown(key, 900000); return null; }
        if (st2 === 429) { coolDown(key, coolAfter(429, { headers: headers }, 60000)); return null; }
        matches = pick(track, rows);
      }
    }
    if (!matches.length) {
      try { myspoti.log('[NC-STASH] result=miss stage=match rows=' + rows.length); } catch (ignored) {}
      return null;
    }
    for (var m = 0; m < matches.length && m < 3 && deadline - Date.now() > 900; m++) {
      var tid = matches[m].item.id;
      if (lossy) {
        var la = httpJson(STASH_BASE + '/stream/' + encodeURIComponent(tid) + '?aac=only', deadline, stashHeaders(), 3000);
        if (la.status === 429) { coolDown(key, coolAfter(429, la, 60000)); return null; }
        if (la.status === 401 || la.status === 403) { coolDown(key, 900000); return null; }
        if (!la.data || !la.data.url) continue;
        var aurl = allowedUrl(la.data.url, 'Stash Tidal');
        if (!aurl) continue;
        var aout = { url: aurl, codec: 'aac', format: 'm4a', provider: 'Stash Tidal', isrcMatched: matches[m].isrcMatched === true };
        aout.expiresInMs = stashExpires(la.data);
        var adur = Number(track && track.durationMs || 0);
        if (adur > 0) aout.durationMs = Math.round(adur);
        try { myspoti.log('[NC-STASH] result=found lane=aac codec=aac'); } catch (ignored) {}
        return aout;
      }
      var signed = typeof myspoti.util.hmacSha256 === 'function' && typeof myspoti.util.base64Encode === 'function';
      if (typeof myspoti.util.base64Encode !== 'function') return null;
      var lanes = signed ? ['app', 'mse'] : ['mse'];
      for (var li = 0; li < lanes.length && deadline - Date.now() > 700; li++) {
        var lane = lanes[li];
        var streamUrl = STASH_BASE + '/stream/' + encodeURIComponent(tid) + (lane === 'mse' ? '?web=mse' : '');
        var streamHeaders = lane === 'mse' ? stashHeaders() : stashHeaders(stashSignHeaders(tid));
        var sr = httpJson(streamUrl, deadline, streamHeaders, 3500);
        if (sr.status === 401 && lane === 'app' && stashLearnClock(sr) && deadline - Date.now() > 900) {
          sr = httpJson(streamUrl, deadline, stashHeaders(stashSignHeaders(tid)), 3500);
        }
        if (sr.status === 429) { coolDown(key, coolAfter(429, sr, 60000)); break; }
        if (sr.status === 401 || sr.status === 403) { coolDown(key, 900000); break; }
        if (!sr.data) continue;
        var d = sr.data;
        var mpd = '';
        if (lane === 'mse') {
          if (typeof d.mpd === 'string' && d.mpd.indexOf('<MPD') >= 0) mpd = d.mpd;
        } else if (d.url) {
          var mpdUrl = allowedUrl(d.url, 'Stash Tidal');
          if (mpdUrl) {
            var raw = request(mpdUrl, deadline, {}, 3000);
            if (raw && raw.ok && typeof raw.body === 'string' && raw.body.indexOf('<MPD') >= 0) mpd = raw.body;
          }
        }
        if (!mpd) continue;
        var out = {
          manifest: myspoti.util.base64Encode(mpd),
          codec: 'flac', format: 'dash-flac', provider: 'Stash Tidal',
          isrcMatched: matches[m].isrcMatched === true
        };
        var depth = Number(d.bitDepth || 0), rate = Number(d.sampleRate || 0);
        if (depth >= 8 && depth <= 32) out.bitDepth = Math.round(depth);
        if (rate >= 8000 && rate <= 768000) out.sampleRate = Math.round(rate);
        out.expiresInMs = stashExpires(lane === 'app' ? d : { url: '' });
        var dur = Number(track && track.durationMs || 0);
        if (dur > 0) out.durationMs = Math.round(dur);
        try { myspoti.log('[NC-STASH] result=found lane=' + lane + ' codec=flac ' + (out.bitDepth || '') + '/' + (out.sampleRate || '')); } catch (ignored) {}
        return out;
      }
    }
    try { myspoti.log('[NC-STASH] result=miss stage=stream'); } catch (ignored) {}
    return null;
  }

  // ── Lyrics (NetEase): search the catalogue, then fetch the LRC of the best match ──
  // Output follows the host's `lyrics` hook: { provider, synced, lines:[{time,text}] }
  // or { provider, plain }. Synced lines win; plain text is used when no timestamps exist.
  function lrcParse(lrc) {
    var out = [], plain = [], seen = {};
    String(lrc || '').split(/\r?\n/).forEach(function (row) {
      var line = row, times = [], m;
      var tag = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
      while ((m = tag.exec(line))) {
        var ms = Number(m[1]) * 60000 + Number(m[2]) * 1000;
        if (m[3]) ms += Number(m[3]) * (m[3].length === 2 ? 10 : (m[3].length === 1 ? 100 : 1));
        times.push(ms);
        line = line.slice(m[0].length);
      }
      line = fixText(line).replace(/\s+/g, ' ').trim();
      if (!times.length) {
        if (/^\[(?:ar|ti|al|by|offset|length|re|ve|au|tool|kana|language)\s*:/i.test(row.trim())) return;
        if (line) plain.push(line);
        return;
      }
      if (!line) return;
      for (var i = 0; i < times.length; i++) {
        var key = times[i] + '|' + line;
        if (seen[key]) continue;
        seen[key] = 1;
        out.push({ time: times[i], text: line.slice(0, 500) });
      }
    });
    out.sort(function (a, b) { return a.time - b.time; });
    return { lines: out.slice(0, 3000), plain: plain.slice(0, 3000) };
  }
  function lyrics(track, deadline) {
    if (!track || !track.title) return null;
    deadline = Number(deadline) || (Date.now() + 6000);
    try { if (typeof NC_COUNTERS !== 'undefined') NC_COUNTERS.lyrics++; } catch (ignored) {}
    if (deadline - Date.now() < 1200) return null;
    var q = queryOf(track);
    if (!q) return null;
    var search = httpJson(NE_SEARCH + '?' + query({ s: q, type: 1, limit: 5, offset: 0 }), deadline, { 'Referer': 'https://music.163.com/' }, 3500);
    var songs = search.data && search.data.result && search.data.result.songs;
    if (!songs || !songs.length) return null;
    var best = pickNe(songs, track);
    if (!best || !/^\d{1,24}$/.test(String(best.id))) return null;
    if (deadline - Date.now() < 700) return null;
    var ly = httpJson('https://music.163.com/api/song/lyric?' + query({ id: String(best.id), lv: 1, kv: 1, tv: -1 }), deadline, { 'Referer': 'https://music.163.com/' }, 3500);
    var data = ly.data;
    if (!data) return null;
    var parsed = lrcParse(data.lrc && data.lrc.lyric);
    if (parsed.lines.length) {
      try { if (typeof NC_COUNTERS !== 'undefined') NC_COUNTERS.lyricsHit++; } catch (ignored) {}
      return { provider: 'NetEase', synced: true, lines: parsed.lines };
    }
    var plainText = parsed.plain.join('\n').trim();
    if (plainText) {
      try { if (typeof NC_COUNTERS !== 'undefined') NC_COUNTERS.lyricsHit++; } catch (ignored) {}
      return { provider: 'NetEase', plain: plainText.slice(0, 20000) };
    }
    return null;
  }

  return {
    lyrics: function (track, deadline) { return lyrics(track, deadline); },
    deezerPool: dzPoolSnapshot,
    neptune: function (track, deadline) { return resolveNeptune(track, deadline); },
    arcodHq: function (track, deadline) { return resolveArcod(track, deadline); },
    stashHq: function (track, deadline) { return resolveStash(track, deadline, false); },
    stashLossy: function (track, deadline) { return resolveStash(track, deadline, true); },
    deezerHq: function (track, deadline) { return resolveDeezer(DEEZER_HQ, track, deadline); },
    deezerLossy: function (track, deadline) { return resolveDeezer(DEEZER_LOSSY, track, deadline); },
    tidoHq: function (track, deadline) { return resolveTido(TIDO_HQ, track, deadline); },
    tidoLossy: function (track, deadline) { return resolveTido(TIDO_LOSSY, track, deadline); },
    neteaseMeting: neteaseMeting,
    parallelSearch: parallelSearchPrefetch,
    warm: warm
  };
})();

/* ── Nalivy Core layer: Deezer, Tido/Monochrome bridges (HQ FLAC + lossy), NetEase (HQ FLAC + lossy),
 *    JioSaavn (lossy AAC/MP3), YTM and YTV (lossy AAC/OPUS), Arcod (HQ FLAC lane, arcod.xyz,
 *    quality 27 then 7).
 *
 *    Modules:
 *      NC_SETTINGS  settings readers (toggles, engine choice, legacy "quality")
 *      NC_NET       network state (metered / Wi-Fi) read from the host adapter
 *      NC_ENGINES   three modes: Nuvola Adaptive, Nuvola HQ, Nuvola Lossy
 *      NC_CACHE     short-lived song address cache (bounded, expiry aware)
 *      NC_QUEUE     Smart Queue (Gastone): rolling 1+2 look-ahead
 *      NC_HOOKS     audio-source, download-source and status
 *      NC_EVENTS    queue / setting listeners
 * ─────────────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  /* ── NC_SETTINGS ─────────────────────────────────────────────────────────────────── */
  function settingRaw(key, fallback) {
    try {
      var v = myspoti.settings.get(key);
      if (v === undefined || v === null || v === '') return fallback;
      return v;
    } catch (ignored) { return fallback; }
  }
  function settingOn(key, fallback) {
    var v = settingRaw(key, null);
    if (v === null) return fallback;
    if (v === true || v === 1) return true;
    var s = String(v).toLowerCase();
    if (s === 'true' || s === '1' || s === 'on' || s === 'yes') return true;
    if (s === 'false' || s === '0' || s === 'off' || s === 'no') return false;
    return fallback;
  }
  function logLine(text) {
    try { myspoti.log('[Nalivy Core] ' + String(text).slice(0, 200)); } catch (ignored) {}
  }

  /* ── NC_NET · network state from the generic host adapter ─────────────────────────── */
  // The host exposes myspoti.network.metered (true on mobile data, false on Wi-Fi).
  function isMetered() {
    try { if (myspoti.network && typeof myspoti.network.metered === 'boolean') return myspoti.network.metered; } catch (ignored) {}
    try { if (myspoti.extension && myspoti.extension.metered === true) return true; } catch (ignored) {}
    return false;
  }

  /* ── NC_ENGINES ──────────────────────────────────────────────────────────────────── */
  var NC_ENGINES = (function () {
    // Every lane is one of the approved sources:
    //   deezer-hq    -> Deezer HQ FLAC (Eclipse personal manifests)
    //   deezer-lossy -> Deezer lossy MP3 320
    //   arcod-hq     -> Arcod HQ FLAC (arcod.xyz, public server, quality 27 then 7)
    //   tido-hq      -> Tido HQ FLAC (Hi-Res / lossless; NetEase/Meting + Monochrome fallbacks)
    //   tido-lossy   -> Tido lossy AAC/MP3
    //   netease-hq   -> NetEase HQ FLAC
    //   netease-lossy-> NetEase lossy AAC/MP3
    //   jiosaavn     -> lossy AAC/MP3
    //   youtube      -> YTM / YTV lossy AAC and OPUS
    // Three modes only:
    //   Nuvola Adaptive -> Wi-Fi: HQ (FLAC first); mobile data: Lossy only.
    //   Nuvola HQ       -> always FLAC first (Hi-Res); lossy only as rescue after the HQ window.
    //   Nuvola Lossy    -> lossy only, never FLAC.
    // NC_LANE_RANK records real latencies and moves the lane that worked to the front.
    // Fastest lanes first: Neptune is an instant miss for artists outside its catalog,
    // NetEase and Deezer FLAC answer in ~0.5-2 s; Tido (Tidal) is slow/unstable with Monochrome fallback.
    // Lossy rescue: JioSaavn answers in ~0.5-1.5 s, then NetEase, Deezer, YouTube, Tido.
    var HQ_ORDER = ['neptune', 'netease-hq', 'deezer-hq', 'arcod-hq', 'stash-hq', 'tido-hq', 'jiosaavn', 'netease-lossy', 'stash-lossy', 'deezer-lossy', 'youtube', 'tido-lossy'];
    var LOSSY_ORDER = ['jiosaavn', 'netease-lossy', 'stash-lossy', 'deezer-lossy', 'youtube', 'tido-lossy'];
    var HQ_LANES = { 'neptune': true, 'deezer-hq': true, 'arcod-hq': true, 'stash-hq': true, 'tido-hq': true, 'netease-hq': true };
    var ENGINES = {
      adaptive: {
        key: 'adaptive', label: 'Nuvola Adaptive',
        order: HQ_ORDER,
        budget: 18000, aheadBudget: 12000, saveData: false, hqWindow: 15000
      },
      hq: {
        key: 'hq', label: 'Nuvola HQ',
        order: HQ_ORDER,
        budget: 18000, aheadBudget: 12000, saveData: false, hqWindow: 16000
      },
      lossy: {
        key: 'lossy', label: 'Nuvola Lossy',
        order: LOSSY_ORDER,
        budget: 12000, aheadBudget: 8000, saveData: false, hqWindow: 0
      },
      colibri: {
        key: 'lossy', label: 'Colibrì',
        order: LOSSY_ORDER,
        budget: 12000, aheadBudget: 8000, saveData: true, hqWindow: 0
      }
    };
    var DEFAULT_CAPS = {
      neptune: 3500,
      'deezer-hq': 8000, 'deezer-lossy': 5000, 'arcod-hq': 7000, 'stash-hq': 5000, 'stash-lossy': 3500, 'tido-hq': 7000, 'tido-lossy': 4000,
      'netease-hq': 4000, 'netease-lossy': 3500, jiosaavn: 3000, youtube: 6000
    };
    var ENGINE_CAPS = {
      hq: { youtube: 9000 },
      lossy: { 'deezer-lossy': 6000, 'tido-lossy': 5000, 'netease-lossy': 5000, jiosaavn: 4500, youtube: 9000 }
    };

    // Old names stay valid: "Nuvola Smart" -> Adaptive, "Tigro · HQ" -> HQ,
    // "Whale · ricerca estesa" and "Colibrì · risparmio dati" -> Lossy.
    function normalize(value) {
      var s = String(value == null ? '' : value).toLowerCase();
      if (!s) return '';
      if (s.indexOf('lossy') >= 0 || s.indexOf('whale') >= 0 || s.indexOf('colibr') >= 0 || s.indexOf('risparm') >= 0) return 'lossy';
      if (s.indexOf('tigro') >= 0 || s.indexOf('hq') >= 0 || s.indexOf('hires') >= 0 || s.indexOf('hi-res') >= 0 || s.indexOf('lossless') >= 0 || s.indexOf('flac') >= 0) return 'hq';
      if (s.indexOf('smart') >= 0 || s.indexOf('adapt') >= 0 || s.indexOf('auto') >= 0 || s.indexOf('nuvola') >= 0) return 'adaptive';
      return '';
    }
    function baseEngine(value) {
      var key = normalize(value);
      if (key) return key;
      var q = String(settingRaw('quality', 'auto')).toLowerCase();
      if (q.indexOf('lossy') >= 0 || q.indexOf('small') >= 0) return 'lossy';
      if (q.indexOf('hq') >= 0 || q.indexOf('hi') >= 0 || q.indexOf('flac') >= 0 || q === 'cd') return 'hq';
      return 'adaptive';
    }
    // Nuvola Adaptive follows the network only when adaptiveSwitch is on (default on):
    // Wi-Fi = HQ (FLAC first), mobile data = Lossy. With adaptiveSwitch off it is HQ.
    // Colibrì is the lossy data saver (old engine key, now selectable again).
    function current() {
      var raw = String(settingRaw('engine', ''));
      var key = baseEngine(raw);
      if (key === 'adaptive') return (settingOn('adaptiveSwitch', true) && isMetered()) ? ENGINES.lossy : ENGINES.hq;
      if (key === 'lossy' && /colibr/i.test(raw)) return ENGINES.colibri;
      return ENGINES[key] || ENGINES.hq;
    }
    function laneCap(lane, engine) {
      if (engine && ENGINE_CAPS[engine.key] && ENGINE_CAPS[engine.key][lane] != null) {
        return ENGINE_CAPS[engine.key][lane];
      }
      return DEFAULT_CAPS[lane] || 6000;
    }
    // Data saver (old Colibrì engine keys, kept for cache compatibility) asks NetEase for the
    // smaller lossy variant.
    function neteaseSaver(engine) {
      return !!(engine && engine.saveData);
    }
    function isHqLane(lane) { return HQ_LANES[lane] === true; }
    // The host sends the real deadline of the call (picked song: 8 s, ahead: 8-15 s,
    // foreground: 45 s). A lane must never work past it: the call would be cut and the
    // answer lost. Keep a small guard for the handoff back to the host.
    function deadlineFor(track, start, budget) {
      var end = start + budget;
      try {
        var host = Number(track && track._nalivyAudioDeadline);
        if (host > 0 && host < end) end = host - 250;
        var left = Number(track && track._nalivyAudioBudgetMs);
        if (left > 0 && start + left - 250 < end) end = start + left - 250;
      } catch (ignored) {}
      return Math.max(start, end);
    }
    return {
      current: current, normalize: normalize, laneCap: laneCap, neteaseSaver: neteaseSaver, isHqLane: isHqLane,
      deadlineFor: deadlineFor, isMetered: isMetered,
      keys: ['adaptive', 'hq', 'lossy', 'colibri']
    };
  })();

  /* ── NC_CACHE ────────────────────────────────────────────────────────────────────── */
  var NC_CACHE = (function () {
    var STORE_KEY = 'nc_audio_cache_v2';
    var TTL_MS = 30 * 60 * 1000;   // longest life of a cached address
    var LOSSY_HQ_MS = 2 * 60 * 1000; // a lossy answer in an HQ engine: short life only
    var MAX_ENTRIES = 100;         // bounded store: 100 entries, least-recently-used eviction
    var MIN_LEFT_MS = 5000;        // do not hand out an address about to expire
    var mem = null;

    function enabled() { return settingOn('cacheSongs', true); }
    function load() {
      if (mem) return mem;
      mem = {};
      try {
        var v = myspoti.storage.get(STORE_KEY);
        if (v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]') mem = v;
      } catch (ignored) {}
      return mem;
    }
    function fresh(entry, now) {
      return !!(entry && entry.answer && entry.answer.url && Number(entry.expiresAt) > now + MIN_LEFT_MS);
    }
    function prune(now) {
      var rows = load();
      Object.keys(rows).forEach(function (k) { if (!fresh(rows[k], now)) delete rows[k]; });
      return rows;
    }
    function save(rows) {
      var now = Date.now(), keys = Object.keys(rows);
      if (keys.length > MAX_ENTRIES) {
        keys.sort(function (a, b) { return Number(rows[a].at || 0) - Number(rows[b].at || 0); });
        while (keys.length > MAX_ENTRIES) delete rows[keys.shift()];
      }
      try { myspoti.storage.set(STORE_KEY, rows); }
      catch (full) {
        // Storage is 512 KB in all: keep only the newest half and try once more.
        var keep = Object.keys(rows).sort(function (a, b) { return Number(rows[b].at || 0) - Number(rows[a].at || 0); }).slice(0, 8);
        var slim = {};
        keep.forEach(function (k) { slim[k] = rows[k]; });
        mem = slim;
        try { myspoti.storage.set(STORE_KEY, slim); } catch (ignored) {}
      }
    }
    function identity(track) {
      return [
        norm(track.title), norm(track.artist || track.artists),
        Math.round(Number(track.durationMs || 0) / 1000), norm(track.isrc)
      ].join('|');
    }
    // A cached address is valid only for the same enabled sources: turning a source
    // off must not keep serving its cached answer.
    function sourceMask() {
      return ['deezer', 'arcod', 'tido', 'stash', 'netease', 'jiosaavn', 'ytm', 'ytv'].map(function (name) {
        var key = 'enable_' + name;
        return settingOn(key, true) ? '1' : '0';
      }).join('');
    }
    function keyFor(track, engineKey) {
      var raw = identity(track) + '|' + engineKey + '|' + sourceMask();
      try { return myspoti.util.sha1(raw); } catch (ignored) { return raw; }
    }
    function get(track, engineKey) {
      if (!enabled()) return null;
      var now = Date.now(), rows = prune(now), entry = rows[keyFor(track, engineKey)];
      if (!fresh(entry, now)) return null;
      // Least-recently-used eviction: a hit makes the entry the newest one.
      entry.at = now;
      var out = {}, src = entry.answer;
      Object.keys(src).forEach(function (p) { if (p !== 'expiresInMs') out[p] = src[p]; });
      out.expiresInMs = Math.max(0, Math.round(Number(entry.expiresAt) - now));
      return out;
    }
    function put(track, engineKey, answer) {
      if (!enabled() || !answer || !answer.url) return;
      var now = Date.now(), life = TTL_MS;
      if (answer.expiresInMs != null && isFinite(Number(answer.expiresInMs))) {
        life = Math.min(TTL_MS, Math.max(0, Number(answer.expiresInMs) - 4000));
      }
      // In an HQ engine a lossy answer (AAC/MP3/Opus) is only a rescue for this moment: do not
      // keep it 30 minutes, or a song that should play FLAC (e.g. Nalivy Neptune) replays lossy.
      if (engineKey === 'hq' && String(answer.codec || '') !== 'flac') life = Math.min(life, LOSSY_HQ_MS);
      if (life <= MIN_LEFT_MS) return;
      var rows = prune(now), copy = {};
      Object.keys(answer).forEach(function (p) { if (p !== 'expiresInMs') copy[p] = answer[p]; });
      rows[keyFor(track, engineKey)] = { at: now, expiresAt: now + life, answer: copy };
      // A lookup never rewrites the store: only a new answer saves it.
      save(rows);
    }
    function clear() {
      mem = {};
      try { myspoti.storage.remove(STORE_KEY); } catch (ignored) {}
    }
    function count() { return Object.keys(prune(Date.now())).length; }
    return { get: get, put: put, clear: clear, count: count, enabled: enabled, MAX: MAX_ENTRIES };
  })();

  /* ── NC_QUEUE · Smart Queue (Gastone, rolling 1+2) ────────────────────────────────── */
  var NC_QUEUE = (function () {
    var AHEAD = 3;      // at most three upcoming songs are tracked/warmed
    var next = [];      // [{ uri, title, artist }]
    function enabled() { return settingOn('smartQueue', true); }
    function keyOf(t) {
      return String((t && (t.uri || t.id)) || '') + '|' + norm(t && t.title) + '|' + norm(t && t.artist);
    }
    function setNext(list) {
      var out = [];
      if (Object.prototype.toString.call(list) === '[object Array]') {
        for (var i = 0; i < list.length && out.length < AHEAD; i++) {
          var t = list[i];
          if (!t || (!t.uri && !t.title)) continue;
          out.push({ uri: String(t.uri || ''), title: String(t.title || ''), artist: String(t.artist || '') });
        }
      }
      next = out;
    }
    function allowAhead() { return enabled(); }
    function upcoming() { return next.slice(0); }
    function depth() { return enabled() ? next.length : 0; }
    return { setNext: setNext, allowAhead: allowAhead, upcoming: upcoming, depth: depth, enabled: enabled, AHEAD: AHEAD };
  })();

  /* ── NC_LANE_RANK · smart lane order inside one engine ───────────────────────────── */
  // The engine order is the base. A lane that just answered moves to the front of that order
  // (a working HQ lane is tried first on the next song); a lane that just failed moves behind
  // the untried ones for a short while. It never drops a lane from the engine order.
  var NC_LANE_RANK = (function () {
    var good = [], bad = {}, BAD_MS = 90000, SLOW_BAD_MS = 180000, MAX_GOOD = 4;
    var STORE_KEY = 'nc_lane_bad_v1', GOOD_KEY = 'nc_lane_good_v1', GOOD_MS = 10 * 60 * 1000, loaded = false;
    // A lane that just failed stays aside also after a restart (short TTL, bounded).
    // Measured lane times stay too (10 minutes, 4 lanes): after a restart the fastest
    // lane is tried first without paying the untried order for the first songs.
    function load() {
      if (loaded) return;
      loaded = true;
      try {
        var now = Date.now();
        var v = myspoti.storage.get(STORE_KEY);
        if (v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]') {
          Object.keys(v).forEach(function (k) {
            var until = Number(v[k]);
            if (until > now && until <= now + SLOW_BAD_MS) bad[k] = until;
          });
        }
        var g = myspoti.storage.get(GOOD_KEY), seen = {};
        if (g && Object.prototype.toString.call(g) === '[object Array]') {
          g.forEach(function (row) {
            if (!row || typeof row.lane !== 'string' || seen[row.lane]) return;
            var ms = Number(row.ms), age = now - Number(row.at || 0);
            if (!(ms > 0) || age < 0 || age > GOOD_MS) return;
            seen[row.lane] = true;
            good.push({ lane: row.lane, ms: Math.max(1, Math.round(ms)) });
          });
          good = good.slice(0, MAX_GOOD);
        }
      } catch (ignored) {}
    }
    function saveBad() {
      try {
        var now = Date.now(), keys = Object.keys(bad).filter(function (k) { return bad[k] > now; });
        keys.sort(function (a, b) { return bad[a] - bad[b]; });
        var out = {};
        keys.slice(-12).forEach(function (k) { out[k] = bad[k]; });
        myspoti.storage.set(STORE_KEY, out);
      } catch (ignored) {}
    }
    function saveGood() {
      try {
        var now = Date.now(), rows = good.slice(0, MAX_GOOD).map(function (g) {
          return { lane: g.lane, ms: g.ms, at: Number(g.at) > 0 ? Number(g.at) : now };
        });
        myspoti.storage.set(GOOD_KEY, rows);
      } catch (ignored) {}
    }
    // Expected lane time (ms) before a real measurement exists.
    var SPEED = { neptune: 1500, 'netease-hq': 2500, 'deezer-hq': 2500, 'arcod-hq': 2500, 'stash-hq': 2000, 'tido-hq': 6500,
      jiosaavn: 1500, 'netease-lossy': 3000, 'deezer-lossy': 2000, youtube: 5000, 'tido-lossy': 5000 };
    function order(lanes) {
      load();
      var now = Date.now(), goodMs = {};
      good.forEach(function (g) { goodMs[g.lane] = g.ms; });
      // HQ-first engines keep HQ lanes ahead of lossy ones, but a lane that just failed
      // (full cap used) moves behind EVERY fresh lane, lossy rescue included: a dead or
      // timing-out lane must not hold the lossy answer back for 90-180 s.
      var hqFirst = lanes.length > 0 && NC_ENGINES.isHqLane(lanes[0]) === true;
      function kind(l) { var hq = NC_ENGINES.isHqLane(l) === true; return hqFirst ? (hq ? 0 : 1) : (hq ? 1 : 0); }
      // Fastest lanes in front: measured lane time when the lane answered, the expected
      // time otherwise. A slow lane that answered once no longer jumps
      // ahead of a fast untried lane (NetEase at 2.5 s); a failed lane stays behind.
      function isBad(l) { return !!(bad[l] && bad[l] > now); }
      function eta(l) { return goodMs[l] != null ? goodMs[l] : (SPEED[l] || 3000); }
      return lanes.slice().sort(function (a, b) {
        var ba = isBad(a) ? 1 : 0, bb = isBad(b) ? 1 : 0;
        if (ba !== bb) return ba - bb;
        var ka = kind(a), kb = kind(b);
        if (ka !== kb) return ka - kb;
        var ea = eta(a), eb = eta(b);
        if (ea !== eb) return ea - eb;
        return lanes.indexOf(a) - lanes.indexOf(b);
      });
    }
    function found(lane, ms) {
      var n = Math.max(1, Math.round(Number(ms) || 1));
      good = [{ lane: lane, ms: n, at: Date.now() }].concat(good.filter(function (g) { return g.lane !== lane; })).slice(0, MAX_GOOD);
      saveGood();
      if (bad[lane]) { delete bad[lane]; saveBad(); }
    }
    function failed(lane, slow, ttlMs) {
      var had = good.length;
      good = good.filter(function (g) { return g.lane !== lane; });
      if (good.length !== had) saveGood();
      var ttl = Number(ttlMs) > 0 ? Number(ttlMs) : (slow ? SLOW_BAD_MS : BAD_MS);
      bad[lane] = Date.now() + ttl;
      saveBad();
    }
    function reset() { good = []; bad = {}; saveGood(); saveBad(); }
    return { order: order, found: found, failed: failed, reset: reset };
  })();

  /* ── NC_ADAPT · adaptive lane timeouts ──────────────────────────────────────────── */
  // Real lane times drive the next call's cap: a lane that answers fast gets a shorter
  // window; a lane that keeps failing fails faster (never below 1.5 s, never above its cap).
  var NC_ADAPT = (function () {
    var STORE_KEY = 'nc_lane_latency_v1', loaded = false, stats = {};
    var MAX_AGE = 10 * 60 * 1000, MAX_ENTRIES = 12;
    // HQ lanes need a useful minimum too. The NetEase FLAC lane reserves 1500 ms of its
    // deadline for the stream URL: 4000 ms leaves 2500 ms for the catalogue search (cold
    // catalogues need ~2 s). With a cap of 2450 ms (one failure) the catalogue search
    // got 950 ms, timed out, counted as a second failure (cap 1750 ms) and then answered
    // BUDGET_EXHAUSTED with no request at all, so JioSaavn AAC played where NetEase FLAC
    // exists. Tido needs its host + fallback time.
    var LANE_FLOOR = { jiosaavn: 2400, youtube: 3200, 'netease-lossy': 2000, 'deezer-lossy': 3000, 'tido-lossy': 2400,
      'netease-hq': 4000, 'deezer-hq': 4000, 'arcod-hq': 4000, 'tido-hq': 4000 };
    function load() {
      if (loaded) return;
      loaded = true;
      try {
        var v = myspoti.storage.get(STORE_KEY), now = Date.now();
        if (v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]') {
          Object.keys(v).forEach(function (k) {
            var s = v[k], age = now - Number(s && s.at || 0);
            if (s && age >= 0 && age <= MAX_AGE) stats[k] = s;
          });
        }
      } catch (ignored) {}
    }
    function save() {
      try {
        var now = Date.now(), keys = Object.keys(stats).filter(function (k) {
          var age = now - Number(stats[k].at || 0); return age >= 0 && age <= MAX_AGE;
        });
        keys.sort(function (a, b) { return Number(stats[a].at) - Number(stats[b].at); });
        while (keys.length > MAX_ENTRIES) delete stats[keys.shift()];
        var out = {};
        keys.forEach(function (k) { out[k] = stats[k]; });
        myspoti.storage.set(STORE_KEY, out);
      } catch (ignored) {}
    }
    function observe(lane, ms, ok) {
      load();
      var s = stats[lane] || { ms: 0, fail: 0, at: 0 };
      var took = Math.max(1, Math.round(Number(ms) || 1));
      if (ok) {
        s.ms = s.ms > 0 ? Math.round(s.ms * 0.6 + took * 0.4) : took;
        s.fail = 0;
      } else {
        s.fail = Math.min(6, (Number(s.fail) || 0) + 1);
      }
      s.at = Date.now();
      stats[lane] = s;
      save();
    }
    function cap(lane, base) {
      load();
      var s = stats[lane], now = Date.now();
      if (!s || now - Number(s.at || 0) > MAX_AGE || now < Number(s.at || 0) - 60000) return base;
      var out = base;
      if (s.ms > 0 && !(s.fail > 0)) out = Math.min(base, Math.max(1800, Math.round(s.ms * 2 + 1200)));
      if (s.fail > 0) out = Math.min(out, Math.max(1500, Math.round(base * (s.fail >= 2 ? 0.5 : 0.7))));
      // Never shrink a lane below the time its own admission check needs: JioSaavn asks
      // for 2000 ms and YouTube returns null under 1600 ms, so a learned small cap made
      // those lanes answer instantly with "budget" for 10 minutes.
      return Math.max(LANE_FLOOR[lane] || 900, out);
    }
    function reset() { stats = {}; save(); }
    return { observe: observe, cap: cap, reset: reset };
  })();

  /* ── NC_RECENT · in-flight / recent request dedup ───────────────────────────────── */
  // Hosts run script calls one at a time. A Smart Queue ahead call and the playback call
  // for the same track can still arrive back to back: keep the last answer (or miss) for
  // a few seconds and reuse it instead of running every lane twice.
  var NC_RECENT = (function () {
    var map = {}, TTL_MS = 6000, MAX = 16;
    function key(track, engineKey) {
      return [engineKey, norm(track.title), norm(track.artist || track.artists),
        Math.round(Number(track.durationMs || 0) / 1000), norm(track.isrc), String(track.uri || '')].join('|');
    }
    function get(k, now) {
      var e = map[k];
      if (!e || now - e.at < 0 || now - e.at > TTL_MS) return undefined;
      return e.answer;
    }
    function put(k, answer, now) {
      map[k] = { at: now, answer: answer };
      var keys = Object.keys(map);
      if (keys.length > MAX) {
        keys.sort(function (a, b) { return map[a].at - map[b].at; });
        while (keys.length > MAX) delete map[keys.shift()];
      }
      return answer;
    }
    function clear() { map = {}; }
    return { key: key, get: get, put: put, clear: clear, TTL: TTL_MS };
  })();

  /* ── NC_DIAG · compact diagnostics ──────────────────────────────────────────────── */
  // Bounded ring for the current call: lane, hit/miss, ms and provider only. No URL,
  // token, query or track text; written to the log only when debugLogs is on.
  var NC_DIAG = (function () {
    var rows = [], MAX = 12;
    function clear() { rows = []; }
    function lane(name, ok, ms, extra) {
      var tag = String(extra || '').replace(/[^a-z0-9_.-]/gi, '').slice(0, 16);
      rows.push(String(name) + '=' + (ok ? 'ok' : 'miss') + ':' + Math.max(0, Math.round(Number(ms) || 0)) + (tag ? ':' + tag : ''));
      if (rows.length > MAX) rows.shift();
    }
    function report() { return rows.join(' '); }
    return { clear: clear, lane: lane, report: report };
  })();

  /* ── NC_HOOKS · lanes ────────────────────────────────────────────────────────────── */
  function codecOf(media) {
    var f = String((media && (media.codec || media.format)) || '').toLowerCase();
    if (f === 'flac') return 'flac';
    if (f === 'mp3' || f === 'mpeg') return 'mp3';
    if (f === 'aac' || f === 'm4a' || f === 'mp4' || f === 'mp4-container') return 'aac';
    if (f === 'opus') return 'opus';
    return '';
  }
  // A lane answers only with its own codec class: HQ lanes give FLAC, lossy lanes give
  // MP3/AAC/Opus. An HQ lane that answers MP3 (or a lossy lane that answers FLAC) is a miss,
  // not a winner, as in Aura (HQ605 / ECO admission).
  function laneCodecOk(lane, media) {
    var codec = codecOf(media);
    if (!codec) return false;
    if (NC_ENGINES.isHqLane(lane)) return codec === 'flac';
    return codec !== 'flac';
  }
  var FALLBACK_HINT = { eco_jio: 'jiosaavn', eco_netease: 'netease-lossy' };
  function neteaseResolve(track, compressedOnly, deadline, forDownload, saveData) {
    if (!settingOn('enable_netease', true)) return null;
    var _nmissKey = 'netease_miss_v1';
    var _nIsrc = txt(track.isrc).replace(/^\s+|\s+$/g, '');
    var _ntrackId = ((_nIsrc ? 'isrc:' + _nIsrc.toLowerCase() + '|' : '') +
      norm(track.title) + '|' + norm(track.artist || track.artists) + '|' + Number(track.durationMs || 0) + '|' + (compressedOnly ? 'c' : 'h')).toLowerCase();
    if (!(track && track._nalivyRefresh === true)) {
      if (missActive(_nmissKey, _ntrackId)) return null;
    }
    try {
      var _nres = NETEASE_FAST.resolve(track, !!forDownload, !!compressedOnly, !!saveData, deadline);
      if (!_nres) {
        missMark(_nmissKey, _ntrackId);
      }
      return _nres;
    } catch (e) { logLine('netease: ' + String(e).slice(0, 90)); return null; }
  }
  function jioResolve(track, deadline) {
    if (!settingOn('enable_jiosaavn', true)) return null;
    try {
      return NC_JIOSAAVN.resolve(track, deadline, false, {});
    } catch (e) { logLine('jiosaavn: ' + String(e).slice(0, 90)); return null; }
  }
  // YTV exact ID: no metadata search. Ahead calls are refused by the YTV resolver
  // itself, so the layer asks the exact path on a foreground view of the track.
  // This runs near the end of the song (just-in-time prefetch) and the 60 s link
  // cache keeps the next link ready until the song starts.
  function ytvExact(track, budget, ahead) {
    if (typeof NC_YTM.resolveVideoExact !== 'function' || budget < 3000) return null;
    if (!ahead) return NC_YTM.resolveVideoExact(track, budget);
    var copy = {};
    Object.keys(track).forEach(function (k) { copy[k] = track[k]; });
    copy.ahead = false;
    return NC_YTM.resolveVideoExact(copy, budget);
  }
  function youtubeResolve(track, deadline) {
    if (typeof NC_YTM === 'undefined' || !NC_YTM) return null;
    var remaining = deadline - Date.now();
    if (remaining < 1600) return null;
    var budget = Math.min(remaining, 11000);
    var uri = String(track && track.uri || '');
    var ahead = track && track.ahead === true;
    try {
      if (/^youtube:video:/.test(uri)) {
        if (!settingOn('enable_ytv', true)) return null;
        // A direct video ID always tries the exact path first.
        var exact = ytvExact(track, budget, ahead);
        if (exact) return exact;
        // The metadata search costs one more round trip plus probes: foreground only.
        if (ahead) return null;
        if (typeof NC_YTM.resolveVideo === 'function' && budget >= 4100) {
          return NC_YTM.resolveVideo(track, budget);
        }
        return null;
      }
      if (!settingOn('enable_ytm', true)) return null;
      return NC_YTM.resolve(track, budget, false);
    } catch (e) { logLine('youtube: ' + String(e).slice(0, 90)); return null; }
  }
  var SOURCE_NAME = {
    'neptune': 'Nalivy Neptune',
    'deezer-hq': 'Deezer', 'deezer-lossy': 'Deezer',
    'arcod-hq': 'Arcod',
    'stash-hq': 'Stash Tidal', 'stash-lossy': 'Stash Tidal',
    'tido-hq': 'Tido', 'tido-lossy': 'Tido',
    'netease-hq': 'NetEase', 'netease-lossy': 'NetEase',
    'jiosaavn': 'JioSaavn', 'youtube': 'YouTube'
  };
  // A source turned off in the settings leaves the lane order: it can never answer and
  // must not take a slice of the time budget.
  function laneEnabled(lane) {
    if (lane === 'neptune') return settingOn('enable_neptune', true);
    if (lane === 'deezer-hq' || lane === 'deezer-lossy') return settingOn('enable_deezer', true);
    if (lane === 'arcod-hq') return settingOn('enable_arcod', true);
    if (lane === 'stash-hq' || lane === 'stash-lossy') return settingOn('enable_stash', true);
    if (lane === 'tido-hq' || lane === 'tido-lossy') return settingOn('enable_tido', true);
    if (lane === 'netease-hq' || lane === 'netease-lossy') return settingOn('enable_netease', true);
    if (lane === 'jiosaavn') return settingOn('enable_jiosaavn', true);
    if (lane === 'youtube') return settingOn('enable_ytm', true) || settingOn('enable_ytv', true);
    return false;
  }
  // One lane call guarded: a throwing bridge is counted as a host error, never a crash.
  function callLane(lane, track, till, forDownload, engine) {
    try { return runLane(lane, track, till, forDownload, engine); }
    catch (e) { NC_COUNTERS.hostError++; NC_DEV_WRITE('[NC-HOST] lane=' + lane + ' error=' + String(e).slice(0, 80)); return null; }
  }
  function runLane(lane, track, till, forDownload, engine) {
    if (till - Date.now() < 400) return null;
    if (lane === 'neptune') return settingOn('enable_neptune', true) ? NC_BRIDGES.neptune(track, till) : null;
    if (lane === 'deezer-hq') return settingOn('enable_deezer', true) ? NC_BRIDGES.deezerHq(track, till) : null;
    if (lane === 'deezer-lossy') return settingOn('enable_deezer', true) ? NC_BRIDGES.deezerLossy(track, till) : null;
    if (lane === 'arcod-hq') return settingOn('enable_arcod', true) ? NC_BRIDGES.arcodHq(track, till) : null;
    if (lane === 'stash-hq') return settingOn('enable_stash', true) ? NC_BRIDGES.stashHq(track, till) : null;
    if (lane === 'stash-lossy') return settingOn('enable_stash', true) ? NC_BRIDGES.stashLossy(track, till) : null;
    if (lane === 'tido-hq') return settingOn('enable_tido', true) ? NC_BRIDGES.tidoHq(track, till) : null;
    if (lane === 'tido-lossy') return settingOn('enable_tido', true) ? NC_BRIDGES.tidoLossy(track, till) : null;
    if (lane === 'netease-hq') return neteaseResolve(track, false, till, forDownload, false);
    if (lane === 'netease-lossy') {
      return neteaseResolve(track, true, till, forDownload, !forDownload && NC_ENGINES.neteaseSaver(engine));
    }
    if (lane === 'jiosaavn') return jioResolve(track, till);
    if (lane === 'youtube') return youtubeResolve(track, till);
    return null;
  }

  /* ── NC_HOOKS · answer shaping ───────────────────────────────────────────────────── */
  function toAudioAnswer(media, lane) {
    if (!media) return null;
    var hasManifest = typeof media.manifest === 'string' && media.manifest.length > 0;
    if (!hasManifest && !/^https?:\/\//i.test(String(media.url || ''))) return null;
    var codec = codecOf(media);
    var out = hasManifest ? { manifest: String(media.manifest) } : { url: String(media.url) };
    if (!hasManifest && media.headers && typeof media.headers === 'object') out.headers = media.headers;
    if (media.expiresInMs != null && isFinite(Number(media.expiresInMs))) out.expiresInMs = Math.max(0, Math.round(Number(media.expiresInMs)));
    if (!hasManifest && media.mimeType) out.mimeType = String(media.mimeType);
    else if (codec === 'flac') out.mimeType = 'audio/flac';
    else if (codec === 'mp3') out.mimeType = 'audio/mpeg';
    else if (codec === 'aac') out.mimeType = 'audio/mp4';
    else if (codec === 'opus') out.mimeType = 'audio/webm';
    if (codec) out.codec = codec;
    if (codec && media.bitDepth !== undefined && media.bitDepth !== null) {
      var bits = Number(media.bitDepth);
      if (bits >= 8 && bits <= 32) out.bitDepth = bits;
    }
    if (codec && media.sampleRate !== undefined && media.sampleRate !== null) {
      var rate = Number(media.sampleRate);
      if (rate >= 8000 && rate <= 768000) out.sampleRate = rate;
    }
    if (!codec) out.source = String(media.source || media.provider || SOURCE_NAME[lane] || 'Nalivy Core').slice(0, 80);
    var dur = Number(media.durationMs || media.duration || 0);
    if (dur > 0) out.durationMs = Math.round(dur);
    return out;
  }
  function toDownloadFile(media, lane) {
    if (!media) return null;
    if (media.format === 'dash-flac' && typeof media.manifest === 'string' && media.manifest.length > 0) {
      var dash = {
        format: 'dash-flac', manifest: String(media.manifest),
        provider: String(media.provider || SOURCE_NAME[lane] || 'Nalivy Core').slice(0, 40)
      };
      if (media.bitDepth && Number(media.bitDepth) >= 8 && Number(media.bitDepth) <= 32) dash.bitDepth = Number(media.bitDepth);
      if (media.sampleRate && Number(media.sampleRate) >= 8000 && Number(media.sampleRate) <= 768000) dash.sampleRate = Number(media.sampleRate);
      if (media.isrcMatched === true) dash.isrcMatched = true;
      return dash;
    }
    if (!/^https?:\/\//i.test(String(media.url || ''))) return null;
    var codec = codecOf(media);
    var format = '';
    if (media.format === 'flac') format = 'flac';
    else if (media.format === 'dash-flac') format = 'dash-flac';
    else if (codec === 'mp3') format = 'mp3';
    else if (codec === 'aac') format = 'm4a';
    if (!format) return null;
    var file = {
      url: String(media.url),
      format: format,
      provider: String(media.provider || SOURCE_NAME[lane] || 'Nalivy Core').slice(0, 40)
    };
    if (media.headers && typeof media.headers === 'object') file.headers = media.headers;
    if (media.bitDepth && Number(media.bitDepth) >= 8 && Number(media.bitDepth) <= 32) file.bitDepth = Number(media.bitDepth);
    if (media.sampleRate && Number(media.sampleRate) >= 8000 && Number(media.sampleRate) <= 768000) file.sampleRate = Number(media.sampleRate);
    if (media.sizeHint && Number(media.sizeHint) > 0) file.sizeHint = Number(media.sizeHint);
    if (media.isrcMatched === true) file.isrcMatched = true;
    return file;
  }

  /* ── NC_HOOKS · audio-source ─────────────────────────────────────────────────────── */
  // Echo/Neptune helper (optional hook): real track length from one YouTube Music search.
  // Hosts that do not allow extra hooks ignore the registration.
  try {
    myspoti.provide('yt-durations', function (payload) {
      try {
        if (typeof NC_YTM === 'undefined' || !NC_YTM || typeof NC_YTM.lookup !== 'function') return null;
        return NC_YTM.lookup(payload || {}, Number(payload && payload.budgetMs) || 2200);
      } catch (ignored) { return null; }
    });
  } catch (ignored) {}
  // Optional hook (hosts that grant lyrics.provide): synced lyrics from NetEase.
  try {
    myspoti.provide('lyrics', function (track) {
      try {
        if (!settingOn('enable_netease', true)) return null;
        if (!track || !track.title) return null;
        var budget = Number(track && track._nalivyLyricsBudgetMs);
        var wait = isFinite(budget) && budget > 500 ? Math.min(7000, budget) : 6000;
        return NC_BRIDGES.lyrics(track, Date.now() + wait);
      } catch (ignored) { return null; }
    });
  } catch (ignored) {}
  // Optional hook (hosts that grant search.provide): a small status card under search
  // results with the active lane order, the counters, the Deezer pool and the rate budget.
  try {
    myspoti.provide('search', function (payload) {
      try {
        var engine = NC_ENGINES.current();
        var order = NC_LANE_RANK.order(engine.order).filter(laneEnabled);
        var rate = NC_RATE.snapshot();
        var pool = NC_BRIDGES.deezerPool();
        var lines = [];
        lines.push('Engine: ' + engine.label + ' · lanes: ' + (order.join(', ') || 'none'));
        lines.push('Counters: audio ' + NC_COUNTERS.audio + ' · cache ' + NC_COUNTERS.cacheHit + ' · miss ' + NC_COUNTERS.miss + ' · hostError ' + NC_COUNTERS.hostError + ' · rateLimited ' + NC_COUNTERS.rateLimited);
        lines.push('Deezer pool: ' + pool.total + ' manifests · ' + pool.blacklisted + ' blacklisted · last good ' + (pool.lastGood ? 'yes' : 'no'));
        lines.push('Rate: ' + rate.inWindow + ' requests in the last minute · ' + rate.retryAfter + ' Retry-After');
        return [{
          type: 'section', title: 'Nalivy Core', subtitle: 'Sources and counters',
          blocks: lines.map(function (t) { return { type: 'text', text: String(t).slice(0, 900), style: 'caption' }; })
        }];
      } catch (ignored) { return null; }
    });
  } catch (ignored) {}
  myspoti.provide('audio-source', function (track) {
    if (!track || !track.title) return null;
    var start = Date.now();
    NC_CALL_START = start;
    var engine = NC_ENGINES.current();
    var ahead = track.ahead === true;
    // Combine/Echo quality-first probe: answer only FLAC (HQ lanes), never a lossy stream.
    var losslessOnly = track._nalivyLosslessOnly === true || track.nc_lossless_only === true;
    NC_DIAG.clear();
    NC_COUNTERS.audio++;

    // Smart Queue (Gastone): ahead calls are the pre-fetch of the next queue songs.
    // When Smart Queue is off, the next song is only resolved when it really plays.
    // Colibrì (data saver) never speculates early; it only accepts the call near the
    // end of the song (flag _nalivyJustInTime from the player).
    if (ahead && !NC_QUEUE.allowAhead()) return null;
    if (ahead && engine.saveData && track._nalivyJustInTime !== true) return null;

    // A refresh (the player refused the previous address) must never get the same URL.
    var cached = track._nalivyRefresh === true ? null : NC_CACHE.get(track, engine.key);
    if (cached && losslessOnly && String(cached).indexOf('"codec":"flac"') < 0) cached = null;
    if (cached) {
      NC_COUNTERS.cacheHit++;
      NC_DEV_WRITE('[NC-CACHE] hit engine=' + engine.key + ' ahead=' + ahead + ' left_ms=' + cached.expiresInMs);
      NC_DEV_WRITE('[NC-DIAG] engine=' + engine.key + ' ahead=' + ahead + ' result=cache');
      return cached;
    }
    // Same track asked again right away (ahead prefetch + playback): reuse the last result.
    // An ahead call of an HQ-first engine tries HQ lanes only, so its miss is not a real
    // answer for the playback call: never reuse it there.
    var recentKey = track._nalivyRefresh === true || (ahead && !engine.saveData) ? '' : NC_RECENT.key(track, engine.key);
    if (recentKey) {
      var recent = NC_RECENT.get(recentKey, Date.now());
      if (recent && losslessOnly && String(recent).indexOf('"codec":"flac"') < 0) recent = undefined;
      if (recent !== undefined) {
        NC_DEV_WRITE('[NC-DEDUP] reuse ' + (recent ? 'hit' : 'miss') + ' engine=' + engine.key + ' ahead=' + ahead);
        NC_DEV_WRITE('[NC-DIAG] engine=' + engine.key + ' ahead=' + ahead + ' result=dedup');
        return recent;
      }
    }

    var deadline = NC_ENGINES.deadlineFor(track, start, ahead ? engine.aheadBudget : engine.budget);
    // Optional host/lane order (e.g. Echo): an explicit list respected as given, limited to
    // the lanes of the current engine; the other lanes of the engine follow in default order.
    var hintOrder = null;
    try {
      var rawOrder = String(settingRaw('laneOrder', '') || '');
      if (rawOrder) {
        var picked = [];
        rawOrder.split(',').forEach(function (l) {
          l = l.replace(/^\s+|\s+$/g, '');
          if (l && engine.order.indexOf(l) >= 0 && picked.indexOf(l) < 0) picked.push(l);
        });
        if (picked.length) {
          engine.order.forEach(function (l) { if (picked.indexOf(l) < 0) picked.push(l); });
          hintOrder = picked;
        }
      }
    } catch (ignored) {}
    // The host order (Echo) is the base; the lane rank still moves the fastest lane in front.
    var order = NC_LANE_RANK.order(hintOrder || engine.order).filter(laneEnabled);
    // FLAC-only probe: HQ lanes only (also on a lossy engine), no lossy reserve, no rescue.
    if (losslessOnly) {
      var hqHint = hintOrder ? hintOrder.filter(function (l) { return NC_ENGINES.isHqLane(l); }) : [];
      order = NC_LANE_RANK.order(hqHint.length ? hqHint : ['neptune', 'netease-hq', 'deezer-hq', 'arcod-hq', 'stash-hq', 'tido-hq']).filter(laneEnabled).filter(function (l) { return NC_ENGINES.isHqLane(l); });
    }
    // Ahead calls (Smart Queue) of an HQ-first engine warm HQ lanes only: a speculative lossy
    // answer must not take the place of the FLAC the foreground call can still find.
    // A lossy engine keeps its lossy order for ahead calls too.
    if (ahead && !engine.saveData && NC_ENGINES.isHqLane(order[0] || '')) {
      order = order.filter(function (l) { return NC_ENGINES.isHqLane(l); });
    }
    // The host remembers the lossy lane that last opened with stable playback.
    if (!NC_ENGINES.isHqLane(order[0] || '')) {
      var hinted = FALLBACK_HINT[String(track._nalivyFallbackLane || '')];
      if (hinted && order.indexOf(hinted) > 0) {
        order = [hinted].concat(order.filter(function (l) { return l !== hinted; }));
      }
    }
    // HQ modes give the FLAC/Hi-Res lanes a bounded window; lossy lanes run after it.
    // Keep a small slice of the call budget for the lossy lanes: when the song has no
    // FLAC (or the catalogue match fails) it must still play in AAC/MP3. The slice is
    // one lossy lane only: a big reserve steals time from the FLAC lanes, and then
    // a song with FLAC falls back to lossy for nothing.
    var lossyLeft = 0;
    for (var c = 0; c < order.length; c++) if (!NC_ENGINES.isHqLane(order[c])) lossyLeft++;
    var total = Math.max(0, deadline - start);
    var lossyReserve = 0;
    if (engine.hqWindow > 0 && lossyLeft > 0) {
      lossyReserve = Math.min(3800, Math.max(2600, Math.round(total * 0.22)));
      lossyReserve = Math.min(lossyReserve, Math.max(0, total - 2600));
    }
    // Useful minimum time for each lossy lane (search + stream).
    var lossyMin = { 'netease-lossy': 2600, 'jiosaavn': 2400, 'stash-lossy': 2400, 'deezer-lossy': 3000, 'youtube': 3200, 'tido-lossy': 2500 };
    var skippedLossy = [];
    var windowEnd = engine.hqWindow > 0 ? Math.min(deadline - lossyReserve, start + engine.hqWindow) : deadline;
    // Parallel two-lane race: pre-search the first two HTTP lanes together (Deezer/Arcod/Tido).
    if (!engine.saveData) {
      var raceLanes = order.filter(function (l) {
        return l === 'deezer-hq' || l === 'deezer-lossy' || l === 'arcod-hq' || l === 'tido-hq' || l === 'tido-lossy';
      }).filter(function (l) { return laneEnabled(l); });
      if (raceLanes.length >= 2) NC_BRIDGES.parallelSearch(raceLanes, track, windowEnd);
    }
    var lanesTried = 0;
    var laneTimes = [];
    for (var i = 0; i < order.length; i++) {
      if (deadline - Date.now() < 800) { NC_COUNTERS.budgetOut++; break; }
      var lane = order[i];
      var hqLane = NC_ENGINES.isHqLane(lane);
      lanesTried++;
      // Lanes of the same class still to try, this one included.
      var sameLeft = 0;
      for (var r = i; r < order.length; r++) if (NC_ENGINES.isHqLane(order[r]) === hqLane) sameLeft++;
      var limit = hqLane ? windowEnd : deadline;
      var cap = NC_ADAPT.cap(lane, NC_ENGINES.laneCap(lane, engine));
      var till = Math.min(limit, Date.now() + cap);
      var left = limit - Date.now();
      if (hqLane && sameLeft > 1) {
        // Keep a slice of the HQ window for the HQ lanes that come after this one: a slow
        // lane must not starve the faster FLAC lanes (NetEase, Tido), especially when the
        // host gives a short budget for a picked song.
        // 900 ms per later HQ lane, and at least 2200 ms for this lane when the window allows:
        // with a short picked-song budget the first lane (Neptune) still gets a
        // real slice instead of a 900 ms stub that cannot finish.
        var reserve = Math.min((sameLeft - 1) * 900, Math.max(0, left - 2200));
        till = Math.min(till, limit - reserve);
      }
      if (!hqLane && sameLeft > 1) {
        // Lossy rescue: keep the useful minimum of the lossy lanes that come next, so a
        // slow lane does not eat the slice of the lanes behind it and every enabled
        // lane gets a real attempt.
        var laterMin = 0;
        for (var r2 = i + 1; r2 < order.length; r2++) {
          if (!NC_ENGINES.isHqLane(order[r2])) laterMin += lossyMin[order[r2]] || 2000;
        }
        var share = Math.max(1400, left - laterMin);
        // A slice far below what this lane needs cannot finish: keep the time for the
        // lanes behind it.
        if (share < (lossyMin[lane] || 1800) - 600) { skippedLossy.push(lane); laneTimes.push(lane + ':skip'); continue; }
        till = Math.min(till, Date.now() + Math.min(cap, share));
      }
      var slice = till - Date.now();
      // No time left in the window: skip the lane without marking it as failed.
      if (slice < 800) { if (!hqLane) skippedLossy.push(lane); NC_COUNTERS.budgetOut++; laneTimes.push(lane + ':skip'); continue; }
      var laneStart = Date.now();
      var media = callLane(lane, track, till, false, engine);
      if (media && !laneCodecOk(lane, media)) {
        NC_DEV_WRITE('[NC-CODEC] engine=' + engine.key + ' lane=' + lane + ' rejected codec=' + (codecOf(media) || '?'));
        media = null;
      }
      var answer = toAudioAnswer(media, lane);
      laneTimes.push(lane + ':' + (Date.now() - laneStart));
      if (!answer) {
        NC_COUNTERS.miss++;
        NC_COUNTERS.laneMiss++;
        NC_DIAG.lane(lane, false, Date.now() - laneStart, '');
        // Only a lane that really used its full cap is marked down; a fast miss (catalogue
        // miss, artist not in the catalog) or a slice cut by the HQ window or by a reserve
        // is not a real failure. Measuring the real time keeps the HQ lanes in front: before,
        // the allotted slice was compared with the cap, so every fast miss (Neptune 1 ms,
        // NetEase 2 s) rested the lane and after one song all HQ lanes fell behind lossy.
        var used = Date.now() - laneStart;
        if (used >= cap - 400 || !hqLane) NC_ADAPT.observe(lane, used, false);
        if (used >= cap - 400) NC_LANE_RANK.failed(lane, used >= 4000);
        continue;
      }
      NC_ADAPT.observe(lane, Date.now() - laneStart, true);
      NC_LANE_RANK.found(lane, Date.now() - start);
      NC_DIAG.lane(lane, true, Date.now() - laneStart, (media && media.provider) || '');
      NC_CACHE.put(track, engine.key, answer);
      if (recentKey) NC_RECENT.put(recentKey, answer, Date.now());
      // Quality first: a lossy win tries the HQ lanes once more with the remaining budget
      // and upgrades to FLAC if one answers. Mirrors Nalivy Combine "Quality first".
      // Caller hint (Combine): the host runs its own quality-first pass, so the second
      // HQ probe inside Core would repeat the same work. nc_quality_first=false skips it.
      if (!hqLane && track.nc_quality_first !== false && settingOn('qualityFirst', true) && deadline - Date.now() >= 4000) {
        var upgraded = null, upgradedLane = '';
        var probeEnd = Math.min(deadline, Date.now() + 7000);
        var hqCandidates = ['neptune', 'netease-hq', 'deezer-hq', 'arcod-hq', 'stash-hq', 'tido-hq'];
        for (var qi = 0; qi < hqCandidates.length; qi++) {
          var qlane = hqCandidates[qi];
          if (!laneEnabled(qlane)) continue;
          if (probeEnd - Date.now() < 2000) break;
          var qcap = NC_ADAPT.cap(qlane, NC_ENGINES.laneCap(qlane, engine));
          var qtill = Math.min(probeEnd, Math.min(deadline, Date.now() + qcap));
          if (qtill - Date.now() < 1500) continue;
          var qstart = Date.now();
          var qmedia = callLane(qlane, track, qtill, false, engine);
          if (qmedia && !laneCodecOk(qlane, qmedia)) qmedia = null;
          var qans = toAudioAnswer(qmedia, qlane);
          laneTimes.push(qlane + ':' + (Date.now() - qstart) + ':qf');
          if (!qans) continue;
          if (qans.codec !== 'flac') continue;
          NC_ADAPT.observe(qlane, Date.now() - qstart, true);
          NC_LANE_RANK.found(qlane, Date.now() - qstart);
          upgraded = qans; upgradedLane = qlane; break;
        }
        if (upgraded) {
          NC_COUNTERS.qualityUpgrade++;
          NC_CACHE.put(track, engine.key, upgraded);
          if (recentKey) NC_RECENT.put(recentKey, upgraded, Date.now());
          NC_LOG_ALWAYS('[NC-LANES] ' + engine.key + ' result=ok ahead=' + ahead + ' winner=' + upgradedLane + ' upgrade=quality-first order=' + order.join(',') + ' times=' + laneTimes.join(','));
          NC_DEV_WRITE('[NC-ENGINE] ' + engine.key + ' lane=' + upgradedLane + ' ahead=' + ahead + ' codec=flac ms=' + (Date.now() - start) + ' upgrade=quality-first');
          NC_DEV_WRITE('[NC-DIAG] engine=' + engine.key + ' ahead=' + ahead + ' result=ok ' + NC_DIAG.report());
          return upgraded;
        }
      }
      NC_LOG_ALWAYS('[NC-LANES] ' + engine.key + ' result=ok ahead=' + ahead + ' winner=' + lane + ' order=' + order.join(',') + ' times=' + laneTimes.join(','));
      NC_DEV_WRITE('[NC-ENGINE] ' + engine.key + ' lane=' + lane + ' ahead=' + ahead + ' codec=' + (answer.codec || '?') + ' ms=' + (Date.now() - start));
      NC_DEV_WRITE('[NC-DIAG] engine=' + engine.key + ' ahead=' + ahead + ' result=ok ' + NC_DIAG.report());
      return answer;
    }
    // Rescue pass: the main loop skipped some lossy lanes to keep time for the lanes after
    // them (usually YouTube). If those failed fast (YouTube rate cap, empty answer), the
    // time is still there: give it to the skipped lossy lanes, cheapest need first.
    if (skippedLossy.length && deadline - Date.now() >= 1600) {
      var rescueOrder = ['jiosaavn', 'netease-lossy', 'stash-lossy', 'deezer-lossy', 'tido-lossy'];
      for (var ri = 0; ri < rescueOrder.length; ri++) {
        var rl = rescueOrder[ri];
        if (skippedLossy.indexOf(rl) < 0 || !laneEnabled(rl)) continue;
        var rleft = deadline - Date.now();
        var rneed = lossyMin[rl] || 2000;
        if (rleft < rneed - 400) continue;
        var rcap = NC_ADAPT.cap(rl, NC_ENGINES.laneCap(rl, engine));
        var rtill = Math.min(deadline, Date.now() + Math.min(Math.max(rcap, rneed), rleft));
        if (rtill - Date.now() < 800) continue;
        var rstart = Date.now();
        var rmedia = callLane(rl, track, rtill, false, engine);
        if (rmedia && !laneCodecOk(rl, rmedia)) rmedia = null;
        var ranswer = toAudioAnswer(rmedia, rl);
        laneTimes.push(rl + ':' + (Date.now() - rstart));
        if (!ranswer) {
          NC_DIAG.lane(rl, false, Date.now() - rstart, '');
          NC_ADAPT.observe(rl, Date.now() - rstart, false);
          continue;
        }
        NC_COUNTERS.rescue++;
        NC_ADAPT.observe(rl, Date.now() - rstart, true);
        NC_LANE_RANK.found(rl, Date.now() - start);
        NC_DIAG.lane(rl, true, Date.now() - rstart, (rmedia && rmedia.provider) || '');
        NC_CACHE.put(track, engine.key, ranswer);
        if (recentKey) NC_RECENT.put(recentKey, ranswer, Date.now());
        NC_LOG_ALWAYS('[NC-LANES] ' + engine.key + ' result=ok ahead=' + ahead + ' winner=' + rl + ' rescue=1 order=' + order.join(',') + ' times=' + laneTimes.join(','));
        NC_DEV_WRITE('[NC-ENGINE] ' + engine.key + ' lane=' + rl + ' ahead=' + ahead + ' codec=' + (ranswer.codec || '?') + ' ms=' + (Date.now() - start) + ' rescue=1');
        NC_DEV_WRITE('[NC-DIAG] engine=' + engine.key + ' ahead=' + ahead + ' result=ok ' + NC_DIAG.report());
        return ranswer;
      }
    }
    if (recentKey) NC_RECENT.put(recentKey, null, Date.now());
    NC_LOG_ALWAYS('[NC-LANES] ' + engine.key + ' result=miss ahead=' + ahead + ' order=' + order.join(',') + ' times=' + laneTimes.join(','));
    NC_DEV_WRITE('[NC-ENGINE] ' + engine.key + ' result=miss ahead=' + ahead + ' tried=' + lanesTried + ' lanes=' + order.join(',') + ' ms=' + (Date.now() - start));
    NC_DEV_WRITE('[NC-DIAG] engine=' + engine.key + ' ahead=' + ahead + ' result=miss ' + NC_DIAG.report());
    return null;
  });

  /* ── NC_HOOKS · download-source ──────────────────────────────────────────────────── */
  myspoti.provide('download-source', function (track) {
    if (!track || !track.title) return null;
    var start = Date.now();
    var deadline = NC_ENGINES.deadlineFor(track, start, 26000);
    var engine = NC_ENGINES.current();
    var quality = String(track.quality || 'cd').toLowerCase();
    var small = quality === 'small' || quality === 'high';
    var lossyFirst = small || !(engine.hqWindow > 0);
    var order = NC_LANE_RANK.order(lossyFirst
      ? ['stash-lossy', 'deezer-lossy', 'tido-lossy', 'netease-lossy', 'jiosaavn', 'youtube']
      : ['netease-hq', 'deezer-hq', 'arcod-hq', 'stash-hq', 'tido-hq', 'stash-lossy', 'deezer-lossy', 'tido-lossy', 'netease-lossy', 'jiosaavn', 'youtube']);
    var files = [], seen = {};
    for (var i = 0; i < order.length && files.length < 10; i++) {
      if (deadline - Date.now() < 1200) break;
      var lane = order[i];
      var till = Math.min(deadline, Date.now() + NC_ENGINES.laneCap(lane, engine));
      var media = runLane(lane, track, till, true, engine);
      if (media && !laneCodecOk(lane, media)) media = null;
      if (!media) { NC_LANE_RANK.failed(lane); continue; }
      NC_LANE_RANK.found(lane, Date.now() - start);
      var add = function (m) {
        var f = toDownloadFile(m, lane);
        var fileKey = f && (f.url || ('dash:' + String(f.manifest || '').slice(0, 80)));
        if (!f || !fileKey || seen[fileKey]) return;
        seen[fileKey] = true;
        files.push(f);
      };
      if (lane === 'youtube') {
        // Downloads accept AAC (m4a) only; Opus is streaming-only for these sources.
        if (codecOf(media) === 'aac') add(media);
        var alts = media._nalivyAlternates;
        if (Object.prototype.toString.call(alts) === '[object Array]') {
          for (var a = 0; a < alts.length && files.length < 10; a++) {
            if (codecOf(alts[a]) === 'aac') add(alts[a]);
          }
        }
      } else {
        add(media);
      }
    }
    return files.length ? files.slice(0, 10) : null;
  });

  myspoti.provide('status', function () {
    // Start-up warm-up: the host runs status in the background when the extension
    // starts. One probe batch marks dead/slow lanes before the first song.
    try {
      var w = NC_BRIDGES.warm({
        deezer: settingOn('enable_deezer', true), tido: settingOn('enable_tido', true),
        netease: settingOn('enable_netease', true), neptune: settingOn('enable_neptune', true)
      });
      if (w) {
        NC_LOG_ALWAYS('[NC-WARM] ' + w.log);
        if (!w.coldStart && w.slow && w.slow.length) {
          for (var wi = 0; wi < w.slow.length; wi++) NC_LANE_RANK.failed(w.slow[wi], false, 60000);
        }
      }
    } catch (ignored) {}
    return {
      live: true,
      detail: 'Neptune, Deezer, Arcod, Stash Tidal, Tido, NetEase, JioSaavn, YTM, YTV',
      counters: {
        audio: NC_COUNTERS.audio, cacheHit: NC_COUNTERS.cacheHit, miss: NC_COUNTERS.miss, laneMiss: NC_COUNTERS.laneMiss,
        hostError: NC_COUNTERS.hostError, budgetOut: NC_COUNTERS.budgetOut, rescue: NC_COUNTERS.rescue, qualityUpgrade: NC_COUNTERS.qualityUpgrade,
        rateLimited: NC_COUNTERS.rateLimited, retryAfter: NC_COUNTERS.retryAfter, lyrics: NC_COUNTERS.lyrics, lyricsHit: NC_COUNTERS.lyricsHit
      },
      rate: NC_RATE.snapshot(),
      deezer: NC_BRIDGES.deezerPool()
    };
  });

  /* ── NC_EVENTS · Smart Queue snapshots and settings changes ──────────────────────── */
  // Each listener is registered on its own: a host without one event must still get the other.
  if (myspoti.on) {
    try {
      myspoti.on('queue', function (e) {
        NC_QUEUE.setNext(e && e.next);
        NC_DEV_WRITE('[NC-QUEUE] next=' + NC_QUEUE.depth());
      });
    } catch (e) {
      NC_DEV_WRITE('[NC-QUEUE] queue event unavailable: ' + String(e).slice(0, 80));
    }
    try {
      myspoti.on('setting', function (e) {
        if (!e) return;
        if (e.key === 'cacheSongs' && !settingOn('cacheSongs', true)) NC_CACHE.clear();
        if (e.key === 'smartQueue' && !settingOn('smartQueue', true)) NC_QUEUE.setNext([]);
        if (e.key === 'engine') { NC_LANE_RANK.reset(); NC_ADAPT.reset(); NC_RECENT.clear(); }
        if (e.key === 'cacheSongs' && !settingOn('cacheSongs', true)) NC_RECENT.clear();
      });
    } catch (e) {
      logLine('setting event unavailable: ' + String(e).slice(0, 80));
    }
  }
})();
