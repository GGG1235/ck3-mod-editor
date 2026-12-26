'use strict';

// A special district has a single primary building chain. Its province history
// sets both the permitted slot and the built tier, independent of regular slots.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

const sites={
  mist:{
    scene:'docks',
    effects:{province:{monthly_maritime_tax:[0.25,0.5,0.9],travel_danger:[-3,-6,-10]}},
    stages:[
      ['归结缆场','Homeknot Ropewalk','雾港的孩子替出海人打个活结。遇到浓雾，领航人沿岸摸着系缆，一路把船牵回栈桥。','Children tie a slipknot for every sailor leaving Havenport. In thick fog the pilots feel their way down the lines to bring the boats home.'],
      ['引船索道','Pilot Lines','栈桥外打下两排木桩，粗缆每隔十步便缠一圈羊毛。引船人只凭手感就能报出水道上的转角。','Two rows of piles lead out from the pier. Bands of wool at ten-pace intervals tell the pilots where the channel turns.'],
      ['八港领航所','Hall of Eight Harbours','八座港口的引船人把各自的绳结编在同一根长索上。从此，外乡水手也读得懂雾港的航道。','Pilots from eight harbours have woven their knots into a single cord. Even a foreign crew can now read the channel into Havenport.']
    ]
  },
  pine:{
    scene:'forest_pine',
    effects:{county:{build_gold_cost:[-0.03,-0.06,-0.1],build_speed:[-0.05,-0.1,-0.15]}},
    stages:[
      ['双斧林场','Twin Axe Timberyard','赤杉堡的伐木户在门梁上留两道斧痕。第二道记下的那份柴，专供无力进山的人家。','The woodcutters of Emberkeep make two cuts in each lintel. The second marks the portion owed to families unable to climb the hills.'],
      ['弯木料场','Crooked Timber Yard','船匠挑走了笔直的桅木，矿工便来选拱形的坑柱。如今连最弯的树干都能派上用场。','Shipwrights take the straight trunks for masts. Miners follow to choose arched pit props. Even the most crooked timber finds a buyer.'],
      ['百梁公仓','Common Hall of Beams','每家在公仓寄放一根干透的房梁。雪压塌了屋顶，邻人天亮前便能赶来立柱。','Each household keeps a seasoned beam in the common hall. When snow breaks a roof, neighbours can raise new posts before dawn.']
    ]
  },
  frost:{
    scene:'gdp_smithy_workshop',
    effects:{province:{stationed_maa_damage_mult:[0.04,0.08,0.12],stationed_maa_toughness_mult:[0.03,0.06,0.1]}},
    stages:[
      ['应锤锻坊','Answering Forge','寒炉的师傅敲两锤便停。隔墙的学徒要凭余音判断火候，补上第三锤。','A Coldforge master strikes twice. Beyond the wall, an apprentice must judge the heat by the ringing iron and answer with a third blow.'],
      ['雪水淬刃池','Snowmelt Quenching Pools','三股雪水分流进石池，甲片与刀刃各有合适的水温。验收时，守军要拿同一柄刀连劈三面旧盾。','Three streams of snowmelt feed stone basins at different temperatures for plates and blades. A garrison blade must split three old shields to pass inspection.'],
      ['千砧军械院','Arsenal of a Thousand Anvils','各营将残甲送进院中，铁匠在破口旁刻下兵器的形状。新一批铠甲总会在那些地方多添一片铁。','Smiths mark the weapon that pierced each broken cuirass returned by a company. The next batch carries an extra plate at every point of failure.']
    ]
  },
  dawn:{
    scene:'farms',
    effects:{county:{prosperity_growth_factor:[0.05,0.1,0.15],supply_limit_mult:[0.08,0.15,0.25]}},
    stages:[
      ['八渠堰','Eight Channel Weir','金穗城的水吏把八粒黍撒进水碗。哪条支渠一粒也没分到，明日就让它头一个过水。','The water keeper of Goldsheaf casts eight grains of millet into a bowl. The channel that receives none takes the first flow tomorrow.'],
      ['共尺闸房','The Shared Gauge','下游的使者在闸房另装一把铜尺。每夜两岸各留一份水位拓印，次日凭印启闸。','Downstream delegates have fitted a brass gauge to the gatehouse. Both banks keep a nightly rubbing and use it to set the morning flow.'],
      ['金穗分水院','Goldsheaf Water Court','分水院把旧河道围成蓄洪田。涨水时粮船能直抵仓门，天旱时八渠仍有余水浇田。','The old riverbed now holds floodwater. Barges reach the granary doors in high water, and all eight channels can irrigate the fields in drought.']
    ]
  },
  reed:{
    scene:'garden',
    effects:{county:{epidemic_resistance:[3,6,10]},character:{monthly_learning_lifestyle_xp_gain_mult:[0.02,0.04,0.07]}},
    stages:[
      ['无字药庐','House of Blank Tickets','回汀的穷人领药时带走一枚空白木签。病愈后写上药名，送给下一个来求医的人。','The poor leave the dispensary in Reedhaven with a blank wooden ticket. Once well, they write the remedy on it and pass it to the next patient.'],
      ['分汀病舍','Island Infirmaries','发热的船客住在上风口外的小汀上。医者每日划船往返，药箱和衣物都要在岸边煮洗。','Feverish passengers recover on an isolated islet. Healers row out each day and boil their cases and clothes at the landing.'],
      ['千签医馆','College of a Thousand Tickets','满墙木签按病症与季节重新归类。新入门的医者须找出三张开过错药的旧签，才能独自出诊。','The tickets are sorted by ailment and season. A novice must find three mistaken prescriptions among them before making a first visit alone.']
    ]
  },
  glass:{
    scene:'gdp_artisans_street_western',
    effects:{province:{monthly_artisan_tax:[0.2,0.45,0.8]},character:{monthly_prestige:[0.05,0.1,0.2]}},
    stages:[
      ['合绸窑场','Silk Wedding Kilns','镜潮城每逢婚宴，两家便把各染半匹的绸样拿到窑场。匠人照着花色，烧出一对不同釉色的酒盏。','At Mirrortide weddings each family brings half a bolt of dyed silk. The kiln fires a pair of cups glazed in the two colours.'],
      ['余火染坊','Kiln Heat Dyehouse','窑后铺开的陶管将热水送进染池。等最后一批酒盏出窑，婚宴的桌绸也染好了。','Clay pipes carry hot water from the kiln to the dye vats. As the final cups emerge, the cloth for the wedding table is ready.'],
      ['镜潮百釉院','Mirrortide Gallery of Glazes','远来的使节把故乡的花瓣夹在信里。一个月后，回船便会带走一箱和花朵同色的瓷器。','Envoys press petals from their homeland into letters. A month later a returning ship carries porcelain of the very same hue.']
    ]
  },
  salt:{
    scene:'market_east',
    effects:{province:{monthly_commerce_tax:[0.3,0.6,1]},county:{control_baseline_add:[1,3,5]}},
    stages:[
      ['三盘秤市','Three Pan Exchange','白阶的盐秤旁多放一只小铜盘。买卖双方争持不下的零头全归铜盘，入夜后分给挑水人。','A third brass pan stands by the salt scales of Whitesteps. Disputed fractions go into the pan and are shared among the water carriers at night.'],
      ['公砣验契所','Hall of Common Weights','商队进城先用公砣校秤，出城再复秤一次。两次的差额都要在盐契背面当众记清。','Caravans test their scales against public weights on arrival and departure. Any discrepancy goes on the back of the salt charter in full view.'],
      ['白阶双账院','Whitesteps Court of Two Ledgers','盐包论重，灯油论夜。双账院的两名书记各执一册，只有两本账都能对上，关门人才肯落印。','Salt is reckoned by weight and lamp oil by the night. Two clerks keep separate ledgers, and the gatekeeper seals a bargain only when both agree.']
    ]
  },
  dusk:{
    scene:'bp3_coast',
    effects:{province:{garrison_size:[0.1,0.2,0.3]},county:{defender_holding_advantage:[1,2,4]}},
    stages:[
      ['背海灯楼','Inland Beacon','栖鸦堡的灯楼留了一盏灯朝向山里。运石的车夫见不到那盏灯，就在山道入口停步。','One lamp at Rookrest faces inland. Stone carters who cannot see it halt at the foot of the mountain road.'],
      ['双火巡哨','Twin Flame Watch','每夜守灯人和巡山人各领一份密令。崖下有人点起诱船的假火，山上便会亮起第二盏灯。','The beacon keeper and the hill patrol receive separate signals each night. A false light below the cliff brings a second flame to the ridge.'],
      ['暮崖连烽台','Duskcliff Beacon Chain','从海岬到内堡，换哨的火光依次越过七道山梁。最后一盏点亮前，各处守军已经登墙。','At the change of watch, a flame crosses seven ridges from the cape to the keep. Before the last lamp catches, the garrisons are on the walls.']
    ]
  }
};

const tiers=[{gold:100,days:365,reserve:25},{gold:125,days:540,reserve:20},{gold:225,days:900,reserve:45}];

// CK3 1.21 discards anything below 80% of the top score, then saves up for
// the chosen project. Only compete with early investments from cash on hand.
function priority({gold,reserve}) {
  return `ai_value = {
    base = 10
    modifier = { factor = ai_building_tier_1_factor }
    modifier = {
      factor = 0
      NOT = { scope:holder ?= { is_at_war = no gold >= ${gold+reserve} } }
    }
  }`;
}

module.exports=({put,loc,realms,game})=>{
  const districts=[],buildings=[],slots=new Map();
  assert.deepEqual(new Set(realms.map(r=>r.id)),new Set(Object.keys(sites)));
  for(const r of realms){
    const {scene,effects,stages}=sites[r.id];
    const base='tf_landmark_'+r.id, district=base+'_district';
    const level=n=>base+'_0'+(n+1);
    const province=64*r.index+1;
    assert.equal(stages.length,tiers.length);
    assert(!slots.has(province));
    slots.set(province,district);
    const background='gfx/interface/illustrations/event_scenes/'+scene+'.dds';
    assert(fs.existsSync(path.join(game,background)),background);
    const icon='tf_coasts/'+base;
    const [zh,en,desc,flavor]=stages[0];
    loc(district,zh,en);
    loc(district+'_desc_flavor',desc,flavor);
    loc('building_type_'+level(0),zh,en);
    loc('building_type_'+level(0)+'_desc',desc,flavor);
    districts.push(`${district} = {
  type = special
  primary_building = ${level(0)}
  background = { reference = "${background}" }
}`);
    stages.forEach(([name,english,description,translation],n)=>{
      const key=level(n);
      loc(key,name,english);
      loc(key+'_desc',description,translation);
      const modifiers=Object.entries(effects).map(([scope,values])=>{
        const stats=Object.entries(values).map(([stat,amounts])=>{
          assert.equal(amounts.length,tiers.length);
          assert(Number.isFinite(amounts[n]) && (!n || Math.abs(amounts[n])>Math.abs(amounts[n-1])),stat);
          return stat+' = '+amounts[n];
        });
        return '  '+scope+'_modifier = { '+stats.join(' ')+' }';
      });
      buildings.push(`${key} = {
  construction_time = ${tiers[n].days}
  cost_gold = ${tiers[n].gold}${n?'':'\n  type_icon = "'+icon+'.dds"'}
  asset = { type = pdxmesh name = "${key}_mesh" }
${modifiers.join('\n')}${n+1<tiers.length?'\n  next_building = '+level(n+1):''}
  ${priority(tiers[n])}
}`);
    });
  }
  assert.equal(slots.size,8);
  assert.equal(buildings.length,24);
  put('common/districts/tf_landmarks.txt',districts.join('\n\n'));
  put('common/buildings/special_buildings/tf_landmarks.txt',buildings.join('\n\n'));
  return slots;
};
module.exports.sites=sites;
