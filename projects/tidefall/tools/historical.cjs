'use strict';

// These files serve only the historical starts or vanilla test fixtures. Keep
// general actions in mixed files. Those get local, version-checked edits instead.
module.exports=({put,realms})=>{
  put('events/bookmark_events.txt', 'namespace = bookmark\nbookmark.0003 = { type = character_event hidden = yes trigger = { always = no } }');
  put('events/dlc/tgp/tgp_genpei_character_events.txt','# The Genpei War has no participants in Tidefall.');
  put('common/decisions/dlc_decisions/tgp/tgp_silk_road_decisions.txt',String.raw`visit_silk_road_market_decision = {
    picture = { reference = "gfx/interface/illustrations/decisions/decision_realm.dds" }
    decision_group_type = major
    is_shown = { always = no }
    ai_check_interval = 0
    effect = { }
    ai_will_do = { base = 0 }
  }`);
  // CK3 includes script fixtures in debug initialization. The historical
  // scenarios require realms, religions and rulers that never existed here.
  put('tests/dynasty_links_tests.txt',realms.map(r=>`tf_founder_${r.id} = {
    name = "Tidefall: ${r.en} ruling dynasty"
    character_target = ${r.ruler}
    assert = { has_dynasty = yes }
    expect = { dynasty.dynasty_founder = character:${r.ruler+300} }
  }`).join('\n'));
  put('tests/000_wars.txt',realms.map((r,i)=>{
    const other = realms[(i+1)%realms.length];
    return `tf_border_claim_${r.id} = {
    name = "Tidefall: claim a foreign county in ${other.en}"
    character_target = ${r.ruler}
    assert = {
      has_title = title:${r.kingdom}
      NOT = { has_title = title:${other.county} }
      NOT = { has_claim_on = title:${other.county} }
    }
    effect = { add_pressed_claim = title:${other.county} }
    expect = {
      has_claim_on = title:${other.county}
      title:${other.county}.holder = character:${other.ruler}
    }
  }`;
  }).join('\n'));
};
