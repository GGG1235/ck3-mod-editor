import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  parseAssetFile,
  parseDnaFile,
  serializeAssetFile,
  serializeDnaFile,
  toByteSlider,
} from '../src/core/models/assetAndDna';
import { saveAssetFile, saveDnaFile } from '../src/electron/modelService';
import { readMeshSettings, textureKeys } from '../src/renderer/utils/meshSettings';

const dnaPath = 'common/dna_data/example.txt';
const assetPath = 'gfx/models/example.asset';
const dna = `
@preset = "text with spaces"
unknown = yes
example = {
  portrait_info = {
    type = female
    id = 42
    genes = {
      hair_color = { 1 0 255 1 }
      chin = { "a" 1 "b" 32 }
      special = { foo = yes }
      short = { "x" 123 }
      other = @preset
      out_of_range = { "test" 256 "test" 0 }
    }
    accessories = { item = "crown" }
  }
  enabled = yes
}
string_entry = { dna = "opaque" }
`;
const asset = `
pdxmesh = {
  name = "example_mesh"
  file = "example.mesh"
  animation = { id = "walk" type = "walk.anim" speed = 2 }
}
entity = {
  name = "example"
  locator = { name = "repeated" position = { 1 2 3 } }
  locator = { name = "repeated" position = { 4 5 6 } }
}
`;

describe('Model Studio round trips', () => {
  it('edits just the selected material, even when both use the same shape name', () => {
    const raw = [
      '# texture_diffuse = "comment.dds"',
      'other = { texture_diffuse = "nested.dds" }',
      'meshsettings = { name = "shape" index = 0 texture_diffuse = "first.dds" texture_normal = bare.dds }',
      'meshsettings = {',
      '  name = "shape" index = 1',
      '  texture_diffuse = "second.dds" # retain',
      '  texture_specular = "spec.dds"',
      '}',
    ].join('\r\n');
    const { groups } = readMeshSettings(raw);
    assert.deepEqual(groups.map(g => [g.name, g.index]), [['shape', '0'], ['shape', '1']]);
    assert.deepEqual(textureKeys.map(k => groups[0].texture(k)), ['first.dds', 'bare.dds', '']);
    assert.deepEqual(textureKeys.map(k => groups[1].texture(k)), ['second.dds', '', 'spec.dds']);
    const edited = groups[1].setTexture('texture_diffuse', 'new.dds');
    assert.equal(edited, raw.replace('second.dds', 'new.dds'));
    const added = readMeshSettings(edited).groups[1].setTexture('texture_normal', 'added.dds');
    assert.equal(added, edited.slice(0, -1) + '\ttexture_normal = "added.dds"\r\n}');
    const cleared = readMeshSettings(added).groups[1].setTexture('texture_specular', '');
    assert.equal(cleared, added.replace('texture_specular = "spec.dds"', ''));
    assert.deepEqual(textureKeys.map(k => readMeshSettings(cleared).groups[1].texture(k)), ['new.dds', 'added.dds', '']);
    assert.equal(readMeshSettings(cleared).groups[0].texture('texture_normal'), 'bare.dds');
  });

  it('supports empty, inline and legacy settings and leaves malformed manual edits alone', () => {
    const created = readMeshSettings().groups[0].setTexture('texture_diffuse', 'a.dds');
    assert.equal(readMeshSettings(created).groups[0].texture('texture_diffuse'), 'a.dds');
    const inline = readMeshSettings('meshsettings = {}').groups[0].setTexture('texture_normal', 'n.dds');
    assert.equal(readMeshSettings(inline).groups[0].texture('texture_normal'), 'n.dds');
    const legacy = 'texture_diffuse = "old.dds"';
    assert.equal(readMeshSettings(legacy).groups[0].setTexture('texture_diffuse', 'b.dds'), 'texture_diffuse = "b.dds"');
    const incomplete = 'meshsettings = { texture_normal = "manual.dds"';
    const parsed = readMeshSettings(incomplete);
    assert.ok(parsed.errors.length);
    assert.equal(parsed.groups[0].setTexture('texture_normal', 'n.dds'), incomplete);
  });

  it('preserves byte values, nested portrait fields, unsupported genes and DNA strings', () => {
    assert.deepEqual([0, 1, 2, 127, 255].map(toByteSlider), [0, 1, 2, 127, 255]);
    const file = parseDnaFile(dna, dnaPath, 'mod');
    assert.deepEqual(file.issues, []);
    assert.equal(file.entries[0].genes.length, 2);
    file.entries[0].genes[1].value = 7;
    const result = serializeDnaFile(file.entries, file.header, file.extraRaw);
    assert.match(result, /hair_color = \{ 1 0 255 1 \}/);
    assert.match(result, /chin = \{ "a" 7 "b" 32 \}/);
    assert.match(result, /type = female/);
    assert.match(result, /id = 42/);
    assert.match(result, /item = "crown"/);
    assert.match(result, /special = \{ foo = yes \}/);
    assert.match(result, /short = \{ "x" 123 \}/);
    assert.match(result, /out_of_range = \{ "test" 256 "test" 0 \}/);
    assert.match(result, /unknown = yes/);
    assert.match(result, /@preset = "text with spaces"/);
    assert.doesNotMatch(result.slice(result.indexOf('string_entry')), /portrait_info/);
    const reparsed = parseDnaFile(result, dnaPath, 'mod');
    assert.deepEqual(reparsed.issues, []);
    assert.deepEqual(reparsed.entries, file.entries);
  });

  it('keeps same-name locator positions separate and preserves unknown animation properties', () => {
    const file = parseAssetFile(asset, assetPath, 'mod');
    const locators = file.entities[0].locators!;
    assert.equal(locators.length, 2);
    assert.equal(locators[0].name, locators[1].name);
    locators[1].name = 'renamed';
    const result = serializeAssetFile(file);
    const reparsed = parseAssetFile(result, assetPath, 'mod');
    assert.deepEqual(reparsed.issues, []);
    assert.deepEqual(reparsed.entities, file.entities);
    assert.match(result, /speed = 2/);
    assert.match(result, /name = "repeated"\s+position = \{ 1 2 3 \}/);
    assert.match(result, /name = "renamed"\s+position = \{ 4 5 6 \}/);
  });
});

describe('Model Studio save guards', () => {
  it('refuses missing Mod paths before any write', () => {
    const data = parseAssetFile(asset, assetPath, 'vanilla');
    assert.throws(() => saveAssetFile({ data, relativePath: assetPath, modPath: '' }), /Mod/);
    assert.throws(() => saveDnaFile({ entries: [], relativePath: dnaPath, modPath: ' ' }), /Mod/);
  });

  it('checks source, output and on-disk content before writing or replacing backups', (t) => {
    const modPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ck3-model-save-'));
    t.after(() => fs.rmSync(modPath, { recursive: true, force: true }));
    fs.writeFileSync(path.join(modPath, 'descriptor.mod'), 'name="fixture"');
    for (const relativePath of [assetPath, dnaPath]) {
      const target = path.join(modPath, relativePath);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, 'external = { change = yes }');
      const data = parseAssetFile(asset, assetPath, 'vanilla');
      const parsed = parseDnaFile(dna, dnaPath, 'vanilla');
      const write = (overwrite = false) => relativePath === assetPath
        ? saveAssetFile({ modPath, relativePath, data, backup: true, overwrite })
        : saveDnaFile({ ...parsed, modPath, relativePath, backup: true, overwrite });
      if (relativePath === dnaPath) {
        parsed.entries[0].genes[0].value = 256;
        assert.throws(() => write(true), /255/);
        parsed.entries[0].genes[0].value = 0;
        parsed.entries[0].genes.push(parsed.entries[0].genes[0]);
        assert.throws(() => write(true), /重复/);
        parsed.entries[0].genes.pop();
      }
      const blocked = write();
      assert.equal(blocked.success, false);
      assert.equal(blocked.issues[0].code, 'MODEL_FILE_CHANGED');
      parsed.extraRaw = data.extraRaw = 'missing_close = {';
      assert.throws(() => write(true), /未保存/);
      parsed.extraRaw = data.extraRaw = '';
      parsed.rawContent = data.rawContent = 'bad_input = {';
      assert.throws(() => write(true), /原文件/);
      assert.equal(fs.readFileSync(target, 'utf8'), 'external = { change = yes }');
      assert.equal(fs.existsSync(target + '.bak'), false);
      parsed.rawContent = dna;
      data.rawContent = asset;
      const saved = write(true);
      assert.ok(saved.success);
      assert.equal(fs.readFileSync(target + '.bak', 'utf8'), 'external = { change = yes }');
      assert.equal(fs.readFileSync(target, 'utf8'), '\ufeff' + saved.writtenContent);
      parsed.rawContent = data.rawContent = saved.writtenContent;
      assert.ok(write().success);
    }
  });
});
