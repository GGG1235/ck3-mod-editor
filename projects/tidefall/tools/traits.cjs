'use strict';

// These are reputations earned by the eight founders, never a genetic inheritance.
const marks = {
  mist: ['听潮认路','Sounding the Shoals',
    '雾里只须一桨，澜绮就知道船底还有几尺水。可她每晚梦见的，都是那条挤满人的船。',
    'One dip of the oar tells Lanki how much water lies beneath her keel. In sleep, she hears the passengers again.',
    'character_travel_safety = 12\ndiplomacy = 1\nstress_gain_mult = 0.10',
    '我还认得那片暗礁。带遗属重走一遍，把名字补进航记。','I can find that reef. Sail with the families and restore the names.',
    'add_stress = 12\nadd_diplomacy_lifestyle_xp = 85'],
  pine: ['识火之人','Reader of Embers',
    '岑烈看一眼树冠就能断出火路。他的兵愿意跟他走进浓烟，林子里的旧户却不肯再给他带路。',
    'Senric reads the path of fire in the canopy. Soldiers follow him into smoke. The old forest families will no longer guide him.',
    'martial = 2\nprowess = 2\ndirect_vassal_opinion = -5',
    '在旧火线背风处划出新村，我亲自带兵开荒。','Mark out a village behind the firebreak. My troops will clear it.',
    'add_stress = 10\nadd_martial_lifestyle_xp = 90'],
  frost: ['试音锤','The Ring of Bronze',
    '学徒时代的赫因能听出青铜里的气孔。轮到他执掌矿山，连一枚铜钱从指间落下，他也要听到回声才肯睡。',
    'As an apprentice, Hein could hear a flaw in cast bronze. As a king, he lies awake listening for the ring of every lost coin.',
    'stewardship = 2\nbuild_gold_cost = -0.05\nmonthly_prestige = -0.25',
    '先敲门板听厚薄，再让每一班矿工认领一块。','Sound the bronze, then let each shift claim a panel.',
    'add_prestige = -30\nadd_stewardship_lifestyle_xp = 100'],
  dawn: ['掌闸人','Keeper of the Sluice',
    '星苇从小跪在水尺边认字。她知道一指水深能救几亩田，也知道一把钥匙能得罪多少亲族。',
    'Iri learned her numbers kneeling at a river gauge. She knows what a finger of water saves and what a single key can cost her kin.',
    'stewardship = 2\nlearning = 1\ndiplomacy = -1',
    '把旧水痕凿上闸墩。水到此处，下游就有权转钥匙。','Cut the flood mark in stone. At that line the lower villages hold the key.',
    'add_stress = 8\nadd_stewardship_lifestyle_xp = 75'],
  reed: ['识旗郎中','The Flag Physician',
    '百川一见船旗的针脚便知道该备几张病床。只要还有一条船未靠岸，他就不肯回宫。',
    'Baichuan reads the stitches in a ship’s flag and counts the beds to prepare. Until the last ship docks, he will not leave the quay.',
    'learning = 2\nhealth = 0.25\nmartial = -1',
    '照兄长的针法挂旗，召集散在各汀的老船医。','Fly my brother’s signal and call his old ship surgeons.',
    'add_stress = 14\nadd_learning_lifestyle_xp = 100'],
  glass: ['鉴镜师','The Mirror Assayer',
    '瑟蓝学会了从一只杯子的折光里认出窑口。如今她看人也这样仔细，朋友们索性少说半句。',
    'Seran can identify a kiln by the glint of its glass. She studies faces just as closely. Friends leave half their thoughts unspoken.',
    'intrigue = 2\nlearning = 1\ndiplomacy = -1',
    '取来窑记。姑娘若能认出那套杯子，就以真名留在我身边。','Fetch the kiln rolls. If she knows the cups she may stay under her own name.',
    'add_prestige = -25\nadd_intrigue_lifestyle_xp = 95'],
  salt: ['两本账','The Second Ledger',
    '阿斐的左手记入库的盐，右手记欠过的人情。他的税吏从未亏过秤，见过两本账的人却很难再信他。',
    'Afei keeps salt in one ledger and favours in another. His collectors never short the scales. Few who have seen both books trust him.',
    'monthly_income_mult = 0.07\nintrigue = 1\ndirect_vassal_opinion = -6',
    '把私账摊上公秤。先从我家历年的进项里退税。','Weigh the private ledger in public. Refund the levy from my family’s share.',
    'remove_short_term_gold = 12\nadd_prestige = 55'],
  dusk: ['崖下归客','The Wrecker’s Guest',
    '流亡的罗岚在暗礁间背熟了回家的路。守夜人听他一声口哨就来报到，殿上的贵族却记得他和谁同桌吃过饭。',
    'Rolan learned his way home through the reefs. A whistle brings the night watch running. The court remembers who fed him in exile.',
    'character_travel_speed_mult = 0.12\nprowess = 3\nmonthly_prestige = -0.20',
    '吹响流亡时的暗哨。请老舵手把流灯钉在礁石上。','Whistle the old signal. Ask the helmsman to fix his light to the reef.',
    'add_stress = 9\nadd_prestige = 40']
};

module.exports = ({realms, put, loc}) => {
  const definitions = realms.map(r => {
    const [zh, en, desc, english, stats] = marks[r.id];
    const key = 'tf_mark_' + r.id;
    loc('trait_' + key, zh, en);
    loc('trait_' + key + '_desc', desc, english);
    return `${key} = {
  category = fame
  shown_in_ruler_designer = no
  random_creation_weight = 0
  ${stats.replaceAll('\n','\n  ')}
}`;
  });
  put('common/traits/tf_marks.txt', definitions.join('\n\n'));
};
module.exports.branch = realm => {
  const [zh,en,,,,choice,translation,result] = marks[realm.id];
  return {zh: '【'+zh+'】'+choice, en:'#EMP '+en+'#! · '+translation, result};
};
