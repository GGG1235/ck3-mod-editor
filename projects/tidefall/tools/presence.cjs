'use strict';
// CK3 appends the character's name. Keep each fragment short, plain and in
// the same grammatical form as the installed game's rich_presence_default.
const assert = require('node:assert/strict');
const file='common/customizable_localization/00_rich_presence_flavor_status.txt';
const page=(...values)=>'has_variable = tf_sea_page OR = { '+values.map(v=>'var:tf_sea_page = '+v).join(' ')+' }';
const idle='OR = { NOT = { has_variable = tf_sea_page } AND = { has_variable = tf_sea_page var:tf_sea_page = 0 } }';
const camp='is_landless_adventurer = yes';
const landed='is_landed = yes is_landless_adventurer = no';
const finished=['league','command','channel','patchwork'];
const bells=[
  ['灯钟','Light','巡查沿岸灯火','Inspecting beacons'],
  ['粮钟','Grain','清点过冬粮仓','Counting winter stores'],
  ['狱钟','Gaol','重审港口旧案','Hearing port appeals'],
  ['债钟','Debt','核对各港欠契','Checking port debts'],
  ['疫钟','Fever','为病船寻医','Finding healers'],
  ['兵钟','Muster','召集沿岸守军','Mustering coast guards'],
  ['潮钟','Tide','追查潮线去向','Tracing the tide']
];
const local=[
  ['翻阅雾港航记','Reading a ship log','循绳引船入港','Guiding ships home','巡看八港领航所','Visiting the pilots'],
  ['辨认赤杉火痕','Reading fire scars','替山民分柴','Sharing winter fuel','查验百梁公仓','Inspecting timber'],
  ['追查寒炉矿契','Tracing a mine deed','在井口听锤','Hearing mine signals','检阅千砧军械院','Inspecting the arsenal'],
  ['查验两岸水尺','Reading flood marks','丈量分水田亩','Sharing canal water','巡视金穗分水院','Inspecting sluices'],
  ['辨认疫船旧旗','Tracing a plague flag','在苇汀辨草尝药','Gathering herbs','巡诊千签医馆','Making hospital rounds'],
  ['核对镜潮赎单','Tracing a ransom','调解两家婚约','Mediating a betrothal','探访镜潮百釉院','Visiting the kilns'],
  ['核对白阶盐账','Auditing salt ledgers','复核秤盘证词','Weighing testimony','查验白阶双账院','Inspecting the scales'],
  ['追查崖下灯火','Tracing cliff lights','辨认山道烽火','Reading signal fires','巡视暮崖连烽台','Inspecting signal towers']
];
const charters=[
  ['八港议约','Harbour Charter'],['七钟敕令','Bell Edict'],
  ['让潮之誓','Open Channel'],['七钟分治','Seven Port Laws']
];
function rules(realms){
  const rows=[];
  function add(id,zh,en,condition,group){
    const key='tf_rp_'+id;
    assert(!rows.some(r=>r.key===key),key);
    rows.push({id,key,group,condition,zh:'潮痕纪 · '+zh+'，',en:'Tidefall · '+en+' as'});
  }
  const urgent=[
    ['brief','游玩中','Playing','has_character_flag = tf_rp_brief'],
    ['prison','身陷囹圄','In captivity','is_imprisoned = yes'],
    ['inherited','接过先人的潮簿','Inheriting the ledger','has_character_flag = tf_sea_inherited'],
    ['holy_war','投身大圣战','Fighting a Great Holy War','is_in_ongoing_great_holy_war = yes'],
    ['revolt','举旗反抗领主','Defying a liege','is_at_war_with_liege = yes'],
    ['civil','卷入内战','In a civil war','is_in_civil_war = yes'],
    ['defense','保卫领地','Defending the realm','is_at_war_as_defender = yes'],
    ['offense','挥师出征','On campaign','is_at_war_as_attacker = yes'],
    ['war','卷入战事','At war','is_at_war = yes'],
    ['raid','率军劫掠','Leading a raid','commanding_army ?= { is_army_in_raid = yes }'],
    ['pilgrim','踏上朝圣路','On pilgrimage','involved_activity ?= { has_activity_type = activity_pilgrimage }'],
    ['tour','巡访封臣','Touring the realm','involved_activity ?= { root = activity_host has_activity_type = activity_tour }'],
    ['court','主持宫廷听讼','Holding court','has_character_flag = holding_court_character_flag'],
    ['host','主持盛会','Hosting an activity','involved_activity ?= { root = activity_host }'],
    ['guest','赴约与会','Attending an activity','exists = involved_activity'],
    ['move','带着营地上路','On the road','is_travelling = yes '+camp],
    ['travel','云游八岸','Travelling the shores','is_travelling = yes']
  ];
  for(const row of urgent)add(...row,'局势与活动');
  // The modifiers last five years. A short display window avoids eclipsing the
  // seven bells between letters. An open ledger page takes precedence.
  const recent='has_character_flag = tf_rp_rites NOT = { has_character_flag = tf_sea_reading } ';
  for(const [id,zh,en] of [['tide','守潮礼','Tide Vigil'],['forge','砧誓礼','Anvil Oath'],['lights','分灯礼','Shared Flame']])
    add('vow_'+id,'在'+zh+'下立誓','Taking the '+en+' vow',recent+'has_character_modifier = tf_concord_vow faith = faith:tf_'+id,'三礼之争');
  add('bridge','在两岸传灯','Sharing the flame',recent+'has_character_modifier = tf_concord_bridge','三礼之争');
  add('mediate','调停三礼之争','Mediating three rites',recent+'has_character_modifier = tf_concord_guest','三礼之争');
  for(const r of realms){
    const [, ,zh,en]=local[r.index];
    add('rite_'+r.id,zh,en,recent+'has_character_modifier = tf_concord_'+r.id,'三礼之争');
  }
  add('rite_reply','听取三礼回报','Hearing rite reports',recent,'三礼之争');
  const logging=camp+' has_variable = tf_log_count OR = { AND = { has_character_flag = tf_rp_coast NOT = { has_character_flag = tf_sea_reading } } '+idle+' } ';
  for(let n=8;n>0;n--)add('log_'+n,n===8?'写完八岸行簿':'行簿已记 '+n+'/8 岸',n===8?'All shores charted':n+'/8 shores charted',logging+'var:tf_log_count = '+n,'无地行簿');
  for(const r of realms){
    const i=r.index,[zh,en]=local[i];
    add('origin_'+r.id,zh,en,page(10+i,30+i*2,31+i*2),'八国旧案');
  }
  add('camp_job','接下营火委托','Taking a camp job',page(18),'八国旧案');
  add('door','叩响岸上旧门','At the last door',page(19),'八国旧案');
  add('frames','探查铸钟城空架','Searching empty belfries',page(200),'七钟主线');
  bells.forEach(([zh,en,after,afterEn],i)=>{
    const base=210+i*10;
    add('bell_'+(i+1),'追寻'+zh+' '+(i+1)+'/7','Seeking the '+en+' Bell',page(base),'七钟主线');
    add('reply_'+(i+1),zh+'回音 · '+after,afterEn,page(base+1,base+2,base+3),'七钟主线');
  });
  add('assembly','商议沿岸新约','Drafting the compact',page(280),'七钟主线');
  add('seal','等待誓约落印','Awaiting the seal',page(301,302,303,304),'七钟主线');
  charters.forEach(([zh,en],i)=>add('charter_'+(i+1),'试行'+zh,'Testing the '+en,page(311+i),'七钟主线'));
  add('pause','暂时合上潮簿','Resting the ledger','has_character_flag = tf_sea_paused','七钟主线');
  add('cutcord','率断索团护航','Escorting a convoy',camp+' has_title = title:d_tf_cutcord','营地与故乡');
  add('lantern','随照汀营行医','Tending the sick',camp+' has_title = title:d_tf_lantern','营地与故乡');
  for(const r of realms)add('camp_'+r.id,'在'+r.zh+'扎营','Camping in '+r.en,camp+' domicile ?= { domicile_location ?= { geographical_region = tf_coast_'+r.id+' } }','营地与故乡');
  add('camp','在海岸扎营','Making camp',camp,'营地与故乡');
  charters.forEach(([zh,en],i)=>add('oath_'+(i+1),'守护'+zh,'Keeping the '+en,landed+' has_character_modifier = tf_sea_'+finished[i]+'_modifier','营地与故乡'));
  for(const r of realms){
    const [, , , ,zh,en]=local[r.index];
    add('site_'+r.id,zh,en,landed+' capital_province ?= { has_building_or_higher = tf_landmark_'+r.id+'_03 }','王都地标');
  }
  for(const r of realms)add('ruler_'+r.id,'执掌'+r.zh+'王国','Ruling '+r.en,landed+' primary_title ?= title:'+r.kingdom,'王国与文化');
  for(const r of realms)add('folk_'+r.id,'治理'+r.zh+'人的领地','Leading the '+r.en+' folk',landed+' culture = culture:tf_'+r.id,'王国与文化');
  add('realm','治理沿岸领地','Governing the coast','is_landed = yes','通用');
  add('default','游历沉钟之海','Exploring Tidefall',null,'通用');
  return rows;
}
function generate({put,loc,realms}){
  const rows=rules(realms);
  const blocks=rows.map(r=>{
    loc(r.key,r.zh,r.en);
    const test=r.condition?'trigger = { '+r.condition+' }':'fallback = yes';
    return '  text = {\n    '+test+'\n    localization_key = '+r.key+'\n  }';
  });
  put(file,'rich_presence_flavor_status = {\n  type = character\n\n'+blocks.join('\n\n')+'\n}');
  const k='tf_presence_preview_decision';
  const zh="[ROOT.Char.Custom('rich_presence_flavor_status')][ROOT.Char.GetFullName]";
  const en="[ROOT.Char.Custom('rich_presence_flavor_status')] [ROOT.Char.GetFullName]";
  loc(k,'预览好友状态','Preview Rich Presence');
  loc(k+'_desc','当前角色的状态预览\n\n'+zh+'\n\n可以切换详细或简略显示。只有在游戏设置中启用“丰富信息”后，平台才能显示状态。','Current character preview\n\n'+en+'\n\nChoose a detailed or brief status. Enable Rich Presence in the game settings to share it.');
  loc(k+'_tooltip','查看《潮痕纪》的 Steam 状态，或切换显示方式。','Preview your Tidefall status or change how much it shows.');
  loc(k+'_confirm','查看显示方式','View display options');
  put('common/decisions/tf_presence.txt',k+' = {\n'+
    '  picture = { reference = "gfx/interface/illustrations/decisions/decision_tale.dds" }\n'+
    '  decision_group_type = decisions\n  sort_order = 10\n  ai_check_interval = 0\n'+
    '  desc = '+k+'_desc\n  selection_tooltip = '+k+'_tooltip\n  confirm_text = '+k+'_confirm\n'+
    '  is_shown = { is_ai = no is_alive = yes OR = { is_landed = yes is_landless_adventurer = yes } }\n'+
    '  effect = { trigger_event = { id = tf_presence.1 } }\n  ai_will_do = { base = 0 }\n}');
  loc('tf_presence.1.t','好友眼中的沉钟之海','Tidefall in the Friends List');
  loc('tf_presence.1.desc','当前预览\n\n'+zh+'\n\n详细模式会显示战事、旅程和剧情进度。简略模式只保留剧本和角色名。选择仅对当前角色生效。要停止分享，请在设置中关闭“丰富信息”。',
      'Current preview\n\n'+en+'\n\nDetailed mode includes wars, journeys and story progress. Brief mode shows the mod and character name. This choice applies to this character only. To stop sharing, turn off Rich Presence in Settings.');
  loc('tf_presence.1.brief','改用简略模式，隐藏进度。','Use brief mode and hide progress.');
  loc('tf_presence.1.full','改用详细模式，显示旅程。','Use detailed mode and show progress.');
  loc('tf_presence.1.close','保持原样。','Keep this setting.');
  put('events/tf_presence.txt',[
    'namespace = tf_presence','','tf_presence.1 = {','  type = character_event',
    '  title = tf_presence.1.t','  desc = tf_presence.1.desc','  theme = realm',
    '  override_background = { reference = tf_bell }',
    '  trigger = { is_ai = no is_alive = yes }',
    '  option = { name = tf_presence.1.brief trigger = { NOT = { has_character_flag = tf_rp_brief } } hidden_effect = { add_character_flag = tf_rp_brief } }',
    '  option = { name = tf_presence.1.full trigger = { has_character_flag = tf_rp_brief } hidden_effect = { remove_character_flag = tf_rp_brief } }',
    '  option = { name = tf_presence.1.close }','}'
  ].join('\n'));
}
module.exports=generate;
module.exports.file=file;
module.exports.rules=rules;
