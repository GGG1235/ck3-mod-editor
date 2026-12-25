import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseEventsFile, parseModDescriptor } from '../core';
import type {
  BrokenLinkIssue,
  ConflictAnalysisReport,
  ModConflictItem,
} from '../shared/types';
import { readUtf8File, toPosixPath, walkFilesRecursive } from './fsUtils';
import { loadSettings, validateCk3Install } from './settings';

const IGNORED_MOD_RELATIVE_FILES = new Set([
  'descriptor.mod',
  'thumbnail.png',
  'thumbnail.jpg',
  'readme.md',
  'readme.txt',
]);

function shouldScanRelativePath(relPosix: string): boolean {
  const lower = relPosix.toLowerCase();
  if (IGNORED_MOD_RELATIVE_FILES.has(lower)) return false;
  if (lower.startsWith('.git/') || lower.startsWith('.vscode/')) return false;
  if (lower.endsWith('.bak') || lower.endsWith('.tmp') || lower.endsWith('.log')) return false;
  return true;
}

function readDescriptorName(modDir: string, fallbackId: string): string {
  const descPath = path.join(modDir, 'descriptor.mod');
  if (!fs.existsSync(descPath)) return fallbackId;
  try {
    const parsed = parseModDescriptor(readUtf8File(descPath).content);
    return (parsed.name || fallbackId).trim();
  } catch {
    return fallbackId;
  }
}

function collectModRelativeFiles(modDir: string): string[] {
  if (!fs.existsSync(modDir)) return [];
  const all = walkFilesRecursive(modDir, (_p, entry) => {
    const n = entry.name.toLowerCase();
    return n !== 'thumbs.db' && n !== '.ds_store';
  });
  const rels: string[] = [];
  for (const full of all) {
    const rel = toPosixPath(path.relative(modDir, full));
    if (shouldScanRelativePath(rel)) {
      rels.push(rel);
    }
  }
  return rels;
}

function scanLandedTitleIds(modDir: string, gamePath: string): Set<string> {
  const ids = new Set<string>();
  const titleRegex = /\b([hekdcb]_[A-Za-z0-9_]+)\s*=\s*\{/g;
  const dirs = [path.join(modDir, 'common/landed_titles')];
  if (fs.existsSync(path.join(gamePath, 'common/landed_titles'))) {
    dirs.push(path.join(gamePath, 'common/landed_titles'));
  }

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    const files = walkFilesRecursive(dir, (_p, e) => e.name.toLowerCase().endsWith('.txt'));
    for (const f of files) {
      try {
        const text = readUtf8File(f).content;
        titleRegex.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = titleRegex.exec(text)) !== null) {
          ids.add(m[1]);
        }
      } catch {
        // ignore unreadable files
      }
    }
  }
  return ids;
}

function scanHistoryCharacterIds(modDir: string, gamePath: string): Set<string> {
  const ids = new Set<string>();
  const charRegex = /^([A-Za-z0-9_.-]+)\s*=\s*\{/gm;
  const dirs = [path.join(modDir, 'history/characters')];
  if (fs.existsSync(path.join(gamePath, 'history/characters'))) {
    dirs.push(path.join(gamePath, 'history/characters'));
  }

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    const files = walkFilesRecursive(dir, (_p, e) => e.name.toLowerCase().endsWith('.txt'));
    for (const f of files) {
      try {
        const text = readUtf8File(f).content;
        charRegex.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = charRegex.exec(text)) !== null) {
          ids.add(m[1]);
        }
      } catch {
        // ignore unreadable files
      }
    }
  }
  return ids;
}

function analyzeBrokenLinks(modDir: string, gamePath: string): BrokenLinkIssue[] {
  const issues: BrokenLinkIssue[] = [];

  // 1. Check event files for trigger_event referencing unknown IDs in the same namespace
  const eventsDir = path.join(modDir, 'events');
  if (fs.existsSync(eventsDir)) {
    const eventFiles = walkFilesRecursive(eventsDir, (_p, e) =>
      e.name.toLowerCase().endsWith('.txt')
    );
    const allModEventIds = new Set<string>();
    const fileParsed = new Map<string, ReturnType<typeof parseEventsFile>>();

    for (const f of eventFiles) {
      try {
        const rel = toPosixPath(path.relative(modDir, f));
        const parsed = parseEventsFile(readUtf8File(f).content);
        fileParsed.set(rel, parsed);
        for (const ev of parsed.events) {
          allModEventIds.add(ev.id);
        }
      } catch {
        // ignore parse failure here
      }
    }

    for (const [rel, parsed] of fileParsed.entries()) {
      const ns = parsed.namespace;
      if (!ns) continue;
      for (const ev of parsed.events) {
        const blob = [
          ev.immediate || '',
          ev.after || '',
          ev.rawExtra || '',
          ...ev.options.map((o) => `${o.effect || ''}\n${o.rawExtra || ''}`),
        ].join('\n');

        const trigRegex = /trigger_event\s*=\s*(?:\{\s*id\s*=\s*|"?)([A-Za-z0-9_.-]+)/g;
        let m: RegExpExecArray | null;
        while ((m = trigRegex.exec(blob)) !== null) {
          const ref = m[1];
          // Only flag same-namespace references (vanilla cross-namespace events are assumed valid)
          if (ref.startsWith(`${ns}.`) && !allModEventIds.has(ref)) {
            issues.push({
              file: rel,
              category: 'events',
              reference: ref,
              message: `事件 ${ev.id} 的 trigger_event 引用了不存在的同命名空间事件: ${ref}`,
              severity: 'error',
            });
          }
        }
      }
    }
  }

  // 2. Check landed title capital / province references
  const landedDir = path.join(modDir, 'common/landed_titles');
  const hasLanded = fs.existsSync(landedDir);
  const bookmarksDir = path.join(modDir, 'common/bookmarks');
  const hasBookmarks = fs.existsSync(bookmarksDir);

  if (hasLanded || hasBookmarks) {
    const knownTitles = scanLandedTitleIds(modDir, gamePath);

    if (hasLanded) {
      const titleFiles = walkFilesRecursive(landedDir, (_p, e) =>
        e.name.toLowerCase().endsWith('.txt')
      );
      for (const f of titleFiles) {
        const rel = toPosixPath(path.relative(modDir, f));
        let text = '';
        try {
          text = readUtf8File(f).content;
        } catch {
          continue;
        }
        const capRegex = /^\s*capital\s*=\s*([hekdcb]_[A-Za-z0-9_]+)/gm;
        let m: RegExpExecArray | null;
        while ((m = capRegex.exec(text)) !== null) {
          const cap = m[1];
          if (!knownTitles.has(cap)) {
            issues.push({
              file: rel,
              category: 'landed_titles',
              reference: cap,
              message: `capital 引用了未知头衔: ${cap}`,
              severity: 'warning',
            });
          }
        }

        // Quick check for province = 0 or negative IDs
        const provRegex = /^\s*province\s*=\s*(-?\d+)/gm;
        while ((m = provRegex.exec(text)) !== null) {
          const provId = Number(m[1]);
          if (provId <= 0) {
            issues.push({
              file: rel,
              category: 'landed_titles',
              reference: String(provId),
              message: `province ID 无效 (${provId})`,
              severity: 'error',
            });
          }
        }
      }
    }

    // 3. Check bookmarks title / history_id references
    if (hasBookmarks) {
      const knownChars = scanHistoryCharacterIds(modDir, gamePath);
      const bmFiles = walkFilesRecursive(bookmarksDir, (_p, e) =>
        e.name.toLowerCase().endsWith('.txt')
      );
      for (const f of bmFiles) {
        const rel = toPosixPath(path.relative(modDir, f));
        let text = '';
        try {
          text = readUtf8File(f).content;
        } catch {
          continue;
        }
        const tRegex = /^\s*title\s*=\s*"?([hekdcb]_[A-Za-z0-9_]+)"?/gm;
        let m: RegExpExecArray | null;
        while ((m = tRegex.exec(text)) !== null) {
          const ref = m[1];
          if (!knownTitles.has(ref)) {
            issues.push({
              file: rel,
              category: 'bookmarks',
              reference: ref,
              message: `剧本人物引用了不存在的头衔: ${ref}`,
              severity: 'error',
            });
          }
        }
        const hRegex = /^\s*history_id\s*=\s*"?([A-Za-z0-9_.-]+)"?/gm;
        while ((m = hRegex.exec(text)) !== null) {
          const ref = m[1];
          if (!knownChars.has(ref)) {
            issues.push({
              file: rel,
              category: 'bookmarks',
              reference: ref,
              message: `剧本人物引用了未知历史人物 ID: ${ref}`,
              severity: 'warning',
            });
          }
        }
      }
    }
  }

  return issues;
}

export function analyzeModConflicts(modPath: string): ConflictAnalysisReport {
  const startedAt = Date.now();
  const settings = loadSettings();
  const ck3Info = validateCk3Install(settings.ck3InstallPath);
  const gamePath = ck3Info.gamePath;
  const resolvedMod = path.resolve(modPath);

  if (!fs.existsSync(resolvedMod) || !fs.statSync(resolvedMod).isDirectory()) {
    throw new Error(`Mod 目录不存在: ${modPath}`);
  }

  const modFiles = collectModRelativeFiles(resolvedMod);
  const modFileLowerMap = new Map<string, string>();
  for (const rel of modFiles) {
    modFileLowerMap.set(rel.toLowerCase(), rel);
  }

  const conflicts: ModConflictItem[] = [];

  // 1. Check against vanilla CK3 game/ (fast direct existsSync per mod file!)
  if (fs.existsSync(gamePath)) {
    for (const rel of modFiles) {
      const vanillaTarget = path.join(gamePath, rel);
      if (fs.existsSync(vanillaTarget)) {
        conflicts.push({
          relativePath: rel,
          otherModId: 'vanilla',
          otherModName: `原版 CK3 (${ck3Info.version})`,
          otherSource: 'vanilla',
          severity: 'info',
        });
      }
    }
  }

  // 2. Check against other local mods in modsDirectory
  let scannedLocalMods = 0;
  const modsRoot = path.resolve(settings.modsDirectory);
  if (fs.existsSync(modsRoot)) {
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(modsRoot, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const otherDir = path.join(modsRoot, entry.name);
      if (path.resolve(otherDir).toLowerCase() === resolvedMod.toLowerCase()) continue;
      if (!fs.existsSync(path.join(otherDir, 'descriptor.mod'))) continue;
      scannedLocalMods++;
      const otherName = readDescriptorName(otherDir, entry.name);
      for (const rel of modFiles) {
        if (fs.existsSync(path.join(otherDir, rel))) {
          conflicts.push({
            relativePath: rel,
            otherModId: entry.name,
            otherModName: otherName,
            otherSource: 'local',
            severity: 'warning',
          });
        }
      }
    }
  }

  // 3. Check against Steam Workshop mods in workshopDirectory
  let scannedWorkshopMods = 0;
  const workshopRoot = settings.workshopDirectory
    ? path.resolve(settings.workshopDirectory)
    : '';
  if (workshopRoot && fs.existsSync(workshopRoot)) {
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(workshopRoot, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const otherDir = path.join(workshopRoot, entry.name);
      if (path.resolve(otherDir).toLowerCase() === resolvedMod.toLowerCase()) continue;
      scannedWorkshopMods++;
      let otherNameCache: string | null = null;
      for (const rel of modFiles) {
        if (fs.existsSync(path.join(otherDir, rel))) {
          if (otherNameCache === null) {
            otherNameCache = readDescriptorName(otherDir, entry.name);
          }
          const isMapOrTitles =
            rel.toLowerCase().startsWith('map_data/') ||
            rel.toLowerCase().startsWith('common/landed_titles/');
          conflicts.push({
            relativePath: rel,
            otherModId: entry.name,
            otherModName: otherNameCache,
            otherSource: 'workshop',
            severity: isMapOrTitles ? 'error' : 'warning',
          });
        }
      }
    }
  }

  // 4. Internal broken-link checks
  const brokenLinks = analyzeBrokenLinks(resolvedMod, gamePath);

  // Sort conflicts: error -> warning -> info
  const sevRank = { error: 0, warning: 1, info: 2 };
  conflicts.sort((a, b) => {
    const r = sevRank[a.severity] - sevRank[b.severity];
    if (r !== 0) return r;
    return a.relativePath.localeCompare(b.relativePath, 'en');
  });

  return {
    conflicts,
    brokenLinks,
    scannedModFiles: modFiles.length,
    scannedWorkshopMods,
    scannedLocalMods,
    durationMs: Date.now() - startedAt,
  };
}
