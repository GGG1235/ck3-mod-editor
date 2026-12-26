import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseClausewitz, type ClausewitzBlock, type ClausewitzDocument } from '../core/clausewitz/parser';
import type { PdxMeshData, PdxSubMesh } from '../shared/types';
import { getDdsPreview } from './ck3Indexer';
import { readUtf8File, resolveSafeChildPath, toPosixPath, walkFilesRecursive } from './fsUtils';

type Block = ClausewitzBlock | ClausewitzDocument;

function scalar(block: Block, key: string): string | undefined {
  for (const stmt of block.statements) {
    if (stmt.kind === 'assignment' && stmt.key === key && stmt.value.kind === 'scalar') {
      return stmt.value.value;
    }
  }
}

function blocks(block: Block, key: string): ClausewitzBlock[] {
  const result: ClausewitzBlock[] = [];
  for (const stmt of block.statements) {
    if (stmt.kind === 'assignment' && stmt.key === key && stmt.value.kind === 'block') {
      result.push(stmt.value);
    }
  }
  return result;
}

// File references in .asset can be relative to that file, or rooted under game/gfx.
function resourcePath(dir: string, reference: string): string | undefined {
  const rel = toPosixPath(reference.trim());
  if (!rel || rel.includes(':') || rel.includes('\0') || rel.startsWith('/')) return;
  const normalized = /^gfx\//i.test(rel) ? path.posix.normalize(rel) : path.posix.join(dir, rel);
  if (normalized === '..' || normalized.startsWith('../')) return;
  return normalized;
}

interface Materials {
  dir: string;
  settings: ClausewitzBlock[];
  blendShape: boolean;
}

// Mods may replace a vanilla .asset or use a differently named sibling file.
// Inspect the closest definitions first; an unrelated file must never supply a material.
function findMaterials(mesh: PdxMeshData, roots: string[]): Materials | undefined {
  const target = mesh.filePath.toLowerCase();
  const expected = path.posix.basename(target).replace(/\.mesh$/, '.asset');
  const seen = new Set<string>();
  for (const root of roots) {
    let dir = path.posix.dirname(mesh.filePath);
    while (true) {
      const folder = resolveSafeChildPath(root, dir);
      if (fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
        const names = fs.readdirSync(folder, { withFileTypes: true })
          .filter(f => f.isFile() && f.name.toLowerCase().endsWith('.asset'))
          .map(f => f.name)
          .sort((a, b) => Number(b.toLowerCase() === expected) - Number(a.toLowerCase() === expected));
        for (const name of names) {
          const key = path.posix.join(dir, name).toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          const { content } = readUtf8File(path.join(folder, name));
          if (!content.toLowerCase().includes(path.posix.basename(target))) continue;
          const { ast } = parseClausewitz(content);
          for (const pdx of blocks(ast, 'pdxmesh')) {
            const matches = (ref?: string) => !!ref && resourcePath(dir, ref)?.toLowerCase() === target;
            const blendShape = !matches(scalar(pdx, 'file'));
            if (blendShape && !blocks(pdx, 'blend_shape').some(b => matches(scalar(b, 'type')))) continue;
            return { dir, settings: blocks(pdx, 'meshsettings'), blendShape };
          }
        }
      }
      if (!/^gfx\/models\//i.test(dir)) break;
      dir = path.posix.dirname(dir);
    }
  }
}

function settingsFor(sub: PdxSubMesh, materials?: Materials): ClausewitzBlock | undefined {
  if (!materials) return;
  const { settings, blendShape } = materials;
  // A named blend shape can have a different shape name but shares its base mesh material.
  if (blendShape && settings.length === 1 && sub.materialIndex === 0) return settings[0];
  return settings.find(s =>
    (scalar(s, 'name') ?? sub.shapeName) === sub.shapeName &&
    Number(scalar(s, 'index') ?? 0) === sub.materialIndex
  );
}

let vanillaIndex: { root: string; paths: Map<string, string> } | undefined;

// Only search beyond the local directory for unique filenames. Texture names such
// as "diffuse.dds" occur in many folders and would silently show the wrong image.
function textureIndex(root: string, vanilla: boolean): Map<string, string> {
  if (vanilla && vanillaIndex?.root === root) return vanillaIndex.paths;
  const paths = new Map<string, string>();
  const files = walkFilesRecursive(path.join(root, 'gfx', 'models'), (_, f) => /\.dds$/i.test(f.name));
  for (const file of files) {
    const name = path.basename(file).toLowerCase();
    paths.set(name, paths.has(name) ? '' : toPosixPath(path.relative(root, file)));
  }
  if (vanilla) vanillaIndex = { root, paths };
  return paths;
}

/** Resolve each material independently, keeping only one IPC copy of each PNG. */
export function resolveMeshTextures(mesh: PdxMeshData, modRoot?: string, gameRoot?: string): void {
  const roots = [modRoot, gameRoot].filter((x): x is string => !!x);
  const meshDir = path.posix.dirname(mesh.filePath);
  const materials = findMaterials(mesh, roots);
  const indexes = new Map<string, Map<string, string>>();
  const previews = new Map<string, string>();

  function load(rel: string): string | undefined {
    if (previews.has(rel)) return rel;
    for (const root of roots) {
      const filePath = resolveSafeChildPath(root, rel);
      if (!fs.statSync(filePath, { throwIfNoEntry: false })?.isFile()) continue;
      const preview = getDdsPreview({ filePath });
      if (preview.success && preview.dataUrl) {
        previews.set(rel, preview.dataUrl);
        return rel;
      }
      (mesh.warnings ??= []).push(rel + ' — ' + preview.error);
      break;
    }
  }

  function resolve(dir: string, ref: string): string | undefined {
    const rel = resourcePath(dir, /\.dds$/i.test(ref) ? ref : ref + '.dds');
    if (!rel) return;
    const local = load(rel);
    if (local) return local;
    // A bare filename can refer to a shared texture in another model directory.
    if (/[/\\]/.test(ref)) return;
    for (const root of roots) {
      if (!indexes.has(root)) indexes.set(root, textureIndex(root, root === gameRoot));
      const found = indexes.get(root)!.get(path.posix.basename(rel).toLowerCase());
      if (found && found !== rel) return load(found);
    }
  }

  for (const sub of mesh.subMeshes) {
    const settings = settingsFor(sub, materials);
    if (settings) {
      sub.materialName = scalar(settings, 'shader') ?? sub.materialName;
      sub.normalTexture = scalar(settings, 'texture_normal') ?? sub.normalTexture;
      sub.specularTexture = scalar(settings, 'texture_specular') ?? sub.specularTexture;
    }
    const override = settings && scalar(settings, 'texture_diffuse');
    const reference = override || sub.diffuseTexture;
    let found = reference && resolve(override ? materials!.dir : meshDir, reference);

    // Some older hair meshes use DCC export names, e.g. male_hair_*_basecolor.dds.
    const inferred = !found;
    if (!found && !override && reference && /^(male|female)_hair_/i.test(reference)) {
      const shortName = reference.replace(/^(male|female)_/i, (_, sex) => sex[0] + '_');
      found = resolve(meshDir, shortName);
      if (!found && /_basecolor\.dds$/i.test(shortName)) {
        found = resolve(meshDir, shortName.replace(/_basecolor\.dds$/i, '_diffuse.dds'));
      }
    }
    if (!found && !override && mesh.subMeshes.length === 1) {
      const conventional = path.posix.basename(mesh.filePath).replace(/\.mesh$/i, '_diffuse.dds');
      if (conventional !== reference) found = resolve(meshDir, conventional);
    }
    sub.diffuseTexture = found || reference;
    if (inferred && found) (mesh.warnings ??= []).push(sub.name + ' 按文件名推测漫反射贴图 ' + found);
    if (!found && reference) (mesh.warnings ??= []).push(sub.name + ' 未能加载漫反射贴图 ' + reference);
  }

  const [[primary, url] = [], ...rest] = previews;
  mesh.diffusePath = primary ?? mesh.subMeshes.find(sm => sm.diffuseTexture)?.diffuseTexture;
  mesh.diffuseDataUrl = url;
  if (rest.length) mesh.additionalDiffuseTextures = Object.fromEntries(rest);
}
