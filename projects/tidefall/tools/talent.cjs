'use strict';

const names = require('./peopleNames.cjs');

// The living houses keep their historical keys. Reserve the new surnames for
// independent dynasties so a recruit cannot impersonate a ruling house.
const localNames = {
  mist: [
    '塔霖/Talinn 朔安/Skoan 莱福/Leifur 贝汀/Betin 渔尔/Yrr 赛岚/Seilan 海弥/Heimir',
    '诺薇/Norvi 沙露/Salu 凛娜/Linna 瑟妲/Selda 艾耳/Eirla 羽帆/Yvanne 珀娜/Perna',
    '浪印/Wavemark 漂瓶/Driftglass 灰鸥/Greywing 雨索/Rainrope 弯桅/Bentmast 织网/Netweaver 白沫/Whitefoam 苔礁/Mossreef 船歌/Shanty 磁石/Lodestone 潮尺/Tidegauge 眠鲸/Whalesleep'
  ],
  pine: [
    '沃根/Wogen 松纳/Sunnar 路恩/Luenn 格兰特/Grantel 岭沃/Ringwald 铎勒/Doller 火迪/Fyrdi',
    '莎林/Salinde 柯妲/Korda 芬娜/Venna 艾荻/Eidi 雪图/Schutta 萝德/Rolde 炉妮/Lurni',
    '炭窑/Charpit 弓背/Bowback 琥珀/Amberfall 鸦巢/Crownest 芽鞘/Budshield 枯岭/Dryridge 铁楔/Ironwedge 雀尾/Sparrowtail 鹰木/Hawkwood 焦枝/Charbough 枝火/Twigflame 鹿弦/Hartstring'
  ],
  frost: [
    '凯瓦/Kaivar 霜迪/Sverdi 铂烈/Borell 尼铎/Nydor 萨镐/Sago 瓦维/Vavi 铁恩/Tiern',
    '艾砾/Eila 朵弗/Dovra 熙珂/Sika 蕾沃/Leiva 迦琳/Gjalin 尔妲/Erda 诺芮/Nori',
    '火石/Firestone 锡泉/Tinwell 断镐/Brokenpick 矿灯/Pitlamp 铁蜡/Ironwax 熔雪/Thaw 雪洞/Snowvault 砂钟/Sandbell 锤印/Hammermark 炉灰/Forgeash 霜缝/Frostrift 锈井/Rustwell'
  ],
  dawn: [
    '攸宁/Youning 承渠/Chengqu 修堰/Xiuyan 云麓/Yunlu 禾生/Hesheng 东阡/Dongqian 伯耕/Bogeng',
    '秋实/Qiushi 荷风/Hefeng 锦畴/Jinchou 照渠/Zhaoqu 鸣穗/Mingsui 朗月/Langyue 问晴/Wenqing',
    '岑/Cen 枣/Zao 茅/Mao 谷/Gu 陆/Lu 桑/Sang 尹/Yin 卫/Wei 邓/Deng 柯/Ke 晏/Yan 蔺/Lin'
  ],
  reed: [
    '听涛/Tingtao 晚浦/Wanpu 渡远/Duyuan 沛文/Peiwen 景汀/Jingting 鹭行/Luxing 望沙/Wangsha',
    '霁荷/Jihe 书芹/Shuqin 晓楫/Xiaoji 兰渚/Lanzhu 芦汀/Luting 云岫/Yunxiu 流萤/Liuying',
    '沈/Shen 罗/Luo 汪/Wang 湛/Zhan 浦/Pu 乐/Yue 黎/Li 方/Fang 季/Ji 萧/Xiao 余/Yu 殷/Yin'
  ],
  glass: [
    '雅辛/Yasin 诺弥/Numir 瑞汗/Rehan 琉瓦/Luwar 阿扎/Azar 山赫/Shanir 珀纳/Panar',
    '维兰/Velan 安沙雅/Anshaya 沙蓝/Shalan 素玛/Suma 塔珞/Talor 娅丝/Yasra 纳露/Nalou',
    '七彩/Prism 蜜瓷/Honeypot 珊瑚/Coral 玫镜/Roseglass 凝光/Lustre 鱼眼/Fisheye 青瓮/Bluejar 花棱/Petalfacet 碎虹/Rainshard 影匣/Shadowbox 砂灯/Sandlamp 融银/Moltsilver'
  ],
  salt: [
    '巴希/Bashir 恩赛/Ansai 迦什/Jashar 苏坦/Sutan 哈迪尔/Hadir 维拉兹/Viraz 路曼/Ruman',
    '安琪/Anji 赛摩/Sayma 咏珠/Yunja 娜芬/Nafin 素莱/Sulay 靛娜/Dina 麦琳/Maylin',
    '风井/Windwell 孤枣/Lonedate 赭印/Ochremark 马铃/Horsebell 贝铢/Cowry 月湾/Moonbay 盐枝/Saltbough 金盘/Goldplate 银匣/Silverbox 白砂/Whitesand 赤篷/Redtent 短秤/Shortscale'
  ],
  dusk: [
    '恩里/Enri 瑟岚/Serwyn 岚多/Landor 埃塔/Eitan 灯弗/Denver 莫维/Morwyn 格雷恩/Greyn',
    '黛琳/Delyn 临雁/Lynan 奥莉/Olyth 维娅/Veya 凯琳/Caelin 乌雯/Urwen 斐茵/Fayen',
    '鹭石/Heronrock 暮光/Dusklight 铁翼/Ironwing 尖塔/Highspire 远眺/Farwatch 灯芯/Wick 贝灰/Shellash 隼崖/Hawkcliff 夜渡/Nightford 盲湾/Blindbay 鸥石/Gullstone 雾灯/Foglight'
  ]
};

function makeList(realm, people, loc) {
  const {id, culture} = realm;
  loc('name_list_' + culture,realm.zh+'姓名',realm.en+' Names');
  const known = names[id];
  const [men, women, families] = localNames[id];
  const putKeys = (prefix, entries) => entries.map((pair, i) => {
    const [zh, en] = pair.split('/');
    if (!zh || !en) throw Error('Incomplete Tidefall name ' + pair);
    const key = prefix + (i + 1);
    loc(key, zh, en);
    return key;
  }).join(' ');
  // In a given-name token CK3 interprets an underscore as a base-name
  // separator. Keep these keys alphanumeric, even for historical first names.
  function first(female, extra) {
    const historical = people.filter(p => p.culture === culture && p.female === female).map(p => p.name);
    const base = female ? known.women : known.men;
    const pool = new Set([...base.split(' '), ...extra.split(' '), ...historical]);
    return putKeys('Tidefolk' + id + (female ? 'F' : 'M'), [...pool]);
  }
  const fresh = putKeys('dynn_tf_' + id + '_', families.split(' '));
  const cadets = putKeys('dynn_tf_branch_' + id + '_', known.houses.split(' ').map((s, i) => {
    const [houseZh, houseEn] = s.split('/');
    const [placeZh, placeEn] = families.split(' ')[i].split('/');
    return placeZh + houseZh + '/' + houseEn + ' of ' + placeEn;
  }));
  return 'name_list_' + culture + ' = {\n' +
    '\tdynasty_name_first = yes\n' +
    '\tmale_names = { ' + first(false, men) + ' }\n' +
    '\tfemale_names = { ' + first(true, women) + ' }\n' +
    '\tdynasty_names = { ' + fresh + ' }\n' +
    '\tcadet_dynasty_names = { ' + cadets + ' }\n}';
}

// Job, education, second aptitude, fixed dispositions, one drawn disposition,
// age at entry, meeting place and the candidate's own account.
const trades = {
  mist: [
    ['雾海引航人','Fog Pilot','martial','learning','calm brave','patient stubborn',26,'storm',
      '来客蒙眼绕过长桌，报出每块响板的位置。「我领过十九艘船进港，靠的是礁间回声。第二十艘说我索价太高，还搁在那儿。」',
      'Blindfolded, the pilot circles my table and names each loose board. “I led nineteen ships in by the echoes off the reefs. The twentieth thought me dear. You can still see her out there.”'],
    ['赎船使','Ship Broker','diplomacy','intrigue','gregarious ambitious','deceitful generous',23,'hall',
      '三枚断开的船印拼成一条鱼。「海盗拿一块，船东拿一块，我拿一块。今春我赎回十二名水手。船东至今不肯赎船。」',
      'Three pieces of a seal fit together into a fish. “The pirates kept one, the owner one, and I the last. I brought twelve sailors home this spring. The owner still refuses to ransom the ship.”']
  ],
  pine: [
    ['断火队长','Firebreak Captain','martial','prowess','brave diligent','wrathful just',25,'storm',
      '斧柄上刻着一排小屋。「那条防火道上有七户人家。我亲手砍了第一根梁。七家活人都在，都还恨我。」',
      'Seven houses are carved on an axe handle. “They stood across my firebreak. I cut the first beam myself. All seven families lived. They still hate me.”'],
    ['炭山监秤','Charcoal Weigher','stewardship','intrigue','just stubborn','cynical humble',29,'hall',
      '一袋湿炭在殿砖上慢慢滴水。「林官按斤向您卖炭，按筐给炭工开钱。我问那多出来的水钱归谁，第二天就丢了差事。」',
      'A sack of charcoal drips on the tiles. “The forester sells by weight and pays his burners by the basket. I asked who got paid for the water. Next morning I had no work.”']
  ],
  frost: [
    ['听岩师','Stone Listener','learning','stewardship','patient diligent','paranoid compassionate',31,'bell',
      '来客把铜盏扣在石上，请我听。「矿里也这样响。头一次我叫人撤出来，白赔了一天工。第二次，矿主不听。」',
      'A bronze cup goes mouth down on the stone. “Hear that? The mine sounded just so. The first time I emptied it and lost a day’s work. The second time the owner would not listen.”'],
    ['炉前盟誓人','Forge Speaker','diplomacy','prowess','honest stubborn','generous ambitious',24,'hall',
      '半截铁链放到我手里。「每一环是一户欠薪的炉工。我把链子锁上库门，三天后钱就齐了。如今我在山里找不到活干。」',
      'A length of chain falls into my palm. “One link for each hearth owed wages. I chained the treasury shut. They paid in three days. Now no forge in the mountains will have me.”']
  ],
  dawn: [
    ['分渠吏','Sluice Clerk','stewardship','learning','diligent temperate','just greedy',22,'bell',
      '竹简上两列村名，每隔七日就掉转一次。「按旧例，上游总能先灌。我只把水册翻了个面，下游今年头一回收了两季。」',
      'Two columns of villages on a bamboo slip reverse every seventh day. “Upriver always watered first. All I did was turn the register over. For the first time the lower farms reaped twice.”'],
    ['田界说客','Boundary Advocate','diplomacy','stewardship','patient compassionate','ambitious humble',30,'hall',
      '「洪水把田界冲没了，邻居各说各的。」来客摊开十年前的嫁妆单，「幸好当年新娘连桑树的影子落在哪户田里都记下了。」',
      '“The flood took the field markers. No two neighbours agreed.” An old dowry list unfolds. “Luckily the bride had recorded even whose soil the mulberry shaded.”']
  ],
  reed: [
    ['渡棚医者','Ferry Physician','learning','diplomacy','compassionate calm','generous cynical',26,'storm',
      '来客把药箱分成干湿两层。「上层给人治病，下层装病人的信。封渡那年，我答应每个留在船上的人都替他们回一趟家。」',
      'The dry half of the chest holds remedies. The other holds letters. “When they closed the crossing I promised everyone left aboard that I would go home in their stead.”','lifestyle_physician'],
    ['芦荡递密人','Reed Courier','intrigue','martial','patient deceitful','brave paranoid',19,'storm',
      '一根芦管被剖开，里面卷着我的关防图。「昨晚我从南哨走到北哨，没人看我第二眼。若我为您做事，先得换掉那两班岗。」',
      'Inside a split reed is a plan of my defences. “I walked between both posts last night. Nobody looked twice. Hire me and we begin by changing both watches.”']
  ],
  glass: [
    ['背镜译官','Mirror Interpreter','diplomacy','intrigue','gregarious cynical','ambitious honest',23,'hall',
      '「两位使者隔着屏风议价，我从镜中看见他们在袖下比数。」来客轻轻一笑，「原来他们早把我的佣金也分好了。」',
      '“The envoys bargained across a screen. In a mirror I saw their fingers counting below their sleeves.” A small smile. “They had already divided my fee between them.”'],
    ['验印匠','Seal Examiner','intrigue','learning','diligent paranoid','just greedy',27,'bell',
      '「这道赦书用的是真印，字却是后来填的。」来客斜举一片蓝玻璃，墨迹下果然浮出旧字。那本是一张酒税收条。',
      '“The seal on this pardon is genuine. The words came later.” Through a sliver of blue glass I can just make out the old lettering. A receipt for wine duty.']
  ],
  salt: [
    ['驼队账师','Caravan Reckoner','stewardship','diplomacy','temperate ambitious','greedy generous',24,'hall',
      '来客递来三本账。「一本给关吏，一本给货主，还有一本给死在路上的人。您若雇我，第三本账得先结。」',
      'Three ledgers. “One for the customs men, one for the merchants, one for those who died on the road. If you hire me, we settle the third one first.”'],
    ['盐井缉私人','Salt Inspector','intrigue','prowess','brave cynical','vengeful diligent',29,'storm',
      '「他们把盐溶进运水的皮囊，过关再晒出来。」来客指了指唇边的裂口，「整整两年，每袋水都得我先尝。」',
      '“They dissolved salt in water skins, then dried it out beyond the gate.” A finger touches cracked lips. “For two years I had to taste every skin.”']
  ],
  dusk: [
    ['崖灯守望者','Cliff Warden','martial','prowess','brave zealous','vengeful calm',22,'storm',
      '褪色的灯罩上留着一道刀口。「有人付钱叫我熄灯。我没收。那一晚，他们来了六个，灯还是亮到了天明。」',
      'A blade has scored the faded lantern hood. “They paid me to darken the cliff. I gave it back. Six came that night. The light burned till dawn.”'],
    ['潮历抄写人','Tide Chronicler','learning','intrigue','humble patient','zealous cynical',33,'bell',
      '「每逢沉船，祭司就在潮历上添一道红线。」来客把十二页叠到灯前。红线聚在同一夜，那是旧灯塔换岗的日子。',
      '“For each wreck the priests draw a red line on the tide table.” Twelve pages rise against a lamp. Every line falls on the same night, when the old light changes hands.']
  ]
};

const skills = {
  diplomacy:['外交','Diplomacy'], martial:['军事','Martial'], stewardship:['管理','Stewardship'],
  intrigue:['谋略','Intrigue'], learning:['学识','Learning'], prowess:['勇武','Prowess']
};
const decision = 'tf_seek_talent_decision';
const campDecision = 'tf_seek_talent_camp_decision';
const nl = (...parts) => parts.filter(Boolean).join('\n');
const block = (key, ...parts) => key + ' = {\n' + nl(...parts).split('\n').map(line=>'\t' + line).join('\n') + '\n}';
const player = 'is_ai = no\nis_alive = yes';
const landed = 'is_landed = yes';
// CK3 1.21's is_landless_adventurer checks for an unlanded camp owner.
// Gate only this branch on the feature so the court path still works without it.
const adventurer = 'has_playable_adventurer_dlc_trigger = yes\nis_landless_adventurer = yes';
const eligible = block('OR', landed, block('AND', adventurer));
const available = nl('is_available_adult = yes',
  block('custom_description', 'text = tf_talent_open_inn', 'subject = root',
    'exists = root.location.county',
    block('root.location', 'has_holding = yes', 'is_occupied = no', 'is_raided = no',
      'NOT = { any_army_in_location = { is_army_in_siege = yes } }')),
  block('trigger_if', 'limit = { is_landless_adventurer = yes }',
    block('custom_description', 'text = tf_talent_not_visiting', 'subject = root',
      'NOT = { has_variable = ep3_laamp_decision_1000_is_visiting }')));

module.exports = function talent({put,loc,realms,people}) {
  const lists = [], draw = [], events = ['namespace = tf_talent'];
  function label(key, zh, en) { loc(key, zh, en); return key; }
  label(decision, '寻访潮生客', 'Seek a Tidefarer');
  label(campDecision, '寻访潮生客', 'Seek a Tidefarer');
  label(decision + '_desc',
    '旅舍门外有一根系满彩绳的木柱。每条绳子都替一位求职的异人作保。我托店主解下一根，他先摸了摸本地行会打的结。\n\n付8金作盘缠，面谈后可再付32金聘为廷臣，也可谢绝。三年后才能再次寻访。',
    'Each cord on the inn post stands surety for a traveller seeking work. I ask the keeper to untie one. His fingers stray first to the knots of the local guilds.\n\nPay 8 gold for passage. After the interview, hire the visitor as a courtier for 32 more gold or decline. The search can be repeated in three years.');
  label(campDecision + '_desc',
    '扎好营帐，我到镇上给旅舍的木柱添了一根彩绳。店主一眼认出了我打的水手结。「要找个能一道上路的？我倒认识一个人。」\n\n付8金作盘缠，面谈后可再付32金聘为营地随从，也可谢绝。三年后才能再次寻访。',
    'Once the tents are up, I tie a cord to the post outside the inn. The keeper recognises my sailor’s knot. “Looking for someone to share the road? I know just the person.”\n\nPay 8 gold for passage. After the interview, hire the visitor as a camp follower for 32 more gold or decline. The search can be repeated in three years.');
  label(decision + '_tooltip','从八地十六种行当中寻访一位人才。与你所在伯爵领文化相同的人更常应邀。','Meet a specialist from one of sixteen trades across the eight coasts. Those who share the culture of your current county are more likely to answer.');
  label(decision + '_confirm','解下一根彩绳','Untie a cord');
  label('tf_talent_open_inn','须身处未被占领、劫掠或围攻的地产。','You must be in a holding that is neither occupied, raided nor under siege.');
  label('tf_talent_not_visiting','须先结束当前的聚落拜访。','Finish your current settlement visit first.');
  label('tf_talent_hire','备下聘金，留在我的宫廷。','Take the fee and join my court.');
  label('tf_talent_hire_camp','收下聘金，营火旁有你的位置。','Take the fee. There is room by our fire.');
  label('tf_talent_refuse','路费已经付清。祝你一路顺风。','Your passage is paid. Fair winds to you.');

  for (const realm of realms) {
    lists.push(makeList(realm, people, loc));
    for (const [j, job] of trades[realm.id].entries()) {
      const [zh,en,primary,second,traits,choices,minAge,bg,zhStory,enStory,extra] = job;
      const key = 'tf_talent.' + (realm.index * 2 + j + 1);
      const recent = 'tf_talent_' + realm.id + '_' + (j + 1);
      const score = (skill,lang) => skills[skill][lang] + " #V [tf_guest.GetSkill( '" + skill + "' )]#!";
      const line = lang => score(primary,lang) + '   ' + score(second,lang);
      const guest = '[tf_guest.GetUIName]';
      const title = label(key + '.t', realm.zh + '的' + zh, en + ' of ' + realm.en);
      const desc = label(key + '.desc', guest + '，' + realm.zh + '来的' + zh + '。\n\n' + zhStory + '\n\n' + line(0),
        guest + ', ' + en + ' from ' + realm.en + '.\n\n' + enStory + '\n\n' + line(1));

      // Draw the trade before opening its interview. No employment until the
      // player accepts. A rejected guest remains available to the wider world.
      draw.push(block('10', 'modifier = { factor = 5 root.location.county = { culture = culture:' + realm.culture + ' } }',
        'modifier = { factor = 0 has_character_flag = ' + recent + ' }',
        'trigger_event = { id = ' + key + ' }'));
      const candidate = block('create_character',
        'location = root.location', 'culture = culture:' + realm.culture,
        'ethnicity = culture', 'faith = root.faith', 'rite = root.rite',
        'dynasty = generate', 'gender_female_chance = 50',
        'age = { ' + minAge + ' ' + (minAge + 15) + ' }', 'random_traits = no',
        ...Object.keys(skills).map(s => s + ' = ' + (s === primary ? '{ 7 11 }' :
          s === second ? '{ 8 13 }' : '{ 2 7 }')),
        ...traits.split(' ').map(k => 'trait = ' + k),
        extra && 'trait = ' + extra,
        block('random_traits_list','count = 1',...choices.split(' ').map(k => k + ' = { }')),
        block('random_traits_list','count = 1',
          'education_' + primary + '_2 = { weight = { base = 3 } }',
          'education_' + primary + '_3 = { weight = { base = 2 } }'),
        'save_scope_as = tf_guest');
      events.push(block(key, 'type = character_event','title = ' + title,'desc = ' + desc,
        'theme = realm', 'override_background = { reference = tf_' + bg + ' }',
        'left_portrait = { character = root animation = storyteller }',
        'right_portrait = { character = scope:tf_guest animation = personality_rational }',
        block('trigger',player,eligible,available),
        block('immediate', 'add_character_flag = { flag = ' + recent + ' years = 5 }',
          candidate, 'scope:tf_guest = { force_character_skill_recalculation = yes }'),
        // Camp followers use the same add_courtier effect as settled courtiers
        // (see vanilla ep3_laamp_decision_event.1033). Pay the recruit directly.
        block('option','name = { text = { first_valid = { triggered_desc = { trigger = { is_landless_adventurer = yes } desc = tf_talent_hire_camp } desc = tf_talent_hire } } }',
          block('trigger', eligible, 'gold >= 32', 'scope:tf_guest = { is_alive = yes is_imprisoned = no is_ruler = no }'),
          'pay_short_term_gold = { target = scope:tf_guest gold = 32 }', 'add_courtier = scope:tf_guest',
          'hidden_effect = { scope:tf_guest = { add_character_flag = { flag = blocked_from_leaving years = 3 } } }'),
        // A recruit created at a location is already in the local pool.
        block('option','name = tf_talent_refuse')));
    }
  }
  // A decision has one fixed group. Show only the appropriate entry and start
  // both cooldowns so gaining or losing land cannot immediately reroll a hire.
  function recruitment(key, other, group, status) {
    return block(key,
      'picture = { reference = "gfx/interface/illustrations/decisions/decision_tale.dds" }',
      'decision_group_type = ' + group, 'sort_order = 170', 'ai_check_interval = 0',
      'desc = ' + key + '_desc', 'selection_tooltip = ' + decision + '_tooltip',
      'confirm_text = ' + decision + '_confirm', 'cooldown = { years = 3 }', 'cost = { gold = 8 }',
      block('is_shown',player,status), block('is_valid', 'gold >= 40'),
      block('is_valid_showing_failures_only', available),
      block('effect', 'custom_tooltip = ' + decision + '_tooltip',
        block('hidden_effect', 'add_decision_cooldown = ' + other, block('random_list',...draw))),
      'ai_will_do = { base = 0 }');
  }
  const script = [
    recruitment(decision, campDecision, 'courtier', landed),
    recruitment(campDecision, decision, 'adventurer_minor', adventurer)
  ].join('\n\n');
  put('common/culture/name_lists/tf_names.txt', lists.join('\n\n') + '\n');
  put('common/decisions/tf_talent_decisions.txt', script + '\n');
  put('events/tf_talent_events.txt', events.join('\n\n') + '\n');
};
