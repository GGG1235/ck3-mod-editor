'use strict';

const assert = require('node:assert/strict');
const { genes } = require('./peoplePortraits.cjs');

// Both companies have an independent, titular duchy. The county is only the point
// where the camp starts. It is never granted to the company or placed under it.
const companies = [
  {
    key: 'cutcord', id: 9518001, dynasty: 9618001, home: 'mist', purpose: 'mercenaries',
    name: ['雁铎','Yandor'], house: ['断索','Cutcord'], title: ['断索护航团','Cutcord Escort'],
    motto: ['留一把刀，割自己的缆','Keep one blade to cut our own line'],
    portrait: 'mist', age: 33, sex: 'male', stats: [8,11,5,4,6,12],
    traits: ['education_martial_3','brave','generous','stubborn','logistician','lifestyle_traveler'],
    ground: '29 61 76', field: '186 88 47', motif: 'anchor', sign: 'sword_simple',
    heading: ['雾港 · 护航人','Havenport • Escort captain'],
    account: [
      '风浪里，雁铎割断自家货船的缆绳，给难民的渡船让出泊位。白阶商会要他赔一整船盐。他把债单缝进营旗，每护送一队人平安过境，便剪下一截。',
      'Yandor cut his own ship loose to give a refugee ferry the last berth. The merchants of Whitesteps want a cargo of salt in payment. He stitched the bill into his banner. Each time he brings a caravan home, he cuts off a strip.',
    ],
    scene: 'storm', opening: ['第一截债单','The First Strip'],
    note: [
      '天亮前，雇主把两袋银币搁在绳盘上。他只买了十个护送名额。\\n\\n我数过了，渡口有十一个人。最后一个是个跛脚的老船工，腰上挂着我丢在风暴里的割缆刀。他等我开价。',
      'Our patron laid two bags of silver on a coil of rope. He paid for ten places.\\n\\nI count eleven people at the ferry. Last in line is a limping boatman. At his belt hangs the knife I lost in the storm. He is waiting for my price.',
    ],
    choices: [
      ['他付过船钱了。我认得那把刀。','That knife is fare enough. He comes with us.','add_prestige = 45'],
      ['请他领路，省下雇向导的钱。','Hire him as our guide and save the fee.','add_gold = 12'],
    ],
  },
  {
    key: 'lantern', id: 9518002, dynasty: 9618002, home: 'reed', purpose: 'scholars',
    name: ['霁宁','Jining'], house: ['照汀','Zhaoting'], title: ['照汀行医营','Lantern Infirmary'],
    motto: ['只问哪里疼','Ask only where it hurts'],
    portrait: 'dawn', age: 29, sex: 'female', stats: [7,3,7,6,12,6],
    traits: ['education_learning_3','compassionate','diligent','calm','lifestyle_physician'],
    ground: '19 69 68', field: '59 124 91', motif: 'lotus_flower', sign: 'bell',
    heading: ['回汀 · 行医人','Reedhaven • Travelling physician'],
    account: [
      '霁宁曾替河上的医庐分送药材。一场潮水冲断浮桥，最后一家医庐再无音讯。六年后，一枚刻着她旧笔迹的药签从疫船上漂来，背面多了一行小字。',
      'Jining took medicine to the river wards until a flood swept the pontoon bridge away. The last ward fell silent. Six years later a medicine tag in her handwriting floated in from a plague ship. Someone had added a line on the back.',
    ],
    scene: 'bell', opening: ['药签背面','The Back of the Tag'],
    note: [
      '“我们搬到了钟声听不见的地方。”\\n\\n药签上这一行字很挤。我记得那家医庐里有个孩子，握笔时总把手指抵到笔尖，写出来的字就是这样。营里还有半壶灯油，足够我抄下几份寻人启事，或沿旧河道走到天亮。',
      '“We moved beyond the sound of bells.”\\n\\nThe cramped writing reminds me of a child at the last ward who gripped the nib to write. Our oil will last long enough to copy a handful of notices or to follow the old riverbed until dawn.',
    ],
    choices: [
      ['在每一处渡口都留一份。','Leave a notice at every ferry.','add_piety = 45'],
      ['带上灯，先去断桥。','Take the lamp to the broken bridge.','domicile = { change_provisions = 40 }'],
    ],
  },
];

// Start with the project's own 104-channel profiles, then give each captain
// a distinct silhouette, colouring, clothes and hair. The camp owns no regalia.
function portrait(c, dressed) {
  const west = c.key === 'cutcord';
  const base = genes({ id: c.portrait, index: west ? 8 : 9, age: c.age, sex: c.sex });
  const fields = new Map(base.split('\n').map(row=>row.split(' = ')));
  const gene = (id,k,n,recessive=n) => fields.set(id,`{ "${k}" ${n} "${k}" ${recessive} }`);
  fields.set('hair_color',west?'{ 147 174 135 188 }':'{ 74 212 66 228 }');
  fields.set('skin_color',west?'{ 109 89 99 86 }':'{ 196 89 206 92 }');
  fields.set('eye_color',west?'{ 169 82 155 93 }':'{ 74 193 88 184 }');
  const proportions = {
    chin_width: west?158:113, forehead_width: west?119:141, jaw_width: west?166:109,
    eye_angle: west?121:142, eye_depth: west?147:116, eye_height: west?124:137,
    mouth_width: west?145:114, mouth_corner_height: west?106:134, neck_width: west?156:108,
    head_height: west?134:147, head_width: west?138:124,
  };
  for(const [key,n] of Object.entries(proportions))
    gene('gene_'+key,key+(n>=128?'_pos':'_neg'),n,Math.round((128+n)/2));
  gene('gene_bs_cheek_height','cheek_height_pos',west?21:45,15);
  gene('gene_bs_nose_forward',west?'nose_forward_pos':'nose_forward_neg',west?53:23,11);
  gene('gene_bs_nose_size',west?'nose_size_pos':'nose_size_neg',west?42:13,18);
  gene('gene_height','normal_height',west?151:129);
  gene('complexion',west?'complexion_3':'complexion_1',134);
  gene('gene_hair_type',west?'hair_curly':'hair_straight',west?109:67);
  if(dressed) {
    gene('hairstyles',west?'northern_hairstyles_curly':'tgp_chinese_hairstyles',west?91:64);
    gene('clothes',west?'northern_low_nobility_clothes':'tgp_chinese_commoner_clothes',west?106:80);
    gene('headgear','no_headgear',0);
    gene('legwear',west?'western_common_legwear':'tgp_chinese_commoner_legwear',93);
    gene('beards',west?'northern_beards_curly':'no_beard',west?142:0);
  }
  assert.equal(fields.size,dressed?109:104);
  return [...fields].map(([key,value])=>key+' = '+value).join('\n');
}

function arms(c) {
  return `${c.dynasty} = {
	pattern = "pattern_diagonal_split_01.dds"
	color1 = rgb { ${c.ground} }
	color2 = rgb { ${c.field} }
	colored_emblem = {
		texture = "ce_${c.motif}.dds"
		color1 = rgb { 249 232 190 }
		color2 = rgb { 227 169 91 }
		instance = { position = { 0.5 0.54 } scale = { 0.61 0.61 } }
	}
	colored_emblem = {
		texture = "ce_${c.sign}.dds"
		color1 = rgb { 243 189 99 }
		color2 = rgb { 249 232 190 }
		instance = { position = { 0.5 0.13 } scale = { 0.18 0.18 } }
	}
}`;
}

const check = 'is_alive = yes is_landless_adventurer = yes NOT = { has_character_flag = tf_camp_ready }';
const actions = `on_game_start = { on_actions = { tf_camp_queue } }
on_game_start_after_lobby = { on_actions = { tf_camp_lobby } }

# Allow one tick for domicile creation in observer and hands-off starts.
tf_camp_queue = {
	effect = {
		every_independent_ruler = {
			limit = { has_government = landless_adventurer_government }
			trigger_event = { id = tf_caravan.1 days = 1 }
		}
	}
}

# The player may have created a new adventurer in the lobby.
tf_camp_lobby = {
	effect = {
		every_independent_ruler = {
			limit = { ${check} }
			trigger_event = tf_caravan.1
		}
	}
}`;

function campSetup() {
  const purpose = companies.map((c,i)=>`\t\t${i?'else_if':'if'} = {
			limit = { this = character:${c.id} }
			add_realm_law_skip_effects = camp_purpose_${c.purpose}
			set_variable = flavourise_camp_purpose_${c.purpose}
			domicile = {
				if = {
					limit = {
						free_external_domicile_building_slots >= 1
						NOT = { has_domicile_building_or_higher = tf_${i?'herb':'rope'}_01 }
					}
					add_domicile_building = tf_${i?'herb':'rope'}_01
				}
			}
			if = {
				limit = { is_ai = no }
				trigger_event = { id = tf_caravan.${10+i} days = 3 }
			}
		}`).join('\n');
  return `tf_caravan.1 = {
	type = character_event
	hidden = yes
	trigger = { ${check} }
	immediate = {
		add_character_flag = tf_camp_ready
		save_temporary_scope_as = tf_captain
		primary_title = {
			set_coa = scope:tf_captain.house
			set_variable = { name = adventurer_creation_reason value = flag:historical }
		}
${purpose}
		if = {
			limit = {
				NOT = { is_target_in_global_variable_list = { name = laamps_tally target = this.primary_title } }
			}
			add_to_global_variable_list = { name = laamps_tally target = this.primary_title }
		}
		add_gold = 65
		domicile = { change_provisions = starting_provisions_value }
		trigger_event = ep3_laamps.1001
		if = {
			limit = { is_ai = no }
			player_adventurer_contract_generation_on_wait_in_place_effect = yes
			player_adventurer_contract_generation_on_domicile_moved_effect = yes
		}
		else = {
			if = {
				limit = { NOT = { owns_story_of_type = story_adventurer_ai } }
				create_story = { type = story_adventurer_ai }
			}
			trigger_event = { on_action = on_adventurer_ai_new_employer_arrival days = { 10 30 } }
		}
	}
}`;
}

module.exports = function wanderers({ put, loc, realms, people }) {
  const characters=[], dynasties=[], titles=[], histories=[], dna=[], bookmarks=[];
  const events=['namespace = tf_caravan',campSetup()];
  const fields=['diplomacy','martial','stewardship','intrigue','learning','prowess'];
  const indent=(s,n)=>s.replace(/^/gm,'\t'.repeat(n));
  const write=(dir,entries)=>put(dir+'/tf_wanderers.txt',entries.join('\n\n')+'\n');
  const label=(k,pair)=>{ loc(k,...pair.map(s=>s.replaceAll('\\n','\n'))); return k; };
  for(const [i,c] of companies.entries()){
    const r=realms.find(r=>r.id===c.home), title='d_tf_'+c.key, family='dynn_tf_'+c.dynasty;
    const bm='tf_bm_'+c.key, profile='tf_dna_'+c.key;
    assert(!people.some(p=>p.id===c.id||p.dynasty===c.dynasty));
    label(title,c.title);
    label(title+'_adj',c.house);
    label(bm,c.name);
    label(bm+'_subheading',c.heading);
    label(bm+'_desc',c.account);
    dynasties.push(`${c.dynasty} = {
	name = "${label(family,c.house)}"
	motto = ${label(family+'_motto',c.motto)}
	culture = "${r.culture}"
}`);
    characters.push(`${c.id} = {
	name = "${label('tf_name_'+c.id,c.name)}"${c.sex==='female'?'\n\tfemale = yes':''}
	dynasty = ${c.dynasty}
	culture = "${r.culture}"
	rite = ${r.faith}
	dna = ${profile}
${fields.map((k,j)=>'\t'+k+' = '+c.stats[j]).join('\n')}
${c.traits.map(t=>'\ttrait = '+t).join('\n')}
	${1066-c.age}.3.12 = { birth = yes }
}`);
    // The explicit type supplies landless, require_landless and succession properties
    // which vanilla derives from its d_laamp_ prefix.
    titles.push(`${title} = {
	type = title_type_landless_adventurer
	color = { ${c.field} }
	capital = ${r.county}
	dlc_feature = landless_adventurer
	ai_primary_priority = { add = -1000 }
}`);
    histories.push(`${title} = {
	1066.8.1 = {
		liege = 0
		holder = ${c.id}
		government = landless_adventurer_government
		succession_laws = { landless_adventurer_succession_law }
		effect = {
			create_landless_adventurer_title_history_effect = yes
			set_variable = { name = adventurer_creation_reason value = flag:historical }
		}
	}
}`);
    dna.push(`${profile} = {
	portrait_info = {
		genes = {
${indent(portrait(c,false),3)}
		}
	}
	enabled = yes
}`);
    bookmarks.push(`${bm} = {
	type = ${c.sex}
	id = ${c.id}
	random_seed = ${c.id*137+97}
	age = ${(c.age/100).toFixed(2)}
	genes = {
${indent(portrait(c,true),2)}
	}
}`);
    const eventId='tf_caravan.'+(10+i);
    events.push(`${eventId} = {
	type = character_event
	theme = realm
	title = ${label(eventId+'.t',c.opening)}
	desc = ${label(eventId+'.desc',c.note)}
	override_background = { reference = tf_${c.scene} }
	left_portrait = { character = root animation = storyteller }
	trigger = { is_ai = no is_alive = yes is_landless_adventurer = yes this = character:${c.id} }
${c.choices.map(([zh,en,effect],j)=>`\toption = {
		name = ${label(eventId+'.'+'ab'[j],[zh,en])}
		${effect}
	}`).join('\n')}
}`);
  }
  write('common/dynasties',dynasties);
  write('common/landed_titles',titles);
  write('common/coat_of_arms/coat_of_arms',companies.map(arms));
  write('common/dna_data',dna);
  write('common/bookmark_portraits',bookmarks);
  write('common/on_action',[actions]);
  write('history/characters',characters);
  write('history/titles',histories);
  write('events',events);
};

