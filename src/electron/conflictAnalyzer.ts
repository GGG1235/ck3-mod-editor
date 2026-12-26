import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseEventsFile } from '../core';
import type {
  BrokenLinkIssue,
  ConflictAnalysisReport,
  ModConflictItem,
} from '../shared/types';
import { readUtf8File, toPosixPath, walkFilesRecursive } from './fsUtils';
import { loadSettings } from './settings';
import { appearanceFiles, appearanceBrokenLinks } from './ethnicityValidation';
import { covers, effectiveFiles, fileKey, getLoadOrder, type AnalysisSettings, type ModLayer } from './modLoadOrder';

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

function scanDefinitionIds(layers: ModLayer[], folder: string, pattern: RegExp): Set<string> {
  const ids = new Set<string>();
  const files = effectiveFiles(layers, layer =>
    walkFilesRecursive(path.join(layer.dir, folder), (_p, e) => /\.txt$/i.test(e.name))
      .map(f => [path.relative(layer.dir, f), f] as [string, string]));
  for (const file of files.values()) {
    const text = readUtf8File(file).content.replace(/#[^\r\n]*/g, '');
    for (const match of text.matchAll(pattern)) ids.add(match[1]);
  }
  return ids;
}

function analyzeBrokenLinks(modDir: string, layers: ModLayer[]): BrokenLinkIssue[] {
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
    const knownTitles = scanDefinitionIds(layers, 'common/landed_titles', /\b([hekdcb]_[A-Za-z0-9_]+)\s*=\s*\{/g);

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
      const knownChars = scanDefinitionIds(layers, 'history/characters', /^([A-Za-z0-9_.-]+)\s*=\s*\{/gm);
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

export function analyzeModConflicts(modPath: string, settings: AnalysisSettings = loadSettings()): ConflictAnalysisReport {
  const startedAt = Date.now();
  if (!modPath?.trim() || !fs.statSync(modPath, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('Mod 目录不存在，请重新选择。');
  }

  const { current, others, layers, scope, notes } = getLoadOrder(modPath, settings);
  const modFiles = collectModRelativeFiles(current.dir);
  const own = appearanceFiles(current);
  const scripts = new Map([[current, own]]);
  if (own.size) {
    for (const other of others) scripts.set(other, appearanceFiles(other));
  }
  const index = effectiveFiles(layers, layer => scripts.get(layer) ?? []);
  const ownIds = new Map<string, string>();
  const conflicts: ModConflictItem[] = [];
  for (const data of own.values()) {
    if (index.get(fileKey(data.rel)) !== data) continue;
    for (const id of data.ids.keys()) {
      const key = data.folder + '/' + id;
      const previous = ownIds.get(key);
      if (previous) conflicts.push({
        relativePath: data.rel, otherModId: current.id, otherModName: current.name, otherSource: current.source,
        severity: 'warning', detail: '当前 Mod 内重复定义了 ID「' + id + '」，另见 ' + previous,
      });
      ownIds.set(key, data.rel);
    }
  }
  for (const other of others) {
    const earlier = other.order !== undefined && (current.order === undefined || other.order < current.order);
    const later = other.order !== undefined && !earlier;
    const report = (relativePath: string, detail: string) => {
      conflicts.push({
        relativePath, detail, otherModId: other.id, otherModName: other.name,
        otherSource: other.source, otherOrder: other.order,
        severity: other.source === 'vanilla' ? 'info' :
          other.source === 'workshop' && /^(map_data|common\/landed_titles)\//i.test(relativePath) ? 'error' : 'warning',
      });
    };
    for (const rel of modFiles) {
      const prefix = !earlier && other.replacePaths.find(p => covers(p, fileKey(rel)));
      if (prefix) {
        report(rel, '对方声明 replace_path = "' + prefix + '"，' + (later ? '在当前 Mod 之后加载' : '可能覆盖此文件'));
      } else if (fs.existsSync(path.join(other.dir, rel))) {
        report(rel, later ? '同路径，对方后加载' : earlier ? '同路径，当前 Mod 后加载' : '同路径，加载顺序未知');
      }
    }
    if (!later) {
      for (const prefix of current.replacePaths) {
        if (fs.existsSync(path.join(other.dir, prefix))) {
          report('descriptor.mod', '当前 Mod 的 replace_path = "' + prefix + '" 涉及对方目录');
        }
      }
    }
    for (const data of scripts.get(other)?.values() ?? []) {
      if (other.order !== undefined && index.get(fileKey(data.rel)) !== data) continue;
      for (const id of data.ids.keys()) {
        const rel = ownIds.get(data.folder + '/' + id);
        if (!rel || fileKey(rel) === fileKey(data.rel)) continue;
        report(rel, '不同文件定义了相同 ID「' + id + '」，对方文件 ' + data.rel);
      }
    }
  }

  const brokenLinks = analyzeBrokenLinks(current.dir, layers);
  if (own.size) brokenLinks.push(...appearanceBrokenLinks(index, own));
  const sevRank = { error: 0, warning: 1, info: 2 };
  conflicts.sort((a, b) => sevRank[a.severity] - sevRank[b.severity] ||
    a.relativePath.localeCompare(b.relativePath, 'en'));

  return {
    scope, notes, currentOrder: current.order, conflicts, brokenLinks,
    scannedModFiles: modFiles.length,
    scannedWorkshopMods: others.filter(layer => layer.source === 'workshop').length,
    scannedLocalMods: others.filter(layer => layer.source === 'local').length,
    durationMs: Date.now() - startedAt,
  };
}
