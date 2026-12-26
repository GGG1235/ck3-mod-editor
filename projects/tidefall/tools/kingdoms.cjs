'use strict';
const assert = require('node:assert/strict');
const places=[
  ['雾港 灯螺 白线 银梭 断桅 疏帆 逐鲸 七锚 鸣涛 信鸥 沉桨 守鳐 寒汐 碧篷 旧渡 寻风','Havenport Lamphorn Whiteline Silverspool Brokenmast Farsail Whalewake Sevenanchors Surfwatch Ternfall Oargrave Rayguard Chilltide Bluetent Oldford Windseek'],
  ['赤杉堡 余炭 斧坞 苍鹿 炉门 灰枝 北隘 烽场 霜林 熄炬 麋径 泉棱 薪谷 松脂 黎丘 熊园','Emberkeep Coalsend Axeborough Stagwood Hearthgate Ashbough Northpass Beaconrun Frostgrove Torchgrave Elkpath Springedge Kindlingdale Rosin Dawnbarrow Bearholt'],
  ['寒炉 独砧 冰锤 铅泉 断脉 银窑 白峰 隐星 长夜 蓝火 钻嵴 石幔 羊角 黑井 雷岭 铁门','Coldforge Loneanvil Icehammer Leadwell Splitvein Silverkiln Whitepeak Veilstar Longnight Blueflame Drillcrest Stoneveil Ramshorn Blackwell Thunderfell Irongate'],
  ['金穗城 玉陂 陶陌 垦野 双闸 抱禾 垂柳 墨田 暖畴 锦廊 草渡 九渠 春麓 南陌 黄栎 朝阳','Goldsheaf Jadelake Pottersway Fenfield Twinlocks Cornfold Willowbank Inkfield Sunmead Silkway Hayford Ninecuts Springhill Southlane Yellowoak Daybreak'],
  ['回汀 药渚 黄芦 百草 银沼 雁门 暮雨 采莲 浮桥 飞鹭 旧堤 泊舟 莲灯 平滩 茶垄 听雨','Reedhaven Herbey Goldreed Allheal Silverfen Goosegate Duskrain Lotusbank Floatbridge Heronflight Oldlevee Mooring Lotuslight Lowbank Tearidge Rainhall'],
  ['镜潮城 珠池 七瓷 绣屏 铜镜 翡翠 香檀 螺湾 白釉 回声 暖沙 彩礁 瑠砂 珊港 白缎 霓桥','Mirrortide Pearlwell Sevenpots Silkfold Bronzeglass Jadegreen Sandalwood Shellbay Whiteglaze Echo Warmsand Paintedreef Glasssand Coralhaven Whitesatin Prismbridge'],
  ['白阶 卤泉 商秤 砂池 赤日 铜契 掌炉 金堤 赭原 鉴台 纸门 西关 干井 骆桥 辛谷 蜡印','Whitesteps Brinewell Fairscale Sandpool Redsun Brassbond Kilnward Goldbank Ochreplain Assay Paperdoor Westpass Drywell Camelbridge Spicevale Waxseal'],
  ['栖鸦堡 海灯 鸟栈 岩狮 朔风 链桥 栎山 紫岭 落星 灰堡 礁石 岬角 风墙 乌颂 晚松 藏舟','Rookrest Sealight Birdwalk Rocklion Northwind Chainbridge Oakhill Violetcrest Starfall Greytower Reefstone Foreland Windwall Darkhymn Eveningpine Shipfold']
];
const duties=[['罗盘','Compass'],['火种','Cinder'],['雪砧','Anvil'],['河闸','Floodgate'],['草药','Herb'],['棱镜','Prism'],['盐契','Saltbond'],['烽台','Beacon']];
const goods=[
  ['fish','amber','hemp','wool'],['wood','furs','honey','cattle'],['iron','stone','copper','silver'],['grain','horses','fruit','millet'],
  ['medicaments','rice','tea','flax'],['dyes','ceramics','silk','wine'],['salt','spices','cotton','incense'],['wool','stone','fish','oil']
];
const terrains=['forest','forest','taiga','farmlands','wetlands','hills','drylands','hills'];
const bKey=(r,d,c,b)=>`b_tf_${r.id}_${d}_${c}_${b}`;
const nVar=(i,j)=>((i*113+j*37)%47)-23;
function color(r,offset=0){
  return '{ '+r.color.slice(1).match(/../g).map((x,i)=>Math.max(6,Math.min(247,parseInt(x,16)+offset*(i===1?.68:1)|0))).join(' ')+' }';
}
const empireKeys=['e_tf_ebb','e_tf_flow'];
const empire=r=>[0,1,6,7].includes(r.index)?0:1;
module.exports=({realms,put,loc,positions,centers,people,game})=>{
  const landmarks=require('./landmarks.cjs')({realms,put,loc,game});
  const land=[[],[]],titles=[],province=[],tc={},regions=[],terrain=['default_land = plains','default_sea = sea','default_coastal_sea = coastal_sea'],winter=[];
  const names=(id,zh,en)=>{loc(id,zh,en); if(!id.startsWith('b_'))loc(id+'_adj',zh,en);};
  const history=(id,holder,liege,prosperity)=>{
    const v=people.find(a=>a.id===holder);
    assert(v&&!v.death&&v.age>=16);
    titles.push(`${id} = {\n\t1066.8.1 = {\n\t\tholder = ${holder}${liege?'\n\t\tliege = '+liege:''}\n\t\tgovernment = feudal_government${prosperity?'\n\t\tchange_prosperity_level = '+prosperity:''}\n\t}\n}`);
  };
  names(esp(0),'落潮诸邦','The Ebb Marches');
  names(esp(1),'迎潮列国','The Rising Coast');
  function esp(i){return empireKeys[i]}
  for(const r of realms){
    const i=r.index, [zh,en]=places[i].map(line=>line.split(' '));
    assert.equal(zh.length,16);assert.equal(en.length,16);
    assert.equal(zh[0],r.capital);assert.equal(en[0],r.capitalEn);
    names(r.kingdom,r.zh,r.en);
    history(r.kingdom,r.ruler,null);
    const lines=[`${r.kingdom} = {\n\tcolor = ${color(r)}\n\tcapital = ${r.county}\n\tcan_be_named_after_dynasty = no`];
    const region='tf_coast_'+r.id;
    regions.push(`${region} = { kingdoms = { ${r.kingdom} } color = ${color(r)} }`);
    loc(region,r.zh+'沿岸',r.en+' Coast');
    for(let d=1;d<=4;d++){
      const du=`d_tf_${r.id}_${d}`,duke=r.ruler+(d-1)*4;
      history(du,duke,d===1?null:r.kingdom);
      names(du,d===1?duties[i][0]+'领':zh[4*d-4]+'境',d===1?duties[i][1]+' March':en[4*d-4]+' Reach');
      lines.push(`\t${du} = {\n\t\tcolor = ${color(r,nVar(d,i))}\n\t\tcapital = c_tf_${r.id}_${d}_1`);
      for(let c=1;c<=4;c++){
        const j=(d-1)*4+c-1,county=`c_tf_${r.id}_${d}_${c}`;
        const first=64*i+j*4;
        const resource=goods[i][(j+d-1)%4],coast=positions.slice(first,first+4).some(v=>v.coast);
        for(const good of new Set([resource,coast?'fish':'grain',goods[i][(j+1)%4]])) (tc[good]??=[]).push(county);
        names(county,zh[j],en[j]);
        history(county,r.ruler+j,c===1?null:du,j===0?16:c===1?10:3+(i*7+j*11)%7);
        lines.push(`\t\t${county} = {\n\t\t\tcolor = ${color(r,nVar(c,d))}`);
        for(let b=1;b<=4;b++){
          const key=bKey(r,d,c,b),id=first+b,v=positions[id-1];
          const biome=v.alt>14200?'mountains':v.alt>9900?'hills':b===1&&[3,4].includes(i)?'farmlands':
            (id*53+i)%5<3?terrains[i]:['plains','forest','hills','plains','farmlands','drylands','plains','forest'][i];
          const sz=j===0&&b===1?4:c===1&&b===1?3:b===4?1:2;
          let commodity=(b===1?resource:goods[i][b-1]);
          if(commodity==='fish'&&!v.coast)commodity='grain';
          const district=({wood:'forestry',iron:'mine',copper:'mine',silver:'mine'}[commodity]||commodity)+'_district';
          const holding=['castle_holding','city_holding','church_holding','none'][b-1];
          const building=b===3?'religious_community_district':b===2?'urban_housing_district':district;
          const districtLine=(type,lvl=1)=>`\n\t\t\tdistrict = { type = ${type} level = ${lvl} buildings = { } }`;
          const landmark=landmarks.get(id);
          assert.equal(Boolean(landmark),county===r.county&&b===1);
          const slot=landmark?'\n\t\tspecial_district_slot = '+landmark:'';
          const schedule=b===4?'':`\n\t1066.1.1 = {\n\t\tprovince_size = ${sz}${slot}\n\t\tdistricts = {${districtLine(building,sz>2?2:1)}${b===1?districtLine('walls_district'):''}${sz>=3?districtLine('military_district'):''}${sz>=4?districtLine('household_district'):''}${landmark?districtLine(landmark):''}\n\t\t}\n\t}`;
          const prefix=b===1?`\n\tculture = ${r.culture}\n\tfaith = ${r.faith}\n\trite = ${r.faith}`:'';
          province.push(`${id} = { # ${key}${prefix}\n\tholding = ${holding}${schedule}\n}`);
          terrain.push(`${id} = ${biome}`);
          const win=Math.max(0,Math.min(.95,(580-v.y)/720+(v.alt-6800)/30000));
          winter.push(`${id} = { winter_severity_bias = ${win.toFixed(3)} }`);
          lines.push(`\t\t\t${key} = {\n\t\t\t\tprovince = ${id}\n\t\t\t\tcolor = ${color(r,nVar(id,d))}\n\t\t\t}`);
          const suffix=['',v.coast?'码头':'集','潮堂',v.alt>10000?'岭':'庄'][b-1];
          const tail=['',v.coast?' Quay':' Market',' Tidehall',v.alt>10000?' Ridge':' Grange'][b-1];
          names(key,zh[j]+suffix,en[j]+tail);
          loc('PROV'+id,zh[j]+suffix,en[j]+tail);
          v.name=key.toUpperCase();
        }
        lines.push('\t\t}');
      }
      lines.push('\t}');
    }
    lines.push('}');
    land[empire(r)].push(lines.join('\n').replace(/^/gm,'\t'));
  }
  let seas=positions.slice(512);
  for(const v of seas){
    const n=v.id-512;
    v.name='TF_SEA_'+n;
    const area=(v.x>550&&v.x<1510&&v.y>340&&v.y<710)?['沉钟海','Bell Sea']:v.y<250?['冰帆洋','Frostsail Sea']:v.y>756?['曜金洋','Gilded Ocean']:v.x<900?['落日海','Dusk Sea']:['初光洋','Firstlight Ocean'];
    loc('PROV'+v.id,area[0]+' · '+n,area[1]+' '+n);
    winter.push(v.id+' = { winter_severity_bias = 0.0 }');
  }
  put('common/landed_titles/tf_lands.txt',land.map((lines,i)=>`${esp(i)} = {\n\tcolor = ${i?'{ 197 126 55 }':'{ 35 117 136 }'}\n\tcapital = ${realms[i?3:0].county}\n${lines.join('\n')}\n}`).join('\n\n'));
  put('history/titles/tf_coronation.txt',titles.join('\n\n'));
  put('history/provinces/tf_settlements.txt',province.join('\n\n'));
  put('common/province_terrain/00_province_terrain.txt',terrain.join('\n'));
  put('common/province_terrain/01_province_properties.txt',winter.join('\n'));
  put('common/trade/county_potential_trade_goods/tf_trade.txt',Object.entries(tc).map(([good,ids])=>'trade_good_'+good+' = { counties = { '+ids.join(' ')+' } }').join('\n'));
  regions.push('graphical_western = { graphical = yes color = { 77 150 117 } empires = { e_tf_ebb e_tf_flow } }');
  regions.push('world_tf = { empires = { e_tf_ebb e_tf_flow } }');
  loc('world_tf','沉钟诸国','The Bell Kingdoms');
  put('map_data/geographical_regions/tf_regions.txt',regions.join('\n'));
  put('common/bookmarks/groups/tf_groups.txt','bm_group_tf = { default_start_date = 1066.9.15 }');
  loc('bm_group_tf','潮痕纪','Tidefall');
  const book=[];
  for(const side of [0,1]){
    const prefix='bm_tf_'+(side?'east':'west');
    loc(prefix,side?'东岸 · 闸与镜':'西岸 · 火与盐',side?'The East • Sluice and Mirror':'The West • Fire and Salt');
    loc(prefix+'_desc',side?'开闸的人救下了自己的城。谁来为下游沉没的村庄偿命？':'沉城的钟声重回沿岸。船长、矿工与林地的子民都带着旧账赶来。',side?'One gate saved a capital. Who pays for the drowned villages below?':'The bells return. Sailors, miners and foresters come to collect old debts.');
    const chars=[];
    for(const r of realms.filter(a=>empire(a)===side)){
      const i=r.index, key='tf_bm_'+r.id;
      loc(key,r.hero,r.heroEn);loc(key+'_subheading',r.zh+' · '+r.capital,r.en+' • '+r.capitalEn);
      loc(key+'_desc',r.hook+'。退潮后的第七天，一封沾着海盐的信将送到你手里。',
        ['A ship went down on your orders. One passenger has returned with the log.','The woods you set ablaze to hold back an army have yielded a buried bell.','Your father pawned the mines. Three years of wages are due.','A forbidden sluice saved your city and drowned a county.','The plague ship bears the colours of your dead brother.','The hostage you ransomed is an impostor.','You forged the salt charter. A witness is back.','You have returned from exile. Someone is still luring ships onto the rocks.'][i]);
      const [x,y]=centers[i];
      chars.push(`\tcharacter = {
\t\tname = "${key}"
\t\tdynasty = ${9610000+i*1000}
\t\tdynasty_splendor_level = 2
\t\ttype = ${r.sex}
\t\tbirth = ${1066-r.age}.3.12
\t\ttitle = ${r.kingdom}
\t\tgovernment = feudal_government
\t\tculture = ${r.culture}
\t\treligion = ${r.faith}
\t\tdifficulty = "BOOKMARK_CHARACTER_DIFFICULTY_MEDIUM"
\t\thistory_id = ${r.ruler}
\t\tposition = { ${Math.round(x*.9375)} ${Math.round(y*.9375+60)} }
\t\tanimation = personality_honorable
\t}`);
    }
    book.push(`${prefix} = {
\tstart_date = 1066.9.15
\tgroup = bm_group_tf
\tis_playable = yes
\trecommended = yes
${side?'':'\ttest_default = yes\n'}\tweight = { value = ${100-side} }
${chars.join('\n')}
}`);
  }
  loc('bm_tf_roam','无地 · 两盏行灯','Landless · Two Travelling Lights');
  loc('bm_tf_roam_desc','雾港的护船人和回汀的行医者各背着一笔旧债。带上追随者，在营火旁接下七钟的委托。','An escort in Havenport and a healer in Reedhaven owe different debts. Meet the messenger by your campfire.');
  loc('tf_bm_newcomer','自建冒险者','Create an Adventurer');
  loc('tf_bm_newcomer_subheading','一顶帐篷，一张空白的潮图','A tent and a blank chart');
  loc('tf_bm_newcomer_desc','自定出身与营地，从一支小队开始闯荡八国。','Choose a background and lead a band across the eight kingdoms.');
  loc('dynn_tf_newcomer','远行客','Farstrider');
  put('common/dynasties/tf_designer.txt','new_adventurer_dynasty = { name = dynn_tf_newcomer culture = tf_mist }');
  const adventurers=[['cutcord',0,9518001,9618001,'male',1033],['lantern',4,9518002,9618002,'female',1037]];
  const cards=adventurers.map(([key,i,person,family,gender,born])=>{
    const v=positions[64*i];
    return `  character = {
    name = "tf_bm_${key}"
    dynasty = ${family}
    dynasty_splendor_level = 1
    type = ${gender}
    birth = ${born}.3.12
    title = d_tf_${key}
    government = landless_adventurer_government
    culture = ${realms[i].culture}
    religion = ${realms[i].faith}
    difficulty = "BOOKMARK_CHARACTER_DIFFICULTY_MEDIUM"
    history_id = ${person}
    position = { ${Math.round(v.x*.9375)} ${Math.round(v.y*.9375+60)} }
    animation = personality_honorable
  }`;
  });
  book.push(`bm_tf_roam = {
  start_date = 1066.9.15
  is_playable = yes
  group = bm_group_tf
  weight = { value = 98 }
${cards.join('\n')}
  character = {
    name = "tf_bm_newcomer"
    character_design_type = landless_adventurer
    title = k_tf_salt
    dynasty = new_adventurer_dynasty
    dynasty_splendor_level = 1
    government = landless_adventurer_government
    difficulty = "BOOKMARK_CHARACTER_DIFFICULTY_MEDIUM"
    religion = "BOOKMARK_CHARACTER_ANY_FAITH"
    position = { ${Math.round(positions[384].x*.9375)} ${Math.round(positions[384].y*.9375+60)} }
    animation = war_attacker
  }
}`);
  put('common/bookmarks/bookmarks/tf_bookmarks.txt',book.join('\n\n'));
};
