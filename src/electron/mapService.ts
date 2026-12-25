import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  parseDefinitionCsv,
  parseHistoryProvincesFile,
  serializeDefinitionCsv,
  serializeHistoryProvincesFile,
  validateContent,
} from '../core';
import type {
  HistoryProvinceEntry,
  MapDataBundle,
  SaveEntitiesResult,
  SaveMapProvincesInput,
  SaveMapProvincesResult,
  UpdateProvinceHistoryInput,
} from '../shared/types';
import {
  maybeBackupFile,
  normalizeRelativePath,
  readUtf8File,
  resolveSafeChildPath,
  walkFilesRecursive,
  writeUtf8File,
} from './fsUtils';
import { loadSettings, validateCk3Install } from './settings';

/** Read width and height directly from a PNG IHDR chunk (zero native deps). */
function readPngDimensions(buffer: Buffer): { width: number; height: number } {
  const isPng =
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  if (!isPng) {
    throw new Error('无效的 PNG 文件头，无法解析 provinces.png 尺寸');
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return { width, height };
}

/**
 * Fast regex/stack scan mapping province numeric ID -> owning title ID (typically `b_*`)
 * across landed_titles files without running full heavy AST serialization.
 */
function scanProvinceToTitle(dirPath: string, targetMap: Record<number, string>): void {
  if (!fs.existsSync(dirPath)) return;
  const files = walkFilesRecursive(dirPath, (_p, e) => e.name.toLowerCase().endsWith('.txt'));

  for (const file of files) {
    let text = '';
    try {
      text = readUtf8File(file).content;
    } catch {
      continue;
    }

    const lines = text.split(/\r?\n/);
    const stack: Array<{ key: string | null }> = [];
    for (const rawLine of lines) {
      const hashIdx = rawLine.indexOf('#');
      const line = hashIdx >= 0 ? rawLine.slice(0, hashIdx) : rawLine;

      const provMatch = line.match(/\bprovince\s*=\s*(\d+)/);
      if (provMatch) {
        const provId = Number(provMatch[1]);
        if (provId > 0) {
          // Find innermost title key on stack
          for (let i = stack.length - 1; i >= 0; i--) {
            const k = stack[i].key;
            if (k && /^[hekdcb]_[A-Za-z0-9_]+$/.test(k)) {
              targetMap[provId] = k;
              break;
            }
          }
        }
      }

      // Track block opens/closes conservatively
      const openMatch = line.match(/([A-Za-z0-9_.-]+)\s*=\s*\{/);
      const opens = (line.match(/\{/g) || []).length;
      const closes = (line.match(/\}/g) || []).length;

      if (opens > 0) {
        stack.push({ key: openMatch ? openMatch[1] : null });
        for (let i = 1; i < opens; i++) {
          stack.push({ key: null });
        }
      }
      for (let i = 0; i < closes; i++) {
        if (stack.length > 0) stack.pop();
      }
    }
  }
}

function scanProvinceHistory(
  dirPath: string,
  targetMap: Record<number, HistoryProvinceEntry>
): void {
  if (!fs.existsSync(dirPath)) return;
  const files = walkFilesRecursive(dirPath, (_p, e) => e.name.toLowerCase().endsWith('.txt'));

  for (const file of files) {
    try {
      const text = readUtf8File(file).content;
      const parsed = parseHistoryProvincesFile(text);
      for (const entry of parsed.entries) {
        targetMap[entry.provinceId] = entry;
      }
    } catch {
      // keep map load resilient if an unrelated history file fails
    }
  }
}

export function loadMapBundle(modPath: string): MapDataBundle {
  const settings = loadSettings();
  const ck3 = validateCk3Install(settings.ck3InstallPath);
  const warnings: string[] = [];

  // 1. Resolve provinces.png (mod overrides vanilla)
  const modPngPath = path.join(modPath, 'map_data', 'provinces.png');
  const vanillaPngPath = path.join(ck3.gamePath, 'map_data', 'provinces.png');
  let source: 'mod' | 'vanilla' = 'vanilla';
  let chosenPngPath = vanillaPngPath;

  if (fs.existsSync(modPngPath)) {
    source = 'mod';
    chosenPngPath = modPngPath;
  } else if (!fs.existsSync(vanillaPngPath)) {
    throw new Error(`未找到 map_data/provinces.png（Mod 与原版目录均缺失）`);
  }

  const pngBuffer = fs.readFileSync(chosenPngPath);
  const { width, height } = readPngDimensions(pngBuffer);
  const provincesPngDataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;

  // 2. Resolve definition.csv (mod overrides vanilla)
  const modDefPath = path.join(modPath, 'map_data', 'definition.csv');
  const vanillaDefPath = path.join(ck3.gamePath, 'map_data', 'definition.csv');
  let definitionSource: 'mod' | 'vanilla' = 'vanilla';
  let chosenDefPath = vanillaDefPath;

  if (fs.existsSync(modDefPath)) {
    definitionSource = 'mod';
    chosenDefPath = modDefPath;
  } else if (!fs.existsSync(vanillaDefPath)) {
    warnings.push('未找到 map_data/definition.csv');
  }

  let definitions = [] as MapDataBundle['definitions'];
  if (fs.existsSync(chosenDefPath)) {
    try {
      definitions = parseDefinitionCsv(readUtf8File(chosenDefPath).content);
    } catch (err) {
      warnings.push(`解析 definition.csv 失败: ${(err as Error).message}`);
    }
  }

  // 3. Build province -> title & province history maps (vanilla first, mod overrides)
  const provinceToTitle: Record<number, string> = {};
  if (ck3.valid) {
    scanProvinceToTitle(path.join(ck3.gamePath, 'common', 'landed_titles'), provinceToTitle);
  }
  scanProvinceToTitle(path.join(modPath, 'common', 'landed_titles'), provinceToTitle);

  const provinceHistory: Record<number, HistoryProvinceEntry> = {};
  if (ck3.valid) {
    scanProvinceHistory(path.join(ck3.gamePath, 'history', 'provinces'), provinceHistory);
  }
  scanProvinceHistory(path.join(modPath, 'history', 'provinces'), provinceHistory);

  return {
    source,
    provincesPngDataUrl,
    width,
    height,
    definitions,
    provinceToTitle,
    provinceHistory,
    definitionSource,
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

export function saveMapProvinces(input: SaveMapProvincesInput): SaveMapProvincesResult {
  const settings = loadSettings();
  const shouldBackup = input.backup ?? settings.autoBackupOnSave;
  const backupPaths: string[] = [];
  const warnings: string[] = [];
  let savedPngPath: string | undefined;
  let savedDefinitionPath: string | undefined;
  let definitionCount: number | undefined;

  if (input.provincesPngBase64) {
    const absPng = resolveSafeChildPath(input.modPath, 'map_data/provinces.png');
    fs.mkdirSync(path.dirname(absPng), { recursive: true });
    const bak = maybeBackupFile(absPng, shouldBackup);
    if (bak) backupPaths.push(bak);

    const stripped = input.provincesPngBase64.replace(/^data:image\/png;base64,/, '');
    const buffer = Buffer.from(stripped, 'base64');
    // Validate PNG header before overwriting user map!
    readPngDimensions(buffer);
    fs.writeFileSync(absPng, buffer);
    savedPngPath = absPng;
  }

  if (input.definitions) {
    const absDef = resolveSafeChildPath(input.modPath, 'map_data/definition.csv');
    const csv = serializeDefinitionCsv(input.definitions);
    const { backupPath } = writeUtf8File(absDef, csv, {
      bom: false,
      lineEnding: 'crlf',
      backup: shouldBackup,
    });
    if (backupPath) backupPaths.push(backupPath);
    savedDefinitionPath = absDef;
    definitionCount = input.definitions.length;
  }

  return {
    success: true,
    savedPngPath,
    savedDefinitionPath,
    definitionCount,
    ...(backupPaths.length > 0 ? { backupPaths } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

export function updateProvinceHistory(
  input: UpdateProvinceHistoryInput
): SaveEntitiesResult {
  const settings = loadSettings();
  const relPath = input.relativePath?.trim() || 'history/provinces/00_mod_provinces.txt';
  const absPath = resolveSafeChildPath(input.modPath, relPath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));

  let entries: HistoryProvinceEntry[] = [];
  let header: Record<string, string> | undefined;

  if (fs.existsSync(absPath)) {
    const parsed = parseHistoryProvincesFile(readUtf8File(absPath).content);
    entries = parsed.entries;
    header = parsed.header;
  }

  const nextEntry: HistoryProvinceEntry = {
    ...input.entry,
    provinceId: input.provinceId,
    dateEvents: input.entry.dateEvents ?? [],
  };

  const existingIdx = entries.findIndex((e) => e.provinceId === input.provinceId);
  if (existingIdx >= 0) {
    entries[existingIdx] = nextEntry;
  } else {
    entries.push(nextEntry);
    entries.sort((a, b) => a.provinceId - b.provinceId);
  }

  const content = serializeHistoryProvincesFile(entries, header);
  const shouldBackup = input.backup ?? settings.autoBackupOnSave;
  const { backupPath } = writeUtf8File(absPath, content, { bom: true, backup: shouldBackup });
  const issues = validateContent(content, 'clausewitz', relNorm, true);

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    entryCount: entries.length,
    writtenContent: content,
    issues,
    backupPath,
  };
}
