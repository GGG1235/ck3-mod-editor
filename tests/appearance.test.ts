import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { it } from 'node:test';
import { cloneEthnicity, keySpan, patchText, readAppearance } from '../src/renderer/utils/appearance';
import { copyVanillaToMod, listVanillaFiles, readVanillaFile } from '../src/electron/ck3Indexer';
import { createModFile, readModFile, writeModFile } from '../src/electron/modManager';
import { resolveModWritePath } from '../src/electron/fsUtils';
import { loadSettings } from '../src/electron/settings';

const hanPath = 'common/ethnicities/01_ethnicities_asian_han_chinese.txt';
const culturePath = 'common/culture/cultures/00_chinese.txt';
const available = fs.existsSync(path.join(loadSettings().ck3InstallPath, 'game', hanPath));

function scratchMod() {
  const mod = fs.mkdtempSync(path.join(os.tmpdir(), 'ck3-editor-appearance-'));
  fs.writeFileSync(path.join(mod, 'descriptor.mod'), 'name="Scratch"');
  return mod;
}

it('edits a repeated weight without rewriting other genes, variables or comments', () => {
  const input = '@a = 0.2\r\nsample = { # keep\r\n gene_x = {\r\n' +
    '  5 = { name = x range = { @a 0.4 } }\r\n  5 = { name = y range = { 0.4 0.8 } }\r\n }\r\n' +
    ' skin_color = { 4 = { 0.2 0.4 1 0.6 } }\r\n}\r\nother = { }';
  const { definitions } = readAppearance(input, false);
  const [gene, color] = definitions[0].groups;
  assert.equal(gene.rows.length, 2);
  assert.equal(gene.rows[0].values[0].value, '@a');
  assert.equal(color.rows[0].values.length, 4);
  for (const weight of ['.5', '1.']) {
    const partial = patchText(input, keySpan(gene.rows[0].field), weight);
    assert.equal(readAppearance(partial, false).definitions[0].groups[0].rows[0].field.key, weight);
  }
  const changed = patchText(input, keySpan(gene.rows[1].field), '25');
  assert.equal(changed, input.replace('5 = { name = y', '25 = { name = y'));
  const copy = cloneEthnicity(changed, 0, 'my_han');
  assert.ok(copy.startsWith('@a = 0.2\r\n'));
  assert.ok(copy.includes('my_han = { # keep'));
  assert.ok(!copy.includes('other'));
  assert.throws(() => cloneEthnicity(changed, 0, 'other'));
  assert.throws(() => cloneEthnicity(changed, 0, '../bad'));
});

it('finds CK3 appearance files by name, path and body including later pages', { skip: !available }, async () => {
  const han = await listVanillaFiles({ search: path.basename(hanPath) });
  assert.ok(han.files.some(f => f.relativePath === hanPath));
  const cultures = await listVanillaFiles({ category: 'cultures', searchContent: true, search: 'asian_han_chinese' });
  assert.ok(cultures.files.some(f => f.relativePath === culturePath));
  const page1 = await listVanillaFiles({ category: 'ethnicities', limit: 1 });
  const page2 = await listVanillaFiles({ search: 'common\\ethnicities\\', limit: 1, offset: 1 });
  assert.ok(page1.total > 1);
  assert.notEqual(page1.files[0].relativePath, page2.files[0].relativePath);
  assert.ok((await listVanillaFiles({ category: 'assets', extension: 'asset' })).total > 0);
});

it('allows a separate ethnicity and changes only the target culture in a scratch Mod', { skip: !available }, t => {
  const modPath = scratchMod();
  t.after(() => fs.rmSync(modPath, { recursive: true }));
  const han = readVanillaFile(hanPath);
  const content = cloneEthnicity(han.content, 0, 'my_han');
  const clone = { modPath, relativePath: 'common/ethnicities/zz_my_han.txt', content, bom: true };
  createModFile(clone);
  assert.throws(() => createModFile(clone));
  const copy = { modPath, vanillaRelativePath: culturePath };
  assert.ok(copyVanillaToMod(copy).success);
  const original = readModFile(modPath, culturePath);
  const { definitions } = readAppearance(original.content, true);
  const hanRow = definitions.find(d => d.def.key === 'han')!.groups[0].rows[0];
  const edited = patchText(original.content, hanRow.target!, 'my_han');
  const write = { modPath, relativePath: culturePath, content: edited, expectedModifiedAt: original.modifiedAt,
    lineEnding: original.lineEnding, validate: true, backup: true, bom: original.hasBom };
  const result = writeModFile(write);
  assert.ok(result.success);
  assert.ok(!result.issues.some(i => i.message.includes('my_han')));
  assert.equal(readModFile(modPath, culturePath).content, original.content.replace('asian_han_chinese', 'my_han'));
  assert.equal(copyVanillaToMod(copy).success, false);
  assert.equal(readModFile(modPath, culturePath).content, edited);
  const overwrite = copyVanillaToMod({ ...copy, overwrite: true });
  assert.equal(fs.readFileSync(overwrite.backupPath!, 'utf8').replace(/^\uFEFF/, ''), edited);
  assert.equal(readModFile(modPath, culturePath).content, original.content);
});

it('rejects invalid paths, binary writes, stale buffers and broken syntax without changing disk', t => {
  const modPath = scratchMod();
  t.after(() => fs.rmSync(modPath, { recursive: true }));
  const relativePath = 'common/traits/scratch.txt';
  assert.throws(() => resolveModWritePath('', relativePath));
  assert.throws(() => resolveModWritePath(modPath, '../escape.txt'));
  assert.throws(() => createModFile({ modPath, relativePath: 'hair.mesh' }));
  const initial = { modPath, relativePath, content: 'ok = { }', validate: true };
  assert.equal(createModFile({ ...initial, content: 'bad = {' }).success, false);
  assert.equal(fs.existsSync(path.join(modPath, relativePath)), false);
  createModFile(initial);
  assert.throws(() => writeModFile({ ...initial, expectedModifiedAt: 1 }));
  assert.equal(writeModFile({ ...initial, content: 'bad = {' }).success, false);
  assert.equal(readModFile(modPath, relativePath).content, initial.content);
});
