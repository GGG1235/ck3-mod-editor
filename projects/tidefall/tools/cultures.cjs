'use strict';

// These keys select installed art only. Heritage, language and given names
// belong to the fictional coast, independently of the models a court uses.
const styles = {
  norse: {
    arms: 'norse_coa_gfx western_coa_gfx',
    buildings: 'norse', clothes: 'fp1_norse_clothing_gfx northern_clothing_gfx', units: 'norse',
    frame: 'house_frame_05',
  },
  saxon: {
    arms: 'german_group_coa_gfx western_coa_gfx',
    buildings: 'western', clothes: 'dde_hre_clothing_gfx western_clothing_gfx', units: 'western',
    frame: 'house_frame_25', offset: '0.025', scale: '0.95',
  },
  han: {
    arms: 'chinese_group_coa_gfx',
    buildings: 'chinese', clothes: 'chinese_clothing_gfx', units: 'chinese', frame: 'house_china',
  },
  persian: {
    arms: 'iranian_group_coa_gfx',
    buildings: 'iranian', clothes: 'iranian_clothing_gfx mena_clothing_gfx', units: 'iranian',
    frame: 'house_frame_12', offset: '-0.04', scale: '0.95',
  },
  welsh: {
    arms: 'welsh_coa_gfx western_coa_gfx',
    buildings: 'western', clothes: 'welsh_clothing_gfx western_clothing_gfx', units: 'western',
    frame: 'house_frame_24', offset: '0.055', scale: '0.90',
  },
};

// The four settlement traditions follow neighbouring coasts. Parameters are
// CK3 1.21 building needs, not flat bonuses. Fishers need salt from the south,
// the canals buy ceramics from Glassbay and the caravans buy eastern fruit.
const heritages = {
  westreef: {
    zh: '西礁', en: 'Westreef', collective: 'Westreef folk', audio: 'european',
    needs: 'fleet_timber_imports northern_salt_curing housing_olive_oil_demand court_finery_textiles_demand votive_amber_demand',
    story: [
      '西礁旧约把一艘船分给两户人家。雾港那户出木料、装鱼盐，暮崖那户守灯、抚养海难遗孤。两家后人至今还在船首并刻两枚家印。',
      'Under the old Westreef compact two households shared each boat. One in Havenport supplied timber and salt for the catch. Another on Duskcliff kept the light and raised children orphaned at sea. Both seals still mark the prow.'
    ],
  },
  hearthfell: {
    zh: '炉山', en: 'Hearthfell', collective: 'Hearthfell folk', audio: 'european',
    needs: 'silver_ingot_currency copper_casting housing_honey_demand court_finery_furs_demand votive_copper_demand',
    story: [
      '北岭初雪前，赤杉堡的炭车和寒炉的矿车在炉门会合。两地工匠共用一杆银秤。少了一辆车，双方都得留人翻山去找。',
      'Before the first snow, charcoal carts from Emberkeep meet the ore wagons of Coldforge at Hearthgate. The guilds share a single balance for weighing silver. If one cart is missing, both sides send searchers into the pass.'
    ],
  },
  riverbend: {
    zh: '洄川', en: 'Riverbend', collective: 'Riverbend folk', audio: 'sea',
    needs: 'imported_porcelain_display housing_tea_demand court_finery_silk_demand votive_medicaments_demand',
    story: [
      '洄川先民把第一张分水图烧在瓷盘底。金穗城保管碎片的一半，回汀保管另一半。每到春汛，渠吏与渡工都要带着瓷片重画河道。',
      'The first settlers of the Riverbend fired a water map onto a porcelain dish. Goldsheaf keeps half its pieces and Reedhaven the rest. Each spring the canal clerks and ferrymen fit the shards together to chart the shifting channels.'
    ],
  },
  ambersand: {
    zh: '琥砂', en: 'Ambersand', collective: 'Ambersanders', audio: 'mena',
    needs: 'spiced_cuisine dyed_finery_demand housing_fruit_demand court_finery_silk_demand votive_incense_demand',
    story: [
      '镜潮城的窑砂作船底压舱石，运到海峡西岸便铺在通往白阶的驼道上。隔海两地的孩子都认得雨后路面上那一层琥珀光。',
      'Ships use kiln sand from Mirrortide as ballast. On the western shore of the strait, drovers spread it over the road to Whitesteps. Children on both shores know its amber gleam after rain.'
    ],
  },
};

// Hue, saturation and value are used by the court-language map mode.
const languages = {
  cordmark: {
    zh: '绳记语', en: 'Cordmark', color: '0.49 0.77 0.70',
    story: ['雾帆领航人把航程编成绳结歌。唱到长音，学徒就得在绳上打一枚标水深的结。',
      'Mistsail pilots sing a voyage into a length of cord. At each long vowel the apprentice ties a knot to mark a sounding.'],
  },
  reefcall: {
    zh: '鸣礁语', en: 'Reefcall', color: '0.73 0.51 0.77',
    story: ['暮崖的守灯人隔海相呼，拖长末音报平安，截短末音告诫船只转舵。山里人告别时也沿用这套声调。',
      'Lightkeepers on Duskcliff lengthen the last note of a call for safe passage and cut it short for a turn. Inland families use the same two notes when saying farewell.'],
  },
  firvale: {
    zh: '杉谷语', en: 'Firvale', color: '0.04 0.73 0.78',
    story: ['杉谷语把火分得很细。松烬的孩子学会点炉之前，先得听懂林哨喊的是地火、冠火还是回头火。',
      'Firvale has a word for every kind of fire. Before children in Ashpine may light a hearth, they must recognise three calls from the watch. One warns of fire underfoot, one of fire in the treetops and one of flames turning back.'],
  },
  coldforge: {
    zh: '寒炉语', en: 'Coldforge', color: '0.59 0.58 0.85',
    story: ['霜脊矿工把数词和方向词敲进岩壁。炉边学话的孩子总是一手比数，一手在桌面敲节拍。',
      'Miners in Frostspine tap numbers and directions into stone. A child learning Coldforge counts on one hand while beating time on the table with the other.'],
  },
  waterbond: {
    zh: '水契语', en: 'Waterbond', color: '0.27 0.63 0.73',
    story: ['曙原人说「借水」，苇泽人答「还潮」。两句连读才算水契成立，两岸至今使用同一套量水词。',
      'A farmer of Dawnfield asks to borrow the water. A boatman of Reedmere promises the tide will return. A grant takes effect only when both phrases are heard, and both banks still use the same measures.'],
  },
  caravani: {
    zh: '驼铃语', en: 'Caravani', color: '0.90 0.61 0.83',
    story: ['琉湾货主和盐冠脚商约定，每笔价钱都要用两种节拍报两遍。驼铃再响，也很难把十袋盐听成一袋。',
      'Glassbay merchants and Saltcrown drovers quote each price twice in different rhythms. Even above the caravan bells, ten sacks of salt are hard to mistake for one.'],
  },
};

// Each culture starts the voyage with six shared and four distinctive early medieval innovations.
// Population weights select the game's existing common/ethnicities templates.
// They shape generated portraits only. No new genes or historical DNA are defined here.
const cultures = {
  mist: {
    heritage: 'westreef', language: 'cordmark',
    names: ['听雾', 'Veyran', 'Veyrans', 'Veyro'], ethos: 'egalitarian',
    customs: 'seafaring maritime_mercantilism fishermen xenophilic',
    arts: 'armilary_sphere currency_02 craft_ordinances burhs', focus: 'chronicle_writing',
    population: { caucasian_northern_dark_hair: 40, caucasian_northern_brown_hair: 28, caucasian_northern_blond: 21, caucasian_northern_ginger: 11 },
  },
  pine: {
    heritage: 'hearthfell', language: 'firvale',
    names: ['赤杉', 'Ruskeld', 'Ruskelden', 'Rusk'], ethos: 'bellicose',
    customs: 'forest_folk forest_fighters reverence_for_veterans sacred_groves',
    arts: 'coppicing riveted_mail arched_saddle battlements', focus: 'royal_prerogative',
    population: { caucasian_ginger: 29, caucasian_blond: 15, caucasian_brown_hair: 32, caucasian_dark_hair: 24 },
  },
  frost: {
    heritage: 'hearthfell', language: 'coldforge',
    names: ['砧雪', 'Eiskarn', 'Eiskarns', 'Eisk'], ethos: 'stoic',
    customs: 'mountain_homes ancient_miners metal_craftsmanship winter_warriors',
    arts: 'prospecting riveted_mail craft_ordinances battlements', focus: 'burhs',
    population: { caucasian_northern_blond: 59, caucasian_northern_ginger: 18, caucasian_northern_brown_hair: 16, caucasian_northern_dark_hair: 7 },
  },
  dawn: {
    heritage: 'riverbend', language: 'waterbond', dynastyFirst: true,
    names: ['渠阳', 'Quyang', 'Quyang', 'Quyang'], ethos: 'bureaucratic',
    customs: 'agrarian collective_lands legalistic hard_working',
    arts: 'heavy_plow royal_prerogative baliffs chronicle_writing', focus: 'currency_02',
    population: { asian_han_chinese: 90, asian_manchu_korean: 10 },
  },
  reed: {
    heritage: 'riverbend', language: 'waterbond', dynastyFirst: true,
    names: ['水荇', 'Shuixing', 'Shuixing', 'Shuixing'], ethos: 'communal',
    customs: 'wetlanders medicinal_plants charitable gardening',
    arts: 'heavy_plow monasticism chronicle_writing coppicing', focus: 'armilary_sphere',
    population: { asian_han_chinese: 96, asian_manchu_korean: 4 },
  },
  glass: {
    heritage: 'ambersand', language: 'caravani',
    names: ['镜砂', 'Saravi', 'Saravi', 'Sarav'], ethos: 'courtly',
    customs: 'esteemed_hospitality astute_diplomats language_scholars',
    extra: { tradition: 'artisans', dlc: 'royal_court', fallback: 'poetry' },
    arts: 'currency_02 armilary_sphere craft_ordinances chronicle_writing', focus: 'prospecting',
    population: { mediterranean: 48, arab: 39, turkic_west: 13 },
  },
  salt: {
    heritage: 'ambersand', language: 'caravani',
    names: ['盐阶', 'Namari', 'Namari', 'Namar'], ethos: 'bureaucratic',
    customs: 'family_entrepreneurship city_keepers legalistic maritime_mercantilism',
    arts: 'currency_02 baliffs prospecting royal_prerogative', focus: 'craft_ordinances',
    population: { arab: 53, turkic_west: 27, mediterranean: 20 },
  },
  dusk: {
    heritage: 'westreef', language: 'reefcall',
    names: ['引灯', 'Lornic', 'Lorns', 'Lorn'], ethos: 'spiritual',
    customs: 'hill_dwellers castle_keepers storytellers stalwart_defenders',
    arts: 'battlements burhs monasticism armilary_sphere', focus: 'riveted_mail',
    population: { caucasian_brown_hair: 36, caucasian_dark_hair: 39, caucasian_ginger: 17, caucasian_blond: 8 },
  },
};

function identity(id) {
  const data = cultures[id];
  if (!data) throw new Error('No Tidefall culture for ' + id);
  const heritage = heritages[data.heritage], language = languages[data.language];
  const [cultureZh, cultureEn, peopleEn] = data.names;
  return {
    cultureZh, cultureEn,
    heritage: 'heritage_tf_' + data.heritage, heritageZh: heritage.zh, heritageEn: heritage.en,
    language: 'language_tf_' + data.language, languageZh: language.zh, languageEn: language.en,
    ethnicity: 'tf_folk_' + id, ethnicityZh: cultureZh + '人', ethnicityEn: peopleEn,
  };
}

function buildPillars(put, loc) {
  const origins = Object.entries(heritages).map(([id, data]) => {
    const key = 'heritage_tf_' + id;
    loc(key + '_name', data.zh, data.en);
    loc(key + '_collective_noun', data.zh + '人', data.collective);
    loc(key + '_desc', ...data.story);
    return `${key} = {
	type = heritage
	is_shown = { heritage_is_shown_trigger = { HERITAGE = ${key} } }
	parameters = {
		${data.needs.split(' ').map(n => n + ' = yes').join('\n\t\t')}
	}
	audio_parameter = ${data.audio}
}`;
  });
  const tongues = Object.entries(languages).map(([id, data]) => {
    const key = 'language_tf_' + id;
    loc(key + '_name', data.zh, data.en);
    loc(key + '_desc', ...data.story);
    return `${key} = {
	type = language
	is_shown = { language_is_shown_trigger = { LANGUAGE = ${key} } }
	ai_will_do = {
		value = 10
		if = {
			limit = { has_cultural_pillar = ${key} }
			multiply = 10
		}
	}
	color = hsv{ ${data.color} }
}`;
  });
  put('common/culture/pillars/tf_heritages.txt', origins.join('\n\n') + '\n');
  put('common/culture/pillars/tf_languages.txt', tongues.join('\n\n') + '\n');
}

function buildPopulation(realm, data, definitions, loc) {
  const profiles = Object.entries(data.population).sort((a, b) => b[1] - a[1]);
  if (profiles.some(([, weight]) => !Number.isInteger(weight) || weight <= 0) ||
      profiles.reduce((sum, [, weight]) => sum + weight, 0) !== 100) {
    throw new Error('Expected 100 points of portrait weights for ' + realm.id);
  }
  // Expose one entry per culture in the ruler designer. Additional weighted
  // profiles share its regional name but do not clutter the designer list.
  // Inherit each complete source template, including its morph and colour
  // ranges, without copying or overriding any of the installed genes.
  return profiles.map(([source, weight], i) => {
    const key = realm.ethnicity + (i ? '_' + (i + 1) : '');
    loc(key, realm.ethnicityZh, realm.ethnicityEn);
    definitions.push(`${key} = {
	template = "${source}"
	using = "${realm.culture}"
	visible = ${i ? 'no' : 'yes'}
}`);
    return weight + ' = ' + key;
  });
}

function cultureText(realm, data, profiles) {
  const style = styles[realm.baseCulture];
  const rgb = realm.color.match(/[0-9a-f]{2}/ig).map(v => (parseInt(v, 16) / 255).toFixed(3));
  const mask = style.scale
    ? `\n\thouse_coa_mask_offset = { 0.0 ${style.offset} }\n\thouse_coa_mask_scale = { ${style.scale} ${style.scale} }`
    : '';
  const names = data.dynastyFirst ? '\n\tname_order_convention = dynasty_always_first' : '';
  const extra = data.extra ? `
	dlc_tradition = {
		trait = tradition_${data.extra.tradition}
		requires_dlc_flag = ${data.extra.dlc}
		fallback = tradition_${data.extra.fallback}
	}` : '';
  return `${realm.culture} = {
	color = { ${rgb.join(' ')} }
	ethos = ethos_${data.ethos}
	heritage = ${realm.heritage}
	language = ${realm.language}
	martial_custom = martial_custom_equal
	head_determination = head_determination_domain
	traditions = {
		${data.customs.split(' ').map(k => 'tradition_' + k).join('\n\t\t')}
		tradition_tf_${realm.id}
	}${extra}
	name_list = name_list_${realm.culture}${names}
	coa_gfx = { ${style.arms} }
	building_gfx = { ${style.buildings}_building_gfx }
	clothing_gfx = { ${style.clothes} }
	unit_gfx = { ${style.units}_unit_gfx }
	house_coa_frame = ${style.frame}${mask}
	ethnicities = {
		${profiles.join('\n\t\t')}
	}
}`;
}

function cultureHistory(data) {
  const tribal = 'motte catapult barracks mustering_grounds bannus quilted_armor pattern_welding prosperity_01 currency_01 gavelkind crop_rotation city_planning casus_belli plenary_assemblies ledger';
  const medieval = 'mangonel house_soldiers hereditary_rule manorialism prosperity_02 horseshoes';
  const discover = list => list.split(' ').map(id => '\tdiscover_innovation = innovation_' + id).join('\n');
  return `950.1.1 = {
${discover(tribal)}
	join_era = culture_era_early_medieval
}

1037.1.1 = {
${discover(medieval)}
}

1066.1.1 = {
${discover(data.arts)}
	add_innovation_progress = {
		culture_innovation = innovation_${data.focus}
		progress = 45
	}
}
`;
}

// In 1.21 eminent sites alone grant faith-wide bonuses. Every site has a local custodian.
const sites = [
  ['mist', '泊魂栈桥', 'Pier of Souls', 'diplomacy = 1',
    '离岸前，领航人会在桩上系一截绳，归来时再解开它。', 'A pilot ties a cord to a piling before sailing. Only on returning may they undo it.'],
  ['frost', '初鸣井', 'Shaft of the First Peal', 'stewardship = 1',
    '铸钟师把第一滴铜水留给井底的采矿人。', 'Bellfounders pour the first drop of bronze for the miners below.'],
  ['reed', '白苇医庐', 'White Reed Infirmary', 'learning = 1',
    '朝圣者须守一夜病床。守到天明，便可在钟上刻下病人的名字。', 'Pilgrims keep a bedside vigil. At dawn they may carve the patient’s name into the bell.'],
  ['dawn', '量潮石', 'Stone of Measures', null,
    '渠吏以旧年水线为凭，在这块石头前宣誓分水。', 'Canal stewards swear to divide the waters by the marks of floods past.'],
  ['dusk', '归灯台', 'Light of Return', null,
    '在这里点燃的灯，必须为素不相识的人照亮一条归路。', 'Every lamp lit here must guide a stranger home.'],
];

function vigilLocalization(loc) {
  loc('tf_tide', '守潮礼', 'Tide Vigil');
  loc('tf_tide_adj', '守潮', 'Vigilant');
  loc('tf_tide_adherent', '守潮人', 'Tidekeeper');
  loc('tf_tide_adherent_plural', '守潮人', 'Tidekeepers');
  loc('tf_tide_desc', '相传海水吞没旧城之夜，潮母教人用钟声为亡者引路。如今每逢大潮，守潮人仍要读出失踪者的名字，给陌生旅客添一副碗筷。若来客认出了其中一人，那户人家的灯就能再亮一年。',
    'On the night the old city drowned, the Tide Mother taught the living to guide their dead by sounding bells. At each spring tide, families recite the names of the missing and set an extra place for a stranger. If a guest knows a name, that household keeps its lamp lit another year.');
  const entries = [];
  function bind(fields, key, zh, en) {
    loc('tf_vigil_' + key, zh, en);
    for (const field of fields.split(' ')) entries.push(field + ' = tf_vigil_' + key);
  }
  for (const [gods, key, zh, en] of [
    ['HighGodName HighGodName2 CreatorName WaterGodName', 'mother', '潮母', 'the Tide Mother'],
    ['HighGodNameAlternate', 'helmswoman', '最初的掌舵人', 'the First Helmswoman'],
    ['HealthGodName HouseholdGodName', 'healer', '白苇娘娘', 'the Lady of White Reeds'],
    ['KnowledgeGodName WarGodName', 'founder', '铸钟女', 'the Bellfounder'],
    ['DeathDeityName', 'boat', '无桨舟', 'the Oarless Boat'],
    ['DevilName', 'ebb', '噬名暗流', 'the Nameless Undertow'],
  ]) {
    bind(gods, key, zh, en);
    const possessives = gods.split(' ').filter(k => !k.endsWith('2')).map(k => k + 'Possessive');
    bind(possessives.join(' '), key + '_possessive', zh + '的', en + '’s');
  }
  for (const [type, key, zh, en] of [
    ['PantheonTerm', 'pantheon', '潮母与先民', 'the Tide Mother and the Ancestors'],
    ['HouseOfWorship', 'shrine', '守潮堂', 'bellhouse'],
    ['ReligiousSymbol', 'bell', '沉钟', 'sunken bell'],
    ['ReligiousText', 'book', '《归潮名录》', 'Book of Returning Names'],
    ['DivineRealm', 'haven', '长明港', 'the Undying Harbour'],
    ['PositiveAfterLife', 'rest', '归潮湾', 'the Bay of Return'],
    ['NegativeAfterLife', 'deep', '无灯海', 'the Unlit Sea'],
  ]) bind(`${type} ${type}2 ${type}3`, key, zh, en);
  bind('HouseOfWorshipPlural', 'shrines', '守潮堂', 'bellhouses');
  for (const [role, key, zh, en] of [
    ['Priest', 'ringer', '司钟人', 'bell-ringer'],
    ['Bishop', 'keeper', '掌灯使', 'warden of lights'],
    ['Devotee', 'watcher', '守夜人', 'watcher'],
  ]) {
    const fields = ['Male', 'Female', 'Neuter'].map(gender => role + gender);
    bind(fields.join(' '), key, zh, en);
    bind(fields.map(k => k + 'Plural').join(' '), key + '_plural', zh,
      role === 'Bishop' ? 'wardens of lights' : en + 's');
  }
  return entries.join('\n\t\t');
}

module.exports = function buildCultures({ put, loc, realms, game }) {
  buildPillars(put, loc);
  const texts = [], definitions = [];
  for (const realm of realms) {
    const data = cultures[realm.id];
    if (!data || !styles[realm.baseCulture] || realm.culture !== 'tf_' + realm.id) {
      throw new Error('Expected an original culture and a known base art set for ' + realm.id);
    }
    Object.assign(realm, identity(realm.id));
    const [zh, en, plural, prefix] = data.names;
    loc(realm.culture, zh, en);
    loc(realm.culture + '_collective_noun', zh + '人', plural);
    loc(realm.culture + '_prefix', zh, prefix);
    const profiles = buildPopulation(realm, data, definitions, loc);
    texts.push(cultureText(realm, data, profiles));
    put('history/cultures/' + realm.culture + '.txt', cultureHistory(data));
  }
  put('common/ethnicities/zz_tf_populations.txt', definitions.join('\n\n') + '\n');
  put('common/culture/cultures/tf_cultures.txt', texts.join('\n\n') + '\n');

  const holySites = sites.map(([id, zh, en, bonus, story, storyEn]) => {
    const key = 'tf_site_' + id;
    loc('holy_site_' + key + '_name', zh, en);
    loc('holy_site_' + key + '_effects', story, storyEn);
    const county = realms.find(realm => realm.id === id).county;
    return `${key} = {
	county = ${county}${bonus ? '\n\tfaith_character_modifier = { ' + bonus + ' }' : ''}
	county_holder_character_modifier = { monthly_piety_gain_mult = 0.05 }
}`;
  });
  put('common/religion/holy_site_types/tf_tide.txt', holySites.join('\n\n') + '\n');
  require('./schism.cjs')({put,loc,realms,game,lexicon:vigilLocalization(loc)});
};

module.exports.identity = identity;

