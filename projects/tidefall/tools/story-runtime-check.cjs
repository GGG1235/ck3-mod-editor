'use strict';

// Static checks for Tidefall's emitted scripts. Use no args to check the generator,
// or pass the root of a built mod to check the actual files without writing them.
// This evaluates only the subset of CK3 gates and effects used by this story.
// It cannot simulate engine scheduling, dead-scope lifetime or multiplayer.
require('tsx/cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseClausewitz } = require('../../../src/core/clausewitz/parser.ts');
const realms = require('./realms.json');

const scripts = new Map();
require('./story.cjs')({ realms, loc() {}, put(file, source) {
  if (process.argv[2]) source = fs.readFileSync(path.join(process.argv[2], file), 'utf8');
  const { ast, errors } = parseClausewitz(source);
  assert.deepEqual(errors, [], file);
  for (const { key, value } of ast.statements) {
    if (key === 'namespace') { assert.equal(value.value, 'tf_sea'); continue; }
    assert(!scripts.has(key), 'Duplicate ' + key);
    scripts.set(key, value.statements);
  }
} });

const get = name => { assert(scripts.has(name), 'Missing ' + name); return scripts.get(name); };
const fields = (body, key) => body.filter(s => s.key === key).map(s => s.value);
const block = (body, key) => fields(body, key)[0]?.statements ?? [];
const val = (body, key) => fields(body, key)[0]?.value;
const options = id => fields(get('tf_sea.' + id), 'option').map(o => o.statements);
const decision = name => get('tf_sea_' + name + '_decision');
const votes = ['tf_sea_port', 'tf_sea_seal', 'tf_sea_tide'];
const flag = (actor, key) => actor.flags[key] > actor.day;
const player = (page, counts = [0, 0, 0]) => ({
  day: 0, gold: 1000, is_ai: 'no', is_alive: 'yes', is_ruler: 'yes', is_landed: 'yes', is_landless_adventurer: 'no',
  capitalOwner: 'root', outcomes: [],
  this: 'character:999999', flags: {}, queue: [], owned: '',
  vars: page == null ? {} : { tf_sea_page: page, ...Object.fromEntries(votes.map((k, i) => [k, counts[i]])) },
});
const camp = actor => ({ ...actor, is_landed: 'no', is_landless_adventurer: 'yes',
  is_ruler: 'yes', capitalOwner: 'someone_else', owned: '' });
function resolve(actor, key) {
  if (key === 'scope:previous_player_character') return actor.previous;
  if (key === 'scope:previous_player_heir') return actor.interim;
  assert.fail('Unknown scope ' + key);
}

function test(actor, { key, operator, value }) {
  const { value: v, statements: body } = value;
  const compare = n => {
    switch (operator) {
      case '=': return n === Number(v);
      case '>': return n > Number(v);
      case '>=': return n >= Number(v);
      default: assert.fail('Unsupported comparison ' + operator);
    }
  };
  switch (key) {
    case 'NOT': return !allows(actor, body);
    case 'AND': return allows(actor, body);
    case 'OR': return body.some(child => test(actor, child));
    case 'has_variable': return Object.hasOwn(actor.vars, v);
    case 'has_character_flag': return flag(actor, v);
    case 'has_trait': return actor.trait === v;
    case 'tf_sea_anniversary_days': return compare(amount(actor, key));
    case 'exists': return !!resolve(actor, v);
    case 'scope:previous_player_character': case 'scope:previous_player_heir':
      return !!resolve(actor, key) && allows(resolve(actor, key), body);
    case 'gold': case 'short_term_gold': return compare(actor.gold);
    case 'capital_county':
      assert.equal(operator, '?=');
      return allows({ holder: actor.capitalOwner }, body);
    case 'this': case 'is_alive': case 'is_landed': case 'is_ruler': case 'is_landless_adventurer': case 'is_ai': case 'holder':
      assert.equal(operator, '='); return actor[key] === v;
    default:
      if (key.startsWith('var:')) return compare(actor.vars[key.slice(4)]);
      if (key.startsWith('title:')) return allows({ holder: actor.owned === key ? 'root' : 'someone_else' }, body);
      if (key.startsWith('character:')) return allows({ is_alive: 'yes' }, body);
      assert.fail('Unsupported condition ' + key);
  }
}
const allows = (actor, body) => body.every(s => test(actor, s));
const shown = (actor, key) => allows(actor, block(decision(key), 'is_shown'));
const eligible = (actor, body) => allows(actor, block(body, 'trigger'));

// Read the generated script values rather than hardcoding the remaining time.
function amount(actor, key) {
  if (key === 'current_date') return actor.day;
  if (key.startsWith('var:')) return actor.vars[key.slice(4)];
  if (Number.isFinite(Number(key))) return Number(key);
  function evaluate(body, n = 0) {
    for (const { key: op, value } of body) {
      if (op === 'limit') continue;
      if (op === 'if') {
        if (allows(actor, block(value.statements, 'limit'))) n = evaluate(value.statements, n);
        continue;
      }
      const x = value.kind === 'block' ? evaluate(value.statements) : amount(actor, value.value);
      if (op === 'value') n = x;
      else if (op === 'add') n += x;
      else if (op === 'subtract') n -= x;
      else if (op === 'min') n = Math.max(n, x);
      else assert.fail('Unsupported script value operator ' + op);
    }
    return n;
  }
  return evaluate(get(key));
}

function apply(actor, body) {
  let matched;
  for (const { key, value } of body) {
    const { value: v, statements: args } = value;
    const attr = k => val(args, k);
    switch (key) {
      case 'if': case 'else_if': case 'else':
        if (key === 'if') matched = false;
        if (!matched && allows(actor, block(args, 'limit'))) {
          apply(actor, args);
          matched = true;
        }
        break;
      case 'hidden_effect': apply(actor, args); break;
      case 'scope:previous_player_character': case 'scope:previous_player_heir': apply(resolve(actor, key), args); break;
      case 'tf_sea_resume_effect': assert.equal(v, 'yes'); apply(actor, get(key)); break;
      case 'set_variable': {
        const src = attr('value').match(/^(scope:\w+)\.var:(\w+)$/);
        const n = src ? resolve(actor, src[1]).vars[src[2]] : amount(actor, attr('value'));
        assert(Number.isFinite(n), 'Bad variable ' + attr('value'));
        actor.vars[attr('name')] = n;
        break;
      }
      case 'change_variable': actor.vars[attr('name')] += Number(attr('add')); break;
      case 'remove_variable': delete actor.vars[v]; break;
      case 'add_character_flag':
        actor.flags[v ?? attr('flag')] = v ? Infinity : actor.day + amount(actor, attr('days'));
        break;
      case 'remove_character_flag': delete actor.flags[v]; break;
      case 'remove_short_term_gold': actor.gold -= Number(v); break;
      case 'add_gold': actor.gold += Number(v); break;
      case 'domicile': {
        assert.equal(actor.is_landless_adventurer, 'yes', 'Missing camp');
        const result = attr('change_provisions');
        assert.match(result, /^(minor|miniscule)_provisions_(loss|gain)$/);
        actor.outcomes.push(result);
        break;
      }
      case 'capital_county':
        assert.equal(actor.capitalOwner, 'root', 'Effect in a foreign capital');
        assert.equal(actor.is_landed, 'yes');
        apply(actor, args);
        break;
      case 'every_held_title':
        assert.equal(actor.is_landed, 'yes');
        assert.equal(val(block(args, 'limit'), 'tier'), 'tier_county');
        apply(actor, args);
        break;
      case 'change_county_control':
        assert.equal(actor.is_landed, 'yes');
        actor.outcomes.push('control ' + v);
        break;
      case 'add_county_modifier': case 'add_character_modifier': {
        const name = attr('modifier');
        assert(get(name).length && Number(attr('years')) > 0, name);
        if (key === 'add_county_modifier') assert.equal(actor.is_landed, 'yes', 'Camp altered a county');
        if (name.startsWith('tf_sea_camp_')) assert.equal(actor.is_landless_adventurer, 'yes');
        actor.outcomes.push((key === 'add_county_modifier' ? 'county ' : 'character ') + name + ' ' + attr('years'));
        break;
      }
      case 'trigger_event':
        assert.match(attr('id'), /^tf_sea\.\d+$/);
        actor.queue.push({ id: Number(attr('id').split('.')[1]), due: actor.day + amount(actor, attr('days') ?? '0') });
        break;
      // Flavor, rewards and scope-specific effects do not mutate the tracked state.
      case 'name': case 'trigger': case 'limit': case 'show_as_unavailable':
      case 'add_piety': case 'add_prestige': case 'add_dread': case 'add_stress': break;
      case 'add_diplomacy_lifestyle_xp': case 'add_martial_lifestyle_xp':
      case 'add_stewardship_lifestyle_xp': case 'add_learning_lifestyle_xp': case 'add_intrigue_lifestyle_xp':
        assert(Number(v) > 0); break;
      default:
        if (key.startsWith('title:')) {
          assert.equal(key, actor.owned, 'Unowned title affected');
          apply(actor, args);
        } else assert.match(key, /^character:/, 'Unexpected effect ' + key);
    }
  }
}

function receive(actor, id, days) {
  const mail = actor.queue.shift();
  assert.equal(mail?.id, id, 'Wrong event delivery');
  assert.equal(mail.due - actor.day, days, 'Wrong delay for ' + id);
  actor.day = mail.due;
  const event = get('tf_sea.' + id);
  assert(eligible(actor, event), 'Blocked event ' + id);
  apply(actor, block(event, 'immediate'));
}
function choose(actor, id, index) {
  const option = options(id)[index];
  assert(eligible(actor, option), 'Blocked option ' + id + '/' + index);
  apply(actor, option);
}
function use(actor, name) {
  assert(shown(actor, name), 'Unavailable decision ' + name);
  apply(actor, block(decision(name), 'effect'));
}

const start = block(block(get('tf_sea_begin'), 'effect'), 'every_player');
const succession = get('tf_sea_succession');
const destiny = get('tf_sea_destiny');
for (const [hook, action] of [['on_game_start_after_lobby', 'tf_sea_begin'], ['on_player_character_change', 'tf_sea_succession'],
  ['on_player_select_destiny_confirmed', 'tf_sea_destiny']]) {
  assert(block(get(hook), 'on_actions').some(s => s.value.value === action), hook);
  assert(!fields(get(hook), 'effect').length && !fields(get(hook), 'trigger').length, 'Conflicting hook ' + hook);
}
assert(!allows({ ...player(), is_landed: 'no' }, block(start, 'limit')));
assert(allows(player(), block(start, 'limit')));
assert(allows(camp(player()), block(start, 'limit')));
for (const [key, value] of [['is_alive', 'no'], ['is_ai', 'yes'], ['is_landed', 'no']]) {
  const actor = { ...player(), [key]: value };
  assert(!eligible(actor, succession) && !eligible(actor, get('tf_sea.1')) && !shown(actor, 'open'), key);
}

// Verify the two letters and trait-specific choice, capital ownership, and the
// one-use settlement even while a separate main-chain letter is in transit.
for (const [i, realm] of realms.entries()) {
  const trait = 'tf_mark_' + realm.id;
  assert.equal(options(10 + i).length, 4);
  for (const lane of [0, 1, 2]) {
    const actor = { ...player(), this: 'character:' + realm.ruler, owned: 'title:' + realm.county, trait };
    const home = 'home_' + realm.id;
    assert(!shown(actor, home));
    apply(actor, start);
    receive(actor, 1, 7);
    receive(actor, 10 + i, 0);
    const special = options(10 + i)[2];
    assert(!eligible({ ...actor, trait: undefined }, special));
    for (const r of realms) assert.equal(eligible({ ...actor, trait: 'tf_mark_' + r.id }, special), r === realm);
    const reward = parseClausewitz(require('./traits.cjs').branch(realm).result);
    assert.deepEqual(reward.errors, []);
    for (const s of reward.ast.statements) assert.equal(val(special, s.key), s.value.value, trait);
    choose(actor, 10 + i, lane);
    const letter = 30 + 2 * i + lane % 2;
    receive(actor, letter, [49, 68, 58][lane]);
    choose(actor, letter, 0);
    assert(!shown({ ...actor, owned: '' }, home));
    assert(!shown(camp(actor), home));
    for (const r of realms) assert.equal(shown(actor, 'home_' + r.id), r === realm);
    const pending = actor.queue.shift();
    assert(pending && pending.id === 200 && pending.due === actor.day + 40);
    const before = actor.gold;
    use(actor, home);
    receive(actor, 410 + i, 0);
    const county = block(block(options(410 + i)[lane % 2], 'if'), actor.owned);
    assert.equal(val(block(county, 'add_county_modifier'), 'years'), '10');
    for (const lost of [camp(structuredClone(actor)), { ...structuredClone(actor), owned: '' }]) {
      choose(lost, 410 + i, lane % 2);
      assert.deepEqual(lost.outcomes, actor.outcomes, 'County sold before settlement');
      assert.equal(lost.gold, before);
      assert(flag(lost, 'tf_sea_home_open'));
    }
    choose(actor, 410 + i, lane % 2);
    assert.equal(actor.gold, before - (lane === 1 ? 0 : 38));
    assert(!shown(actor, home) && !eligible(actor, get('tf_sea.' + (410 + i))));
    assert.equal(actor.vars.tf_sea_page, 200);
    assert(flag(actor, 'tf_sea_wait') && !actor.queue.length);
  }
}
const other = player();
assert.equal(options(19).length, 3);
apply(other, start);
receive(other, 1, 7);
receive(other, 19, 0);
choose(other, 19, 2);
assert(!eligible(other, get('tf_sea.1')) && !shown(other, 'resume'));
use(other, 'open');
receive(other, 1, 0);
receive(other, 19, 0);
// A camp can start, defer, reopen, then settle while awaiting A-Liao's reply.
for (const lane of [0, 1]) {
  const actor = camp(player());
  apply(actor, start);
  receive(actor, 1, 7);
  receive(actor, 18, 0);
  choose(actor, 18, 2);
  assert(!eligible(actor, get('tf_sea.1')) && !shown(actor, 'resume'));
  use(actor, 'open');
  receive(actor, 1, 0);
  receive(actor, 18, 0);
  choose(actor, 18, lane);
  assert.equal(actor.outcomes.length, 1);
  const settled = { ...actor, is_landed: 'yes', is_landless_adventurer: 'no', capitalOwner: 'root' };
  receive(settled, 200, lane ? 62 : 35);
  choose(settled, 200, 1);
  assert.deepEqual(settled.outcomes.slice(-2), ['control -5', 'county tf_sea_watch_modifier 2']);
}

const campOutcome = result => {
  if (result.startsWith('county ')) return result.replace('county tf_sea_', 'character tf_sea_camp_');
  if (!result.startsWith('control ')) return result;
  const amount = Number(result.slice(8));
  return (Math.abs(amount) >= 9 ? 'minor' : 'miniscule') + '_provisions_' + (amount > 0 ? 'gain' : 'loss');
};

// Follow each compact in one uninterrupted camp, including an overdue courier
// and the anniversary. The selected branch must never touch a county.
for (let ending = 0; ending < 4; ending++) {
  const actor = camp(player());
  apply(actor, start);
  receive(actor, 1, 7);
  receive(actor, 18, 0);
  choose(actor, 18, 1);
  actor.queue = [];
  actor.day += 67;
  use(actor, 'resume');
  receive(actor, 200, 0);
  choose(actor, 200, 1);
  let delay = 156;
  for (let i = 0; i < 7; i++) {
    const id = 210 + 10 * i, lane = ending === 3 ? i % 3 : ending;
    receive(actor, id, delay);
    choose(actor, id, lane);
    receive(actor, id + lane + 1, [108, 78, 134][lane] + i * 3);
    choose(actor, id + lane + 1, 0);
    delay = i === 6 ? 49 : 135 + i * 11;
  }
  receive(actor, 280, delay);
  choose(actor, 280, ending);
  receive(actor, 301 + ending, 30);
  choose(actor, 301 + ending, 0);
  const campBenefit = ['quay', 'watch', 'shelter', 'toll'][ending];
  assert(actor.outcomes.includes('character tf_sea_camp_' + campBenefit + '_modifier 15'));
  receive(actor, 311 + ending, 365);
  choose(actor, 311 + ending, 0);
  assert(!actor.queue.length && actor.vars.tf_sea_page === 0);
  assert(!shown(actor, 'open') && !shown(actor, 'resume'));
}

// A lost letter can be recalled only after the wait window. An already open
// letter cannot be duplicated. Stale event deliveries must fail the page guard.
const pages = [...scripts.keys()].filter(k => /^tf_sea\.\d+$/.test(k)).map(k => Number(k.split('.')[1]))
  .filter(id => id >= 10 && id < 400);
let transitions = 0, inherited = 0, campChoices = 0;
for (const id of pages) {
  const event = get('tf_sea.' + id);
  assert(!eligible(player(id + 1), event), 'Stale page ' + id);
  const pending = player(id);
  use(pending, 'resume');
  receive(pending, id, 0);
  assert(!shown(pending, 'resume') && !shown(pending, 'open'), 'Reading ' + id);
  assert(options(id).some(o => eligible({ ...pending, gold: 0 }, o)), 'No affordable path for ' + id);
  for (const index of options(id).keys()) {
    const actor = structuredClone(pending);
    if (id >= 10 && id <= 17) actor.trait = 'tf_mark_' + realms[id - 10].id;
    if (id === 280 && index < 3) actor.vars[votes[index]] = 4;
    const roaming = camp(structuredClone(actor));
    const outsider = { ...structuredClone(actor), capitalOwner: 'someone_else' };
    choose(actor, id, index);
    choose(outsider, id, index);
    assert(eligible(roaming, event), 'Cannot continue on the road at ' + id);
    choose(roaming, id, index);
    assert.deepEqual(roaming.outcomes, actor.outcomes.map(campOutcome), 'Unmatched camp effects ' + id);
    assert.deepEqual(roaming.vars, actor.vars);
    assert.deepEqual(roaming.queue, actor.queue);
    assert.equal(roaming.gold, actor.gold);
    campChoices++;
    assert(!flag(actor, 'tf_sea_reading'));
    if (!actor.vars.tf_sea_page) {
      assert.equal(actor.queue.length, 0);
      assert(!flag(actor, 'tf_sea_wait'));
      continue;
    }
    transitions++;
    const [next] = actor.queue;
    assert.equal(actor.queue.length, 1);
    assert.equal(next.id, actor.vars.tf_sea_page);
    assert(next.due > actor.day);
    actor.day = next.due;
    assert(!shown(actor, 'resume'), 'Can bypass delivery ' + id);
    assert.equal(actor.flags.tf_sea_wait, next.due + 5);
    actor.queue = [];
    actor.day += 5;
    use(actor, 'resume');
    receive(actor, next.id, 0);
    assert(!shown(actor, 'resume'));
  }
  if (id < 200) continue;
  const previous = { ...player(id, [3, 2, 1]), is_alive: 'no' };
  for (const [previousRuler, successor] of [[previous, camp(player())], [camp(previous), player()]]) {
    const replacement = { ...structuredClone(successor), previous: structuredClone(previousRuler) };
    assert(eligible(replacement, succession));
    apply(replacement, block(succession, 'effect'));
    receive(replacement, 2, 5);
    choose(replacement, 2, 0);
    receive(replacement, id, 0);
    assert.deepEqual(replacement.vars, previousRuler.vars);
  }
  const heir = { ...player(), previous };
  heir.flags.tf_sea_paused = Infinity;
  assert(eligible(heir, succession));
  apply(heir, block(succession, 'effect'));
  assert.deepEqual(heir.vars, previous.vars);
  assert(!eligible(heir, succession) && !shown(heir, 'resume'));
  const lost = structuredClone(heir);
  lost.queue = [];
  lost.day += 10;
  use(lost, 'resume');
  receive(lost, 2, 0);
  choose(lost, 2, 1);
  assert(!flag(lost, 'tf_sea_paused') && !flag(lost, 'tf_sea_wait'));
  receive(lost, 1, 0);
  receive(lost, 19, 0);
  assert.deepEqual(votes.map(k => lost.vars[k]), [0, 0, 0]);
  receive(heir, 2, 5);
  choose(heir, 2, 0);
  assert(!flag(heir, 'tf_sea_paused') && !flag(heir, 'tf_sea_wait'));
  receive(heir, id, 0);
  assert.deepEqual(heir.vars, previous.vars);
  assert(!flag(heir, 'tf_sea_inherited'));
  inherited++;
}
for (const previous of [undefined, player(220), { ...player(0), is_alive: 'no' }, { ...player(30), is_alive: 'no' }]) {
  const replacement = { ...player(), previous };
  apply(replacement, block(succession, 'effect'));
  assert(!flag(replacement, 'tf_sea_inherited'));
  receive(replacement, 1, 7);
  receive(replacement, 19, 0);
}

// Choose a New Destiny runs two player changes on the same date. The first
// heir's delayed event must become ineligible after the handover. Exercise
// all four endings before, exactly on, and beyond the anniversary.
let anniversaries = 0;
function changePlayer(previous) {
  const actor = { ...player(), day: previous.day, previous };
  assert(eligible(actor, succession));
  apply(actor, block(succession, 'effect'));
  assert.equal(actor.queue.length, 1);
  return actor;
}
// Repeat confirmation on either side of the vanilla adventurer title grant.
for (const beforeCamp of [true, false]) {
  const old = { ...player(280, [4, 2, 1]), is_alive: 'no' };
  const interim = changePlayer(old);
  const guest = { ...player(), is_ruler: 'no', is_landed: 'no', previous: interim };
  assert(!eligible(guest, succession));
  let next = { ...(beforeCamp ? guest : camp(guest)), previous: old, interim };
  assert(eligible(next, destiny));
  apply(next, block(destiny, 'effect'));
  next = camp(next);
  assert.deepEqual(next.vars, old.vars);
  assert(!eligible(next, destiny) && !eligible(next, succession));
  assert(!eligible(interim, get('tf_sea.2')));
  assert.equal(next.queue.length, 1);
  receive(next, 2, 5);
  choose(next, 2, 0);
  receive(next, 280, 0);
  assert(eligible(next, options(280)[0]));
}
for (let ending = 0; ending < 4; ending++) {
  for (const elapsed of [0, 133, 359, 360, 364, 380]) {
    const old = player(301 + ending, [3, 2, 2]);
    old.day = 10000;
    choose(old, 301 + ending, 0);
    assert.equal(old.vars.tf_sea_signed, 10000);
    const due = old.queue[0].due;
    old.day += elapsed;
    old.is_alive = 'no';
    const interim = changePlayer(old);
    const lateSwitch = structuredClone(interim);
    lateSwitch.day++;
    assert.equal(changePlayer(lateSwitch).queue[0].id, 1, 'A later live switch must not copy the ledger');
    const heir = changePlayer(interim);
    assert.deepEqual(heir.vars, old.vars);
    assert(!eligible(interim, get('tf_sea.2')) && !shown(interim, 'resume'));
    assert.equal(changePlayer(heir).queue[0].id, 1, 'The handover is single-use');
    receive(heir, 2, 5);
    const restart = structuredClone(heir);
    choose(restart, 2, 1);
    assert(!Object.hasOwn(restart.vars, 'tf_sea_signed'));
    receive(restart, 1, 0);
    receive(restart, 19, 0);
    choose(heir, 2, 0);
    assert.equal(heir.queue.length, 1);
    const remaining = Math.max(0, due - heir.day);
    if (remaining) {
      assert.equal(heir.flags.tf_sea_wait, due + 5);
      assert(!shown(heir, 'resume'));
      const next = structuredClone(heir);
      next.is_alive = 'no';
      const grandchild = changePlayer(next);
      receive(grandchild, 2, 5);
      choose(grandchild, 2, 0);
      receive(grandchild, 311 + ending, Math.max(0, due - grandchild.day));
    }
    receive(heir, 311 + ending, remaining);
    choose(heir, 311 + ending, 0);
    assert(!Object.hasOwn(heir.vars, 'tf_sea_signed'));
    assert.equal(heir.vars.tf_sea_page, 0);
    anniversaries++;
  }
}

// Test the emitted option triggers, not an assumed majority shortcut. All 36
// seven-vote partitions, exact treasury threshold, free choice and anniversary.
let offers = 0, paid = 0;
assert.equal(options(280).length, 4);
for (let a = 0; a <= 7; a++) for (let b = 0; b <= 7 - a; b++) {
  const counts = [a, b, 7 - a - b];
  for (const gold of [0, 79, 80, 130]) {
    for (const [i, option] of options(280).entries()) {
      const actor = { ...player(280, counts), gold };
      apply(actor, block(get('tf_sea.280'), 'immediate'));
      const available = eligible(actor, option);
      const cost = counts[i] === 3 ? 80 : 0;
      assert.equal(available, i === 3 || counts[i] >= 4 || (cost === 80 && gold >= 80),
        'Votes ' + counts + ', gold ' + gold + ', option ' + i);
      offers++;
      if (!available) continue;
      choose(actor, 280, i);
      assert.equal(actor.gold, gold - cost);
      if (cost) paid++;
      receive(actor, 301 + i, 30);
      choose(actor, 301 + i, 0);
      receive(actor, 311 + i, 365);
      choose(actor, 311 + i, 0);
      assert.equal(actor.vars.tf_sea_page, 0);
      assert(!shown(actor, 'open') && !shown(actor, 'resume') && !eligible(actor, get('tf_sea.1')));
      assert(!actor.queue.length);
    }
  }
}
console.log({ originBranches: 3 * realms.length, pages: pages.length, transitions, inherited, campChoices, anniversaries, offers, paid });
