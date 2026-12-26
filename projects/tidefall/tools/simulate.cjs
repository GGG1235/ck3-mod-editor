'use strict';
// Prepare a *separate* observer installation. Never rewrite the candidate package.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const realms=require('./realms.json');
const mode=process.argv[2];
assert(/^(observer|campaign|world|(?:voyage|observe|gfx)\d*)$/.test(mode));
const works=process.argv[3]==='--works';
assert(!works || mode.startsWith('voyage'));
const work=path.join(__dirname,'..','work');
const src=path.join(work,'ready'), dir=path.join(work,mode);
fs.mkdirSync(dir,{recursive:true});
fs.cpSync(path.join(src,'mod'),path.join(dir,'mod'),{recursive:true});
fs.copyFileSync(path.join(src,'dlc_load.json'),path.join(dir,'dlc_load.json'));
const mod=path.join(dir,'mod','tidefall');
const write=(rel,text)=>fs.writeFileSync(path.join(mod,rel),'\ufeff'+text.trim()+'\n','utf8');
const read=rel=>fs.readFileSync(path.join(mod,rel),'utf8').replace(/^\ufeff/,'');
if (mode.startsWith('gfx')||mode.startsWith('observe')||mode==='world') {
  console.log('Observer copy prepared with unmodified scripts');
  process.exit(0);
}
// In this isolated run AI stands in for a player. Only input (birthright selection,
// first interview and votes) and tracing are altered. Leave rewards and delays intact.
// Hands-off observers skip the human lobby. Schedule the same test cases at
// history initialization instead, with the first dispatch still delayed 7 days.
let actions=read('common/on_action/tf_sea_on_actions.txt').replace('on_game_start_after_lobby =','on_game_start =');
const starts=[...realms,{ruler:9518001},{ruler:9518002}].map((r,i)=>`character:${r.ruler} = {
  add_gold = 65
  ${works && i<8 ? 'trigger_event = { on_action = tf_qa_build_'+r.id+'_2 days = 1 }' : ''}
  ${works && i<8 ? 'trigger_event = { on_action = tf_qa_legend_'+r.id+' days = 35 }' : ''}
  ${works && [0,1,3].includes(i) ? 'trigger_event = { on_action = tf_qa_rite days = 650 }' : ''}
  add_character_flag = tf_test_hearing_${[3,2,4,0,1,3,0,1,4,3][i]}
  trigger_event = { on_action = tf_concord_invitation days = 120 }
  ${i<8?realms.map(q=>'if = { limit = { has_access_to_maa = tf_maa_'+q.id+' } debug_log = "TFACCESS '+r.id+' '+q.id+'" }').join('\n  '):''}
  add_character_flag = tf_test_vote_${i>=8 ? 3 : i%4}
  trigger_event = { id = tf_sea.1 days = 7 }
  trigger_event = { id = tf_talent.${2*(i%8)+1} days = 12 }
  trigger_event = { id = tf_talent.${2*(i%8)+2} days = 17 }
  trigger_event = { id = tf_pedigree.${10+i%8} days = 21 }
  trigger_event = { id = tf_pedigree.${20+i%8} days = 26 }
  ${i>=8?'trigger_event = { id = tf_caravan.'+(i+2)+' days = 3 }':''}
  ${i>=8?'trigger_event = { id = tf_road.'+(i===8?1:5)+' days = 4 }':''}
}`).join('\n');
actions=actions.replace(/every_player = \{[\s\S]*?\n\t\t\}/,starts);
// These tests run only in the separate voyage copy. Use the construction
// trigger and the holder's queue rather than injecting a finished building.
if (works) {
  actions+='\n\ntf_qa_rite = { effect = { save_scope_as = founder rite_growth_create_rite_effect = { DIVERGENCE = 35 INCLUDE_UNKNOWN = yes OVERRIDE_TENETS_FIRST = yes } if = { limit = { exists = scope:new_rite } debug_log = "TF_NEW_RITE" } } }\n';
  for (const {id,index,ruler,kingdom} of realms) {
    actions+=`
tf_qa_legend_${id} = {
  trigger = { has_dlc_feature = legends }
  effect = {
    create_legend = {
      type = legitimizing
      quality = famed
      chronicle = ancestral_glory
      properties = { ancestor = character:${ruler+300} title = title:${kingdom} }
    }
    if = { limit = { has_global_variable = tf_founder_${id}_started } debug_log = "TF_LEGEND ${id}" }
  }
}
`;
    for (const n of [2,3]) {
      const building='tf_landmark_'+id+'_0'+n;
      actions+=`
tf_qa_build_${id}_${n} = {
  effect = {
    ${n===2?'add_gold = 500':'if = { limit = { gold < 400 } add_gold = 400 }'}
    province:${1+index*64} = {
      if = {
        limit = { has_building = tf_landmark_${id}_0${n-1} can_start_building_construction_for_owner = ${building} }
        debug_log = "TF_WORKS ${id} ${n}"
        start_building_construction_for_holder = ${building}
      }
      else_if = {
        limit = { current_year < 1075 NOT = { has_building_or_higher = ${building} } }
        root = { trigger_event = { on_action = tf_qa_build_${id}_${n} days = 3 } }
      }
      else = { debug_log = "TF_BLOCKED ${id} ${n}" }
    }
    ${n===2?'trigger_event = { on_action = tf_qa_build_'+id+'_3 days = 405 }':''}
  }
}
`;
    }
  }
}
assert(actions.includes('tf_test_vote_0'));
write('common/on_action/tf_sea_on_actions.txt',actions);
const gateFile='common/scripted_triggers/tf_concord.txt';
write(gateFile,read(gateFile).replace('is_ai = no','is_ai = yes'));
for (const [name,rel] of [['tf_concord','events/tf_schism.txt'],['tf_sea','events/tf_sea_events.txt'],['tf_talent','events/tf_talent_events.txt'],['tf_pedigree','events/tf_pedigree.txt'],['tf_caravan','events/tf_wanderers.txt'],['tf_road','events/tf_road.txt']]) {
  const data=name==='tf_caravan' ? read(rel).replaceAll('trigger = { is_ai = no','trigger = { is_ai = yes') : read(rel).replaceAll('is_ai = no','is_ai = yes');
  const script=data.replace(/^tf_\w+\.(\d+) = \{[\s\S]*?^\}/gm,(event,n)=>{
    const id=+n;
    let index=0;
    const size=event.match(/^\s*option = \{/gm)?.length || 0;
    return event.replace(/(\boption = \{\s*name = (?:\{[^\n]+|[\w.]+))/g,line=>{
      const i=index++;
      let chance=1;
      if(name==='tf_concord') {
        if(id<10) chance='0 modifier = { add = 100 has_character_flag = tf_test_hearing_'+i+' }';
        else if(id===13) chance=+(i>0);
        else chance=+(i===0);
      }
      if(name==='tf_talent') chance=+(i===(id%2?0:1));
      if(name==='tf_pedigree') chance=+(i===size-1);
      if(name==='tf_road') chance=+(i===2);
      if(name==='tf_sea' && id>=10 && id<18) chance=+(i===2);
      if(name==='tf_sea' && id===18) chance=i<2 ? '0 modifier = { add = 100 this = character:'+(9518001+i)+' }' : 0;
      if(name==='tf_sea' && id>=210 && id<=280 && id%10===0) {
        chance='0 modifier = { add = 100 has_character_flag = tf_test_vote_'+i+' }';
        if(i===0 && id!==280)chance+=' modifier = { add = 100 has_character_flag = tf_test_vote_3 }';
      }
      return line+'\n\t\tai_chance = { base = '+chance+' }\n\t\tdebug_log = "TFCHECK '+name+'.'+id+' choice '+i+'"';
    });
  });
  assert(script.includes('TFCHECK'));
  write(rel,script);
}
console.log('Test-only campaign prepared at',dir);
