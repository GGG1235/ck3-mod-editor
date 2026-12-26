'use strict';

const assert = require('node:assert/strict');

// The clockwise route follows shared pixel edges of land provinces in world.npz.
// Only Glassbay and Saltcrown are separated by open water at the southern passage.
const coast = ['mist','pine','frost','dawn','reed','glass','salt','dusk'];
const chapters = {
  mist: [
    'storm',
    ['雾港外的细绳','The Cords of Havenport'],
    ['西北岸群山退入林地，雾港的鱼市沿栈桥一直排到水上。铺主用羊毛护着琥珀，渔户把晾干的大麻搓成细绳。新船第一次出港，家中最小的孩子在绳上打一个活结，留给归来的人亲手解。',
     'On the northwest shore, wooded slopes give way to the fish stalls of Havenport. Dealers wrap amber in wool. Fishing families twist dried hemp into cords. When a new boat sails, the youngest child ties a slipknot for the returning crew to undo.'],
    ['向松烬买桅木，听雾人肯先付一半鱼货。向暮崖借领航人，却要等船穿过最后一座灯台才肯结账。',
     'Veyran skippers pay half the price of an Ashpine mast in fish up front. A pilot from Duskcliff sees no payment until the last beacon falls astern.'],
  ],
  pine: [
    'hall',
    ['赤杉堡的两道斧痕','Two Axe Marks'],
    ['北岸西段，赤杉堡背靠高林，谷底是赶牛的路。木材和毛皮在冬市出手，蜂蜜留到春天。新婚人家同执一斧，在门楣上刻两道痕，第一道记自家柴份，第二道记来年要替孤户劈的柴。',
     'Emberkeep stands below tall forests in the west of the northern range. Cattle tracks follow the valley floor. Timber and furs sell in winter, honey in spring. Newlyweds cut two marks into the lintel, one for their own firewood and one for a neighbour who lives alone.'],
    ['雾帆的船匠只收笔直的树，霜脊的矿工却愿出高价买弯木撑井。两边争一片林时，赤杉人先请他们各画一棵树。',
     'Mistsail shipwrights want straight trunks. Frostspine miners pay well for bent pit props. When both bid for a wood, the Ruskelden ask each side to draw a tree.'],
  ],
  frost: [
    'bell',
    ['寒炉的第三声','Three Notes at Coldforge'],
    ['寒炉坐落在北方雪脊下。山路上，驮队载石下坡，空鞍回程。铁用来打工具，铜和银分炉熔炼。砧雪人收徒要听三声锤响，前两声由师傅敲，第三声由徒弟在隔壁工棚应答。',
     'Coldforge lies beneath the snowy northern ridge. Pack trains carry stone downhill and return with empty saddles. Iron goes to toolmakers. Copper and silver have separate furnaces. An Eiskarn master strikes twice to accept an apprentice. The third note must come from the next shed.'],
    ['松烬的木料商按车收钱，曙原的马贩按趟收钱。下雪封山之前，两拨人总在寒炉的最后一场集市上互换欠据。',
     'Ashpine timber dealers charge by the cart, Dawnfield horse traders by the trip. Before snow closes the passes they swap debts at the last fair in Coldforge.'],
  ],
  dawn: [
    'hall',
    ['金穗城的分水碗','The Water Bowl'],
    ['东北山脚铺开一片低缓的田野。金穗城外，沟渠穿过谷仓、果圃和养马场。渠阳人拿黍粒试水，一碗水里撒八粒，哪条支渠一粒也分不到，哪家便可在次日最先提闸。',
     'Fields spread below the northeastern hills. Canals link the granaries, orchards and horse farms of Goldsheaf. Quyang farmers cast eight grains of millet into a bowlful of running water. A household whose ditch catches none opens its gate first tomorrow.'],
    ['霜脊送来的铁能补闸，却补不了苇泽被水冲走的田。每到涨水季，回汀的使者要在双闸住满一个月，亲看水尺。',
     'Frostspine iron can mend a gate but cannot restore a washed-out field in Reedmere. At high water an envoy from Reedhaven spends a month watching the gauge at Twinlocks.'],
  ],
  reed: [
    'bell',
    ['回汀的无字药签','Unmarked Medicine Tags'],
    ['回汀在东岸湿地深处。稻田间架着晒亚麻的竹竿，茶船兼送药材。水荇人给穷病家送药，包上只系一枚空白木签。病人好转后，可把药名写上去，带路给下一个求医的人。',
     'Reedhaven lies deep in the eastern wetlands. Flax dries above rice paddies. Tea boats carry medicines too. Shuixing healers tie a blank wooden tag to a poor patient’s parcel. On recovering, the patient can write the remedy on it and guide another to the healer.'],
    ['曙原开闸前须先递水信。琉湾来的瓷罐则须在渡口倒扣过夜，翌晨罐口仍干的才准盛药。',
     'Dawnfield must send notice before opening its sluices. Jars from Glassbay spend a night upside down at the ferry. Only those with dry rims by morning may carry medicine.'],
  ],
  glass: [
    'hall',
    ['镜潮城的半匹绸','Half a Bolt of Silk'],
    ['东南丘陵向海湾倾斜，镜潮城的酒窖凿在坡下。烧瓷的窑口一过午便给染坊送热水。镜砂人订亲，各家用自己的染料染半匹绸，婚宴上把两段缝起来铺满长桌。',
     'The southeastern hills slope into the bay above the wine cellars of Mirrortide. Potters send hot water to dye houses after noon. At a Saravi betrothal each family dyes half a bolt of silk. They sew the lengths together for the wedding table.'],
    ['苇泽要素瓷，盐冠偏爱彩釉。南海峡风急，商人往盐冠送货时，把整船的碗分装两舱，一舱替另一舱保价。',
     'Reedmere asks for plain ware, Saltcrown for coloured glaze. In the rough southern strait, merchants split the bowls between two holds. Each half insures the other.'],
  ],
  salt: [
    'storm',
    ['白阶的第三只秤盘','The Third Pan'],
    ['南海峡西口是低平的旱地。商队把香料、棉花和熏香送进白阶，再驮盐离开。盐阶人过秤，在天平旁多摆一只小铜盘，把争执不下的零头倒进去。日落时，铜盘归挑水人。',
     'Dry flats skirt the western mouth of the southern strait. Caravans bring spices, cotton and incense to Whitesteps and carry salt away. Namari traders keep a third pan beside the scales. Disputed fractions go into it. At sunset the water carriers take the pan.'],
    ['从琉湾渡海来的客商不肯替碎瓷交税。暮崖的商队则以灯油抵过路费。白阶因此有两套账，一本按重，一本按夜。',
     'Traders crossing from Glassbay refuse duty on broken pots. Caravans from Duskcliff pay tolls in lamp oil. Whitesteps keeps two ledgers, one by weight and one by nights of light.'],
  ],
  dusk: [
    'storm',
    ['栖鸦堡的背海灯','A Lamp Facing Inland'],
    ['西南岸的山脊直落入海，栖鸦堡建在运石的坡道上方。引灯人卖羊毛和鱼，拿油点亮崖顶。每座灯楼还有一盏灯朝山里，给运石人照路。遇见背海灯熄了，村里人就知道要上山寻人。',
     'On the southwest coast the ridges fall straight into the sea. Rookrest overlooks the stone road. The Lorns sell wool and fish and burn oil on the heights. Each tower keeps a lamp facing inland for the stone haulers. If it goes dark, the village sends a search party uphill.'],
    ['盐冠肯为每夜的灯油盖印，雾帆却只认平安到港的船。两国使者来对账时，总得先争论一夜到底有多长。',
     'Saltcrown seals a receipt for each night of oil. Mistsail counts only ships that arrive safely. When their envoys meet, the first dispute is how long a night lasts.'],
  ],
};

function gazetteer({put,loc,realms}) {
  const pages = coast.map(id => {
    const realm = realms.find(r => r.id === id);
    const facts = realm.ethnicityZh ? realm : require('./cultures.cjs').identity(id);
    const { ethnicityZh, ethnicityEn, heritageZh, heritageEn, languageZh, languageEn } = facts;
    assert([ethnicityZh,ethnicityEn,heritageZh,heritageEn,languageZh,languageEn].every(Boolean),id);
    const faith = require('./schism.cjs').faiths[realm.faith];
    const army = require('./troops.cjs').units[id];
    const site = require('./landmarks.cjs').sites[id].stages[0];
    return { ...realm, facts: [
      `${ethnicityZh}　${heritageZh}传承　${languageZh}　都邑·${realm.capital}\n${faith.zh}　${army.tradition[0]}　${army.zh}　${site[0]}`,
      `${ethnicityEn} • ${heritageEn} heritage • ${languageEn} • ${realm.capitalEn}\n${faith.en} • ${army.tradition[1]} • ${army.en} • ${site[1]}`,
    ]};
  });
  const label=(key,strings)=>{loc(key,...strings); return key;};
  const goto=i=>`trigger_event = { id = tf_coastbook.${i+1} }`;
  // At sea, try the camp, then the capital. If none is known, start at Havenport.
  const route=['location','domicile.domicile_location','capital_province'].flatMap(scope=>pages.map((r,i)=>
    `\t\t\t${!i&&scope==='location'?'if':'else_if'} = {
				limit = { ${scope} ?= { geographical_region = tf_coast_${r.id} } }
				${goto(i)}
			}`));
  const key='tf_gazetteer_decision';
  label(key,['查阅八岸风土志','Consult the Gazetteer of Eight Shores']);
  put('common/decisions/tf_gazetteer.txt',`${key} = {
	picture = { reference = "gfx/interface/illustrations/decisions/decision_tale.dds" }
	decision_group_type = decisions
	sort_order = 85
	ai_check_interval = 0
	desc = ${label(key+'_desc',['从脚下的土地读起，循山路、渡口和商道走遍八岸。','Begin where you stand and follow roads, ferries and trade routes around the eight shores.'])}
	selection_tooltip = ${label(key+'_tooltip',['查看各地的生计、风俗与邻国往来。','Read about local trades, customs and neighbouring courts.'])}
	confirm_text = ${label(key+'_confirm',['翻开舆图','Unfold the map'])}
	is_shown = {
		is_alive = yes
		is_ai = no
	}
	effect = {
		hidden_effect = {
${route.join('\n')}
			else = { ${goto(0)} }
		}
	}
	ai_will_do = { base = 0 }
}
`);

  const events=['namespace = tf_coastbook'];
  const manual=['# 八岸风土志','沿沉钟海顺行一周，从雾帆启程，经松烬、霜脊、曙原、苇泽抵达琉湾。渡过南海峡到盐冠，再沿暮崖北返。沿途七处陆界，只有琉湾与盐冠隔海相望。','游戏中可选择「查阅八岸风土志」。书页随角色所在位置展开。翻页只供阅读，不会移动角色。'];
  pages.forEach((r,i)=>{
    const [bg,chapter,customs,trade]=chapters[r.id];
    const title=[r.zh+' · '+chapter[0],r.en+' · '+chapter[1]];
    const id='tf_coastbook.'+(i+1);
    const desc=[0,1].map(n=>[r.facts[n],customs[n],trade[n]].join('\n\n'));
    const next=(i+1)%8, prev=(i+7)%8;
    const turn=(j,suffix)=>{
      const ferry=(i===5&&j===6)||(i===6&&j===5);
      const option=[(ferry?'渡海读':'沿岸读')+pages[j].zh,(ferry?'Across the strait to ':'Along the coast to ')+pages[j].en];
      return `\toption = {
		name = ${label(id+'.'+suffix,option)}
		hidden_effect = { ${goto(j)} }
	}`;
    };
    events.push(`${id} = {
	type = character_event
	title = ${label(id+'.t',title)}
	desc = ${label(id+'.desc',desc)}
	theme = realm
	override_background = { reference = tf_${bg} }
	trigger = { is_ai = no is_alive = yes }
${turn(next,'a')}
${turn(prev,'b')}
	option = { name = ${label(id+'.c',['合上风土志','Close the gazetteer'])} }
}`);
    manual.push('## '+title[0], '**'+r.facts[0].replace('\n','**\n\n**')+'**',customs[0],trade[0]);
  });
  put('events/tf_gazetteer.txt',events.join('\n\n')+'\n');
  return manual.join('\n\n')+'\n';
}

module.exports=gazetteer;
if(require.main===module){
  const realms=require('./realms.json');
  const book=gazetteer({realms,put(){},loc(){}});
  require('node:fs').writeFileSync(require('node:path').join(__dirname,'..','八岸风土志.md'),book,'utf8');
}
