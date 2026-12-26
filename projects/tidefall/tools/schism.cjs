'use strict';
// CK3 1.21 separates the shared religion, map faith and character rite.
const assert = require('node:assert/strict');
const faiths = {
  tf_tide: {
    zh:'守潮礼', en:'Tide Vigil', color:'0.17 0.54 0.59', icon:'01',
    major:'mist frost reed', minor:'dawn dusk',
    tenets:'astrology ancestor_worship ritual_hospitality',
    adopt:['按旧簿念完每个名字。我愿奉守潮礼。','I take the Tide Vigil. Read every name in the old book.']
  },
  tf_forge: {
    zh:'砧誓礼', en:'Oath of the Anvil', color:'0.78 0.32 0.13', icon:'03',
    major:'frost pine salt', minor:'mist dusk',
    tenets:'communal_identity ancestor_worship unrelenting_faith',
    forms:['砧誓','砧誓人','Oathbound','Anvil Keeper','Anvil Keepers'],
    desc:['沉城那年，守井人握着钟锤，等掌印人把名册送来。第三个矿工咽气时，学徒砸断了封条。北山从此信奉砧誓，凡能应答第三声锤响的人，便有权替一户人家作证。','As the city sank, the keeper of the shaft waited for the sealed register. When a third miner died, an apprentice broke the seal. In the north anyone who answers the third hammer stroke may now bear witness for a family.'],
    adopt:['把锤子递给我。我在砧前立誓。','Give me the hammer. I take the Oath of the Anvil.']
  },
  tf_lights: {
    zh:'分灯礼', en:'The Shared Flame', color:'0.67 0.77 0.28', icon:'05',
    major:'reed dawn glass', minor:'mist dusk',
    tenets:'mendicant_preachers asceticism ritual_hospitality',
    forms:['分灯','分灯人','Lamplit','Lamp Bearer','Lamp Bearers'],
    desc:['双闸洪水淹没了千家谱牒。白苇医庐把长明灯的灯芯一分为二，一半留给死者，一半交给幸存的人。分灯人相信，能照见眼前的人，便算尽了对亡者的本分。','The flood at the twin sluices erased a thousand family records. A healer split the wick of the eternal lamp, half for the dead, half for survivors. Lamp Bearers honour the dead by giving light to the living.'],
    adopt:['从我的灯上分一缕火吧。我奉分灯礼。','Take a spark from my lamp. I embrace the Shared Flame.']
  }
};
const newSites = [
  ['pine','双痕杉','Twin-Notched Cedar','martial = 1','林人刻下两道斧痕，认领来年孤户的柴份。','Two cuts in the bark pledge firewood to a household in need.'],
  ['glass','百盏窑','Kiln of a Hundred Lamps','diplomacy = 1','每次开窑，第一百盏灯随药船去回汀。','Every hundredth lamp leaves on a medicine boat for Reedhaven.'],
  ['salt','无主秤','The Unclaimed Scales','learning = 1','官秤旁边空出一只秤盘，盛放无人敢领的证词。','An empty pan beside the royal scales holds testimony no one dares to claim.']
];

// The religion supplies names and doctrines shared by all three faiths.
function beliefs({put,loc,realms,lexicon,game}) {
  const pronouns = [];
  for(const [stem,key] of Object.entries({FertilityGod:'healer',WealthGod:'founder',FateGod:'mother',
        TricksterGod:'ebb',NightGod:'boat',WitchGod:'ebb'})) {
    pronouns.push(stem+'Name = tf_vigil_'+key,stem+'NamePossessive = tf_vigil_'+key+'_possessive');
  }
  for (const stem of ['Creator','HealthGod','FertilityGod','WealthGod','HouseholdGod','FateGod','KnowledgeGod','WarGod','WaterGod','DeathDeity','NightGod','TricksterGod','WitchGod']) {
    const she = !['NightGod','DeathDeity','TricksterGod','WitchGod'].includes(stem);
    pronouns.push(stem+'SheHe = CHARACTER_SHEHE_'+(she?'SHE':'IT'), stem+'HerHis = CHARACTER_HERHIS_'+(she?'HER':'ITS'),
      stem+'HerHim = CHARACTER_HERHIM_'+(she?'HER':'IT'));
  }
  const family='tf_mother_religion';
  // A new rite formed in play does not inherit the religion's custom faith icon list.
  const bells=['01','02','03','04','05'].map(n=>'christianity_bell_'+n);
  for(const icon of bells) {
    assert(require('node:fs').existsSync(require('node:path').join(game,'gfx/interface/icons/faith',icon+'.dds')),icon);
  }
  put('common/religion/rite_icons/tf_tide.txt',`tf_mother_generic_rite = {
    trigger = { exists = scope:founder scope:faith.religion = religion:${family} }
    custom_faith_icons = { ${bells.join(' ')} }
  }`);
  loc(family,'潮母教','Faith of the Tide Mother');
  loc(family+'_adj','潮母教','Tideborn');
  loc(family+'_adherent','潮母信徒','Child of the Tide');
  loc(family+'_adherent_plural','潮母信徒','Children of the Tide');
  loc(family+'_desc','沉城之夜，潮母让人们循钟声划船。当八岸的人再相聚时，谁该敲钟、谁能上船，已流传着三种答案。','On the night the city sank the Tide Mother bade her people row towards the bells. When the eight shores met again there were three accounts of who might ring, and who might board.');
  loc('tf_first_keeper','首席掌灯使','High Warden');
  loc('tf_lamp_house','八岸灯堂','House of Eight Lamps');
  loc('tf_itself','自身','itself');
  const doctrines = `pagan_hostility_doctrine doctrine_polytheist doctrine_no_head
    doctrine_gender_equal doctrine_pluralism_pluralistic doctrine_theocracy_temporal
    doctrine_monogamy doctrine_divorce_allowed doctrine_bastardry_legitimization doctrine_consanguinity_cousins
    doctrine_homosexuality_accepted doctrine_adultery_men_shunned doctrine_adultery_women_shunned
    doctrine_kinslaying_close_kin_crime doctrine_deviancy_crime doctrine_witchcraft_accepted
    doctrine_clerical_function_alms_and_pacification doctrine_clerical_gender_either
    doctrine_clerical_marriage_allowed doctrine_clerical_succession_temporal_appointment
    doctrine_usury_accepted doctrine_monasticism_absent doctrine_sacraments_absent
    doctrine_pilgrimage_encouraged doctrine_funeral_cremation doctrine_no_anointment
    doctrine_oral_storytelling doctrine_diet_unrestricted doctrine_alcohol_permitted`;
  put('common/religion/religion_types/tf_mother.txt', `${family} = {
  religion_details = { family = rf_pagan graphical_faith = pagan_gfx }
  main_holy_site = tf_site_mist
  ${doctrines.split(/\s+/).map(d=>'doctrine = '+d).join('\n  ')}
  traits = {
    virtues = { compassionate = { weight = 30 scale = 1 } honest = { weight = 20 scale = 1 } generous = { weight = 20 scale = 1 } }
    sins = { callous = { weight = 30 scale = 1 } deceitful = { weight = 20 scale = 1 } greedy = { weight = 20 scale = 1 } }
  }
  custom_faith_icons = { ${bells.join(' ')} }
  localization = {
    ${lexicon}
    ${pronouns.join('\n    ')}
    PantheonTermHasHave = pantheon_term_have
    GoodGodNames = { tf_vigil_mother tf_vigil_healer tf_vigil_founder }
    EvilGodNames = { tf_vigil_ebb tf_vigil_boat }
    HighGodNameSheHe = CHARACTER_SHEHE_SHE
    HighGodHerselfHimself = CHARACTER_HERSELF
    HighGodHerHis = CHARACTER_HERHIS_HER
    DevilSheHe = CHARACTER_SHEHE_IT
    DevilHerHis = CHARACTER_HERHIS_ITS
    DevilHerselfHimself = tf_itself
    AltPriestTermPlural = tf_vigil_ringer_plural
    ReligiousHeadName = tf_first_keeper
    ReligiousHeadNameFemale = tf_first_keeper
    ReligiousHeadTitleName = tf_lamp_house
    WitchGodMistressMaster = witch_spirit
    WitchGodMotherFather = witch_source
    GHWName = ghw_great_holy_war
    GHWNamePlural = ghw_great_holy_wars
  }
}`);
  put('common/religion/holy_site_types/tf_schism.txt',newSites.map(([id,zh,en,bonus,a,b])=>{
    const k='tf_site_'+id;
    loc('holy_site_'+k+'_name',zh,en);
    loc('holy_site_'+k+'_effects',a,b);
    return `${k} = {
      county = ${realms.find(r=>r.id===id).county}
      faith_character_modifier = { ${bonus} }
      county_holder_character_modifier = { monthly_piety_gain_mult = 0.05 }
    }`;
  }).join('\n'));
  const fs=[],rs=[];
  const sites=list=>list.split(' ').map(k=>'tf_site_'+k).join(' ');
  for(const [key,f] of Object.entries(faiths)){
    const cultures=realms.filter(r=>r.faith===key).map(r=>r.culture).join(' ');
    assert(cultures);
    if(f.forms){
      loc(key,f.zh,f.en);
      loc(key+'_adj',f.forms[0],f.forms[2]);
      loc(key+'_adherent',f.forms[1],f.forms[3]);
      loc(key+'_adherent_plural',f.forms[1],f.forms[4]);
      loc(key+'_desc',...f.desc);
    }
    fs.push(`${key} = {
    main_rite = ${key}
    faith_details = {
      religion = ${family}
      color = { ${f.color} }
      icon = christianity_bell_${f.icon}
      graphical_faith = pagan_gfx
    }
    eminent_holy_sites = { ${sites(f.major)} }
    holy_sites = { ${sites(f.minor)} }
    cultures = { ${cultures} }
}`);
    rs.push(`${key} = {
    faith = ${key}
    color = { ${f.color} }
    cultures = { ${cultures} }
    tenets = { ${f.tenets.split(' ').map(k=>'tenet_'+k).join(' ')} }
}`);
  }
  put('common/religion/faith_types/tf_tide.txt',fs.join('\n\n'));
  put('common/religion/rite_types/tf_tide.txt',rs.join('\n\n'));
}

// Each opening is addressed to a member of the culture, including adventurers.
// The player may convert personally. A later choice concerns only a county they own.
const hearings = [
  [['一截湿绳','A Length of Wet Rope'],
   ['雾港的船一个月没回来了。守潮人今天要给船上的人念名，船主的女儿却在桩上打了一个活结。她刚收到父亲托人带回的绳子，绳芯还是湿的。\n\n司钟人举着木槌等我。砧誓人说，让送绳的水手上前作证。分灯人已把船灯添满了油。','A boat is a month overdue. At the reading of names in Havenport, the master’s daughter ties a slipknot to the pier. Her father sent the rope home by hand. Its core is still wet.\n\nThe bell-ringer waits for me. The Anvil Keepers ask to hear the courier. The Lamp Bearers have filled the ship’s lantern.'],
   ['领航人','Pilot'],['认结引航','Reading the Knots'],'character_travel_safety = 9'],
  [['没有门楣的家','A House Without a Lintel'],
   ['赤杉堡按门楣上的斧痕给各户分柴。火烧过北坡，十七户人家连门楣都没留下。一个孩子扛来半截焦梁，问我上面两道深痕还算不算数。\n\n守潮人去取旧簿，砧誓人请邻里作证。分灯人已在外头生起了火。','At Emberkeep a cut on a lintel earns a family winter fuel. Seventeen homes lost even their lintels in the fire. A child brings half a charred beam. Do the two deep notches still count?\n\nThe Tidekeepers fetch their book, the Anvil Keepers call for neighbours, and the Lamp Bearers start a fire outside.'],
   ['护林将','Forest Warden'],['共担柴役','The Winter Rota'],'build_gold_cost = -0.06'],
  [['井下多出的一声','One More Stroke'],
   ['寒炉的矿井塌了。三次应锤之后，井底又响了一声。工头说账上十二人都救出来了。守夜的妇人却从饭筐里摸出十三副筷子。\n\n旧簿里找不到第十三人的名字。砧誓人要拆掉承重的横梁。分灯人想先从侧井递下火种。','A shaft at Coldforge collapsed. After three answering blows a fourth comes from below. The foreman has all twelve workers on his ledger. The night watch finds thirteen pairs of chopsticks in the dinner basket.\n\nThe book has no thirteenth name. One crew wants to pull a beam out, another to pass down a light through a side shaft.'],
   ['监炉使','Master of Furnaces'],['井下听锤','Hammers in the Deep'],'martial = 2'],
  [['最后一碗水','The Last Bowl'],
   ['金穗城连续七天没有开闸。上游的司钟人拿来盖过印的分水簿，纸上每一滴水都有了主人。下游来的姑娘把一碗干土倒在簿子上。\n\n“把我也写上去。”她说，“我们那条渠添了三十户人。”','The gates at Goldsheaf have stayed shut for a week. An upstream bell-ringer brings a sealed water book. Every drop is spoken for. A girl from downstream empties a bowl of dry earth onto its pages.\n\n“Write me in,” she says. “Thirty households have moved to our canal.”'],
   ['掌闸人','Sluice Keeper'],['量水知田','Taking the Water Measure'],'stewardship = 2'],
  [['药签上的空白','The Blank Tag'],
   ['白苇医庐收回了一百张空白药签。照分灯人的规矩，人人都能拿它换药。今日药柜里却只剩一捆干根。\n\n守潮人要先查病簿，砧誓人要两名街坊担保。一个孩子把自己的药签沿中线撕开，给了身后的人一半。','A hundred blank medicine tags return to the White Reed Infirmary. Each is good for treatment. Only a bundle of roots remains.\n\nTidekeepers demand the patient book. Anvil Keepers ask for two neighbours to stand surety. A child tears a tag down the middle and hands half to the next person.'],
   ['行医人','Healer'],['辨草尝药','The Root Gatherer'],'learning = 2'],
  [['两半婚绸','Two Ends of a Wedding Cloth'],
   ['镜潮城有两家人预备结亲，婚绸铺满长桌，缝线下却压着两份誓词。新娘在砧边长大，新郎在分灯礼中受名。司钟人翻遍旧簿，找不出能让两人都签字的那一页。\n\n新娘把针穿好，递到我手里。','In Mirrortide a wedding cloth covers the long table. Two vows lie under the seam. The bride grew up by the anvil, the groom was named by lamplight. The bell-ringer cannot find a page both can sign.\n\nThe bride threads a needle and puts it in my hand.'],
   ['赎使','Envoy for Ransoms'],['两家之言','The Marriage Broker'],'diplomacy = 2'],
  [['第三盘谁来拿','Who Takes the Third Pan?'],
   ['白阶日落，秤盘里攒足了买下一头驼的银钱。挑水人照例来领，却有三队人同时伸手。一队拿着旧契，一队有井边的证人，最后一队给染病的街巷送了七夜水。\n\n卖盐的老人把盘子交给了我。','At sunset in Whitesteps the third pan holds enough silver to buy a camel. Three teams of water carriers reach for it. One has the old deed, one has witnesses at the well, and one brought water to a sick street for seven nights.\n\nThe salt seller hands the pan to me.'],
   ['盐契官','Keeper of Salt Deeds'],['分辨轻重','At the Scales'],'monthly_income = 0.35'],
  [['朝山的火光','A Flame Facing Inland'],
   ['栖鸦堡的风把两盏灯都吹灭了，剩下的油只够点一盏。旧簿上写着海口有船要归。砧誓人听见山上有石工叩锤。分灯人正拿刀把一根灯芯劈细。\n\n天就要黑了。看灯人朝我伸出手。','Wind snuffs both lamps at Rookrest. There is oil for one. The ledger lists a ship due home. Anvil Keepers hear a quarryman hammering inland. A Lamp Bearer takes a knife to the wick.\n\nNight falls. The keeper holds out a hand to me.'],
   ['守灯人','Beacon Keeper'],['辨火识险','Signals on the Cliff'],'intrigue = 2']
];

function hearingScript({put,loc,realms}) {
  const label=(key,pair)=>{loc(key,...pair);return key;};
  const mods=[];
  function mod(name,titles,values,icon='social_positive'){
    const key='tf_concord_'+name;
    label(key,titles);
    mods.push(`${key} = { icon = ${icon} ${values} }`);
    return 'add_character_modifier = { modifier = '+key+' years = 5 }';
  }
  const host=mod('guest',['三席同桌','Three Places at One Table'],'diplomacy = 1 stress_gain_mult = -0.08');
  const vow=mod('vow',['初誓','First Vows'],'monthly_piety = 0.3 stress_gain_mult = 0.05','stress_positive');
  const bridge=mod('bridge',['两岸传灯','Lights Across the Strait'],'character_travel_safety = 6 monthly_prestige = 0.25','travel_positive');
  const events=['namespace = tf_concord'];
  const live='is_ai = no is_alive = yes is_adult = yes is_imprisoned = no OR = { is_landed = yes is_landless_adventurer = yes }';
  const unspent='NOT = { has_character_flag = tf_concord_heard }';
  const eligible=`${live}
    ${unspent}
    OR = { ${Object.keys(faiths).map(k=>'faith = faith:'+k).join(' ')} }
    OR = { ${realms.map(r=>'culture = culture:'+r.culture).join(' ')} }`;
  const record='hidden_effect = { add_character_flag = tf_concord_heard add_character_flag = { flag = tf_rp_rites days = 30 } }';
  const send=(id,days)=>`hidden_effect = { trigger_event = { id = tf_concord.${id} days = ${days} } }`;
  const scene=(number,bg,title,body,trigger,options)=>{
    const key='tf_concord.'+number;
    events.push(`${key} = {
  type = character_event
  title = ${label(key+'.t',title)}
  desc = ${label(key+'.desc',body)}
  theme = realm
  override_background = { reference = tf_${bg} }
  left_portrait = { character = root animation = storyteller }
  trigger = { ${trigger} }
${number>10?'  immediate = { add_character_flag = { flag = tf_rp_rites days = 30 } }':''}
${options.map(([name,effect,test],idx)=>`  option = {
    name = ${label(key+'.'+'abcde'[idx],name)}
    ${test?'trigger = { '+test+' }':''}
    ${effect}
  }`).join('\n')}
}`);
  };
  const owned='is_landed = yes is_landless_adventurer = no capital_county ?= { holder = root }';
  const camp='is_landless_adventurer = yes';
  const provision='domicile = { change_provisions = minor_provisions_gain }';
  const invest=`if = { limit = { ${camp} } ${provision} }
      else_if = { limit = { ${owned} } capital_county = { change_county_control = 5 } }`;
  const schedule=[];
  for(const r of realms){
    const [title,desc,job,special,stat]=hearings[r.index];
    label('tf_history_'+r.id+'_bio',[r.hero+'，'+r.zh+'的'+job[0]+'。'+r.hook+'。',r.heroEn+', '+job[1]+' of '+r.en+'. '+desc[1].split('\n')[0]]);
    label('tf_history_'+r.id+'_job',job);
    const local=mod(r.id,special,stat);
    const num=r.index+1;
    schedule.push(`${r.index?'else_if':'if'} = { limit = { culture = culture:${r.culture} } trigger_event = { id = tf_concord.${num} } }`);
    scene(num,['storm','hall','bell','storm','bell','hall','hall','storm'][r.index],
      ['三礼之争 · '+title[0],'Three Rites · '+title[1]],
      [desc[0]+'\n\n此番誓约只约束我一人。半年后，三家将遣人来问结果。',desc[1]+'\n\nThese vows bind me alone. The three delegations will return in six months.'],
      'tf_can_hear_concord = yes culture = culture:'+r.culture,[
        [['依我所信的礼法办。我亲自作保。','I stand surety under my own rite.'],record+' add_piety = 65 add_stress = 12 '+local+' '+send(11,180)],
        [['三家各出一人。我来付食宿钱。','Seat a witness from each rite at my expense.'],record+' remove_short_term_gold = 20 '+host+' '+send(12,180),'gold >= 20'],
        ...Object.entries(faiths).map(([k,f])=>[f.adopt,
          `${record} add_prestige = -50 set_character_faith = faith:${k} hidden_effect = { set_character_rite = rite:${k} } ${vow} ${send(13,180)}`,
          'NOT = { faith = faith:'+k+' }'])
      ]);
  }
  const follow='is_alive = yes is_ai = no has_character_flag = tf_concord_heard';
  scene(11,'hall',['担保人的门槛','The Guarantor’s Doorstep'],
    ['半年过去，我家门槛上多了几十道浅痕。每个来申诉的人都用刀划一道，办妥了再来刮平。\\n\\n最后一道还在。门外站着当日替我捧印的孩子。他想学会自己写状子。','Six months later my doorstep is scored with little cuts. Petitioners cut a notch and shave it smooth when a case is settled.\\n\\nOne remains. The child who held my seal wants to learn to write a petition.'],
    follow,[[['给他纸笔，留出每月的一天听讼。','Give him ink. I will hear petitions once a month.'],invest+' add_prestige = 45'],
            [['教他把这门手艺带回乡里。','Teach him to take the craft home.'],'add_learning_lifestyle_xp = 100 add_stress = -12']]);
  scene(12,'bell',['桌角的三道刻痕','Notches in the Table'],
    ['三名证人用了半年才得出同一个数。记账的那位把账册递给我，纸上有三行笔迹，末尾却是一枚指印。\\n\\n“按指印的是最初来求助的人。”他们说，“总该让当事人也点个头。”','After six months three witnesses agree on a sum. Three hands have written on the page. At the foot there is a single thumbprint.\\n\\n“It belongs to the one who first came for help,” they tell me. “Surely that voice counts as well.”'],
    follow,[[['把这张纸送往每一个渡口。','Send a copy to every ferry.'],bridge+' add_prestige = 60'],
            [['余下的伙食钱还给来客。','Let our guests take the remaining provisions.'],invest+' add_piety = 75']]);
  scene(13,'storm',['谁来改第二个名字','The Second Name'],
    ['使者带来一册新簿，第一页只写着我的名字。他把笔往下挪了一行，问要不要把我治下的人也一并写进来。\\n\\n从前替我掌灯的人还站在门口。他手里的火没有熄。','The messenger brings a fresh register. My name stands alone on the first page. He moves the pen down a line. Should he add the people under my rule?\\n\\nAt the door my old lamp keeper is still holding a flame.'],
    follow,[[['只写我一人。给掌灯人留座。','My name alone. Save the keeper a seat.'],'add_piety = 90 add_stress = -15'],
            [['请首府同奉新礼。反对的人，我亲自去见。','Invite the capital to follow me. I will face the dissenters.'],
              'capital_county = { set_county_faith = root.faith set_county_rite = root.rite change_county_control = -8 } add_stress = 15',
              owned+' religion = religion:tf_mother_religion capital_county = { NOT = { faith = root.faith } }'],
            [['只收自愿同行的人，给他们备粮。','Pack food for those who freely travel with us.'],provision+' add_prestige = 45',camp]]);
  const decision='tf_concord_decision';
  loc(decision,'听断三礼之争','Hear the Dispute of the Three Rites');
  loc(decision+'_desc','三场大水夺去了同一批人，却留下三种说法。旧簿、邻人的口供和施救者手里的灯，哪一样能作凭据？每位成年角色一生可主持一次。','Three floods claimed the same people and left three accounts. Which counts as evidence, the record, a neighbour’s word or the lamp carried by a rescuer? An adult may preside once in a lifetime.');
  loc(decision+'_tooltip','听取本族的争议。守礼、出资调停或改宗，半年后再听回报。','Hear your people’s case. Keep your rite, fund a hearing or convert. Hear the result in six months.');
  loc(decision+'_confirm','请三位证人进来','Call the witnesses');
  put('common/decisions/tf_concord.txt',`${decision} = {
    picture = { reference = "gfx/interface/illustrations/decisions/decision_tale.dds" }
    decision_group_type = major
    sort_order = 150
    ai_check_interval = 0
    desc = ${decision}_desc
    selection_tooltip = ${decision}_tooltip
    confirm_text = ${decision}_confirm
    is_shown = { tf_can_hear_concord = yes }
    effect = { hidden_effect = { tf_open_concord = yes } }
    ai_will_do = { base = 0 }
  }`);
  put('common/scripted_triggers/tf_concord.txt','tf_can_hear_concord = { '+eligible+' }');
  put('common/scripted_effects/tf_concord.txt','tf_open_concord = {\n  '+schedule.join('\n  ')+'\n}');
  put('common/on_action/tf_concord.txt',`on_game_start_after_lobby = { on_actions = { tf_concord_opening } }
tf_concord_opening = {
  effect = {
    every_player = {
      limit = { tf_can_hear_concord = yes }
      trigger_event = { on_action = tf_concord_invitation days = 120 }
    }
  }
}
tf_concord_invitation = {
  trigger = { tf_can_hear_concord = yes }
  effect = { tf_open_concord = yes }
}`);
  put('common/modifiers/tf_concord.txt',mods.join('\n\n'));
  put('events/tf_schism.txt',events.join('\n\n'));
}
module.exports=context=>{beliefs(context); hearingScript(context);};
module.exports.faiths=faiths;
module.exports.hearings=hearings;
