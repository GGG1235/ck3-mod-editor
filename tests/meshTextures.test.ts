import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { it } from 'node:test';
import { decodeDdsToPngDataUrl } from '../src/core/dds/decoder';
import { resolveMeshTextures } from '../src/electron/meshTextures';
import { parsePdxMesh } from '../src/electron/modelService';
import { loadSettings } from '../src/electron/settings';
import type { PdxMeshData, PdxSubMesh } from '../src/shared/types';

function pixel(red: number): Buffer {
  const buf = Buffer.alloc(132);
  buf.write('DDS ');
  buf.writeUInt32LE(124, 4);
  buf.writeUInt32LE(1, 12);
  buf.writeUInt32LE(1, 16);
  buf.writeUInt32LE(32, 76);
  buf.writeUInt32LE(64, 80);
  buf.writeUInt32LE(32, 88);
  buf[130] = red;
  return buf;
}

function sub(shapeName: string, materialIndex: number): PdxSubMesh {
  return { name: shapeName + '_' + materialIndex, shapeName, materialIndex, diffuseTexture: 'embedded.dds',
    positions: [], uvs: [], indices: [], normals: [] };
}

function mesh(...subMeshes: PdxSubMesh[]): PdxMeshData {
  return { filePath: 'gfx/models/portrait/face.mesh', source: 'mod', version: '1.0',
    bones: [], locators: [], vertexCount: 0, triangleCount: 0, subMeshes };
}

it('resolves .asset overrides by file, shape and index with both relative and rooted paths', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ck3-mesh-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const mod = path.join(dir, 'mod');
  const game = path.join(dir, 'game');
  for (const root of [mod, game]) fs.mkdirSync(path.join(root, 'gfx/models/portrait'), { recursive: true });
  fs.writeFileSync(path.join(mod, 'gfx/models/portrait/face.asset'),
    'pdxmesh = { file = "wrong.mesh" meshsettings = { name = Head index = 0 texture_diffuse = "wrong.dds" } }');
  fs.writeFileSync(path.join(mod, 'gfx/models/shared.asset'), [
    'pdxmesh = { file = "portrait/face.mesh"',
    ' meshsettings = { name = Head index = 1 texture_diffuse = "gfx/models/eyes.dds" }',
    ' meshsettings = { name = Hair index = 0 texture_diffuse = "hair.dds" shader = "portrait_hair" }',
    ' meshsettings = { name = Head index = 0 texture_diffuse = "../skin.dds" }',
    '}',
  ].join('\n'));
  fs.writeFileSync(path.join(game, 'gfx/skin.dds'), pixel(1));
  fs.writeFileSync(path.join(mod, 'gfx/skin.dds'), pixel(2));
  fs.writeFileSync(path.join(game, 'gfx/models/eyes.dds'), pixel(3));
  fs.writeFileSync(path.join(mod, 'gfx/models/hair.dds'), pixel(4));
  const data = mesh(sub('Head', 0), sub('Head', 1), sub('Hair', 0), sub('Missing', 0));
  resolveMeshTextures(data, mod, game);
  assert.equal(data.diffusePath, 'gfx/skin.dds');
  assert.equal(data.diffuseDataUrl, decodeDdsToPngDataUrl(pixel(2)));
  assert.deepEqual(data.additionalDiffuseTextures, {
    'gfx/models/eyes.dds': decodeDdsToPngDataUrl(pixel(3)),
    'gfx/models/hair.dds': decodeDdsToPngDataUrl(pixel(4)),
  });
  assert.deepEqual(data.subMeshes.map(s => s.diffuseTexture), [
    'gfx/skin.dds', 'gfx/models/eyes.dds', 'gfx/models/hair.dds', 'embedded.dds',
  ]);
  assert.equal(data.subMeshes[2].materialName, 'portrait_hair');
  assert.match(data.warnings?.[0] ?? '', /Missing_0/);
});

it('rejects paths outside the model root, ambiguous basename matches and hidden vanilla definitions', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ck3-mesh-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const roots = ['mod', 'game'].map(name => path.join(dir, name));
  for (const root of roots) fs.mkdirSync(path.join(root, 'gfx/models/portrait'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'outside.dds'), pixel(1));
  for (const sibling of ['a', 'b']) {
    fs.mkdirSync(path.join(roots[0], 'gfx/models', sibling));
    fs.writeFileSync(path.join(roots[0], 'gfx/models', sibling, 'embedded.dds'), pixel(2));
  }
  fs.writeFileSync(path.join(roots[1], 'gfx/models/portrait/face.asset'),
    'pdxmesh = { file = "face.mesh" meshsettings = { name = Head texture_diffuse = "gfx/models/a/embedded.dds" } }');
  fs.writeFileSync(path.join(roots[0], 'gfx/models/portrait/face.asset'), 'pdxmesh = { file = "other.mesh" }');
  const data = mesh(sub('Head', 0), { ...sub('Hair', 0), diffuseTexture: '../../../../outside.dds' });
  resolveMeshTextures(data, roots[0], roots[1]);
  assert.equal(data.diffuseDataUrl, undefined);
  assert.equal(data.warnings?.length, 2);
});

const portraits = 'gfx/models/portraits/';
const gameDir = path.join(loadSettings().ck3InstallPath, 'game');
for (const [file, expected] of [
  ['m_hair/tgp_chinese/m_hair_tgp_chinese_02/m_hair_tgp_chinese_02.mesh', 'm_hair_tgp_chinese_02_diffuse.dds'],
  ['f_hair/tgp_chinese/tgp_chinese_03/f_hair_tgp_chinese_03.mesh', 'f_hair_tgp_chinese_03_diffuse.dds'],
  ['male_head/male_head.mesh', 'male_head_diffuse.dds'],
  ['female_head/female_head.mesh', 'female_head_diffuse.dds'],
  ['f_headgear/gdp/western_era4_nob_01/f_headgear_sec_gdp_western_era4_nob_01.mesh', 'f_hair_gdp_western_01_diffuse.dds'],
]) {
  const rel = portraits + file;
  it('resolves CK3 material for ' + file, { skip: !fs.existsSync(path.join(gameDir, rel)) }, () => {
    const m = parsePdxMesh(rel, 'vanilla');
    assert.ok(m.triangleCount > 0);
    assert.equal(path.posix.basename(m.diffusePath ?? ''), expected);
    assert.ok(m.diffuseDataUrl?.startsWith('data:image/png;base64,'));
    if (file.startsWith('f_headgear')) {
      assert.equal(m.subMeshes.length, 2);
      const second = m.subMeshes[1].diffuseTexture!;
      assert.equal(path.posix.basename(second), 'f_headgear_sec_gdp_western_era4_nob_01_diffuse.dds');
      assert.ok(m.additionalDiffuseTextures?.[second]?.startsWith('data:image/png;base64,'));
    }
  });
}
