'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
module.exports=({put,loc,game,realms})=>{
  // Vanilla script libraries resolve keys at initialization, before their triggers run.
  // Register inert upper-tier handles for these external lookups only. No original
  // hierarchy, historical data, baronies, provinces or characters are imported.
  const names=new Set(),dir=path.join(game,'common','landed_titles');
  for (const file of fs.readdirSync(dir).filter(f=>f.endsWith('.txt'))){
    const data=fs.readFileSync(path.join(dir,file),'utf8');
    for(const match of data.matchAll(/^\s*([hekd]_[\w&-]+)\s*=\s*\{/gm))names.add(match[1]);
  }
  const defs=[...names].sort().map(key=>`${key} = {
\tlandless = yes
\tcapital = c_tf_mist_1_1
\tcolor = { 81 85 89 }
\tcan_create = { always = no }
\tcan_create_on_partition = { always = no }
\tno_automatic_claims = yes
\tai_primary_priority = { add = -1000 }
}`);
  put('common/landed_titles/tf_external_hooks.txt',defs.join('\n'));
  // The original title-specific styles refer to counties on the historical map.
  const styles=[];
  // For ordinary rulers, vassals and title labels the game still needs fallback
  // ranks after the historical title-holder database is replaced.
  for(const [tier,zh,en,male,female,man,woman] of [
    ['barony','男爵领','Barony','男爵','女男爵','Baron','Baroness'],
    ['county','伯爵领','County','伯爵','女伯爵','Count','Countess'],
    ['duchy','公国','Duchy','公爵','女公爵','Duke','Duchess'],
    ['kingdom','王国','Kingdom','国王','女王','King','Queen'],
    ['empire','帝国','Empire','皇帝','女皇','Emperor','Empress'],
    ['hegemony','共主国','Hegemony','共主','共主','High Sovereign','High Sovereign']
  ]){
    const key='tf_rank_'+tier;
    loc(key,zh,en);
    styles.push(key+' = { type = title tier = '+tier+' priority = 2 flavourization_rules = { top_liege = no } }');
    for (const [gender,local,english] of [['male',male,man],['female',female,woman]]){
      loc(key+'_'+gender,local,english);
      styles.push(key+'_'+gender+' = { type = character gender = '+gender+' special = holder tier = '+tier+' priority = 2 flavourization_rules = { top_liege = no } }');
    }
  }
  const honorifics=[['执帆王','Sailwarden'],['护林王','Warden of the Pines'],['炉山王','Crown of the Forge'],['堰主','Warden of the Gates'],
    ['守苇王','Keeper of the Reeds'],['明镜王','Mirror Sovereign'],['盐契王','Keeper of the Salt Pact'],['引灯王','Beacon Sovereign']];
  for(const r of realms)for(const gender of ['male','female']){
    const key='tf_style_'+r.id+'_'+gender;
    loc(key,...honorifics[r.index]);
    styles.push(key+' = { type = character gender = '+gender+' special = holder tier = kingdom priority = 310 titles = { '+r.kingdom+' } flavourization_rules = { top_liege = no spouse_takes_title = no } }');
  }
  put('common/flavorization/00_title_holders.txt',styles.join('\n'));
  // CK3 uses this key even if no Silk Road exists.
  const tiers=Array.from({length:5},(_,n)=>`\ttier_${n+1} = {
\t\tprovince_modifier = { travel_danger = -${2*(n+1)} monthly_commerce_tax = ${(.07*(n+1)).toFixed(2)} }
\t\ttravel_modifier = { travel_speed_mult = ${(.04*(n+1)).toFixed(2)} }
\t\ttrade_route_modifier = { trade_route_length_mult = ${(.03*(n+1)).toFixed(2)} }
\t}`);
  put('common/roads/road_modifiers/00_road_modifiers.txt','road_modifiers_default = {\n'+tiers.join('\n')+'\n}');
  const r=realms[0];
  put('common/bookmarks/challenge_characters/tf_challenge.txt',`tf_challenge_mist = {
\tstart_date = 1066.9.15
\tcharacter = {
\t\tname = "tf_bm_mist"
\t\tdynasty = 9610000
\t\tdynasty_splendor_level = 2
\t\ttype = female
\t\tbirth = 1034.3.12
\t\ttitle = ${r.kingdom}
\t\tgovernment = feudal_government
\t\tculture = ${r.culture}
\t\treligion = tf_tide
\t\thistory_id = ${r.ruler}
\t\tdifficulty = "BOOKMARK_CHARACTER_DIFFICULTY_MEDIUM"
\t\tanimation = personality_honorable
\t}
}`);
  // Build new travel destinations in place of the hard-coded Old World battlefield coordinates.
  const poi={poi_capitals:[0,'add_prestige = 45'],poi_battles_historical:[8,'add_martial_lifestyle_xp = 70'],
    poi_natural_feature:[19,'add_learning_lifestyle_xp = 60'],poi_special_buildings_religious:[2,'add_piety = 40'],
    poi_special_buildings_economic:[5,'add_stewardship_lifestyle_xp = 65'],poi_grand_city:[1,'add_diplomacy_lifestyle_xp = 65']};
  const extra=['poi_special_buildings_diplomatic','poi_special_buildings_wonder','poi_special_buildings_martial',
    'poi_special_buildings_learning','poi_legend_capitals','poi_standalone_holy_site','poi_mausoleum_at_halicarnassus',
    'poi_lighthouse_of_alexandria','poi_special_buildings_stress_relief','poi_silk_road_node','poi_mandala_capital','poi_grand_cathedral'];
  const dest=Object.entries(poi).map(([key,[offset,bonus]])=>`${key} = {
\tbuild_province_list = {
${realms.map(r=>`\t\tprovince:${64*r.index+1+offset} = { add_to_list = provinces }`).join('\n')}
\t}
\ton_visit = { ${bonus} visiting_poi_effect = yes }
}`);
  // Combat events register actual battle sites. Keep the eight fixed sites separate.
  dest.push(`poi_battles = {
    build_province_list = {
      every_in_global_list = {
        variable = battle_poi_list
        limit = {
          has_variable = battle_poi_winner
          has_variable = battle_poi_loser
          has_variable = battle_poi_date_day
          has_variable = battle_poi_date_month
          has_variable = battle_poi_date_year
          NOT = { has_travel_point_of_interest = poi_battles_historical }
        }
        add_to_list = provinces
      }
    }
    on_visit = { add_martial_lifestyle_xp = 70 visiting_poi_effect = yes }
  }`);
  for(const key of extra)dest.push(key+' = { on_visit = { add_prestige = 20 visiting_poi_effect = yes } }');
  put('common/travel/point_of_interest_types/travel_point_of_interest_types.txt',dest.join('\n'));
};

// All entries in this one game file belong to the old world bounty map.
// Do not replace mixed modifier files containing dynamic merchant recipes.
module.exports.bounties=({put,loc,game,realms},provinces,trade)=>{
  const file='common/modifiers/12_gdp_regions_modifiers.txt';
  const source=fs.readFileSync(path.join(game,file),'utf8').replace(/^\uFEFF/,'');
  const map=fs.readFileSync(path.join(game,'map_data/geographical_regions/11_bounty_regions.txt'),'utf8');
  const entries=new Set([...source.matchAll(/^(\w+)\s*=\s*\{/gm)].map(m=>m[1]));
  assert.equal(entries.size,22,'CK3 regional modifier table changed');
  assert.deepEqual(entries,new Set([...map.matchAll(/(?:county|province)_modifier\s*=\s*(\w+)/g)].map(m=>m[1])));
  const coasts={
    mist:['fish','雾港连网渔场','The Linked Nets of Havenport',
      '渔船用长绳串起浮标。雾散之前，第一网鱼已顺着缆绳送进市集。','Fishers link their floats with a single rope and haul the first catch to market before the mist lifts.'],
    pine:['wood','赤杉轮伐林','Emberkeep Coppices',
      '每片杉林的休伐年限都刻在山口的旧斧柄上。','Axe handles at each pass record how long each grove must rest before the next cut.'],
    frost:['iron','寒炉雪沟铁脉','Coldforge Snow Veins',
      '雪融时，矿工顺着沟底的赤砂往山里追索矿脉。','In the thaw, miners follow red grit upstream to the seams of iron.'],
    dawn:['grain','共尺灌田','Fields of the Common Gauge',
      '水吏沿渠核对铜尺的刻痕，让最远一垄麦子也能喝到水。','Keepers match the marks on their gauges until water reaches the furthest row of wheat.'],
    reed:['medicaments','回汀浮药圃','Reedhaven Floating Gardens',
      '药农把药根栽在芦排上，随水位升降，避开汛期的淤泥。','Healers plant roots on reed rafts that rise above the silt of the flood.'],
    glass:['dyes','镜潮趁火染坊','Mirrortide Dye Vats',
      '窑工把余火引到染缸下，趁夜还能再染一批绸。','Potters channel the last heat of the kiln beneath the dye vats for one more batch of silk.'],
    salt:['salt','白阶层卤池','Whitesteps Salt Pans',
      '卤水一级级流下白石台阶，最下层留给挑水人收盐。','Brine runs down the white steps. The water carriers have the right to harvest the lowest pans.'],
    dusk:['wool','暮崖灯下牧场','Beacon Pastures',
      '羊群循着朝山的灯火返圈，剪下的羊毛就晾在灯楼背风处。','Flocks follow the inland lights home. Their fleeces dry on the sheltered side of the beacon towers.']
  };
  const goods=new Map([...trade.matchAll(/trade_good_(\w+) = \{ counties = \{ ([^}]+) \}/g)]
    .map(m=>[m[1],new Set(m[2].trim().split(/\s+/))]));
  const sites=[...provinces.matchAll(/^\d+ = \{ # b_tf_(\w+)_(\d+)_(\d+)_1\s+[^}]*?district = \{ type = (\w+)/gm)];
  assert.equal(sites.length,128,'Missing county capital district');
  const regions=[],mods=[];
  for(const {id} of realms){
    const [good,zh,en,desc,flavor]=coasts[id];
    const district=({wood:'forestry',iron:'mine'}[good]||good)+'_district';
    // At most one established producer per duchy. A landlocked county that
    // grows grain instead of fishing must not get the coastal bonus.
    const counties=new Map();
    for(const [,realm,d,c,industry] of sites){
      const county='c_tf_'+id+'_'+d+'_'+c;
      if(realm===id && industry===district && goods.get(good).has(county) && !counties.has(d))counties.set(d,county);
    }
    assert.equal(counties.size,id==='mist'?3:4,'Unexpected producing counties for '+id);
    const region='tf_bounty_'+id,modifier=region+'_modifier';
    loc(region,zh,en);
    loc(modifier,zh,en);
    loc(modifier+'_desc',desc,flavor);
    mods.push(modifier+' = { icon = trade_goods_positive trade_good_'+good+'_production_mult = 0.10 }');
    regions.push(region+' = { counties = { '+[...counties.values()].join(' ')+' } county_modifier = '+modifier+' }');
  }
  put(file,mods.join('\n'));
  put('map_data/geographical_regions/tf_bounties.txt',regions.join('\n'));
};
