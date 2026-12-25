import { BrowserWindow, dialog } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  exportMeshToObjString,
  parseAssetFile,
  parseDnaFile,
  parsePdxMeshBuffer,
  serializeAssetFile,
  serializeDnaFile,
  validateContent,
} from '../core';
import type {
  AssetFileData,
  DnaFileData,
  ExportObjInput,
  ExportObjResult,
  ListModelFilesInput,
  ModelFileEntry,
  PdxMeshData,
  SaveAssetInput,
  SaveDnaInput,
  SaveEntitiesResult,
} from '../shared/types';
import { getDdsPreview } from './ck3Indexer';
import {
  normalizeRelativePath,
  readUtf8File,
  resolveSafeChildPath,
  toPosixPath,
  walkFilesRecursive,
  writeUtf8File,
} from './fsUtils';
import { loadSettings, validateCk3Install } from './settings';

function getSourceRoot(source: 'mod' | 'vanilla', modPath?: string): string {
  if (source === 'mod') {
    if (!modPath || !modPath.trim()) {
      throw new Error('读取 Mod 资源时必须提供 modPath。');
    }
    return path.resolve(modPath);
  }
  const settings = loadSettings();
  const ck3 = validateCk3Install(settings.ck3InstallPath);
  if (!ck3.valid) {
    throw new Error(`CK3 安装路径无效: ${ck3.errors.join('；')}`);
  }
  return ck3.gamePath;
}

function collectModelFilesFromRoot(
  rootDir: string,
  source: 'mod' | 'vanilla',
  kindFilter: 'mesh' | 'asset' | 'dna' | 'all'
): ModelFileEntry[] {
  if (!fs.existsSync(rootDir)) return [];
  const results: ModelFileEntry[] = [];

  if (kindFilter === 'all' || kindFilter === 'mesh' || kindFilter === 'asset') {
    const modelsDir = path.join(rootDir, 'gfx', 'models');
    if (fs.existsSync(modelsDir)) {
      const files = walkFilesRecursive(modelsDir, (_p, e) => {
        const ext = path.extname(e.name).toLowerCase();
        if (kindFilter === 'mesh') return ext === '.mesh';
        if (kindFilter === 'asset') return ext === '.asset';
        return ext === '.mesh' || ext === '.asset';
      });
      for (const f of files) {
        let stat: fs.Stats;
        try {
          stat = fs.statSync(f);
        } catch {
          continue;
        }
        const ext = path.extname(f).toLowerCase();
        results.push({
          relativePath: toPosixPath(path.relative(rootDir, f)),
          name: path.basename(f),
          source,
          kind: ext === '.mesh' ? 'mesh' : 'asset',
          size: stat.size,
        });
      }
    }
  }

  if (kindFilter === 'all' || kindFilter === 'dna') {
    const dnaDir = path.join(rootDir, 'common', 'dna_data');
    if (fs.existsSync(dnaDir)) {
      const files = walkFilesRecursive(dnaDir, (_p, e) =>
        e.name.toLowerCase().endsWith('.txt')
      );
      for (const f of files) {
        let stat: fs.Stats;
        try {
          stat = fs.statSync(f);
        } catch {
          continue;
        }
        results.push({
          relativePath: toPosixPath(path.relative(rootDir, f)),
          name: path.basename(f),
          source,
          kind: 'dna',
          size: stat.size,
        });
      }
    }
  }

  return results;
}

export function listModelFiles(input: ListModelFilesInput = {}): ModelFileEntry[] {
  const sourceFilter = input.source ?? 'all';
  const kindFilter = input.kind ?? 'all';
  const limit = Math.max(1, Math.min(input.limit ?? 500, 2000));
  const offset = Math.max(0, input.offset ?? 0);

  let pool: ModelFileEntry[] = [];

  if ((sourceFilter === 'all' || sourceFilter === 'mod') && input.modPath) {
    pool.push(...collectModelFilesFromRoot(path.resolve(input.modPath), 'mod', kindFilter));
  }

  if (sourceFilter === 'all' || sourceFilter === 'vanilla') {
    const settings = loadSettings();
    const ck3 = validateCk3Install(settings.ck3InstallPath);
    if (ck3.valid) {
      pool.push(...collectModelFilesFromRoot(ck3.gamePath, 'vanilla', kindFilter));
    }
  }

  if (input.search && input.search.trim().length > 0) {
    const q = input.search.trim().toLowerCase();
    pool = pool.filter(
      (f) => f.relativePath.toLowerCase().includes(q) || f.name.toLowerCase().includes(q)
    );
  }

  // Mod files first, then alphabetical
  pool.sort((a, b) => {
    if (a.source !== b.source) return a.source === 'mod' ? -1 : 1;
    return a.relativePath.localeCompare(b.relativePath, 'en');
  });

  return pool.slice(offset, offset + limit);
}

let cachedVanillaModelTextures: Map<string, string> | null = null;
let cachedVanillaModelTexturesGamePath = '';

function getVanillaModelTextureMap(gamePath: string): Map<string, string> {
  if (cachedVanillaModelTextures && cachedVanillaModelTexturesGamePath === gamePath) {
    return cachedVanillaModelTextures;
  }
  const map = new Map<string, string>();
  const modelsDir = path.join(gamePath, 'gfx', 'models');
  if (fs.existsSync(modelsDir)) {
    const files = walkFilesRecursive(modelsDir, (_p, e) => e.name.toLowerCase().endsWith('.dds'));
    for (const f of files) {
      const lowerName = path.basename(f).toLowerCase();
      if (!map.has(lowerName)) {
        map.set(lowerName, toPosixPath(path.relative(gamePath, f)));
      }
    }
  }
  cachedVanillaModelTextures = map;
  cachedVanillaModelTexturesGamePath = gamePath;
  return map;
}

function resolveMeshDiffuseTexture(
  mesh: PdxMeshData,
  meshRelPath: string,
  source: 'mod' | 'vanilla',
  modPath?: string
): { diffusePath?: string; diffuseDataUrl?: string } {
  const diffName = mesh.subMeshes.find((s) => s.diffuseTexture)?.diffuseTexture;
  if (!diffName) return {};

  const meshDir = path.posix.dirname(toPosixPath(meshRelPath));
  const baseName = path.posix.basename(diffName);
  const candidateSet = new Set<string>([
    diffName,
    path.posix.join(meshDir, baseName),
    path.posix.join(meshDir, diffName),
    path.posix.join('gfx/models', diffName),
    path.posix.join('gfx/models', baseName),
  ]);

  const settings = loadSettings();
  const ck3 = validateCk3Install(settings.ck3InstallPath);
  if (ck3.valid) {
    const found = getVanillaModelTextureMap(ck3.gamePath).get(baseName.toLowerCase());
    if (found) candidateSet.add(found);
  }

  for (const candidate of candidateSet) {
    const preview = getDdsPreview({
      filePath: candidate,
      modPath: source === 'mod' ? modPath : undefined,
    });
    if (preview.success && preview.dataUrl) {
      return {
        diffusePath: toPosixPath(candidate),
        diffuseDataUrl: preview.dataUrl,
      };
    }
  }
  return { diffusePath: toPosixPath(diffName) };
}

export function parsePdxMesh(
  filePath: string,
  source: 'mod' | 'vanilla',
  modPath?: string
): PdxMeshData {
  const rootDir = getSourceRoot(source, modPath);
  const absPath = resolveSafeChildPath(rootDir, filePath);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`未找到 .mesh 文件: ${filePath}`);
  }
  const relNorm = normalizeRelativePath(path.relative(rootDir, absPath));
  const buffer = fs.readFileSync(absPath);
  const parsed = parsePdxMeshBuffer(buffer, relNorm, source);

  const tex = resolveMeshDiffuseTexture(parsed, relNorm, source, modPath);
  if (tex.diffusePath) parsed.diffusePath = tex.diffusePath;
  if (tex.diffuseDataUrl) parsed.diffuseDataUrl = tex.diffuseDataUrl;

  return parsed;
}

export async function exportMeshToObj(input: ExportObjInput): Promise<ExportObjResult> {
  const mesh = parsePdxMesh(input.filePath, input.source, input.modPath);
  const objContent = exportMeshToObjString(mesh);

  let targetPath = input.targetPath?.trim();
  if (!targetPath) {
    const defaultName = `${path.basename(input.filePath, path.extname(input.filePath))}.obj`;
    const focused = BrowserWindow.getFocusedWindow() ?? undefined;
    const res = focused
      ? await dialog.showSaveDialog(focused, {
          title: '导出 Wavefront .obj 模型',
          defaultPath: defaultName,
          filters: [{ name: 'Wavefront OBJ', extensions: ['obj'] }],
        })
      : await dialog.showSaveDialog({
          title: '导出 Wavefront .obj 模型',
          defaultPath: defaultName,
          filters: [{ name: 'Wavefront OBJ', extensions: ['obj'] }],
        });
    if (res.canceled || !res.filePath) {
      return {
        success: false,
        vertexCount: mesh.vertexCount,
        triangleCount: mesh.triangleCount,
        message: '用户取消导出',
      };
    }
    targetPath = res.filePath;
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, objContent, 'utf-8');

  return {
    success: true,
    savedPath: targetPath,
    vertexCount: mesh.vertexCount,
    triangleCount: mesh.triangleCount,
  };
}

export function readAssetFile(
  filePath: string,
  source: 'mod' | 'vanilla',
  modPath?: string
): AssetFileData {
  const rootDir = getSourceRoot(source, modPath);
  const absPath = resolveSafeChildPath(rootDir, filePath);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`未找到 .asset 文件: ${filePath}`);
  }
  const relNorm = normalizeRelativePath(path.relative(rootDir, absPath));
  const content = readUtf8File(absPath).content;
  return parseAssetFile(content, relNorm, source);
}

export function saveAssetFile(input: SaveAssetInput): SaveEntitiesResult {
  const settings = loadSettings();
  const absPath = resolveSafeChildPath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));
  const content = serializeAssetFile(input.data);
  const shouldBackup = input.backup ?? settings.autoBackupOnSave;
  const { backupPath } = writeUtf8File(absPath, content, { bom: true, backup: shouldBackup });
  const issues = validateContent(content, 'clausewitz', relNorm, true);

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    entryCount: input.data.meshes.length + input.data.entities.length,
    writtenContent: content,
    issues,
    backupPath,
  };
}

export function readDnaFile(
  filePath: string,
  source: 'mod' | 'vanilla',
  modPath?: string
): DnaFileData {
  const rootDir = getSourceRoot(source, modPath);
  const absPath = resolveSafeChildPath(rootDir, filePath);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`未找到 DNA 文件: ${filePath}`);
  }
  const relNorm = normalizeRelativePath(path.relative(rootDir, absPath));
  const content = readUtf8File(absPath).content;
  return parseDnaFile(content, relNorm, source);
}

export function saveDnaFile(input: SaveDnaInput): SaveEntitiesResult {
  const settings = loadSettings();
  const absPath = resolveSafeChildPath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));
  const content = serializeDnaFile(input.entries, input.header);
  const shouldBackup = input.backup ?? settings.autoBackupOnSave;
  const { backupPath } = writeUtf8File(absPath, content, { bom: true, backup: shouldBackup });
  const issues = validateContent(content, 'clausewitz', relNorm, true);

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    entryCount: input.entries.length,
    writtenContent: content,
    issues,
    backupPath,
  };
}
