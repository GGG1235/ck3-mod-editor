import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  parseBookmarksFile,
  parseHistoryCharactersFile,
  parseHistoryProvincesFile,
  parseHistoryTitlesFile,
  parseLandedTitlesFile,
  serializeBookmarksFile,
  serializeHistoryCharactersFile,
  serializeHistoryProvincesFile,
  serializeHistoryTitlesFile,
  serializeLandedTitlesFile,
  validateContent,
} from '../core';
import type {
  BookmarksFileResult,
  HistoryCharactersFileResult,
  HistoryProvincesFileResult,
  HistoryTitlesFileResult,
  LandedTitlesFileResult,
  SaveBookmarksInput,
  SaveEntitiesResult,
  SaveHistoryCharactersInput,
  SaveHistoryProvincesInput,
  SaveHistoryTitlesInput,
  SaveLandedTitlesInput,
} from '../shared/types';
import {
  normalizeRelativePath,
  readUtf8File,
  resolveSafeChildPath,
  writeUtf8File,
} from './fsUtils';
import { loadSettings } from './settings';

function readTextSafe(modPath: string, relativePath: string): {
  absPath: string;
  relNorm: string;
  content: string;
} {
  const absPath = resolveSafeChildPath(modPath, relativePath);
  const relNorm = normalizeRelativePath(path.relative(modPath, absPath));
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`文件不存在: ${relNorm}`);
  }
  return { absPath, relNorm, content: readUtf8File(absPath).content };
}

function saveTextResult(
  modPath: string,
  relativePath: string,
  content: string,
  entryCount: number,
  backup?: boolean
): SaveEntitiesResult {
  const settings = loadSettings();
  const absPath = resolveSafeChildPath(modPath, relativePath);
  const relNorm = normalizeRelativePath(path.relative(modPath, absPath));
  const shouldBackup = backup ?? settings.autoBackupOnSave;
  const { backupPath } = writeUtf8File(absPath, content, { bom: true, backup: shouldBackup });
  const issues = validateContent(content, 'clausewitz', relNorm, true);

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

// ---------------------------------------------------------------------------
// Landed Titles
// ---------------------------------------------------------------------------

export function readLandedTitles(
  modPath: string,
  relativePath: string
): LandedTitlesFileResult {
  const { absPath, relNorm, content } = readTextSafe(modPath, relativePath);
  const parsed = parseLandedTitlesFile(content);
  return {
    relativePath: relNorm,
    absolutePath: absPath,
    header: parsed.header,
    titles: parsed.titles,
    issues: parsed.issues,
    rawContent: content,
  };
}

export function saveLandedTitles(input: SaveLandedTitlesInput): SaveEntitiesResult {
  const content = serializeLandedTitlesFile(input.titles, input.header);
  return saveTextResult(
    input.modPath,
    input.relativePath,
    content,
    input.titles.length,
    input.backup
  );
}

// ---------------------------------------------------------------------------
// Bookmarks
// ---------------------------------------------------------------------------

export function readBookmarks(modPath: string, relativePath: string): BookmarksFileResult {
  const { absPath, relNorm, content } = readTextSafe(modPath, relativePath);
  const parsed = parseBookmarksFile(content);
  return {
    relativePath: relNorm,
    absolutePath: absPath,
    header: parsed.header,
    bookmarks: parsed.bookmarks,
    issues: parsed.issues,
    rawContent: content,
  };
}

export function saveBookmarks(input: SaveBookmarksInput): SaveEntitiesResult {
  const content = serializeBookmarksFile(input.bookmarks, input.header);
  return saveTextResult(
    input.modPath,
    input.relativePath,
    content,
    input.bookmarks.length,
    input.backup
  );
}

// ---------------------------------------------------------------------------
// History: Characters
// ---------------------------------------------------------------------------

export function readHistoryCharacters(
  modPath: string,
  relativePath: string,
  options?: { search?: string; offset?: number; limit?: number }
): HistoryCharactersFileResult {
  const { absPath, relNorm, content } = readTextSafe(modPath, relativePath);
  const parsed = parseHistoryCharactersFile(content);

  let filtered = parsed.characters;
  const search = options?.search?.trim().toLowerCase();
  if (search) {
    filtered = filtered.filter(
      (c) =>
        c.id.toLowerCase().includes(search) ||
        (c.name || '').toLowerCase().includes(search) ||
        (c.dynasty || '').toLowerCase().includes(search) ||
        (c.culture || '').toLowerCase().includes(search) ||
        (c.religion || '').toLowerCase().includes(search)
    );
  }

  const totalCount = filtered.length;
  const offset = Math.max(0, options?.offset ?? 0);
  const limit = Math.max(1, Math.min(options?.limit ?? 500, 5000));
  const paged = filtered.slice(offset, offset + limit);

  return {
    relativePath: relNorm,
    absolutePath: absPath,
    header: parsed.header,
    characters: paged,
    totalCount,
    offset,
    limit,
    issues: parsed.issues,
    // Omit giant rawContent when caller paginates huge files > 1MB
    rawContent: content.length > 1_000_000 ? '' : content,
  };
}

export function saveHistoryCharacters(
  input: SaveHistoryCharactersInput
): SaveEntitiesResult {
  const content = serializeHistoryCharactersFile(input.characters, input.header);
  return saveTextResult(
    input.modPath,
    input.relativePath,
    content,
    input.characters.length,
    input.backup
  );
}

// ---------------------------------------------------------------------------
// History: Titles
// ---------------------------------------------------------------------------

export function readHistoryTitles(
  modPath: string,
  relativePath: string
): HistoryTitlesFileResult {
  const { absPath, relNorm, content } = readTextSafe(modPath, relativePath);
  const parsed = parseHistoryTitlesFile(content);
  return {
    relativePath: relNorm,
    absolutePath: absPath,
    header: parsed.header,
    entries: parsed.entries,
    issues: parsed.issues,
    rawContent: content.length > 1_000_000 ? '' : content,
  };
}

export function saveHistoryTitles(input: SaveHistoryTitlesInput): SaveEntitiesResult {
  const content = serializeHistoryTitlesFile(input.entries, input.header);
  return saveTextResult(
    input.modPath,
    input.relativePath,
    content,
    input.entries.length,
    input.backup
  );
}

// ---------------------------------------------------------------------------
// History: Provinces
// ---------------------------------------------------------------------------

export function readHistoryProvinces(
  modPath: string,
  relativePath: string
): HistoryProvincesFileResult {
  const { absPath, relNorm, content } = readTextSafe(modPath, relativePath);
  const parsed = parseHistoryProvincesFile(content);
  return {
    relativePath: relNorm,
    absolutePath: absPath,
    header: parsed.header,
    entries: parsed.entries,
    issues: parsed.issues,
    rawContent: content.length > 1_000_000 ? '' : content,
  };
}

export function saveHistoryProvinces(
  input: SaveHistoryProvincesInput
): SaveEntitiesResult {
  const content = serializeHistoryProvincesFile(input.entries, input.header);
  return saveTextResult(
    input.modPath,
    input.relativePath,
    content,
    input.entries.length,
    input.backup
  );
}
