import * as fs from 'node:fs';
import * as path from 'node:path';
import { decodeDdsFileInfo } from '../core';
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
  walkFilesRecursive,
} from './fsUtils';
import { loadSettings, validateCk3Install } from './settings';

const DDS_CACHE_MAX_SIZE = 300;
const ddsPreviewCache = new Map<string, DdsPreviewResult>();

let cachedIndex: VanillaIndex | null = null;
let cachedIndexInstallPath = '';
let cachedVanillaFiles: VanillaFileEntry[] | null = null;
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

function toVanillaEntry(gamePath: string, fullPath: string): VanillaFileEntry | null {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(fullPath);
  } catch {
    return null;
  }
  const relativePath = toPosixPath(path.relative(gamePath, fullPath));
  return {
    relativePath,
    absolutePath: fullPath,
    fileName: path.basename(fullPath),
    category: classifyVanillaRelativePath(relativePath),
    extension: path.extname(fullPath).toLowerCase(),
    size: stat.size,
    modifiedAt: stat.mtimeMs,
  };
}

function collectVanillaFiles(gamePath: string): VanillaFileEntry[] {
  const targetSubdirs = [
    'common/traits',
    'common/decisions',
    'common/modifiers',
    'events',
    'localization/simp_chinese',
    'localization/english',
    'gfx/interface/icons/traits',
    'gfx/interface/illustrations/decisions',
  ];

  const entries: VanillaFileEntry[] = [];
  for (const sub of targetSubdirs) {
    const dir = path.join(gamePath, sub);
    if (!fs.existsSync(dir)) continue;
    const files = walkFilesRecursive(dir, (_full, d) => {
      const ext = path.extname(d.name).toLowerCase();
      return ext === '.txt' || ext === '.yml' || ext === '.dds' || ext === '.gui' || ext === '.gfx';
    });
    for (const f of files) {
      const entry = toVanillaEntry(gamePath, f);
      if (entry) entries.push(entry);
    }
  }

  entries.sort((a, b) => a.relativePath.localeCompare(b.relativePath, 'en'));
  return entries;
}

function getOrLoadVanillaFiles(gamePath: string, forceRefresh = false): VanillaFileEntry[] {
  if (!forceRefresh && cachedVanillaFiles && cachedFilesInstallPath === gamePath) {
    return cachedVanillaFiles;
  }
  cachedVanillaFiles = collectVanillaFiles(gamePath);
  cachedFilesInstallPath = gamePath;
  return cachedVanillaFiles;
}

export function getVanillaIndex(forceRefresh = false): VanillaIndex {
  const { installPath, gamePath, version } = getVanillaGameRoot();
  if (!forceRefresh && cachedIndex && cachedIndexInstallPath === installPath) {
    return cachedIndex;
  }

  const errors: string[] = [];
  const files = getOrLoadVanillaFiles(gamePath, forceRefresh);

  const counts: Record<VanillaCategory, number> = {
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

export function listVanillaFiles(input: ListVanillaFilesInput = {}): ListVanillaFilesResult {
  const { gamePath } = getVanillaGameRoot();
  const limit = Math.max(1, Math.min(input.limit ?? 200, 1000));
  const offset = Math.max(0, input.offset ?? 0);

  let pool: VanillaFileEntry[];
  if (input.subPath && input.subPath.trim().length > 0) {
    const safeDir = resolveSafeChildPath(gamePath, input.subPath.trim());
    if (!fs.existsSync(safeDir) || !fs.statSync(safeDir).isDirectory()) {
      return { total: 0, offset, limit, files: [] };
    }
    const rawFiles = walkFilesRecursive(safeDir, undefined, 6);
    pool = rawFiles
      .map((f) => toVanillaEntry(gamePath, f))
      .filter((e): e is VanillaFileEntry => e !== null);
  } else {
    pool = getOrLoadVanillaFiles(gamePath);
  }

  let filtered = pool;
  if (input.category && input.category !== 'all') {
    filtered = filtered.filter((f) => f.category === input.category);
  }
  if (input.extension && input.extension.trim().length > 0) {
    const extNorm = input.extension.trim().toLowerCase();
    const targetExt = extNorm.startsWith('.') ? extNorm : `.${extNorm}`;
    filtered = filtered.filter((f) => f.extension === targetExt);
  }
  if (input.search && input.search.trim().length > 0) {
    const q = input.search.trim().toLowerCase();
    filtered = filtered.filter(
      (f) =>
        f.relativePath.toLowerCase().includes(q) || f.fileName.toLowerCase().includes(q)
    );
  }

  return {
    total: filtered.length,
    offset,
    limit,
    files: filtered.slice(offset, offset + limit),
  };
}

export function readVanillaFile(relativePath: string): FileReadResult {
  const { gamePath } = getVanillaGameRoot();
  const absPath = resolveSafeChildPath(gamePath, relativePath);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`未找到原版文件: ${relativePath}`);
  }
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
  const targetPath = resolveSafeChildPath(input.modPath, targetRel);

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
  fs.copyFileSync(sourcePath, targetPath);
  const stat = fs.statSync(targetPath);

  return {
    success: true,
    sourcePath,
    targetPath,
    targetRelativePath: toPosixPath(path.relative(input.modPath, targetPath)),
    bytesCopied: stat.size,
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
  ddsPreviewCache.clear();
}
