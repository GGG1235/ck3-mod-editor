import * as fs from 'node:fs';
import * as path from 'node:path';
import type { FileTreeNode } from '../shared/types';

/** Convert Windows/native path separators to forward slashes (for CK3 scripts & IPC). */
export function toPosixPath(p: string): string {
  return p.replace(/\\/g, '/');
}

/** Reject relative paths containing null bytes or escaping the base root directory. */
export function resolveSafeChildPath(baseDir: string, relativePath: string): string {
  if (typeof relativePath !== 'string' || relativePath.includes('\0')) {
    throw new Error('非法文件路径');
  }
  const resolvedBase = path.resolve(baseDir);
  const cleanedRel = relativePath.trim().replace(/^[/\\]+/, '');
  const resolvedTarget = path.resolve(resolvedBase, cleanedRel);

  const normalizedBase =
    process.platform === 'win32' ? resolvedBase.toLowerCase() : resolvedBase;
  const normalizedTarget =
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget;

  const baseWithSep = normalizedBase.endsWith(path.sep)
    ? normalizedBase
    : normalizedBase + path.sep;

  if (normalizedTarget !== normalizedBase && !normalizedTarget.startsWith(baseWithSep)) {
    throw new Error(`路径越界访问被拒绝: ${relativePath}`);
  }
  return resolvedTarget;
}

/** Check whether `targetPath` is strictly inside `parentDir`. */
export function isStrictlyInside(parentDir: string, targetPath: string): boolean {
  const resolvedParent = path.resolve(parentDir);
  const resolvedTarget = path.resolve(targetPath);
  const normParent =
    process.platform === 'win32' ? resolvedParent.toLowerCase() : resolvedParent;
  const normTarget =
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget;
  const parentWithSep = normParent.endsWith(path.sep) ? normParent : normParent + path.sep;
  return normTarget.startsWith(parentWithSep) && normTarget !== normParent;
}

/** Read a UTF-8 text file and detect BOM & dominant line ending. */
export function readUtf8File(absolutePath: string): {
  content: string;
  hasBom: boolean;
  lineEnding: 'lf' | 'crlf';
  size: number;
  modifiedAt: number;
} {
  const stat = fs.statSync(absolutePath);
  const buffer = fs.readFileSync(absolutePath);
  const hasBom =
    buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf;
  const text = (hasBom ? buffer.subarray(3) : buffer).toString('utf-8');
  const crlfCount = (text.match(/\r\n/g) || []).length;
  const lfCount = (text.match(/(?<!\r)\n/g) || []).length;
  const lineEnding: 'lf' | 'crlf' = crlfCount > lfCount ? 'crlf' : 'lf';
  return {
    content: text,
    hasBom,
    lineEnding,
    size: stat.size,
    modifiedAt: stat.mtimeMs,
  };
}

/** Create a `.bak` backup copy if the target file exists. */
export function maybeBackupFile(absolutePath: string, enabled?: boolean): string | undefined {
  if (!enabled || !fs.existsSync(absolutePath)) {
    return undefined;
  }
  const backupPath = `${absolutePath}.bak`;
  fs.copyFileSync(absolutePath, backupPath);
  return backupPath;
}

/** Write a UTF-8 text file with optional BOM and line ending normalization. */
export function writeUtf8File(
  absolutePath: string,
  content: string,
  options: { bom?: boolean; lineEnding?: 'lf' | 'crlf'; backup?: boolean } = {}
): { bytesWritten: number; backupPath?: string } {
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  const backupPath = maybeBackupFile(absolutePath, options.backup);

  // Strip any leading BOM so we never double-BOM
  let normalized = content.replace(/^\uFEFF/, '');
  if (options.lineEnding === 'crlf') {
    normalized = normalized.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
  } else if (options.lineEnding === 'lf') {
    normalized = normalized.replace(/\r\n/g, '\n');
  }

  const finalText = options.bom ? `\uFEFF${normalized}` : normalized;
  const buffer = Buffer.from(finalText, 'utf-8');
  fs.writeFileSync(absolutePath, buffer);
  return { bytesWritten: buffer.byteLength, backupPath };
}

/** Build a sorted recursive FileTreeNode array for a directory. */
export function buildFileTree(
  rootDir: string,
  currentDir: string = rootDir,
  ignoredNames: Set<string> = new Set(['.git', 'node_modules', '.DS_Store', 'Thumbs.db'])
): FileTreeNode[] {
  if (!fs.existsSync(currentDir)) {
    return [];
  }
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const nodes: FileTreeNode[] = [];
  for (const entry of entries) {
    if (ignoredNames.has(entry.name)) {
      continue;
    }
    const absolutePath = path.join(currentDir, entry.name);
    const relativePath = toPosixPath(path.relative(rootDir, absolutePath));
    let stat: fs.Stats | undefined;
    try {
      stat = fs.statSync(absolutePath);
    } catch {
      continue;
    }
    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        relativePath,
        absolutePath,
        isDirectory: true,
        modifiedAt: stat.mtimeMs,
        children: buildFileTree(rootDir, absolutePath, ignoredNames),
      });
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      nodes.push({
        name: entry.name,
        relativePath,
        absolutePath,
        isDirectory: false,
        size: stat.size,
        modifiedAt: stat.mtimeMs,
        extension: ext || undefined,
      });
    }
  }

  nodes.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) {
      return a.isDirectory ? -1 : 1;
    }
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  });

  return nodes;
}

/** Recursively list all files under `dirPath`. */
export function walkFilesRecursive(
  dirPath: string,
  filter?: (fullPath: string, entry: fs.Dirent) => boolean,
  maxDepth: number = 12,
  currentDepth: number = 0
): string[] {
  if (currentDepth > maxDepth || !fs.existsSync(dirPath)) {
    return [];
  }
  const results: string[] = [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFilesRecursive(fullPath, filter, maxDepth, currentDepth + 1));
    } else if (entry.isFile()) {
      if (!filter || filter(fullPath, entry)) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

/** Validate a mod folder slug (ASCII letters, digits, underscore, hyphen). */
export function isValidModId(id: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/.test(id);
}

/** Determine whether a localization `.yml` path belongs to simp_chinese or english. */
export function inferLocalizationLanguage(relativePath: string): 'simp_chinese' | 'english' {
  const lower = toPosixPath(relativePath).toLowerCase();
  if (lower.includes('/english/') || lower.includes('_l_english.yml')) {
    return 'english';
  }
  return 'simp_chinese';
}

/** Normalize a relative path to ensure forward slashes and no leading slash. */
export function normalizeRelativePath(rel: string): string {
  return toPosixPath(rel).replace(/^\/+/, '');
}
