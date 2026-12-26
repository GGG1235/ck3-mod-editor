'use strict';

// A portable workshop occupies a real external camp slot. Each upgrade inherits
// the earlier character modifiers. Assets reference the installed tent renderer.
const tracks = {
  rope: ['mist','baggage_train',[
    ['断索缆棚','Cutcord Ropewalk','一把割缆刀挂在棚口。领路人得先学会舍船救人。','A line knife hangs at the entrance. Pilots learn when to cut a ship loose to save lives.',
      'character_travel_safety = 5','receives_more_escort_contracts = yes'],
    ['双辘护送车','Twin-Winch Escort Cart','两队人能把受伤的同伴连车拖过险坡。','Twin teams can haul a wounded companion and cart over steep ground.',
      'character_travel_speed_mult = 0.04','receives_more_escort_contracts = yes'],
    ['八港接力站','Relay of Eight Ports','沿途船夫认得断索结，肯替这支队伍备下过河的船。','Ferrymen reserve boats for anyone carrying the Cutcord knot.',
      'character_travel_safety = 5\nsupply_capacity_mult = 0.10','receives_more_escort_contracts = yes']]],
  herb: ['reed','barber',[
    ['照汀药帐','Zhaoting Dispensary','药签一半交给病家，一半留在帐里。再相逢就能查到上次的方子。','Each family keeps half a tag. The matching half stays with the travelling healer.',
      'learning = 1','camp_improved_court_physician_aptitude = yes'],
    ['渡口病舍','Ferry Ward','拆下车板便能搭出三张病床。','Unstrap the sides of a cart and three sickbeds are ready.',
      'health = 0.15','camp_improved_court_physician_aptitude = yes'],
    ['百草行院','Travelling Infirmary','学徒沿河换药材，走完一程就抄好一本药书。','Apprentices trade herbs along the river and complete a medical notebook on every journey.',
      'monthly_learning_lifestyle_xp_gain_mult = 0.10\nstress_gain_mult = -0.05','camp_improved_court_physician_aptitude = yes']]],
  chart: ['dusk','supply_tent',[
    ['听潮图桌','Sounding Table','压平浸湿的纸，给新露出的浅滩补一条线。','Smooth the damp paper and mark the newly exposed sandbars.',
      'provisions_capacity_mult = 0.10','camp_better_scout_for_talent = yes'],
    ['往来文牒车','Wagon of Passes','每座关卡的印样都单独存放，免得一场雨毁去所有凭据。','Seals from different gates travel separately so one downpour cannot erase every pass.',
      'diplomacy = 1','camp_better_scout_for_talent = yes'],
    ['随行海图库','Atlas Caravan','行商以过境费换取抄图许可，钱用来供养下一代测绘师。','Merchants pay to copy charts, funding the next generation of surveyors.',
      'monthly_income_mult = 0.05\ncharacter_travel_speed_mult = 0.05','camp_better_scout_for_talent = yes']]]
};
const stories = [
  ['rope','潮沟里的旧桩','Pilings in the Mist','海雾吞了浮标。渔夫说，旧码头还剩十七根桩。一根桩若数了两次，船就会撞进堤里。','Fog swallows the buoys. Seventeen pilings mark the old quay. Count one twice and a boat will strike the wall.',
    '沿旧桩拉一根摸得到的引航绳。','String a handline between the pilings.','martial'],
  ['herb','烧过的药坡','The Burn Scar','去年被火烧过的山坡上冒出一层细绿。炭工说老医师走那天，只托他看住这片土。','A haze of green covers the burnt hillside. When the old healer left she asked the charcoal burner to watch this patch of earth.',
    '查过药签，再把幼苗分给山里的村子。','Check the tags and distribute the seedlings.','learning'],
  ['rope','冻井交班','Changing the Watch','井口的绞车冻住了。守夜人听见井底有人敲了三下，隔了一会儿又敲了三下。','The winch has frozen solid. Three knocks sound from the shaft, then three more.',
    '用车上的双股索把整班人吊上来。','Raise the shift on our spare cables.','martial'],
  ['chart','两道水线','Twin Watermarks','粮船要过闸，村长和守闸人却各有一张不同的水位图。两人都肯把图给你看，却不肯给彼此看。','The lock keeper and the village elder have different charts. They will show them to us, but not to one another.',
    '叠合两张图，标出闸门两边的落差。','Overlay the charts and measure the drop.','stewardship'],
  ['herb','芦洲的空床','Beds on the Reedbank','病舍只剩一张床。船医把病人送上岸，又悄悄把自己名字从候诊册里划了去。','One bed remains. The ship’s surgeon helps a patient ashore, then quietly strikes her own name off the list.',
    '把药帐搬下车，今晚谁也不必睡船底。','Unpack the ward. Nobody sleeps in the hold tonight.','learning'],
  ['chart','反写的航标','A Pilot’s Mirror','镜匠把一条海路刻在镜背。面对光亮，镜上的礁石全都落到了海湾另一侧。','A mirror maker etched a passage on the silver backing. Held to the light, every reef appears on the wrong side of the bay.',
    '摊开旧图，反拓出真正的航路。','Make a reverse rubbing against our old chart.','intrigue'],
  ['herb','盐井的掌纹','Salt in the Creases','挑盐的人把手藏在袖子里，轮到按指印领钱才伸出来。管账人认不得这双裂开的手。','A porter keeps both hands in his sleeves until the pay clerk asks for a thumbprint. Salt has split the skin beyond recognition.',
    '给盐工包扎，请药师代为见证。','Dress the wounds and have our healer attest to his identity.','diplomacy'],
  ['rope','崖下夜渡','Crossing Below the Cliff','旧吊桥断了一半。峡谷对岸的灯晃了两下，像在学我们船头的信号。','Half the footbridge is gone. A lantern across the gorge flashes twice, answering the signal at our prow.',
    '放出结绳，照旧信号把对岸的人接回来。','Send a knotted line across and bring them home.','martial']
];
module.exports=({put,loc,realms})=>{
  const buildings=[], events=['namespace = tf_road'], dispatch=[], eligible=[];
  const ids=Object.keys(tracks);
  for(const [track,[icon,sprite,levels]] of Object.entries(tracks))levels.forEach(([zh,en,desc,text,stats,flags],i)=>{
    const key='tf_'+track+'_0'+(i+1), base=levels[0];
    const places=realms.filter((_,n)=>stories[n][0]===track);
    loc(key+'_domicile_building',zh,en);
    loc(key+'_domicile_building_desc',desc+'\n\n可在'+places.map(x=>x.zh).join('、')+'的行簿事件中使用「'+base[0]+'」专长。',
      text+'\n\nUnlocks the '+base[1]+' choice at '+places.map(x=>x.en).join(', ')+'.');
    const sound=sprite==='barber'?'barber_tent':sprite;
    buildings.push(`${key} = {
  allowed_domicile_types = { camp }
  slot_type = external
  ${i?'previous_building = tf_'+track+'_0'+i:''}
  construction_time = ${[60,120,180][i]}
  cost = { gold = ${[28,55,95][i]} }
  refund = { gold = ${[6,15,28][i]} }
  character_modifier = { ${stats} }
  parameters = { ${flags} }
  ai_value = { value = ${i?6:12} }
  asset = {
    icon = "gfx/interface/icons/traits/tf_mark_${icon}.dds"
    texture = "gfx/interface/window_domiciles/laamp_building_${sprite}.dds"
    intersectionmask_texture = "gfx/interface/window_domiciles/laamp_building_${sprite}_mask.png"
    soundeffect = "event:/DLC/EP3/SFX/UI/camp_buildings/ep3_ui_domicile_buildings_${sound}"
  }
}`);
  });
  put('common/domiciles/buildings/tf_camp.txt',buildings.join('\n\n'));
  const key='tf_keep_log_decision';
  loc(key,'续写八岸行簿','Add to the Coastal Journal');
  loc(key+'_desc','带着营地走访八国，每地可记一桩委托。缆棚、药帐和图桌能打开不同的解法。记满四地可得120威望，走完八岸再得100金和五年的引路灯笼。','Take your camp across the eight realms. Each has one commission with an extra solution for the right workshop. Earn 120 prestige for four and 100 gold plus five years of Pilot Lanterns for all eight.');
  loc(key+'_tooltip','记录营地所在地的委托，每地限一次。','Take the local commission once per coast.');
  loc(key+'_confirm','围着营火听听消息','Hear the news by the fire');
  loc('tf_log_here','营地停在尚未记入行簿的一岸','The camp is on a coast missing from the journal');
  loc('tf_log_four','已记四岸。四地的船夫开始传唱你的故事。','Four shores recorded. Ferrymen sing of your travels.');
  loc('tf_log_eight','八岸成卷。八家合资买下了行簿的第一份抄本。','All eight shores. The eight houses buy the first copy of the journal.');
  const player='is_ai = no is_alive = yes is_landless_adventurer = yes';
  for(const [i,r] of realms.entries()){
    const [track,zh,en,story,translation,extra,option,focus]=stories[i];
    const id='tf_road.'+(i+1), flag='tf_logged_'+r.id;
    const at='AND = { domicile = { domicile_location = { geographical_region = tf_coast_'+r.id+' } } NOT = { has_character_flag = '+flag+' } }';
    eligible.push(at);
    dispatch.push((i?'else_if':'if')+' = { limit = { '+at+' } trigger_event = '+id+' }');
    const base=tracks[track][2][0];
    loc(id+'.t',r.zh+' · '+zh,r.en+' · '+en);
    loc(id+'.desc',story+'\n\n八岸行簿　已记 [ROOT.Char.MakeScope.Var(\'tf_log_count\').GetValue|0] / 8',translation+'\n\nCoasts recorded   [ROOT.Char.MakeScope.Var(\'tf_log_count\').GetValue|0] / 8');
    loc(id+'.a','请当地人领路，替他们捎一袋口粮。','Share a sack of provisions in return for local guidance.');
    loc(id+'.b','把消息送给行商，收一笔跑腿钱。','Carry the news to the merchants for a fee.');
    loc(id+'.c','【'+base[0]+'】'+extra,'#EMP '+base[1]+'#! · '+option);
    events.push(`${id} = {
  type = character_event
  title = ${id}.t
  desc = ${id}.desc
  theme = realm
  override_background = { reference = tf_${['storm','hall','bell'][ids.indexOf(track)]} }
  left_portrait = { character = root animation = storyteller }
  trigger = { ${player} ${at} }
  immediate = {
    add_character_flag = ${flag}
    add_character_flag = { flag = tf_rp_coast days = 45 }
    if = { limit = { NOT = { has_variable = tf_log_count } } set_variable = { name = tf_log_count value = 0 } }
  }
  option = {
    name = ${id}.a
    domicile = { change_provisions = -30 }
    add_prestige = 45
    add_${focus}_lifestyle_xp = 50
  }
  option = { name = ${id}.b add_gold = 12 add_stress = 6 }
  option = {
    name = ${id}.c
    trigger = { domicile = { has_domicile_building_or_higher = tf_${track}_01 } }
    add_${focus}_lifestyle_xp = 95
    add_prestige = 35
    domicile = { change_provisions = 85 }
  }
  after = {
    change_variable = { name = tf_log_count add = 1 }
    if = { limit = { var:tf_log_count = 4 } send_interface_toast = { title = tf_log_four add_prestige = 120 } }
    else_if = { limit = { var:tf_log_count = 8 }
      send_interface_toast = {
        title = tf_log_eight
        add_gold = 100
        add_character_modifier = { modifier = tf_sea_camp_beacons_modifier years = 5 }
      }
    }
  }
}`);
  }
  put('events/tf_road.txt',events.join('\n\n'));
  put('common/decisions/tf_road.txt',`${key} = {
  picture = { reference = "gfx/interface/illustrations/decisions/decision_tale.dds" }
  decision_group_type = adventurer_minor
  sort_order = 175
  ai_check_interval = 0
  desc = ${key}_desc
  selection_tooltip = ${key}_tooltip
  confirm_text = ${key}_confirm
  is_shown = { ${player} }
  is_valid = {
    is_available_adult = yes
    custom_description = { text = tf_log_here subject = root OR = { ${eligible.join('\n')} } }
  }
  effect = {
    custom_tooltip = ${key}_tooltip
    hidden_effect = {
      ${dispatch.join('\n')}
    }
  }
  ai_will_do = { base = 0 }
}`);
};
