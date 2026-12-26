"""CK3 local compatibility pass. Inputs always come from the user's game directory.
Only the compact transformation manifest, not adapted game files, is portable.
"""
from pathlib import Path
from hashlib import sha256
import json
import re

TOOLS = Path(__file__).resolve().parent
TOKEN = re.compile(r'#[^\n]*|"(?:\\.|[^"\\])*"|!=|\?=|<=|>=|==|[{}=<>]|[^\s#{}"=<>!?]+|[!?]')
LINK = re.compile(r'\b(?:title:([cb]_[\w&-]+)|character:([\w-]+))')
OPS = {'=', '!=', '?=', '<', '>', '>=', '<=', '=='}


class Node:
    __slots__ = ('key', 'op', 'value', 'start', 'end', 'parent')
    def __init__(self, key, op, value, start, end, parent):
        self.key, self.op, self.value = key, op, value
        self.start, self.end, self.parent = start, end, parent

    def path(self):
        return self.parent.path()+[self] if self.parent else [self]


def links(source, names, gates=None):
    """Only retain the ancestry of code tokens that reference a missing database row."""
    stack, found = [], []
    before = last = None
    for token in TOKEN.finditer(source):
        value = token[0]
        if value[0] == '#':
            continue
        if value == '}':
            node = stack.pop()
            node.end = token.end()
            before = last = None
            continue
        if value == '{' or (last and last[0] in OPS):
            assign = before and last and last[0] in OPS
            key = before[0] if assign else ''
            node = Node(key, last[0] if assign else '', value,
                        before.start() if assign else token.start(), token.end(), stack[-1] if stack else None)
            if value == '{':
                stack.append(node)
            if gates is not None and len(stack) == 2 and key in ('is_shown','trigger'):
                gates.setdefault((stack[0].start,key),token.end())
            for part in (key, value):
                if ':' in part and not part.startswith('"'):
                    for m in LINK.finditer(part):
                        if m[1] in names.get('t', []) or m[2] in names.get('c', []):
                            found.append((node, m[0]))
            before = last = None
            continue
        before, last = last, token
    assert not stack, stack[-1].key
    return found


# A missing comparison evaluates false, keeping NOT, OR and sibling tests intact.
# Effects on a removed scope have no recipient. Remove the entire operation,
# never redirect a historical grant, execution or war to an eight-coast ruler.
CONDITIONS = set("""
    trigger limit alternative_limit modifier OR AND NOR NAND NOT Not trigger_if trigger_else_if
    possible happened is_shown is_valid can_start_planning ai_potential can_construct_potential
    is_valid_showing_failures_only can_start_showing_failures_only is_location_valid potential_county
    assert expect
""".split())
DROP_COMMAND = set("""
    set_realm_capital set_capital_county set_designated_heir set_coa add_pressed_claim
    add_unpressed_claim set_de_jure_liege_title add_courtier add_visiting_courtier
    move_domicile move_to_pool_at copy_inheritable_appearance_from pan_camera_to_title
    fire_councillor get_title subtract add left_icon right_icon right_portrait
""".split())
GENERAL_DECISIONS = set("""
    diarch_attempt_to_overthrow_liege scrape_the_barrel_decision hold_court_decision
    petition_liege_decision pay_homage_decision petition_ceremonial_liege_decision
    legend_demand_fealty exoticise_a_grand_hall_decision introduce_a_new_fashion_at_court_decision
    admin_confirmation_decision convert_to_administrative_decision change_state_faith adopt_state_faith
    become_landless_adventurer_decision
""".split())
OLD_EVENTS = re.compile(
    r'^(?:ep3_laamps\.(?:59[0-9]{2}|60[0-2]\d|700[1-4])|ep3_emperor_yearly\.2000|'
    r'yearly\.4091|legend_debug\.0001|major_decisions\.2001|easteregg_event\.0001|'
    r'(?:fp3_story_cycle_zanj_rebellion_events|ep3_story_cycle_violet_poet|ep3_story_cycle_harrying|'
    r'hasan_sabbah|slavic_rite|mpo_temujin_flavor|mpo_jamukha_flavor|tgp_silk_road_events|'
    r'blotsven|heresy_historical|tutorial|cid)\.\d+)$')
OLD_EFFECTS = {
    'try_to_set_up_lombard_league_with_effect', 'create_lombard_league_effect',
    'display_who_might_join_lombard_league_effect', 'spawn_temujin_character_effect',
    'spawn_temujins_court_effect', 'give_temujin_land_effect',
    'spawn_zanj_leader_character_effect', 'spawn_zanj_representative_character_effect'
}
REALMS = json.loads((TOOLS/'realms.json').read_text(encoding='utf8'))
MERCHANTS = "random_list = {\n" + ''.join(
    f"    1 = {{ modifier = {{ add = title:{r['county']}.prosperity_level }} "
    f"title:b_tf_{r['id']}_1_1_1 = {{ save_scope_as = merchant_origin }} }}\n"
    for r in REALMS) + "}"


def change(rel, source, node):
    path = node.path()
    root, branch = path[0], path[1]
    key, parent = root.key, node.parent
    parents = {a.key for a in path[1:-1]}
    if key == 'mpo_find_suitable_merchant_effect':
        assert branch.key == 'random_list'
        return branch, MERCHANTS
    if key.startswith('great_holy_war_target_kingdom_weight') and parent.key == 'squared_distance':
        # Retain the landed head-of-faith distance calculation. No historical
        # fallback city exists when a faith has no landed head.
        return parent, 'always = no'
    if key in OLD_EFFECTS:
        return root, key+' = { }'
    if key in ('major_decisions.2001','legend_debug.0001','yearly.4091','easteregg_event.0001'):
        return root, key+' = { type = character_event hidden = yes trigger = { always = no } }'
    if rel.startswith('common/culture/creation_names/'):
        return root, ''
    if 'setup_scope' in parents and branch.key == 'text':
        return branch, ''
    if key == 'historical_artifacts.0023' and node.key == 'OWNER':
        return parent, ''
    if parent.key in ('add_artifact_title_history', 'add_artifact_history', 'history'):
        return parent, ''
    if node.key == 'target' and parent.key == 'squared_distance':
        return parent, 'always = no'
    if node.key in ('TARGET_COUNTY','LOCATION','HASAN','TITLE','CHARACTER','TARGET'):
        return parent, 'always = no' if 'limit' in parents else ''
    if key.endswith('_trigger') or parents & CONDITIONS or rel.startswith('common/scripted_triggers/'):
        return node, 'always = yes' if node.op == '!=' else 'always = no'
    if node.key in ('character','target','holder','target_title','value','destination','location'):
        return parent, ''
    if node.key in DROP_COMMAND or node.key.startswith(('character:','title:')):
        return node, ''
    raise ValueError((rel,key,parents,node.key,node.value))


SCHEME_FILES = {
    'events/scheme_events/agent_events.txt': 8,
    'events/scheme_events/fabricate_hook_scheme/fabricate_hook_ongoing_events.txt': 3,
    'events/scheme_events/intrigue_scheme_ongoing_events.txt': 23,
    'events/scheme_events/befriend_scheme/befriend_ongoing_events.txt': 59,
    'events/dlc/gdp/gdp_merchant_trade_opportunity_events.txt': 12,
}

# A delayed event can still have its target and owner after the campaign ends.
# Match by instance, not type or target. A restarted scheme is a different one.
ACTIVE_SCHEME = 'exists = scheme_owner scheme_owner = { any_scheme = { this = scope:scheme } }'
SCHEME_DELTA = re.compile(
    r'scope:scheme \??= \{\s*((?:change_opportunities|add_scheme_progress)\s*=\s*'
    r'(?:[@\w-]+|\{[^{}]*\}))\s*\}')


def scheme_edits(text):
    for m in SCHEME_DELTA.finditer(text):
        if text[text.rfind('\n',0,m.start())+1:m.start()].strip():
            continue  # Only whole commands, never inline comments or quoted examples.
        yield m.start(), m.end(), ('scope:scheme ?= { if = { limit = { '+ACTIVE_SCHEME+' } '+
                                   m[1]+' } }')


def historical_edits(rel, text):
    """Keep the same generic fallbacks and all unrelated descriptions."""
    if rel == 'common/traits/00_traits.txt':
        base = text.index('\nhistorical_character = {')
        pos = text.index('triggered_desc = {',base)
        end = text.index('desc = generic_importance',pos)
        assert text[pos:end].count('desc = historical_character.') == 206
        yield pos, end, ''.join(
            'triggered_desc = { trigger = { exists = this has_trait = tf_mark_'+r['id']+
            ' } desc = tf_history_'+r['id']+'_bio }\n\t\t\t' for r in REALMS)
    if rel == 'common/customizable_localization/00_historical_character_loc.txt':
        pos = text.index('text = {',text.index('HistoricalCharacterDesc = {'))
        end = text.rindex('text = {',pos,text.index('localization_key = generic_importance',pos))
        assert text[pos:end].count('has_variable = ') == 207
        def entries(suffix):
            return ''.join('text = { trigger = { has_trait = tf_mark_'+r['id']+
                           ' } localization_key = tf_history_'+r['id']+'_'+suffix+' }\n\t'
                           for r in REALMS)
        yield pos, end, entries('bio')
        pos = text.index('text = {',text.index('HistoricalCharacterJobDesc = {'))
        end = text.index('DescriptorPositiveStandalone = {',pos)
        # The vanilla selector is random_valid. Exclude marked rulers from
        # ordinary jobs so that their own epithet always wins the roll.
        jobs = text[pos:end]
        assert jobs.count('trigger = {') == 17
        exclude = ' NOR = { '+' '.join('has_trait = tf_mark_'+r['id'] for r in REALMS)+' }'
        yield pos, end, entries('job')+jobs.replace('trigger = {','trigger = {'+exclude)
    if rel == 'events/historical_character_events.txt':
        # Only the removed historical birth database calls event 1.
        # Event 2 handles ordinary religious inspiration outcomes.
        pos = text.index('historical_char_creation_events.1 = {')
        end = text.index('historical_char_creation_events.2 = {',pos)
        yield pos, end, ('historical_char_creation_events.1 = { type = character_event '
                         'hidden = yes trigger = { always = no } }\n\n')
    if rel == 'common/casus_belli_types/00_event_war.txt':
        # Without Raiktor only the existing fallback conquest is possible.
        pos = text.index('has_variable = raiktor',text.index('\nraiktor_conquest_cb = {'))
        yield pos, pos+len('has_variable = raiktor'), 'always = no'
    if rel == 'gfx/portraits/portrait_modifiers/03_headgear_religious.txt':
        pos = text.index('pam_hildegard_crown = {')
        end = text.index('pam_female_ruler_clergy_crown = {',pos)
        yield pos, end, ''


def court_edits(text):
    # The guest filter's temporary scope ends before the secret is drawn.
    # Use the saved guest for the draw and both payment/seduction outcomes.
    start = text.index('save_scope_as = rumormonger',text.index('\nhold_court.1001 = {'))
    end = text.index('name = hold_court.1001.b',start)
    part = text[start:end]
    assert part.count('scope:rumor_person') == 3 and part.count('secret_target = {') == 2
    yield start, end, part.replace('scope:rumor_person','scope:rumormonger').replace(
        'secret_target = {','secret_target ?= {')
    # An existing guardian still gets the rest of the fosterage event.
    effect = 'set_relation_guardian = root'
    pos = text.index(effect,text.index('scripted_effect hold_court_8100_root_effect = {'))
    yield pos, pos+len(effect), 'if = { limit = { NOT = { has_relation_guardian = root } } '+effect+' }'
    # Mirror special_contract_march.is_valid at both eligibility and selection.
    # The prospective subject is a direct vassal of the court's root.
    start = text.index('scripted_trigger hold_court_8180_lord_trigger = {')
    end = text.index('name = hc_8180_contract_var',text.index('# March / 8',start))
    gates = list(re.finditer(r'liege\.culture = \{\s*has_innovation = innovation_bannus\s*\}',text[start:end]))
    assert len(gates) == 2
    for gate in gates:
        pos = start + gate.end()
        yield pos, pos, (' OR = { vassal_contract_has_flag = has_march_contract '
                         'primary_title = { has_variable = historical_margrave } '
                         'any_sub_realm_county = { any_neighboring_county = { holder.top_liege != root.top_liege } } }')


def block_end(text, start):
    """End of one Clausewitz block, ignoring commented or quoted braces."""
    depth = 0
    for token in TOKEN.finditer(text, start):
        if token[0] == '{':
            depth += 1
        elif token[0] == '}':
            depth -= 1
            if not depth:
                return token.end()
    raise ValueError('Expected complete script block at '+str(start))


def war_edits(rel, text):
    # A war's outcome can kill its former leader before the on_action runs.
    # Test the individual character, not the entire war. A surviving ally can
    # still claim their contract and all unrelated victory effects still run.
    if rel == 'common/on_action/war_on_actions.txt':
        for winner,loser in (('attacker','defender'),('defender','attacker')):
            start = text.index('on_war_won_'+winner+' = {')
            pos = text.index('if = {',text.index('# Add a variable to count recent losses',start))
            end = block_end(text,text.index('else = {',block_end(text,pos)))
            assert text[pos:end].count('recently_lost_wars') == 5
            assert 'scope:'+loser+' = {' in text[pos:end]
            yield pos, end, ('if = { limit = { scope:'+loser+' = { is_alive = yes } }\n\t\t\t'+
                             text[pos:end]+'\n\t\t}')
    if rel == 'common/scripted_effects/03_dlc_fp2_scripted_effects.txt':
        # Both the existence query and the payout/cleanup iterator.
        for key in ('war_pay','invalidated'):
            start = text.index('fp2_contract_assistance_'+key+'_effect = {')
            hits = list(re.finditer('has_variable = owed_contract_assistance_war',
                                    text[start:block_end(text,start)]))
            assert len(hits) == 2
            for m in hits:
                pos = start+m.start()
                yield pos,pos,'is_alive = yes '
    if rel == 'common/scripted_effects/07_dlc_ep3_scripted_effects.txt':
        start = text.index('war_task_contracts_completion_effect = {')
        for side in ('attacker','defender'):
            m = re.search(r'primary_'+side+r' = \{\s*(has_variable = valuable_prisoners)',
                          text[start:block_end(text,start)])
            assert m
            pos = start+m.start(1)
            yield pos,pos,'is_alive = yes '
    if rel == 'common/scripted_effects/00_war_effects.txt':
        start = text.index('allies_progress_towards_friendship_effect = {')
        pos = text.index('is_target_in_variable_list = {',start,block_end(text,start))
        yield pos,pos,'is_alive = yes '


def commission_edits(rel, text):
    # The engine can reject a projected route at creation. A failed projection
    # must not cost the issuer prestige, reward the merchant, or record a route.
    if rel == 'events/dlc/gdp/gdp_merchant_events.txt':
        start = text.index('name = gdp_merchant.9021.a')
        pos = text.index('add_prestige = {',start)
        create = text.index('commission_merchant_effect = {',pos)
        end = block_end(text,create)
        assert text[pos:create].count('gdp_commission_route_cost_value') == 2
        yield pos,end,(text[create:end]+'\n\t\t\t\tif = { limit = { exists = scope:new_commission_route }\n\t\t\t\t\t'+
                       text[pos:create]+'}')
    if rel == 'common/scripted_effects/gdp_merchant_scripted_effects.txt':
        start = text.index('\ncommission_merchant_effect = {')
        end = block_end(text,start)
        pos = text.index('create_commission_trade_route = {',start,end)
        done = block_end(text,pos)
        yield pos,done,('if = { limit = { exists = scope:new_commission_route } '
                        'clear_saved_scope = new_commission_route }\n\t\t'
                        'if = { limit = { can_create_commission_trade_route = { '
                        'primary_good = $GOOD$ destination = $DEST$ } }\n\t\t\t'+text[pos:done]+'\n\t\t}')
        pos = text.index('if = {',text.index('add_trade_route_modifier = {',done,end),end)
        assert 'add_opinion =' in text[pos:end] and 'name = commission_routes' in text[pos:end]
        yield pos,end-1,('if = { limit = { exists = scope:new_commission_route }\n\t\t'+
                         text[pos:end-1]+'\t}\n')


def travel_contract_edits(text):
    # Delayed stops can outlive the assignment. Recheck at entry and before
    # reading the counters again after an option, without skipping cleanup.
    for event,counter,count in (('3301','destinations_processed',4),('5661','encounter_tally',1)):
        start = text.index('\nlaamp_base_contract_schemes.'+event+' = {')
        end = block_end(text,start)
        assert '\n\ttrigger = {' not in text[start:end]
        pos = text.index('immediate = {',start,end)
        condition = 'exists = scope:task_contract'
        if event == '5661':
            condition += ' exists = scope:employer scope:employer = { is_alive = yes }'
        yield pos,pos,'trigger = { '+condition+' }\n\t'
        hits = list(re.finditer(r'scope:task_contract = \{',text[pos:end]))
        assert len(hits) == count
        for hit in hits:
            yield pos+hit.start(),pos+hit.end(),'scope:task_contract ?= {'
        pos = text.index('scope:task_contract.var:'+counter,text.index('\n\tafter = {',start,end),end)
        yield pos,pos,'exists = scope:task_contract '
    start = text.index('scripted_effect laamp_base_contract_schemes_5661_duel_win_effect = {')
    end = block_end(text,start)
    pos = text.index('scope:task_contract = {',start,end)
    yield pos,pos+len('scope:task_contract = {'),'scope:task_contract ?= {'
    pos = text.index('this != scope:employer',start,end)
    yield pos,pos,'exists = scope:employer scope:employer = { is_alive = yes } '


def runtime_edits(rel, text):
    """Preserve general AI contracts, disease, trade and scheme mechanics."""
    yield from historical_edits(rel,text)
    yield from war_edits(rel,text)
    yield from commission_edits(rel,text)
    if rel == 'common/scripted_effects/04_dlc_ep2_wedding_effects.txt':
        # The ceremony may already have cleared the promise when the host
        # dies. Do not restart an expired deadline. Keep the host transition.
        start = text.index('wedding_update_hosting_variable_effect = {')
        pos = text.index('set_grand_wedding_betrothal_variables = {',start)
        end = block_end(text,pos)
        assert 'PROMISEE = scope:host.var:promised_grand_wedding_to' in text[pos:end]
        yield pos,end,('if = { limit = { exists = scope:host.var:promised_grand_wedding_to } '+
                       text[pos:end]+' }')
    if rel.endswith('/feast_default_events.txt'):
        pos = text.index('NOT = { exists = local_var:had_6101 }',text.index('\nfeast_default.6101 = {'))
        yield pos,pos,'exists = scope:activity '
    if rel.endswith('/diplomacy_family_events.txt'):
        pos = text.index('set_relation_potential_friend = scope:spouse',text.index('\ndiplomacy_family.2410 = {'))
        end = pos+len('set_relation_potential_friend = scope:spouse')
        yield pos,end,('if = { limit = { NOR = { has_relation_potential_friend = scope:spouse '
                       'has_relation_friend = scope:spouse } } '+text[pos:end]+' }')
    if rel == 'common/character_interactions/00_vassal_interactions.txt':
        start = text.index('\ncreate_claimant_faction_against_interaction = {')
        create = text.index('\n\t\t\t\tcreate_faction = {',start,block_end(text,start))
        pos = text.index('joined_faction = {',block_end(text,create))
        end = block_end(text,text.index('if = {',block_end(text,pos)))
        assert 'trigger_event = faction_invitation.0001' in text[pos:end]
        yield pos,end,'if = { limit = { exists = joined_faction } '+text[pos:end]+' }'
    if rel == 'common/scripted_effects/07_dlc_ep3_scripted_effects.txt':
        # Leave the adventurer's local cleanup outside this guard.
        start = text.index('laamp_as_mercenary_payout_effect = {')
        pos = text.index('var:joined_as_mercenary = {',start)
        end = block_end(text,text.index('every_in_list = {',pos))
        assert 'name = hired_mercenaries' in text[pos:end]
        yield pos,end,('if = { limit = { exists = var:joined_as_mercenary '
                       'var:joined_as_mercenary = { is_alive = yes } } '+text[pos:end]+' }')
    if rel == 'events/dlc/fp3/fp3_clan_events_hugo.txt':
        start = text.index('fp3_clan.3000 = {')
        pos = text.index('house = { any_house_member = { is_bad_tulip_stealing_child = yes } }',start)
        yield pos,pos,'exists = house '
    if rel == 'common/scripted_modifiers/01_bp1_scripted_modifiers.txt':
        # A house may exist without a current head. Leave other feud bonuses intact.
        for modifier in ('agent','success','title'):
            title = modifier == 'title'
            name = 'title_hostile_scheme_success' if title else 'hostile_scheme_'+modifier
            start = text.index('house_feud_'+name+'_modifier = {')
            target = 'scope:target.'+('holder.' if title else '')+'house.house_head'
            pos = text.index('has_opinion_modifier = {',start,block_end(text,start))
            assert 'target = '+target in text[pos:block_end(text,pos)]
            yield pos,pos,'exists = '+target+' '
    if rel == 'events/dlc/ep2/wedding_events/ep2_wedding_events.txt':
        # Spouses sometimes already married between the promise and ceremony.
        # Keep the ceremony, memories, and transition in that case.
        pos = text.index('marry = scope:spouse_2',text.index('name = ep2_wedding.0151.a'))
        end = pos+len('marry = scope:spouse_2')
        yield pos,end,('if = { limit = { NOT = { is_spouse_of = scope:spouse_2 } } '+
                       text[pos:end]+' }')
    if rel == 'events/activities/tour_activity/tour_phase_host_a_dinner.txt':
        pos = text.index('add_hook = {',text.index('name = host_dinner_events.3100.c'))
        end = block_end(text,pos)
        assert 'type = indebted_hook' in text[pos:end] and 'target = scope:stop_host_scope' in text[pos:end]
        yield pos,end,('if = { limit = { can_add_hook = { type = indebted_hook target = scope:stop_host_scope } '
                       'NOT = { has_hook_of_type = { type = indebted_hook target = scope:stop_host_scope } } } '+
                       text[pos:end]+' }')
    if rel == 'common/scripted_effects/00_scripted_effects.txt':
        pos = text.index('set_relation_creditor = {',text.index('set_up_loan_story_effect = {'))
        end = block_end(text,pos)
        assert 'target = $LENDER$' in text[pos:end]
        yield pos,end,('if = { limit = { NOT = { has_relation_creditor = $LENDER$ } } '+
                       text[pos:end]+' }')
    if rel == 'events/scheme_events/agent_events.txt':
        # Dead agents can linger on the roster. The event trigger, first draw
        # and second draw must agree on which pairs can exchange opinions.
        start = text.index('scripted_trigger agent_events_2021_valid_competing_agents_trigger = {')
        event = text.index('agent_events.2021 = {',start)
        pos = text.index('save_temporary_scope_as = char_temp',start,event)
        yield pos, pos, 'is_alive = yes\n\t'
        pos = text.index('this != scope:char_temp',pos,event)
        yield pos, pos, 'is_alive = yes\n\t\t\t'
        first = text.index('save_scope_as = agent_1',event)
        second = text.index('save_scope_as = agent_2',first)
        pos = text.index('number_of_opposing_traits = {',first,second)
        yield pos, pos, 'is_alive = yes\n\t\t\t\t\t'
    if rel == 'common/scripted_modifiers/00_scheme_scripted_modifiers.txt':
        # A dying scheme owner's variable lists can already be gone.
        start = text.index('personal_scheme_base_success_chance_modifiers = {')
        pos = text.index('has_variable_list = supporting_personal_schemes',start)
        yield pos, pos, 'is_alive = yes '
    if rel == 'events/activities/hold_court_activity/hold_court_events_general.txt':
        yield from court_edits(text)
        pos = text.index('move_to_pool_at = scope:county.holder.capital_province',text.index('\nhold_court.5010 = {'))
        end = pos+len('move_to_pool_at = scope:county.holder.capital_province')
        yield pos,end,'if = { limit = { is_courtier = yes } '+text[pos:end]+' }'
        # A county grant need not create a direct vassal with a feudal
        # contract. Keep the grant and gratitude independent of its terms.
        start = text.index('scope:6080_count = {',text.index('name = hold_court.6080.a'))
        end = text.index('type = title_revocation_rights',start)
        flag = 'government_has_flag = government_is_feudal'
        pos = text.index(flag,start,end)+len(flag)
        yield pos, pos, ('\n\t\t\t\t\tis_vassal_of = root\n\t\t\t\t\t'
                         'vassal_contract_obligation_level_can_be_increased = title_revocation_rights')
    if rel == 'common/artifacts/visuals/00_personal_misc.txt':
        # Glass and Salt have Iranian visuals. Crown icons already cover
        # them, but the vanilla crown mesh selector has no matching entry.
        pos = text.index('\n}',text.index('crown = {'))+1
        yield pos, pos, ('\tasset = {\n\t\ttrigger = { artifact_use_iranian_unit_visuals_trigger = yes }\n'
                         '\t\treference = male_headgear_secular_mena_royalty_01_artifact_entity\n\t}\n')
    if rel.endswith('/gdp_guelph_ghibelline_situation.txt'):
        entries = list(re.finditer(r'try_to_set_up_lombard_league_with_effect\s*=\s*\{\s*TITLE\s*=\s*title:c_\w+\s*\}', text))
        assert len(entries) == 17
        for call in entries:
            yield call.start(), call.end(), ''
    if rel in SCHEME_FILES:
        edits = list(scheme_edits(text))
        assert len(edits) == SCHEME_FILES[rel]
        yield from edits
        if rel.endswith(('/agent_events.txt','/befriend_ongoing_events.txt')):
            guard = 'limit = { exists = scheme_owner }'
            assert text.count(guard) == 1
            pos = text.index(guard)
            yield pos, pos+len(guard), 'limit = { '+ACTIVE_SCHEME+' }'
    if rel.endswith('/laamp_extra_contracts.txt'):
        patch = re.search(r'task_contract_taker = \{\s*if = \{\s*limit = \{ has_variable = task_contract_faction \}\s*remove_variable = task_contract_faction\s*\}\s*\}', text)
        assert patch and text.index('laamp_join_faction_contract = {') < patch.start()
        yield patch.start(), patch.end(), 'if = { limit = { has_variable = task_contract_faction } remove_variable = task_contract_faction }'
    if rel.endswith('/11_gdp_merchant_interactions.txt'):
        start = text.index('redirect = {', text.index('steal_market_insights_interaction = {'))
        pos = text.index('scope:recipient = {', start)
        assert pos-start < 60
        yield pos, pos+len('scope:recipient = {'), 'scope:recipient ?= {'
        start = text.index('redirect = {',text.index('\nstart_hostile_takeover_interaction = {'))
        pos = text.index('scope:recipient = {',start)
        assert pos-start < 60
        yield pos, pos+len('scope:recipient = {'), 'scope:recipient ?= {'
        # Only spend an available hook. A strong hook on cooldown is still held.
        pos = text.index('has_hook = scope:recipient',text.index('\nmerchant_trade_hook_interaction = {'))
        yield pos, pos+len('has_hook'), 'has_usable_hook'
    if rel.endswith('/00_scheme_values.txt'):
        start = text.index('\nscheme_owner_aptitude_weight_up_positive_value = {')
        end = text.index('\ncountermeasure_apply_secrecy_maluses_value = {',start)
        branches = list(re.finditer(r'limit = \{ scheme_skill = ',text[start:end]))
        assert len(branches) == 12
        for m in branches:
            pos = start+m.start()+len('limit = { ')
            yield pos, pos, 'exists = scope:owner '
    if rel.endswith('/learn_language_outcome_events.txt'):
        # A failed restart can leave the old cancelled scheme in the list.
        pos = text.index('restore_scheme_modifiers = yes', text.index('scripted_effect learn_language_restore_continued_modifiers_effect'))
        end = text.index('}',pos)
        yield pos, end, 'if = { limit = { exists = scheme_owner exists = scheme_target_character }\n'+text[pos:end]+'}\n'
    if rel.endswith('/guest_intent_coronation_events.txt'):
        pos = text.index('can_set_relation_rival_trigger = { CHARACTER = scope:guest }',text.index('guest_intent_coronation_events.0100 = {'))
        yield pos, pos, 'scope:guest = { is_alive = yes }\n\t\t\t\t'
    if rel.endswith('/bp1_house_feud.txt'):
        pos = text.index('can_set_relation_rival_trigger = { CHARACTER = scope:house_feud_attacker }', text.index('name = bp1_house_feud.0014.b'))
        yield pos, pos, 'scope:house_feud_attacker = { is_alive = yes }\n\t\t\t'
        pos = text.index('reverse_add_opinion = {',text.index('name = bp1_house_feud.0420.b'))
        end = text.index('}',pos)+1
        assert 'scope:house_feud_liege' in text[pos:end]
        yield pos, end, 'if = { limit = { exists = scope:house_feud_liege this != scope:house_feud_liege } '+text[pos:end]+' }'
    # No job can be returned if the displaced councillor or seat is gone.
    if rel.endswith('/bp1_yearly.txt'):
        pos = text.index('name = bp1_yearly.8180.a')
        yield pos, pos, 'trigger = { exists = scope:petition_vassal.var:petition_liege_council_first }\n\t\t'
    if rel.endswith('/bp2_yearly_events_6.txt'):
        start = text.index('bp2_yearly_6040_better_capital_trigger = {')
        pos = text.index('culture_head.capital_province.county = {',start)
        yield pos, pos, ('exists = culture_head.capital_province.county\n\t\t\t'
                         'exists = root.capital_province.county\n\t\t\t'
                         'exists = root.culture.culture_head.capital_province.county\n\t\t\t')
    if rel.endswith('/laamp_base_contract_scheme_events.txt'):
        yield from travel_contract_edits(text)
        pos = text.index('add_courtier = $COURTIER_CHOSEN$',text.index('scripted_effect laamp_base_contract_schemes_0321_transfer_chosen_courtier_effect'))
        end = pos+len('add_courtier = $COURTIER_CHOSEN$')
        yield pos, end, ('if = { limit = { $COURTIER_CHOSEN$ = { is_alive = yes '
                         'NOT = { is_courtier_of = root } } } '+text[pos:end]+' }')
        for outcome in ('success','failure'):
            pos = text.index('scope:task_contract = { complete_task_contract = '+outcome+'_standard }',
                             text.index('scripted_effect laamp_base_contract_schemes_3661_duel_'+outcome+'_effect'))
            yield pos, pos+len('scope:task_contract ='), 'scope:task_contract ?='
        # The contract can expire in transit. Do not roll an expired journey
        # into the zero-haul failure branch or start another encounter.
        pos = text.index('current_travel_plan = {',text.index('\nlaamp_base_contract_schemes.1781 = {'))
        yield pos, pos+len('current_travel_plan = {'), (
            'current_travel_plan ?= { if = { limit = { NOT = { exists = scope:task_contract } } '
            'if = { limit = { has_variable = activate_laamp_base_1041_logic } '
            'remove_variable = activate_laamp_base_1041_logic } } else = {')
        end = text.index('\n\t}',pos)
        yield end, end, '\n\t\t}'
        storage = 'var:laamp_base_1041_travel_plan_contract_storage'
        for event in ('1783','1784'):
            pos = text.index(storage+' = { complete_task_contract',text.index('\nlaamp_base_contract_schemes.'+event+' = {'))
            yield pos, pos+len(storage+' ='), storage+' ?='
    if rel == 'common/on_action/travel_on_actions.txt':
        key = 'travel_plan_owner.var:laamp_base_1041_travel_plan_contract_storage'
        pos = text.index(key+' = {')
        yield pos, pos+len(key+' ='), key+' ?='
    if rel == 'events/scheme_events/laamp_base_learning_contract_events.txt':
        start = text.index('\nlaamp_base_learning_contract_events.4005 = {')
        pos = text.index('scope:task_contract = {',text.index('override_background = {',start))
        yield pos, pos, 'exists = scope:task_contract\n\t\t'
        pos = text.index('send_interface_message = {',text.index('on_trigger_fail = {',pos))
        end = text.index('\n\t}',pos)
        assert 'invalidate_contract = yes' in text[pos:end]
        yield pos, end, 'if = { limit = { exists = scope:task_contract } '+text[pos:end]+'\n\t\t}'
    if rel == 'events/dlc/ep3/ep3_interactions_events.txt':
        start = text.index('\nep3_interactions_events.0102 = {')
        pos = text.index('is_alive = yes',text.index('scope:og_liege ?= {',start))
        yield pos, pos, 'is_ruler = yes '
    if rel == 'common/story_cycles/ep3_story_cycle_adventurer_ai_contract.txt':
        # The AI may have received payment since its debt check.
        pos = text.index('add_gold = {',text.index('# Econ security'))
        end = text.index('}',pos)+1
        assert 'multiply = -1' in text[pos:end]
        yield pos, end, 'if = { limit = { gold < 0 } '+text[pos:end]+' }'
    if rel.endswith('/hostile_scheme_discovery_events.txt'):
        start = text.index('hostile_scheme_discovery.4002 = {')
        pos = text.index('scope:target = {',start)
        end = text.index('}',text.index('liege_attempting_to_murder_me_opinion',pos))+1
        assert end-pos < 280
        yield pos, end, ('scope:target ?= { if = { limit = { is_alive = yes } '+
                         text[pos+len('scope:target = {'):end]+' }')
    if rel.endswith('/epidemic_events.txt'):
        start = text.index('20 = { # Religious minorities',text.index('epidemic_events.1060 = {'))
        pos = text.index('set_variable = {',start)
        end = text.index('}',text.index('value = scope:faith_to_blame',pos))+1
        assert end-start < 500
        yield pos, end, ('if = { limit = { exists = scope:faith_to_blame } '+text[pos:end]+
                         ' } else = { set_variable = { name = blamed_plague_on value = flag:cats } }')



def transform(rel, data, names):
    source = data.decode('utf-8-sig')
    edits = list(runtime_edits(rel, source))
    gates, guarded = {}, set()
    for node, _ in links(source, names, gates):
        root = node.path()[0]
        # Block old campaigns at entry. Keep their IDs, presentation, event types,
        # local variables and callbacks, even when the group is currently inert.
        field = None
        if rel.startswith('common/decisions/') and root.key not in GENERAL_DECISIONS:
            field = 'is_shown'
        if rel.startswith('events/') and OLD_EVENTS.fullmatch(root.key):
            field = 'trigger'
        if field and root.start not in guarded:
            guarded.add(root.start)
            existing = gates.get((root.start,field))
            pos = existing or source.index('{',root.start)+1
            guard = ' always = no ' if existing else '\n\t'+field+' = { always = no }\n'
            edits.append((pos,pos,guard))
        target, value = change(rel, source, node)
        assert target.parent or target == root
        edits.append((target.start, target.end, value))
    result, cursor = [], 0
    for start, end, content in sorted(set(edits), key=lambda item:(item[0],-item[1])):
        if end <= cursor:
            continue
        assert start >= cursor, (rel, start, end)
        result.extend([source[cursor:start],content])
        cursor = end
    if not edits:
        return None
    result.append(source[cursor:])
    return ''.join(result).encode('utf-8-sig')


def prepare(game):
    # Check both sides before writing anything. A later patch may change the
    # meaning of a previously matched scope even if it keeps the same key.
    if not __debug__:
        raise RuntimeError('Compatibility validation must run without -O')
    spec = json.loads((TOOLS/'compat-1.21.2.json').read_text(encoding='utf8'))
    if len(spec) != 264:
        raise ValueError('Incomplete 1.21.2 adaptation manifest')
    results = {}
    for rel, names in spec.items():
        if not re.fullmatch(r'(common|events|gfx)/[\w./-]+\.txt',rel) or '..' in Path(rel).parts:
            raise ValueError('Unexpected override path '+rel)
        source = (game/rel).read_bytes()
        if sha256(source).hexdigest() != names['sha']:
            raise ValueError('CK3 source differs from tested 1.21.2. Review before upgrading: '+rel)
        data = transform(rel,source,names)
        if not data or sha256(data).hexdigest() != names['out']:
            raise ValueError('Adaptation changed. Review and test: '+rel)
        if links(data.decode('utf-8-sig'),names):
            raise ValueError('Unresolved legacy link in '+rel)
        results[rel] = data
    return results
