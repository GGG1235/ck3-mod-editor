'use strict';

// Run from the editor checkout with node projects/tidefall/tools/story-check.cjs.
// This checks generated files in memory and never opens the user's Mod folder.
require('tsx/cjs');
const assert = require('node:assert/strict');
const { parseClausewitz } = require('../../../src/core/clausewitz/parser.ts');
const { parseLocalizationYml, serializeLocalizationYml } = require('../../../src/core/localization/yml.ts');
const realms = require('./realms.json');
const story = require('./story.cjs');

const scripts = new Map(), strings = new Map();
story({
  realms,
  put(file, source) {
    const { ast, errors } = parseClausewitz(source);
    assert.deepEqual(errors, [], file);
    assert(!scripts.has(file), file);
    scripts.set(file, ast.statements);
  },
  loc(key, zh, en) {
    assert(!strings.has(key) && zh && en, key);
    strings.set(key, { simp_chinese: zh, english: en });
  },
});
for (const language of ['simp_chinese', 'english']) {
  const entries = [...strings].map(([key, pair]) => ({ key, value: pair[language], version: 0 }));
  const parsed = parseLocalizationYml(serializeLocalizationYml(entries, language), language);
  assert.deepEqual(parsed.issues, []);
  assert.equal(parsed.entries.length, entries.length);
  for (const entry of parsed.entries) {
    assert.equal(entry.value, strings.get(entry.key)[language].replace(/\n/g, '\\n'), entry.key);
  }
}

const fields = (list, key) => list.filter(s => s.key === key).map(s => s.value);
const scalar = (list, key) => fields(list, key)[0]?.value;
const nested = (list, key) => [
  ...fields(list, key),
  ...list.filter(s => s.value.kind === 'block').flatMap(s => nested(s.value.statements, key)),
];
const eventNumber = name => Number(name.replace(/^tf_sea\./, ''));
const events = new Map(scripts.get('events/tf_sea_events.txt')
  .filter(s => s.key !== 'namespace').map(s => [eventNumber(s.key), s.value.statements]));
for (const list of scripts.values()) {
  for (const ref of nested(list, 'trigger_event')) {
    const id = scalar(ref.statements, 'id');
    assert(events.has(eventNumber(id)), id);
  }
}
const choices = new Map();
for (const [id, event] of events) {
  if (id === 1) continue;
  for (const key of ['title', 'desc']) assert(strings.has(scalar(event, key)), String(id));
  const options = fields(event, 'option');
  assert(options.length);
  choices.set(id, options.map(({ statements }) => {
    assert(strings.has(scalar(statements, 'name')));
    const ref = nested(statements, 'trigger_event')[0];
    const page = nested(statements, 'set_variable').find(v => scalar(v.statements, 'name') === 'tf_sea_page');
    const score = nested(statements, 'change_variable')[0];
    const target = ref && eventNumber(scalar(ref.statements, 'id'));
    if (page && target) assert.equal(target, +scalar(page.statements, 'value'));
    return {
      target, days: ref ? +scalar(ref.statements, 'days') : 0,
      score: score && scalar(score.statements, 'name'),
      closed: !!page && scalar(page.statements, 'value') === '0',
    };
  }));
}

const visited = new Set([1, 2]);
const decisions = scripts.get('common/decisions/tf_sea_decisions.txt');
for (const [i, realm] of realms.entries()) {
  const decision = decisions.find(d => d.key === 'tf_sea_home_' + realm.id + '_decision');
  const ref = nested(decision.value.statements, 'trigger_event')[0];
  const id = eventNumber(scalar(ref.statements, 'id'));
  assert.equal(id, 410 + i);
  assert.equal(choices.get(id).length, 2);
  const origin = choices.get(10 + i);
  assert.equal(origin.length, 4);
  assert.equal(origin[2].target, 30 + i * 2);
  assert.equal(origin[2].days, 58);
  assert.equal(origin[3].target, undefined);
  const special = fields(events.get(10 + i), 'option')[2].statements;
  assert.equal(scalar(fields(special, 'trigger')[0].statements, 'has_trait'), 'tf_mark_' + realm.id);
  visited.add(id);
}
for (const start of [18, 19]) {
  assert.equal(choices.get(start).length, 3);
  assert.deepEqual(choices.get(start).map(e => e.target), [200, 200, undefined]);
}
// Each vote has a unique delayed answer. Exercise every opening and vote order
// without assuming a treasury sufficient to purchase a deciding vote.
let routes = 0, minDays = Infinity, maxDays = 0;
for (const start of [...realms.map((_, i) => 10 + i), 18, 19]) {
  for (const initial of (start >= 18 ? [0, 1] : [0, 1, 2])) {
    for (const search of [0, 1]) {
      for (let path = 0; path < 3 ** 7; path++) {
        let id = start, days = 0;
        const votes = [0, 0, 0];
        function step(index = 0) {
          visited.add(id);
          const edge = choices.get(id)[index];
          assert(edge.target && edge.days > 0);
          id = edge.target;
          days += edge.days;
          return edge;
        }
        step(initial);
        if (start < 18) step();
        assert.equal(id, 200);
        step(search);
        for (let n = 0; n < 7; n++) {
          assert.equal(id, 210 + n * 10);
          const lane = Math.floor(path / 3 ** n) % 3;
          const branch = step(lane);
          assert.equal(branch.score, ['tf_sea_port', 'tf_sea_seal', 'tf_sea_tide'][lane]);
          votes[lane]++;
          step();
        }
        assert.equal(id, 280);
        const majority = votes.findIndex(v => v >= 4);
        step(majority < 0 ? 3 : majority);
        step();
        visited.add(id);
        assert(choices.get(id)[0].closed);
        minDays = Math.min(minDays, days);
        maxDays = Math.max(maxDays, days);
        routes++;
      }
    }
  }
}
assert.deepEqual([...events.keys()].filter(id => !visited.has(id)), []);
assert.equal(routes, (realms.length * 3 + 4) * 2 * 3 ** 7);
console.log({ events: events.size, decisions: decisions.length, bilingualKeys: strings.size, routes, minDays, maxDays });
