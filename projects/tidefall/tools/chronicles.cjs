'use strict';

const names = require('./peopleNames.cjs');
const assert = require('node:assert/strict');

// Each entry pairs a royal account with the testimony of the second duchy.
// Names, children and the marriage linking two courts are resolved from the roster.
const tales = {
  mist: [
    ['借出去的桨', 'The Borrowed Oars'],
    ['雾港还没有城墙时，听桨家的先人把仓门拆成木桨，借给搁浅的船。船主归来，须载一户无钱渡海的人。第一顶王冠就是船主们凑钱打的。',
     'Before Havenport had walls, the Oarwakes cut their storehouse doors into oars for stranded crews. In return each captain carried a penniless family home. The captains paid for the first crown.'],
    ['澜绮教莓芮认字，用的正是历代渡客名册。汀柏从苇泽带来了另一册，记的是沿岸医庐收治的落水人。女儿问，为什么有一年医庐挤满人，船上却只写着“空”？',
     'Lanki taught her daughter to read from the passenger rolls. Tinbo brought infirmary records from Reedmere. Why, his daughter asked, were the wards full the year the ship sailed “empty”?'],
    ['乌泽公爵以收桨为业。他拿一截断桨向王庭讨债，桨柄有王室的借印。露尔却认出印边一道缺口，正合父亲埃文的刻刀。若父亲也能刻王印，星屿家靠什么证明自己手里的船契？',
     'Duke Uzer demands payment for a broken oar bearing the royal seal. Rulda recognises a nick left by her father Eiven’s knife. If her father could carve the seal, who will honour the ship deeds held by Starholm?'],
  ],
  pine: [
    ['树根下的冬屋', 'Houses Under the Roots'],
    ['大雪压垮赤杉堡的长厅，赤根家开地窖收留了七村炭工。春来，炭工在地窖上砌出一座堡，每家在梁木上刻一把斧，凭此世代分取过冬的木柴。',
     'When snow crushed the hall at Emberkeep, Redroot sheltered seven villages of charcoal burners in its cellar. In spring they built a fort over it. Each axe cut into a beam secured a family winter fuel forever.'],
    ['从曙原嫁来的秋练会看水图。她发现岑烈的行军图少了十二道溪，溪边全是冬屋。贝特要接掌林地，先得说清，父王烧去的十二份柴该由谁赔。',
     'Qiulian learned to read water maps in Dawnfield. Twelve streams lined with winter huts are missing from Senric’s war map. Before Bert can take charge of the woods, someone must pay twelve families for the king’s fire.'],
    ['德沃公爵带着妹妹琳德进山，凿出一根没烧透的梁。兄妹争的是它的去处。德沃要把它立在校场，琳德却要锯开分给十二户人家，让每户都能拿着证据去王庭。',
     'Derwald and his sister Linde dug a charred beam from the hillside. He wants it raised on the parade ground. She would saw it into twelve pieces so every family can take evidence to court.'],
  ],
  frost: [
    ['三年空饷', 'Three Unpaid Winters'],
    ['寒炉第一座矿井进水时，霜砧家的铁匠领人逆着水声掘洞，救出了整班矿工。此后每选新王，井下的人先敲一遍砧，山上的人才许答。',
     'When the first shaft at Coldforge flooded, a smith of Frostanvil tunnelled towards the sound of water and saved an entire shift. Ever since, miners strike the anvil first at a coronation. Only then may the mountain answer.'],
    ['札恩去世后，赫因在墓门背面看见一道抵押印。西娅说雾帆的债主认船不认人。若寒炉也照办，年幼的尔薇继承的第一件东西便是一口已经卖掉的矿井。',
     'After Zarn died, Hein found a pledge mark behind the tomb door. Thia says Mistsail debts follow the vessel. By that reckoning, their little daughter stands to inherit a mine already sold.'],
    ['希尔女公爵把欠薪刻在钉帽上，每月一枚。丈夫里昂的父亲埃托掌管运铜的车队，手里却有三十六张盖了收讫印的单据。她夜夜把钉排开，独缺一辆车的名字。',
     'Sille scored a nail for each month of unpaid wages. Rion’s father Eitor ran the copper wagons and holds thirty-six receipts marked paid. Every night she lays out the nails, still one wagon short of a name.'],
  ],
  dawn: [
    ['门上的刻度', 'Marks on the Door'],
    ['扶晖家的祖母用一扇门量水。每涨一寸，先开自家田埂，再喊邻村开闸。等她的稻谷烂尽，十八座村庄都愿把闸钥匙交给她。',
     'The founding mother of Fuhui measured floods against a door. For each inch she breached her own embankment before asking a neighbour to open a sluice. By the time her rice rotted, eighteen villages had entrusted her with their keys.'],
    ['星苇的姐姐秋练把旧门框从松烬寄回。库梵拿暮崖量潮的绳一比，最高那道痕正好齐到承晖的下巴。承晖问母亲，若照祖训，先淹的该是谁家的田？',
     'Qiulian sent her sister Iri an old doorpost from Ashpine. Cuvan measured it with a Duskcliff tide line. The highest mark reached Chenghui’s chin. The boy asked whose fields the founder would have flooded first.'],
    ['宛禾女公爵每年收一斗堤粮。她的妹妹令仪把一只空斗送到王都，斗底刻满死者的姓名。宛禾若照单免粮，来年大堤少一段；若不免，便要向一座空村催收。',
     'Wanhe collects grain for the dykes. Her sister Lingyi sent the court an empty measure inscribed with the drowned. Forgive the levy and a stretch of dyke goes unbuilt. Enforce it and the collector rides to an empty village.'],
  ],
  reed: [
    ['渡口不收钱', 'No Toll at the Ferry'],
    ['归潮家原替人渡棺。河上大疫，船主拆掉棺盖铺成病床，立下规矩，活人先渡。后来百姓请他治国，他只带了一口用来煮布的锅。',
     'Guichao ferried coffins until a fever swept the river. Its boatman made beds of coffin lids and gave the living first passage. When the people asked him to rule, he brought only the pot he used to boil linen.'],
    ['沧衡死于一〇六〇年。百川一直留着兄长缝过的旗样。盐冠来的莎玟每年替他换一回防潮的盐。如今海上又有同样的旗，青萍坚持验看每一道针脚。',
     'Cangheng died in 1060. Baichuan kept a sample of his brother’s stitching. Every year Shavine replaced the drying salt from Saltcrown. Now the same flag flies at sea and their daughter insists on inspecting every stitch.'],
    ['飞絮女公爵的弟弟见潮管着渡船。疫船抵达那晚，他让一个孩子先上了岸。飞絮在案卷上把“私放”改作“救起”，丈夫云舟却把两份笔录都藏进了药柜。',
     'Feixu’s brother Jianchao controls the ferries. He let a child ashore the night the plague ship came. His sister changed “released without leave” to “rescued.” Her husband Yunzhou kept both statements in the medicine cabinet.'],
  ],
  glass: [
    ['镜匠的赎金', 'The Mirror Maker’s Ransom'],
    ['千镜家第一位女王赎不回被掳的学徒，便把大镜敲碎，分给沿岸商人。谁凭碎片认出一个学徒，王室就替他熔一整面新镜。最后一片至今没有换掉。',
     'Unable to ransom her apprentices, the first queen of Hazarmir broke a mirror and gave the pieces to merchants. Anyone who found an apprentice by a shard received a whole new mirror. One piece remains unclaimed.'],
    ['瑟蓝以国库珍藏换回使者，接杯的却是一只本该不存在的左手。曼里克把霜脊寄来的银匠名册翻到末页，发现那块失踪的镜片曾在那里重新镶过边。',
     'Seran paid the treasury’s treasures for an envoy. The woman who returned raised a cup with a hand the envoy had lost. In a Frostspine ledger Manrik found an order to remount the missing shard.'],
    ['伊莎女公爵的妹妹莉夏替王庭抄过赎单。她故意把一颗夜珠写作两颗，想给传信人留条生路。如今赎单又来了一份，多出的那颗珠子正挂在女公爵的项链上。',
     'Isha’s sister Lisha copied the ransom list. She entered one pearl twice to buy the courier safe passage. A second list has arrived. The spare pearl hangs at the duchess’s throat.'],
  ],
  salt: [
    ['缺了一行的陶版', 'The Missing Line'],
    ['白阶饥荒时，白秤家的商人拆了自家衡杆，分给四市作尺。四市从此能用同一把尺买粮。商人受冠那天，王座前放着一架没有横杆的秤。',
     'In the Whitesteps famine a merchant divided the beam of a balance among four markets. At last all four could buy grain by the same measure. A scale without a beam stood before the throne on coronation day.'],
    ['阿斐靠一行私添的盐税赎回粮仓。二十年后，妻子麦珥从松烬找来旧日运粮的木筹。茉莉数了三遍，最后一批粮明明早已付清，筹却还在年年增添。',
     'Afei redeemed the granaries by adding a tax to the charter. Twenty years later Maer brought grain tallies from Ashpine. Their daughter counted three times. The grain was paid for long ago, yet new tallies keep arriving.'],
    ['夏珀公爵的夫人银月在嫁妆里发现一张旧仓契。父亲维萨把整座粮仓许给了外孙麦泽。若阿斐承认粮仓属于王室，夏珀就得当众承认，他拿儿子的空契借了钱。',
     'Shapur’s wife Simah found a granary deed in her dowry. Her father Visam promised the building to her son Mazar. If Afei claims it for the crown, the duke must admit he borrowed against his child’s worthless deed.'],
  ],
  dusk: [
    ['借灯人的誓言', 'The Lamplighter’s Oath'],
    ['归灯家的祖先在雾夜把自己的屋子点着，引三艘船避开暗礁。获救的人一人扛一块石头，在灰烬上垒起栖鸦堡。堡门的誓言说，灯下的货物一件也不能拿。',
     'The first of Homefire set a house ablaze to guide three ships off the reef. Each survivor carried a stone to build Rookrest on the ashes. The oath on its gate forbids taking even one piece of cargo beneath the light.'],
    ['罗岚流亡时吃过收捞人的饭。妮希把欠条夹进从琉湾带来的镜匣，叫凯尔对镜读背面的字。那上面许给老舵手的，是王室灯台整整一夜的黑暗。',
     'Wreckers fed Rolan in exile. Nishi placed his debt note in a Glassbay mirror case and had their son read the reverse in reflection. The old pilot had been promised one full night of darkness at the royal beacon.'],
    ['格温公爵每夜派妹妹西安查灯。西安报上来的灯油一滴不少，可女儿阿黛用厨房秤称过油壶，发现壶底灌了铅。她在祖父画像下摆了两只一模一样的空壶，请父亲挑出较轻的那只。',
     'Gwyn sends his sister Sian to inspect the lamps. She reports no loss of oil. His daughter Aderyn found lead in the bases of the oil jars. Beneath her grandfather’s portrait she set out two identical empty jars and asked her father to pick the lighter one.'],
  ],
};

const volumes = [['mist','pine','salt','dusk'], ['frost','dawn','reed','glass']];
const volumesTitle = [['西册 · 雾港到暮崖','West · Harbour to Cliff'], ['东册 · 寒炉到琉湾','East · Forge to Bay']];

function chronicles({ put, loc, people, realms }) {
  const roster = new Map(people.map(p => [p.id,p]));
  const houses = new Map();
  for (const r of realms) {
    const base = roster.get(r.ruler).dynasty;
    names[r.id].houses.split(' ').forEach((n,i) => houses.set(base+i,n.split('/')));
  }
  const events = ['namespace = tf_pedigree'];
  const markdown = ['# 八家潮谱', '一〇六六年九月十五日抄本。年龄和亲属身份均按开局记录。','在决议中选择「翻阅八家潮谱」，按东西两册查阅王室、联姻和公爵证词。阅读不改变人物或势力数值。'];
  const label = (k,pair) => { loc(k,...pair); return k; };
  const link = id => `hidden_effect = { trigger_event = { id = tf_pedigree.${id} } }`;
  const close = [['合上潮谱','Close the book']];
  const back = [['回到卷首','Return to the cover'],1];
  const scene = (id, title, text, bg, portraits, options) => {
    const key = 'tf_pedigree.' + id;
    assert(options.length<=5);
    const actors = portraits.map((p,i) => `\t${i?'right':'left'}_portrait = {
		trigger = { exists = character:${p.id} }
		character = character:${p.id}
		animation = storyteller
	}`);
    events.push(`${key} = {
	type = character_event
	title = ${label(key+'.t',title)}
	desc = ${label(key+'.desc',text)}
	theme = realm
	override_background = { reference = tf_${bg} }
	trigger = { is_ai = no is_alive = yes }
${actors.join('\n')}
${options.map(([pair,target],i)=>`\toption = {
		name = ${label(key+'.'+'abcde'[i],pair)}${target?'\n\t\t'+link(target):''}
	}`).join('\n')}
}`);
  };
  const key = 'tf_pedigree_decision';
  const title = ['翻阅八家潮谱','Read the Eight House Chronicles'];
  label(key,title);
  put('common/decisions/tf_pedigree.txt',`${key} = {
	picture = { reference = "gfx/interface/illustrations/decisions/decision_tale.dds" }
	decision_group_type = major
	sort_order = 90
	ai_check_interval = 0
	desc = ${label(key+'_desc',['王室记下功业，公爵在页边写下异议。翻开一〇六六年的抄本，追寻八家联姻的来路。','The crown records deeds and the dukes dispute them in the margins. Trace the eight marriages in the copy of 1066.'])}
	selection_tooltip = ${label(key+'_tooltip',['随时查阅家史与亲缘，不消耗资源。','Consult the family records at no cost.'])}
	confirm_text = ${label(key+'_confirm',['解开书绳','Untie the cord'])}
	is_shown = { is_ai = no is_alive = yes OR = { is_landed = yes is_landless_adventurer = yes } }
	effect = { ${link(1)} }
	ai_will_do = { base = 0 }
}
`);
  scene(1,title,['一〇六六年九月十五日，守潮堂。\n\n八枚婚印首尾相接，围成一个圆。每家谱后都夹着一张薄纸，记述公爵对王室旧账的另一种说法。','15 September 1066, the bellhouse.\n\nEight marriage seals form a ring. A loose sheet at the back of each record gives a ducal account of the crown’s debts.'],'bell',[],[[volumesTitle[0],2],[volumesTitle[1],3],close]);
  const both = fn => [fn(0),fn(1)];
  for(const [v,ids] of volumes.entries()) {
    const book=2+v, choices=[];
    markdown.push('## '+volumesTitle[v][0]);
    for(const id of ids) {
      const r=realms.find(a=>a.id===id), get=n=>roster.get(r.ruler+n);
      const [king,consort,duke,mate]=[0,100,4,101].map(get);
      const ally=realms.find(a=>roster.get(a.ruler).dynasty===consort.dynasty);
      const related=roster.get(ally.ruler);
      assert(related.father===consort.father && related.mother===consort.mother);
      const [chapter,origin,caseNote,margin]=tales[id];
      const house=p=>houses.get(p.dynasty);
      const name=(p,i)=>p.name.split('/')[i];
      const realmName=[r.zh,r.en];
      const kin = (p,partner) => {
        assert.equal(p.spouse,partner.id);
        const kids=people.filter(c=>p.female?c.mother===p.id&&c.father===partner.id:c.father===p.id&&c.mother===partner.id).sort((a,b)=>b.age-a.age);
        assert.equal(kids.length,2);
        return both(i=>{
          const show=x=>name(x,i)+(i?' ('+x.age+')':'（'+x.age+'岁）');
          const offspring=kids.map(c=>i?(c.female?'daughter ':'son ')+show(c):(c.female?'女儿':'儿子')+show(c));
          return i ? `${show(p)} and ${show(partner)} of House ${house(partner)[1]}\nChildren — ${offspring.join(', ')}` :
            `${show(p)}，配偶为${house(partner)[0]}家的${show(partner)}。\n子嗣　${offspring.join('、')}。`;
        });
      };
      const royals=kin(king,consort),dukes=kin(duke,mate);
      const relation=consort.age>related.age?(consort.female?'姐姐':'哥哥'):(consort.female?'妹妹':'弟弟');
      const marriage=[`${name(consort,0)}是${ally.zh}君主${ally.hero}的${relation}。`,
        `${name(consort,1)} is the ${consort.age>related.age?'elder':'younger'} ${consort.female?'sister':'brother'} of ${ally.heroEn} of ${ally.en}.`];
      const {faiths,hearings}=require('./schism.cjs');
      const native=faiths[r.faith], spouseFaith=faiths[ally.faith];
      const lineage=[
        r.hero+'曾任'+hearings[r.index][2][0]+'，奉'+native.zh+'。'+(native===spouseFaith?'夫妻同礼。':name(consort,0)+'保留了故乡的'+spouseFaith.zh+'。'),
        r.heroEn+' served as '+hearings[r.index][2][1]+' and follows '+native.en+'. '+(native===spouseFaith?'The couple share this rite.':name(consort,1)+' still follows '+spouseFaith.en+'.')
      ];
      const heading=both(i=>realmName[i]+' · '+house(king)[i]+(i?'':'家'));
      const sideTitle=both(i=>house(duke)[i]+(i?' · '+(duke.female?'Duchess ':'Duke ')+name(duke,i):'家 · '+name(duke,i)+(duke.female?'女公爵':'公爵')));
      const royalId=10+r.index,ducalId=20+r.index;
      choices.push([both(i=>heading[i]+' · '+name(king,i)),royalId]);
      const index=[['返回本册','Back to this volume'],book];
      scene(royalId,both(i=>house(king)[i]+(i?' · ':'家 · ')+chapter[i]),both(i=>[lineage[i],origin[i],caseNote[i],royals[i]+'\n'+marriage[i]].join('\n\n')),
        'hall',[king,consort],[[sideTitle,ducalId],[[`追溯联姻 · ${ally.zh}`,`Marriage link · ${ally.en}`],10+ally.index],index,close]);
      scene(ducalId,sideTitle,both(i=>[margin[i],dukes[i]].join('\n\n')),
        'storm',[duke,mate],[[heading,royalId],index,close]);
      const parents=p=>`父亲${name(roster.get(p.father),0)}，母亲${name(roster.get(p.mother),0)}。`;
      markdown.push(`### ${heading[0]} · ${chapter[0]}`, '> '+names[id].motto[0], lineage[0],origin[0],caseNote[0],
        royals[0].replace('\n','  \n'),king.name.split('/')[0]+'的'+parents(king)+marriage[0],
        '#### '+sideTitle[0],margin[0],dukes[0].replace('\n','  \n'),name(duke,0)+'的'+parents(duke));
    }
    scene(book,volumesTitle[v],['四枚家印各压着一页王室家史。点开家印，便能读到页边的公爵手记。','Each of the four seals marks a royal record. Open one to read the ducal account in its margins.'],'bell',[],[...choices,back]);
  }
  put('events/tf_pedigree.txt',events.join('\n\n')+'\n');
  return markdown.join('\n\n')+'\n';
}

module.exports=chronicles;
if(require.main===module) {
  const realms=require('./realms.json').map(r=>({...r,culture:'tf_'+r.id}));
  const io={realms,loc(){},put(){}};
  const people=require('./people.cjs')(io);
  const manual=chronicles({...io,people});
  require('node:fs').writeFileSync(require('node:path').join(__dirname,'..','八家潮谱.md'),manual,'utf8');
}

