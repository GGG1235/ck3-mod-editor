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
import { resolveMeshTextures } from './meshTextures';
import {
  normalizeRelativePath,
  readUtf8File,
  resolveModWritePath,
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

type ModelPath = Omit<ModelFileEntry, 'size'> & { absolutePath: string };

function collectModelFilesFromRoot(
  rootDir: string,
  source: 'mod' | 'vanilla',
  kindFilter: 'mesh' | 'asset' | 'dna' | 'all'
): ModelPath[] {
  if (!fs.existsSync(rootDir)) return [];
  const results: ModelPath[] = [];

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
        const ext = path.extname(f).toLowerCase();
        results.push({
          relativePath: toPosixPath(path.relative(rootDir, f)),
          name: path.basename(f),
          source,
          kind: ext === '.mesh' ? 'mesh' : 'asset',
          absolutePath: f,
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
        results.push({
          relativePath: toPosixPath(path.relative(rootDir, f)),
          name: path.basename(f),
          source,
          kind: 'dna',
          absolutePath: f,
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

  let pool: ModelPath[] = [];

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

  // Avoid stat calls for thousands of files the current page won't use.
  return pool.slice(offset, offset + limit).flatMap(({ absolutePath, ...entry }) => {
    const stat = fs.statSync(absolutePath, { throwIfNoEntry: false });
    return stat ? [{ ...entry, size: stat.size }] : [];
  });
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

  try {
    const gameRoot = source === 'vanilla' ? rootDir : path.join(loadSettings().ck3InstallPath, 'game');
    resolveMeshTextures(parsed, source === 'mod' ? rootDir : undefined, gameRoot);
  } catch (err) {
    // Keep geometry and OBJ export available even if adjacent resources are unreadable.
    (parsed.warnings ??= []).push(`读取模型材质失败: ${(err as Error).message}`);
  }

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
  const absPath = resolveModWritePath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));
  if (!/^gfx\/models\/.+\.asset$/i.test(relNorm) || relNorm !== input.data.relativePath) {
    throw new Error('保存路径与打开的 .asset 文件不匹配。');
  }
  if (input.data.meshes.some((mesh) => !mesh.name.trim() || !mesh.file.trim()) ||
      input.data.entities.some((entity) => !entity.name.trim() || entity.locators?.some((loc) => !loc.name.trim()))) {
    throw new Error('请填写模型名称和文件路径、实体名称及挂点名称。');
  }
  const content = serializeAssetFile(input.data);
  return writeModelScript(input, absPath, relNorm, content, input.data.rawContent,
    input.data.meshes.length + input.data.entities.length);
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
  const absPath = resolveModWritePath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));
  if (!/^common\/dna_data\/.+\.txt$/i.test(relNorm)) throw new Error('DNA 文件路径无效。');
  const ids = new Set<string>();
  for (const entry of input.entries) {
    if (!/^[^\s{}"=#!?<>]+$/.test(entry.id) || ids.has(entry.id)) {
      throw new Error(`DNA ID 为空、重复或含非法字符：${entry.id}`);
    }
    ids.add(entry.id);
    const genes = new Set<string>();
    for (const gene of entry.genes) {
      if (!/^[^\s{}"=#!?<>]+$/.test(gene.gene) || genes.has(gene.gene)) {
        throw new Error(`${entry.id} 的基因名称为空、重复或含非法字符：${gene.gene}`);
      }
      genes.add(gene.gene);
      const bytes = [gene.value, gene.secondaryValue ?? gene.value];
      if (['hair_color', 'skin_color', 'eye_color'].includes(gene.gene) || /^\d+$/.test(gene.template)) {
        bytes.push(Number(gene.template), Number(gene.secondaryTemplate ?? gene.template));
      }
      if (bytes.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
        throw new Error(`${entry.id} 的 ${gene.gene} 数值必须为 0 至 255 的整数。`);
      }
    }
  }
  const content = serializeDnaFile(input.entries, input.header, input.extraRaw);
  return writeModelScript(input, absPath, relNorm, content, input.rawContent, input.entries.length);
}

function writeModelScript(
  input: SaveAssetInput | SaveDnaInput, absPath: string, relNorm: string,
  content: string, original: string | undefined, entryCount: number
): SaveEntitiesResult {
  // The parser recovers from malformed input. Never persist its partial result.
  const sourceError = original && validateContent(original, 'clausewitz', relNorm, true)
    .find((issue) => issue.severity === 'error');
  if (sourceError) throw new Error(`原文件第 ${sourceError.line} 行存在语法错误，请先在源码中修复。`);
  const issues = validateContent(content, 'clausewitz', relNorm, true);
  const firstError = issues.find((issue) => issue.severity === 'error');
  if (firstError) throw new Error(`第 ${firstError.line} 行错误，未保存：${firstError.message}`);
  if (!input.overwrite && fs.existsSync(absPath) && readUtf8File(absPath).content !== original) {
    return {
      success: false, relativePath: relNorm, absolutePath: absPath, entryCount: 0, writtenContent: '',
      issues: [{ severity: 'error', code: 'MODEL_FILE_CHANGED', message: 'Mod 中已存在不同内容的文件。' }],
    };
  }
  const backup = input.overwrite || (input.backup ?? loadSettings().autoBackupOnSave);
  const { backupPath } = writeUtf8File(absPath, content, { bom: true, backup });

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    entryCount,
    writtenContent: content,
    issues,
    backupPath,
  };
}
