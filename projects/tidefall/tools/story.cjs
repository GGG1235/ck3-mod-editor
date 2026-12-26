'use strict';

// Tidefall • The seven bells. All generated scripts and both languages go through
// the same editor pipeline as the map. A page number is the NEXT unread event.
module.exports = function story({ put, loc, realms }) {
  const events = ['namespace = tf_sea'];
  const decisions = [], modifiers = [], pages = [], links = [];
  const ids = new Set();
  const label = (key, pair) => { loc(key, pair[0], pair[1]); return key; };
  const indent = s => s.split('\n').map(l => '\t' + l).join('\n');
  const join = (...lines) => lines.filter(Boolean).join('\n');
  const block = (key, ...lines) => key + ' = {\n' + indent(join(...lines)) + '\n}';
  // The vanilla trigger also requires an adventurer government and a domicile.
  const adventurer = 'is_landless_adventurer = yes';
  const player = join('is_ai = no', 'is_alive = yes', 'OR = { is_landed = yes ' + adventurer + ' }');
  const fresh = 'NOT = { has_variable = tf_sea_page }';
  const set = (name, value) => 'set_variable = { name = tf_sea_' + name + ' value = ' + value + ' }';
  const hide = (...lines) => block('hidden_effect', ...lines);
  const ring = (id, days = 0) => {
    links.push(id);
    return 'trigger_event = { id = tf_sea.' + id + (days ? ' days = ' + days : '') + ' }';
  };
  const later = (id, days) => hide(
    set('page', id),
    'add_character_flag = { flag = tf_sea_wait days = ' + (days + 5) + ' }',
    ring(id, days)
  );
  const register = (id, ...parts) => {
    if (ids.has(id)) throw Error('Duplicate event ' + id);
    ids.add(id);
    events.push(block('tf_sea.' + id, 'type = character_event', ...parts));
  };
  const votes = ['port', 'seal', 'tide'];
  const score = key => "[ROOT.Char.MakeScope.Var('tf_sea_" + key + "').GetValue|0]";
  const totals = [
    '#bold 潮簿#!　港议 ' + score('port') + '　王印 ' + score('seal') + '　守潮 ' + score('tide'),
    '#bold Tide ledger#!   Harbours ' + score('port') + '   Crown ' + score('seal') + '   Tide ' + score('tide')
  ];
  const withVotes = pair => pair.map((s, i) => s + '\n\n' + totals[i]);
  const option = (zh, en, effects, trigger = '') => ({ zh, en, effects, trigger });
  function scene(id, bg, title, text, options, { theme = 'realm', gate, immediate } = {}) {
    const key = 'tf_sea.' + id;
    if (!gate) pages.push(id);
    register(id,
      'title = ' + label(key + '.t', title),
      'desc = ' + label(key + '.desc', text),
      'theme = ' + theme,
      'override_background = { reference = tf_' + bg + ' }',
      'left_portrait = { character = root animation = storyteller }',
      block('trigger', player, gate || 'var:tf_sea_page = ' + id),
      // Keep a pending page while the player reads it, including on succession.
      block('immediate', !gate && 'add_character_flag = tf_sea_reading', immediate),
      ...options.map(({ zh, en, effects, trigger }, i) => block('option',
        'name = ' + label(key + '.' + 'abcd'[i], [zh, en]),
        trigger && block('trigger', trigger),
        !gate && hide('remove_character_flag = tf_sea_reading', 'remove_character_flag = tf_sea_wait'),
        effects
      ))
    );
  }
  function decision(name, title, desc, tip, confirm, shown, effect, picture = 'decision_tale') {
    const key = 'tf_sea_' + name + '_decision';
    label(key, title);
    decisions.push(block(key,
      'picture = { reference = "gfx/interface/illustrations/decisions/' + picture + '.dds" }',
      'decision_group_type = major', 'sort_order = 180', 'ai_check_interval = 0',
      'desc = ' + label(key + '_desc', desc),
      'selection_tooltip = ' + label(key + '_tooltip', tip),
      'confirm_text = ' + label(key + '_confirm', confirm),
      block('is_shown', player, shown), block('effect', effect), 'ai_will_do = { base = 0 }'
    ));
  }
  const modNames = new Set();
  function modifier(id, zh, en, icon, stats) {
    const key = 'tf_sea_' + id + '_modifier';
    if (modNames.has(id)) throw Error('Duplicate modifier ' + id);
    modNames.add(id);
    label(key, [zh, en]);
    modifiers.push(block(key, 'icon = ' + icon, stats));
  }
  function grant(id, years, county = false) {
    if (!modNames.has(id)) throw Error('Missing modifier ' + id);
    return 'add_' + (county ? 'county' : 'character') + '_modifier = { modifier = tf_sea_' + id + '_modifier years = ' + years + ' }';
  }
  // Check ownership at settlement, including after a move or succession.
  // An adventurer's map location is never a valid county target.
  const provisions = amount => 'domicile = { change_provisions = ' + amount + ' }';
  const capital = (effects, camp) => join(
    block('if', 'limit = { ' + adventurer + ' }', camp),
    block('else_if', 'limit = { is_landed = yes capital_county ?= { holder = root } }',
      block('capital_county', effects)));
  const control = n => capital('change_county_control = ' + n,
    provisions((Math.abs(n) >= 9 ? 'minor' : 'miniscule') + '_provisions_' + (n > 0 ? 'gain' : 'loss')));
  const local = (id, y) => capital(grant(id, y, true), grant('camp_' + id, y));
  const all = (id, y) => join(
    block('if', 'limit = { ' + adventurer + ' }', grant('camp_' + id, y)),
    block('else_if', 'limit = { is_landed = yes }',
      block('every_held_title', 'limit = { tier = tier_county }', grant(id, y, true))));
  const money = n => (n < 0 ? 'remove_short_term_gold = ' : 'add_gold = ') + Math.abs(n);
  const fame = n => 'add_prestige = ' + n;
  const faith = n => 'add_piety = ' + n;
  const stress = n => 'add_stress = ' + n;
  const fear = n => 'add_dread = ' + n;
  const effect = (...args) => args.join('\n');

  modifier('beacons', '领港灯列', 'Pilot Lights', 'county_modifier_control_positive',
    'travel_danger = -8\nmonthly_control_change_when_below_baseline_add = 0.25');
  modifier('bread', '按户开的粮仓', 'The Common Granary', 'county_modifier_opinion_positive',
    'popular_opinion_add = 8\nprosperity_growth_factor = 0.08');
  modifier('quay', '市舶新埠', 'The New Quay', 'county_modifier_prosperity_positive',
    'build_gold_cost = -0.08\nprosperity_growth_factor = 0.12');
  modifier('toll', '铁索与关卡', 'Chains Across the Harbour', 'county_modifier_control_mixed',
    'garrison_size = 0.15\npopular_opinion_add = -8');
  modifier('scar', '缺口未平', 'An Open Breach', 'county_modifier_opinion_negative',
    'travel_danger = 5\nprosperity_growth_factor = -0.10\npopular_opinion_add = -6');
  modifier('watch', '轮值海防', 'The Rotating Watch', 'county_modifier_control_positive',
    'garrison_size = 0.12\nlevy_size = 0.08');
  modifier('camp_beacons', '引路灯笼', 'Trail Lanterns', 'travel_positive',
    'character_travel_safety = 8\ncharacter_travel_speed_mult = 0.05');
  modifier('camp_bread', '随营粮车', 'Travelling Granary', 'travel_positive',
    'provisions_capacity_mult = 0.10\nprovisions_gain_mult = 0.08');
  modifier('camp_quay', '沿港补给契', 'Harbour Supply Contract', 'travel_positive',
    'provisions_gain_mult = 0.12\ncharacter_travel_speed_mult = 0.08');
  modifier('camp_toll', '随行护卫队', 'Hired Escort', 'stewardship_mixed',
    'character_travel_safety = 12\nprovisions_use_mult = 0.08');
  modifier('camp_scar', '受潮的行粮', 'Waterlogged Stores', 'travel_negative',
    'provisions_use_mult = 0.10\ncharacter_travel_safety = -5');
  modifier('camp_watch', '营地轮哨', 'Camp Watch', 'travel_positive',
    'character_travel_safety = 12\nprowess = 1');
  modifier('camp_shelter', '沿岸避风帐', 'Coastal Shelters', 'travel_positive',
    'provisions_use_mult = -0.08\ncharacter_travel_safety = 6');
  modifier('camp_silence', '夜哨空缺', 'An Unmanned Watch', 'travel_negative',
    'character_travel_safety = -6\ncharacter_travel_speed_mult = -0.08');
  modifier('salvage', '打捞专营权', 'Salvage Monopoly', 'stewardship_mixed',
    'monthly_income_mult = 0.08\ndirect_vassal_opinion = -5');
  modifier('book', '读水之人', 'Reader of Water', 'learning_positive',
    'learning = 2\nstress_gain_mult = -0.08');
  modifier('oars', '与舟子共食', 'At the Boatmen’s Table', 'social_positive',
    'diplomacy = 1\ndirect_vassal_opinion = 5');
  modifier('edict', '执印者', 'Bearer of the Seal', 'martial_positive',
    'martial = 2\nknight_limit = 1');
  modifier('vigil', '长夜听潮', 'Vigil by the Sea', 'stress_positive',
    'monthly_piety = 0.4\nstress_gain_mult = -0.10');
  modifier('leak', '走漏的密令', 'A Leaked Order', 'prestige_mixed',
    'intrigue = 1\nmonthly_prestige = -0.4');

  // Each of the eight founders has a private grievance, two very different
  // letters in reply, and a voluntary public settlement in their home county.
  const origins = {
    mist: [
      ['航记的最后一页', 'The Last Leaf of the Log'],
      ['雾港干出一条旧街。一个缝帆人沿着石阶走进厅里，把我的航记搁在丈夫汀柏手边。\n\n那年船里挤满逃难的人，船底已经碰礁。我凿开船板，乘小艇去报信。汀柏一直以为无人活着上岸。缝帆人翻到末页，指着那行“空船”问我，改几个字要收多少笔墨钱。', 'A street has dried out at Havenport. A sailmaker climbs it and lays my log beside my husband Tinbo.\n\nThat night the refugee ship grounded. I broke the planks and took a skiff for help. Tinbo believes nobody else reached land. The sailmaker points to my last entry, “Empty vessel.” How much, he asks, does ink cost?'],
      ['让他口述，每个名字我亲笔补上。', 'I will write down every name he gives me.', effect(fame(-65), stress(15)),
        '亡者的船票', 'Tickets for the Dead', '汀柏念到第四十个名字时，码头上有人举起半张船票。接着又举起十几张。凭票来领遗物的人整整排了三天，最后两家认回了失散的亲人。', 'At the fortieth name a woman holds up half a passage token. A dozen more follow. The queue for lost belongings lasts three days. Two families find living kin at the end of it.', effect(faith(80), local('bread', 6))],
      ['付他封口钱，航记交给我。', 'Buy his silence and take the log.', money(-24),
        '潮线上的字', 'Letters at the Tide Line', '缝帆人果真闭口不言。他把四十人的名字缝进了公用的引港帆，每次升帆，全城都能读到。卫兵撕帆的那天，三艘船在外海搁浅。', 'The sailmaker keeps his word. He has sewn forty names into the pilot sail. The town can read them every time it rises. The day my guards tear it down three ships run aground.', effect(control(-10), grant('leak', 4))],
      ['立无名船户籍', 'Register the Nameless Passengers'], ['让遇难者家属凭旧船票继承渔位。', 'Let surviving tickets establish fishing rights.'], 'oars', 'beacons'
    ],
    pine: [
      ['杉灰里的绿铜', 'Green Bronze in the Ash'],
      ['我烧过的松林下埋着一口铜钟。钟腹熔进了十二把斧头，斧柄的铁箍上有我军的戳记。\n\n妻子秋练带来当年的军图。我曾指着这片林子说，敌骑要走这里。她翻过图纸，背面画满炭工们的冬屋。', 'A bell lies beneath the pines I burned. Twelve axes are fused to its skirt. Their ferrules bear my army’s mark.\n\nMy wife brings the campaign map. I once traced the path of the enemy horsemen across it. She turns it over. On the back are the charcoal burners’ winter homes.'],
      ['把禁猎地分给失家的炭工。', 'Give the displaced families my hunting preserve.', effect(fame(-45), control(-4)),
        '新芽划界', 'Sapling Boundaries', '炭工以新杉圈出旧宅，又把军图缝成一面旗。他们在每家屋外留下两桶清水，连敌军走过的那条道上也有。', 'The burners mark their homes with saplings and stitch the map into a flag. Two water barrels stand at every door, even on the road the horsemen used.', local('watch', 8)],
      ['按战利品收走铜钟，斧头回炉。', 'Claim the bell as spoils and melt down the axes.', effect(money(22), fear(5)),
        '无人守的火道', 'An Empty Firebreak', '最好的斧手在夜里走了。雷火再起时，守备队花了半天才撬开器库。焦土又向赤杉堡逼近半里。', 'The best axemen slip away. When lightning strikes, the garrison loses half a day breaking into the tool shed. The black line creeps closer to Emberkeep.', effect(local('scar', 5), stress(12))],
      ['重开赤杉防火道', 'Reopen the Firebreaks'], ['由原驻军与炭工共同巡林，烧林令须两方签字。', 'Pair soldiers with charcoal burners. Both must sign any order to burn.'], 'edict', 'watch'
    ],
    frost: [
      ['三年欠薪', 'Three Winters in Arrears'],
      ['矿工把父王的棺钉摆在寒炉前。钉上的印跟退潮后出土的契书一样。父亲拿最富的一条矿脉做抵押，请铸钟城替他浇了一座青铜墓门。\n\n“我们替他下了三年井。”老矿工递给我一把小锤，“您想先听哪一天的账？”', 'The miners lay my father’s coffin nails before Coldforge. They bear the stamp on a deed uncovered by the ebb. He pledged our richest seam to the bellfounders for a bronze tomb door.\n\n“We went underground for him for three years.” An old miner offers a small hammer. “Which day’s account shall we start with?”'],
      ['拆门抵薪。由我敲第一锤。', 'Take the door as wages. I will strike first.', effect(faith(-65), stress(10)),
        '门后的账房', 'Behind the Door', '铜门落地，背面露出整排工名和班次。工头怕账本受潮，早把账铸在门上。工人重开了两座封井。', 'On the back of the fallen door are names and shifts. Afraid of damp, the foreman had cast his ledger in bronze. Two shafts reopen.', effect(money(38), local('quay', 5))],
      ['把领头人征入守备队，按兵饷发。', 'Enlist the ringleaders and pay them as guards.', grant('edict', 3),
        '倒着点名', 'A Backward Roll Call', '守备队从最小的孩子念起，凡有亲人在井下丧生的，一律免操。最后只剩队长一个人在练兵场上。', 'The new guards read the roll from youngest to oldest. Any family that lost a miner is excused drill. Only the captain remains in the yard.', effect(control(-14), fame(-40))],
      ['将矿契刻在炉墙', 'Carve the Mining Deed in Stone'], ['在寒炉公示工价与矿权，准许工头查阅王室账簿。', 'Publish wages and mineral rights at Coldforge and open the royal accounts.'], 'book', 'quay'
    ],
    dawn: [
      ['一尺水痕', 'A Foot of Water'],
      ['姐姐秋练从松烬寄来一段门框。上头有我幼时量身高的刻线，最上面一道是多年前那场洪水。\n\n我偷开闸门救了金穗城。下游的门框被捞起时，尚有一只童鞋卡在铰链上。如今退潮露出一条泄洪渠，渠首又挂着同一把锁。', 'My sister sends a doorpost from Ashpine. Above the notches that measured our childhood stands the line of the great flood.\n\nI secretly opened the gates to save Goldsheaf. A child’s shoe was caught in the hinges when the post washed up downstream. The ebb has exposed a floodway secured by that very lock.'],
      ['将一把闸钥交给下游的村长。', 'Entrust a floodgate key to the lower villages.', control(-8),
        '两把钥匙', 'Two Keys', '第一次合闸花了整夜。第二次只用一刻钟，两岸的孩子已经学会隔水传灯。田里的水正好漫到稻秧一半。', 'The first closure takes all night. The second takes minutes. Children on opposite banks have learnt to signal by lantern. Water stands halfway up the rice shoots.', effect(local('bread', 7), faith(35))],
      ['把水位簿锁进宫里，免得民心动摇。', 'Lock away the gauges to avert a panic.', effect(fear(6), control(5)),
        '空荡荡的粮船', 'Empty Grain Barges', '船照常来，船舱里只有成捆的湿稻草。下游的农户用最廉价的货物，演示了一次他们的收成。', 'The barges arrive on time, laden with wet straw. The farmers have chosen the cheapest possible way to demonstrate the size of their harvest.', effect(money(-25), local('scar', 4))],
      ['颁行两岸水尺', 'Adopt a Common Flood Gauge'], ['各村按相同刻度抄录水位，任何人都可查阅旧年开闸记录。', 'Set one gauge on both banks and publish every old gate order.'], 'book', 'bread'
    ],

    reed: [
      ['六年前那面旗', 'A Flag Six Years Dead'],
      ['漂来的疫船上挂着兄长沧衡的旗。他死于六年前。旗角三道针脚，是我行医时教他标记隔离病舍的暗号。\n\n一名水手在舷边咳得直不起腰。他举起一只药箱，箱上刻着刚从泥里露出来的铸钟城门。', 'A sick ship flies my brother Cangheng’s flag. He died six years ago. Three stitches in the corner are the signal I taught him for an isolation ward.\n\nA sailor doubles over coughing. He lifts a medicine chest carved with the gate of the bellfounders’ city, newly risen from the mud.'],
      ['在芦洲设病舍。我上船诊脉。', 'Open an island ward. I will examine the crew.', effect(money(-18), stress(10)),
        '旗上的第四针', 'The Fourth Stitch', '活下来的船医补上第四针，表示可以归航。沧衡把自己的旗留给了每一艘无主的病船。今天港口升起了五面。', 'The surviving surgeon adds a fourth stitch, marking the ship fit for passage. Cangheng gave his flag to every abandoned sick ship. Today five such flags rise in the harbour.', effect(faith(85), grant('book', 6))],
      ['拦在外汀，等他们把旗降下来。', 'Hold them offshore until they lower the flag.', control(8),
        '从河底进城', 'Through the Riverbed', '病人趁夜沿退干的河床进了回汀。我在面包铺门前认出了船医的药箱，铺里正挤满领药的孩子。', 'The sick walked into Reedhaven along the dry riverbed. I recognise the surgeon’s chest at the bakery door. The shop is full of children waiting for medicine.', effect(local('scar', 5), stress(22))],
      ['为病船立第四针', 'Recognise the Fourth Stitch'], ['保证接治任何依约挂旗的船只，病舍由王库常年供养。', 'Guarantee a shore ward to every vessel flying the marked flag.'], 'vigil', 'bread'
    ],
    glass: [
      ['一只左手', 'A Left Hand'],
      ['我用王室珍藏换回了被扣押的使者。回来的姑娘却用左手接酒，而使者早年已失去左手。\n\n她摊开手心，上面有铸钟城的火印。“真使者教过我所有人的名字。她让我活着走出那里，替她看看海。”', 'I spent the royal collection to ransom our envoy. The girl who returned takes wine in her left hand. Our envoy lost that hand years ago.\n\nA foundry brand marks her palm. “She taught me all your names. She told me to get out alive and see the sea for her.”'],
      ['给她自己的名字和一间有窗的屋子。', 'Give her her own name and a room with a window.', fame(-55),
        '刻在杯底的归路', 'A Route in the Glass', '姑娘将赎金单上的玻璃杯倒转过来。每个杯底的凸点对应一座礁，她凭记忆画出了使者被关押的地窖。三名俘虏已从那儿逃出。', 'The girl turns over the cups pictured on the ransom bill. Each raised point marks a reef. From memory she draws the cellar where the envoy was held. Three prisoners escape.', effect(grant('oars', 5), faith(55))],
      ['让她继续扮使者，今晚必须赴宴。', 'She will play the envoy at tonight’s feast.', fame(65),
        '敬缺席的人', 'To the Absent', '曼里克祝酒时，姑娘慌忙把酒杯换到了右手。席上所有人都跟着换了手。第二天，有人送来一张新的赎金单。', 'At Manrik’s toast the girl hurriedly changes hands. Everyone at the table follows suit. A second ransom demand arrives the next morning.', effect(money(-30), grant('leak', 4))],
      ['结清第二份赎单', 'Settle the Second Ransom'], ['赎回仍在海外的使团，今后每份外交凭证一式两份。', 'Recover the remaining embassy abroad and require duplicate credentials.'], 'oars', 'quay'
    ],
    salt: [
      ['盐比墨白', 'Salt Is Whiter Than Ink'],
      ['退潮露出定国契书的陶版。商会拿着拓片问我，为何少了一行“经白阶者，十取其一”。\n\n那行是我加的。年轻时我靠这笔税赎出了全城的粮仓。过了二十年，仓里的粮早吃完了，收税的人却越来越多。', 'The ebb uncovers a clay copy of our founding charter. The merchants ask why the sentence “One part in ten at Whitesteps” is missing.\n\nI added it myself. As a young man I bought back the granaries with that tax. Twenty years later the grain is gone. The collectors have multiplied.'],
      ['洗掉我写的那行。容我亲自退第一笔税。', 'Wash it off. I will make the first refund myself.', effect(money(-26), fame(-30)),
        '秤盘里的婚戒', 'A Ring in the Scales', '老盐妇用退税赎回了婚戒。她把戒指搁在秤盘里，叫邻人都来试秤。白阶从早到晚排满了卸货的驳船。', 'An old seller redeems her wedding ring and uses it to test the scales for all her neighbours. Barges queue at Whitesteps from dawn until dark.', effect(local('quay', 7), money(34))],
      ['陶版只是一份草稿。继续收费。', 'Call the tablet a draft. Collect the tenth.', money(44),
        '绕山而行', 'Round the Mountains', '驮队宁肯多走四天山路。税关从此只收得到自家军队的钱，我在新账上看见同一袋金币进出了三回。', 'Caravans prefer four more days in the hills. Only my own soldiers pay the toll. One purse appears three times in the new accounts.', effect(local('toll', 6), control(-12))],
      ['重铸白阶公秤', 'Cast the Whitesteps Standard'], ['让盐户持有砝码的母模，王室保留查验权。', 'Give the master mould to the salt sellers and reserve inspection rights.'], 'book', 'quay'
    ],
    dusk: [
      ['灯下有礁', 'Rock Under the Light'],
      ['我在流亡时靠一群收捞沉船的人活了下来。归来的第一夜，我又看见他们在悬崖下提灯，把远船引向暗礁。\n\n妮希把一只湿靴摆在火旁。靴里有我当年写下的欠条。领头的老舵手来收账了。', 'I owe my years in exile to the wreckers. On my first night home their lanterns still lure ships onto the rocks below the cliffs.\n\nNishi sets a wet boot beside the fire. Inside is a note in my own hand. The old helmsman has come to collect.'],
      ['把欠条换成守灯人的薪契。', 'Exchange my debt for a lightkeeper’s stipend.', money(-22),
        '一盏不动的灯', 'A Light That Stays Still', '老舵手不识字，他把每艘平安进港的船刻在塔柱上。两个月后，木匠问我能否准他换一根更粗的柱子。', 'The helmsman cannot write. He cuts a notch in the tower post for each safe arrival. After two months the carpenter asks for a thicker post.', effect(local('beacons', 8), money(25))],
      ['准他们再捞一季。只此一季。', 'Grant one last season of wrecks.', effect(money(30), stress(10)),
        '岸上的空桶', 'Empty Casks Ashore', '老舵手送来约定的半数战利品。十七只木桶，桶底全部穿孔。最后一艘被诱上礁的船运的是栖鸦堡过冬的灯油。', 'My half of the spoils arrives. Seventeen casks, every one pierced. The last ship carried Rookrest’s winter lamp oil.', effect(control(-9), local('scar', 6))],
      ['立栖鸦堡灯约', 'Charter the Rookrest Light'], ['商船交灯油，旧日的捞船人负责引航。', 'Merchants provide oil. Former wreckers pilot ships in.'], 'edict', 'beacons'
    ]
  };

  const hearings = {
    mist: ['缝帆人把一张船票撕成两半。一半交给孤儿，一半交给我。“下回他们来，别再问是谁的孩子。”', 'The sailmaker tears a ticket in half, giving one piece to an orphan and one to me. “Next time they come, do not ask whose child it is.”'],
    pine: ['炭工们带了一车杉苗。第一棵该种在哪里，军官指向隘口，老妇指向焦黑的灶台。', 'The burners wheel in a cart of saplings. Where shall the first go? An officer points at the pass. An old woman points at a blackened stove.'],
    frost: ['刻契的石匠请我写第一行。我提笔写下父亲的名字，又在旁边添了两个字，“欠薪”。', 'Asked to write the first line, I inscribe my father’s name. Beside it I add two words. Wages owed.'],
    dawn: ['上游带来金穗城的尺，下游带来一根芦苇。两把尺并排放在桌上，芦苇上的洪水痕高了一截。', 'The upper villages bring the capital’s gauge. The lower villages bring a reed. Laid side by side, the flood mark on the reed stands higher.'],
    reed: ['一家人带着沧衡的旗来认领病船。药师说，船上共有六十四个病人。来人答道，“那就把六十四张床都算上。”', 'A family brings Cangheng’s flag to claim a sick ship. The apothecary counts sixty-four patients. “Then count sixty-four beds,” they say.'],
    glass: ['新凭证送到的时候，姑娘把纸举到烛火前，指出水印里多出的一笔。她说，真使者临别前也教过她这个。', 'The girl holds a new credential before a candle and finds an extra stroke in the watermark. The envoy taught her that before they parted, too.'],
    salt: ['老盐妇把自己的一枚戒指交给铸匠。“别熔了它。刻个缺口，往后让我孙女也能验这把秤。”', 'The salt seller gives the founder a ring. “Don’t melt it. Cut a notch so my granddaughter can test these scales herself.”'],
    dusk: ['老舵手把暗礁的位置一一画在桌上。最后他用木炭给自己画了一座小屋，画在灯塔旁。', 'The helmsman marks every reef on the table. Last of all he sketches a tiny house for himself beside the tower.']
  };
  const postpone = option('暂且收起。日后可通过决议“启封潮簿”再来。',
    'Set it aside. I can open the ledger later by decision.',
    hide('add_character_flag = tf_sea_paused', 'remove_variable = tf_sea_page'));
  const opening = [block('if', 'limit = { ' + adventurer + ' }', set('page', 18), ring(18))];
  for (const [i, r] of realms.entries()) {
    const [title, desc, a, b, action, purpose, skill, county] = origins[r.id];
    const id = 10 + i;
    opening.push(block('else_if', 'limit = { this = character:' + r.ruler + ' }', set('page', id), ring(id)));
    const choices = [a, b].map(([zh, en, cost, tz, te, dz, de, result], j) => {
      const letter = 30 + i * 2 + j;
      scene(letter, j ? 'storm' : 'hall', [tz, te],
        [dz + '\n\n港口还有一封信。铸钟城的七个钟架全空了，请我派人去看。', de + '\n\nA second letter asks me to inspect seven empty frames in the bellfounders’ city.'],
        [option('备船。此案仍可在决议中重审。', 'Prepare a boat. I can revisit this by decision.',
          effect(result, hide('add_character_flag = tf_sea_home_open'), later(200, 40)))]);
      const family = block('if', 'limit = { character:' + (r.ruler + 100) + ' ?= { is_alive = yes } }',
        'character:' + (r.ruler + 100) + ' = { add_opinion = { target = root modifier = ' +
        (j ? 'disrespect_opinion opinion = -10' : 'respect_opinion opinion = 15') + ' } }');
      return option(zh, en, effect(cost, family, later(letter, j ? 68 : 49)));
    });
    const special = require('./traits.cjs').branch(r);
    choices.push(option(special.zh, special.en, effect(special.result, later(30 + i * 2, 58)), 'has_trait = tf_mark_' + r.id));
    scene(id, 'hall', [r.zh + ' · ' + title[0], r.en + ' · ' + title[1]], desc, [...choices, postpone]);
    const callback = 410 + i;
    const countyTarget = 'title:' + r.county;
    const ownsHome = join('is_landed = yes', 'this = character:' + r.ruler, countyTarget + ' = { holder = root }');
    const settle = (...effects) => join(block('if', block('limit', ownsHome), ...effects),
      block('else', hide('add_character_flag = tf_sea_home_open')));
    decision('home_' + r.id, action, purpose,
      [r.hero + '的旧案。决议将在' + r.capital + '留下十年影响。', r.heroEn + '’s unfinished business. The effects last a decade in ' + r.capitalEn + '.'],
      ['召集当事人', 'Call the witnesses'],
      join(ownsHome, 'has_character_flag = tf_sea_home_open'),
      join(hide('remove_character_flag = tf_sea_home_open', 'add_character_flag = tf_sea_home_hearing'), ring(callback)),
      'decision_realm');
    scene(callback, 'hall', action,
      hearings[r.id].map((s, lang) => s + '\n\n' + purpose[lang]),
      [option('由我的府库承担。', 'Charge my treasury.', settle(money(-38), grant(skill, 7), countyTarget + ' = { ' + grant(county, 10, true) + ' }')),
       option('准许各户自筹，地方自行议事。', 'Let the households fund and govern it.', settle(fame(-50), faith(65), countyTarget + ' = { change_county_control = -8 ' + grant(county, 10, true) + ' }'))],
      { gate: 'has_character_flag = tf_sea_home_hearing', immediate: 'remove_character_flag = tf_sea_home_hearing' });
  }
  opening.push(block('else', set('page', 19), ring(19)));
  scene(18, 'storm', ['营火旁的委托', 'A Commission by the Campfire'],
    ['入夜，一名背着秤杆的姑娘走进营地，把八枚不同的铜钱排在火边。“八座港口都肯出钱，谁也不肯让对方先碰那七口钟。你没有城门要守，正好替我们走这一趟。”\n\n她叫阿蓼。退潮后，通往铸钟城的石路只露出半边。\n\n在野时，你的选择影响营地补给与旅途。若途中取得领地，后续决议将按当时的身份结算。',
     'At dusk a girl carrying a balance lays eight different coins by our fire. “Eight ports will pay, but none will let another touch the seven bells first. You have no gates to guard. Will you go for us?”\n\nHer name is A-Liao. The tide has uncovered half the old road to the bellfounders’ city.\n\nAs an adventurer your choices affect camp provisions and travel. If you settle, later choices will apply to your own lands.'],
    [option('先分她一袋干粮，天亮就动身。', 'Share a sack of rations and leave at dawn.',
       effect(control(-5), fame(55), later(200, 35))),
     option('请八港派向导，等路干透再出发。', 'Ask the ports for guides. Wait for the road to dry.',
       effect(local('beacons', 2), later(200, 62))), postpone]);
  scene(19, 'storm', ['岸上最后一扇门', 'The Last Door on Shore'],
    ['一个捞贝的孩子把门环卖给了我的厨娘。孩子说，海退到从前的城墙外，从街口算起，第七家铺子还在卖钟。\n\n我去时铺子里只坐着个老太太。她正用外衣擦一座空秤。“终于有个带印章的人来了。”她说。', 'A child sells my cook a door knocker. The sea has retreated beyond the old walls. Seven doors down, the child says, someone still sells bells.\n\nI find an old woman polishing an empty scale with her sleeve. “At last,” she says, “someone with a seal.”'],
    [option('我替她把铺子的门安回去。', 'I will hang the door for her.', effect(stress(-12), later(200, 28))),
     option('先丈量新露出的街道，划归领地。', 'Survey the streets for my domain.', effect(money(14), control(-6), later(200, 66))), postpone]);
  const ready = join(player, fresh, 'NOT = { has_character_flag = tf_sea_paused }');
  register(1, 'hidden = yes', block('trigger', ready),
    block('immediate', block('if', block('limit', ready), ...votes.map(v => set(v, 0)), ...opening)));

  scene(200, 'bell', ['铸钟城 · 空架', 'Bellfounders’ City · Empty Frames'],
    ['退潮后的铸钟城里，卖鱼的石案上还有一道道刀口。守秤的阿蓼从七座空钟架下各挖出一小截断绳。绳头平齐，有人赶在淹城前把七口海钟搬走了。\n\n“灯、粮、狱、债、疫、兵、潮。每口钟管一桩事。钟绳交给谁，谁就有权写下次的沿岸誓约。”她递给我一本空白的潮簿。\n\n每次选港议、王印或守潮。集齐四票可立对应新约，分票另有出路。', 'Knife marks still score the fish stalls. A-Liao, keeper of the scales, digs up seven scraps of rope. Every end is clean cut. Someone moved the bells before the flood.\n\n“Lights, grain, gaol, debt, sickness, arms, tides. Each bell grants one power. Whoever holds the ropes writes the next shore compact.” She gives me an empty ledger.\n\nFour votes for Harbours, Crown or Tide unlock their charter. A divided vote has a way out.'],
    [option('雇潜水人，沿旧航道找。', 'Hire divers to trace the channel.', effect(money(-18), grant('book', 3), later(210, 75))),
     option('征用网船，跟着春汛走。', 'Requisition nets and wait for the spring flood.', effect(control(-5), local('watch', 2), later(210, 156)))]);

  // The bell's destination is recorded on the day the rope changes hands.
  // The page reached months later is specific to that ruling; it carries the
  // local consequences, so an heir inherits outstanding liabilities as well.
  modifier('proof', '各港相认的铜票', 'Tokens Honoured in Every Port', 'diplomacy_positive',
    'diplomacy = 2\nmonthly_income_mult = 0.04');
  modifier('chain', '铁链封江', 'Chain Boom', 'martial_positive',
    'defender_advantage = 4\nmonthly_income_mult = -0.04');
  modifier('remission', '免息年', 'A Year Without Interest', 'stewardship_mixed',
    'monthly_income_mult = -0.06\ndirect_vassal_opinion = 8');
  modifier('shelter', '风暴收容所', 'Storm Shelters', 'county_modifier_opinion_positive',
    'popular_opinion_add = 8\ntravel_danger = -6');
  modifier('hospice', '潮间医舍', 'Infirmary on the Flats', 'learning_positive',
    'health = 0.15\nlearning = 1');
  modifier('silence', '无人报更', 'No One Calls the Watch', 'county_modifier_opinion_negative',
    'monthly_control_change_when_below_baseline_mult = -0.25\ntravel_danger = 6');
  const bells = [
    [
      ['一 · 灯钟', 'I · The Light Bell'], 'storm',
      ['港外的礁石长着铜绿。潜水人剥开藤壶，一口倒扣的钟露出三只灯座。\n\n旧时浓雾里，第一声报方位，第二声报吃水，第三声留给无人担保的船。领港人只肯教前两声。他们说，第三声会把海盗也领回家。', 'The reef has a green patina. Beneath the barnacles the divers find an overturned bell and three lamp sockets.\n\nIn fog the first note gave direction, the second depth. A third guided ships without a sponsor. The pilots refuse to teach it. Pirates, they say, also need a way home.'],
      ['渔家轮流值灯，三声都教。', 'Teach all three notes to the fishing families.', money(-15),
        '夜班的祖母', 'Grandmother’s Watch', '最先学会三声的是个耳背的老妇。她在灯座上放了三只水碗，看水纹报更。走失的渔船靠岸时，船上站着她出海七年的儿子。', 'A hard-of-hearing grandmother masters all three notes by reading ripples in three bowls. Her son stands aboard the first lost ship she brings home. He has been away seven years.', effect(local('beacons', 7), fame(45))],
      ['只给缴过灯税的船领路。', 'Guide ships whose light dues are paid.', money(32),
        '一张湿税票', 'A Wet Receipt', '税吏在一具遗体的靴里找到盖过印的税票。船主把票买下，却忘了分送各船。我的港督从此坚持每张税票另收一份抄写钱。', 'A stamped receipt turns up in a dead sailor’s boot. The owner paid for his fleet but failed to distribute the receipts. My harbourmaster now charges for copies.', effect(grant('salvage', 4), control(-9))],
      ['日落后禁航，灯钟用来报雾。', 'Close the channel at dusk. Sound only for fog.', fame(-25),
        '雾里的一夜', 'A Night in Fog', '商队在岸上挤了一夜。清晨雾散，大块山岩正堵在昨晚的航线上。商人们捐了搭帐篷的帆布，却坚持让我赔偿腐坏的果子。', 'Merchants sleep ashore. Morning reveals a landslide across last night’s course. They donate sailcloth for shelters but charge me for the spoiled fruit.', effect(money(-12), local('shelter', 8))]
    ],
    [
      ['二 · 粮钟', 'II · The Grain Bell'], 'hall',
      ['磨坊的钟罩每翻过来一次，恰能装下三户人家一冬的麦子。钟缘新焊过，厚了一指。\n\n阿蓼用炭笔描出原来的刻度。按旧刻度，官仓已经亏空五年。按新刻度，明天来领粮的街坊会少吃六周。', 'An upturned bell at the mill holds three families’ winter grain. A finger of new bronze thickens its rim.\n\nA-Liao traces the old measure in charcoal. By that mark our granary has been short for five years. By the new mark our neighbours will go hungry for six weeks.'],
      ['磨坊共用一把刮尺，亏空我补。', 'Give every mill the same strike measure. I pay the shortfall.', money(-32),
        '刮尺的另一面', 'The Other Side of the Rule', '妇人们在刮尺背面刻满十字，每一笔都是一户同意少领一勺的富户。最后那车补粮原封退回，还多了一袋菜种。', 'Women mark the back of the rule for every prosperous household willing to take a scoop less. The last cart comes back to me unopened, with a sack of seeds.', effect(money(18), local('bread', 8))],
      ['先发军粮，按新刻度征收。', 'Feed the garrison first. Enforce the smaller ration.', grant('edict', 3),
        '冷炉里的麦子', 'Grain in a Cold Oven', '守军的麦袋堆到门楣。城里最后一家面包铺却熄了火，师傅们正在兵营外摆摊，用军粮换取烤炉的使用权。', 'Grain sacks reach the barracks lintel. The last bakery has gone cold. Bakers now trade access to their ovens for the soldiers’ wheat.', effect(local('watch', 5), control(-12))],
      ['锉平新铜，按潮候开仓。', 'File off the lip and open the bins by the tides.', stress(12),
        '封存的第十三袋', 'The Thirteenth Sack', '每次大潮留下一袋种粮。歉收那年，第十三袋里生出了麦芽。农人把发芽的日子刻在钟上，改了下一季的播期。', 'One sack is set aside at each spring tide. When crops fail the thirteenth sprouts in storage. Farmers mark the date on the bell and change their sowing season.', effect(local('quay', 5), faith(60))]
    ],
    [
      ['三 · 狱钟', 'III · The Gaol Bell'], 'hall',
      ['一口小钟吊在水牢的窗外，绳尾塞在砖缝里。旧法准许每个犯人鸣一次钟，请街坊来听案。\n\n牢头的女儿带来一捆剪断的绳尾。她把绳子一一接回去。水牢已空，街上仍聚满了想来作证的人。', 'A small bell hangs outside the flooded gaol. Old law gave every prisoner a single peal to summon neighbours as witnesses.\n\nThe gaoler’s daughter brings a bundle of severed cords. As she knots them back together, a crowd gathers to testify before empty cells.'],
      ['码头抽签，平民入席听审。', 'Draw jurors by lot at the quay.', fame(-40),
        '第三排的证人', 'The Third Row', '第一桩翻案是偷缆绳。坐在第三排的老木匠站起来，说码头当年压根没有缆桩。押送犯人的军官交出了十年的罚金簿。', 'A carpenter in the third row points out that the pier in a rope theft case had no mooring posts then. The arresting officer hands over ten years of fine records.', effect(grant('proof', 5), control(8))],
      ['钟绳穿过宫墙，只有我可传审。', 'Run the rope into my court. I hear the appeals.', fear(9),
        '夜半的申诉', 'Appeal at Midnight', '钟在寝室墙里响了一夜又一夜。终于抓到的犯人是只筑巢的燕子。我已经读完了地牢里每一份状纸。', 'The bedroom wall rings night after night. The culprit proves to be a nesting swallow. By then I have read every petition from the cells.', effect(stress(28), grant('book', 5))],
      ['凡错过一次鸣钟机会的，一律赦免。', 'Pardon everyone denied a hearing.', control(-10),
        '一串陌生的钥匙', 'Unfamiliar Keys', '获释的锁匠拆掉了水牢的锁，凿成七把新钥匙。其中一把能开铸钟城的账库。他放下钥匙，独自走进潮雾。', 'A freed locksmith turns the gaol locks into seven keys. One opens the foundry archive. He leaves them with me and walks into the mist.', effect(faith(100), stress(-24))]
    ],
    [
      ['四 · 债钟', 'IV · The Debt Bell'], 'bell',
      ['账库的钟舌由成百上千枚铜钱压成。每当它响，债主就刮下一点铜，当作欠债人又还了一天的工。\n\n最下面的账页上写着整座铸钟城的名字。那年海堤决口，八地都向这里借过人手。借去三千人，还来七车衣裳。', 'The archive clapper is made of pressed coins. Each stroke allowed the creditor to shave off a little metal for a day of labour repaid.\n\nThe oldest ledger names the entire city as creditor. When the seawall failed, eight shores borrowed three thousand labourers. Seven carts of clothing came back.'],
      ['各港认领欠账，按户偿还后人。', 'Let each harbour pay surviving households.', grant('remission', 3),
        '衣领上的姓氏', 'Names on Collars', '旧衣领拆开来，里面缝着祖辈的名字。几户世仇在同一件衣裳上读到了两家的姓，从此合租了一艘船。', 'Names are sewn inside the old collars. Two feuding families find both their names on one coat. They hire a boat together.', effect(grant('oars', 6), faith(35))],
      ['王室买断旧债，账库封存。', 'Buy the claims on behalf of the Crown.', money(-30),
        '永远收不完的租', 'An Endless Rent', '抄契的学徒找到一条附约。海堤一日不修完，借工者就得交租。我的国库有了新进项，石匠却一连三月领不到完工令。', 'An apprentice finds a clause charging rent until the seawall is finished. My treasury gains a new revenue. The masons wait three months for leave to finish.', effect(money(72), local('scar', 5))],
      ['熔掉钟舌，铸成三千枚无字铜牌。', 'Cast three thousand blank tokens from the clapper.', effect(money(-13), faith(35)),
        '铜牌上的乳名', 'A Childhood Name', '领牌的人自己刻字。最后一块上只有“阿蓼”二字。她说这是祖母的乳名，也是她的。', 'Each family engraves its own token. The last reads simply A-Liao. Her grandmother’s childhood name, she tells me. And hers.', effect(stress(-30), grant('vigil', 5))]
    ],
    [
      ['五 · 疫钟', 'V · The Fever Bell'], 'storm',
      ['疫钟浮在潮沟里，靠一圈塞满羊毛的皮囊托着。每遇染病的船，钟就被推去下风口，给岸上的孩子示警。\n\n海上又升起黄烟。推钟的小舟还在岸边，船夫捂着已经肿起的喉咙等我的话。', 'The fever bell floats on bladders stuffed with wool. It used to be towed downwind of a sick ship to warn children ashore.\n\nYellow smoke rises offshore. The pilot is still on the beach, a hand pressed to his swollen throat.'],
      ['出钱雇三班船夫，家属也领药。', 'Hire three crews and treat their households.', money(-27),
        '药单的空白处', 'Margins of a Prescription', '船夫们把患病的日子写在药单背面。一排排日期指向同一口井。封井后又过了七天，再没有人来领药了。', 'The crews note the dates of illness on their prescriptions. The pattern points to one well. Seven days after it is sealed nobody comes for medicine.', effect(grant('hospice', 8), control(6))],
      ['封港。由卫队保管疫钟。', 'Seal the port. Give the watch the bell.', effect(fear(7), local('toll', 3)),
        '饿着肚子的卫兵', 'Hungry Guards', '卫兵截住了疫船，也截住了自家的补给。等我赶到，几名老兵正把弓弦拆下来做钓线。', 'The watch stops the sick ship and its own supply boat. By the time I arrive veterans are unstringing bows for fishing line.', effect(money(-18), stress(14), grant('chain', 5))],
      ['把疫钟拴在隔离岛上，由我守第一夜。', 'Moor it at the isolation ward. I take first watch.', stress(25),
        '退烧的时辰', 'When the Fever Breaks', '病人托我记住家人的面孔。到了天亮，他醒来挑剔我画的鼻子太短。我才发觉这一夜竟有这么多人活了下来。', 'A patient asks me to remember his family’s faces. By dawn he is awake and complaining I drew his nose too short. Only then do I count how many survived.', effect(stress(-38), faith(85))]
    ],
    [
      ['六 · 兵钟', 'VI · The Muster Bell'], 'storm',
      ['旧哨塔的兵钟上刻着八面旗。敲短声，各村上堤。敲长声，守军撤回内城。\n\n阿蓼在钟腹找到一根楔子。有人把钟舌卡在内壁，短声怎么也敲不出来。海面正有一道白线往这边来。', 'Eight banners circle the muster bell. A short note calls the villages onto the dyke. A long note recalls soldiers to the inner walls.\n\nA-Liao finds a wedge inside the bell. It prevents a short stroke. A white line is racing across the sea.'],
      ['拔楔。卫队跟各村一起上堤。', 'Pull it out. My guard joins the villages.', effect(stress(15), control(-6)),
        '一条人链', 'A Chain of Hands', '堤上断了两截，递石头的人链却没断。兵卒回营时，腰里都多了一串柴门钥匙。沿堤的村子答应在冬天收留他们。', 'The dyke breaks twice. The chain of hands passing stones never does. Each soldier comes home with a cottage key and a place to sleep in winter.', effect(all('watch', 5), fame(90))],
      ['敲长声，先保城门与军库。', 'Sound the retreat. Secure the armouries.', grant('chain', 4),
        '泥地里的军靴', 'Boots in the Mud', '内城安然无恙。退水后，一排军靴整齐地摆在门外。今夜又有三十名逃兵赤脚回了老家。', 'The inner walls hold. After the flood a row of boots stands neatly outside the gate. Thirty more men have deserted barefoot for home.', effect(all('silence', 4), money(52))],
      ['把钟推下哨塔，让落水的兵民攀住木架。', 'Cut it down. Let the drowning cling to the frame.', fame(-60),
        '漂来的敌旗', 'A Stray Banner', '木架漂回港时，十几个人共披一面旧敌的旗帜御寒。他们说在水里看不见旗色，只摸得到布。', 'The frame drifts home carrying a dozen people huddled beneath an enemy banner. Underwater, they say, there are no colours. Only cloth.', effect(grant('oars', 8), faith(105))]
    ],
    [
      ['七 · 潮钟', 'VII · The Tide Bell'], 'bell',
      ['最后一口钟埋在堤闸的配重井里。把钟吊起，闸门便落下。井壁内侧密密麻麻刻着三千道杠。\n\n阿蓼用指甲剔出楔形的铜屑。那年守军听见长声，带走了兵船。三千工人只能把潮钟沉进井里，扛开闸门，让海水绕过八处港口，灌进自己的家。', 'The last bell hangs in the sluice shaft as a counterweight. Raise it and the gate drops. Three thousand marks cover the shaft wall.\n\nA-Liao finds bronze filings from a wedge. The long call took the warships away. Three thousand workers sank this bell to lift the gate and turn the sea from eight harbours into their own homes.'],
      ['八地各出一班人，轮换着守住闸绳。', 'Each shore must send a shift to the gate.', effect(money(-24), stress(10)),
        '第一回换班', 'Changing the Watch', '两班交接时，一个老头把手里的绳握了很久。直到第二个人的手紧紧覆上来，他才肯松开。城里的水头一次退到了墙脚。', 'At the first change an old man keeps his grip until a second hand closes firmly over his. Water falls to the foot of the city wall for the first time.', effect(all('beacons', 6), grant('proof', 6))],
      ['将潮钟换成铁锭，闸钥归入王库。', 'Substitute iron weights. Keep the key in my vault.', money(-42),
        '钥匙有多重', 'The Weight of a Key', '运钟入城用了十二匹马，运钥匙只需一个孩子。可每逢暴雨，我都得披衣起身，亲自问过每座港口的水位才能入睡。', 'It takes twelve horses to move the bell and a child to carry the key. Whenever it rains I must rise and ask the water level at every port before I can sleep.', effect(grant('edict', 8), stress(20), fame(120))],
      ['把闸门凿成常开的泄洪孔，潮钟留在井底。', 'Cut permanent spillways. Leave the bell below.', control(-9),
        '海水穿过故乡', 'The Sea Runs Through It', '咸水淹过粮铺，穿过水牢，从另一头流了出去。新撒下的渔网里跳着银鱼。阿蓼在旧秤旁摆了一只新鱼筐。', 'Salt water crosses the grain shop and the gaol and runs out the other side. Silver fish leap in fresh nets. A-Liao sets a new basket beside the old scales.', effect(all('shelter', 6), faith(135))]
    ]
  ];

  const strands = [['港议', 'Harbours'], ['王印', 'Crown'], ['守潮', 'Tide']];
  const delays = [108, 78, 134];
  bells.forEach(([title, bg, text, ...routes], i) => {
    const id = 210 + 10 * i;
    scene(id, bg, title, withVotes(text), routes.map(([z, e, cost, tz, te, dz, de, result], j) => {
      const reply = id + 1 + j;
      const nextDays = i === 6 ? 49 : 135 + i * 11;
      scene(reply, i === 6 ? 'bell' : 'hall', [tz, te], withVotes([dz, de]),
        [option(i === 6 ? '把七份证词放到一张桌上。' : '记入潮簿，再找下一口钟。',
          i === 6 ? 'Lay all seven accounts on the table.' : 'Enter it in the ledger. Seek the next bell.',
          effect(result, later(id + 10, nextDays)))]);
      return option(strands[j][0] + ' · ' + z, strands[j][1] + ' · ' + e,
        join(cost, hide('change_variable = { name = tf_sea_' + votes[j] + ' add = 1 }'), later(reply, delays[j] + i * 3)));
    }));
  });

  const endings = [
    ['八港共议，家家都能申诉。', 'Give the harbours a council and every household a hearing.',
      ['结局 · 第八张凳子', 'Ending · The Eighth Stool'],
      ['七口海钟各有一个代言人。议事厅里多出来的第八张凳子留给当天第一个来申诉的人。\n\n第一位是个卖鱼的孩子。他说王家运盐车把穿城的石路压坏了，问修路钱该找谁要。七个人都转过头来看我。', 'Seven speakers sit for the seven bells. An eighth stool goes to the first petitioner of the day.\n\nA child who sells fish takes it. Royal salt carts have broken the paving. Who will pay? Seven faces turn towards me.'],
      'league', ['八港议约', 'Charter of Eight Harbours'], 'diplomacy_positive',
      'diplomacy = 3\ndirect_vassal_opinion = 10\nmonthly_income_mult = -0.05', 'quay',
      '孩子拿到了修路钱。今天，王家运盐车头一回照章缴了过路费。阿蓼把铜钱压在第八张凳子的短腿下，凳子终于不摇了。', 'The child gets the road money. Today a royal cart pays the toll for the first time. A-Liao wedges the coin under the short leg of the eighth stool. It finally stands still.',
      effect(fame(200), all('bread', 8))],
    ['钟绳系上王印，海防听我一令。', 'Seal the ropes. Let one command defend the coast.',
      ['结局 · 一条长绳', 'Ending · One Long Rope'],
      ['铸钟师把七根绳接在一起，从议事厅一直牵到我的椅背。轻轻一拉，七座钟楼依次作响，整支船队在半个时辰内拔锚。\n\n有人把旧日兵钟里的楔子当作贺礼送给我。匣子上刻着一句话，“请告诉我们，您准备把它放在哪里？”', 'The founders splice seven ropes and run the line to my chair. A tug sets seven towers ringing. The fleet weighs anchor within half an hour.\n\nA gift arrives. Inside is the old wedge from the muster bell. “Tell us,” reads the lid, “where do you intend to keep it?”'],
      'command', ['七钟敕令', 'Edict of Seven Bells'], 'martial_positive',
      'martial = 3\nknight_limit = 2\ndirect_vassal_opinion = -8', 'watch',
      '沿岸的卫兵在一夜间撤出了六座村子，赶在风暴前一户不漏地运走了所有人。第七座村子等了整夜。它的名字还没有写进军册。', 'In a night my guards evacuate six villages ahead of the storm. The seventh waits until dawn. Nobody has yet written its name in the muster roll.',
      effect(fear(12), fame(220), control(-12))],
    ['让潮钟留在水下。每逢大潮都开堤。', 'Keep the tide bell below. Open the dyke at every spring tide.',
      ['结局 · 留一条水路', 'Ending · Room for the Sea'],
      ['誓约里留出一条从山口到海口的白线。白线上可以捕鱼、种草、晒网，唯独不能再砌一道高墙。每到大潮，水就从这条路穿过城。\n\n阿蓼在旧宅门框上刻下今天的水线。新刻痕比旧痕低了两掌。', 'A blank strip on the charter runs from the hills to the sea. People may fish, cut hay and mend nets there. Nobody may wall it off. The spring tide can cross the city freely.\n\nA-Liao scores a fresh line on her old doorpost, two hands below the previous one.'],
      'channel', ['让潮之誓', 'The Open Channel'], 'learning_positive',
      'learning = 3\nstress_gain_mult = -0.18\nmonthly_piety = 0.6\nmonthly_income_mult = -0.06', 'shelter',
      '新年有七户人家沿水路归乡。孩子问那口水下的钟什么时候再响。阿蓼说，等你听见它，就该回家取船了。', 'Seven families come home by water. A child asks when the drowned bell will ring again. A-Liao tells her that when she hears it, she must go home for the boat.',
      effect(faith(240), stress(-45), local('bread', 10))],
    ['撕开契书，七口钟各守各的规矩。', 'Divide the charter. Give each bell its own law.',
      ['结局 · 七份互不相同的誓言', 'Ending · Seven Unequal Promises'],
      ['我沿着折痕把契书裁成七份，分给七位掌绳人。港口的旗帜五花八门，商队要带着七种秤砣走一趟海路。\n\n没人愿意在每一份上都签字。阿蓼想了很久，在七页纸的相接处按下同一个手印。', 'I cut along the folds and hand a strip to each keeper. Flags multiply above the piers. Merchants carry seven different weights on every voyage.\n\nNobody will sign all seven laws. A-Liao thinks for a while and presses one hand across the joined sheets.'],
      'patchwork', ['七港通事', 'Interpreter of Seven Laws'], 'stewardship_mixed',
      'stewardship = 2\nintrigue = 2\nmonthly_income_mult = 0.10\nstress_gain_mult = 0.10', 'toll',
      '今年两港为一船小麦争得不可开交。谈到半夜，有人把两张契书并在一起，发现手印中间少了一根手指。天亮时，他们共同派出了找第三张纸的船。', 'Two harbours dispute a grain cargo. At midnight the contracts are placed together. A finger is missing from the print. By dawn they have jointly chartered a boat to fetch the third sheet.',
      effect(money(95), grant('proof', 9), stress(18))]
  ];
  scene(280, 'hall', ['重写沿岸誓约', 'The Shore Compact'],
    withVotes(['八地的使者把旧誓约铺平。末行原来写着“失去一城，保全八岸”。阿蓼用沾水的手指将它慢慢搓去。\n\n四票可直接立约。若只有三票，备八十金为异议者置办退路，也能争得最后一票。七钟分治始终可选。', 'The envoys spread out the old compact. Its last line reads “One city shall fall to save eight shores.” A-Liao rubs it away with a wet finger.\n\nFour votes carry a charter. With three, spend 80 gold to resettle objectors and gain the last vote. Divided rule is always available.']),
    endings.map(([z, e, title, text, id, name, icon, stats, territory, afterZ, afterE, outcome], i) => {
      modifier(id, ...name, icon, stats);
      scene(301 + i, i === 2 ? 'bell' : 'hall', title, text,
        [option('盖印。让第一年的潮水来检验。', 'Seal it. Let the first year test us.',
          effect(grant(id, 25), all(territory, 15), hide(set('signed', 'current_date')), later(311 + i, 365)))]);
      scene(311 + i, i === 1 ? 'storm' : 'bell',
        ['一年后 · ' + name[0], 'One Year Later · ' + name[1]], [afterZ, afterE],
        [option('合上潮簿。', 'Close the ledger.', effect(outcome, hide('remove_variable = tf_sea_signed', set('page', 0))))]);
      const v = 'var:tf_sea_' + votes[i];
      return option(z, e, join(
        i < 3 && block('if', 'limit = { ' + v + ' = 3 }', money(-80)),
        later(301 + i, 30)),
        i < 3 ? 'OR = { ' + v + ' >= 4 AND = { ' + v + ' = 3 gold >= 80 } }' : '');
    }));

  // A pending event is tied to a living character. A successor can deliberately
  // take over the next page, including any promised payoff still outstanding.
  const resume = 'tf_sea_resume_effect = yes';
  const clearHandover = join(...['inherited', 'handover', 'wait', 'reading']
    .map(k => 'remove_character_flag = tf_sea_' + k));
  const accept = join(clearHandover, 'remove_character_flag = tf_sea_paused');
  scene(2, 'hall', ['遗物里有一本潮簿', 'An Inherited Ledger'],
    withVotes(['旧主的印还压在潮簿上，书签夹着一封没有拆开的信。船夫肯带我走完余下的路，也愿意等我换一面自己的旗。\n\n承接旧约会继承七钟表决和未结后果。若旧主已经立约，回访仍在立约满一年时送达。另起新卷保留领地上已经发生的变化。', 'An unopened letter marks the last page of my predecessor’s ledger. The boatman will finish the passage under the old colours, or wait for me to raise my own.\n\nContinue with the votes and pending consequences, or start afresh. If the compact has been signed, its anniversary report is still due a year after signing. Existing county effects remain.']),
    [option('接过旧印，承接旧约。', 'Take the seal and honour the ledger.', hide(accept, resume)),
      option('另起新卷。', 'Begin my own account.', hide(accept, 'remove_variable = tf_sea_signed', 'remove_variable = tf_sea_page', ring(1)))],
    { gate: 'has_character_flag = tf_sea_inherited', immediate: 'add_character_flag = tf_sea_reading' });

  // CK3 stores current_date in days (common/scripted_effects/00_custom_loc_effects.txt).
  // A legacy save without a signing date can still receive its pending letter.
  const deadlines = join(
    block('tf_sea_anniversary_days', 'value = 0',
      block('if', 'limit = { has_variable = tf_sea_signed }', 'add = 365',
        'subtract = { value = current_date subtract = var:tf_sea_signed }'), 'min = 0'),
    block('tf_sea_anniversary_wait', 'value = tf_sea_anniversary_days', 'add = 5'));
  const dispatch = block('tf_sea_resume_effect', ...pages.sort((a, b) => a - b).map((p, i) => {
    const send = p >= 311 && p <= 314 ? join(
      block('if', 'limit = { tf_sea_anniversary_days > 0 }',
        'add_character_flag = { flag = tf_sea_wait days = tf_sea_anniversary_wait }',
        ring(p, 'tf_sea_anniversary_days')),
      block('else', ring(p))) : ring(p);
    return block(i ? 'else_if' : 'if', 'limit = { var:tf_sea_page = ' + p + ' }', send);
  }));
  decision('open', ['启封潮簿', 'Open the Tide Ledger'],
    ['退潮后，沉没的铸钟城重新露出水面。寻回七口海钟，决定谁来执掌沿岸誓约。约需六至七年，后续由信使自动送达。', 'The bellfounders’ city has risen at low tide. Find the seven bells and settle the shore compact. Messengers bring each new chapter automatically over six to seven years.'],
    ['开启七钟故事。', 'Start the seven bells story.'], ['随我去海边', 'To the shore'], fresh, hide('remove_character_flag = tf_sea_paused', ring(1)));
  decision('resume', ['追问迟到的信使', 'Recall an Overdue Messenger'],
    withVotes(['信使没能如期抵达。请港务官重送下一封信，保留既有选择。', 'A messenger has failed to arrive. Have the harbourmaster resend the next letter without changing previous rulings.']),
    ['接续停顿的七钟故事。', 'Resume an interrupted chapter.'], ['取信', 'Fetch the letter'],
    join('has_variable = tf_sea_page', 'var:tf_sea_page > 0', 'NOT = { has_character_flag = tf_sea_wait }',
      'NOT = { has_character_flag = tf_sea_reading }'),
    hide(block('if', 'limit = { has_character_flag = tf_sea_inherited }', ring(2)), block('else', resume)));
  // Vanilla player_change_on_actions.txt specifies two changes on Choose a New
  // Destiny. Forward the unread letter once, only on the day of the handover.
  const previous = 'scope:previous_player_character';
  const interim = 'scope:previous_player_heir';
  const handover = 'has_character_flag = tf_sea_handover has_character_flag = tf_sea_inherited';
  const carried = ['page', ...votes];
  const inherit = donor => join(
    ...carried.map(v => set(v, donor + '.var:tf_sea_' + v)),
    block('if', 'limit = { ' + donor + ' = { has_variable = tf_sea_signed } }',
      set('signed', donor + '.var:tf_sea_signed')),
    block('if', 'limit = { ' + donor + ' = { is_alive = no } }',
      'add_character_flag = { flag = tf_sea_handover days = 1 }'),
    block('else', block(donor, clearHandover, ...[...carried, 'signed'].map(v => 'remove_variable = tf_sea_' + v))),
    'add_character_flag = tf_sea_inherited', 'add_character_flag = { flag = tf_sea_wait days = 10 }', ring(2, 5));
  const onActions = [
    'on_game_start_after_lobby = { on_actions = { tf_sea_begin } }',
    block('tf_sea_begin', block('effect', block('every_player', block('limit', player), ring(1, 7)))),
    'on_player_character_change = { on_actions = { tf_sea_succession } }',
    block('tf_sea_succession', block('trigger', player, fresh), block('effect',
      block('if', block('limit', 'exists = ' + previous,
        block(previous, 'has_variable = tf_sea_page', 'var:tf_sea_page >= 200',
          'OR = { is_alive = no AND = { ' + handover + ' } }')), inherit(previous)),
      block('else', ring(1, 7)))),
    // The vanilla confirmation effect creates an adventurer title for a
    // non-ruler. The camp may not yet exist at the earlier player-change hook.
    'on_player_select_destiny_confirmed = { on_actions = { tf_sea_destiny } }',
    block('tf_sea_destiny', block('trigger', 'is_ai = no', 'is_alive = yes', fresh,
      'OR = { is_ruler = no ' + adventurer + ' }', 'exists = ' + interim,
      block(interim, 'is_alive = yes', handover, 'has_variable = tf_sea_page', 'var:tf_sea_page >= 200')),
      block('effect', inherit(interim)))
  ];
  for (const target of links) if (!ids.has(target)) throw Error('Missing event ' + target);
  put('common/modifiers/tf_sea_modifiers.txt', modifiers.join('\n\n') + '\n');
  put('common/script_values/tf_sea_deadlines.txt', deadlines + '\n');
  put('common/scripted_effects/tf_sea_effects.txt', dispatch + '\n');
  put('events/tf_sea_events.txt', events.join('\n\n') + '\n');
  put('common/decisions/tf_sea_decisions.txt', decisions.join('\n\n') + '\n');
  put('common/on_action/tf_sea_on_actions.txt', onActions.join('\n\n') + '\n');
};
