import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseModDescriptor } from '../core';
import type { AppSettings, ConflictAnalysisReport, ModConflictItem } from '../shared/types';
import { readUtf8File, toPosixPath } from './fsUtils';

export type AnalysisSettings = Pick<AppSettings, 'ck3InstallPath' | 'modsDirectory' | 'workshopDirectory'>;
export interface ModLayer {
  dir: string;
  id: string;
  name: string;
  source: ModConflictItem['otherSource'];
  order?: number;
  replacePaths: string[];
}

export const fileKey = (file: string) => toPosixPath(file).toLowerCase();
export const covers = (prefix: string, rel: string) => rel === prefix || rel.startsWith(prefix + '/');

function descriptor(file: string) {
  if (!fs.existsSync(file)) return undefined;
  return parseModDescriptor(readUtf8File(file).content);
}

function modLayer(dir: string, source: ModLayer['source'], external?: ReturnType<typeof descriptor>): ModLayer {
  const id = path.basename(dir);
  const data = descriptor(path.join(dir, 'descriptor.mod')) ?? descriptor(dir + '.mod');
  const replacePaths = (external?.replacePaths ?? data?.replacePaths ?? [])
    .map(p => fileKey(p.trim()).replace(/^\/+|\/+$/g, ''))
    .filter(p => p && !p.includes(':') && !p.split('/').some(segment => segment === '..' || segment === '.'));
  return { dir, id, name: external?.name || data?.name || id, source, replacePaths };
}

// Only resolve launcher descriptors inside the configured local and workshop roots.
function resolveEnabled(entry: string, settings: AnalysisSettings): ModLayer | undefined {
  const local = path.resolve(settings.modsDirectory);
  const workshop = settings.workshopDirectory && path.resolve(settings.workshopDirectory);
  const filename = path.basename(toPosixPath(entry));
  if (!/^[^:/\\]+\.mod$/i.test(filename)) return undefined;
  const data = descriptor(path.join(local, filename));
  const ugc = /^ugc_(\d+)\.mod$/i.exec(filename);
  const dir = data?.path
    ? path.resolve(local, data.path.replace(/^mod\//i, ''))
    : ugc && workshop ? path.join(workshop, ugc[1]) : path.join(local, filename.slice(0, -4));
  const parent = fileKey(path.dirname(dir));
  const source = workshop && parent === fileKey(workshop) ? 'workshop' : parent === fileKey(local) ? 'local' : null;
  if (!source || !fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return undefined;
  return modLayer(dir, source, data);
}

function enabledEntries(settings: AnalysisSettings): string[] | undefined {
  const file = path.join(path.dirname(settings.modsDirectory), 'dlc_load.json');
  if (!fs.existsSync(file)) return;
  try {
    const entries = JSON.parse(readUtf8File(file).content)?.enabled_mods;
    if (Array.isArray(entries) && entries.every(e => typeof e === 'string')) return entries;
  } catch {
    // Invalid/partial launcher output is not evidence that every Mod is enabled.
  }
}

export function getLoadOrder(modPath: string, settings: AnalysisSettings, scanInstalled = true) {
  const dir = path.resolve(modPath);
  const current = modLayer(dir, 'local');
  const vanilla: ModLayer = {
    dir: path.join(settings.ck3InstallPath, 'game'), source: 'vanilla', order: 0,
    id: 'vanilla', name: '原版 CK3', replacePaths: [],
  };
  const others: ModLayer[] = [vanilla];
  const notes: string[] = [];
  let scope: ConflictAnalysisReport['scope'] = 'installed';
  const entries = enabledEntries(settings);
  if (entries) {
    const seen = new Set<string>();
    for (const [index, entry] of entries.entries()) {
      const layer = resolveEnabled(entry, settings);
      if (!layer) {
        notes.push('未定位启用项 ' + entry);
        continue;
      }
      const key = fileKey(layer.dir);
      if (seen.has(key)) continue;
      seen.add(key);
      layer.order = index + 1;
      if (key === fileKey(dir)) Object.assign(current, layer);
      else others.push(layer);
    }
    if (current.order) scope = 'enabled';
    else {
      scope = 'preview';
      current.order = entries.length + 1;
    }
  } else if (scanInstalled) {
    for (const source of ['local', 'workshop'] as const) {
      const root = source === 'local' ? settings.modsDirectory : settings.workshopDirectory;
      if (!root || !fs.existsSync(root)) continue;
      for (const e of fs.readdirSync(root, { withFileTypes: true })) {
        if (!e.isDirectory()) continue;
        const other = path.resolve(root, e.name);
        if (fileKey(other) === fileKey(dir)) continue;
        if (!fs.existsSync(path.join(other, 'descriptor.mod')) && !fs.existsSync(other + '.mod')) continue;
        others.push(modLayer(other, source));
      }
    }
  }

  // Installed but unconfirmed Mods can be compared, but cannot satisfy references.
  const layers = [...others.filter(m => m.order !== undefined), current]
    .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));
  if (!fs.existsSync(vanilla.dir)) notes.push('未找到 CK3 原版目录，部分引用可能无法确认。');
  return { current, others, layers, scope, notes };
}

// Apply directory replacements before adding files from the same Mod.
export function effectiveFiles<T>(layers: ModLayer[], files: (layer: ModLayer) => Iterable<[string, T]>) {
  const result = new Map<string, T>();
  for (const layer of layers) {
    for (const prefix of layer.replacePaths) {
      for (const rel of result.keys()) if (covers(prefix, rel)) result.delete(rel);
    }
    for (const [rel, data] of files(layer)) result.set(fileKey(rel), data);
  }
  return result;
}
