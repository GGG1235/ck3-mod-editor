import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  COMMON_REPLACE_PATH_PRESETS,
  TOTAL_CONVERSION_FOLDERS,
  allocateUniqueProvinceRgb,
  exportMeshToObjString,
  parseAssetFile,
  parseBookmarksFile,
  parseDefinitionCsv,
  parseDnaFile,
  parseHistoryCharactersFile,
  parseHistoryProvincesFile,
  parseHistoryTitlesFile,
  parseLandedTitlesFile,
  parseModDescriptor,
  parsePdxMeshBuffer,
  serializeAssetFile,
  serializeBookmarksFile,
  serializeDefinitionCsv,
  serializeDnaFile,
  serializeHistoryCharactersFile,
  serializeHistoryProvincesFile,
  serializeHistoryTitlesFile,
  serializeLandedTitlesFile,
  serializeModDescriptor,
} from '../src/core/index';

const CK3_GAME_DIR = 'E:\\Steam\\steamapps\\common\\Crusader Kings III\\game';

describe('Descriptor replace_path & dependencies (v0.2)', () => {
  it('round-trips repeated replace_path entries and dependencies list', () => {
    const raw =
      'version="2.0.0"\n' +
      'name="TC Mod"\n' +
      'supported_version="1.21.*"\n' +
      'replace_path="common/landed_titles"\n' +
      'replace_path="history/characters"\n' +
      'replace_path="map_data"\n' +
      'dependencies={\n' +
      '\t"Base Library"\n' +
      '\t"Chinese Font Enhance"\n' +
      '}\n' +
      'path="mod/tc_mod"\n';

    const desc = parseModDescriptor(raw);
    assert.deepEqual(desc.replacePaths, [
      'common/landed_titles',
      'history/characters',
      'map_data',
    ]);
    assert.deepEqual(desc.dependencies, ['Base Library', 'Chinese Font Enhance']);

    const out = serializeModDescriptor(desc, { includePath: true });
    assert.ok(out.includes('replace_path="common/landed_titles"'));
    assert.ok(out.includes('replace_path="history/characters"'));
    assert.ok(out.includes('dependencies={'));

    const reparsed = parseModDescriptor(out);
    assert.deepEqual(reparsed.replacePaths, desc.replacePaths);
    assert.deepEqual(reparsed.dependencies, desc.dependencies);

    assert.ok(TOTAL_CONVERSION_FOLDERS.includes('common/landed_titles'));
    assert.ok(COMMON_REPLACE_PATH_PRESETS.includes('map_data'));
  });
});

describe('Landed Titles 6-tier Hierarchy', () => {
  it('parses real vanilla 02_china.txt (h_/e_/k_/d_/c_/b_) and round-trips cleanly', () => {
    const raw = fs.readFileSync(
      path.join(CK3_GAME_DIR, 'common/landed_titles/02_china.txt'),
      'utf-8'
    );
    const parsed = parseLandedTitlesFile(raw);
    assert.equal(parsed.issues.length, 0);
    assert.ok(parsed.titles.length > 0);
    assert.equal(parsed.titles[0].id, 'h_china');
    assert.equal(parsed.titles[0].tier, 'h');
    assert.deepEqual(parsed.titles[0].color, [230, 180, 10]);

    const eZhongyuan = parsed.titles[0].children.find((c) => c.id === 'e_zhongyuan');
    assert.ok(eZhongyuan);
    assert.equal(eZhongyuan.tier, 'e');
    const kHenan = eZhongyuan.children.find((c) => c.id === 'k_henan');
    assert.ok(kHenan);
    const dDongji = kHenan.children.find((c) => c.id === 'd_dongji');
    assert.ok(dDongji);
    const cHenan = dDongji.children.find((c) => c.id === 'c_henan');
    assert.ok(cHenan);
    const bLuoyang = cHenan.children.find((c) => c.id === 'b_luoyang');
    assert.ok(bLuoyang);
    assert.equal(bLuoyang.province, 9780);

    // Round-trip top title
    const serialized = serializeLandedTitlesFile([parsed.titles[0]], parsed.header);
    const reparsed = parseLandedTitlesFile(serialized);
    assert.equal(reparsed.issues.length, 0);
    assert.equal(reparsed.titles[0].id, 'h_china');
    assert.ok(reparsed.titles[0].extraRaw?.includes('can_create'));
  });
});

describe('Bookmarks & History Parsers', () => {
  it('parses real vanilla 00_bookmarks.txt and round-trips cleanly', () => {
    const raw = fs.readFileSync(
      path.join(CK3_GAME_DIR, 'common/bookmarks/bookmarks/00_bookmarks.txt'),
      'utf-8'
    );
    const parsed = parseBookmarksFile(raw);
    assert.equal(parsed.issues.length, 0);
    assert.ok(parsed.bookmarks.length > 0);
    assert.equal(parsed.bookmarks[0].id, 'bm_867_persia');
    assert.equal(parsed.bookmarks[0].startDate, '867.1.1');
    assert.equal(parsed.bookmarks[0].isPlayable, true);
    assert.ok(parsed.bookmarks[0].characters.length > 0);
    assert.equal(parsed.bookmarks[0].characters[0].title, 'k_makran');

    const serialized = serializeBookmarksFile(parsed.bookmarks.slice(0, 2), parsed.header);
    const reparsed = parseBookmarksFile(serialized);
    assert.equal(reparsed.issues.length, 0);
    assert.equal(reparsed.bookmarks[0].id, 'bm_867_persia');
    assert.equal(reparsed.bookmarks[0].characters[0].historyId, 163101);
  });

  it('parses real vanilla history/characters/afar.txt and round-trips cleanly', () => {
    const raw = fs.readFileSync(
      path.join(CK3_GAME_DIR, 'history/characters/afar.txt'),
      'utf-8'
    );
    const parsed = parseHistoryCharactersFile(raw);
    assert.equal(parsed.issues.length, 0);
    assert.ok(parsed.characters.length > 5);
    assert.equal(parsed.characters[0].id, '145665');
    assert.equal(parsed.characters[0].name, 'Rahad');
    assert.equal(parsed.characters[0].religion, 'waaqism_pagan');
    assert.ok(parsed.characters[0].dateEvents.some((d) => d.date === '851.1.1'));

    const serialized = serializeHistoryCharactersFile(parsed.characters, parsed.header);
    const reparsed = parseHistoryCharactersFile(serialized);
    assert.equal(reparsed.issues.length, 0);
    assert.equal(reparsed.characters.length, parsed.characters.length);
    assert.equal(reparsed.characters[0].religion, 'waaqism_pagan');
  });

  it('parses real vanilla history/titles/00_other_titles.txt and round-trips cleanly', () => {
    const raw = fs.readFileSync(
      path.join(CK3_GAME_DIR, 'history/titles/00_other_titles.txt'),
      'utf-8'
    );
    const parsed = parseHistoryTitlesFile(raw);
    assert.equal(parsed.issues.length, 0);
    assert.ok(parsed.entries.length > 0);
    const papal = parsed.entries.find((e) => e.titleId === 'k_papal_state');
    assert.ok(papal);
    assert.ok(papal.changes.length > 10);
    assert.equal(papal.changes[0].date, '30.1.1');
    assert.equal(papal.changes[0].holder, '145292');

    const serialized = serializeHistoryTitlesFile([papal], parsed.header);
    const reparsed = parseHistoryTitlesFile(serialized);
    assert.equal(reparsed.issues.length, 0);
    assert.equal(reparsed.entries[0].changes.length, papal.changes.length);
  });

  it('parses real vanilla history/provinces/k_abyssinia.txt and round-trips cleanly', () => {
    const raw = fs.readFileSync(
      path.join(CK3_GAME_DIR, 'history/provinces/k_abyssinia.txt'),
      'utf-8'
    );
    const parsed = parseHistoryProvincesFile(raw);
    assert.equal(parsed.issues.length, 0);
    assert.ok(parsed.entries.length > 0);
    const aksum = parsed.entries.find((e) => e.provinceId === 8289);
    assert.ok(aksum);
    assert.equal(aksum.culture, 'ethiopian');
    assert.equal(aksum.religion, 'ethiopian_rite');
    assert.equal(aksum.holding, 'castle_holding');

    const serialized = serializeHistoryProvincesFile([aksum], parsed.header);
    const reparsed = parseHistoryProvincesFile(serialized);
    assert.equal(reparsed.issues.length, 0);
    assert.equal(reparsed.entries[0].provinceId, 8289);
    assert.equal(reparsed.entries[0].religion, 'ethiopian_rite');
  });
});

describe('Map definition.csv', () => {
  it('parses real vanilla definition.csv, allocates unique RGB, and round-trips cleanly', () => {
    const raw = fs.readFileSync(path.join(CK3_GAME_DIR, 'map_data/definition.csv'), 'utf-8');
    const defs = parseDefinitionCsv(raw);
    assert.ok(defs.length > 10000, `Expected >10000 provinces, got ${defs.length}`);
    assert.equal(defs[0].id, 0);
    assert.equal(defs[1].id, 1);
    assert.equal(defs[1].name, 'VESTFIRDIR');

    const [nr, ng, nb] = allocateUniqueProvinceRgb(defs);
    assert.ok(!defs.some((d) => d.r === nr && d.g === ng && d.b === nb));

    const sample = defs.slice(0, 50);
    const serialized = serializeDefinitionCsv(sample);
    const reparsed = parseDefinitionCsv(serialized);
    assert.equal(reparsed.length, 50);
    assert.deepEqual(reparsed[1], defs[1]);
  });
});

describe('Paradox 3D .mesh Parser & OBJ Exporter', () => {
  it('parses real CK3 .mesh binary and exports valid Wavefront .obj', () => {
    const rel = 'gfx/models/artifacts/afr/afr_artifact_berber_dagger_01_a.mesh';
    const buf = fs.readFileSync(path.join(CK3_GAME_DIR, rel));
    const mesh = parsePdxMeshBuffer(buf, rel, 'vanilla');

    assert.equal(mesh.source, 'vanilla');
    assert.equal(mesh.version, '1.0');
    assert.ok(mesh.subMeshes.length >= 2);
    assert.ok(mesh.vertexCount > 1000);
    assert.ok(mesh.triangleCount > 1000);
    assert.ok(mesh.diffusePath?.endsWith('.dds'));

    const obj = exportMeshToObjString(mesh);
    assert.ok(obj.includes('o afr_artifact_berber_dagger_01_aShape'));
    assert.ok(obj.includes('\nv '));
    assert.ok(obj.includes('\nvt '));
    assert.ok(obj.includes('\nvn '));
    assert.ok(obj.includes('\nf '));
  });
});

describe('.asset & DNA Parsers', () => {
  it('parses real vanilla _city_entities.asset and round-trips cleanly', () => {
    const rel = 'gfx/models/_city_entities.asset';
    const raw = fs.readFileSync(path.join(CK3_GAME_DIR, rel), 'utf-8');
    const parsed = parseAssetFile(raw, rel, 'vanilla');
    assert.equal(parsed.issues.length, 0);
    assert.ok(parsed.entities.length > 0);
    assert.equal(parsed.entities[0].name, 'city_siege_effect');

    const serialized = serializeAssetFile(parsed);
    const reparsed = parseAssetFile(serialized, rel, 'vanilla');
    assert.equal(reparsed.issues.length, 0);
    assert.equal(reparsed.entities.length, parsed.entities.length);
  });

  it('parses real vanilla common/dna_data/00_dna.txt and round-trips color + morph genes', () => {
    const rel = 'common/dna_data/00_dna.txt';
    const raw = fs.readFileSync(path.join(CK3_GAME_DIR, rel), 'utf-8');
    const parsed = parseDnaFile(raw, rel, 'vanilla');
    assert.equal(parsed.issues.length, 0);
    assert.ok(parsed.entries.length > 10);
    const halfdan = parsed.entries[0];
    assert.equal(halfdan.id, '163112_halfdan_whiteshirt');
    const hairColor = halfdan.genes.find((g) => g.gene === 'hair_color');
    assert.ok(hairColor);
    assert.equal(hairColor.template, '137');
    assert.equal(hairColor.value, 167);
    const chinFwd = halfdan.genes.find((g) => g.gene === 'gene_chin_forward');
    assert.ok(chinFwd);
    assert.equal(chinFwd.template, 'chin_forward_neg');
    assert.equal(chinFwd.value, 98);

    const serialized = serializeDnaFile([halfdan], parsed.header);
    const reparsed = parseDnaFile(serialized, rel, 'vanilla');
    assert.equal(reparsed.issues.length, 0);
    assert.equal(reparsed.entries[0].genes.length, halfdan.genes.length);
    const hairColor2 = reparsed.entries[0].genes.find((g) => g.gene === 'hair_color');
    assert.deepEqual(hairColor2, hairColor);
  });
});
