import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { analyzeModConflicts } from '../src/electron/conflictAnalyzer';
import { validateEthnicityReferences } from '../src/electron/ethnicityValidation';

const culture = 'common/culture/cultures/00_chinese.txt';
const ethnicity = 'common/ethnicities/han.txt';

function fixture(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ck3-conflicts-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const settings = {
    ck3InstallPath: path.join(root, 'ck3'),
    modsDirectory: path.join(root, 'mod'),
    workshopDirectory: path.join(root, 'workshop'),
  };
  const current = path.join(settings.modsDirectory, 'mine');
  function write(rel: string, content: string) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  write('mod/mine/descriptor.mod', 'name = "Mine"');
  write('ck3/game/' + ethnicity, 'asian_han_chinese = {}');
  return {
    write,
    enable: (...entries: string[]) => write('dlc_load.json', '\uFEFF' + JSON.stringify({ enabled_mods: entries })),
    scan: () => analyzeModConflicts(current, settings),
    validate: (file: string, content: string) => validateEthnicityReferences(current, file, content, settings),
  };
}

test('culture references are checked per line and grouped by missing ID in the full report', t => {
  const { write, scan, validate } = fixture(t);
  const content = ['han', 'hlai', 'yi', 'bai'].map(id =>
    id + ' = { ethnicities = { 33 = asian_han_chinese 4 = woman12 5 = woman12_soft 6 = woman5_soft } }'
  ).join('\n');
  write('mod/mine/' + culture, content);
  write('mod/mine/common/ethnicities/extra.txt', '# woman12 = {}\nwoman5_soft_soft = {}');
  const report = scan();
  assert.equal(report.scope, 'installed');
  assert.deepEqual(report.brokenLinks.map(b => b.reference), ['woman12', 'woman12_soft', 'woman5_soft']);
  assert.match(report.brokenLinks[0].message, /han.*1.*hlai.*2.*yi.*3.*bai.*4/);
  const warnings = validate(culture, content);
  assert.equal(warnings.length, 12);
  assert.ok(warnings.every(w => w.code === 'UNKNOWN_ETHNICITY' && w.severity === 'warning'));
  assert.equal(warnings.at(-1)?.line, 4);
  assert.deepEqual(validate(culture, 'han = { ethnicities = { 1 = @unresolved } }'), []);
});

test('validation checks unsaved colors, ranges, gene names, aliases and shared culture weights', t => {
  const { write, validate } = fixture(t);
  write('ck3/game/' + culture,
    'han = { ethnicities = { 100 = asian_han_chinese } }\nviet = { ethnicities = { 50 = asian_han_chinese } }');
  write('ck3/game/common/genes/base.txt',
    'color_genes = { skin_color = {} } morph_genes = { gene_eye_angle = {} }');
  write('mod/mine/common/genes/extra.txt',
    'morph_genes = { gene_custom = {} } special_genes = { accessory_genes = { hairstyles = {} } }');
  const script = [
    '@low = 0.2',
    'asian_han_chinese = { using = "han"',
    'skin_color = { 10 = { -8.0 99.0 1.0 0.58 } }',
    'gene_eye_angl_typo = { 0 = { range = { 0.9 @low } } }',
    'gene_custom = { 1 = { range = { @low 0.5 } } }',
    'hairstyles = { 1 = { name = custom } }',
    '}',
  ].join('\n');
  const issues = validate(ethnicity, script);
  assert.deepEqual(issues.map(i => [i.code, i.line]), [
    ['COLOR_COORDINATES', 3], ['GENE_RANGE', 4], ['UNKNOWN_GENE', 4], ['SHARED_ETHNICITY', 2],
  ]);
  assert.match(issues[2].message, /gene_eye_angl_typo/);
  assert.match(issues[3].message, /han \(100\).*viet \(50\)/);
  const good = script.replace('-8.0 99.0', '0.2 0.1').replace('0.9 @low', '0.1 @low')
    .replace('gene_eye_angl_typo', 'gene_eye_angle');
  assert.deepEqual(validate(ethnicity, good).map(i => i.code), ['SHARED_ETHNICITY']);
  assert.deepEqual(validate('events/test.txt', script), []);
});

test('enabled launcher entries supply definitions and report cross-file ID collisions in order', t => {
  const { write, enable, scan, validate } = fixture(t);
  write('mod/mine/' + culture, 'han = { ethnicities = { 8 = imported } }');
  write('mod/disabled/descriptor.mod', 'name = "Disabled"');
  write('mod/disabled/' + culture, 'han = {}');
  write('workshop/42/descriptor.mod', 'name = "Enabled"');
  write('workshop/42/common/ethnicities/imported.txt', 'imported = {}');
  write('workshop/42/common/culture/cultures/other.txt', 'han = {}');
  write('mod/alias.mod', 'path = "mod/mine"');
  enable('mod/ugc_42.mod', 'mod/alias.mod');
  const report = scan();
  assert.equal(report.scope, 'enabled');
  assert.equal(report.currentOrder, 2);
  assert.equal(report.scannedLocalMods, 0);
  assert.equal(report.scannedWorkshopMods, 1);
  assert.equal(report.conflicts[0].otherOrder, 1);
  assert.match(report.conflicts[0].detail, /han.*other\.txt/);
  assert.deepEqual(report.brokenLinks, []);
  assert.deepEqual(validate(culture, 'han = { ethnicities = { 8 = imported } }').map(w => w.code), ['DUPLICATE_ID']);
  enable();
  assert.equal(scan().scope, 'preview');
  assert.equal(scan().brokenLinks[0].reference, 'imported');
});

test('replace_path and matching filenames remove prior definitions before resolving references', t => {
  const { write, enable, scan, validate } = fixture(t);
  write('mod/mine/' + culture, 'han = { ethnicities = { 1 = asian_han_chinese } }');
  write('mod/other/descriptor.mod', 'name = "Other" replace_path = "common/ethnicities/"');
  enable('mod/mine.mod', 'mod/other.mod');
  assert.equal(scan().brokenLinks[0].reference, 'asian_han_chinese');
  write('mod/other/descriptor.mod', 'name = "Other"');
  write('mod/other/' + ethnicity, 'replacement = {}');
  assert.equal(scan().brokenLinks[0].reference, 'asian_han_chinese');
  write('mod/other/descriptor.mod', 'name = "Other" replace_path = "common/culture"');
  assert.ok(scan().conflicts.some(c => c.detail.includes('replace_path')));
  assert.deepEqual(scan().brokenLinks, []);
  assert.equal(validate(culture, 'han = {}')[0].code, 'HIDDEN_FILE');
  enable('mod/other.mod', 'mod/mine.mod');
  assert.equal(scan().brokenLinks[0].reference, 'asian_han_chinese');
});

test('an invalid or missing launcher list never treats unrelated installed Mods as enabled', t => {
  const { write, scan } = fixture(t);
  write('dlc_load.json', 'not JSON');
  write('mod/mine/' + culture, 'han = { ethnicities = { 1 = optional } }');
  write('mod/optional.mod', 'name = "Optional"');
  write('mod/optional/common/ethnicities/extra.txt', 'optional = {}');
  const report = scan();
  assert.equal(report.scope, 'installed');
  assert.equal(report.scannedLocalMods, 1);
  assert.equal(report.brokenLinks[0].reference, 'optional');
});

test('overwritten files do not introduce spurious ID collisions or hide missing references', t => {
  const { write, enable, scan, validate } = fixture(t);
  write('mod/mine/common/ethnicities/other.txt', 'asian_han_chinese = { template = missing_template using = missing_culture }');
  write('mod/patch/descriptor.mod', 'name = "Patch" replace_path = "common/ethnicities"');
  write('mod/patch.mod', 'path = "mod/patch"');
  enable('mod/patch.mod', 'mod/mine.mod');
  assert.equal(scan().conflicts.length, 0);
  assert.deepEqual(scan().brokenLinks.map(b => b.reference), ['missing_template', 'missing_culture']);
  const duplicate = 'common/ethnicities/another.txt';
  write('mod/mine/' + duplicate, 'asian_han_chinese = {}');
  assert.equal(scan().conflicts.length, 1);
  assert.deepEqual(validate(duplicate, 'asian_han_chinese = {}').map(i => i.code), ['DUPLICATE_ID']);
});
