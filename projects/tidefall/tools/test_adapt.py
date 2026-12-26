"""Unit tests for local adaptation. Does not read CK3 or modify saves."""
import unittest
import json
from adapt import ACTIVE_SCHEME, REALMS, SCHEME_FILES, TOOLS, block_end, links, scheme_edits, transform, travel_contract_edits


class AdaptationTest(unittest.TestCase):
    def setUp(self):
        self.names = dict(t=['c_lost'],c=['410'])

    def test_preserves_distant_and_negated_conditions(self):
        before = '''example = {
            trigger = { NOT = { this = character:410 } has_title = title:k_tf_mist }
            effect = { title:c_lost = { holder = { add_gold = 200 } } add_piety = 1 }
            desc = "title:c_lost { this = character:410 }"
            # title:c_lost = { character:410
        }'''
        result = transform('common/on_action/example.txt',before.encode(),self.names).decode('utf-8-sig')
        self.assertEqual(links(result,self.names),[])
        self.assertIn('NOT = { always = no } has_title = title:k_tf_mist',result)
        self.assertIn('add_piety = 1',result)
        self.assertNotIn('add_gold',result)
        self.assertIn('desc = "title:c_lost { this = character:410 }"',result)
        self.assertIn('# title:c_lost = { character:410',result)

    def test_dont_hide_general_decision_or_market(self):
        before = '''become_landless_adventurer_decision = {
            is_shown = { NOT = { this = character:410 } }
            effect = { add_prestige = 20 }
        }
        restore_carthage_decision = {
            is_shown = { has_title = title:c_lost }
            effect = { add_gold = 15 }
        }'''
        data = transform('common/decisions/test.txt',before.encode(),self.names).decode('utf-8-sig')
        self.assertIn('is_shown = { NOT = { always = no } }',data)
        self.assertIn('add_prestige = 20',data)
        self.assertIn('is_shown = { always = no ',data)
        before = b'mpo_find_suitable_merchant_effect = { random_list = { 1 = { title:c_lost = { } } } hidden_effect = { add_gold = 1 } }'
        data = transform('common/scripted_effects/test.txt',before,self.names).decode('utf-8-sig')
        self.assertEqual(data.count('save_scope_as = merchant_origin'),8)
        self.assertIn('hidden_effect = { add_gold = 1 }',data)

    def test_runtime_update_keeps_location_exclusions(self):
        spec=json.loads((TOOLS/'compat-1.21.2.json').read_text(encoding='utf8'))
        self.assertTrue(SCHEME_FILES.keys() <= spec.keys())
        self.assertIn('events/historical_character_events.txt',spec)
        self.assertIn('common/traits/00_traits.txt',spec)
        self.assertIn('common/customizable_localization/00_historical_character_loc.txt',spec)
        self.assertIn('common/artifacts/visuals/00_personal_misc.txt',spec)
        self.assertIn('common/scripted_modifiers/00_scheme_scripted_modifiers.txt',spec)
        self.assertIn('events/activities/hold_court_activity/hold_court_events_general.txt',spec)
        self.assertIn('c_byzantion', spec['events/scheme_events/laamp_base_contract_scheme_events.txt']['t'])
        self.assertEqual(len({k for names in spec.values() for k in names.get('t',[])}),478)
        self.assertEqual(len({k for names in spec.values() for k in names.get('c',[])}),196)
        for rel,names in spec.items():
            self.assertNotEqual(names['sha'],names['out'],rel)

    def test_only_live_scheme_deltas(self):
        before = '''option = {
            # scope:scheme = { change_opportunities = 12 }
            scope:scheme = { add_scheme_progress = @delta }
            scope:scheme = {
                add_scheme_progress = { value = scheme_progress_loss multiply = 2 }
            }
            scope:scheme = { change_opportunities = -1 }
            scope:scheme = { add_opinion = { target = root } }
        }'''
        edits = list(scheme_edits(before))
        self.assertEqual(len(edits),3)
        for start,end,out in edits:
            self.assertIn(ACTIVE_SCHEME,out)
            self.assertIn(before[start:end].partition('{')[2].rpartition('}')[0].strip(),out)
            self.assertEqual(links(out,{}),[])

    def test_scheme_participants_must_be_alive(self):
        rel = 'events/scheme_events/agent_events.txt'
        before = ('scope:scheme = { change_opportunities = 1 }\n'*SCHEME_FILES[rel] +
                  '''if = { limit = { exists = scheme_owner } }
                  scripted_trigger agent_events_2021_valid_competing_agents_trigger = {
                      save_temporary_scope_as = char_temp
                      scope:scheme = { any_scheme_agent_character = { this != scope:char_temp } }
                  }
                  agent_events.2021 = {
                      random_scheme_agent_character = { save_scope_as = agent_1 }
                      random_scheme_agent_character = {
                          limit = { number_of_opposing_traits = { target = scope:agent_1 value >= 2 } }
                          save_scope_as = agent_2
                      }
                  }''')
        out = ' '.join(transform(rel,before.encode(),{}).decode('utf-8-sig').split())
        self.assertIn('is_alive = yes save_temporary_scope_as = char_temp',out)
        self.assertIn('any_scheme_agent_character = { is_alive = yes this != scope:char_temp',out)
        self.assertIn('limit = { is_alive = yes number_of_opposing_traits = { target = scope:agent_1',out)
        owner = b'personal_scheme_base_success_chance_modifiers = { scope:owner = { has_variable_list = supporting_personal_schemes } }'
        out = transform('common/scripted_modifiers/00_scheme_scripted_modifiers.txt',owner,{})
        self.assertIn(b'scope:owner = { is_alive = yes has_variable_list = supporting_personal_schemes }',out)

    def test_grant_and_gratitude_survive_without_contract(self):
        rel = 'events/activities/hold_court_activity/hold_court_events_general.txt'
        before = b'''option = { name = hold_court.6080.a resolve_title_and_vassal_change = scope:change
            scope:6080_count = { add_opinion = { target = root opinion = 30 }
                if = { limit = { government_has_flag = government_is_feudal }
                    vassal_contract_set_obligation_level = { type = title_revocation_rights level = 1 }
                    set_subject_contract_modification_blocked = yes
                }
            }
        }'''
        after = b'''
hold_court.1001 = { save_scope_as = rumormonger
    secret_target ?= scope:rumor_person
    secret_target ?= scope:rumor_person secret_target = {}
    secret_target ?= scope:rumor_person secret_target = {}
    name = hold_court.1001.b }
hold_court.5010 = { scope:peasant = { move_to_pool_at = scope:county.holder.capital_province } }
scripted_effect hold_court_8100_root_effect = { set_relation_guardian = root }
scripted_trigger hold_court_8180_lord_trigger = { liege.culture = { has_innovation = innovation_bannus } }
choice = { # March / 8
    liege.culture = { has_innovation = innovation_bannus } name = hc_8180_contract_var }
'''
        result = transform(rel,before+after,{}).decode('utf-8-sig')
        self.assertEqual(result.count('holder.top_liege != root.top_liege'),2)
        self.assertEqual(result.count('has_variable = historical_margrave'),2)
        self.assertEqual(result.count('secret_target ?= scope:rumormonger'),3)
        self.assertNotIn('secret_target = {',result)
        self.assertIn('NOT = { has_relation_guardian = root }',result)
        self.assertIn('limit = { is_courtier = yes } move_to_pool_at',result)
        prefix,limit = result.split('\nhold_court.1001')[0].split('limit = {')
        self.assertEqual(prefix,before.decode().split('limit = {')[0])
        self.assertEqual(limit.split('}',1)[1],before.decode().split('limit = {')[1].split('}',1)[1])
        self.assertIn('is_vassal_of = root',limit.split('}',1)[0])
        self.assertIn('vassal_contract_obligation_level_can_be_increased = title_revocation_rights',limit.split('}',1)[0])

    def test_wedding_host_inherits_only_outstanding_promises(self):
        before = b'''wedding_update_hosting_variable_effect = {
            set_grand_wedding_betrothal_variables = { PROMISEE = scope:host.var:promised_grand_wedding_to }
            keep_other_effects = yes
        }'''
        out = transform('common/scripted_effects/04_dlc_ep2_wedding_effects.txt',before,{}).decode('utf-8-sig')
        start = out.index('if = { limit = { exists = scope:host.var:promised_grand_wedding_to }')
        self.assertTrue(out[block_end(out,start):].strip().startswith('keep_other_effects'))

    def test_expired_stops_leave_after_cleanup(self):
        data = 'scripted_effect laamp_base_contract_schemes_5661_duel_win_effect = { scope:task_contract = {} this != scope:employer }'
        for n,count,key in [('3301',4,'destinations_processed'),('5661',1,'encounter_tally')]:
            data += '\nlaamp_base_contract_schemes.'+n+' = {\n\timmediate = { '
            data += 'scope:task_contract = {} '*count
            data += '}\n\tafter = { cleanup = yes if = { limit = { scope:task_contract.var:'+key+' >= 1 } } } }'
        for a,b,new in sorted(travel_contract_edits(data),reverse=True):
            data = data[:a]+new+data[b:]
        self.assertEqual(data.count('trigger = { exists = scope:task_contract'),2)
        self.assertEqual(data.count('cleanup = yes if = { limit = { exists = scope:task_contract'),2)
        self.assertEqual(data.count('scope:task_contract ?= {'),6)
        self.assertEqual(links(data,{}),[])

    def test_expired_contract_and_returning_knight(self):
        rel = 'events/scheme_events/laamp_base_learning_contract_events.txt'
        before = b'''
laamp_base_learning_contract_events.4005 = {
    override_background = { }
    trigger = { scope:task_contract = { valid = yes } }
    on_trigger_fail = {
        send_interface_message = { scope:task_contract = { invalidate_contract = yes } }
\t}
}'''
        data = transform(rel,before,{}).decode('utf-8-sig')
        self.assertEqual(data.count('exists = scope:task_contract'),2)
        self.assertIn('limit = { exists = scope:task_contract } send_interface_message',data)
        self.assertEqual(links(data,{}),[])
        rel = 'events/dlc/ep3/ep3_interactions_events.txt'
        before = b'\nep3_interactions_events.0102 = { scope:og_liege ?= { is_alive = yes } }'
        self.assertIn(b'scope:og_liege ?= { is_ruler = yes is_alive = yes }',transform(rel,before,{}))

    def test_iranian_crown_mesh_does_not_change_other_artifacts(self):
        before = b'crown = {\n\ticon = old\n\tasset = { reference = original }\n}\narmor = { asset = other }\n'
        result = transform('common/artifacts/visuals/00_personal_misc.txt',before,{}).decode('utf-8-sig')
        self.assertTrue(result.startswith(before.decode().split('\n}')[0]))
        self.assertIn('trigger = { artifact_use_iranian_unit_visuals_trigger = yes }',result)
        self.assertIn('reference = male_headgear_secular_mena_royalty_01_artifact_entity',result)
        self.assertTrue(result.endswith('\n}\narmor = { asset = other }\n'))
        self.assertEqual(links(result,{}),[])

    def test_war_counters_depend_on_the_loser_without_skipping_the_result(self):
        before = ''
        for winner,loser in (('attacker','defender'),('defender','attacker')):
            before += '''
on_war_won_WINNER = {
    # Add a variable to count recent losses
    if = { # Ignore a quoted or commented closing brace }
        limit = { scope:LOSER = { has_variable = recently_lost_wars } }
        scope:LOSER = {
            save_temporary_scope_value_as = { name = previous value = var:recently_lost_wars }
            remove_variable = recently_lost_wars
            set_variable = { name = recently_lost_wars value = 2 }
        }
    } else = { scope:LOSER = { set_variable = { name = recently_lost_wars value = 1 } } }
    scope:WINNER = { add_prestige = 50 }
}'''.replace('WINNER',winner).replace('LOSER',loser)
        out = transform('common/on_action/war_on_actions.txt',before.encode(),{}).decode('utf-8-sig')
        self.assertEqual(links(out,{}),[])
        for winner,loser in (('attacker','defender'),('defender','attacker')):
            start = out.index('if = { limit = { scope:'+loser+' = { is_alive = yes } }')
            end = block_end(out,start)
            self.assertEqual(out[start:end].count('recently_lost_wars'),5)
            self.assertTrue(out[end:].lstrip().startswith('scope:'+winner+' = { add_prestige = 50 }'))
        before = b'allies_progress_towards_friendship_effect = { limit = { is_target_in_variable_list = { name = joined_as_ally } } }'
        out = transform('common/scripted_effects/00_war_effects.txt',before,{})
        self.assertIn(b'is_alive = yes is_target_in_variable_list',out)

    def test_no_repeat_hook_loan_or_marriage(self):
        examples = [
            ('events/activities/tour_activity/tour_phase_host_a_dinner.txt',
             'name = host_dinner_events.3100.c', 'has_hook_of_type',
             'add_hook = { type = indebted_hook target = scope:stop_host_scope }'),
            ('events/dlc/ep2/wedding_events/ep2_wedding_events.txt',
             'name = ep2_wedding.0151.a', 'is_spouse_of = scope:spouse_2', 'marry = scope:spouse_2'),
            ('common/scripted_effects/00_scripted_effects.txt',
             'set_up_loan_story_effect = { }', 'has_relation_creditor = $LENDER$',
             'set_relation_creditor = { target = $LENDER$ }'),
        ]
        for path,intro,check,effect in examples:
            with self.subTest(path=path):
                before = ('event = { '+intro+' '+effect+' add_piety = 20 }').encode()
                out = transform(path,before,{}).decode('utf-8-sig')
                start = out.index('if = { limit = {')
                end = block_end(out,start)
                self.assertIn('NOT = { '+check,out[start:end])
                self.assertIn(effect,out[start:end])
                self.assertEqual(out[end:],' add_piety = 20 }')
                self.assertEqual(links(out,{}),[])

    def test_route_must_exist_before_charge_and_registration(self):
        before = b'''option = {
            name = gdp_merchant.9021.a
            add_prestige = { subtract = gdp_commission_route_cost_value }
            scope:merchant = { add_prestige = { value = gdp_commission_route_cost_value divide = 2 } }
            commission_merchant_effect = { YEARS = 10 }
        }'''
        out = transform('events/dlc/gdp/gdp_merchant_events.txt',before,{}).decode('utf-8-sig')
        start = out.index('if = { limit = { exists = scope:new_commission_route }')
        self.assertLess(out.index('commission_merchant_effect'),start)
        self.assertEqual(out[start:block_end(out,start)].count('add_prestige'),2)
        before = b'''
commission_merchant_effect = {
    $MERCHANT$ = {
        create_commission_trade_route = { save_scope_as = new_commission_route }
        if = { limit = { exists = scope:new_commission_route } add_trade_route_modifier = { } }
    }
    if = { limit = { is_ai = yes } add_opinion = { } }
    add_to_variable_list = { name = commission_routes target = scope:new_commission_route }
}'''
        out = transform('common/scripted_effects/gdp_merchant_scripted_effects.txt',before,{}).decode('utf-8-sig')
        self.assertEqual(links(out,{}),[])
        self.assertLess(out.index('can_create_commission_trade_route'),out.index('create_commission_trade_route = { save'))
        start = out.rindex('if = { limit = { exists = scope:new_commission_route }')
        part = out[start:block_end(out,start)]
        self.assertIn('add_opinion =',part)
        self.assertIn('name = commission_routes',part)

    def test_historical_descriptions_keep_the_fallback_and_ordinary_jobs(self):
        fallback = 'text = { localization_key = generic_importance fallback = yes }'
        tail = 'DescriptorPositiveStandalone = { } DescriptorNegativeStandalone = { }'
        data = ('HistoricalCharacterDesc = { ' +
                'text = { trigger = { has_variable = old_person } } '*207 + fallback +
                ' }\nHistoricalCharacterJobDesc = { random_valid = yes ' +
                'text = { trigger = { has_trait = diplomat } localization_key = job } '*17 +
                ' }\n'+tail)
        result = transform('common/customizable_localization/00_historical_character_loc.txt',
                           data.encode(),{}).decode('utf-8-sig')
        self.assertNotIn('old_person',result)
        self.assertIn(fallback,result)
        self.assertTrue(result.endswith(tail))
        self.assertEqual(result.count('localization_key = job'),17)
        self.assertEqual(result.count('NOR = {'),17)
        for r in REALMS:
            for suffix in ('bio','job'):
                self.assertEqual(result.count('tf_history_'+r['id']+'_'+suffix),1)


if __name__ == '__main__':
    unittest.main()
