import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { itWithGameFile, itWithWorkshopFile } from './ck3Fixtures';

import {
  STANDARD_MOD_FOLDERS,
  UTF8_BOM,
  buildStarterModFiles,
  decodeDds,
  decodeDdsFileInfo,
  decodeDdsToPngBuffer,
  decodeDdsToPngDataUrl,
  parseClausewitz,
  parseDecisionsFile,
  parseEventsFile,
  parseLocalizationYml,
  parseModDescriptor,
  parseModifiersFile,
  parseTraitsFile,
  serializeAst,
  serializeDecisionsFile,
  serializeEventsFile,
  serializeLocalizationYml,
  serializeModDescriptor,
  serializeModifiersFile,
  serializeTraitsFile,
  tokenizeClausewitz,
  validateClausewitzSyntax,
  validateContent,
  validateEventsSyntax,
  validateLocalizationSyntax,
  validateModDescriptor,
} from '../src/core/index';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function createSyntheticDdsHeader(params: {
  width: number;
  height: number;
  pfFlags: number;
  fourCC?: string;
  rgbBitCount?: number;
  rMask?: number;
  gMask?: number;
  bMask?: number;
  aMask?: number;
  dxgiFormat?: number;
}): Buffer {
  const hasDx10 = params.fourCC === 'DX10';
  const buf = Buffer.alloc(hasDx10 ? 148 : 128, 0);
  buf.write('DDS ', 0, 4, 'ascii');
  buf.writeUInt32LE(124, 4); // dwSize
  buf.writeUInt32LE(params.height, 12);
  buf.writeUInt32LE(params.width, 16);
  buf.writeUInt32LE(32, 76); // ddspf.dwSize
  buf.writeUInt32LE(params.pfFlags, 80);
  if (params.fourCC) {
    buf.write(params.fourCC, 84, 4, 'ascii');
  }
  buf.writeUInt32LE(params.rgbBitCount ?? 0, 88);
  buf.writeUInt32LE((params.rMask ?? 0) >>> 0, 92);
  buf.writeUInt32LE((params.gMask ?? 0) >>> 0, 96);
  buf.writeUInt32LE((params.bMask ?? 0) >>> 0, 100);
  buf.writeUInt32LE((params.aMask ?? 0) >>> 0, 104);
  if (hasDx10) {
    buf.writeUInt32LE(params.dxgiFormat ?? 0, 128);
  }
  return buf;
}

describe('Clausewitz Lexer & AST Parser', () => {
  it('strips UTF-8 BOM, tracks line/col, and parses operators, variables, comments, and escapes', () => {
    const input =
      '\uFEFF# Top comment\n' +
      '@bonus = 5\n' +
      'test_block = {\n' +
      '\tcount >= 3\n' +
      '\tvalue <= @bonus\n' +
      '\tother != 0\n' +
      '\topt ?= yes\n' +
      '\tstrict > 1\n' +
      '\tlow < 10\n' +
      '\tlabel = "Hello \\"CK3\\"\\nWorld"\n' +
      '\titems = { alpha beta gamma }\n' +
      '\tcolor = rgb { 255 128 0 }\n' +
      '}\n';

    const { tokens, hasBom, errors } = tokenizeClausewitz(input);
    assert.equal(hasBom, true);
    assert.equal(errors.length, 0);
    assert.equal(tokens[0].value, '@bonus');
    assert.equal(tokens[0].line, 2);
    assert.equal(tokens[0].column, 1);

    const parsed = parseClausewitz(input);
    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.ast.hasBom, true);
    assert.equal(parsed.ast.variables['@bonus'], '5');
    assert.equal(parsed.ast.statements.length, 2);

    const testBlock = parsed.ast.statements[1];
    assert.equal(testBlock.kind, 'assignment');
    assert.equal(testBlock.key, 'test_block');
    assert.equal(testBlock.value.kind, 'block');
    assert.equal(testBlock.value.statements.length, 9);

    const serialized = serializeAst(parsed.ast);
    const reparsed = parseClausewitz(serialized);
    assert.equal(reparsed.errors.length, 0);
    assert.equal(reparsed.ast.statements.length, 2);
    assert.equal(reparsed.ast.variables['@bonus'], '5');
  });
});

describe('Typed Clausewitz Round-Trips', () => {
  it('round-trips ModDescriptor and enforces forward slashes in path', () => {
    const raw =
      'version="1.2.3"\n' +
      'tags={\n' +
      '\t"Gameplay"\n' +
      '\t"Character Focuses"\n' +
      '}\n' +
      'name="测试 Mod"\n' +
      'supported_version="1.21.*"\n' +
      'replace_path="common/traits"\n' +
      'custom_flag="keep_me"\n' +
      'path="mod\\my_cool_mod"\n';

    const desc = parseModDescriptor(raw);
    assert.equal(desc.name, '测试 Mod');
    assert.equal(desc.version, '1.2.3');
    assert.equal(desc.supportedVersion, '1.21.*');
    assert.deepEqual(desc.tags, ['Gameplay', 'Character Focuses']);
    assert.deepEqual(desc.replacePaths, ['common/traits']);
    assert.equal(desc.path, 'mod/my_cool_mod');
    assert.ok(desc.rawExtra?.includes('custom_flag'));

    const out = serializeModDescriptor(desc, { externalPathId: 'my_cool_mod' });
    assert.ok(out.includes('path="mod/my_cool_mod"'));
    assert.ok(!out.includes('path="mod\\my_cool_mod"'));

    const reparsed = parseModDescriptor(out);
    assert.equal(reparsed.name, desc.name);
    assert.deepEqual(reparsed.tags, desc.tags);
    assert.deepEqual(reparsed.replacePaths, desc.replacePaths);
    assert.equal(reparsed.path, 'mod/my_cool_mod');
  });

  it('round-trips TraitData[] preserving unknown blocks, flags, opposites, and @vars', () => {
    const raw =
      '@compat_hi = 25\n\n' +
      'my_hero = {\n' +
      '\tcategory = personality\n' +
      '\tgood = yes\n' +
      '\truler_designer_cost = 40\n' +
      '\tdiplomacy = 3\n' +
      '\thealth = 0.5\n' +
      '\tai_boldness = 30\n' +
      '\topposites = { craven lazy }\n' +
      '\tcompatibility = {\n' +
      '\t\tbrave = @compat_hi\n' +
      '\t}\n' +
      '\tflag = heroic_flag\n' +
      '\tflag = special_flag\n' +
      '\tculture_modifier = {\n' +
      '\t\tparameter = test_param\n' +
      '\t\tvassal_opinion = 5\n' +
      '\t}\n' +
      '}\n';

    const first = parseTraitsFile(raw);
    assert.equal(first.issues.length, 0);
    assert.equal(first.entries.length, 1);
    assert.equal(first.header['@compat_hi'], '25');
    const t = first.entries[0];
    assert.equal(t.id, 'my_hero');
    assert.equal(t.good, true);
    assert.equal(t.stats.diplomacy, 3);
    assert.equal(t.stats.health, 0.5);
    assert.equal(t.aiValues?.ai_boldness, 30);
    assert.deepEqual(t.opposites, ['craven', 'lazy']);
    assert.equal(t.compatibility?.brave, 25);
    assert.deepEqual(t.flags, ['heroic_flag', 'special_flag']);
    assert.ok(t.rawExtra?.includes('culture_modifier'));

    const serialized = serializeTraitsFile(first.entries, first.header);
    const second = parseTraitsFile(serialized);
    assert.equal(second.issues.length, 0);
    assert.deepEqual(second.entries[0].opposites, ['craven', 'lazy']);
    assert.equal(second.entries[0].stats.diplomacy, 3);
    assert.deepEqual(second.entries[0].flags, ['heroic_flag', 'special_flag']);
    assert.ok(second.entries[0].rawExtra?.includes('culture_modifier'));
  });

  it('round-trips DecisionData[] with cost, cooldown, triggers, effects, and extra blocks', () => {
    const raw =
      'forge_crown_decision = {\n' +
      '\tpicture = {\n' +
      '\t\treference = "gfx/interface/illustrations/decisions/decision_dynasty_house.dds"\n' +
      '\t}\n' +
      '\tdecision_group_type = major\n' +
      '\tmajor = yes\n' +
      '\tcooldown = {\n' +
      '\t\tyears = 5\n' +
      '\t}\n' +
      '\tis_shown = {\n' +
      '\t\tis_ruler = yes\n' +
      '\t}\n' +
      '\tis_valid = {\n' +
      '\t\tgold >= 100\n' +
      '\t}\n' +
      '\tcost = {\n' +
      '\t\tgold = 100\n' +
      '\t\tprestige = 250\n' +
      '\t}\n' +
      '\teffect = {\n' +
      '\t\tadd_prestige = 500\n' +
      '\t}\n' +
      '\tai_check_interval = 12\n' +
      '\tai_will_do = {\n' +
      '\t\tbase = 50\n' +
      '\t}\n' +
      '}\n';

    const first = parseDecisionsFile(raw);
    assert.equal(first.issues.length, 0);
    assert.equal(first.entries.length, 1);
    const d = first.entries[0];
    assert.equal(d.id, 'forge_crown_decision');
    assert.equal(d.major, true);
    assert.equal(d.cooldown?.years, 5);
    assert.equal(d.cost?.gold, 100);
    assert.equal(d.cost?.prestige, 250);
    assert.equal(d.decisionGroupType, 'major');
    assert.ok(d.picture?.endsWith('decision_dynasty_house.dds'));

    const serialized = serializeDecisionsFile(first.entries, first.header);
    const second = parseDecisionsFile(serialized);
    assert.equal(second.issues.length, 0);
    assert.equal(second.entries[0].id, 'forge_crown_decision');
    assert.equal(second.entries[0].cost?.gold, 100);
    assert.equal(second.entries[0].cooldown?.years, 5);
    assert.ok(second.entries[0].effect?.includes('add_prestige = 500'));
  });

  it('round-trips EventData[] with namespace, portraits, and options', () => {
    const raw =
      'namespace = my_events\n\n' +
      'my_events.0001 = {\n' +
      '\ttype = character_event\n' +
      '\ttitle = my_events.0001.t\n' +
      '\tdesc = my_events.0001.desc\n' +
      '\ttheme = diplomacy\n' +
      '\tleft_portrait = {\n' +
      '\t\tcharacter = root\n' +
      '\t\tanimation = personality_honorable\n' +
      '\t}\n' +
      '\ttrigger = {\n' +
      '\t\tis_adult = yes\n' +
      '\t}\n' +
      '\toption = {\n' +
      '\t\tname = my_events.0001.a\n' +
      '\t\tadd_gold = 100\n' +
      '\t\tai_chance = {\n' +
      '\t\t\tbase = 100\n' +
      '\t\t}\n' +
      '\t}\n' +
      '}\n';

    const first = parseEventsFile(raw);
    assert.equal(first.issues.length, 0);
    assert.equal(first.namespace, 'my_events');
    assert.equal(first.events.length, 1);
    assert.equal(first.events[0].portraits.length, 1);
    assert.equal(first.events[0].portraits[0].animation, 'personality_honorable');
    assert.equal(first.events[0].options.length, 1);
    assert.ok(first.events[0].options[0].effect?.includes('add_gold = 100'));

    const serialized = serializeEventsFile(first.namespace, first.events, first.header);
    const second = parseEventsFile(serialized);
    assert.equal(second.issues.length, 0);
    assert.equal(second.namespace, 'my_events');
    assert.equal(second.events[0].id, 'my_events.0001');
    assert.equal(second.events[0].options[0].name, 'my_events.0001.a');
    assert.ok(second.events[0].options[0].effect?.includes('add_gold = 100'));
  });

  it('round-trips ModifierData[] preserving stats and extra fields', () => {
    const raw =
      'golden_age_modifier = {\n' +
      '\ticon = stewardship_positive\n' +
      '\tstacking = no\n' +
      '\tstewardship = 2\n' +
      '\tmonthly_income_mult = 0.15\n' +
      '}\n';

    const first = parseModifiersFile(raw);
    assert.equal(first.issues.length, 0);
    assert.equal(first.entries.length, 1);
    assert.equal(first.entries[0].icon, 'stewardship_positive');
    assert.equal(first.entries[0].stacking, false);
    assert.equal(first.entries[0].stats.stewardship, 2);
    assert.equal(first.entries[0].stats.monthly_income_mult, 0.15);

    const serialized = serializeModifiersFile(first.entries, first.header);
    const second = parseModifiersFile(serialized);
    assert.equal(second.issues.length, 0);
    assert.equal(second.entries[0].id, 'golden_age_modifier');
    assert.equal(second.entries[0].stats.monthly_income_mult, 0.15);
  });
});

describe('Localization .yml UTF-8 BOM & Round-Trip', () => {
  it('ALWAYS prepends UTF-8 BOM and preserves key order, version numbers, and escapes', () => {
    const entries = [
      { key: 'trait_hero', version: 0, value: '盖世英雄' },
      { key: 'trait_hero_desc', version: 1, value: '第一行\\n"引述"内容', comment: 'keep' },
      { key: 'decision_go', version: 0, value: '立刻启程' },
    ];

    const serialized = serializeLocalizationYml(entries, 'simp_chinese');
    assert.ok(serialized.startsWith(UTF8_BOM), 'Serialized .yml must start with UTF-8 BOM');
    assert.ok(serialized.includes('l_simp_chinese:'));
    assert.ok(serialized.includes(' trait_hero_desc:1 '));

    const parsed = parseLocalizationYml(serialized, 'simp_chinese');
    assert.equal(parsed.hasBom, true);
    assert.equal(parsed.headerKey, 'l_simp_chinese');
    assert.equal(parsed.language, 'simp_chinese');
    assert.equal(parsed.issues.length, 0);
    assert.equal(parsed.entries.length, 3);
    assert.deepEqual(parsed.entries.map((e) => e.key), [
      'trait_hero',
      'trait_hero_desc',
      'decision_go',
    ]);
    assert.equal(parsed.entries[1].version, 1);
    assert.equal(parsed.entries[1].value, '第一行\\n"引述"内容');
    assert.equal(parsed.entries[1].comment, 'keep');
  });
});

describe('Validator Error Detection', () => {
  it('detects unmatched braces, unclosed quotes, and dangling operators', () => {
    const openBraceIssues = validateClausewitzSyntax('foo = {\n\tbar = 1\n');
    assert.ok(openBraceIssues.some((i) => i.code === 'UNMATCHED_OPEN_BRACE'));

    const closeBraceIssues = validateClausewitzSyntax('foo = 1\n}\n');
    assert.ok(closeBraceIssues.some((i) => i.code === 'UNMATCHED_CLOSE_BRACE'));

    const quoteIssues = validateClausewitzSyntax('name = "unclosed string\n');
    assert.ok(quoteIssues.some((i) => i.code === 'UNCLOSED_STRING'));

    const danglingIssues = validateClausewitzSyntax('foo = {\n\tbar =\n}\n');
    assert.ok(danglingIssues.some((i) => i.code === 'DANGLING_OPERATOR'));

    const badOpIssues = validateClausewitzSyntax('foo ? bar\n');
    assert.ok(badOpIssues.some((i) => i.code === 'INVALID_OPERATOR'));
  });

  it('detects missing namespace in event files', () => {
    const issues = validateEventsSyntax('my_event.0001 = {\n\ttype = character_event\n}\n');
    assert.ok(issues.some((i) => i.code === 'MISSING_NAMESPACE'));
  });

  it('detects missing UTF-8 BOM and bad lines in localization .yml', () => {
    const issues = validateLocalizationSyntax('l_simp_chinese:\n test:0 "你好"\n');
    assert.ok(issues.some((i) => i.code === 'MISSING_UTF8_BOM'));

    const badHeader = validateLocalizationSyntax('\uFEFFtest:0 "hello"\n');
    assert.ok(badHeader.some((i) => i.code === 'MISSING_LOC_HEADER'));
  });

  it('validates ModDescriptor required name and backslash warning', () => {
    const issues = validateModDescriptor('path="mod\\bad"\n');
    assert.ok(issues.some((i) => i.code === 'MISSING_MOD_NAME'));
    assert.ok(issues.some((i) => i.code === 'BACKSLASH_IN_PATH'));
  });
});

describe('DDS Pure-TS Decoder & PNG Encoder', () => {
  itWithGameFile('decodes vanilla BGRA32 as PNG', 'gfx/interface/icons/traits/administrator.dds', bgraPath => {
    const bgraBuf = fs.readFileSync(bgraPath);
    const bgraInfo = decodeDdsFileInfo(bgraBuf);
    assert.equal(bgraInfo.width, 120);
    assert.equal(bgraInfo.height, 120);
    assert.equal(bgraInfo.format, 'BGRA32');
    assert.ok(bgraInfo.dataUrl.startsWith('data:image/png;base64,'));
    const bgraPng = decodeDdsToPngBuffer(bgraBuf).png;
    assert.deepEqual(bgraPng.subarray(0, 8), PNG_MAGIC);
  });

  itWithGameFile('decodes vanilla DXT5 as PNG', 'gfx/interface/icons/traits/adopted_no_inheritance.dds', dxt5Path => {
    const dxt5Buf = fs.readFileSync(dxt5Path);
    const dxt5Info = decodeDdsFileInfo(dxt5Buf);
    assert.equal(dxt5Info.width, 120);
    assert.equal(dxt5Info.height, 120);
    assert.equal(dxt5Info.format, 'DXT5');
    assert.ok(dxt5Info.dataUrl.startsWith('data:image/png;base64,'));
  });

  itWithGameFile('decodes vanilla DXT1 as PNG', 'gfx/interface/illustrations/decisions/concerted.dds', dxt1Path => {
    const dxt1Buf = fs.readFileSync(dxt1Path);
    const dxt1Result = decodeDdsToPngBuffer(dxt1Buf);
    assert.equal(dxt1Result.width, 1100);
    assert.equal(dxt1Result.height, 440);
    assert.equal(dxt1Result.format, 'DXT1');
    assert.deepEqual(dxt1Result.png.subarray(0, 8), PNG_MAGIC);
    assert.equal(dxt1Result.png.readUInt32BE(16), 1100);
    assert.equal(dxt1Result.png.readUInt32BE(20), 440);
  });

  it('supports synthetic DXT3 and DX10 headers cleanly', () => {
    // 4x4 DXT3 (1 block = 16 bytes)
    const dxt3Header = createSyntheticDdsHeader({
      width: 4,
      height: 4,
      pfFlags: 0x04,
      fourCC: 'DXT3',
    });
    const dxt3Data = Buffer.alloc(16, 0xff);
    const dxt3 = decodeDds(Buffer.concat([dxt3Header, dxt3Data]));
    assert.equal(dxt3.format, 'DXT3');
    assert.equal(dxt3.rgba.length, 64);
    assert.equal(dxt3.rgba[3], 255);

    // 4x4 DX10 BC3_UNORM (DXGI_FORMAT = 77)
    const dx10Header = createSyntheticDdsHeader({
      width: 4,
      height: 4,
      pfFlags: 0x04,
      fourCC: 'DX10',
      dxgiFormat: 77,
    });
    const dx10Data = Buffer.alloc(16, 0);
    dx10Data[0] = 200; // alpha0
    const dx10Url = decodeDdsToPngDataUrl(Buffer.concat([dx10Header, dx10Data]));
    assert.ok(dx10Url.startsWith('data:image/png;base64,'));

    // Unsupported DXGI format throws a clean error
    const unsupported = createSyntheticDdsHeader({
      width: 4,
      height: 4,
      pfFlags: 0x04,
      fourCC: 'DX10',
      dxgiFormat: 0, // DXGI_FORMAT_UNKNOWN
    });
    assert.throws(() => decodeDds(unsupported), /Unsupported DDS DX10/);
  });

  it('decodes BC7 UNORM and SRGB at mip 0 and rejects truncated blocks', () => {
    for (const dxgiFormat of [98, 99]) {
      const header = createSyntheticDdsHeader({ width: 4, height: 4, pfFlags: 4, fourCC: 'DX10', dxgiFormat });
      const white = Buffer.alloc(16, 255);
      white[0] = 0xc0; // mode 6, both RGBA endpoints and both p-bits set to 1s
      const result = decodeDds(Buffer.concat([header, white]));
      assert.equal(result.format, 'BC7');
      assert.deepEqual(result.rgba, new Uint8Array(4 * 4 * 4).fill(255));
      assert.throws(() => decodeDds(Buffer.concat([header, white.subarray(1)])), /end of BC7/);
    }
  });
});

describe('Real Vanilla CK3 & Workshop Mod Integration (READ-ONLY)', () => {
  itWithGameFile('parses vanilla 00_traits.txt cleanly', 'common/traits/00_traits.txt', file => {
    const raw = fs.readFileSync(file, 'utf-8');
    const result = parseTraitsFile(raw);
    assert.equal(result.issues.length, 0);
    assert.ok(result.entries.length > 200, `Expected >200 traits, got ${result.entries.length}`);
    assert.ok(result.entries.some((t) => t.id === 'education_intrigue_1'));
    assert.ok(result.header['@pos_compat_high'] !== undefined);
  });

  itWithGameFile('parses vanilla dynasty decisions', 'common/decisions/00_dynasty_decisions.txt', file => {
    const raw = fs.readFileSync(file, 'utf-8');
    const result = parseDecisionsFile(raw);
    assert.equal(result.issues.length, 0);
    assert.ok(result.entries.length > 0);
    assert.ok(result.entries.some((d) => d.id === 'create_cadet_branch_decision'));
  });

  itWithGameFile('parses vanilla blackmail events', 'events/blackmail_events.txt', file => {
    const evRaw = fs.readFileSync(file, 'utf-8');
    const ev = parseEventsFile(evRaw);
    assert.equal(ev.issues.length, 0);
    assert.equal(ev.namespace, 'blackmail');
    assert.ok(ev.events.some((e) => e.id === 'blackmail.0001'));
  });

  itWithGameFile('parses vanilla feast modifiers', 'common/modifiers/00_activity_feast_modifiers.txt', file => {
    const modRaw = fs.readFileSync(file, 'utf-8');
    const mod = parseModifiersFile(modRaw);
    assert.equal(mod.issues.length, 0);
    assert.ok(mod.entries.length > 10);
  });

  itWithGameFile('parses vanilla Chinese traits', 'localization/simp_chinese/traits_l_simp_chinese.yml', file => {
    const raw = fs.readFileSync(file, 'utf-8');
    const loc = parseLocalizationYml(raw, 'simp_chinese');
    assert.equal(loc.hasBom, true);
    assert.equal(loc.language, 'simp_chinese');
    assert.ok(loc.entries.length > 500);
    const entry = loc.entries.find((e) => e.key === 'trait_education_intrigue_1');
    assert.equal(entry?.value, '业余阴谋家');
  });

  itWithWorkshopFile('parses the worldtrait descriptor', '3292872418/descriptor.mod', file => {
    const descRaw = fs.readFileSync(file, 'utf-8');
    const desc = parseModDescriptor(descRaw);
    assert.equal(desc.name, 'worldtrait');
    assert.equal(desc.remoteFileId, '3292872418');
    assert.ok(desc.tags.length > 0);
    assert.equal(validateModDescriptor(descRaw).filter((i) => i.severity === 'error').length, 0);
  });

  itWithWorkshopFile('parses a worldtrait decision', '3292872418/common/decisions/banshenzhiyu.txt', file => {
    const decRaw = fs.readFileSync(file, 'utf-8');
    const dec = parseDecisionsFile(decRaw);
    assert.ok(dec.entries.length >= 1);
    assert.equal(dec.issues.filter((i) => i.severity === 'error').length, 0);
  });
});

describe('Starter CK3 Templates', () => {
  it('generates valid starter mod files with zero validation errors', () => {
    assert.ok(STANDARD_MOD_FOLDERS.includes('common/traits'));
    assert.ok(STANDARD_MOD_FOLDERS.includes('localization/simp_chinese'));

    const files = buildStarterModFiles({
      id: 'my_demo_mod',
      name: '我的演示 Mod',
      version: '1.0.0',
      supportedVersion: '1.21.*',
      tags: ['Gameplay'],
      createSampleStructure: true,
      defaultLanguage: 'simp_chinese',
    });

    assert.equal(files.length, 6);
    for (const file of files) {
      const issues = validateContent(file.content, 'auto', file.relativePath);
      const errors = issues.filter((i) => i.severity === 'error');
      assert.equal(
        errors.length,
        0,
        `Template ${file.relativePath} had validation errors: ${JSON.stringify(errors)}`
      );
      if (file.relativePath.endsWith('.yml')) {
        assert.ok(file.content.startsWith(UTF8_BOM));
      }
    }
  });
});
