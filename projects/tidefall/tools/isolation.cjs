'use strict';

// Keep general succession, adventurers, holy orders and the generic court actions.
// Replace *entry points* to region-specific setup instead of changing the saved map
// or creating dummy county holders for hard-coded historical references.
module.exports = ({ put, loc, realms }) => {
  for (const file of [
    'gfx/portraits/portrait_modifiers/02_all_developer_characters.txt',
    'gfx/portraits/portrait_modifiers/02_all_historical_characters.txt',
    'events/test_events/debug_portraits.txt',
  ]) put(file, '# Historical character IDs are absent in Tidefall.');

  const historicalEffects = [
    'assign_japanese_house_name_options_effect',
    'create_lombard_league_effect', 'display_who_might_join_lombard_league_effect',
    'setup_tributaries_effect',
    ...['mpo','base','tgp'].flatMap(prefix => [867,1066,1178].map(date=>prefix+'_'+date+'_tributary_setup_effect')),
    'set_up_historical_monastic_orders_effect','set_up_historical_military_orders_effect',
    'spawn_historical_characters_effect', 'pam_apply_great_schism_creation_effect',
  ];
  // Every legend type invokes this effect on start. Only the eight founding
  // oaths have a matching ancestor and kingdom in the replacement seed file.
  const records=realms.map((r,i)=>`  ${i?'else_if':'if'} = {
    limit = {
      has_legend_chronicle = ancestral_glory
      legend_owner.dynasty ?= dynasty:${9610000+r.index*1000}
      legend_property:ancestor ?= character:${r.ruler+300}
      legend_property:title ?= title:${r.kingdom}
    }
    set_global_variable = { name = tf_founder_${r.id}_started value = yes }
  }`);
  put('common/scripted_effects/zz_tf_legacy.txt',
    historicalEffects.map(name=>name+' = { }').join('\n')+
    '\nmark_historical_legend_as_done = {\n'+records.join('\n')+'\n}');

  const politicalTests = ['has_lombard_league_title_trigger',
    ...[1066,1178].flatMap(year=>['titles_should_be_guelph','titles_should_be_ghibelline',
      'variable_allegiance_titles'].map(name=>year+'_'+name+'_trigger'))];
  put('common/scripted_triggers/zz_tf_legacy.txt',
    politicalTests.map(name=>name+' = { always = no }').join('\n'));

  // The Byzantine fleet decision dereferences a non-existent county even for
  // non-Greek AI rulers. Disable that decision only. Keep all general EP3 actions.
  put('common/decisions/dlc_decisions/zz_tf_legacy.txt', `prepare_greek_fire_dromons_decision = {
    picture = { reference = "gfx/interface/illustrations/decisions/decision_realm.dds" }
    decision_group_type = roman
    is_shown = { always = no }
    ai_check_interval = 0
    effect = { }
    ai_will_do = { base = 0 }
  }`);

  // Match the stock ancestral chronicle's required ancestor and title scopes.
  // This optional layer never gates the eight-family ledger or the sea campaign.
  const legends = realms.map(r => {
    const key='tf_founder_'+r.id;
    const house=9610000+r.index*1000;
    loc(key, r.capital+'的开国誓言','Oath of '+r.capitalEn);
    loc(key+'_desc',r.zh+'的后人把先王的故事从'+r.capital+'带到了海岸各地。',
      'The heirs of '+r.en+' carry their founder’s story from '+r.capitalEn+' to the coast.');
    return `${key} = {
    type = legitimizing
    quality = famed
    is_shown = {
      has_dlc_feature = legends
      dynasty = dynasty:${house}
      exists = character:${r.ruler+300}
      NOT = { has_global_variable = ${key}_started }
    }
    is_valid = { prestige_level >= high_prestige_level }
    chronicle = ancestral_glory
    chronicle_properties = {
      ancestor = character:${r.ruler+300}
      title = title:${r.kingdom}
    }
}`;
  });
  // CK3's war-on-actions track the holy_warrior seed by its database key.
  legends.push(`holy_warrior = {
    type = heroic
    quality = famed
    is_shown = { has_dlc_feature = legends has_trait = crusader_king }
    is_valid = { is_landed = yes }
    chronicle = holy_warrior
    chronicle_properties = { ancestor = root religion = root.religion }
  }
  holy_site = {
    type = holy
    quality = famed
    is_shown = {
      has_dlc_feature = legends
      religion = religion:tf_mother_religion
      faith = { any_holy_site_barony = { county.holder ?= root } }
    }
    is_valid = { piety_level >= very_high_piety_level }
    chronicle = saintly_location
    chronicle_properties = { location = root.location religion = root.religion faith = root.faith }
  }`);
  put('common/legends/legend_seeds/00_legend_seeds.txt',legends.join('\n\n'));
};
