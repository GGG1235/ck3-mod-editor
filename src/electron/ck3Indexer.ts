import * as fs from 'node:fs';
import * as path from 'node:path';
import { decodeDdsFileInfo } from '../core';
import { isTextFile } from '../shared/fileKinds';
import type {
  CopyVanillaToModInput,
  CopyVanillaToModResult,
  DdsPreviewInput,
  DdsPreviewResult,
  FileReadResult,
  ListVanillaFilesInput,
  ListVanillaFilesResult,
  VanillaCategory,
  VanillaFileEntry,
  VanillaIndex,
} from '../shared/types';
import {
  readUtf8File,
  resolveSafeChildPath,
  toPosixPath,
  maybeBackupFile,
  replaceFileAtomic,
  resolveModWritePath,
} from './fsUtils';
import { loadSettings, validateCk3Install } from './settings';

const DDS_CACHE_MAX_SIZE = 300;
const ddsPreviewCache = new Map<string, DdsPreviewResult>();

let cachedIndex: VanillaIndex | null = null;
let cachedIndexInstallPath = '';
type IndexedFile = Omit<VanillaFileEntry, 'size' | 'modifiedAt'>;
let cachedVanillaFiles: Promise<IndexedFile[]> | null = null;
let lastTextSearch: { key: string; matches: Promise<IndexedFile[]> } | undefined;
let cachedFilesInstallPath = '';

const IGNORED_TOP_BLOCK_KEYS = new Set([
  'namespace',
  'scripted_trigger',
  'scripted_effect',
]);

function getVanillaGameRoot(): { installPath: string; gamePath: string; version: string } {
  const settings = loadSettings();
  const info = validateCk3Install(settings.ck3InstallPath);
  if (!info.valid) {
    throw new Error(`CK3 安装路径无效: ${info.errors.join('；')}`);
  }
  return {
    installPath: info.installPath,
    gamePath: info.gamePath,
    version: info.version,
  };
}

/**
 * Fast depth-tracking scanner for top-level Clausewitz block IDs (e.g. `my_trait = {`).
 * Skips comments, quoted strings, and `@var = ...` lines so indexing hundreds of vanilla files
 * completes in a fraction of a second.
 */
function extractTopLevelBlockIds(text: string): string[] {
  const ids: string[] = [];
  let depth = 0;
  let i = 0;
  const len = text.length;

  // Skip leading UTF-8 BOM
  if (len > 0 && text.charCodeAt(0) === 0xfeff) {
    i = 1;
  }

  let lineStart = true;

  while (i < len) {
    const ch = text.charCodeAt(i);

    // Comment to end of line
    if (ch === 35 /* # */) {
      while (i < len && text.charCodeAt(i) !== 10) i++;
      lineStart = true;
      i++;
      continue;
    }

    // String literal
    if (ch === 34 /* " */) {
      i++;
      while (i < len) {
        const sc = text.charCodeAt(i);
        if (sc === 92 /* \ */) {
          i += 2;
          continue;
        }
        if (sc === 34 /* " */) {
          i++;
          break;
        }
        i++;
      }
      lineStart = false;
      continue;
    }

    if (ch === 123 /* { */) {
      depth++;
      lineStart = false;
      i++;
      continue;
    }
    if (ch === 125 /* } */) {
      if (depth > 0) depth--;
      lineStart = false;
      i++;
      continue;
    }

    if (ch === 10 /* \n */ || ch === 13 /* \r */) {
      lineStart = true;
      i++;
      continue;
    }

    if (ch === 32 || ch === 9) {
      i++;
      continue;
    }

    if (depth === 0 && lineStart) {
      // Read potential identifier
      const start = i;
      while (i < len) {
        const ic = text.charCodeAt(i);
        if (
          (ic >= 48 && ic <= 57) ||
          (ic >= 65 && ic <= 90) ||
          (ic >= 97 && ic <= 122) ||
          ic === 95 ||
          ic === 46 ||
          ic === 45
        ) {
          i++;
        } else {
          break;
        }
      }
      if (i > start) {
        const ident = text.slice(start, i);
        // Skip whitespace
        let j = i;
        while (j < len && (text.charCodeAt(j) === 32 || text.charCodeAt(j) === 9)) j++;
        if (text.charCodeAt(j) === 61 /* = */) {
          j++;
          while (j < len && (text.charCodeAt(j) === 32 || text.charCodeAt(j) === 9)) j++;
          if (text.charCodeAt(j) === 123 /* { */) {
            if (!IGNORED_TOP_BLOCK_KEYS.has(ident)) {
              ids.push(ident);
            }
            depth = 1;
            i = j + 1;
            lineStart = false;
            continue;
          }
        }
        lineStart = false;
        continue;
      }
    }

    lineStart = false;
    i++;
  }

  return ids;
}

function extractNamespaces(text: string): string[] {
  const namespaces: string[] = [];
  const regex = /^\s*namespace\s*=\s*"?([A-Za-z0-9_.-]+)"?/gm;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    namespaces.push(match[1]);
  }
  return namespaces;
}

function classifyVanillaRelativePath(relPosix: string): VanillaCategory {
  const lower = relPosix.toLowerCase();
  if (lower.startsWith('common/ethnicities/')) return 'ethnicities';
  if (lower.startsWith('common/culture/cultures/')) return 'cultures';
  if (lower.startsWith('common/genes/')) return 'genes';
  if (lower.startsWith('common/dna_data/')) return 'dna';
  if (lower.startsWith('gfx/portraits/')) return 'portraits';
  if (lower.endsWith('.asset')) return 'assets';
  if (lower.endsWith('.mesh')) return 'models';
  if (lower.startsWith('history/')) return 'history';
  if (lower.startsWith('common/traits/')) return 'traits';
  if (lower.startsWith('common/decisions/')) return 'decisions';
  if (lower.startsWith('events/')) return 'events';
  if (lower.startsWith('common/modifiers/') || lower.startsWith('common/opinion_modifiers/')) {
    return 'modifiers';
  }
  if (lower.startsWith('localization/')) return 'localization';
  if (lower.startsWith('gfx/interface/icons/')) return 'icons';
  if (lower.startsWith('gfx/')) return 'gfx';
  return 'other';
}

// Only stat the visible page. A typical installation has tens of thousands of
// assets. Reading those synchronously would block the Electron main thread.
async function collectVanillaFiles(gamePath: string): Promise<IndexedFile[]> {
  const files: IndexedFile[] = [];
  const dirs = [''];
  for (let i = 0; i < dirs.length;) {
    const batch = dirs.slice(i, i + 24);
    i += batch.length;
    await Promise.all(batch.map(async dir => {
      const children = await fs.promises.readdir(path.join(gamePath, dir), { withFileTypes: true });
      for (const child of children) {
        const relativePath = dir + child.name;
        if (child.isDirectory()) dirs.push(relativePath + '/');
        if (!child.isFile()) continue;
        files.push({
          relativePath,
          absolutePath: path.join(gamePath, relativePath),
          fileName: child.name,
          category: classifyVanillaRelativePath(relativePath),
          extension: path.extname(child.name).toLowerCase(),
        });
      }
    }));
  }
  return files.sort((a, b) => a.relativePath.localeCompare(b.relativePath, 'en'));
}

function getOrLoadVanillaFiles(gamePath: string, forceRefresh = false): Promise<IndexedFile[]> {
  if (!cachedVanillaFiles || forceRefresh || cachedFilesInstallPath !== gamePath) {
    lastTextSearch = undefined;
    cachedFilesInstallPath = gamePath;
    const pending = collectVanillaFiles(gamePath);
    cachedVanillaFiles = pending;
    pending.catch(() => { if (cachedVanillaFiles === pending) cachedVanillaFiles = null; });
  }
  return cachedVanillaFiles;
}

export async function getVanillaIndex(forceRefresh = false): Promise<VanillaIndex> {
  const { installPath, gamePath, version } = getVanillaGameRoot();
  if (!forceRefresh && cachedIndex && cachedIndexInstallPath === installPath) {
    return cachedIndex;
  }

  const errors: string[] = [];
  const files = await getOrLoadVanillaFiles(gamePath, forceRefresh);

  const counts: Record<VanillaCategory, number> = {
    ethnicities: 0, cultures: 0, genes: 0, dna: 0, portraits: 0, assets: 0, models: 0, history: 0,
    traits: 0,
    decisions: 0,
    events: 0,
    modifiers: 0,
    localization: 0,
    icons: 0,
    gfx: 0,
    other: 0,
  };

  const traitIdSet = new Set<string>();
  const decisionIdSet = new Set<string>();
  const modifierIdSet = new Set<string>();
  const eventNamespaceSet = new Set<string>();
  const iconPaths: string[] = [];

  for (const file of files) {
    counts[file.category]++;

    if (file.category === 'traits' && file.extension === '.txt') {
      try {
        const text = fs.readFileSync(file.absolutePath, 'utf-8');
        for (const id of extractTopLevelBlockIds(text)) traitIdSet.add(id);
      } catch (err) {
        errors.push(`读取特质文件失败 ${file.relativePath}: ${(err as Error).message}`);
      }
    } else if (file.category === 'decisions' && file.extension === '.txt') {
      try {
        const text = fs.readFileSync(file.absolutePath, 'utf-8');
        for (const id of extractTopLevelBlockIds(text)) decisionIdSet.add(id);
      } catch (err) {
        errors.push(`读取决议文件失败 ${file.relativePath}: ${(err as Error).message}`);
      }
    } else if (file.category === 'modifiers' && file.extension === '.txt') {
      try {
        const text = fs.readFileSync(file.absolutePath, 'utf-8');
        for (const id of extractTopLevelBlockIds(text)) modifierIdSet.add(id);
      } catch (err) {
        errors.push(`读取修正文件失败 ${file.relativePath}: ${(err as Error).message}`);
      }
    } else if (file.category === 'events' && file.extension === '.txt') {
      try {
        const text = fs.readFileSync(file.absolutePath, 'utf-8');
        for (const ns of extractNamespaces(text)) eventNamespaceSet.add(ns);
      } catch (err) {
        errors.push(`读取事件文件失败 ${file.relativePath}: ${(err as Error).message}`);
      }
    } else if (
      (file.category === 'icons' || file.category === 'gfx') &&
      file.extension === '.dds'
    ) {
      iconPaths.push(file.relativePath);
    }
  }

  cachedIndex = {
    ck3InstallPath: installPath,
    version,
    indexedAt: Date.now(),
    totalFiles: files.length,
    counts,
    traitIds: Array.from(traitIdSet).sort(),
    decisionIds: Array.from(decisionIdSet).sort(),
    modifierIds: Array.from(modifierIdSet).sort(),
    eventNamespaces: Array.from(eventNamespaceSet).sort(),
    iconPaths: iconPaths.sort(),
    ...(errors.length > 0 ? { errors } : {}),
  };
  cachedIndexInstallPath = installPath;
  return cachedIndex;
}

async function findInText(files: IndexedFile[], query: string, key: string): Promise<IndexedFile[]> {
  const matches: IndexedFile[] = [];
  for (let i = 0; i < files.length; i += 12) {
    if (lastTextSearch?.key !== key) return [];
    const batch = files.slice(i, i + 12);
    const hits = await Promise.all(batch.map(async file => {
      if (!isTextFile(file.fileName)) return false;
      const text = await fs.promises.readFile(file.absolutePath, 'utf8');
      return text.toLowerCase().includes(query);
    }));
    matches.push(...batch.filter((_file, j) => hits[j]));
  }
  return matches;
}

export async function listVanillaFiles(input: ListVanillaFilesInput = {}): Promise<ListVanillaFilesResult> {
  const { gamePath } = getVanillaGameRoot();
  const limit = Math.max(1, Math.min(input.limit ?? 200, 1000));
  const offset = Math.max(0, input.offset ?? 0);
  let files = await getOrLoadVanillaFiles(gamePath);
  if (input.subPath?.trim()) {
    const dir = resolveSafeChildPath(gamePath, input.subPath.trim());
    const prefix = toPosixPath(path.relative(gamePath, dir)).toLowerCase();
    if (prefix) files = files.filter(f => f.relativePath.toLowerCase().startsWith(prefix + '/'));
  }
  if (input.category && input.category !== 'all') files = files.filter(f => f.category === input.category);
  if (input.extension?.trim()) {
    const ext = input.extension.trim().toLowerCase().replace(/^\.?/, '.');
    files = files.filter(f => f.extension === ext);
  }
  const q = input.search?.trim().toLowerCase();
  if (q && input.searchContent) {
    const key = JSON.stringify([gamePath, input.category, input.subPath, input.extension, q]);
    if (lastTextSearch?.key !== key) {
      // Defer the first batch until the cancellation key has been published.
      lastTextSearch = { key, matches: Promise.resolve().then(() => findInText(files, q, key)) };
    }
    files = await lastTextSearch.matches;
  } else if (q) {
    const normalized = toPosixPath(q);
    files = files.filter(f => f.relativePath.toLowerCase().includes(normalized));
  }
  const page = files.slice(offset, offset + limit).map(file => {
    const stat = fs.statSync(file.absolutePath);
    return { ...file, size: stat.size, modifiedAt: stat.mtimeMs };
  });
  return { total: files.length, offset, limit, files: page };
}

export function readVanillaFile(relativePath: string): FileReadResult {
  const { gamePath } = getVanillaGameRoot();
  const absPath = resolveSafeChildPath(gamePath, relativePath);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`未找到原版文件: ${relativePath}`);
  }
  if (!isTextFile(relativePath)) throw new Error('该资源不支持文本预览。');
  const info = readUtf8File(absPath);
  return {
    relativePath: toPosixPath(path.relative(gamePath, absPath)),
    absolutePath: absPath,
    content: info.content,
    encoding: 'utf-8',
    hasBom: info.hasBom,
    lineEnding: info.lineEnding,
    size: info.size,
    modifiedAt: info.modifiedAt,
  };
}

export function copyVanillaToMod(input: CopyVanillaToModInput): CopyVanillaToModResult {
  const { gamePath } = getVanillaGameRoot();
  const sourcePath = resolveSafeChildPath(gamePath, input.vanillaRelativePath);
  if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) {
    throw new Error(`未找到原版源文件: ${input.vanillaRelativePath}`);
  }

  const targetRel = (input.targetRelativePath || input.vanillaRelativePath).trim();
  const targetPath = resolveModWritePath(input.modPath, targetRel);

  if (fs.existsSync(targetPath) && !input.overwrite) {
    return {
      success: false,
      sourcePath,
      targetPath,
      targetRelativePath: toPosixPath(path.relative(input.modPath, targetPath)),
      bytesCopied: 0,
      message: '目标文件已存在，请确认是否覆盖。',
    };
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const backupPath = maybeBackupFile(targetPath, input.overwrite);
  if (input.overwrite) {
    replaceFileAtomic(targetPath, temp => fs.copyFileSync(sourcePath, temp, fs.constants.COPYFILE_EXCL));
  } else {
    fs.copyFileSync(sourcePath, targetPath, fs.constants.COPYFILE_EXCL);
  }
  const stat = fs.statSync(targetPath);

  return {
    success: true,
    sourcePath,
    targetPath,
    targetRelativePath: toPosixPath(path.relative(input.modPath, targetPath)),
    bytesCopied: stat.size,
    backupPath,
  };
}

function resolveDdsFilePath(input: DdsPreviewInput): string | null {
  const raw = (input.filePath || '').trim();
  if (!raw) return null;

  // 1. Absolute path directly on disk
  if (path.isAbsolute(raw)) {
    if (fs.existsSync(raw) && fs.statSync(raw).isFile()) {
      return raw;
    }
    return null;
  }

  const candidates: string[] = [];
  const hasDdsExt = raw.toLowerCase().endsWith('.dds');
  const withExt = hasDdsExt ? raw : `${raw}.dds`;

  // 2. Relative to active mod folder if provided
  if (input.modPath && input.modPath.trim().length > 0) {
    try {
      candidates.push(resolveSafeChildPath(input.modPath, withExt));
      if (!raw.includes('/') && !raw.includes('\\')) {
        candidates.push(
          resolveSafeChildPath(input.modPath, `gfx/interface/icons/traits/${withExt}`)
        );
        candidates.push(
          resolveSafeChildPath(input.modPath, `gfx/interface/illustrations/decisions/${withExt}`)
        );
      }
    } catch {
      // ignore unsafe mod path candidate
    }
  }

  // 3. Relative to vanilla CK3 game/ folder
  const settings = loadSettings();
  const gamePath = path.join(settings.ck3InstallPath, 'game');
  if (fs.existsSync(gamePath)) {
    try {
      candidates.push(resolveSafeChildPath(gamePath, withExt));
      if (!raw.includes('/') && !raw.includes('\\')) {
        candidates.push(resolveSafeChildPath(gamePath, `gfx/interface/icons/traits/${withExt}`));
        candidates.push(
          resolveSafeChildPath(gamePath, `gfx/interface/illustrations/decisions/${withExt}`)
        );
        candidates.push(
          resolveSafeChildPath(gamePath, `gfx/interface/icons/modifiers/${withExt}`)
        );
      }
    } catch {
      // ignore unsafe vanilla path candidate
    }
  }

  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return c;
    }
  }
  return null;
}

export function getDdsPreview(input: DdsPreviewInput): DdsPreviewResult {
  try {
    const resolved = resolveDdsFilePath(input);
    if (!resolved) {
      return {
        success: false,
        error: `未找到 DDS 贴图文件: ${input.filePath}`,
      };
    }

    const stat = fs.statSync(resolved);
    const cacheKey = `${resolved}|${stat.mtimeMs}`;
    const cached = ddsPreviewCache.get(cacheKey);
    if (cached) {
      // Refresh LRU position
      ddsPreviewCache.delete(cacheKey);
      ddsPreviewCache.set(cacheKey, cached);
      return cached;
    }

    const buffer = fs.readFileSync(resolved);
    const decoded = decodeDdsFileInfo(buffer);
    const result: DdsPreviewResult = {
      success: true,
      dataUrl: decoded.dataUrl,
      width: decoded.width,
      height: decoded.height,
      format: decoded.format,
    };

    if (ddsPreviewCache.size >= DDS_CACHE_MAX_SIZE) {
      const oldestKey = ddsPreviewCache.keys().next().value;
      if (oldestKey !== undefined) {
        ddsPreviewCache.delete(oldestKey);
      }
    }
    ddsPreviewCache.set(cacheKey, result);
    return result;
  } catch (err) {
    return {
      success: false,
      error: `DDS 解码失败: ${(err as Error).message}`,
    };
  }
}

export function clearVanillaCaches(): void {
  cachedIndex = null;
  cachedIndexInstallPath = '';
  cachedVanillaFiles = null;
  cachedFilesInstallPath = '';
  lastTextSearch = undefined;
  ddsPreviewCache.clear();
}
