import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseClausewitz } from '../core';
import type { BrokenLinkIssue, ValidationIssue } from '../shared/types';
import { readUtf8File, toPosixPath, walkFilesRecursive } from './fsUtils';
import { effectiveFiles, fileKey, getLoadOrder, type ModLayer, type AnalysisSettings } from './modLoadOrder';
import { loadSettings } from './settings';

const ETHNICITIES = 'common/ethnicities';
const CULTURES = 'common/culture/cultures';
const GENES = 'common/genes';
const folders = [ETHNICITIES, CULTURES, GENES];
const colors = new Set(['skin_color', 'hair_color', 'eye_color']);
type Reference = { owner: string; target: string; folder: string; line: number; weight?: string };
type Script = { rel: string; folder: string; ids: Map<string, number>; refs: Reference[] };
const folderOf = (rel: string) => folders.find(folder => fileKey(rel).startsWith(folder + '/') && /\.txt$/i.test(rel));

function summarize(rel: string, folder: string, content: string, issues?: ValidationIssue[]): Script {
  const { ast } = parseClausewitz(content);
  const ids = new Map<string, number>();
  const refs: Reference[] = [];
  const resolve = (value: string) => value.startsWith('@') ? ast.variables[value] ?? value : value;
  const warn = (code: string, message: string, line: number) =>
    issues?.push({ severity: 'warning', code, message, line, filePath: rel });

  for (const def of ast.statements) {
    if (def.kind !== 'assignment' || def.key.startsWith('@') || def.value.kind !== 'block') continue;
    if (folder === GENES) {
      // special_genes wraps other gene groups, including accessory_genes.
      const groups = def.key === 'special_genes' ? def.value.statements : [def];
      for (const group of groups) {
        if (group.kind !== 'assignment' || !group.key.endsWith('_genes') || group.value.kind !== 'block') continue;
        for (const gene of group.value.statements) {
          if (gene.kind === 'assignment' && gene.value.kind === 'block') ids.set(gene.key, gene.line);
        }
      }
      continue;
    }
    if (ids.has(def.key)) warn('DUPLICATE_ID', '本文件重复定义 ' + def.key, def.line);
    ids.set(def.key, def.line);
    for (const field of def.value.statements) {
      if (field.kind !== 'assignment') continue;
      if (folder === ETHNICITIES && field.value.kind === 'scalar' && ['template', 'using'].includes(field.key)) {
        refs.push({ owner: def.key, target: resolve(field.value.value), line: field.value.line,
          folder: field.key === 'template' ? ETHNICITIES : CULTURES });
      }
      if (field.value.kind !== 'block' || (folder === CULTURES && field.key !== 'ethnicities')) continue;
      if (folder === ETHNICITIES && (field.key.startsWith('gene_') ||
          field.value.statements.some(v => v.kind === 'assignment' && Number.isFinite(Number(v.key))))) {
        refs.push({ owner: def.key, target: field.key, line: field.line, folder: GENES });
      }
      for (const item of field.value.statements) {
        if (item.kind !== 'assignment') continue;
        const weight = resolve(item.key);
        if (Number(weight) < 0) warn('NEGATIVE_WEIGHT', def.key + ' 的 ' + field.key + ' 权重不能为负数', item.line);
        if (folder === CULTURES && item.value.kind === 'scalar' && (/^@/.test(weight) || Number.isFinite(Number(weight)))) {
          refs.push({ owner: def.key, target: resolve(item.value.value), folder: ETHNICITIES, weight, line: item.value.line });
        }
        if (!issues || folder !== ETHNICITIES || item.value.kind !== 'block') continue;
        if (colors.has(field.key)) {
          const coordinates = item.value.statements.map(v =>
            v.value.kind === 'scalar' ? Number(resolve(v.value.value)) : NaN);
          if (coordinates.length !== 4 || coordinates.some(n => n < 0 || n > 1)) {
            warn('COLOR_COORDINATES', def.key + ' 的 ' + field.key + ' 需要四个 0 到 1 之间的调色板坐标', item.line);
          }
        }
        for (const range of item.value.statements) {
          if (range.kind !== 'assignment' || range.key !== 'range' || range.value.kind !== 'block') continue;
          const bounds = range.value.statements.map(v => v.value.kind === 'scalar' ? Number(resolve(v.value.value)) : NaN);
          if (bounds.length === 2 && bounds.every(Number.isFinite) &&
              (bounds[0] > bounds[1] || bounds[0] < 0 || bounds[1] > 1)) {
            warn('GENE_RANGE', def.key + ' 的 ' + field.key + ' 请检查基因区间，应满足 0 ≤ 下限 ≤ 上限 ≤ 1', range.line);
          }
        }
      }
    }
  }
  return { rel, folder, ids, refs };
}

// Store just the ID/reference summaries. Reuse them while typing, including across files.
const cache = new Map<string, { stamp: string; script: Script }>();
export function appearanceFiles(layer: ModLayer, draft?: Script): Map<string, Script> {
  const files = new Map<string, Script>();
  for (const folder of folders) {
    const paths = walkFilesRecursive(path.join(layer.dir, folder), (_p, e) => /\.txt$/i.test(e.name));
    for (const file of paths) {
      const rel = toPosixPath(path.relative(layer.dir, file));
      if (draft && fileKey(rel) === fileKey(draft.rel)) continue;
      const stat = fs.statSync(file);
      const stamp = [stat.mtimeMs, stat.ctimeMs, stat.size].join('/');
      let saved = cache.get(file);
      if (saved?.stamp !== stamp) {
        saved = { stamp, script: summarize(rel, folder, readUtf8File(file).content) };
        if (cache.size >= 1024) cache.delete(cache.keys().next().value!);
        cache.set(file, saved);
      }
      files.set(rel, saved.script);
    }
  }
  if (draft) files.set(draft.rel, draft);
  return files;
}

function missingReferences(index: Map<string, Script>) {
  const available = new Map<string, Set<string>>();
  for (const data of index.values()) {
    if (!available.has(data.folder)) available.set(data.folder, new Set());
    for (const id of data.ids.keys()) available.get(data.folder)!.add(id);
  }
  // Dynamic expressions and unresolved script variables cannot be checked statically.
  return (script: Script) => script.refs.filter(r =>
    /^[\w.-]+$/.test(r.target) && (r.folder !== GENES || available.get(GENES)?.size) &&
    !available.get(r.folder)?.has(r.target));
}

const missingLabel = (r: Reference) =>
  (r.folder === GENES ? '未找到基因 ' : r.folder === CULTURES ? '未找到文化 ' : '未找到族群 ') + r.target;

export function validateEthnicityReferences(
  modPath: string, relativePath: string, content: string, settings?: AnalysisSettings
): ValidationIssue[] {
  const folder = folderOf(relativePath);
  if (!folder || folder === GENES || !modPath?.trim()) return [];
  const issues: ValidationIssue[] = [];
  const draft = summarize(relativePath, folder, content, issues);
  const { layers, current } = getLoadOrder(modPath, settings ?? loadSettings(), false);
  const index = effectiveFiles(layers, layer => appearanceFiles(layer, layer === current ? draft : undefined));
  if (index.get(fileKey(relativePath)) !== draft) {
    issues.push({ severity: 'warning', code: 'HIDDEN_FILE', filePath: relativePath,
      message: '该文件被启用列表中后加载的 Mod 覆盖，请检查加载顺序和 replace_path。' });
    return issues;
  }
  for (const ref of missingReferences(index)(draft)) {
    issues.push({ severity: 'warning', code: ref.folder === GENES ? 'UNKNOWN_GENE' : ref.folder === CULTURES ? 'UNKNOWN_CULTURE' : 'UNKNOWN_ETHNICITY',
      line: ref.line, filePath: relativePath, message: ref.owner + ' 的引用中' + missingLabel(ref) + '，请核对名称及依赖 Mod。' });
  }
  for (const data of index.values()) {
    if (data === draft || data.folder !== folder) continue;
    for (const [id, line] of draft.ids) {
      if (!data.ids.has(id)) continue;
      issues.push({ severity: 'warning', code: 'DUPLICATE_ID', line, filePath: relativePath,
        message: id + ' 也在 ' + data.rel + ' 中定义，请核对是否需要覆盖。' });
    }
  }
  if (folder === ETHNICITIES) {
    const cultures = [...index.values()].filter(s => s.folder === CULTURES).flatMap(s => s.refs);
    for (const [id, line] of draft.ids) {
      const uses = cultures.filter(r => r.target === id && Number(r.weight) !== 0);
      if (new Set(uses.map(r => r.owner)).size < 2) continue;
      issues.push({ severity: 'info', code: 'SHARED_ETHNICITY', line, filePath: relativePath,
        message: id + ' 被多个文化直接引用，括号内为权重。' + uses.map(r => r.owner + ' (' + r.weight + ')').join('、') });
    }
  }
  return issues;
}

export function appearanceBrokenLinks(index: Map<string, Script>, own: Map<string, Script>) {
  const unresolved = missingReferences(index);
  const issues: BrokenLinkIssue[] = [];
  for (const data of own.values()) {
    if (index.get(fileKey(data.rel)) !== data) continue;
    const missing = new Map<string, Reference[]>();
    for (const r of unresolved(data)) {
      const label = missingLabel(r);
      if (!missing.has(label)) missing.set(label, []);
      missing.get(label)!.push(r);
    }
    for (const [label, refs] of missing) {
      issues.push({ category: data.folder === ETHNICITIES ? 'ethnicities' : 'cultures',
        file: data.rel, reference: refs[0].target, line: refs[0].line, severity: 'warning',
        message: label + '，请核对依赖。' + refs.map(r => r.owner + '（第 ' + r.line + ' 行）').join('、') });
    }
  }
  return issues;
}
