'use strict';
const names = require('./peopleNames.cjs');
const heraldry = require('./peopleHeraldry.cjs');
const { genes, portraits } = require('./peoplePortraits.cjs');

// Royal marriages form one continuous ring. Each spouse is a sibling of the
// sovereign in the named realm. Dates are ages on 1066.9.15, not year offsets in IDs.
const crowns = {
  mist:  ['reed',  '汀柏/Tinbo',    33,10, 'education_diplomacy_3 brave calm callous lifestyle_traveler', [11,9,6,8,6,10]],
  pine:  ['dawn',  '秋练/Qiulian',  39,19, 'education_martial_4 stubborn brave wrathful rough_terrain_expert', [4,12,6,6,5,13]],
  frost: ['mist',  '西娅/Thia',     28,4,  'education_stewardship_2 generous trusting diligent', [9,5,8,3,7,8]],
  dawn:  ['dusk',  '库梵/Cuvan',    35,13, 'education_stewardship_4 just ambitious patient', [8,6,12,7,10,6]],
  reed:  ['salt',  '莎玟/Shavine',  43,20, 'education_learning_4 compassionate temperate diligent lifestyle_physician', [8,4,7,5,13,5]],
  glass: ['frost', '曼里克/Manrik', 26,5,  'education_intrigue_3 generous paranoid gregarious', [11,3,7,10,6,7]],
  salt:  ['pine',  '麦珥/Maer',     43,22, 'education_stewardship_4 deceitful greedy patient', [6,3,13,11,8,4]],
  dusk:  ['glass', '妮希/Nishi',    31,11, 'education_martial_3 brave vengeful cynical', [6,10,5,9,4,12]],
};
const skills = ['diplomacy','martial','stewardship','intrigue','learning','prowess'];
const personalities = [
  'patient honest generous', 'brave ambitious stubborn', 'callous greedy diligent',
  'calm trusting compassionate', 'zealous brave wrathful', 'just temperate diligent',
  'deceitful gregarious ambitious', 'compassionate humble forgiving', 'diligent calm cynical',
  'generous arrogant brave', 'greedy patient paranoid', 'ambitious honest just',
  'zealous patient temperate', 'cynical generous stubborn', 'vengeful deceitful callous',
  'just humble content', 'gregarious trusting forgiving', 'arrogant stubborn diligent',
];
const childhood = ['bossy','charming','curious','pensive','rowdy'];
const houseBase = realm => 9610000 + realm.index*1000;
const birthday = (id, age, royal) => royal ? `${1066-age}.3.12` : `${1066-age}.${1+id%8}.${1+(id*13)%27}`;

// Stable variation: changes to one court never reshuffle another court's stats.
function attributes(id, age) {
  let seed = Math.imul(id, 0x45d9f3b);
  const roll = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed * n / 4294967296);
  };
  if (age < 16) return [age >= 3 ? childhood[roll(5)] : '', []];
  const focus = roll(5);
  const education = 'education_' + skills[focus] + '_' + (1 + roll(3));
  const ratings = skills.map((_, i) => 1 + roll(6) + roll(5) + (i === focus ? 2 : 0));
  return [education + ' ' + personalities[roll(personalities.length)], ratings];
}

function people({ put, loc, realms }) {
  const dynasties = [], shields = [], people = new Map();
  const langs = new Set();
  function label(key, zh, en) {
    if (!zh || !en || langs.has(key)) throw new Error('Invalid Tidefall name ' + key);
    langs.add(key);
    loc(key, zh, en);
  }

  for (const realm of realms) {
    const words = names[realm.id];
    const house = houseBase(realm);
    const [origin, partnerName, partnerAge, heirAge, traits, ratings] = crowns[realm.id];
    const ally = realms.find(r => r.id === origin);
    const pool = { male: words.men.split(' '), female: words.women.split(' ') };
    const local = [];
    const id = realm.ruler;
    const rulingName = realm.hero + '/' + realm.heroEn;
    const motto = 'dynn_tf_' + house + '_motto';
    label(motto, ...words.motto);
    const houses = words.houses.split(' ');
    if (houses.length !== 12) throw new Error('Expected twelve houses in ' + realm.id);
    houses.forEach((pair, i) => {
      const key = 'dynn_tf_' + (house+i);
      label(key, ...pair.split('/'));
      dynasties.push(`${house+i} = {
	name = "${key}"
	culture = "${realm.culture}"${i === 0 ? '\n\tmotto = ' + motto : ''}
}`);
    });
    shields.push(heraldry(realm, house));

    function member(offset, female, age, dynasty, option = {}) {
      const key = id + offset;
      const sex = female ? 'female' : 'male';
      const name = option.name ?? pool[sex].shift();
      if (!name || people.has(key)) throw new Error('Duplicate ID or exhausted name list for ' + key);
      const [profile, stats] = offset === 0 ? [traits, ratings] : attributes(key, age);
      const p = { id: key, name, female, age, dynasty, profile: offset === 0 ? profile+' tf_mark_'+realm.id : profile, stats, culture: realm.culture,
        rite: realm.rite || realm.faith, birth: birthday(key, age, offset === 0 || offset === 100), ...option };
      label('tf_name_' + key, ...name.split('/'));
      people.set(key, p);
      local.push(p);
      return key;
    }

    // Four ducal families. Each duke's sibling holds one county. The two
    // other counts belong to independent lines with their own arms.
    for (let d = 0; d < 4; d++) {
      const crown = d === 0;
      const k = realm.index*4 + d;
      const index = 4*d;
      const elder = house + d;
      const firstCount = house + 4 + 2*d;
      const secondCount = firstCount + 1;
      const woman = crown ? realm.sex === 'female' : (k*7)%9 < 4;
      const age = crown ? realm.age : 29 + ((k*11)%14);
      const spouseAge = crown ? partnerAge : age + (woman ? 2 : -3);
      const firstborn = crown ? heirAge : Math.min(age, spouseAge) - 21 - k%4;
      const younger = firstborn - (crown && firstborn <= 5 ? 3 : 4);
      const parent = id + (crown ? 300 : 310 + d*2);
      const parents = { father: parent, mother: parent+1 };
      const paternal = age + 28 + k%5;
      const maternal = age + 24 + k%3;
      const marriage = { spouse: id+100+d, wedding: 1066-firstborn-2 };

      member(index, woman, age, elder, { ...parents, ...marriage,
        ...(crown ? { name: rulingName, dna: 'tf_dna_' + realm.id } : {}) });
      member(index+1, (d+realm.index)%2 === 0, age - (crown && realm.id === 'reed' ? 4 : 6), elder, parents);
      member(parent-id, false, paternal, elder, {
        spouse: parent+1, wedding: 1066-age-6, death: crown && realm.id === 'frost' ? 1065 : 1056 + (k*7)%10,
      });
      member(parent-id+1, true, maternal, secondCount);

      // Royal consorts are born abroad. The other ducal consorts are the
      // first count's children, so the next generation has two local power bases.
      member(100+d, !woman, spouseAge, crown ? houseBase(ally) : firstCount,
        crown ? { name: partnerName, father: ally.ruler+300, mother: ally.ruler+301, culture: ally.culture, rite: ally.faith }
              : { father: id+index+2, mother: id+120+d });
      const children = { father: woman ? id+100+d : id+index, mother: woman ? id+index : id+100+d };
      member(200+2*d, (k+Math.floor(k/4))%2 === 0, firstborn, elder, children);
      member(201+2*d, (k+Math.floor(k/4))%2 !== 0, younger, elder, children);

      const countChild = crown ? 18 + k%7 : spouseAge;
      member(index+2, false, countChild+24, firstCount, { spouse: id+120+d, wedding: 1066-countChild-2 });
      member(120+d, true, countChild+21, house+5+2*((d+1)%4));
      member(220+d, !crown && !woman, countChild-(crown ? 0 : 5), firstCount,
        { father: id+index+2, mother: id+120+d });
      member(index+3, (d+realm.index)%2 !== 0, 20 + (13*k)%18, secondCount);
    }
    if (realm.id === 'reed') {
      member(302, false, realm.age+4, house, { name: '沧衡/Cangheng', father: id+300, mother: id+301, death: 1060 });
    }
    const content = local.sort((a,b) => a.id-b.id).map(p => {
      const values = [
        `name = "tf_name_${p.id}"`, `dynasty = ${p.dynasty}`, `culture = "${p.culture}"`, `rite = ${p.rite}`,
        p.female && 'female = yes', p.dna && 'dna = ' + p.dna,
        p.father && 'father = ' + p.father, p.mother && 'mother = ' + p.mother,
        ...p.stats.map((n,i) => skills[i] + ' = ' + n),
        ...p.profile.split(' ').filter(Boolean).map(t => 'trait = ' + t),
        `${p.birth} = { birth = yes }`,
        p.spouse && `${p.wedding}.9.1 = { ${p.female ? 'add_matrilineal_spouse' : 'add_spouse'} = ${p.spouse} }`,
        p.death && `${p.death}.11.3 = { death = yes }`,
      ];
      return `${p.id} = { # ${p.name.replace('/', ' ')}\n\t${values.filter(Boolean).join('\n\t')}\n}`;
    });
    put('history/characters/tf_' + realm.id + '.txt', content.join('\n\n') + '\n');
  }
  for (const p of people.values()) {
    const spouse = people.get(p.spouse);
    if (p.spouse && (!spouse || spouse.female === p.female || Math.min(p.age, spouse.age) + p.wedding - 1066 < 18))
      throw new Error('Invalid marriage for ' + p.id);
    if (p.father) {
      const father = people.get(p.father), mother = people.get(p.mother);
      if (!father || father.female || !mother?.female || Math.min(father.age, mother.age) - p.age < 18 ||
          (father.death && father.death < 1066 - p.age)) throw new Error('Invalid family for ' + p.id);
    }
  }
  put('common/dynasties/tf_houses.txt', dynasties.join('\n\n') + '\n');
  put('common/coat_of_arms/coat_of_arms/tf_heraldry.txt', shields.join('\n\n') + '\n');
  portraits(realms, put);
  return [...people.values()];
}
module.exports = people;
module.exports.genes = genes;
