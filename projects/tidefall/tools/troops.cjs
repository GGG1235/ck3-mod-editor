'use strict';

// The traditions live in the eight starting cultures. The stock recruitment
// trigger also handles adventurers with Planned Cultivation and trading posts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseClausewitz } = require('../../../dist-electron/core/index.js');

// Costs are per 100 soldiers. CK3 1.21 charges 2.5 times peacetime upkeep
// when raised. Home-ground advantages are matched to the actual province map.
const units = {
  mist: {
    zh: '雾港钩手', en: 'Havenport Hookmen', type: 'skirmishers', icon: 'skirmishers',
    tradition: ['雾中结绳', 'Knots in the Fog'], pattern: 'western', emblem: 'boat',
    custom: ['听雾人出海前在缆上留一个活结。雾港征兵时，老水手摸过绳头，单凭结法就能认出同船的伙伴。',
      'Sailors of Havenport leave a slipknot in the line before a voyage. At muster, veterans can pick out their old crewmates by touch alone.'],
    flavor: ['钩手用船钩扯开重步兵的盾列，借林木遮身，替同伴断后。',
      'Boat hooks pull gaps in heavy infantry lines. Under the trees the hookmen double back to cover a retreat.'],
    stats: [13, 13, 16, 18], control: 2, cost: 18, upkeep: 0.24, provisions: 3,
    terrain: { forest: { damage: 4, toughness: 5 }, wetlands: { pursuit: 6, screen: 6 }, mountains: { damage: -3 } },
    counters: { heavy_infantry: 1 },
  },
  pine: {
    zh: '双痕斧卫', en: 'Twin-Notch Axeguard', type: 'heavy_infantry', icon: 'danish_huskarls',
    tradition: ['双斧留痕', 'Twin Notches'], pattern: 'western', emblem: 'forest',
    custom: ['赤杉堡的门楣上有两道斧痕，一道记自家的柴，一道记孤户的柴。守林人出征时，邻里便替他们劈完两份。',
      'Two cuts above an Emberkeep door mark the firewood owed to the household and to a neighbour living alone. When the foresters march, their neighbours split both shares.'],
    flavor: ['斧卫藏身杉林，等长枪撞上树干才挥斧近战。到了开阔平原，这一招就不灵了。',
      'The axeguard wait until enemy pikes snag on the firs before closing in. Open plains offer little such cover.'],
    stats: [36, 21, 4, 0], control: 4, cost: 36, upkeep: 0.68, provisions: 12,
    terrain: { forest: { damage: 8, toughness: 4 }, hills: { damage: 4 }, plains: { damage: -6 } },
    counters: { pikemen: 1, peasant_militia: 2 },
  },
  frost: {
    zh: '寒炉长枪兵', en: 'Coldforge Pikes', type: 'pikemen', icon: 'pikemen',
    tradition: ['应砧列阵', 'Call of the Anvil'], pattern: 'western', emblem: 'mountain',
    custom: ['寒炉的师傅连敲两锤，学徒要隔墙回一锤。雪雾封住山口时，相邻的枪队也用这三声确认彼此还在。',
      'A Coldforge smith strikes twice and an apprentice answers from the next shed. In a whiteout the pike companies use the same three beats to keep contact across a pass.'],
    flavor: ['枪杆末端凿有铁齿，可以抵住山石。严冬里，这道枪墙尤其难被骑兵冲散。',
      'Iron teeth anchor the pikes against bare rock. Cavalry find the line especially hard to break in a bitter winter.'],
    stats: [23, 26, 0, 0], control: 4, cost: 29, upkeep: 0.50, provisions: 12,
    terrain: { mountains: { toughness: 14 }, taiga: { damage: 4 }, hills: { toughness: 5 }, wetlands: { toughness: -6 } },
    winter: { harsh_winter: { toughness: 4 } },
    counters: { light_cavalry: 1, heavy_cavalry: 1, camel_cavalry: 1, elephant_cavalry: 1 },
  },
  dawn: {
    zh: '巡渠轻骑', en: 'Canal Outriders', type: 'light_cavalry', icon: 'light_cavalry_asia',
    tradition: ['逐闸换马', 'Remounts at the Gates'], pattern: 'asian', emblem: 'rider',
    custom: ['金穗城的闸吏轮流备马。春天，骑手把汛情传遍八渠。到了秋收，守仓人只要听见换马铃，便知道哪一段堤上有贼。',
      'Sluice keepers outside Goldsheaf take turns stabling fresh horses. Riders carry flood warnings in spring. At harvest the remount bells tell the granary watch which bank the raiders have reached.'],
    flavor: ['巡渠轻骑沿田埂绕到弓手背后，擅长在平原追击。入山或涉沼时，马队不得不放慢脚步。',
      'Outriders flank archers along field banks and pursue them across open plains. Mountain passes and bogs slow their horses.'],
    stats: [23, 15, 37, 23], control: 4, cost: 34, upkeep: 0.60, provisions: 15,
    terrain: { farmlands: { damage: 12, pursuit: 4 }, plains: { damage: 15 }, hills: { damage: -6 },
      mountains: { damage: -12, pursuit: -24 }, wetlands: { damage: -15, toughness: -8, pursuit: -32, screen: -20 } },
    counters: { archers: 1, gunpowder: 1 },
  },
  reed: {
    zh: '荇舟弓手', en: 'Reedboat Archers', type: 'archers', icon: 'bowmen_asia',
    tradition: ['卧舟射柳', 'Willow Marksmanship'], pattern: 'asian', emblem: 'swamp',
    custom: ['回汀药船的船头朝下，贴水处有一道缺口。少年伏在舱里从缺口射柳枝，箭尾沾了水就得重来。',
      'Medicine boats of the eastern marsh have a notch low in the bow. Young archers shoot at willow switches through it, starting over if the fletching gets wet.'],
    flavor: ['短弓藏在药篓旁，弓手伏在芦苇间等散兵涉水。上了旱地，矮弓便吃了射程的亏。',
      'Short bows lie beside the medicine baskets. Their owners ambush skirmishers in the reeds but lack reach on dry ground.'],
    stats: [24, 11, 0, 8], control: 2, cost: 22, upkeep: 0.34, provisions: 7,
    firstHomeArcherScore: 50,
    terrain: { wetlands: { damage: 11, screen: 8 }, farmlands: { damage: 5 }, drylands: { damage: -6 } },
    counters: { skirmishers: 1, pikemen: 0.5 },
  },
  glass: {
    zh: '镜窑弩手', en: 'Kiln Crossbowmen', type: 'archers', icon: 'crossbowmen',
    tradition: ['分舱守货', 'A Watch for Each Hold'], pattern: 'mediterranean', emblem: 'bow',
    custom: ['镜砂商人把一窑瓷器分装两舱，每舱雇一队弩手。货上岸后，两队沿山路分占前后两座高坡，轮流掩护车队。',
      'Saravi merchants divide each kiln load between two holds and hire a watch for each. Ashore, the two watches take successive ridges and cover the wagons in turns.'],
    flavor: ['弩手从坡上瞄准甲片的接缝。林间枝条挡住视线时，缓慢的上弦让他们容易遭到突袭。',
      'From a ridge the crossbowmen aim for gaps in armour. Branches spoil their sight lines and leave little time to reload.'],
    stats: [32, 12, 0, 0], control: 3, cost: 30, upkeep: 0.44, provisions: 12,
    firstHomeArcherScore: 150,
    terrain: { hills: { damage: 8 }, drylands: { damage: 4 }, forest: { damage: -6 }, wetlands: { damage: -6 } },
    counters: { heavy_infantry: 1, heavy_cavalry: 0.5 },
  },
  salt: {
    zh: '白阶驼卫', en: 'Whitesteps Camel Guard', type: 'camel_cavalry', icon: 'camel_riders',
    tradition: ['铜盘养驼', 'Copper Pan Caravan'], pattern: 'mena', emblem: 'camel',
    custom: ['白阶每晚把第三只秤盘交给挑水人。他们凑钱养驼，立约每支运水队都能分到两名带矛的骑手。',
      'Each night the water carriers collect the third scale pan. They pool the coins to keep camels and pledge two mounted spears to every water convoy.'],
    flavor: ['驼卫在旱地列成宽阵，把轻骑挡在水囊之外。到了泥泞的河口，驼队只能缓缓挪动。',
      'The camel guard spread out on dry ground to keep light horse away from the waterskins. In a muddy estuary their column slows to a crawl.'],
    stats: [23, 17, 18, 25], control: 3, cost: 34, upkeep: 0.64, provisions: 15,
    terrain: { drylands: { damage: 15, toughness: 7 }, plains: { damage: 6 }, hills: { damage: -10 },
      mountains: { damage: -15, pursuit: -16 }, wetlands: { damage: -15, toughness: -8, pursuit: -18, screen: -20 } },
    winter: { harsh_winter: { damage: -5, toughness: -2 } },
    counters: { light_cavalry: 1 },
  },
  dusk: {
    zh: '背灯盾卫', en: 'Landward Shield Guard', type: 'heavy_infantry', icon: 'heavy_infantry',
    tradition: ['背灯守道', 'The Landward Watch'], pattern: 'western', emblem: 'shield',
    custom: ['暮崖的灯楼留一盏灯朝向山里。守灯人熄灯示警，运石人就放平车辕，沿陡坡竖盾迎敌。',
      'One lantern in each cliff tower faces inland. When its keeper snuffs the flame, the stone hauliers lower the shafts of their carts and raise shields along the slope.'],
    flavor: ['背灯盾卫用宽盾掩护山道上的退兵，抵挡长枪和箭雨。平原上，他们很难抢先发起攻击。',
      'Broad shields cover retreats on the hill paths against pikes and volleys of arrows. On level ground the guard struggle to seize the initiative.'],
    stats: [28, 29, 0, 12], control: 4, cost: 35, upkeep: 0.66, provisions: 12,
    terrain: { hills: { toughness: 8, screen: 6 }, mountains: { toughness: 8, damage: 4 }, plains: { damage: -4 } },
    counters: { pikemen: 1, archers: 0.5, peasant_militia: 2 },
  },
};

const regimentFile = 'common/men_at_arms_types/tf_coast.txt';
const traditionFile = 'common/culture/traditions/tf_warbands.txt';
const stats = ['damage', 'toughness', 'pursuit', 'screen'];
const resources = path.join(__dirname, '../work/resources');

function artFiles(root, key) {
  return ['big','small'].map(size => path.join(root,'gfx/interface/illustrations/men_at_arms_'+size,key+'.dds'));
}

function artKey(root, id) {
  const key = 'tf_maa_'+id;
  return artFiles(root,key).every(file => fs.existsSync(file)) ? key : units[id].icon;
}

// CK3 1.21.2, common/defines/ai/00_ai.txt. Small realms favour value for
// money. Use the four stat weights to budget a first-regiment preference,
// leaving terrain, stationing, upkeep and affordability to the engine.
const weights = [10,10,3,1];
const cultureScore = 80; // 00_cultural_maa_types.txt
const statScore = u => u.stats.reduce((sum, stat, i) => sum + stat*weights[i], 0);
const firstRegimentScore = u => {
  // Aim just above the basic footmen's 306 points per 15 gold including
  // most of the 0–20% per-character random variation. This is a tuning
  // benchmark, not a reimplementation of the game's internal scoring.
  const target = 24*u.cost;
  return Math.max(0, Math.ceil((target-statScore(u)-cultureScore)/10)*10);
};

function aiQuality(u, key, unlock) {
  // A commander hiring abroad can still use the unit. The extra local
  // preference only applies while the ruler lacks this particular regiment.
  const synergy = ['heavy_infantry','pikemen','archers','light_cavalry'].includes(u.type)
    ? '\n        add = counter_synergy_ai_weight_'+u.type : '';
  // Generic archery synergy is dormant until the ruler fields three heavy
  // infantry regiments. Small coastal domains seldom have room for those.
  // Only prefer a first archer regiment on its favourable home ground.
  const ground = Object.keys(u.terrain).filter(t => u.terrain[t].damage>0);
  const local = u.firstHomeArcherScore ? `
            if = {
                limit = {
                    exists = capital_province
                    capital_province = { OR = { ${ground.map(t => 'terrain = '+t).join(' ')} } }
                }
                add = ${u.firstHomeArcherScore}
            }` : '';
  return `ai_quality = {
        value = ${cultureScore}${synergy}
        if = {
            limit = {
                culture = { has_cultural_parameter = ${unlock} }
                number_maa_regiments_of_type = { target = ${key} value < 1 }
            }
            add = ${firstRegimentScore(u)}${local}
        }
    }`;
}

function bonuses(data) {
  return Object.entries(data).map(([area, modifiers]) =>
    '        '+area+' = { '+Object.entries(modifiers).map(([stat,n]) => {
      assert(stats.includes(stat) && Number.isInteger(n));
      return stat+' = '+n;
    }).join(' ')+' }').join('\n');
}

function generate({ put, loc, realms, game }) {
  const troops = [], traditions = [];
  assert.deepEqual(new Set(realms.map(r => r.id)),new Set(Object.keys(units)));
  for (const { id, culture } of realms) {
    const u = units[id];
    const key = 'tf_maa_'+id, tradition = 'tradition_tf_'+id, unlock = 'unlock_maa_tf_'+id;
    assert.equal(culture, 'tf_'+id);
    assert.equal(u.stats.length,4);
    assert(u.stats.every(n => Number.isInteger(n) && n >= 0));
    assert(u.provisions > 0 && u.upkeep > 0 && u.cost > 0);
    const icon = artKey(resources,id);
    for (const file of [
      path.join(game,'gfx/interface/icons/culture_tradition/4-items',u.emblem+'.dds'),
      ...artFiles(icon === key ? resources : game,icon),
    ]) assert(fs.existsSync(file), file);
    loc(key, u.zh, u.en);
    loc(key+'_flavor', ...u.flavor.map(text => '#F '+text+'#!'));
    loc(tradition+'_name', ...u.tradition);
    loc(tradition+'_desc', ...u.custom);
    const name = "[GetMaA('"+key+"').GetName]";
    loc('culture_parameter_'+unlock, '解锁[men_at_arms|E]「'+name+'」', 'Unlocks '+name+' as [men_at_arms|E]');
    const lineage = 'culture_is_or_has_ancestor_trigger = { CULTURE = culture:'+culture+' }';
    traditions.push(`${tradition} = {
    category = regional
    layers = { 0 = martial 1 = ${u.pattern} 4 = ${u.emblem}.dds }
    is_shown = { ${lineage} }
    can_pick = { ${lineage} }
    parameters = { ${unlock} = yes }
    cost = {
        prestige = {
            value = tradition_base_cost
            multiply = tradition_replacement_cost_if_relevant
        }
    }
    ai_will_do = { value = 250 }
}`);
    const heavyBan = u.type === 'heavy_infantry' ?
      '\n        NOT = { culture = { has_cultural_parameter = strength_in_numbers_heavy_maa_ban } }' : '';
    const winter = u.winter ? '\n    winter_bonus = {\n'+bonuses(u.winter)+'\n    }' : '';
    troops.push(`${key} = {
    type = ${u.type}
    icon = ${icon}
    stack = 100
    can_recruit = {
        valid_for_maa_trigger = { PARAMETER = ${unlock} }${heavyBan}
    }
    access_through_subject = { always = no }
    allowed_in_hired_troops = no
${stats.map((k,i) => '    '+k+' = '+u.stats[i]).join('\n')}
    control_value = ${u.control}
    terrain_bonus = {
${bonuses(u.terrain)}
    }${winter}
    counters = { ${Object.entries(u.counters).map(([k,n]) => k+' = '+n).join(' ')} }
    buy_cost = { gold = ${u.cost} }
    low_maintenance_cost = { gold = ${u.upkeep} }
    high_maintenance_cost = { gold = ${(u.upkeep*2.5).toFixed(2)} }
    provision_cost = ${u.provisions}
    ${aiQuality(u,key,unlock)}
}`);
  }
  put(traditionFile, traditions.join('\n\n'));
  put(regimentFile, troops.join('\n\n'));
}

// Read the exported data, including the actual starting cultures and terrain.
// Verify all 64 culture / regiment pairs rather than counting definitions alone.
function verify(folder) {
  const read = f => fs.readFileSync(path.join(folder, f),'utf8').replace(/^\uFEFF/,'');
  function blocks(file) {
    const { ast, errors } = parseClausewitz(read(file));
    assert.equal(errors.length,0,file);
    return Object.fromEntries(ast.statements.filter(e => e.kind === 'assignment' && e.value.kind === 'block')
      .map(e => [e.key,e.value.statements]));
  }
  const field = (nodes, key) => {
    const hits = nodes.filter(x => x.kind === 'assignment' && x.key === key);
    assert.equal(hits.length,1,key);
    return hits[0].value;
  };
  const cultures = blocks('common/culture/cultures/tf_cultures.txt');
  const traditions = blocks(traditionFile), troops = blocks(regimentFile);
  assert.equal(Object.keys(troops).length,8);
  assert.equal(Object.keys(traditions).length,8);
  const terrain = read('common/province_terrain/00_province_terrain.txt');
  const tile = new Map([...terrain.matchAll(/^(\d+)\s*=\s*(\w+)/gm)].map(m => [+m[1],m[2]]));
  for (const {id,index} of require('./realms.json')) {
    const culture = field(cultures['tf_'+id],'traditions').statements;
    const local = culture.map(x => x.value?.value ?? x.value).filter(s => String(s).startsWith('tradition_tf_'));
    assert.deepEqual(local,['tradition_tf_'+id]);
    const params = field(traditions[local[0]],'parameters').statements;
    for (const test of ['is_shown','can_pick']) {
      const condition = field(traditions[local[0]],test).statements;
      const ancestry = field(condition,'culture_is_or_has_ancestor_trigger').statements;
      assert.equal(field(ancestry,'CULTURE').value,'culture:tf_'+id);
    }
    for (const k of Object.keys(units)) {
      const entry = troops['tf_maa_'+k];
      const gate = field(field(entry,'can_recruit').statements,'valid_for_maa_trigger').statements;
      const key = field(gate,'PARAMETER').value;
      assert.equal(key,'unlock_maa_tf_'+k);
      assert.equal(params.some(p => p.key === key && p.value.value === 'yes'),k === id);
    }
    const own = troops['tf_maa_'+id];
    const u = units[id];
    assert.equal(field(own,'type').value,u.type);
    const icon = field(own,'icon').value;
    assert.equal(icon,artKey(folder,id));
    if (icon !== u.icon) for (const file of artFiles(folder,icon)) {
      const buf = fs.readFileSync(file);
      assert(buf.length>128 && buf.toString('ascii',0,4)==='DDS ',file);
      assert(buf.readUInt32LE(12)>0 && buf.readUInt32LE(16)>0,file);
    }
    const quality = field(own,'ai_quality').statements;
    const initial = field(quality,'if').statements;
    const limit = field(initial,'limit').statements;
    const count = field(limit,'number_maa_regiments_of_type').statements;
    assert.equal(field(count,'target').value,'tf_maa_'+id);
    assert.equal(field(count,'value').value,'1');
    assert.equal(count.find(x => x.key==='value').operator,'<');
    assert.equal(field(field(limit,'culture').statements,'has_cultural_parameter').value,'unlock_maa_tf_'+id);
    const normal = +field(quality,'value').value;
    const first = +field(initial,'add').value;
    assert.equal(normal,cultureScore);
    assert.equal(first,firstRegimentScore(u));
    assert(first>0 && first<=260,id+' first-regiment bonus out of range');
    const pointsPerGold = (statScore(u)+normal+first)/u.cost;
    assert(pointsPerGold>=24 && pointsPerGold<=24.6,id+' AI budget out of range');
    if (u.type==='archers') {
      const homeBonus = field(initial,'if').statements;
      const place = field(field(homeBonus,'limit').statements,'capital_province').statements;
      const allowed = field(place,'OR').statements.map(x => x.value.value);
      assert.deepEqual(allowed,Object.keys(u.terrain).filter(t => u.terrain[t].damage>0));
      const extra = +field(homeBonus,'add').value;
      assert(extra>0 && extra<=5*u.cost && extra===u.firstHomeArcherScore);
    } else assert(!initial.some(x => x.key==='if'));
    assert.equal(+field(own,'stack').value,100);
    const gold = k => +field(field(own,k).statements,'gold').value;
    assert.equal(gold('buy_cost'),u.cost);
    assert.equal(gold('low_maintenance_cost'),u.upkeep);
    assert.equal(gold('high_maintenance_cost'),+(2.5*u.upkeep).toFixed(2));
    const actualBonuses = field(own,'terrain_bonus').statements;
    const supported = new Set();
    for (const terrain of actualBonuses) {
      for (const stat of terrain.value.statements) {
        const bonus = Number(stat.value.value);
        assert.equal(bonus,u.terrain[terrain.key][stat.key]);
        assert(bonus+u.stats[stats.indexOf(stat.key)] >= 0);
        if (bonus > 0) supported.add(terrain.key);
      }
    }
    const home = Array.from({length:64},(_,i) => tile.get(64*index+i+1));
    const advantages = home.filter(t => supported.has(t));
    assert(advantages.length >= 24,id+' needs appropriate terrain on its home coast');
  }
  for (const lang of ['english','simp_chinese']) {
    const text = read('localization/'+lang+'/tf_world_l_'+lang+'.yml');
    for (const id of Object.keys(units)) for (const key of [
      'tf_maa_'+id, 'tf_maa_'+id+'_flavor', 'tradition_tf_'+id+'_name', 'tradition_tf_'+id+'_desc',
      'culture_parameter_unlock_maa_tf_'+id,
    ]) assert(new RegExp('^\\s*'+key+':','m').test(text),lang+' '+key);
  }
  console.log('8 regional traditions, 64 culture/regiment pairs, AI preferences, art, terrain and both localizations verified.');
}

module.exports = generate;
module.exports.units = units;
module.exports.verify = verify;
if (require.main === module) verify(process.argv[2] || path.join(__dirname,'../work/user/mod/tidefall'));
